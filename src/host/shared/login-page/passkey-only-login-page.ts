/**
 * passkey-only 登录页（`passkey: "required"`）：卡片里没有口令表单，只有通行密钥入口。
 *
 * 三条约束与口令卡同源：
 * - **无 JS 时不能是一张空卡**：按钮默认 `hidden`，由脚本在特性检测通过后显示；因此必须配
 *   `<noscript>` 说明「本实例要求通行密钥且需要 JavaScript」，否则关掉 JS 的用户看到的是
 *   一句提示加一片空白，不知道发生了什么。
 * - **零新增 CSS**：复用 `CARD_STYLE` 与 `PASSKEY_STYLE`（页面样式预算 6.5 KiB，见预算测试）。
 *   按钮因此沿用 `.passkey` 的描边次级样式，而不是口令卡的主按钮样式 - 这是预算换来的
 *   取舍，不是疏忽。
 * - **文案不反射请求**：错误槽只接受本文件的常量。
 */
import { DEFAULT_LANGUAGE, copyFor, formatCopy, type Language } from "../i18n/index.js";
import { PASSKEY_LOGIN_PATH } from "../protocol/index.js";
import { PASSKEY_STYLE, passkeyLoginScript } from "./passkey-login.js";
import { escapeHtml } from "./html-escape.js";
import { nativeLoginFragment, renderLoginCard, type LoginPageOptions } from "./login-card.js";

/** 卡片副标题：一句话说清「为什么没有密码框」。 */
export const PASSKEY_ONLY_HINT = copyFor(DEFAULT_LANGUAGE)["passkey.onlyHint"];

/** 无 JS 时的说明（`<noscript>` 里）。 */
export const PASSKEY_ONLY_NOSCRIPT = copyFor(DEFAULT_LANGUAGE)["passkey.onlyNoscript"];

/** 失败文案：passkey-only 下没有「改用密码」这条退路，不能复用口令卡的文案。 */
export const PASSKEY_ONLY_ERROR_TEXT = copyFor(DEFAULT_LANGUAGE)["passkey.onlyError"];

/** 浏览器不支持 WebAuthn 时的说明（脚本特性检测失败后由 `<noscript>` 之外的静态块承担）。 */
export const PASSKEY_ONLY_UNSUPPORTED = copyFor(DEFAULT_LANGUAGE)["passkey.onlyUnsupported"];

/**
 * WebAuthn 配置失效时的诊断页（`passkey: "required"` 但 `publicHost`/RP ID/origin 不成立）。
 *
 * 这是 issue #133 第 4 点的落点：**配置坏了不恢复口令登录**，而是给一张能诊断的卡。`reason`
 * 是 `PasskeyDisabledReason` 的固定取值（不含配置原文），直接显示给运维看。
 */
function languageOf(options: LoginPageOptions | undefined): Language {
  return options?.language ?? DEFAULT_LANGUAGE;
}

export function passkeyOnlyUnavailablePageHtml(
  reason: string,
  options?: LoginPageOptions,
  next = "/",
): string {
  const language = languageOf(options);
  const copy = copyFor(language);
  return renderLoginCard({
    title: copy["login.title"],
    kicker: copy["login.kicker"],
    hint: copy["passkey.unavailableHint"],
    fields: [],
    submitLabel: "",
    next,
    form: false,
    error: formatCopy(copy["passkey.unavailableError"], { reason }),
    options,
    afterForm: nativeLoginFragment(options),
  });
}

/**
 * passkey-only 登录卡：提示 + 隐藏按钮 + `<noscript>` + 固定错误槽 + 隐藏表单。
 *
 * `error` 只由调用方传本文件的常量（失败页复用同一张卡）。
 */
export function passkeyOnlyLoginPageHtml(
  next: string,
  error?: string,
  options?: LoginPageOptions,
): string {
  const language = languageOf(options);
  const copy = copyFor(language);
  return renderLoginCard({
    title: copy["login.title"],
    kicker: copy["login.kicker"],
    hint: copy["passkey.onlyHint"],
    fields: [],
    submitLabel: "",
    next,
    form: false,
    ...(error === undefined ? {} : { error }),
    options,
    style: PASSKEY_STYLE,
    afterForm: [passkeyOnlyFragment(next, language), nativeLoginFragment(options) ?? ""]
      .filter((part) => part !== "")
      .join("\n"),
    script: passkeyLoginScript(false),
  });
}

/** 按钮 + 无 JS 说明 + 错误槽 + 隐藏表单（字段名与 `PasskeyAssertionRequest` 一一对应）。 */
function passkeyOnlyFragment(next: string, language: Language): string {
  const copy = copyFor(language);
  return `<button type="button" class="passkey" id="passkey-btn" hidden>${escapeHtml(copy["passkey.button"])}</button>
<noscript><p class="error">${escapeHtml(copy["passkey.onlyNoscript"])}</p></noscript>
<p class="error" id="passkey-error" role="alert" hidden>${escapeHtml(copy["passkey.onlyError"])}</p>
<form id="passkey-form" method="post" action="${PASSKEY_LOGIN_PATH}" hidden>
<input type="hidden" name="id" value="">
<input type="hidden" name="client_data_json" value="">
<input type="hidden" name="authenticator_data" value="">
<input type="hidden" name="signature" value="">
<input type="hidden" name="user_handle" value="">
<input type="hidden" name="next" value="${escapeHtml(next)}">
</form>`;
}
