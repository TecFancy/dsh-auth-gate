# Security invariants

[中文](security_zh.md)

The rules this plugin must never break. Each one is a negative guarantee: it says
what must not happen, because the failure is silent and the damage is not
recoverable. Code and tests enforce them; this page is where a reader finds out
which ones exist and why.

Read this before changing the guard, the gate, session handling, the login page,
or anything that decides whether a request is admitted.

## 1. The gate fails closed

When credentials cannot be confirmed, the answer is **deny**, never allow.

- A missing credentials service yields a permanent deny, not a skipped guard.
- A failed token or credential resolution is treated as "no credential".
- The guard stays mounted regardless of whether the services it needs are ready.
- Failures are loud in the logs and silent in the response: the caller learns
  nothing about why.
- The gate's scope is the routes it owns. The opt-in `respectAnonymousRoutes`
  switch delegates named routes that explicitly declare literal
  `auth: "anonymous"` to their route owner; that is a configured trust transfer,
  never a fallback for missing credentials or an error.

The asymmetry is the reason. A false lock can be fixed by an operator; a false
unlock cannot be recalled.

Rationale: [the fail-closed note](../.agents/notes/implemented/architecture/2026-08-30-fail-closed-auth-gate.md).

## 2. The guard wraps the host, it does not fork it

The plugin wraps `webServer`'s four entry kinds (exact routes, prefix routes,
upgrade routes, the fallback handler) and self-checks at startup. It never
patches the dsh web host.

- Wrapping is idempotent: a second wrap returns the first unwrap.
- Unwrap rolls back per entry, never by restoring a whole-table snapshot over
  routes other plugins own.
- The startup self-check turns "the gate silently did not mount" into "the
  process fails loudly at boot".

Rationale: [the wrap-seam note](../.agents/notes/implemented/architecture/2026-08-30-guard-wrap-seam.md),
[the per-entry unwrap note](../.agents/notes/implemented/architecture/2026-10-11-guard-unwrap-per-entry.md).

## 3. Every entry is guarded, including the ones added later

The guard covers routes registered before it and routes registered after it.
A route registered through the wrapped `register` is guarded even if the plugin
that registers it applies later.

The `/auth/*` paths are the one deliberate exception: the gate always allows
them, because they are how a caller authenticates in the first place.

With `respectAnonymousRoutes: true`, an exact, prefix or upgrade route that
declares literal `auth: "anonymous"` is still wrapped and self-checked, but its
wrapper skips the session gate and hands admission to the route owner. The
fallback seat, function-form `auth` rules and `/auth/*` are never delegated.
See [the anonymous route delegation note](../.agents/notes/implemented/feature/2026-12-16-explicit-anonymous-route-delegation.md).

Rationale: [the wrap-seam note](../.agents/notes/implemented/architecture/2026-08-30-guard-wrap-seam.md).

## 4. Cross-site top-level navigation gets a same-origin bounce

A cross-site top-level navigation that the gate **allows** is answered with a
same-origin bounce page, after the gate allows and before the post-admit
rebridge (§9). Without it, dsh's `SameSite=Strict` session cookie is not sent on
the first navigation and the user is denied a page they are entitled to.

The bounce is not an authentication bypass: it re-enters the same gate from a
same-origin context, and a denied request never reaches it.

The trade-off is deliberate: for top-level `GET` document navigations the bounce
lowers dsh's inner `SameSite=Strict` cookie to `SameSite=Lax` strength, because a
cross-site link now reaches dsh with both cookies after one extra same-origin
hop. The outer `dsh_auth` cookie already arrives on exactly these requests, and
dsh's state-changing surface is not reachable through a top-level `GET`.
Non-`GET` methods, iframes and subresource requests keep the full `Strict`
behaviour. A delegated route (§3) skips the bounce and answers as its owner.

Rationale: [the bounce note](../.agents/notes/implemented/architecture/2026-10-13-cross-site-navigation-bounce.md).

## 5. Client identity for rate limiting comes from a trusted proxy header only

`clientIpHeader` is honoured only when the request arrives from a
`trustedProxyCidrs` address. An untrusted peer cannot choose its own identity by
setting a header.

The default trust list is loopback. A deployment behind a reverse proxy must set
both options together; setting only `clientIpHeader` leaves the limiter keyed on
an attacker-controlled value.

