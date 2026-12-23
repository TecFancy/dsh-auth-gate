/**
 * 登录失败页渲染（D20）：把「错凭据 / 锁定」两类失败从 `text/plain` 裸文本改为登录卡片
 * HTML（error slot），让浏览器表单能看见错误而不是落进空白页。状态码保持 401 / 429 / 403
 * 不变（P9/P14），文案只允许字典常量或由 `retry-after` 整数生成的模板，绝不读 query、
 * 绝不反射请求文本（防开放重定向式任意文案）。
 */
import type { ServerResponse } from "node:http";
import { type Language } from "../../../shared/i18n/index.js";
/** 未知用户 / 错口令 / 禁用三态共用的唯一常量（P9 反枚举）。 */
export declare const INVALID_CREDENTIALS: string;
/**
 * 口令登录被策略关闭时的唯一常量（`passkey: "required"`）。不复用 `INVALID_CREDENTIALS`：
 * 这里凭据可能完全正确，说「用户名或密码错」会把用户引向改密码这条死路。
 */
export declare const PASSKEY_ONLY_DISABLED_TEXT: string;
/**
 * TOTP 第二段拒绝的唯一常量（D21）：错码、重放码、账号已无 secret 三态共用。
 * 不复用 `INVALID_CREDENTIALS`：走到这一步口令是对的，说「用户名或密码错」会指向错误的
 * 手因；也不能细分重放/过期/漂移，否则等于给攻击者一个反馈探针。
 */
export declare const INVALID_TOTP_CODE: string;
export interface FailurePageContext {
    /** 反钓鱼身份块 host（D14）。 */
    host: string;
    /** 校验过的 next（登录成功后的目标）。 */
    next: string;
    /** 用户刚提交的用户名（已 trim）；无条件回填，避免「只有真用户才回填」的枚举侧通道。 */
    username: string;
    /** 共存模式下 DSH 原生设备配对入口（仅最外层登录卡使用；TOTP 挑战页保持不放）。 */
    nativeLoginHref?: string | undefined;
    /** 本次请求解析出的展示语言；缺省英文。 */
    language?: Language | undefined;
}
/** 401 错凭据：HTML 卡片 + error slot（用户名回填、密码必然为空）。 */
export declare function sendInvalidCredentials(res: ServerResponse, ctx: FailurePageContext): void;
/** 429 密码段：同一张卡片 + 锁定文案（静态秒数；按钮保持可用，无 JS 也能重试）。 */
export declare function sendLockout(res: ServerResponse, ctx: FailurePageContext, retryAfterSeconds: number): void;
/** 429 TOTP 段：挑战卡 + 锁定文案（挑战 cookie 保留，窗口过后可继续同一账号）。 */
export declare function sendTotpLockout(res: ServerResponse, ctx: FailurePageContext, retryAfterSeconds: number): void;
/**
 * 403 口令登录已被策略关闭（`passkey: "required"`，issue #133）：渲染 passkey-only 卡片。
 *
 * 状态码取 403 而不是 401：凭据可能完全正确，拒绝的理由是策略而不是身份，401 会误导客户端
 * 去重试。响应与输入无关（不读用户名、不读密码、不读挑战 cookie），因此没有枚举侧信道。
 */
export declare function sendPasswordLoginDisabled(res: ServerResponse, ctx: {
    host: string;
    next: string;
    nativeLoginHref?: string | undefined;
    language?: Language | undefined;
}): void;
