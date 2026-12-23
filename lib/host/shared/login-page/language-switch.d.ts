import { type Language } from "../i18n/index.js";
/**
 * Styles for the visible language switch. It is appended to `CARD_STYLE` (so every card
 * and the setup wizard get it) and also added to the self-service password page's inline
 * stylesheet; all colors come from the existing light/dark theme tokens.
 */
export declare const LANGUAGE_SWITCH_STYLE = "\n.lang{display:flex;justify-content:center;gap:10px;margin-bottom:6px}\n.lang a{color:var(--muted);text-decoration:none}\n.lang a[aria-current=true]{color:var(--ink);font-weight:600}\n.lang a:focus-visible{outline:2px solid var(--focus);outline-offset:3px;border-radius:4px}\n@media (hover:hover) and (pointer:fine){.lang a:hover{color:var(--ink);text-decoration:underline;text-underline-offset:3px}}\n";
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
export declare function languageSwitchHtml(options: LanguageSwitchOptions): string;
