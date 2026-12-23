import type { Language } from "./language.js";
import { EN_COPY, type CopyKey } from "./copy-en.js";
import { ZH_COPY } from "./copy-zh.js";
export type { CopyKey };
export { EN_COPY, ZH_COPY };
/** Every dictionary for a supported language; both carry the same key set. */
export declare const COPY: Readonly<Record<Language, Readonly<Record<CopyKey, string>>>>;
export declare function copyFor(language: Language): Readonly<Record<CopyKey, string>>;
/** Fill `{name}` placeholders from a fixed template; unknown placeholders stay literal. */
export declare function formatCopy(template: string, values: Readonly<Record<string, string | number>>): string;