Rationale: [the trusted-proxy note](../.agents/notes/implemented/architecture/2026-09-22-trusted-proxy-client-ip.md).

## 6. Sessions are revoked, not expired, on a credential change

A password change through the web surface (self-service or an administrator's
reset) revokes every session for that user, including the one that performed the
change; those paths also record `password_changed_at` as a restart backstop.

`dsh-auth user passwd` runs as a separate process with no session-store access:
it records the same timestamp, and the plugin's session sweeper revokes every
session **issued under an older credential version** on the next pass — at most
`revokeSweepMs` (default 5 s) later, and also after a plugin restart. Sessions
carry the `password_changed_at` value their sign-in observed, so a login whose
hash check began before the change and finished after it is still revoked;
comparing issuance time alone would keep it alive. A disabled user's sessions stop
working within the same sweep interval. A user deleted from `users.yaml` loses
every session on that same sweep (bootstrap-kind sessions are not enumerated by the
store, and every remaining subject — including one named `token` — is revoked once
it is absent from `users.yaml`), and `dsh-auth user add` enforces the same password policy as
the web write paths, so the CLI cannot create a weak initial password. The sweep
is the whole mechanism, so a deployment that sets `revokeSweepMs: 0` disables it:
the CLI path then revokes nothing, and only the web paths revoke immediately. The
CLI prints that caveat; changing the password from the account page is the
immediate option. `dsh-auth user remove` deletes the whole record and refuses to
leave an empty user table, the last active admin, the last enabled user, or the
last enabled passkey holder — so it can never reopen the first-run wizard window
or lock a passkey-only instance out.

Rationale: [the self-service change note](../.agents/notes/implemented/feature/2026-09-23-self-service-password-change.md),
[the password policy note](../.agents/notes/implemented/architecture/2026-09-23-password-policy-and-users-lock.md).

## 7. A passkey is a complete sign-in, and passkey-only closes the password path

A passkey sign-in satisfies both the password factor and the TOTP policy;
`totp` constrains password sign-in only. Enrolling a credential, and removing the
last one, require the current password (plus a TOTP code when the account has a
secret), so a hijacked session cannot add or drop a backdoor credential.

`passkey: "required"` closes the password path for the whole instance: both the
password branch and the TOTP-challenge branch are refused before `users.yaml` is
read, so a challenge cookie obtained before the switch cannot be traded for a
session afterwards. A WebAuthn configuration that cannot be used does **not**
reopen password sign-in; the instance stays closed and the login page shows the
fixed reason. The policy is instance-level, matches this gate's model (users are
not isolated from each other), and has exactly one recovery path: set `passkey`
back to `"optional"` in the config file and restart.

Rationale: [the passkey note](../.agents/notes/implemented/feature/2026-11-11-passkey-login.md),
[the passkey-only note](../.agents/notes/implemented/feature/2026-11-16-passkey-only-login.md).

## 8. The launch token opens a first-run window, not a second key

In the default mode (both coexistence switches off), dsh's launch token (the `?token=` dsh prints at startup) is trusted only while
the instance is unconfigured. Once a token or a user exists, `GET /?token=...`
goes to `/auth/bootstrap?token=...`, and that endpoint answers
`302 /auth/login?next=%2F` without setting a cookie or admitting anything, so an
old launch URL is not a permanent credential.

The bootstrap session it can mint is fenced: it lasts at most
`min(sessionTtl, 3600)` seconds, reaches `/auth/*` only, and is revoked when the
wizard at `/auth/setup` completes. Only a successful read that returns nothing counts as
unconfigured; a missing credentials service or a throwing read is treated as
configured and opens no wizard, so a disk fault cannot open the door. After a
successful sign-in the launch-token bridge only turns the normal redirect into a
relative `/?token=` hop so dsh mints its own browser cookie; the bridge
authenticates nothing by itself, and its failure falls back to the plain
redirect.

In the opt-in coexistence mode, `hostSessionTrust: "owner"` together with
`nativeLoginRoutes: true` changes that launch-token surface: DSH's own root
`GET /?token=...` exchange accepts the process launch token on its own terms and
mints a DSH browser cookie, so the Token URL is reusable until the Host
restarts and can establish a full-owner session. The bootstrap fence above
still describes this plugin's own `/auth/bootstrap` endpoint and the default
mode; section 15 states the separate host-session and native-entry contract.

