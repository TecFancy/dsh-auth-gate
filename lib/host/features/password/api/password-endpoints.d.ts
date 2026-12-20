import { LoginRateLimiter } from "../../../shared/rate-limit/index.js";
import { type UsersSnapshot } from "../../../entities/user/index.js";
import type { HttpHandler } from "../../../shared/guard/index.js";
import { type AuthMode } from "../../../shared/protocol/index.js";
import { type RouteRegister } from "../../../shared/http/index.js";
import { type PasswordLoginDeps } from "../model/password-login.js";
import { type SessionStore } from "../../../entities/session/index.js";
/** 改密端点的接线（§5）：写盘 / 哈希 / 独立限速桶 / 防重放 / 撤销会话，由 index.ts 注入。 */
export interface PasswordChangeWiring {
    /** 写盘入口：`(m) => mutateUsersFile(usersPath, m)`（锁内 CAS，唯一变更通道）。 */
    mutateUsers: (mutator: (snapshot: UsersSnapshot) => void | Promise<void>) => Promise<void>;
    /** 新口令哈希：index.ts 注入 hashPassword。 */
    hash: (password: string) => Promise<string>;
    /** 独立限速桶：与登录 limiter 不同实例、不同桶（P1 §1 限速）。 */
    limiter: LoginRateLimiter;
    /** 防重放：必须是 index.ts 登录侧那个 replayGuard 单例（D22 反退化断言）。 */
    replayCheck: (username: string, counter: number, code: string) => boolean;
    /** 写盘成功后撤销该 subject 全部会话（内部 try/catch，不改 200 语义）。 */
    revoke: (subject: string) => Promise<void>;
}
/**
 * 装配改密接线（§5 + §1.1-4）：独立限速桶 + 锁内写盘 + 新口令哈希 + 撤销会话。
 * 放在本切片而不是 root：root 侧只保留「接线」语义，撤销的 try/catch 也留在这里，
 * 端点永不看到 revoke 异常，写盘成功后的 200 语义不受影响。
 * 只接收 root 才有的四样东西；TOTP 校验函数 / clientIp / now / totpMode 等仍经
 * `registerPasswordEndpoints` 的登录 deps 流入，本切片不 import totp 切片（features 禁止互引）。
 */
export declare function makePasswordChangeWiring(usersPath: string, auth: {
    sessions: SessionStore | undefined;
}, replayCheck: (username: string, counter: number, code: string) => boolean, log: {
    error(message: unknown): void;
    info(message: unknown): void;
}): PasswordChangeWiring;
/**
 * 管理面两条路由的注入面（P2 ① ②）。**结构性类型**：features 之间禁止互相 import，
 * 因此这里不引用 `features/admin` 的类型；root（`src/index.ts`）把
 * `makeAdminRoutes(...)` 的返回值直接传进来，结构匹配即可。
 * 缺省 = 不注册管理路由（既有 harness 的对象字面量不必改动）；
 * token 模式也走缺省（契约 §1：管理路由只在 password 模式注册）。
 */
export interface AdminRouteSet {
    /** `GET /auth/users`（405 allow 在 handler 内）。 */
    readonly users: HttpHandler;
    /** `POST /auth/users/password`（同上）。 */
    readonly resetPassword: HttpHandler;
}
export interface PasswordEndpointsDeps extends PasswordLoginDeps {
    /** 注册路由（index.ts 传入包装后的 server.register；被守卫包装但被 gate 白名单放行）。 */
    register: RouteRegister;
    /** @deprecated `logoutOrder` 已退役（退出按钮在「账号安全」页底部）；仅为旧 client 回显。 */
    logoutOrder: number;
    /** 实例认证模式：password 模式恒为 `password`，透传 `/auth/status` 供客户端判断页脚受众。 */
    mode?: AuthMode | undefined;
    /** 本包版本号（root 注入）：透传 `/auth/status`，空串不写该键。 */
    version?: string | undefined;
    /** 共存模式下 DSH 原生设备配对入口的站内链接；缺省不渲染。 */
    nativeLoginHref?: string | undefined;
    /**
     * `passkey: "required"` 但 WebAuthn 配置不成立时的固定原因（`PasskeyDisabledReason`），
     * 只用于诊断卡文案。`passwordLoginDisabled` 为 true 且 `passkey` 入口不可用时才读它。
     */
    passkeyDisabledReason?: string | undefined;
    /**
     * 改密接线（§5）。缺省 → 不注册 `/auth/password`（加法式公共面：既有测试 harness
     * 的对象字面量不必改动）；index.ts 在 password 模式下**总是**注入，生产唯一路径
     * 不存在「静默不注册」的空间（反退化测试见 password-change.test.ts）。
     */
    passwordChange?: PasswordChangeWiring | undefined;
    /** 管理面接线（P2）。缺省 → 不注册 `/auth/users` 与 `/auth/users/password`。 */
    admin?: AdminRouteSet | undefined;
}
/**
 * 注册 prefix `/auth` 兜底 + 三个 exact 端点（password 模式，P16）+（接线存在时）
 * `/auth/password`（P1）+（接线存在时）`/auth/users`、`/auth/users/password`（P2）。
 * 路由模型 **1 prefix + 6 exact**（token 模式仍 3 exact，管理路由不注册）。
 * 返回合并 disposer。路由模型同 M15：webserver 无 method 路由，exact handler 内部按
 * `req.method` 分发。
 */
export declare function registerPasswordEndpoints(deps: PasswordEndpointsDeps): () => void;
