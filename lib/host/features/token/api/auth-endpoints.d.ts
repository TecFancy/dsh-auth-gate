import type { IncomingMessage } from "node:http";
import { type LaunchTokenBridge, type RouteRegister } from "../../../shared/http/index.js";
import { type AuthMode } from "../../../shared/protocol/index.js";
import { type SessionStore } from "../../../entities/session/index.js";
import type { LoginRateLimiter } from "../../../shared/rate-limit/index.js";
/**
 * 错 token 的唯一常量文案（D21）：所有拒绝共用同一响应形态，且绝不读 query、绝不反射
 * 请求文本（与密码段 `INVALID_CREDENTIALS` / P9 / D20 同一条纪律）。令牌模式只有一个
 * 共享秘密，本就没有账号枚举面，这条规则防的是「用请求内容拼文案」的开放重定向式用法。
 */
export declare const INVALID_TOKEN = "Invalid access token.";
export interface AuthEndpointsDeps {
    /** 注册路由（index.ts 传入包装后的 server.register；被守卫包装但被 gate 白名单放行）。 */
    register: RouteRegister;
    /** 会话访问器（M16）：domain 异步就绪，端点内每次现取。 */
    sessions: () => SessionStore | undefined;
    cookieName: string;
    cookieSecure: boolean;
    sessionTtl: number;
    /** @deprecated `logoutOrder` 已退役（退出按钮在「账号安全」页底部）；仅为旧 client 回显。 */
    logoutOrder: number;
    /**
     * passkey 登录是否启用（配置透传）：token 模式由根接线传 `false`（缺省同 `false`）。
     * `handleStatus` 按结构匹配读取它并恒写进 `/auth/status`；presence 不改变 token 登录行为。
     */
    passkeyEnabled?: boolean | undefined;
    /**
     * 口令登录是否被策略关闭（`passkey: "required"`）：token 模式恒 `false`（那里没有口令登录）。
     * `handleStatus` 按结构匹配读取它并恒写进 `/auth/status`。
     */
    passwordLoginDisabled?: boolean | undefined;
    /** 实例认证模式：token 模式恒为 `token`，透传 `/auth/status` 供客户端判断页脚受众。 */
    mode?: AuthMode | undefined;
    /** 本包版本号（root 注入）：透传 `/auth/status`，空串不写该键。 */
    version?: string | undefined;
    validateToken: (token: string) => Promise<boolean>;
    /** 与服务端其它登录路径共用的限速器（P1：token 模式此前完全没有限速）。 */
    limiter: LoginRateLimiter;
    /** 客户端标识（D19）：受信反代头解析器；token 模式原先直接读 socket，容易在反代后全实例共桶。 */
    clientIp: (req: IncomingMessage) => string;
    /**
     * 反钓鱼身份块的 host（D14）：配置优先，缺省/空串回退请求头 Host。
     * 半外壳反代（Caddy `header_up Host 127.0.0.1:3080`）下必须显式配置，否则会渲染回环地址。
     */
    publicHost?: string | undefined;
    /** 共存模式下 DSH 原生设备配对入口的站内链接；缺省不渲染。 */
    nativeLoginHref?: string | undefined;
    /**
     * 可选：dsh launch-token 桥（0.1.2-alpha 起 client-connection 的页面 token 门）。
     * 登录成功后 302 到 `launchTokenBridge()` 给出的相对 `/?token=`（浏览器自动 mint dsh
     * cookie，沿用当前 origin）；未配置 / 返回 undefined / 抛错 / 返回非站内安全地址 →
     * 原 302(next)。回落规则由 `shared` 的 `resolvePostLoginLocation` 实现，与 password
     * 模式共用同一份代码（issue #99 的根因就是两条成功路径各写一份而漂移）。
     */
    launchTokenBridge?: LaunchTokenBridge | undefined;
    logger: {
        error(message: unknown): void;
        info(message: unknown): void;
        warn(message: unknown): void;
    };
}
/**
 * 注册 prefix `/auth` 兜底 + 三个 exact 端点（M15：webserver 无 method 路由，exact
 * 表只按 pathname 建键、重复 path 抛错，故 GET/POST `/auth/login` 不能注册两条路由，
 * 由 handler 内部按 `req.method` 分发）。返回合并 disposer（内部收集每个 register 的
 * disposer；部分失败按注册逆序回滚，见 `mountRoutes`）。
 */
export declare function registerAuthEndpoints(deps: AuthEndpointsDeps): () => void;
