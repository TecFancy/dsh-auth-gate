import { CARD_STYLE, EYE_CLOSED_SVG, EYE_OPEN_SVG, EYE_SCRIPT } from "./login-page-assets.js";
import { escapeHtml } from "./html-escape.js";
import { languageSwitchHtml } from "./language-switch.js";
import {} from "./passkey-login.js";
import { DEFAULT_LANGUAGE, copyFor, htmlLang, loginLanguageHref, } from "../i18n/index.js";
import { LOGIN_PATH } from "../protocol/index.js";
/** host 只做安全帽：防超长头撑爆页面；视觉截断交给 CSS（ellipsis + title 全文）。 */
const HOST_MAX_LENGTH = 253;
/** 可选的页面片段：缺省/空串时一个字节都不注入，旧页面因此保持逐字不变。 */
function blockHtml(value) {
    return value === undefined || value === "" ? "" : `${value}\n`;
}
export function languageOf(options) {
    return options?.language ?? DEFAULT_LANGUAGE;
}
/** 原生登录入口链接与下一步提示；没有开关注入 href 时返回 undefined，旧页面保持逐字不变。 */
export function nativeLoginFragment(options) {
    const href = options?.nativeLoginHref;
    if (href === undefined || href === "")
        return undefined;
    const copy = copyFor(languageOf(options));
    return `<a class="back" href="${escapeHtml(href)}">${copy["login.nativePairLink"]}</a>
<p class="hint">${copy["login.nativePairHint"]}</p>`;
}
function fieldsHtml(fields, hasError, copy) {
    return fields
        .map((field) => {
        const autofocusAttr = field.autofocus === true ? " autofocus" : "";
        const classAttr = field.className === undefined ? "" : ` class="${field.className}"`;
        const invalidAttr = hasError && field.invalid === true ? ' aria-invalid="true" aria-describedby="err"' : "";
        const extraAttr = field.attrs === undefined ? "" : ` ${field.attrs}`;
        const valueAttr = field.value === undefined || field.value === ""
            ? ""
            : ` value="${escapeHtml(field.value)}"`;
        const input = `<input id="${field.id}"${classAttr} type="${field.type}" name="${field.name}"${valueAttr} autocomplete="${field.autocomplete}" placeholder="${escapeHtml(field.placeholder)}" required${autofocusAttr}${invalidAttr}${extraAttr}>`;
        if (field.type === "password") {
            return `<div class="field"><label for="${field.id}">${escapeHtml(field.label)}</label><span class="pw">${input}<button type="button" class="eye" data-toggle="${field.id}" aria-label="${escapeHtml(copy["login.showPassword"])}" aria-pressed="false"><span class="eye-open">${EYE_OPEN_SVG}</span><span class="eye-closed" hidden>${EYE_CLOSED_SVG}</span></button></span></div>`;
        }
        return `<div class="field"><label for="${field.id}">${escapeHtml(field.label)}</label>${input}</div>`;
    })
        .join("");
}
function metaHtml(next, opts, copy, language) {
    const hasNotice = opts.notice !== undefined && opts.notice !== "";
    const switchHtml = languageSwitchHtml({
        language,
        enHref: loginLanguageHref(next, "en", { stage: opts.stage, notice: hasNotice }),
        zhHref: loginLanguageHref(next, "zh", { stage: opts.stage, notice: hasNotice }),
    });
    return `<div class="meta">${switchHtml}<a href="https://github.com/TecFancy/dsh-auth-gate" target="_blank" rel="noopener">${escapeHtml(copy["login.meta"])}</a></div>`;
}
function headHtml(opts, copy) {
    const host = (opts.host ?? "").trim().slice(0, HOST_MAX_LENGTH);
    const hostHtml = host === ""
        ? ""
        : `<p class="host" title="${escapeHtml(host)}" dir="ltr"><span class="mark" aria-hidden="true"></span>${escapeHtml(host)}</p>`;
    const whoHtml = opts.who === undefined || opts.who === ""
        ? ""
        : `<p class="who">${escapeHtml(copy["login.whoPrefix"])}${escapeHtml(opts.who)}</p>`;
    return `${hostHtml}${whoHtml}`;
}
/** 渲染公共卡片骨架（kicker/host/错误槽/hint/表单/页脚），全部动态文本 HTML-escape。 */
export function renderLoginCard(spec) {
    const opts = spec.options ?? {};
    const language = languageOf(opts);
    const copy = copyFor(language);
    // P1.1：原因提示（改密后跳回登录页时说明"为什么"）。排在 error 之前：两者同时出现
    // （理论上不会）时先读原因再读失败信息，比"先报错再祝贺"顺。
    const noticeHtml = opts.notice === undefined || opts.notice === ""
        ? ""
        : `<p class="notice" role="status">${escapeHtml(opts.notice)}</p>`;
    const errorHtml = spec.error === undefined
        ? ""
        : `<p class="error" id="err" role="alert">${escapeHtml(spec.error)}</p>`;
    const hintHtml = spec.hint === undefined ? "" : `<p class="hint">${escapeHtml(spec.hint)}</p>`;
    const fields = fieldsHtml(spec.fields, spec.error !== undefined, copy);
    const resetHtml = opts.resetHref === undefined
        ? ""
        : `<a class="back" href="${escapeHtml(opts.resetHref)}">${escapeHtml(copy["login.resetLink"])}</a>`;
    // 缺省时逐字保持旧页面：不注入空行/空样式，既有页面快照断言不受影响。
    const styleHtml = spec.style ?? "";
    // 失败页标题前缀（可达性）：整页导航后已填充的 role="alert" 常不被读屏播报
    // （APG/MDN/ARIA19 一致），GOV.UK 的做法是让 <title> 先说 "Error:"。
    const docTitle = spec.error === undefined ? spec.title : `${copy["login.errorPrefix"]}${spec.title}`;
    // passkey-only 页没有可提交字段：不渲染 <form>，片段直接进卡片主体。
    const bodyHtml = spec.form === false
        ? `${noticeHtml}${errorHtml}${hintHtml}${blockHtml(spec.afterForm)}`
        : `<form method="post" action="${LOGIN_PATH}">
<input type="hidden" name="next" value="${escapeHtml(spec.next)}">
${noticeHtml}${errorHtml}${hintHtml}${fields}
<button type="submit">${escapeHtml(spec.submitLabel)}</button>
</form>
${blockHtml(spec.afterForm)}`;
    return `<!doctype html>
<html lang="${htmlLang(language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(docTitle)}</title>
<style>${CARD_STYLE}${styleHtml}</style>
</head>
<body>
<main class="card">
<div class="head">
<h1 class="kicker">${escapeHtml(spec.kicker)}</h1>${headHtml(opts, copy)}
</div>
${bodyHtml}${resetHtml}
${metaHtml(spec.next, opts, copy, language)}
</main>
${spec.script ?? EYE_SCRIPT}
</body>
</html>
`;
}
