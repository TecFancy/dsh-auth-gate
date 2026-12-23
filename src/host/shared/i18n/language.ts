import type { ServerResponse } from "node:http";
import { buildCookie, parseCookieHeader, validateNext } from "../http/index.js";
import {
  LOGIN_PATH,
  PASSWORD_CHANGED_NOTICE,
  PASSWORD_PATH,
  SETUP_PATH,
} from "../protocol/index.js";

/** Languages the server-rendered pages are translated into. */
export type Language = "en" | "zh";

export const DEFAULT_LANGUAGE: Language = "en";

/** 365 days: a display preference, refreshed whenever the switch is clicked. */
export const LANGUAGE_COOKIE_MAX_AGE_SECONDS = 31_536_000;

/**
 * Display-preference cookie name. It is derived by appending `_lang` to the session
 * cookie name, so it can never equal the session cookie (with the default
 * `dsh_auth` it is `dsh_auth_lang`; a configured session cookie named
 * `dsh_auth_lang` gets `dsh_auth_lang_lang`, never a collision).
 */
export function languageCookieName(sessionCookieName: string): string {
  return `${sessionCookieName}_lang`;
}

/** Strict whitelist for `?lang=`: accepts `zh`/`en` case-insensitively, nothing else. */
export function languageFromQueryValue(value: string | null | undefined): Language | undefined {
  if (value === null || value === undefined) return undefined;
  const normalized = value.toLowerCase();
  return normalized === "zh" || normalized === "en" ? normalized : undefined;
}

/** Strict whitelist for the stored preference: only the exact lowercase values. */
export function languageFromCookieHeader(
  cookieHeader: string | undefined,
  sessionCookieName: string,
): Language | undefined {
  const value = parseCookieHeader(cookieHeader, languageCookieName(sessionCookieName));
  if (value === "zh" || value === "en") return value;
  return undefined;
}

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
export function parseAcceptLanguage(header: string | undefined): Language {
  if (header === undefined || header.trim() === "") return DEFAULT_LANGUAGE;
  let best: Language | undefined;
  let bestQuality = -1;
  for (const part of header.split(",")) {
    const segments = part.split(";");
    const tag = (segments[0] ?? "").trim().toLowerCase();
    const language = languageOfTag(tag);
    if (language === undefined) continue;
    const quality = qualityOf(segments.slice(1));
    if (quality === undefined || quality <= 0) continue;
    if (quality > bestQuality) {
      best = language;
      bestQuality = quality;
    }
  }
  return best ?? DEFAULT_LANGUAGE;
}

function languageOfTag(tag: string): Language | undefined {
  if (tag === "zh" || tag.startsWith("zh-")) return "zh";
  if (tag === "en" || tag.startsWith("en-")) return "en";
  return undefined;
}

/** RFC 9110 qvalue: 0 / 0.x (max 3 digits) / 1 / 1.0 (max 3 zeros). */
const QVALUE = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/;

function qualityOf(parameters: readonly string[]): number | undefined {
  let raw: string | undefined;
  for (const parameter of parameters) {
    const eq = parameter.indexOf("=");
    if (eq === -1) {
      // A bare `q` (or `q;...`) is a malformed q parameter, not a missing one:
      // drop the whole range instead of treating it as the default weight 1.
      if (parameter.trim().toLowerCase() === "q") return undefined;
      continue;
    }
    if (parameter.slice(0, eq).trim().toLowerCase() !== "q") continue;
    // Scan every parameter: a repeated q is rejected regardless of either value,
    // and a later malformed q must not be hidden behind an earlier valid one.
    if (raw !== undefined) return undefined;
    raw = parameter.slice(eq + 1).trim();
    if (!QVALUE.test(raw)) return undefined;
  }
  if (raw === undefined) return 1;
  const quality = Number(raw);
  return quality > 0 ? quality : undefined;
}

/** Request shape needed for language resolution; `IncomingMessage` satisfies it. */
export interface LanguageRequest {
  readonly headers: {
    readonly cookie?: string | undefined;
    readonly "accept-language"?: string | string[] | undefined;
  };
}