Rationale: [the bootstrap note](../.agents/notes/implemented/feature/2026-10-26-first-run-launch-bootstrap.md).

## 9. After allowing, the guard rebridges the host cookie at most once

dsh has a second browser cookie (`dsh-auth-<sha256(authority)>`, `SameSite=Strict`)
that this gate never inspects, so an admitted request can still meet dsh's own
`401 dsh web authentication required`. For a top-level `GET` document navigation
to `/` that does not already carry a token query, the guard asks dsh once through
`connection.requestRejection`: only a `401` triggers a `302` to the relative
`/?token=<launchToken>` with a one-shot marker cookie. While the marker is
present no further rebridge happens, so a rebridge that cannot succeed leaves
dsh's `401` in place instead of looping. A `403` is not rebridged, and WebSocket
upgrades are never rebridged.

A delegated route (§3) never triggers the rebridge either.

Rationale: [the rebridge note](../.agents/notes/implemented/bug-fix/2026-11-16-host-cookie-rebridge.md).

## 10. The TOTP challenge cookie is signed

The two-stage TOTP login carries its state in a stateless cookie, and that
cookie is HMAC-signed. An unsigned challenge cookie would let a caller forge the
"password already verified" state.

Rationale: [the signed-challenge note](../.agents/notes/implemented/architecture/2026-08-30-totp-signed-challenge-cookie.md).

## 11. Passwords are hashed with parameters stored beside the hash

`node:crypto` scrypt, with the parameters recorded in the stored value and
verification re-deriving from those stored parameters. Raising the cost is a
rolling change, not a mass invalidation. Comparison is constant-time.

Rationale: [the scrypt note](../.agents/notes/implemented/architecture/2026-08-30-scrypt-portable-params.md).

## 12. The real deployment domain never enters the repository

Docs, deploy samples, tests, code defaults and screenshots use the RFC 2606
reserved `example.com`. The published tarball ships `lib/`, `docs/demo/` and
`.agents/skills/`, so anything written into those leaves the machine.

Rationale: [the example-domain note](../.agents/notes/implemented/process/2026-09-22-example-domain-in-examples.md).

## 13. The published artifact is exactly the build output

`lib/` is committed and CI fails when a fresh build differs from it
(`git diff --exit-code -- lib`). A consumer installing from git gets a working
package without build tooling, and nobody can hand-edit the shipped code.

## 14. An in-process read carrying a Peer is admitted by its caller
`webServer.readResource(request, peer)` is how one part of the host reads what an
HTTP request for the same URL would receive. The caller has already admitted the
reader, and the `peer` is that admission. The guard must not re-authenticate such
a read: it carries no cookie, so a browser gate can only refuse it with `401`,
and the reader's authority is the `Peer`, not a session. The bypass gives an
in-process caller nothing it did not have - it already runs inside the host
process. LiveShare serves the owner's viewer page through the gate on this path.

A `peer` argument alone is **not** the signal, though: from host `0.2.3-alpha.2`
a `required` resource route also receives the admitted `Peer` on the network path
(the SPA index render needs it). The guard therefore treats a read as in-process
only when the request carries no header at all - the shape `readResource` builds
with `new Request(target)`. Any header (a network request always has `Host`)
sends the read through the gate, and a gate refusal is answered before the
resource runs.

Rationale: [the peer-read note](../.agents/notes/implemented/bug-fix/2026-11-19-peer-reads-admitted-by-caller.md).

## 15. Host route authentication only ever admits a complete session

From host `0.2.3-alpha.2` the web server decides a route's authentication
**before** it dispatches, so the gate inside the wrapped handler runs after the
host's decision. By default the plugin bridges the two models in one direction
only; the opt-in `respectAnonymousRoutes` switch (§3) adds the reverse direction
for named literal `anonymous` routes:

- It registers a `connection.authentication` provider that answers with an owner
  `Peer` only for a **complete** session (`full` kind, unrevoked, unexpired).
  A bootstrap session, a restricted (`password-change-only`) session, an expired
  cookie or an unknown one yields no `Peer`; the host then keeps its own `401`.
