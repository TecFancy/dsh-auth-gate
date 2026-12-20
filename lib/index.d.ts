import type { Context } from "@deepseek-ai/cordis";
import z from "@deepseek-ai/schemastery";
import * as guard from "./host/shared/guard/index.js";
import type { SessionStore } from "./host/entities/session/index.js";
import { type TelemetryFields } from "./telemetry-wiring.js";
import { type PasskeyFields } from "./passkey-wiring.js";
/** 稳定 Cordis 插件名（host 组合行 id）。 */
export declare const name = "dsh-auth-gate";
/** 硬依赖：守卫包装 webServer 的路由表；storageDomain/credentials 软读（见 apply）。 */
export declare const inject: readonly ["webServer"];
export interface AuthConfig extends TelemetryFields, PasskeyFields {
    /** 认证流：token（M2）/ password（M3）。 */
    mode: "token" | "password";
    /** 会话 TTL（秒）。 */
    sessionTtl: number;
    /** 会话 cookie 名。 */
    cookieName: string;
    /** 共享 token 的 credentials 引用名（环境变量名）；password 模式忽略。 */
    tokenRef: string;
    /**
     * 共享访问令牌的最小长度（字符数，token 模式）：默认 32，schema 下限 32。
     * 解析到的令牌短于该值时按「无凭证」处理：登录 401、Bearer 门拒绝（fail-closed）。
     * 只做长度校验、不做熵估计；`""`/未配置的令牌走首次引导通道，不受此限。口令模式忽略。
     */
    tokenMinLength: number;
    /** cookie 是否带 `; Secure`（http 测试/开发可关，M7）。 */
    cookieSecure: boolean;
    /** users.yaml 路径；`""` = 按 P6 解析默认路径。password 模式专用。 */
    usersFile: string;
    /**
     * 登录页反钓鱼身份块显示的 host（D14，形如 `dsh.example.com` 或 `host:port`）。
     * `""`（默认）= 回退请求头 Host。半外壳反代改写了 Host（Caddy
     * `header_up Host 127.0.0.1:3080`）时必须显式配置，否则卡片会渲染回环地址、
     * 与浏览器地址栏不一致。只决定展示文本，不参与任何鉴权判定。
     * 容器/URL 形态（`https://host/path`）会被归一化成 `host`。
     */
    publicHost: string;
    /**
     * 禁用用户会话的扫描间隔（毫秒，password 模式）：`dsh-auth user disable` 之后，
     * 该用户**已发出**的会话最多在这么久内被吊销（默认 5000）；`<= 0` 关闭周期扫描，
     * 退回 M3 行为（禁用只拦新登录）。
     */
    revokeSweepMs: number;
    /**
     * 客户端 IP 请求头（D19）：**仅当**直连 peer ∈ `trustedProxyCidrs` 时读它当限速桶 key；
     * `""`（默认）= 一个头都不读，key = 归一化后的 `socket.remoteAddress`。
     * 同主机反代（Caddy / Cloudflare Tunnel / nginx / Docker host 网络）下必须配置
     * （`cf-connecting-ip` 或 `x-forwarded-for`），否则所有客户端共用一个锁定桶；
     * 任何一台设备错几次密码就会把整台实例锁在门外（issue #74）。
     */
    clientIpHeader: string;
    /**
     * 受信反代地址集合（CIDR，D19）：默认只信回环（`127.0.0.0/8`、`::1/128`）。
     * 非法项被丢弃并降级为「只信回环」，前缀 0（`0.0.0.0/0`、`::/0`，等于信任所有人）一律拒绝；
     * 降级只打 error 日志，不卸载守卫（配置写错绝不放宽、也不 fail-open）。
     */
    trustedProxyCidrs: string[];
    /**
     * TOTP 两段式模式（M4 T4）：off 忽略 secret（纯密码）；optional 有 secret 的用户
     * 走两段式；required 全员必须两段式（无 secret 的用户登录失败，统一 401）。
     */
    totp: "off" | "optional" | "required";
    /**
     * @deprecated 退出按钮已移到设置 →「账号安全」页底部（2026-12-13），不再是通用设置页的
     * 槽位行，该值不再影响位置。字段仍被接受并经 `/auth/status` 回显，只为两件事：既有
     * 配置文件里的这个键继续有效，以及缓存里的旧 client bundle 仍能读到它。新部署无需设置。
     */
    logoutOrder: number;
    /**
     * 尊重显式匿名路由（默认 `false`）：开启后，宿主路由表里显式声明字面量
     * `auth: "anonymous"` 的 exact / prefix / upgrade 路由由路由所有者自行认证，不再经过
     * 插件的会话门。fallback、动态 `auth` 函数与 `/auth` 命名空间始终照旧由插件门判定；
     * 开启即信任这些路由的声明，未声明或声明错误的端点不会被豁免。
     */
    respectAnonymousRoutes: boolean;
    /**
     * 宿主会话信任（默认 `"off"`）：`"owner"` 时允许宿主 `connection.authentication` 认证出的
     * owner 会话进入非 `/auth` 的宿主路由；本地 bootstrap / 受限会话与 `/auth/*` 管理面永不被
     * 宿主身份替代。需要 DSH 路由级鉴权模型且提供同步 `authenticate()`，能力缺失时拒绝。
     */
    hostSessionTrust: "off" | "owner";
    /**
     * 原生登录入口（默认 `false`）：精确开放 DSH 的 `/?login=qr`、`/?login=pairing`、
     * `/?token=…` 与 `/pairing/*` 匿名入口，并放行其前置兑换。要求 `hostSessionTrust: "owner"`，
     * 且不能与 `respectAnonymousRoutes: true` 同时开启（两条委托语义不混用）。
     */
    nativeLoginRoutes: boolean;
}
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    installId: z<string, string, "volatile-defined">;
    telemetry: z<boolean, boolean, "defined">;
    passkey: z<"required" | "off" | "optional", "required" | "off" | "optional", "defined">;
    passkeyRpName: z<string, string, "defined">;
    passkeyRpId: z<string, string, "defined">;
    passkeyOrigins: z<string[], string[], "defined">;
    passkeyEnforceCounter: z<boolean, boolean, "defined">;
    passkeyConditionalUi: z<boolean, boolean, "volatile-defined">;
    mode: z<"token" | "password", "token" | "password", "defined">;
    sessionTtl: z<number, number, "defined">;
    cookieName: z<string, string, "defined">;
    tokenRef: z<string, string, "defined">;
    tokenMinLength: z<number, number, "defined">;
    cookieSecure: z<boolean, boolean, "defined">;
    usersFile: z<string, string, "defined">;
    publicHost: z<string, string, "defined">;
    clientIpHeader: z<string, string, "defined">;
    trustedProxyCidrs: z<string[], string[], "defined">;
    revokeSweepMs: z<number, number, "defined">;
    totp: z<"required" | "off" | "optional", "required" | "off" | "optional", "defined">;
    logoutOrder: z<number, number, "defined">;
    respectAnonymousRoutes: z<boolean, boolean, "defined">;
    hostSessionTrust: z<"off" | "owner", "off" | "owner", "defined">;
    nativeLoginRoutes: z<boolean, boolean, "defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    installId: z<string, string, "volatile-defined">;
    telemetry: z<boolean, boolean, "defined">;
    passkey: z<"required" | "off" | "optional", "required" | "off" | "optional", "defined">;
    passkeyRpName: z<string, string, "defined">;
    passkeyRpId: z<string, string, "defined">;
    passkeyOrigins: z<string[], string[], "defined">;
    passkeyEnforceCounter: z<boolean, boolean, "defined">;
    passkeyConditionalUi: z<boolean, boolean, "volatile-defined">;
    mode: z<"token" | "password", "token" | "password", "defined">;
    sessionTtl: z<number, number, "defined">;
    cookieName: z<string, string, "defined">;
    tokenRef: z<string, string, "defined">;
    tokenMinLength: z<number, number, "defined">;
    cookieSecure: z<boolean, boolean, "defined">;
    usersFile: z<string, string, "defined">;
    publicHost: z<string, string, "defined">;
    clientIpHeader: z<string, string, "defined">;
    trustedProxyCidrs: z<string[], string[], "defined">;
    revokeSweepMs: z<number, number, "defined">;
    totp: z<"required" | "off" | "optional", "required" | "off" | "optional", "defined">;
    logoutOrder: z<number, number, "defined">;
    respectAnonymousRoutes: z<boolean, boolean, "defined">;
    hostSessionTrust: z<"off" | "owner", "off" | "owner", "defined">;
    nativeLoginRoutes: z<boolean, boolean, "defined">;
}>>, "plain">;
/** 本插件提供的 auth 服务：门（可换流/测试注入）+ 会话层。 */
export interface AuthService {
    /** storageDomain 缺失时为 undefined（会话不可用但守卫照常挂载）。 */
    sessions: SessionStore | undefined;
    /** 可写：token 模式为 TokenGate、password 模式为 PasswordGate；测试注入假门。 */
    gate: guard.Gate;
}
declare module "@deepseek-ai/cordis" {
    interface Context {
        auth?: AuthService;
    }
}
/**
 * 应用 auth 门：mode 分支（token: credentials 解析器 + TokenGate；password: PasswordGate +
 * usersPath + 限速器）→ auth 服务（一步成型，sessions 访问器闭包自引用 auth）→ 软接会话层 →
 * 包装 webServer 四类入口 → 注册 /auth 端点（按 mode 二选一）→ 启动自检（fail loud）。
 * apply 内无 await；password 模式不访问 credentials 服务。
 */
export declare function apply(ctx: Context, config: AuthConfig): void;
