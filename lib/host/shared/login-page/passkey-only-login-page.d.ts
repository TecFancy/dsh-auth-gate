import { type LoginPageOptions } from "./login-card.js";
/** 卡片副标题：一句话说清「为什么没有密码框」。 */
export declare const PASSKEY_ONLY_HINT: string;
/** 无 JS 时的说明（`<noscript>` 里）。 */
export declare const PASSKEY_ONLY_NOSCRIPT: string;
/** 失败文案：passkey-only 下没有「改用密码」这条退路，不能复用口令卡的文案。 */
export declare const PASSKEY_ONLY_ERROR_TEXT: string;
/** 浏览器不支持 WebAuthn 时的说明（脚本特性检测失败后由 `<noscript>` 之外的静态块承担）。 */
export declare const PASSKEY_ONLY_UNSUPPORTED: string;
export declare function passkeyOnlyUnavailablePageHtml(reason: string, options?: LoginPageOptions, next?: string): string;
/**
 * passkey-only 登录卡：提示 + 隐藏按钮 + `<noscript>` + 固定错误槽 + 隐藏表单。
 *
 * `error` 只由调用方传本文件的常量（失败页复用同一张卡）。
 */
export declare function passkeyOnlyLoginPageHtml(next: string, error?: string, options?: LoginPageOptions): string;
