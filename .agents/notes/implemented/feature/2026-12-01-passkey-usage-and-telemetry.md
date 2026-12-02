# Agent Note: Passkey recency persistence and configuration-only telemetry

Status: implemented

English | [中文](2026-12-01-passkey-usage-and-telemetry.zh.md)

## Problem

A passkey list needs a useful last-used time, but `users.yaml` is a locked, atomically replaced credential store:
writing it on every login adds latency, lock contention and failure surface to session issuance. The authenticator
counter has a different purpose from display recency, and neither value provides a sound instance-level adoption
metric. The [anonymous usage telemetry decision](2026-11-06-anonymous-usage-telemetry.md) also requires a fixed,
minimal payload rather than behavioural reporting.

## Decision

A successful passkey assertion records the credential's use time in process memory immediately. The management
list overlays that value on the stored record and returns the larger timestamp, so the settings page does not wait
for persistence. Registration still creates `lastUsedAt: 0`; the registration response is not overlaid.

Persistence is asynchronous and best effort. Each credential has at most one write in flight and one write window
per hour. Uses during a write update only memory and do not queue another write. A failure logs a warning, retains
the memory value and clears the throttling reservation so a later login can retry. The only writer is the existing
`mutateUsersFile` channel: inside its lock it re-reads the snapshot, locates the credential by `credentialId`, and
changes only `lastUsedAt` when the new value is larger. A credential deleted concurrently is ignored.

`signCount` remains in process memory, as specified by the [passkey sign-in decision](2026-11-11-passkey-login.md).
It is best-effort regression detection, not a durable clone-prevention guarantee. Display recency and authenticator
counter policy therefore do not share a write cadence or a durability promise.

Telemetry adds only the configured `passkey` mode: `off`, `optional` or `required`. Token mode always reports `off`
because passkeys operate only in password mode. This is configuration reporting, not usage reporting: no credential
count, last-used timestamp, counter, credential id or username enters the payload.

## Alternatives considered

- **Write recency and `signCount` on every login** - this makes a display field and a best-effort detector share the
  credential store's full lock and atomic-write cost on the login hot path. It also risks turning a successful
  authentication into an operational failure for no corresponding security guarantee. Rejected.
- **Persist only the throttled value and read it back directly** - the list would remain stale for up to an hour and
  after every deferred or failed write. The memory overlay buys immediate feedback without adding writes. Rejected.
- **Queue every use during an in-flight write** - a busy credential could build an unbounded write backlog, defeating
  the throttle. Only the latest memory value is retained; a later eligible login can persist it. Rejected.
- **Derive adoption from recency, counters or credential counts** - throttling, restart fallback and intentionally
  volatile counters make those values incomparable across installations. They also describe user behaviour rather
  than the deployment configuration the telemetry contract intends to report. Rejected.

## Consequences

The settings page reflects a login immediately within the same process, while the durable timestamp may lag by an
hour. There is no timer or queued catch-up write: if no later eligible login occurs, disk keeps the older value, and
a restart falls back to it. Write failures never block or fail session issuance; their only operational signal is a
warning. The telemetry metric can show that passkeys are allowed or required, but deliberately cannot show whether
anybody registered or used one.
