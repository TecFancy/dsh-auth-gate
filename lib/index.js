import { randomBytes } from "node:crypto";
import z from "@deepseek-ai/schemastery";
import { TokenGate } from "./host/features/token/index.js";
import * as guard from "./host/shared/guard/index.js";
import { DisabledSessionSweeper, PasswordGate } from "./host/features/password/index.js";
import { makeBootstrapWiring } from "./bootstrap-wiring.js";
import { mountAuthRoutes } from "./auth-routes.js";
import { TotpReplayGuard } from "./host/features/totp/index.js";
import { DEFAULT_TRUSTED_PROXIES } from "./host/shared/http/index.js";
import { LoginRateLimiter } from "./host/shared/rate-limit/index.js";
import { defaultUsersFilePath, loadUsersFile } from "./host/entities/user/index.js";
import { makeLaunchTokenBridge } from "./launch-token-bridge.js";
import { makeRebridge } from "./rebridge-wiring.js";
import { wireHostAuth } from "./host-auth-wiring.js";
import { makeTokenResolver, DEFAULT_TOKEN_MIN_LENGTH } from "./token-resolver.js";
import { sessionDomainSpec, SessionStore } from "./host/entities/session/index.js";
import { telemetryConfigFields, wireTelemetry } from "./telemetry-wiring.js";
import { passkeyConfigFields, wirePasskey } from "./passkey-wiring.js";
/** 稳定 Cordis 插件名（host 组合行 id）。 */
export const name = "dsh-auth-gate";
/** 硬依赖：守卫包装 webServer 的路由表；storageDomain/credentials 软读（见 apply）。 */
export const inject = ["webServer"];
// 不加 `z<AuthConfig>` 断言：`.volatile()` 把字段的输出类型包成盒子，断言形式不再成立。
// `apply` 的入参用 `AuthConfig` 描述校验后的形状（`installId` 是盒子，经 `get()` 读）。
export const Config = z.object({
    mode: z.union([z.const("token"), z.const("password")]).default("token"),
    sessionTtl: z.natural().default(604800),
    cookieName: z.string().default("dsh_auth"),
    // pattern 与 dsh-credentials 的 credential-ref 模式一致，同时挡住空串（M2 规格 §4.6）。
    tokenRef: z
        .string()
        .pattern(/^[A-Za-z_][A-Za-z0-9_]*$/)
        .default("DSH_AUTH_TOKEN"),
    // 熵下限（L4）：不低于 32 字符。schema 下限即推荐值，配置只能调高不能调低。
    tokenMinLength: z.natural().min(DEFAULT_TOKEN_MIN_LENGTH).default(DEFAULT_TOKEN_MIN_LENGTH),
    cookieSecure: z.boolean().default(true),
    usersFile: z.string().default(""),
    publicHost: z.string().default(""),
    clientIpHeader: z.string().default(""),
    trustedProxyCidrs: z.array(z.string()).default([...DEFAULT_TRUSTED_PROXIES]),
    revokeSweepMs: z.natural().default(5000),
    totp: z.union([z.const("off"), z.const("optional"), z.const("required")]).default("off"),
    logoutOrder: z.natural().max(10000).default(1000),
    respectAnonymousRoutes: z.boolean().default(false),
    ...passkeyConfigFields,
    ...telemetryConfigFields,
});
/**
 * 会话层软接（M1 逻辑不变）：storageDomain 缺失 → error 日志后守卫照常挂载；
 * 存在 → effect 内 open domain，就绪后把 SessionStore 挂到 auth.sessions，再通知 `onReady`
 * （首次引导的启动清扫要等这一刻）。
 *
 * 异步就绪与释放的竞态由 `closed` 旗标收口：释放之后解析出来的 domain 只关闭、不发布
 * （`auth.sessions` 不再被赋值、`onReady` 不再触发）。成功路径本身也可能抛错（`table()`
 * 或 `SessionStore` 构造），此时同样只记 error、不发布：失败必须让操作员看见，且守卫
 * 保持挂载（fail-closed：没有会话存储 = 会话通道拒绝，而不是放行）。
 */
