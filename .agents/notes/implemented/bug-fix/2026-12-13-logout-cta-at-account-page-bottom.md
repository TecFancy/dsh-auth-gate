# Agent Note: Sign out at the account page bottom

Status: implemented

English | [中文](2026-12-13-logout-cta-at-account-page-bottom.zh.md)

## Problem

dsh 0.3 renders Settings → General from `settings.general.group`, and every group
owns its own settings-row slot. The legacy `settings.general.item` slot belongs to
the first group ("Preferences"), so the sign-out row the plugin has registered
there since v0.10 could not leave that card: `order` only sorts rows inside one
group. With "Chat experience", "Interaction", "Data management" and "Version and
updates" below it, the button sat mid-page instead of at the bottom.

## Decision

The sign-out CTA is rendered by the plugin's own `settings.section` page —
"Account security", the last Settings nav entry (order 900) — as the last action
block above the version footer. `src/client/index.tsx` registers exactly one slot
(`settings.section`); the `settings.general.item` registration and the
`/auth/status` `logoutOrder` probe are gone.

`SettingsLogoutAction` is a pure form POST again: the page owns the
authentication gate, so the component does not call `useAccountStatus`, and the
page still issues a single `/auth/status` request (C9).

`logoutOrder` stays in the Config schema and in the `/auth/status` payload,
marked deprecated: existing config files keep validating, and a cached old client
bundle still reads the order it knows. The current client ignores it.

## Alternatives considered

- **Raise `logoutOrder`** — rejected: the value only orders rows inside one
  group's card; no number can move the row past the later groups.
- **Register a custom `settings.general.group` at order 1000** — rejected: the
  page would draw an extra group heading and card for a single action, and the
  position would still depend on other groups not registering a larger order.
- **Append to the last built-in group (`settings.general.group.updates.item`)** —
  rejected: groups render only when non-empty, so the button would conjure up the
  version group and mix a security action into it.
- **Remove `logoutOrder` outright** — rejected for now: that is both a
  configuration-format and a wire change; the deprecated echo keeps old bundles
  and override files working.

## Consequences

The button is genuinely last and independent of other plugins' slot orders. The
cost: a documented config option now does nothing, `/auth/status` keeps one field
that the current client never reads, and the sign-out button no longer appears in
Settings → General. `account-section.logout.test.tsx` pins the placement: the form
precedes the version `<footer>` at the bottom of the account page.

## Related

- [Configurable logout CTA order](../../archived/feature/2026-08-30-configurable-logout-order.md) —
  the option this change retires.
