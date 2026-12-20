# Agent Note: Native DSH login coexists with the auth gate

Status: implemented

English | [中文](2026-12-20-native-login-coexistence.zh.md)

## Problem

DSH 0.3.0-rc.4 ships its own browser login: Token and Remote connection
providers register with `connection.authentication`, and the Remote plugin owns
anonymous login entries for QR-code exchange, launch-token links and
owner-approved device pairing. dsh-auth-gate wraps the same `webServer` route
table and recognizes only its own `dsh_auth` session, so an unauthenticated
request to `/?login=qr` is redirected to `/auth/login`, anonymous pairing
requests are re-gated, and a DSH-issued session cannot pass the gate. Adding a
public URL makes the remote connection panel advertise an address, but cannot
make either login path work behind the gate.

## Decision

Two deployment-level switches stay off by default. `hostSessionTrust: "owner"`
lets the gate accept, on non-`/auth` host routes without a local auth-gate
session, either an owner Peer already admitted by the host or the result of a
synchronous `connection.authentication.authenticate(request)` call. A local
bootstrap or restricted (`password-change-only`) session still decides first,
and `/auth/*` always requires an auth-gate session. Only a live `owner` Peer is
accepted; unavailable capability, thrown providers, 503s and unknown shapes
fail closed. The accepted Peer is passed to HTTP handlers, resources, SPA
fallback renders and WebSocket upgrades through the existing guard wrappers.

`nativeLoginRoutes: true` (requiring `hostSessionTrust: "owner"` and mutually
exclusive with `respectAnonymousRoutes`) opens only DSH's exact literal-`anonymous`
login entries: `GET`/`HEAD /?login=qr`, `/?login=pairing`, `GET /?token=...`,
the three `POST /pairing/*` operations and `/pairing/client.js`. It is matched
against the original exact route declaration, not by broad anonymous
delegation or a path prefix. A prepended `webserver/request` listener runs
before DSH's Token/QR exchange listeners and checks the trigger shape, feature
switch, verifier availability, session-store readiness, local
restricted/bootstrap state, configured-probe state and source authorization
via `webserver/authorize` with the `anonymous` policy; only then does it call
`next()`. When `cookieSecure` is true it adds `Secure` to the Token exchange
response's `Set-Cookie` values, because a loopback HTTP listener behind a TLS
proxy cannot distinguish HTTPS by itself. The auth-gate password and token
login cards link to `/?login=pairing` when the switch is on.

The design requires no change to the DSH package. It accepts DSH Token and
Remote sessions as independent full-owner logins. The two login systems keep
separate lifetimes and revocation: auth-gate sign-out, password change and
user disable do not revoke DSH sessions, and DSH device management does not
revoke auth-gate sessions. The existing "Copy link" remains the reusable
launch-token URL; QR tickets stay single-use (120 seconds) and pairing requests
expire after 300 seconds.

## Alternatives considered

**Set `respectAnonymousRoutes: true` and let the DSH login page own `/`.** This
also opens every third-party anonymous route and changes the default login page
from the password/TOTP/passkey card to the DSH token/pairing page. Rejected
because the coexistence requirement is additive and should not change the
default entry or broaden unrelated trust.

**Turn the plugin into a host-authentication provider and drop its route
wrapper.** A provider-only rewrite would make DSH's route auth the single
decision point, but abandons the explicit gate that older host lines rely on
and rewrites a much larger security surface. Rejected for a first coexistence
step.

**Put the login gate behind a reverse proxy or run a second instance.** Neither
removes the in-process gate that stops `/?login=qr` and pairing routes, and a
second instance splits users, sessions and device records. Rejected.

**Accept only Remote-provider sessions, not the Token provider.** DSH's
`PeerAdmission` carries no provider provenance, so the gate cannot tell which
provider returned a Peer without copying private cookie verification. Rejected;
the host registry's owner Peer is accepted as one class.

**Ship unified current-device logout and a one-time copy-link button in the
same change.** DSH exposes no public current-device revocation across
providers, and a copy-ticket client extension needs the host's settings slot
beyond this feature's acceptance scope. Deferred; the split-logout behavior is
documented instead.

## Consequences

- DSH Token and Remote connections become alternative full-owner logins when
  enabled. Anyone holding a reusable Token link can mint an owner session until
  the Host restarts, and any installed DSH authentication provider that returns
  an owner Peer is trusted by the same rule.
- Without the host capability the feature fails closed with 503 instead of
  falling back to anonymous access. Default-off deployments keep their current
  behavior.
- `/auth/*` administration still requires an auth-gate session; a browser
  signed in only through DSH sees Account security as signed out and receives
  401 from `/auth/users`. Native DSH sessions survive auth-gate logout, password
  change and user disable until separately revoked from Remote connection's
  device management.
- Source authorization for native exchanges depends on the host publishing
  `webserver/authorize`; a missing decision, exception or untrusted authority
  is a 503/403 refusal. The new `webserver/request` pre-check is the only
  request-waterfall listener this plugin registers, and only when host session
  trust is on.