- It downgrades a host `required` fallback route to `anonymous` **only** when the
  request carries no `Authorization` header and no complete session, so the gate
  keeps ownership of the login redirect. Every other policy the host declares is
  passed through untouched, and a rule that throws is treated as `required`.
- Neither the provider nor the adapter ever widens what the gate would allow: the
  provider is consulted only on host `required` routes, and every route still
  passes through the wrapped gate afterwards. With `respectAnonymousRoutes: true`,
  a named route that explicitly declares literal `anonymous` is delegated to its
  owner instead; fallback, function-form rules and `/auth/*` stay with the gate.
- With the opt-in `hostSessionTrust: "owner"`, the gate also accepts a host-authenticated
  owner `Peer` on non-`/auth` host routes when the request has no complete local session:
  either the `Peer` the host already admitted, or the result of a synchronous
  `connection.authentication.authenticate(request)` call. A bootstrap or restricted
  (`password-change-only`) local session still decides first; `/auth/*` never uses a host
  session. Only a live owner peer with an un-aborted signal is accepted; a missing host
  capability, a thrown verifier, a 503 or an unknown shape fails closed (503 / reject). A
  local credential present while the session store is unavailable is also a 503 rather
  than a host fallback. The accepted Peer is forwarded to handlers, resources, fallback and
  upgrades so host-required index renders receive it. This makes installed host providers
  (DSH Token and Remote connection by default) an alternative full-owner login path; it is
  a new trust direction, not a second factor.
- With `hostSessionTrust: "owner"` and `nativeLoginRoutes: true` together, the gate opens
  only the exact literal-`anonymous` DSH login entries and their request-event exchanges.
  A prepended `webserver/request` listener validates the exact trigger shape, the opt-in,
  host capability, session-store readiness, local restricted/bootstrap state, configured-
  probe state and source authorization through `webserver/authorize` with the `anonymous`
  policy before `next()`, so DSH Token/QR listeners and the pairing routes/script cannot
  mint a cookie for a disabled, unconfigured or source-rejected request. It adds `Secure`
  to Token exchange `Set-Cookie` values when `cookieSecure` is true. The switch requires
  `hostSessionTrust: "owner"` and is mutually exclusive with `respectAnonymousRoutes`.

Two limits follow from that ordering and are deliberate, not oversights. First,
only the **fallback** seat is downgraded. A `required` exact/prefix route or
upgrade (the host's `/api`, the remote-stream mux, any third-party route that
omits `auth`) is answered by the host before the gate runs, so an unauthenticated
browser navigation to it gets the host's `401` instead of the gate's `302`; a
`deny` policy behaves the same way (`403`, no redirect). The gate's redirect
behaviour therefore applies to the fallback seat and to every route the host
marks `anonymous` - this plugin's own surface by default, and any third-party
route that declares it, unless `respectAnonymousRoutes` delegates that named
route. Second, a host
plugin that answers inside the `webserver/request` or `webserver/upgrade`
waterfall (before or after admission) is outside both the guard and this
invariant; that is the host's own composition, and this plugin registers a `webserver/request` listener only for the opt-in
native-login pre-check described above.

Rationale: [the route-auth note](../.agents/notes/implemented/architecture/2026-11-23-host-route-auth-model.md).

## 16. What is deliberately not defended
These are known and accepted, not oversights. Each has a note explaining the
trade-off:

- **No login CSRF token.** The single-gate model has no inter-user isolation, so
  the only impact is a polluted session-subject audit value. `SameSite=Lax` plus
  modern third-party `Set-Cookie` restrictions narrow it further.
- **No separation between signed-in users.** The plugin admits every complete session
  with the same owner principal and has no per-user boundary of its own; its only
  role-gated endpoints are user management and passkey settings. What the host serves
  that principal is the host's decision, not this plugin's.
- **No rate-limit persistence.** A restart clears the buckets.
- **No `revokeBySubject`.** Sessions are revoked per user, not per subject.
- **Delegated anonymous routes are trusted declarations.** With
  `respectAnonymousRoutes: true`, the plugin does not verify that a third-party
  `auth: "anonymous"` handler authenticates its own caller; enabling the switch
  trusts every such declaration.

