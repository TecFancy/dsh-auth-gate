import type { IncomingMessage, ServerResponse } from "node:http";
import { LoginRateLimiter } from "../../../shared/rate-limit/index.js";
import { type UsersLoadResult } from "../../../entities/user/index.js";
import { type SessionStore } from "../../../entities/session/index.js";
export interface PasswordLoginDeps {
    sessions: () => SessionStore | undefined;
    cookieName: string;
    cookieSecure: boolean;
    sessionTtl: number;
    /** 仅用于"文件缺失"warn 消息（P23）。 */
    usersPath: string;
    loadUsers: () => Promise<UsersLoadResult>;
    /** 与 verifyPassword 同形 `(password, storedHash)`：index.ts 直接注入 verifyPassword。 */
    verify: (password: string, storedHash: string) => Promise<boolean>;
    limiter: LoginRateLimiter;
    /**
     * 客户端标识（D19）：index.ts 注入「读受信反代写入的 IP 头 + 归一化」的解析器；
     * 缺省回退 `socket.remoteAddress`（历史行为）。同主机反代下不注入 ⇒ 所有客户端共用
     * 一个锁定桶（issue #74：任何一台设备错几次密码就把整台实例锁在门外）。
     */
    clientIp?: ((req: IncomingMessage) => string) | undefined;
    /**
     * 登录页 passkey 入口（`wirePasskey` 启用时注入；缺省 = 不渲染）。
     *
     * **必须是读取器而不是快照**：条件 UI 开关可以在设置页运行时改写，登录页每次渲染都要读
     * 当前值（2026-11-12 在隔离实例里实测到快照会让开关失效）。
     */
    passkey?: (() => {
        readonly enabled: boolean;
        readonly conditionalUi: boolean;
    }) | undefined;
    /** TOTP 模式（M4 T4）：off 忽略 secret；optional 有 secret 才两段式；required 全员两段式。 */
    totpMode: "off" | "optional" | "required";
    /** 注入的 TOTP 校验（index.ts 从 features/totp 装配；命中返回匹配 counter）。 */
    verifyTotp: (secretB32: string, code: string, nowMs: number) => number | undefined;
    /** 注入的防重放守卫（index.ts 装配单例）。 */
    replayCheck: (username: string, counter: number, code: string) => boolean;
    /** 注入的当前时间（ms epoch；测试注入固定时钟）。 */
    now: () => number;
    /** 挑战 cookie HMAC 密钥（进程级，apply() 生成；D10）。 */
    challengeMacKey: Uint8Array;
    /**
     * 反钓鱼身份块的 host（D14）：配置优先，缺省/空串回退请求头 Host。
     * 半外壳反代（Caddy `header_up Host 127.0.0.1:3080`）下必须显式配置，否则会渲染回环地址。
     */
    publicHost?: string | undefined;
    /** 共存模式下 DSH 原生设备配对入口的站内链接；失败卡与 passkey-only 卡复用，缺省不渲染。 */
    nativeLoginHref?: string | undefined;
    /**
     * 可选：dsh launch-token 桥（0.1.2-alpha 起 client-connection 的页面 token 门）。
     * 登录成功后 302 到 `launchTokenBridge()` 的相对 `/?token=`（浏览器自动 mint dsh
     * cookie，沿用当前 origin）；返回 undefined / 抛错 / 未配置 → 原 302(next)。
     * 桥失败绝不阻塞登录成功。
     */
    launchTokenBridge?: () => Promise<string | undefined>;
    /**
     * 口令登录是否被策略关闭（`passkey: "required"`，issue #133）。
     *
     * 为 `true` 时**两条**口令路径都在读 users.yaml 之前拒绝：密码分支与 TOTP 挑战分支。
     * 后者必须单独拦 - 它不经过密码校验，只要手里有合法的挑战 cookie（HMAC 签名、5 分钟有效）
     * 就能凭验证码直接换会话，是「先完成第一段、再开启 passkey-only、再提交旧挑战」的绕过口。
     *
     * 拒绝发生在读盘与 scrypt 之前，因此不做恒时验证也不产生账号枚举侧信道：所有输入同响应。
     */
    passwordLoginDisabled?: boolean | undefined;
    logger: {
        error(message: unknown): void;
        info(message: unknown): void;
        warn(message: unknown): void;
    };
}
/**
 * POST /auth/login（password 模式，P14 + M4 T6）。完成全部响应写出（415/413/401/429/503/302）。
 * 流程顺序冻结：body → 挑战 cookie 分流 → 限速 → 用户文件 → 恒时验证 → 会话/挑战。
 * 挑战提交路径（有合法挑战 cookie + body 含 code）：验证 TOTP → 发会话；
 * 否则走密码路径：验证通过后按 totpMode 决定直接发会话或发挑战 cookie。
 * 不吞不带 `status` 的流异常。
 */
export declare function handlePasswordLogin(deps: PasswordLoginDeps, req: IncomingMessage, res: ServerResponse): Promise<void>;
