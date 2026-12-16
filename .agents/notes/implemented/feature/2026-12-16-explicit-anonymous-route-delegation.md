# Agent Note: Anonymous route delegation is explicit and off by default

Status: implemented

English | [中文](2026-12-16-explicit-anonymous-route-delegation.zh.md)

## Problem

Host `0.2.3-alpha.2` moved authentication into the route table: the host resolves
a route's `auth` policy before dispatch and admits `anonymous` routes without a
peer, leaving credential checks to the route owner. The host's own `/connect`
exchange and third-party self-authenticating endpoints (for example an A2A route
that checks a Bearer credential itself) declare `auth: "anonymous"` for that
reason. The gate wraps every handler and still runs its session gate after the
host admits the request, so those endpoints were answered with the gate's `401`
or login redirect instead of reaching the handler; the host's `/connect`
exchange was intercepted too (issue #174).

## Decision

Add a deployment-level boolean config option `respectAnonymousRoutes`, default
`false`. When it is `true`, an exact, prefix or upgrade route whose own
registration declares the literal `auth: "anonymous"` is handed back to its
route owner: the wrapper skips the plugin's session gate, `onAdmit`, the
cross-site bounce and the cookie rebridge, and calls the original entry with the
request and Peer unchanged. The proxy marker fence still runs. The entry stays
wrapped, so the startup self-check, per-entry unwrap and `GUARDED` bookkeeping
keep working.

The delegation is deliberately narrow:

- Only literal `auth: "anonymous"` on named routes (exact, prefix, upgrade).
  Function-form `auth` rules are never evaluated by the wrapper; the host
  evaluates them, and a second evaluation would add side effects and a request
  shape the wrapper cannot reproduce faithfully.
- The fallback seat is never delegated. The gate's fallback auth adapter lowers
  a host `required` rule to `anonymous` precisely so the gate can issue the
  login redirect; delegating a fallback would let the SPA resource run without
  the gate or a Peer.
- `/auth` and `/auth/*` stay on the gate even when matched through a delegated
  route. The plugin's own surface depends on that, including the restricted
  session's redirect away from `/auth/login`.
- Default `false` keeps the product's "everything needs a login" stance for
  existing deployments. Enabling it explicitly accepts that every matching
  declaration is trusted: `anonymous` only means the host requires no Peer, not
  that the handler verifies a credential.

The `connection.authentication` provider and the fallback auth adapter are
unchanged; this adds the reverse direction only. It is a partial supersession of
[the host route-auth note](../architecture/2026-11-23-host-route-auth-model.md):
that note's "every route still passes through the wrapped gate" remains the
default, while named literal `anonymous` routes can now be delegated explicitly.

## Alternatives considered

- **Skip wrapping anonymous routes entirely.** It removes the self-check,
  per-entry unwrap and proxy fence for those routes and would also skip the
  plugin's own `/auth/*` routes, losing the restricted-session handling. The
  wrapper has to stay; only the session-gate decision changes. Rejected.
- **Make delegation the default.** It silently widens existing deployments and
  contradicts the product stance that everything needs a login. An operator who
  installs a plugin declaring `anonymous` should choose that trust explicitly.
  Rejected in favour of an opt-in switch.
- **Evaluate function-form auth rules inside the guard.** The host already
  evaluated them before dispatch; calling them again adds side effects and needs
  a mirrored request object. Static literal declarations are exact and safe to
  read at wrap time. Rejected.
- **Pass the route policy into `Gate.decide`.** The gate would need to know the
  host's route vocabulary and every caller would have to supply it, duplicating
  the host's policy resolution. Keeping the decision at the entry wrapper leaves
  the gate's contract unchanged. Rejected.
- **Delegate the fallback when its original rule is `anonymous`.** The adapter
  itself produces `anonymous` for unauthenticated browsers, so this would bypass
  the login redirect and the SPA resource's Peer requirement. Rejected.

## Consequences

- Existing deployments keep the exact current behaviour until an operator sets
  `respectAnonymousRoutes: true`. With it on, the host's `/connect` exchange and
  third-party self-authenticating endpoints reach their own handlers without a
  plugin session.
- A delegated route receives the host-admitted Peer unchanged and keeps the
  proxy marker `403`; it does not count as a gate admission for telemetry, does
  not get the cross-site bounce and does not trigger the cookie rebridge.
- `anonymous` is a trust transfer, not an authentication check: turning the
  switch on trusts every plugin's `anonymous` declaration, including public
  discovery endpoints and any handler that verifies its own credential.
- Required routes, routes that omit `auth`, `deny` routes, dynamic rules, the
  fallback seat and `/auth/*` remain governed by the previous invariants. The
  integration suite mounts the real host webserver with the option on and off
  and covers anonymous handler, prefix and late-registered routes, the fallback
  and required routes, and the restricted-session `/auth/login` redirect.
