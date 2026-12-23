/**
 * shared/login-page segment public API: the server-rendered login, password, TOTP challenge
 * and passkey-only pages, the visible language switch, plus the card stylesheet the first-run
 * wizard reuses so every server-rendered page of this plugin looks the same. Explicit export
 * list: register new exports here.
 */
export { loginPageHtml, passwordLoginPageHtml, totpChallengePageHtml } from "./login-page.js";
export { nativeLoginFragment, renderLoginCard } from "./login-card.js";
export type { FieldSpec, LoginCardOptions, LoginPageOptions } from "./login-card.js";
export {
  PASSKEY_ONLY_ERROR_TEXT,
  PASSKEY_ONLY_HINT,
  PASSKEY_ONLY_NOSCRIPT,
  PASSKEY_ONLY_UNSUPPORTED,
  passkeyOnlyLoginPageHtml,
  passkeyOnlyUnavailablePageHtml,
} from "./passkey-only-login-page.js";
export {
  PASSKEY_BUTTON_TEXT,
  PASSKEY_ERROR_TEXT,
  PASSKEY_STYLE,
  passkeyLoginFragment,
  passkeyLoginScript,
} from "./passkey-login.js";
export type { PasskeyLoginOptions } from "./passkey-login.js";
export {
  CARD_STYLE,
  EYE_CLOSED_SVG,
  EYE_OPEN_SVG,
  EYE_SCRIPT,
  TOTP_SCRIPT,
  submitScript,
} from "./login-page-assets.js";
export { LANGUAGE_SWITCH_STYLE, languageSwitchHtml } from "./language-switch.js";
export type { LanguageSwitchOptions } from "./language-switch.js";
export { escapeHtml } from "./html-escape.js";
export { lockoutMessage } from "./login-page-copy.js";
