/**
 * passkey 登录的失败响应（401 卡片 / 429 卡片 / options 的 429 JSON / 503 纯文本）。
 *
 * 与口令登录的失败页纪律相同（D20/D21）：401 恒为同一张卡片 + 同一个常量文案，不区分
 * 「未知凭据 / 验签失败 / userHandle 或 BE 不一致」；429 按「这个网络」陈述，不显示剩余
 * 次数；任何响应都不读也不反射请求文本。
 *
 * `passkey: "required"` 时失败卡换成 passkey-only 变体：那张卡上没有口令表单，文案也不能
 * 再写「改用密码」 - 那条路已经被策略关掉了。
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { UsersLoadResult } from "../../../entities/user/index.js";
import type { CeremonyRecord } from "../model/ceremony-store.js";
import { type Language } from "../../../shared/i18n/index.js";
/** 401 的唯一常量文案（英文默认；页面按请求语言取字典项）。 */
export declare const PASSKEY_LOGIN_FAILED_MESSAGE: string;
/** 429 固定文案（英文默认；不插值秒数）：只陈述「这个网络」被限速。 */
export declare const PASSKEY_LOGIN_LOCKED_MESSAGE: string;
/** 失败页上下文（反钓鱼身份块 + 已消毒的 next + 口令是否被策略关闭）。 */
export interface PasskeyFailureContext {
    readonly host: string;
    readonly next: string;
    /** 共存模式下 DSH 原生设备配对入口；失败卡保留它便于用户改走配对登录。 */
    readonly nativeLoginHref?: string | undefined;
    /** `passkey: "required"`：失败卡不渲染口令表单，文案也不提「改用密码」。 */
    readonly passwordLoginDisabled?: boolean | undefined;
    /** 本次请求解析出的展示语言；缺省英文。 */
    readonly language?: Language | undefined;
}
/** 401：登录卡片（error slot）并清掉已消费的 ceremony cookie（无会话 cookie）。 */
export declare function sendPasskeyFailure(res: ServerResponse, context: PasskeyFailureContext, clearCeremonyCookie: string): void;
/** 429：同一张卡片 + 固定锁定文案 + `retry-after`（不显示剩余次数）。 */
export declare function sendPasskeyLocked(res: ServerResponse, context: PasskeyFailureContext, retryAfterSeconds: number): void;
/** options 端点的 429（fetch 路径）：JSON 错误体 + `retry-after` 头，不下发 ceremony cookie。 */
export declare function sendOptionsLocked(res: ServerResponse, retryAfterSeconds: number): void;
/** 503：会话存储未就绪（与口令登录同形：text/plain，不计失败、不消费 ceremony）。 */
export declare function sendPasskeyUnavailable(res: ServerResponse): void;
/**
 * 用户文件不可用 → 503（与口令登录同形）。**必须在 consume ceremony 之前调用**：瞬时读盘
 * 失败不该烧掉用户的在途仪式，原样重试应当还能成功。
 */
export declare function loadUsersOr503(deps: {
    readonly loadUsers: () => Promise<UsersLoadResult>;
    readonly logger: {
        error(message: unknown): void;
    };
}, res: ServerResponse): Promise<UsersLoadResult | undefined>;
/** 失败页上下文：反钓鱼 host 来自配置（回退请求头 Host）+ 消毒后的 next。 */
export declare function failureContext(publicHost: string, req: IncomingMessage, params: URLSearchParams, passwordLoginDisabled: boolean | undefined, language: Language, nativeLoginHref?: string): PasskeyFailureContext;
/** ceremony 的 32 字节 challenge → 库要的 base64url（与 options 响应里的值逐字一致）。 */
export declare function challengeOf(ceremony: CeremonyRecord): string;
