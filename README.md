# dsh-auth-gate

**English** | [简体中文](README.zh.md)

[![npm version](https://img.shields.io/npm/v/dsh-auth-gate.svg)](https://www.npmjs.com/package/dsh-auth-gate)
[![npm downloads](https://img.shields.io/npm/dt/dsh-auth-gate.svg)](https://www.npmjs.com/package/dsh-auth-gate)
[![npm monthly downloads](https://img.shields.io/npm/dm/dsh-auth-gate.svg)](https://www.npmjs.com/package/dsh-auth-gate)
[![node](https://img.shields.io/node/v/dsh-auth-gate.svg)](https://www.npmjs.com/package/dsh-auth-gate)
[![types](https://img.shields.io/npm/types/dsh-auth-gate.svg)](https://www.npmjs.com/package/dsh-auth-gate)
[![CI](https://github.com/TecFancy/dsh-auth-gate/actions/workflows/ci.yml/badge.svg)](https://github.com/TecFancy/dsh-auth-gate/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/dsh-auth-gate.svg)](LICENSE)

A login door for your [DeepSeek Harness](https://github.com/deepseek-ai/dsh)
(dsh) web instance. Put it in front of a public dsh deployment and nobody can
reach your agents, your chat sessions, or your LLM credentials without signing
in first.

> **Maintained until dsh ships authentication natively.** dsh has no built-in login
> yet, and this repository is how we close that gap: new dsh releases are tracked
> (mount-point changes, supported version ranges, Linux/Windows CI), regressions are
> fixed, and releases keep shipping. When official authentication lands we will publish
> the migration path and keep supporting the dsh versions still in use, so nobody is left
> on an abandoned fork.

## Contents

- [Quick start](#quick-start)
- [First run](#first-run)
- [Requirements](#requirements)
- [What it does](#what-it-does)
- [What it does not do](#what-it-does-not-do)
- [The market's credentials badge](#the-markets-credentials-badge)
- [See it in action](#see-it-in-action)
- [Configuration](#configuration)
- [Anonymous usage statistics](#anonymous-usage-statistics)
- [Command-line tool](#command-line-tool)
- [Admin tools: list users and reset a password](#admin-tools-list-users-and-reset-a-password)
- [Bundled configuration skill](#bundled-configuration-skill)
- [Troubleshooting](#troubleshooting)
- [Deployment](#deployment)
- [Authenticated local proxy (optional)](#authenticated-local-proxy-optional)
- [Notes & limitations](#notes--limitations)
- [Development](#development)
- [License](#license)

## Quick start

Install the plugin, restart dsh, and open the link dsh prints on startup. A fresh
install has nothing configured yet, so that link goes straight into the first-run
wizard: getting in needs no shell command and no configuration edit.

```sh
# 1. Install the plugin from npm into your dsh profile. The package declares a
#    `dsh.bundle` manifest, so `dsh plugin add` also registers the mount
#    (dsh.profile.bundles) automatically:
dsh plugin --profile web add dsh-auth-gate

# 2. Restart dsh, then open the URL it prints at startup
#    (http://<host>:<port>/?token=<launch token>).
dsh --profile web
```

On dsh `0.2.3-alpha.2` and later the wizard cannot verify the launch token (the host
no longer exposes it to plugins); create the first credential with
`dsh-auth user add` or `DSH_AUTH_TOKEN` instead. See
[Troubleshooting](#troubleshooting) and `docs/deployed/known-limitations.md`.

The wizard offers what the current mode allows: `token` mode, the shipped default,
generates and saves the shared access token, and `password` mode creates the first
administrator. The new token is shown once on the result page, and one click continues
into dsh. From the next visit on that launch link is just a URL again: sign in on the
login page with the token or the password you just set. Everything else (more users,
TOTP, changing `mode`) still happens in the shell: see [First run](#first-run),
[Configuration](#configuration) and [Command-line tool](#command-line-tool).

## First run

Whether the launch link opens the wizard is decided on every request, from one
question: is this instance configured?

- **The default is `mode: "token"`.** With no `DSH_AUTH_TOKEN`, an unconfigured
  token-mode instance rejects everyone, so the launch link is the only way in. Only a
  successful read that returns nothing counts as unconfigured; a missing credentials
  service or a throwing read is treated like a configured instance and opens no wizard.
  `password` mode follows the same rule while `users.yaml` is missing or holds no users.
- **What `?token=` means.** It is dsh's own launch token, printed at startup and valid
  only for the lifetime of that dsh process. The plugin takes it as proof that you can
  read the server console, then issues a bootstrap session: at most one hour, and it
  can open nothing but the plugin's own `/auth/*` pages.
- **What the wizard can change.** It generates and saves the shared token (token mode)
  or creates the first administrator (password mode), and the window closes as soon as
  one of the two exists. It cannot change `mode`, `totp`, `cookieSecure`, `sessionTtl`
  or `proxy`: edit `$DSH_HOME/cordis.patch.yml` and restart dsh for those.
- **What happens to the launch URL afterwards.** It stops admitting you, in two hops: the
  gate first bounces the request to `/auth/bootstrap?token=...`, that endpoint finds the
  instance configured, and it answers `302 /auth/login?next=%2F`. Neither hop sets a
  cookie and nothing is let through, so the launch token is not a second key.
- **How to open the wizard again.** Remove the saved token (or leave `users.yaml` with
  no users) and restart dsh. If a credentials service hands back a cached value, that
  restart is what makes it see the change.

## Requirements

- Node ≥ 22.19 and pnpm on the server.
- dsh `0.1.x`, `0.2.x` and every later line (declared as `engines.dsh: ^0.1.0-rc.6 ||
^0.1.5-rc.2 || ^0.1.7-alpha.1 || >=0.2.0-rc.1`). The three caret alternatives record the
  host lines that were verified; the `>=0.2.0-rc.1` floor keeps every host from the current
  `next` line onwards compatible, including future `0.3.x` and `1.x`. A declaration that lags
  a new host line costs more than it protects, because an incompatible bundle is skipped and
  the login gate then disappears silently. Runtime-verified against `0.1.5-rc.2` and `0.1.7-rc.2` (production, in that
  order), plus `0.1.7-alpha.1`, `0.2.0-rc.2`, `0.2.2-rc.1` and `0.2.3-alpha.2` (isolated instances);
  the full test suite runs on the `0.2.3-alpha.2` host packages, and the integration
  suite exercises their `resource` routes (the `/plugins` prefix and the SPA fallback)
  against the real webserver, including the route-level `auth` model that host line
  introduced. The `0.1.6-*`
  prereleases are not enumerated because no plugin version was verified against
  them (stable `0.1.6` is covered by `^0.1.5-rc.2`). The plugin runs on the
  host's own `@deepseek-ai/dsh-storage-domain` and `@deepseek-ai/cordis`
  copies — both are peer dependencies, never bundled — so a profile booted from
  the dsh base bundle already provides them. dsh `0.2.0-rc.2` (already on the `next` line) refuses to install, and at boot silently
  skips, plugins whose `@deepseek-ai/dsh*` peer ranges do not cover the running host
  version; that check reads peers only - `engines.dsh` is not consulted - and a plugin
  declaring no such peer is not checked at all. The floor is therefore declared in
  **both** `engines.dsh` and the storage-domain peer.
- The dsh `web` profile running (`dsh --profile web`).
- If `cookieSecure` is `true`, your site must be served over https (browsers
  refuse secure cookies on plain http).

## What it does

- **Everything needs a login.** Every page, API call, and WebSocket connection
  is checked. Visitors without a valid session are sent to a simple login page
  (or rejected with `401` for API/script requests). The one exception is
  `GET /manifest.webmanifest`: browsers fetch the Web App Manifest without
  credentials, so that exact path is public (name / icons / display mode only).
  Named routes that a plugin explicitly declares `auth: "anonymous"` are handed
  back to that plugin only when you opt in with `respectAnonymousRoutes: true`
  (off by default; see [Configuration](#configuration)).
- **Two ways to sign in** (pick one in the configuration):
  - **Password** (recommended): each admin gets a username and password.
  - **Token**: one shared secret token for the whole instance.
- **Works for browsers and scripts.** Browsers use the login page; scripts and
  curl can pass `Authorization: Bearer <token>` and skip the page entirely (on dsh
  `0.2.3-alpha.2` and later the host decides its own routes before this gate, so a
  script signs in once through `POST /auth/login` and reuses the session cookie:
  see `docs/deployed/known-limitations.md`).
- **Admin tools.** In password mode an administrator can list users and reset another user's
  password, either from the **Account security** section of the Settings panel or over HTTP
  (`GET /auth/users`, `POST /auth/users/password`); a reset revokes that user's sessions and
  forces a new password at their next sign-in before they can reach anything else. Only an
  administrator on a full session sees the panel block, and the admin plane refuses to reset your
  own account (use the self-service form above it, or the CLI when you have forgotten your
  password).
- **Optional two-factor authentication (TOTP).** In password mode, a user with
  a TOTP secret added to their account signs in with password **plus** a 6-digit
  code from an authenticator app (RFC 6238, configurable off/optional/required).
- **Optional passkey (WebAuthn) sign-in.** In password mode, `passkey: "optional"`
  lets a user enrol a passkey (Touch ID, Windows Hello, Android, a hardware key)
  from Account security and then sign in from the login page with one touch, no
  username or password. Following GitHub's model, **a passkey satisfies both the
  password and 2FA requirements**, so an account with TOTP enabled still signs in
  with a passkey in one step; `totp` constrains password sign-in only. Enrolment
  requires the current password (plus a TOTP code when enabled), so a hijacked
  session cannot add a backdoor credential. Passkeys need HTTPS and a domain (the
  RP ID is derived from `publicHost` and **cannot be an IP**), so plain-http
  intranet addresses and the `dsh-auth-proxy` local proxy cannot use them; without
  JavaScript password sign-in is unaffected.
- **Optional passkey-only sign-in.** `passkey: "required"` turns the instance into
  passkey-only: the server refuses to start a session from a password or from
  "password + TOTP", and the login page renders only the passkey entry. It is an
  **instance-level** policy, not a per-account one — this gate protects the whole
  instance and does not isolate users from each other, so "disable the password for
  one account" has no meaning here. Enrol and verify a passkey **before** turning it
  on; if the WebAuthn configuration is unusable the instance stays closed rather than
  silently falling back to passwords, and the login page shows the fixed reason.
  Recovery is deliberate and local: set `passkey` back to `"optional"`, restart, sign
  in with the password, enrol again, then turn it back on. The password hash is kept
  and still authenticates credential changes (enrolment, password change, admin
  reset); it just cannot create a session.
- **Safe by default.** Passwords are stored hashed, logins are rate-limited
  (repeated wrong attempts temporarily lock the address), session cookies are
  secure, and any missing or broken configuration **blocks access instead of
  silently opening the door**. A wrong username or password makes the login card
  re-render with an inline `Invalid username or password.`: the username is kept, the
  password must be retyped. A lockout (HTTP 429 + `retry-after`) shows the same card
  with the retry seconds and a message saying the lockout applies to "this network".
  A locked address clears in at most two minutes while a repeatedly targeted account
  keeps escalating up to fifteen, so one colleague's typos cannot park everyone
  behind a shared office address for a quarter of an hour.
  The number of remaining attempts is deliberately never shown, and in password
  mode a page refresh no longer consumes another failed attempt when JavaScript is
  enabled (the token card has no such guard: a refresh replays the original POST and
  costs one attempt).

## What it does not do

Honest boundaries, so you can gauge the risk before installing (the full list with
mechanisms is in `docs/deployed/known-limitations.md`):

- **Not server-level security.** Keep the OS user locked down and the config files
  private (`auth/users.yaml` and `.credentials.yaml` are created `0600`); this plugin
  guards dsh's **web** surface only.
- **The CLI's password change evicts sessions with a delay.** `dsh-auth user disable`
  blocks future logins and revokes the sessions that user was issued (within
  `revokeSweepMs`, 5 s by default); the Settings panel's self-service change revokes every
  session of that user, and so does an administrator's reset of someone else's password.
  The CLI's `dsh-auth user passwd` runs as a separate process: it records the change and
  the plugin's session sweeper revokes that user's earlier sessions within the same
  interval (or on the next plugin restart).
- **Not a replacement for HTTPS.** With `cookieSecure: true` you must serve the site
  over https.
- **Not a full identity provider.** No OAuth/OIDC, no self-registration, no e-mail
  reset; users are created and managed by an administrator through the CLI.
- **No isolation between signed-in users.** A valid full session is admitted with the
  instance's owner principal, and the plugin never checks which user a request belongs
  to: it adds no separation of one signed-in user's sessions or workspaces from
  another's. `role: "admin"` is not that separation - it only authorizes user
  management and the passkey settings endpoints. Sign-in and revocation stay per user.
  If you need per-user isolation, add a plugin that implements it. The mechanism is in
  `docs/deployed/known-limitations.md`; the reasoning is in
  [the no-isolation note](.agents/notes/implemented/architecture/2026-11-15-no-user-isolation.md).

## The market's credentials badge

Plugin-market listings scan the artifact you would install and print what it touches.
For this plugin the scan reports `credentials` ("uses your API keys"), `network`,
`fs-read`, `fs-write` and `env`, plus one red line: _reads credentials/secrets AND has
network access_. That is a disclosure, not a verdict, and for this plugin it is
accurate. Here is what it corresponds to in the code.

- **One credential read, in token mode only.** `apply()` builds the token resolver only
  when `mode: "token"` (`src/index.ts`); password mode never touches the credentials
  service. Token mode resolves the shared token with
  `credentials.resolve(config.tokenRef)` in `src/token-resolver.ts`, and `tokenRef`
  (default `DSH_AUTH_TOKEN`) is the only reference the plugin ever asks for. Nothing
  lists, enumerates, or reads any other credential.
- **The credential service belongs to the harness**, and it resolves in this order:
  `$DSH_HOME/.credentials.yaml` (created `0600`), the process environment, then a `.env`
  file. When the service is missing or the reference does not resolve, the gate denies
  every request instead of letting traffic through.
- **The network capability is the plugin's own traffic**: the browser calling the
  plugin's endpoints (sign-in, user management, password reset), the optional
  authenticated local proxy, and the anonymous usage ping described under
  [Anonymous usage statistics](#anonymous-usage-statistics) - one `POST` per process per
  24 hours, off with `telemetry: false`. Apart from that ping, nothing leaves the process.
- **What a static scan cannot say.** It can prove a capability is present; it cannot
  prove that one is absent, and it does not read intent.

If you would rather run an instance that never reads a credential, use password mode.

## See it in action

Unless noted, the screenshots below use the **English UI**, and both READMEs share the
same set of images. The plugin's own panels follow the host GUI language; the plugin's server-rendered
pages resolve Chinese or English from the request and show a visible language switch in
the card footer.

Visitors without a session are sent to the login page. The card is rendered by the plugin
server-side and follows the resolved page language; the screenshot shows the default
English:

![Login page](docs/demo/login-page.png)

The same card in Chinese (the footer switch changes the language and remembers the
choice):

![Login page in Chinese](docs/demo/login-page.zh.png)

The server-rendered pages - the login cards (token, password, TOTP, passkey and the
401/429/403 failure cards), the first-run wizard and its token result page, and the
self-service change-password page - resolve their language in this order: a valid
`?lang=zh|en` link on GET (which writes the preference and redirects to the canonical URL),
the language cookie, the browser `Accept-Language` header, then English. POST requests
ignore `?lang=` and use the cookie or header. `Accept-Language` parsing follows `q`
weights, ignores `*` and unsupported tags, keeps header order on ties, and falls back to
English. A fresh visit with no stored preference therefore follows the browser, matching
DSH's native login page. The language cookie is named `<cookieName>_lang` (`dsh_auth_lang`
with the default `cookieName`, and always distinct from the session cookie even when
`cookieName` is set to `dsh_auth_lang`), lasts one year, is `HttpOnly`/`SameSite=Lax`
(and `Secure` when `cookieSecure` is true), and is a **display preference only**: it never
participates in authentication, sessions, TOTP or passkey checks. Switch links preserve the
validated `next` (plus `stage=password` and `notice=password-changed` where applicable);
`/auth/password` keeps only its whitelisted notice, and the one-time token result page is
localized without a switch link so navigation cannot lose the token. The DSH-native
pairing page opened from "Pair this device" / 「配对此设备」 is DSH's own and stays
controlled by DSH's browser-language choice ([the bilingual pages note](.agents/notes/implemented/feature/2026-12-23-login-page-bilingual.md)).

When TOTP is enabled for your account, signing in continues with a second step — a
6-digit code from your authenticator app (password first, then the code):

![TOTP verification step](docs/demo/totp-code.png)

After signing in, they land on your instance:

![dsh instance](docs/demo/dashboard.en.png)

On dsh versions that guard pages with a launch token (0.1.2-alpha and later),
signing in auto-bridges the token gate: the login redirect takes a short
relative `/?token=…` hop that sets the dsh cookie, then lands on `/` (details in
`docs/history/specs/impl-launch-token-bridge.md`).

That dsh cookie is a **second, independent layer**: it is named after the request
authority (`dsh-auth-<sha256(host)>`), signed with dsh's own secret, and lasts 30 days.
The plugin's gate only checks its own `dsh_auth` session, so a valid session can still
meet dsh's `401 dsh web authentication required` — after a reverse proxy starts or stops
rewriting `Host`, after a domain or port change, when the dsh cookie expires, or after
site data is cleared. After admitting a top-level navigation to `/`, the guard asks dsh's
documented `connection.requestRejection` seam, and when dsh answers `401` it replies
`302 /?token=…` to mint a fresh cookie. A one-shot marker cookie keeps that to a single
extra hop, so a rebridge that cannot succeed leaves dsh's own 401 in place instead of
looping ([the rebridge note](.agents/notes/implemented/bug-fix/2026-11-16-host-cookie-rebridge.md)).

A prominent **Sign out / 退出登录** button sits at the bottom of the
**Account security** section — the last entry in the Settings nav — as the last
action block above the version footer. It's a centered, danger-styled filled
button (16px door icon + localized label, theme tokens for light/dark), and its
label follows the GUI language through the same locale mechanism the Settings
language switch uses. Clicking it runs the same native `POST
/auth/logout?next=/` flow as before.

The button used to be a `settings.general.item` row in Settings → General. dsh
0.3 renders that page per `settings.general.group`, and the legacy item slot
belongs to the first "Preferences" card only — no order value can push it past
the later groups, so the button ended up mid-page. The plugin-owned account
section is the one place that stays last.

A signed-in user can also change their own password from the **Account security**
section of the Settings panel (password mode only): current password, the new
password typed twice, and a TOTP code whenever the account has a secret. The panel
title carries the plugin's own mark (a shield + keyhole outlined at 16px).

The mark next to the section name in the nav is the plugin's too: the host has no
per-section icon option yet (`settings.section` carries only `id`/`order`/`label`,
and nav icons come from the host's hard-coded `navIcon(id)`, which falls back to
the default gear for third-party sections), so a **temporary DOM stopgap** replaces
our own row and nothing else (if it cannot find the row it silently falls back to
the gear). Once dsh offers an `icon` option, the stopgap and its code are removed.

![Account security row in the settings nav](docs/demo/account-nav-icon.en.png)

![The Account security panel in an administrator's settings: the change-password form and, below it, the user management block](docs/demo/account-change-password.en.png)

A one-line footer at the bottom of the panel reports the version the running
process actually loaded. The number comes from the host, not from the browser
bundle, because after an upgrade the browser may still be running a cached copy -
and "which version" is the first fact a bug report needs. For the instance
operator (`token` mode, or an `admin` in password mode) the same line carries a
link to star the repository.

The panel posts to `POST /auth/password` (`current` / `password` / `code`,
form-urlencoded) and, on success, **every session of that user is revoked,
including the one making the change**. The client **immediately** sends the device
back to the login page with a reason, and the card explains why (the success panel
only stays on screen when the environment refuses to navigate; its "Sign in again"
button is then the fallback way out):

![Login page explaining the sign-out](docs/demo/login-password-changed.png)

A user can also enrol a **passkey** (WebAuthn) from the same Account security section and then
sign in from the login page with one touch, no username or password. The button sits below the
password form; the passkey list below the form shows each credential's name, creation and last-use
times, whether it is backup-eligible, and a Remove action. Enrolment and removing the last
credential ask for the current password (plus a TOTP code when enabled), so a hijacked session
cannot add a backdoor credential:

![Passkeys block in Account security: the credential list and the add form](docs/demo/passkey-account-security.en.png)

With `passkey: "optional"` the login page grows a second sign-in path. Following GitHub's model a
passkey satisfies both the password and 2FA requirements, so an account with TOTP enabled still
signs in with a passkey in one step:

![Login page with the "Sign in with a passkey" button](docs/demo/passkey-login.en.png)

With `passkey: "required"` the instance becomes passkey-only: the login page keeps only the
passkey entry, and a password POST answers `403` with the same card (the response does not depend
on the credentials, so it is not an enumeration oracle):

![Login page in passkey-only mode: no password form](docs/demo/passkey-only-login.en.png)

If the WebAuthn configuration itself becomes unusable while passkey-only is on, password sign-in
stays disabled and the card shows the fixed reason plus what the operator can do. This is the
deliberate difference from `passkey: "optional"`, where a broken configuration simply turns the
feature off and leaves password sign-in alone:

![Login page diagnosing an unusable passkey configuration](docs/demo/passkey-only-unavailable.en.png)

Passwords must be at least 14 characters, contain four character classes and
differ from the current one. With TOTP on, a code already spent in the current
30-second window is rejected as a replay: wait for the next code.

An administrator on a full session also gets a **user management block** below that form (the
panel screenshot above shows it): a read-only list (name, role, a mutually exclusive
disabled / must-change-password / normal badge and a two-factor badge, with "You" on their own
row) plus a reset form for another user. A reset forces the target to pick a new password at the
next sign-in and revokes every session that user had, while the acting administrator's own
session is untouched. When the administrator's own account has TOTP enabled, the reset asks for a
current code as well. The block renders only for `role === "admin"` on a full (not forced-change)
session, and a non-admin client never requests the user list at all. Resetting **your own**
account is not possible: the server refuses it and the dropdown excludes you, so an administrator
who has forgotten their own password must reset it on the server with
`dsh-auth user passwd <name>`.

![Successful reset in that block: the green confirmation, the target now marked "must change", and every field cleared](docs/demo/admin-reset-success.en.png)

## Configuration

The bundle mount (id `dsh-auth-gate`, inserted by `dsh plugin add`) uses the
default config: `mode: "token"` backed by the `DSH_AUTH_TOKEN` environment
variable. To change it, override the config in `$DSH_HOME/cordis.patch.yml`
(or the profile's `cordis.patch.yml` — a ready-to-use override template ships
in `deploy/cordis.patch.yml`). The override targets the mounted row by id
(no `insert` — adding one would double-mount the plugin):

```yaml
- id: dsh-auth-gate
  config:
    mode: "password" # "password" (recommended) or "token"
    totp: "optional" # "off" (default), "optional", or "required"
    cookieSecure: true # keep true when you use https
```

| Option                   | Default                      | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------ | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`                   | `"token"`                    | `"password"` = username/password login; `"token"` = one shared secret                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `totp`                   | `"off"`                      | Password mode only. `"optional"`: users with a TOTP secret sign in with password + code; `"required"`: all users must have a secret (users without one get the uniform 401 at the password stage, same body as a wrong password — anti-enumeration)                                                                                                                                                                                                                                                                                                                                                                                       |
| `sessionTtl`             | `604800`                     | How long a login lasts (seconds) before you must sign in again                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `cookieName`             | `dsh_auth`                   | Name of the session cookie (rarely needs changing); the display-language cookie is `<cookieName>_lang` (`dsh_auth_lang` by default)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `tokenRef`               | `"DSH_AUTH_TOKEN"`           | Token mode only: which environment variable holds the shared secret                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `tokenMinLength`         | `32`                         | Token mode only: minimum accepted length (characters) of the stored shared token. The schema rejects values below 32; a stored token shorter than the floor never authenticates and is logged once per process. Length floor, not an entropy estimate                                                                                                                                                                                                                                                                                                                                                                                     |
| `cookieSecure`           | `true`                       | Set to `false` only if you are testing over plain http                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `usersFile`              | `""`                         | Password mode: where your user list lives. Defaults to `$DSH_HOME/auth/users.yaml`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `publicHost`             | `""`                         | Host rendered in the login page identity block (the anti-phishing "which instance is this" line). Empty = use the request `Host` header. Set it when a reverse proxy rewrites `Host` (e.g. Caddy `header_up Host 127.0.0.1:3080`), otherwise the card shows a loopback address instead of your public domain. It also lets the admin and password-change endpoints validate an `Origin` header: with `publicHost` empty they accept only `Sec-Fetch-Site: same-origin`, so production deployments should set it, and write it with the scheme (`https://host`) when TLS terminates at a reverse proxy                                     |
| `revokeSweepMs`          | `5000`                       | Password mode: how fast (ms) a user disabled with `dsh-auth user disable` loses **already issued** sessions. `0` = never sweep (disabling only blocks new logins)                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `clientIpHeader`         | `""`                         | Header carrying the real client address for rate limiting (`x-forwarded-for`, or `cf-connecting-ip` behind Cloudflare). Empty = read no header at all. Only read when the request's peer is inside `trustedProxyCidrs`; without it a same-host reverse proxy makes every client share one lockout bucket (issue #74)                                                                                                                                                                                                                                                                                                                      |
| `trustedProxyCidrs`      | `["127.0.0.0/8", "::1/128"]` | Which peers may supply `clientIpHeader` (default: loopback only; a peer without an address, i.e. a Unix socket, counts as local). Invalid entries are dropped with an error log and trust narrows to loopback, an explicit `[]` means "trust nobody", and `0.0.0.0/0` / `::/0` are always rejected                                                                                                                                                                                                                                                                                                                                        |
| `logoutOrder`            | `1000`                       | **Deprecated; no effect.** The "Sign out" button now lives at the bottom of the Account security page, so setting-slot order no longer applies. The key is still accepted and echoed by `/auth/status` so existing configs and cached client bundles keep working                                                                                                                                                                                                                                                                                                                                                                         |
| `respectAnonymousRoutes` | `false`                      | Give exact/prefix/upgrade routes that explicitly declare literal `auth: "anonymous"` back to their route owner: the plugin gate is skipped and the route authenticates its own callers (for example the host `/connect` exchange, or a Bearer-authenticated A2A endpoint; issue #174). Only literal declarations qualify; the fallback seat, function-form `auth` rules and the plugin's own `/auth/*` routes stay gated. Enabling it trusts every such declaration, so only use it when the installed plugins' anonymous routes really authenticate their callers                                                                        |
| `hostSessionTrust`       | `"off"`                      | Off by default. Set to `"owner"` to accept a live owner session that the DSH host `connection.authentication` registry returns on non-`/auth` host routes when no auth-gate session is present. Bootstrap and password-change-only sessions keep priority and `/auth/*` always requires an auth-gate session. Needs a synchronous host `authenticate()`; an unavailable capability fails closed with 503. See [Native DSH login coexistence](#native-dsh-login-coexistence).                                                                                                                                                              |
| `nativeLoginRoutes`      | `false`                      | Off by default. Opens only DSH's exact anonymous native login entries (`GET`/`HEAD /?login=qr`, `/?login=pairing`, `GET /?token=...`, the three `POST /pairing/*` operations and `/pairing/client.js`) and their Token/QR exchanges. Requires `hostSessionTrust: "owner"` and cannot be combined with `respectAnonymousRoutes: true`. The login card shows a "Pair this device" / 「配对此设备」 link and the next-step pairing hint when enabled (localized with the page). See [Native DSH login coexistence](#native-dsh-login-coexistence).                                                                                           |
| `passkey`                | `"off"`                      | Password mode only. `"optional"` enables passkey sign-in and enrolment; `"required"` makes the instance passkey-only (password and password + TOTP cannot start a session, and the login page renders only the passkey entry); `"off"` disables it (the endpoints are not registered and `/auth/passkey/*` returns 404). Needs `publicHost` and HTTPS; an unusable configuration logs an error and behaves as off without affecting password sign-in — **except** under `"required"`, where password sign-in stays disabled and the login page shows the fixed reason instead (recover by setting it back to `"optional"` and restarting) |
| `passkeyRpName`          | `"DeepSeek Harness"`         | Site name shown in the browser's passkey prompt (not used for verification)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `passkeyRpId`            | `""`                         | RP ID override; empty = hostname of `publicHost`. Must be a domain (no IP, no port, no scheme)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `passkeyOrigins`         | `[]`                         | Exact origin allow-list; empty = origin of `publicHost`. List both old and new origins when migrating domains or ports                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `passkeyEnforceCounter`  | `false`                      | Reject authenticator counter regressions. Default only warns (synced passkeys stay at 0; a regression is a signal, not proof); `true` rejects only for device-bound credentials (`be=false && bs=false`)                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `passkeyConditionalUi`   | `false`                      | Offer passkeys in the login page's autofill (conditional UI). Off by default; an administrator can enable it from Account security, effective immediately and written back through the host settings service. This is the one passkey field the settings page can write, so it is declared `.volatile()`; `passkey` itself is deployment-level and stays config-file only                                                                                                                                                                                                                                                                 |
| `telemetry`              | `true`                       | Anonymous usage statistics: at most one ping per process per 24 hours, and only after a request passed the gate. `false` sends nothing at all. What is sent is listed in [Anonymous usage statistics](#anonymous-usage-statistics)                                                                                                                                                                                                                                                                                                                                                                                                        |

**Generate the shared token; do not choose it.** In token mode `tokenMinLength`
(default and minimum 32) is the shortest accepted shared token: a stored token
shorter than the floor is rejected by the login endpoint and by the bearer-token
guard, logged once per process, and never authenticates; cookie sessions issued before
the token got shorter keep working until their TTL. The check is length only,
not an entropy estimate, so generate the value with a CSPRNG - `openssl rand
-base64 32`, or the setup wizard's built-in random token - never a human-chosen
phrase. A token that does not resolve at all still keeps the gate closed, and a
non-empty but too-short token still counts as configured, so the first-run wizard
does not reopen for it: replace or remove the value and restart.

To enable TOTP for a user, run `dsh-auth user totp enable <name>` and add the
printed secret (or scan the `otpauth://` URI) into an authenticator app (Google
Authenticator, 1Password, etc.). The code changes every 30 seconds; a code from
the previous or next window is also accepted (drift tolerance).

### Native DSH login coexistence

`hostSessionTrust` and `nativeLoginRoutes` are off by default. Turning both on lets the DSH host's built-in remote connection (QR code login, reusable Token link, owner-approved device pairing) work behind this plugin while the password/TOTP/passkey card on `/` stays the default entry. `hostSessionTrust: "owner"` accepts a live owner session returned by the host's `connection.authentication` registry on non-`/auth` host routes when no local auth-gate session exists. Bootstrap and password-change-only sessions still decide first, and `/auth/*` always requires an auth-gate session. `nativeLoginRoutes` opens only the exact DSH anonymous login entries (`GET`/`HEAD /?login=qr`, `/?login=pairing`, `GET /?token=...`, the three `POST /pairing/*` operations and `/pairing/client.js`), and the Token/QR exchanges are checked before DSH's own request listeners can mint a cookie. It requires `hostSessionTrust: "owner"` and is mutually exclusive with `respectAnonymousRoutes`. The host must be reachable through a configured `--public-url` and expose a synchronous host `authenticate()`; otherwise these paths fail closed. DSH native login is a separate full-owner way in: its sessions are managed and revoked in Settings > Remote connection, and this plugin's Sign out, password change or user disable does not revoke them. The existing "Copy link" button copies the reusable launch-token URL, valid until the host restarts; QR codes are single-use and expire after 120 seconds. A browser signed in only through DSH sees the Account security page as not signed in and gets 401 from `/auth/users`. No DSH package changes are needed.

| Sign-in method on another device | What it does                                                                                                                                                                  | Pairing code? |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Access address (`?token=...`)    | DSH Token login; signs this browser in as owner and stays reusable until the Host restarts                                                                                    | No            |
| QR code                          | One-use Remote login from Settings > Remote connection; signs this browser in as owner                                                                                        | No            |
| Pair this device                 | Opens `/?login=pairing`; select "Request to pair" on the next page to get a code, then approve it under Settings > Remote connection > Pairing requests on a signed-in device | Yes           |

The auth-gate Account security page only manages auth-gate sessions. On a DSH-native login it explains that no auth-gate session is active, offers an auth-gate sign-in link, and points to Device management for sign-out. DSH does not allow a device to sign itself out: revoke it from another recognized device under Settings > Remote connection > Device management. An auth-gate Sign out only ends the auth-gate session; a DSH-native login in the same browser remains, and signing a device out does not revoke the reusable access link until the Host restarts.

## Anonymous usage statistics

This plugin sends one usage ping per process per 24 hours, and only after a request has already been
let through the login gate. It answers one question: how many machines actually run the plugin, and
on which version. No account and no third-party SDK: the ping goes to a single endpoint the
maintainer runs, and nothing else leaves the process.

The accurate description is **pseudonymous data with no IP, linked by a random install id**, not
legally anonymous data: the same id is linkable over time, so it is only used to estimate install
counts and version spread, never for billing, security decisions or precise public numbers.

The `POST` goes to `https://t.hi-ruofei.com/v1/ping` and carries exactly:

- the payload version, the package name and version;
- a random install id (UUID v4), generated on first use and stored in this plugin's config entry;
- the Node major version, the operating system and the CPU architecture;
- four facts about this deployment: the gate mode (`token` or `password`), the TOTP mode (`off`, `optional`, `required`), the passkey mode (`off`, `optional`, `required`, always `off` in token mode) and the bucketed user count (`1`, `2-5`, `6+`).

It never carries a user name, a password hash, a TOTP secret, a session id, a token, a client IP, a
request path or a host name. Failures are silent: the request has five seconds, is never retried,
never logged and never delays the request it rode on.

The ping is on by default and visible in the config table above; turn it off with one option and
nothing is sent at all:

```yaml
- id: dsh-auth-gate
  config:
    telemetry: false
```

The install id lives in the hidden `installId` field of the same config entry and is written back
through the host's settings service when there is one. A host without that service keeps the id in
memory for this process (one new id per restart) rather than writing a private file to disk; deleting
the field starts a new pseudonymous identity. The reasoning and the rejected alternatives are in
[the decision record](.agents/notes/implemented/feature/2026-11-06-anonymous-usage-telemetry.md).

## Command-line tool

`dsh-auth` manages users from the shell:

```sh
dsh-auth user add admin --password-stdin   # add a user (--admin creates an administrator)
dsh-auth user list                          # list users
dsh-auth user passwd admin                  # change a password (read twice; there is no --password flag)
dsh-auth user role admin user               # grant/revoke the admin role: user role <name> <admin|user>
dsh-auth user disable admin                 # block future logins + revoke that user's live sessions
dsh-auth user enable admin                  # re-enable a disabled user (a reset alone does not let them in)
dsh-auth user remove admin                  # delete the account record (hash, TOTP, passkeys)
dsh-auth user totp enable admin             # generate a TOTP secret (prints an otpauth:// URI)
dsh-auth user totp disable admin            # remove the TOTP secret
dsh-auth passkey list admin                 # list a user's passkeys (label, id prefix, created/last used, BE/BS)
dsh-auth passkey rm admin --id <prefix>     # remove by credentialId prefix (at least 8 chars, must be unique)
dsh-auth passkey rm admin --all             # remove every passkey of that user
```

`dsh-auth` is directly on your PATH when the package is installed globally. After
`dsh plugin add` the binary lives inside the profile and must be called through it -
see [Quick start](#quick-start).

`dsh-auth user passwd` runs as a separate process with no session-store access: it
records the change and the plugin's session sweeper revokes that user's earlier sessions
within `revokeSweepMs` (~5 s by default), or on the next plugin restart. A web-surface
change (the Settings panel, an admin reset) revokes them immediately; `dsh-auth user
disable` also blocks future logins and revokes the issued sessions within the same sweep
interval. `dsh-auth user remove` deletes the whole account record — password hash, TOTP
secret, passkey handle and passkeys — and refuses to remove the last user, the last active
admin, the last enabled user, or the last enabled passkey holder; old sessions are swept
out in the same interval, and `revokeSweepMs: 0` turns that sweep off.

- **Back up the user list.** `$DSH_HOME/auth/users.yaml` is the only state a password-mode
  deployment must preserve (`version: 1`, one record per user, mode `0600`); before each
  write the previous copy is kept as `users.yaml.bak` (also `0600`). Back up both files;
  the deployment guide's [backup, restore and migration
  section](docs/deployed/deployment.md) covers the restore procedure and how an upgrade
  changes the file.

## Admin tools: list users and reset a password

In password mode an administrator can list users and reset another user's password from the
**Account security** section of the Settings panel, or **over HTTP** for scripts
(`/auth/users` is a field-whitelisted list, `/auth/users/password` is the reset). Both routes
behave identically, and every authenticated state-changing POST is checked against its `Origin`,
so a script must send one (there is no exemption):

```sh
# List users (admin session cookie in jar).
curl -s -H "Origin: https://dsh.example.com" -b jar https://dsh.example.com/auth/users

# Reset someone's password. `code` is required only when YOUR own account has TOTP enabled.
curl -s -H "Origin: https://dsh.example.com" -b jar \
  -d "target=alice&password=<new>&confirm=<new>&code=<your-totp>" \
  https://dsh.example.com/auth/users/password
```

A request without an `Origin`, or with one that does not match the instance, is rejected with
`403` (fail-closed); the only other accepted signal is the browser's own
`Sec-Fetch-Site: same-origin`. **Configure `publicHost`** when a reverse proxy rewrites `Host`:
without it the server cannot derive its own origin, and the change/reset endpoints then accept
`Sec-Fetch-Site: same-origin` alone, which the commands above do not send. Write it **with the
scheme** (`https://dsh.example.com`) when TLS terminates at the proxy: with a bare `host:port` the
scheme is inferred from whether the incoming connection itself is TLS, so an http hop from the
proxy makes script `Origin` checks fail (browsers are unaffected).

The reset marks the target account as "must change password" and revokes every session that
user had (the acting admin's own session is untouched). At the target's next sign-in they get a
**restricted session** (15 minutes, never renewed): it can reach only the plugin's own password
form at `GET /auth/password` and nothing else, not even the host UI. That form is
server-rendered and works without JavaScript (no external assets, no script); submitting it
still requires the current password, and success clears the mark and signs the user out so they
can sign in normally. A reset does **not** touch the target's TOTP secret, and resetting a
disabled account does not let it sign in: the login path rejects disabled users, so run
`dsh-auth user enable <name>` first. The full contract is in
[the admin reset note](.agents/notes/implemented/feature/2026-09-24-admin-password-reset.md).

## Bundled configuration skill

The package ships a configuration quick-reference skill at
`.agents/skills/dsh-auth-gate-config/` (this page). Install it into the
user-level dsh skill root so agents on the deployment side can answer
"what configuration does auth-gate support?" directly:

```sh
pnpm --dir "${DSH_HOME:-$HOME/.dsh}/profiles/<profile>" exec dsh-auth skill install [--force]
```

It copies the skill to `$DSH_HOME/skills/dsh-auth-gate-config/`, which
dsh's skill discovery picks up automatically. Re-running without
`--force` keeps any local edits to the skill; use `--force` to refresh it
from the package.

The skill is a **user-only skill** (`disable-model-invocation: true` in its
frontmatter): it stays out of the model's auto-invocable skill catalog so it is
not injected into every agent turn, and you open it explicitly from the skill
panel whenever you need the config reference (the UI marks it `user-only`).
If you prefer the agent to answer configuration questions automatically,
remove that frontmatter field after installation.

## Troubleshooting

### `dsh-auth: command not found`

`dsh plugin --profile web add dsh-auth-gate` installs the package into the
profile's `node_modules` (`$DSH_HOME/profiles/web/node_modules/dsh-auth-gate`,
default `~/.dsh/...`), but nothing is added to your shell's `PATH`, so the CLI
binary is not callable by name. This only affects the CLI — the plugin itself
runs fine. Pick one:

1. **Call it through the profile (recommended).** `dsh plugin` already requires
   pnpm, so the CLI resolves from the same place the plugin lives:

   ```sh
   pnpm --dir "${DSH_HOME:-$HOME/.dsh}/profiles/web" exec dsh-auth user add admin --password-stdin
   pnpm --dir "${DSH_HOME:-$HOME/.dsh}/profiles/web" exec dsh-auth user list
   ```

   Optionally, once per shell session:

   ```sh
   alias dsh-auth='pnpm --dir "${DSH_HOME:-$HOME/.dsh}/profiles/web" exec dsh-auth'
   ```

2. **Direct node invocation** (no pnpm needed at runtime):

   ```sh
   node "$DSH_HOME/profiles/web/node_modules/dsh-auth-gate/lib/cli.js" user add admin --password-stdin
   ```

3. **Install the package globally**, then `dsh-auth` is on your PATH:

   ```sh
   npm install -g dsh-auth-gate
   dsh-auth user add admin --password-stdin
   ```

Whichever way you call it, the CLI manages the same shared user list
(`$DSH_HOME/auth/users.yaml`, fallback `~/.dsh/auth/users.yaml`) that the plugin
reads — the global copy is just a launcher.

### Opening dsh from another site

Cross-site top-level navigations (a link on another site, or `127.0.0.1` to `localhost`) carry the
`SameSite=Lax` session cookie but not dsh web's own `SameSite=Strict` cookie. For a
request the gate allows, it answers with a tiny same-origin page that re-navigates to the
same URL, so the second request carries both cookies. You may see a brief blank flash; no action is
needed. Without JavaScript, click the `Continue` link.

### The session cookie does not stick on plain HTTP

With `cookieSecure: true`, the default, the browser is told to store the session cookie
for HTTPS only. On a plain `http://` site the login submits, the server answers normally,
and the browser then drops the cookie, so you land back on the login page with no
session. Set `cookieSecure: false` for a plain-http test instance and keep it `true`
wherever TLS terminates in front of dsh. The same trap bites twice when
`$DSH_HOME/cordis.patch.yml`, a layer every profile shares, sets `true` while a test
profile sets `false`: boot the test profile with `--patch` to override it.

### The launch URL no longer signs me in

That is expected once the instance is configured. The launch token only opens the
first-run wizard, and the wizard closes that window the moment a token or a user exists;
afterwards the request goes to `/auth/bootstrap?token=...`, that endpoint finds the
instance configured, and it answers `302 /auth/login?next=%2F` without setting a cookie,
exactly as before the wizard existed. Sign in on the login page instead. Nothing is lost:
to open the wizard again, remove the saved token (or leave `users.yaml` with no users) and
restart dsh.

### The launch link lands on the login page right after a restart

dsh opens the launch URL while the credentials service may still be starting up. Until
that service answers, the plugin cannot tell "not configured" from "cannot read the
configuration", so it fails closed and shows the login page. Reload the link once the
instance has finished booting: on a truly unconfigured instance the wizard opens, and on a
configured one the login page is the correct destination.

## Deployment

- [Reverse-proxy deployment guide](docs/deployed/reverse-proxy.md) — Caddy/nginx
  setups, the browser-trust fence gotcha (Settings-page `403`s behind a proxy,
  and why auth alone doesn't fix them), and the recommended semi-shell
  topology.
- [`docs/deployed/deployment.md`](docs/deployed/deployment.md) — ops checklist, acceptance steps
  (A–J), backup and restore, and troubleshooting.

## Authenticated local proxy (optional)

> ⚠️ **Known limitation (unaffected by any auth-gate release)**: dsh's settings pages
> ("Settings -> Models", etc.) are editable only when the page origin is loopback
> (`localhost`/`127.x`). This is a dsh client-side boundary (`isLoopback`), orthogonal to
> authentication — on a domain page the settings dialog reports
> "settings are unavailable in this browser" and providers/credentials cannot be edited;
> upgrading dsh-auth-gate does not change that. To edit configuration, use this local proxy,
> or open `http://127.0.0.1:3080` on the server itself. Chatting and model selection on the
> domain page are unaffected.

> After the semi-shell fixed the server-side `/api` fence, dsh's **client** still requires
> "page origin must be loopback"; the local proxy provides a loopback page entry on the user's
> machine, used together with auth-gate so remote config editing stays authenticated
> end-to-end, without touching dsh sources. Full design: [docs/deployed/local-proxy.md](docs/deployed/local-proxy.md).

- Zero-dependency Node bin (`dsh-auth-proxy`): strictly bound to `127.0.0.1`, stateless
  pass-through for pages/API, `events.mux`/`events.host` WebSocket tunneling, and
  stripping of the `Secure` attribute from `Set-Cookie` (Safari fallback).
- Authentication reuses auth-gate (password and token modes): the login page and session
  cookies pass through untouched.
- **Security boundary (deny-list, Phase 2.1)**: combined with `--mark-proxy`, the server-side
  guard answers `403` for marked requests hitting `host.pickDirectory`/`host.openPath`/
  `settings.openDocument`/`llm.discoverModels`, so a remote authenticated user cannot reach
  the host's native capabilities; unmarked traffic behaves exactly as if the proxy were not
  deployed.

```sh
dsh-auth-proxy --listen 127.0.0.1:8443 --target https://your-domain.example --mark-proxy
# Open http://127.0.0.1:8443 in the browser -> log in -> "Settings -> Models" is editable
```

systemd example: `deploy/systemd/dsh-auth-proxy.service.example`.

## Notes & limitations

The short list; the full version, including the mechanisms and the decision records
behind them, is in `docs/deployed/known-limitations.md`.

- Disabling a user only stops **new** logins; sessions already issued are revoked by the
  periodic sweep (`revokeSweepMs`, 5 s by default - with `0` they stay valid until they
  expire).
- Login rate limiting and the TOTP replay guard reset when the server restarts.
- Behind a reverse proxy, set `clientIpHeader` (and `trustedProxyCidrs`): otherwise all
  clients share one lockout bucket, and login plus the self-service change each have their
  own, so both are affected.
- A password change reports success even if revoking the old sessions fails; the failure is
  logged at error level and the old cookie stays valid until its session TTL.
- The `Origin` check covers the two authenticated state-changing POSTs only: `POST /auth/login`
  keeps `SameSite=Lax` as its only cross-site defence, and a reset whose session revocation
  fails still answers `200` with `sessionsRevoked:false` (plus an error log), so a stale cookie
  can survive until the session TTL expires.
- A reset never touches the target's TOTP secret, and resetting a disabled account does not let
  it sign in (the login path rejects disabled users), so run `dsh-auth user enable <name>` first.
- An administrator without TOTP makes the admin endpoints single-factor; enable TOTP for
  administrators in production.
- The first-run wizard is a one-time window: its bootstrap session lasts at most one hour,
  can only reach `/auth/*`, and closes as soon as a token or a user exists. Removing that
  token (or the last user) and restarting dsh opens it again.
- The wizard assumes a single dsh process, because each process mints its own launch token;
  behind several replicas without sticky routing the request can land on a process that does
  not know the token and falls back to the login page. A credentials service that caches
  values may need a restart before the token saved in the wizard becomes the only credential,
  and dsh versions without `connection.authenticatedUrl` have no wizard at all.
- Language picking covers the plugin's server-rendered pages; DSH's native pairing page
  is still DSH's and follows the browser language, not this switch.
- The plugin protects dsh's web surface only. Keep the OS user and the config files
  private.

## Development

Built on the engineering conventions of
[dsh-plugin-framework](https://github.com/TecFancy/dsh-plugin-framework): barrel-only
cross-slice imports (Feature-Sliced Design layers, checked by Steiger), the `pnpm run verify` gate chain, and decision records. `verify`
runs format / lint / no-emdash / slice / fsd / lock / notes / docs / readme-parity /
type-check / coverage (80% global plus per-path security floors) / build / bundle / host contract;
tests, build and the release flow are
documented in `docs/conventions.md`.

## License

[MIT](./LICENSE)
