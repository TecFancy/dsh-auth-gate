import { copyFor, type Language } from "../i18n/index.js";
import { escapeHtml } from "./html-escape.js";

/**
 * Styles for the visible language switch. It is appended to `CARD_STYLE` (so every card
 * and the setup wizard get it) and also added to the self-service password page's inline
 * stylesheet; all colors come from the existing light/dark theme tokens.
 */
export const LANGUAGE_SWITCH_STYLE = `
.lang{display:flex;justify-content:center;gap:10px;margin-bottom:6px}
.lang a{color:var(--muted);text-decoration:none}
.lang a[aria-current=true]{color:var(--ink);font-weight:600}
.lang a:focus-visible{outline:2px solid var(--focus);outline-offset:3px;border-radius:4px}
@media (hover:hover) and (pointer:fine){.lang a:hover{color:var(--ink);text-decoration:underline;text-underline-offset:3px}}
`;

export interface LanguageSwitchOptions {
  readonly language: Language;
  readonly enHref: string;
  readonly zhHref: string;
}

/**
 * Visible two-link language switch: fixed labels `English` / `中文`, real anchors (keyboard
 * reachable, no JS, no external resource), and `aria-current="true"` on the active one.
 * The hrefs are built by the caller from validated route parameters and escaped here.
 */
export function languageSwitchHtml(options: LanguageSwitchOptions): string {
  const label = copyFor(options.language)["common.languageLabel"];
  const enCurrent = options.language === "en" ? ' aria-current="true"' : "";
  const zhCurrent = options.language === "zh" ? ' aria-current="true"' : "";
  return (
    `<nav class="lang" aria-label="${escapeHtml(label)}">` +
    `<a href="${escapeHtml(options.enHref)}" lang="en" hreflang="en"${enCurrent}>English</a>` +
    `<a href="${escapeHtml(options.zhHref)}" lang="zh" hreflang="zh"${zhCurrent}>中文</a></nav>`
  );
}