- **Native DSH login is a separate full-owner credential.** With
  `hostSessionTrust: "owner"`, DSH's own providers (Token and Remote connection) are
  admitted without the auth-gate password/TOTP/passkey. Installed host providers that
  return owner peers are trusted without provider-provenance checks; the host decides
  which are installed. Their sessions have their own TTL, logout and device-revocation
  rules: auth-gate sign-out, password change, user disable and session sweeps do not
  revoke them, and v1 has no unified current-device logout. A local restricted/bootstrap
  session still denies the request, but does not stop a holder of an independent host
  cookie from using it directly. `/auth/*` admin endpoints remain auth-gate-session-only.
- **The host Token link is reusable.** The existing Copy link button copies the
  launch-token URL, valid until the Host process restarts; QR tickets are single-use
  (120 s) and pairing requests expire after 300 s. A valid Token URL can mint an owner
  session; treat it like a password.

Rationale: [the M3 leftovers note](../.agents/notes/implemented/simplification/2026-08-30-totp-disposition-of-m3-leftovers.md)
covers login CSRF, rate-limit persistence and `revokeBySubject`; [the no-isolation note](../.agents/notes/implemented/architecture/2026-11-15-no-user-isolation.md)
covers the isolation boundary; [the anonymous route delegation note](../.agents/notes/implemented/feature/2026-12-16-explicit-anonymous-route-delegation.md)
covers the delegation trust boundary.

## 17. The language preference cookie is not a credential

The server-rendered pages resolve a display language from a valid `?lang=`, the
`<cookieName>_lang` cookie, `Accept-Language` or English, and persist an explicit choice
in a one-year `HttpOnly`/`SameSite=Lax` cookie (`Secure` when `cookieSecure` is true).
That cookie carries only `zh` or `en` and is read only by the page renderers: the gate,
session lookup, TOTP challenge and passkey policy never consult it. A `?lang=` GET answers
a `302` to a canonical URL rebuilt from protocol path constants and validated whitelist
parameters, never from the raw `req.url`, and it does not clear a challenge cookie or
change authentication order; the redirected canonical GET runs the existing challenge
logic. Invalid language values are ignored and write nothing.

Rationale: [the bilingual pages note](../.agents/notes/implemented/feature/2026-12-23-login-page-bilingual.md).

## Where the enforcement lives

| Invariant | Enforced by |
| --- | --- |
| Fail closed | `src/host/shared/guard/`, `src/host/features/token/model/`, `src/host/features/password/model/` |
| Wrap, not fork | `src/host/shared/guard/guard.ts`, `self-check.ts` |
| Every entry guarded | `src/host/shared/guard/guard.ts`, `test/integration.*.test.ts` |
| Anonymous route delegation | `src/host/shared/guard/wrap-routes.ts`, `src/host/shared/guard/guard.ts` |
| Caller-admitted peer reads | `src/host/shared/guard/resource.ts` |
| Host route auth admits only complete sessions | `src/host-auth-wiring.ts`, `src/host/shared/guard/host-auth.ts` |
| Native DSH login coexistence | `src/host-session-gate.ts`, `src/host-session-wiring.ts`, `src/native-entry-wiring.ts`, `src/host/shared/guard/native-login.ts` |
| Cross-site bounce | `src/host/shared/guard/cross-site-bounce.ts` |
| Passkey policy | `src/passkey-wiring.ts`, `src/host/features/passkey/`, `src/host/features/password/model/password-login.ts` |
| Launch token and bootstrap | `src/host/features/bootstrap/`, `src/launch-token-bridge.ts`, `src/bootstrap-wiring.ts` |
| Post-admit rebridge | `src/host/shared/guard/rebridge.ts`, `src/rebridge-wiring.ts` |
| Trusted proxy | `src/host/shared/http/client-ip.ts` |
| Session revocation | `src/host/entities/session/`, `src/host/features/password/model/` |
| Signed challenge cookie | `src/host/features/password/model/challenge-cookie.ts` |
| scrypt | `src/host/features/password/lib/password.ts` |
| Example domain | `pnpm run lint:no-emdash` is unrelated; the rule is review-enforced plus `docs:check` |
| Build parity | `.github/workflows/ci.yml` |
| Display-only language cookie | `src/host/shared/i18n/` and the page renderers; never the guard or session |

The real-entry-path coverage evidence for a given release lives under
`docs/history/evidence/entry-coverage-*.md`.