function headerValue(value: string | string[] | undefined): string | undefined {
  if (value === undefined) return undefined;
  return Array.isArray(value) ? value.join(",") : value;
}

/**
 * Language for a request: stored cookie first, then `Accept-Language`, then `en`.
 * Query parameters are deliberately not consulted here (POSTs ignore `?lang=`; GET
 * switches handle a valid `?lang=` before calling this).
 */
export function requestLanguage(req: LanguageRequest, sessionCookieName: string): Language {
  const fromCookie = languageFromCookieHeader(headerValue(req.headers.cookie), sessionCookieName);
  if (fromCookie !== undefined) return fromCookie;
  return parseAcceptLanguage(headerValue(req.headers["accept-language"]));
}

/** `html lang` attribute value; matches the client half's locale convention. */
export function htmlLang(language: Language): string {
  return language === "zh" ? "zh-CN" : "en";
}

export function buildLanguageCookie(
  language: Language,
  sessionCookieName: string,
  cookieSecure: boolean,
): string {
  return buildCookie(
    languageCookieName(sessionCookieName),
    language,
    LANGUAGE_COOKIE_MAX_AGE_SECONDS,
    cookieSecure,
  );
}

function locationWithParams(path: string, parts: readonly string[]): string {
  return parts.length === 0 ? path : `${path}?${parts.join("&")}`;
}

/** Canonical `/auth/login` location for the redirect after a `?lang=` switch. */
export function loginLanguageSwitchLocation(query: URLSearchParams): string {
  const parts: string[] = [];
  const rawNext = query.get("next");
  if (rawNext !== null) parts.push(`next=${encodeURIComponent(validateNext(rawNext))}`);
  if (query.get("stage") === "password") parts.push("stage=password");
  if (query.get("notice") === PASSWORD_CHANGED_NOTICE) {
    parts.push(`notice=${encodeURIComponent(PASSWORD_CHANGED_NOTICE)}`);
  }
  return locationWithParams(LOGIN_PATH, parts);
}

/** Switch link for a rendered login card; `next` is already validated by the caller. */
export function loginLanguageHref(
  next: string,
  language: Language,
  options: { readonly stage?: "password" | undefined; readonly notice?: boolean | undefined } = {},
): string {
  const parts = [`next=${encodeURIComponent(next)}`];
  if (options.stage === "password") parts.push("stage=password");
  if (options.notice === true) parts.push(`notice=${encodeURIComponent(PASSWORD_CHANGED_NOTICE)}`);
  parts.push(`lang=${language}`);
  return locationWithParams(LOGIN_PATH, parts);
}

/** Canonical `/auth/password` location for the redirect after a `?lang=` switch. */
export function passwordLanguageSwitchLocation(query: URLSearchParams): string {
  const parts: string[] = [];
  if (query.get("notice") === PASSWORD_CHANGED_NOTICE) {
    parts.push(`notice=${encodeURIComponent(PASSWORD_CHANGED_NOTICE)}`);
  }
  return locationWithParams(PASSWORD_PATH, parts);
}

/** Switch link for the self-service password page; preserves the whitelisted notice. */
export function passwordLanguageHref(
  language: Language,
  options: { readonly notice?: boolean | undefined } = {},
): string {
  const parts: string[] = [];
  if (options.notice === true) parts.push(`notice=${encodeURIComponent(PASSWORD_CHANGED_NOTICE)}`);
  parts.push(`lang=${language}`);
  return locationWithParams(PASSWORD_PATH, parts);
}

/** Canonical `/auth/setup` location for the redirect after a `?lang=` switch. */
export function setupLanguageSwitchLocation(): string {
  return SETUP_PATH;
}

/** Switch link for the first-run wizard and configured pages. */
export function setupLanguageHref(language: Language): string {
  return `${SETUP_PATH}?lang=${language}`;
}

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
export function sendLanguageSwitch(res: ServerResponse, input: LanguageSwitchResponse): void {
  res.setHeader("cache-control", "no-store");
  res.setHeader("referrer-policy", "no-referrer");
  res.setHeader(
    "set-cookie",
    buildLanguageCookie(input.language, input.sessionCookieName, input.cookieSecure),
  );
  res.writeHead(302, { location: input.location });
  res.end();
}