function mountSessionDomain(ctx, auth, log, onReady) {
    const storageDomain = ctx.get("storageDomain");
    if (storageDomain === undefined) {
        log.error("storage-domain is unavailable: session persistence is disabled (guards stay mounted)");
        return undefined;
    }
    return () => {
        let closed = false;
        let published;
        const opening = storageDomain.open(sessionDomainSpec);
        const ready = opening.then((domain) => {
            if (closed) {
                void Promise.resolve(domain.close()).catch(() => undefined);
                return;
            }
            try {
                const store = new SessionStore(domain.table("sessions"));
                published = store;
                auth.sessions = store;
                onReady?.(store);
                log.info("session domain opened: dsh_auth_sessions");
            }
            catch (error) {
                log.error(`session domain setup failed: ${reasonOf(error)} (every session-gated request is denied)`);
                void Promise.resolve(domain.close()).catch(() => undefined);
            }
        }, (error) => {
            log.error(`session domain open failed: ${reasonOf(error)} (every session-gated request is denied until the plugin restarts)`);
        });
        return async () => {
            closed = true;
            await ready.catch(() => undefined);
            // 只清自己发布的 store：插件的下一次 apply 可能已经换了新的。
            if (published !== undefined && auth.sessions === published)
                auth.sessions = undefined;
            const domain = await opening.catch(() => undefined);
            await domain?.close();
        };
    };
}
/** 错误 → 单行原因（日志用）。 */
function reasonOf(error) {
    return error instanceof Error ? error.message : String(error);
}
/**
 * 硬依赖 `webServer`（G5）：缺失时**大声失败**。静默返回 = 守卫根本没挂上而进程看起来
 * 正常，这是最危险的失败形态（security.md §1：宁可启动失败，不可假放行）。
 */
function requireWebServer(ctx, log) {
    const server = ctx.get("webServer");
    if (server !== undefined)
        return server;
    log.error("webServer is unavailable: dsh-auth-gate cannot mount the guard or the /auth endpoints");
    throw new Error("dsh-auth-gate: webServer is unavailable");
}
/**
 * 应用 auth 门：mode 分支（token: credentials 解析器 + TokenGate；password: PasswordGate +
 * usersPath + 限速器）→ auth 服务（一步成型，sessions 访问器闭包自引用 auth）→ 软接会话层 →
 * 包装 webServer 四类入口 → 注册 /auth 端点（按 mode 二选一）→ 启动自检（fail loud）。
 * apply 内无 await；password 模式不访问 credentials 服务。
 */
