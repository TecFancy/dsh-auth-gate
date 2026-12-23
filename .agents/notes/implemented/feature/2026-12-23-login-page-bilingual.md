# Agent Note: Bilingual server-rendered login and first-run pages

Status: implemented

English | [中文](2026-12-23-login-page-bilingual.zh.md)

## Problem

The plugin's server-rendered pages were English-only: the token and password cards at
`/auth/login`, the TOTP challenge, the passkey and passkey-only variants, the 401/429/403
failure cards, the first-run wizard at `/auth/setup`, the token result page and the
self-service change-password page at `/auth/password`. DSH's own "Connect to this host"
pairing page follows the browser language, so a Chinese user met a Chinese page on the
native entry and an English card on this plugin's entry. The notice and error copy were
compiled English constants, with no way to switch language and no persisted preference.

## Decision

Add a display-language layer in `src/host/shared/i18n/` and localize every
server-rendered surface owned by this plugin:

- Server-rendered pages resolve language as: a valid `?lang=zh|en` (case-normalized,
  strict whitelist) on GET > the language cookie > `Accept-Language` > English. POST
  requests ignore `?lang=` and use the cookie then `Accept-Language`; invalid values are
  ignored and render normally. `Accept-Language` is parsed by a pure, non-throwing
  function: comma-separated, lowercased tags, `zh`/`zh-*` to `zh`, `en`/`en-*` to
  `en`, `*` ignored, missing `q` is 1, and a present `q` must match the RFC qvalue
  grammar (`0`, `0.x` with at most 3 digits, `1`, `1.0` with at most 3 zeros): a bare
  `q` without `=`, an empty/hex/exponent/signed/over-precise/out-of-range value, a
  repeated `q` parameter (regardless of either value) and `q=0` drop the range; other
  parameters are ignored. The highest `q` among supported languages wins and ties keep
  header order.
- The preference cookie is `<cookieName>_lang`: `dsh_auth_lang` under the default
  `cookieName`, and appending the suffix guarantees it never equals the session cookie
  (with `cookieName: "dsh_auth_lang"` it becomes `dsh_auth_lang_lang`). It holds only
  `zh` or `en`, uses the shared `buildCookie` flags (`Max-Age=31536000; Path=/; HttpOnly;
  SameSite=Lax`, plus `Secure` when `cookieSecure` is true, never `Domain`), and is
  written only by an explicit valid `?lang=` GET. It is a display preference only and
  never participates in gate, session, TOTP or passkey authentication.
- A GET carrying a valid `?lang=` answers `302` to the canonical URL built from
  `src/protocol/` path constants and only validated whitelisted parameters: on
  `/auth/login` that is `next` (after `validateNext`), exact `stage=password` and exact
  `notice=password-changed`; on `/auth/password` only the whitelisted notice; on
  `/auth/setup` no parameters. The raw `req.url` is never used as a Location. The
  response sets `cache-control: no-store`, `referrer-policy: no-referrer` and
  `Set-Cookie` before `writeHead`. The switch GET does not clear the TOTP challenge
  cookie and has no effect on auth order; only the redirected canonical GET runs the
  existing `stage=password` clear. The TOTP challenge survives a switch, and the
  TOTP card still carries no pairing entry.
- Each SSR card and the setup/change-password pages carry a visible, no-JS language switch
  in the card footer above the brand link: a `<nav class="lang">` with fixed `English`
  and `中文` anchors (`lang`, `hreflang`, `aria-current="true"` on the active one). The
  links are built from the validated `next` and applicable `stage`/`notice` and escaped;
  the change-password page keeps only internal `/auth/password?lang=...` links. The
  one-time token result page is localized but intentionally has no switch link so
  navigation cannot lose the token. `<html lang>` is `en` or `zh-CN`, and the title's
  `Error:` prefix is localized.
- The Chinese copy covers the full login/TOTP/passkey/lockout surface, the password-changed
  notice, the native pairing entry (配对此设备 and the 申请配对 hint), the setup wizard,
  its form errors, the token result and configured pages, and the change-password page.
  English output stays verbatim (including the 1-second singular lockout wording).
  `SUBMIT_SCRIPT`'s pending label now comes from the dictionary rather than a literal.
- In scope: all `/auth/login` cards (token, password, TOTP, passkey, passkey-only and
  its unusable-configuration diagnosis) and all 401/429/403 failure/lockout cards,
  `/auth/setup` (including configured and token result pages), and `/auth/password`.
  Out of scope: DSH's native pairing page (DSH controls its language), the cross-site
  bounce page, plain-text/JSON protocol errors (415/413, 503 store errors, 401
  unauthorized, 403 untrusted origin/already configured), and the client account panels
  (which already follow the host locale).
- The card stylesheet budget moves from 6 KiB (6144 bytes) to 6.5 KiB (6656 bytes): the
  visible switch adds about 0.3 KiB to `CARD_STYLE`. Existing visual and accessibility
  styles (focus rings, `-webkit-font-smoothing`, underline offsets and reduced motion)
  stay intact, and both budget tests and comments are updated together.

## Alternatives considered

- **Follow `Accept-Language` only, with no visible switch.** It matches the DSH native
  page but leaves a user whose browser is set to another language no way to choose, and
  gives no persistent preference. Rejected in favour of an explicit switch layered on the
  same default.
- **Store the preference in `localStorage` and toggle in client JavaScript.** It would
  add a script and state to pages that work without JS, and the server would still have
  to choose the first paint. A cookie written by a GET switch keeps the pages no-JS and
  server-authoritative. Rejected.
- **Use a fixed `dsh_auth_lang` name and rename only on collision.** The fixed name
  collides when a deployment configures `cookieName: "dsh_auth_lang"`; deriving
  `<cookieName>_lang` makes collision impossible for every configured name while keeping
  the default `dsh_auth_lang`. Rejected.
- **Build the switch Location from `req.url` or echo query parameters.** That opens
  reflection and open-redirect paths and would let unknown parameters survive the
  canonical hop. Rebuilding from protocol path constants plus validated whitelisted
  parameters keeps the URL closed. Rejected.
- **Read the language cookie in the gate or fold the language into the session.** A
  display preference is not a credential; involving it in admission or session lifetime
  would add a cookie that changes security decisions for no benefit. Rejected; the cookie
  is read only by the page renderers.
- **Localize the DSH-native pairing page from this plugin.** The plugin does not render
  that page and cannot control its locale; the limitation is documented in the README.
  Rejected.
- **Keep the 6 KiB CSS budget and delete existing styles.** Dropping focus rings or
  font-smoothing to fit a switch would trade accessibility for bytes. The budget was
  raised by 0.5 KiB instead. Rejected.

## Consequences

- Chinese and English are both first-class on every plugin-owned SSR page; a fresh visit
  with no stored preference follows the browser `Accept-Language`, and an explicit switch
  persists for one year. Invalid `?lang=` values never write a cookie or redirect.
- The callback and redirect flow still uses the same status codes, challenge-cookie
  semantics, rate limits, TOTP/passkey checks and session issuance; language selection
  cannot admit, deny or clear authentication state differently.
- The switch is a native link with zero new JS and zero external resources, works with
  keyboard and screen readers, and the one-time token result page cannot navigate away
  through a switch.
- The DSH-native pairing page linked from the card remains in DSH's own locale, so the
  two adjacent surfaces can differ when the browser language and the stored plugin
  preference disagree; the README records this as a known limitation.
- Server-rendered responses remain `cache-control: no-store`, so no `Vary` header is
  needed; the preference cookie is derived from `cookieName` and documented under the
  default name `dsh_auth_lang`.
