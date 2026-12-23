import type { ServerResponse } from "node:http";
/** Languages the server-rendered pages are translated into. */
export type Language = "en" | "zh";
export declare const DEFAULT_LANGUAGE: Language;
/** 365 days: a display preference, refreshed whenever the switch is clicked. */
export declare const LANGUAGE_COOKIE_MAX_AGE_SECONDS = 31536000;
/**
 * Display-preference cookie name. It is derived by appending `_lang` to the session
 * cookie name, so it can never equal the session cookie (with the default
 * `dsh_auth` it is `dsh_auth_lang`; a configured session cookie named
 * `dsh_auth_lang` gets `dsh_auth_lang_lang`, never a collision).
 */
export declare function languageCookieName(sessionCookieName: string): string;
/** Strict whitelist for `?lang=`: accepts `zh`/`en` case-insensitively, nothing else. */
export declare function languageFromQueryValue(value: string | null | undefined): Language | undefined;
/** Strict whitelist for the stored preference: only the exact lowercase values. */
export declare function languageFromCookieHeader(cookieHeader: string | undefined, sessionCookieName: string): Language | undefined;
/**
 * Parse an `Accept-Language` header into a supported language.
 *
 * Pure and never throws. Comma-separated ranges; tags are lowercased; `zh`/`zh-*`
 * map to `zh`, `en`/`en-*` to `en`; `*`, unknown tags, malformed `q` parameters,
 * repeated `q` parameters and `q=0` are dropped. A `q` value follows the RFC
 * qvalue grammar strictly: `0` / `0.x` (up to 3 digits) / `1` / `1.0` (up to 3
 * zeros); a bare `q` without `=`, an empty value, `1.1`, `0.1234`, `0x1`, `1e0`
 * and `+1` are malformed and drop that range. A range with no `q` parameter
 * defaults to 1; other parameters are ignored. The highest `q` among supported
 * languages wins, ties go to the range that appeared first, and no match falls back
 * to `en`.
 */
export declare function parseAcceptLanguage(header: string | undefined): Language;
/** Request shape needed for language resolution; `IncomingMessage` satisfies it. */
export interface LanguageRequest {
    readonly headers: {
        readonly cookie?: string | undefined;
        readonly "accept-language"?: string | string[] | undefined;
    };
}
/**
 * Language for a request: stored cookie first, then `Accept-Language`, then `en`.
 * Query parameters are deliberately not consulted here (POSTs ignore `?lang=`; GET
 * switches handle a valid `?lang=` before calling this).
 */
export declare function requestLanguage(req: LanguageRequest, sessionCookieName: string): Language;
/** `html lang` attribute value; matches the client half's locale convention. */
export declare function htmlLang(language: Language): string;
export declare function buildLanguageCookie(language: Language, sessionCookieName: string, cookieSecure: boolean): string;
/** Canonical `/auth/login` location for the redirect after a `?lang=` switch. */
export declare function loginLanguageSwitchLocation(query: URLSearchParams): string;
/** Switch link for a rendered login card; `next` is already validated by the caller. */
export declare function loginLanguageHref(next: string, language: Language, options?: {
    readonly stage?: "password" | undefined;
    readonly notice?: boolean | undefined;
}): string;
/** Canonical `/auth/password` location for the redirect after a `?lang=` switch. */
export declare function passwordLanguageSwitchLocation(query: URLSearchParams): string;
/** Switch link for the self-service password page; preserves the whitelisted notice. */
export declare function passwordLanguageHref(language: Language, options?: {
    readonly notice?: boolean | undefined;
}): string;
/** Canonical `/auth/setup` location for the redirect after a `?lang=` switch. */
export declare function setupLanguageSwitchLocation(): string;
/** Switch link for the first-run wizard and configured pages. */
export declare function setupLanguageHref(language: Language): string;
export interface LanguageSwitchResponse {
    readonly sessionCookieName: string;
    readonly cookieSecure: boolean;
    readonly language: Language;
    readonly location: string;
}
/**
 * Complete a GET `?lang=` switch: persist the preference, then redirect to the
 * canonical page (the validated whitelist only; the raw `req.url` is never used).
 * `Set-Cookie` is set before `writeHead`; the response is uncached and suppresses
 * the Referer.
 */
export declare function sendLanguageSwitch(res: ServerResponse, input: LanguageSwitchResponse): void;
