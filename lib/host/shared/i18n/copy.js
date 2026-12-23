import { EN_COPY } from "./copy-en.js";
import { ZH_COPY } from "./copy-zh.js";
export { EN_COPY, ZH_COPY };
/** Every dictionary for a supported language; both carry the same key set. */
export const COPY = {
    en: EN_COPY,
    zh: ZH_COPY,
};
export function copyFor(language) {
    return COPY[language];
}
/** Fill `{name}` placeholders from a fixed template; unknown placeholders stay literal. */
export function formatCopy(template, values) {
    return template.replace(/\{(\w+)\}/g, (match, name) => {
        const value = values[name];
        return value === undefined ? match : String(value);
    });
}
