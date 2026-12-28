# Agent Note: CLI user removal, and why it stays CLI-only

Status: implemented

English | [中文](2026-12-28-cli-user-remove.zh.md)

## Problem

A `users.yaml` account can be disabled, re-enabled, demoted and have its password reset from the
CLI or the admin panel, but there is no command to delete the record. An operator who wants to
remove an account — for example a departed colleague or a retired test account — has to hand-edit
the YAML or call an internal helper, which is exactly the kind of destructive operation that should
be one tested, locked command. At the same time the plugin's own documentation already promises
that a user deleted from `users.yaml` loses every session on the next sweep, so the runtime side
of deletion was supported while the operator side was not.

## Decision

Add `dsh-auth user remove <name> [--file <path>]`. It deletes the whole account record — password
hash, TOTP secret, passkey handle and passkeys — through `mutateUsersFile`, so it inherits the file
lock, the CAS retry, the `.bak` rolling backup and 0600 permissions. The command refuses to leave an
empty user table, the last active admin, the last enabled user, or the last enabled passkey holder;
those checks run inside the lock on the latest snapshot. A missing user is reported as
`user <name> not found`. Malformed arguments — an unknown flag, an extra positional, or a duplicate
`--file` — print the usage text instead of being silently ignored.

The web admin plane stays at list + reset, as D25 fixed it. Deleting an account is not a role
change but an irreversible removal of another user's login factors, and the operator who needs it
already holds local server access; adding a remote delete would mean a CSRF-protected,
re-authenticated, audited HTTP privilege surface for little extra benefit. The CLI prints the same
sweep caveat as `user passwd`: old sessions are revoked on the plugin's next sweep, and
`revokeSweepMs: 0` turns that sweep off.

## Alternatives considered

- **Web delete button + `POST /auth/users/remove`.** Rejected: it is a larger privilege surface
  (fresh re-authentication, CSRF, audit, two-stage confirmation) with little benefit over the CLI,
  and D25 deliberately fixed the admin plane at list and reset.
- **Accept any number of --file flags or unknown flags.** Rejected: deletion is irreversible, and
  silently ignoring a mistyped flag is the wrong default.
- **Put the guard in `users.yaml` / `mutateUsersFile`.** The existing storage invariant already
  refuses to remove the last active admin. The empty-table and last-enabled/last-passkey guards are
  specific to removal (renaming or disabling uses the same mutator) and therefore live in the
  removal path.

## Consequences

Deleting the last record can never reopen the first-run wizard window. Sending no delete command
does not change the existing `disable`/`enable` path. The bundled `dsh-auth-gate-config` skill, the
READMEs, `security.md` §6 and this note record the semantics; the old "the internal `token`
subject is exempt by name" wording in the session-revocation docs is corrected to match the
implemented orphan sweep.
