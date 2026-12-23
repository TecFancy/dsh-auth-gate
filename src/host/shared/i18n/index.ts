/**
 * shared/i18n segment public API: language resolution (query, cookie, Accept-Language),
 * the display-preference cookie, canonical language-switch redirect/link helpers, and the
 * server-rendered copy dictionaries.
 *
 * The language cookie is a display preference only; it never participates in
 * authentication, session, TOTP or passkey checks.
 * Explicit export list: register new exports here.
 */
export {
  DEFAULT_LANGUAGE,
  LANGUAGE_COOKIE_MAX_AGE_SECONDS,
  buildLanguageCookie,
  htmlLang,
  languageCookieName,
  languageFromCookieHeader,
  languageFromQueryValue,
  loginLanguageHref,
  loginLanguageSwitchLocation,
  parseAcceptLanguage,
  passwordLanguageHref,
  passwordLanguageSwitchLocation,
  requestLanguage,
  sendLanguageSwitch,
  setupLanguageHref,
  setupLanguageSwitchLocation,
} from "./language.js";
export type { Language, LanguageRequest, LanguageSwitchResponse } from "./language.js";
export { COPY, COPY as DICTIONARIES, EN_COPY, ZH_COPY, copyFor, formatCopy } from "./copy.js";
export type { CopyKey } from "./copy.js";
