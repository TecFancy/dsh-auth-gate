import type { Language } from "./language.js";
import { EN_COPY, type CopyKey } from "./copy-en.js";
import { ZH_COPY } from "./copy-zh.js";

export type { CopyKey };
export { EN_COPY, ZH_COPY };

/** Every dictionary for a supported language; both carry the same key set. */
export const COPY: Readonly<Record<Language, Readonly<Record<CopyKey, string>>>> = {
  en: EN_COPY,
  zh: ZH_COPY,
};

export function copyFor(language: Language): Readonly<Record<CopyKey, string>> {
  return COPY[language];
}

/** Fill `{name}` placeholders from a fixed template; unknown placeholders stay literal. */
export function formatCopy(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = values[name];
    return value === undefined ? match : String(value);
  });
}