export function apply(ctx, config) {
    const log = ctx.logger("dsh-auth-gate");
    const server = requireWebServer(ctx, log);
    const passkey = wirePasskey({ ...config, log });
    // 条件 UI 的运行期值：初始来自配置，admin 可在设置页改写（写回宿主 settings 服务）。
    let passkeyConditionalUi = passkey.settings.enabled ? passkey.settings.conditionalUi : false;
    const resolveToken = config.mode === "token" ? makeTokenResolver(ctx, config, log) : undefined;
    const usersPath = config.usersFile === "" ? defaultUsersFilePath() : config.usersFile;
    const limiter = new LoginRateLimiter();
    const replayGuard = new TotpReplayGuard();
    // 挑战 cookie HMAC 密钥（D10）：进程级随机值，与 limiter / replayGuard 同寿命；
    // 重启/插件重载后在途挑战 cookie 失效（用户需重新输入密码，≤5 分钟窗口）。
    const challengeMacKey = randomBytes(32);
    const auth = {
        sessions: undefined,
        gate: config.mode === "password"
            ? new PasswordGate({ sessions: () => auth.sessions, cookieName: config.cookieName })
            : new TokenGate({
                // token 模式下 makeTokenResolver 必返回函数；`??` 兜底仅类型对齐（不可达且 fail-closed）
                resolveToken: resolveToken ?? (() => Promise.resolve(undefined)),
                sessions: () => auth.sessions,
                cookieName: config.cookieName,
            }),
    };
    ctx.provide("auth", auth);
    // 0.2.3-alpha.2 的宿主在路由分发**之前**按路由 `auth` 策略判定：本插件的完整会话要先接成
    // 宿主 `connection.authentication` 的 Provider，宿主 required 路由才会放行；SPA 兜底还要
    // 一个「未登录先降级、让门 302」的鉴权适配器。旧宿主没有这套模型（newModel=false），
    // Provider/适配器都不装，launch-token 桥也保持原样。
    const fallbackAuth = mountHostAuth(ctx, config, auth, log);
    const launchTokenBridge = makeLaunchTokenBridge(ctx, log);
    const bootstrap = makeBootstrapWiring({
        ctx,
        server,
        config,
        auth,
        usersPath,
        launchTokenBridge,
        log,
    });
    const sessionDisposer = mountSessionDomain(ctx, auth, log, bootstrap.onSessionsReady);
    if (sessionDisposer !== undefined)
        ctx.effect(sessionDisposer, "dsh-auth-gate: session domain");
    // 禁用用户 → 已发会话即时失效（D8）：插件侧周期扫描 users.yaml，把变更落到会话表；
    // 门保持 P12 的同步零 IO 语义，CLI 也不需要访问会话存储。
    if (config.mode === "password" && config.revokeSweepMs > 0) {
        const sweeper = new DisabledSessionSweeper({
            sessions: () => auth.sessions,
            loadUsers: () => loadUsersFile(usersPath),
            intervalMs: config.revokeSweepMs,
            log,
        });
        ctx.effect(() => sweeper.start(), "dsh-auth-gate: disabled session sweeper");
    }
    // 匿名统计挂在「门已经放行」的接缝上：钩子只在守卫的 allow 分支被调用，不在门的判定路径上，
    // 也不在启动时调用（首个放行请求之后才可能发）；users.yaml 只在上报到期时读一次。
    //
    // 重铸钩子（D37）挂在同一个接缝上、排在统计之后：门放行只说明**外层**会话有效，宿主自己那层
    // cookie 可能已经对不上（反代改写 Host、换域名、过期、清站点数据），那时宿主会回它自己的 401。
    // 钩子问一次宿主的 `requestRejection`，不认就 302 到 `/?token=` 重铸，带一次性标记防循环。
    // 0.2.3-alpha.2 起宿主 cookie 不再是登录的必要条件（Provider 用本插件会话换 Peer），旧的
    // `requestRejection` 接缝也不存在；那一代不装重铸钩子，避免每次登录都打一条误导性告警。
    const unwrap = guard.wrapServer(server, () => auth.gate, log, wireTelemetry(ctx, config), makeRebridge(ctx, config, log), fallbackAuth, { respectAnonymousRoutes: config.respectAnonymousRoutes });
    ctx.effect(() => unwrap, "dsh-auth-gate: guard unwrap");
    // 首次引导通道（`/auth/bootstrap` → `/auth/setup` → `/auth/continue`）：只在实例未配置时签发
    // 一次性 bootstrap 会话，向导完成后关窗。三条路径在 `/auth` 前缀内，门直接放行。
    ctx.effect(() => bootstrap.mount(), "dsh-auth-gate: bootstrap routes");
    mountAuthRoutes(ctx, {
        server,
        config,
        auth,
        usersPath,
        launchTokenBridge,
        passkey,
        resolveToken,
        limiter,
        replayGuard,
        challengeMacKey,
        conditionalUi: () => passkeyConditionalUi,
        setConditionalUi: (enabled) => {
            passkeyConditionalUi = enabled;
        },
        log,
    });
    const failures = guard.assertGuarded(server);
    if (failures.length > 0) {
        for (const failure of failures)
            log.error(`unwrapped entry: ${failure}`);
        throw new Error(`dsh-auth-gate: guard self-check failed: ${failures.join(", ")}`);
    }
}
/** {@link wireHostAuth} 的单行入口：apply 只留一行接线，细节（Provider/适配器）在对应模块。 */
function mountHostAuth(ctx, config, auth, log) {
    return wireHostAuth(ctx, {
        sessions: () => auth.sessions,
        cookieName: config.cookieName,
        log,
    });
}
