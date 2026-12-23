import type { IncomingMessage, ServerResponse } from "node:http";
import { lockoutMessage, loginPageHtml } from "../../../shared/login-page/index.js";
import {
  authCatchAll,
  methodNotAllowed,
  mountRoutes,
  parseFormBody,
  queryOf,
  resolvePostLoginLocation,
  setPasskeyPermissionsPolicy,
  resolvePublicHost,
  validateNext,
  type LaunchTokenBridge,
  type RouteRegister,
} from "../../../shared/http/index.js";
import {
  AUTH_PATH_PREFIX,
  LOGIN_PATH,
  LOGOUT_PATH,
  STATUS_PATH,
  type AuthMode,
} from "../../../shared/protocol/index.js";
import {
  buildSetCookie,
  handleLogout,
  handleStatus,
  type SessionStore,
} from "../../../entities/session/index.js";
import type { Admission, LoginRateLimiter } from "../../../shared/rate-limit/index.js";
import {
  DEFAULT_LANGUAGE,
  copyFor,
  languageFromQueryValue,
  loginLanguageSwitchLocation,
  requestLanguage,
  sendLanguageSwitch,
  type Language,
} from "../../../shared/i18n/index.js";

/**
 * 错 token 的唯一常量文案（D21）：所有拒绝共用同一响应形态，且绝不读 query、绝不反射
 * 请求文本（与密码段 `INVALID_CREDENTIALS` / P9 / D20 同一条纪律）。令牌模式只有一个
 * 共享秘密，本就没有账号枚举面，这条规则防的是「用请求内容拼文案」的开放重定向式用法。
 */
export const INVALID_TOKEN = copyFor(DEFAULT_LANGUAGE)["login.invalidToken"];

export interface AuthEndpointsDeps {
  /** 注册路由（index.ts 传入包装后的 server.register；被守卫包装但被 gate 白名单放行）。 */
  register: RouteRegister;
  /** 会话访问器（M16）：domain 异步就绪，端点内每次现取。 */
  sessions: () => SessionStore | undefined;
  cookieName: string;
  cookieSecure: boolean;
  sessionTtl: number; // 秒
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
  validateToken: (token: string) => Promise<boolean>; // 恒时校验（index.ts 注入 safeEqual 闭包）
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
export function registerAuthEndpoints(deps: AuthEndpointsDeps): () => void {
  return mountRoutes(deps.register, [
    { kind: "prefix", path: AUTH_PATH_PREFIX, handler: authCatchAll },
    {
      kind: "exact",
      path: LOGIN_PATH,
      handler: (req, res) => handleLogin(deps, req, res),
    },
    {
      kind: "exact",
      path: LOGOUT_PATH,
      handler: (req, res) => handleLogout(deps, req, res),
    },
    {
      kind: "exact",
      path: STATUS_PATH,
      handler: (req, res) => handleStatus(deps, req, res),
    },
  ]);
}

function handleLogin(
  deps: AuthEndpointsDeps,
  req: IncomingMessage,
  res: ServerResponse,
): void | Promise<void> {
  if (req.method === "GET") {
    serveLoginPage(deps, req, res);
    return;
  }
  if (req.method === "POST") {
    return loginAttempt(deps, req, res);
  }
  methodNotAllowed(res, "GET, POST");
}

/** GET：恒渲染登录页（不查会话、不重定向，M20）。 */
function serveLoginPage(deps: AuthEndpointsDeps, req: IncomingMessage, res: ServerResponse): void {
  const query = queryOf(req);
  const queryLang = languageFromQueryValue(query.get("lang"));
  if (queryLang !== undefined) {
    sendLanguageSwitch(res, {
      sessionCookieName: deps.cookieName,
      cookieSecure: deps.cookieSecure,
      language: queryLang,
      location: loginLanguageSwitchLocation(query),
    });
    return;
  }
  const language = requestLanguage(req, deps.cookieName);
  const next = validateNext(query.get("next") ?? "/");
  res.setHeader("cache-control", "no-store");
  setPasskeyPermissionsPolicy(res);
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(
    loginPageHtml(next, undefined, {
      host: resolvePublicHost(deps.publicHost, req.headers.host),
      nativeLoginHref: deps.nativeLoginHref,
      language,
    }),
  );
}

async function loginAttempt(
  deps: AuthEndpointsDeps,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  let params: URLSearchParams;
  try {
    params = await parseFormBody(req);
  } catch (error) {
    const failed = error as { status?: number; message?: string };
    if (typeof failed.status !== "number") throw error; // 不带 status 的流异常：向上抛（webserver 400）
    // 413/415 是协议层拒绝（非浏览器表单可达）：D21 刻意保留 text/plain 与 M19 语义。
    res.setHeader("cache-control", "no-store");
    if (failed.status === 413) res.setHeader("connection", "close"); // M19
    res.writeHead(failed.status, { "content-type": "text/plain" });
    res.end(failed.message ?? "bad request");
    return;
  }
  const token = params.get("token") ?? "";
  const next = validateNext(params.get("next") ?? "/");
  const language = requestLanguage(req, deps.cookieName);
  const admitted = deps.limiter.admit(deps.clientIp(req), undefined, "token");
  if (!admitted.admitted) {
    // D21 的同一张卡片：限速器是 D39 之后才加到 token 域的，裸文本 429 会让浏览器导航
    // 落回 #85 要消灭的那张白页（口令段的 429 早就是 HTML 卡片）。
    res.setHeader("cache-control", "no-store");
    res.setHeader("retry-after", String(admitted.retryAfterSeconds));
    res.writeHead(429, { "content-type": "text/html; charset=utf-8" });
    res.end(
      loginPageHtml(next, lockoutMessage(admitted.retryAfterSeconds, language), {
        host: resolvePublicHost(deps.publicHost, req.headers.host),
        nativeLoginHref: deps.nativeLoginHref,
        language,
      }),
    );
    deps.logger.info("rate limit exceeded");
    return;
  }
  try {
    await completeLogin(deps, req, res, token, next, admitted.admission, language);
  } finally {
    admitted.admission.settle("abandon"); // 已结算时是空操作
  }
}

/** 受理之后的校验与签发；失败计 token 域，成功清该域。 */
async function completeLogin(
  deps: AuthEndpointsDeps,
  req: IncomingMessage,
  res: ServerResponse,
  token: string,
  next: string,
  admission: Admission,
  language: Language,
): Promise<void> {
  if (!(await deps.validateToken(token))) {
    // D21：401 保持，body 换成登录卡片（error slot），否则浏览器导航只看到空白纯文本页。
    res.setHeader("cache-control", "no-store");
    res.writeHead(401, { "content-type": "text/html; charset=utf-8" });
    res.end(
      loginPageHtml(next, copyFor(language)["login.invalidToken"], {
        host: resolvePublicHost(deps.publicHost, req.headers.host),
        nativeLoginHref: deps.nativeLoginHref,
        language,
      }),
    );
    admission.settle("failure");
    deps.logger.info("login rejected");
    return;
  }
  const store = deps.sessions();
  if (store === undefined) {
    // 运维故障（会话域未就绪）：D21 刻意保留 text/plain，用户无从修复，机器可读更有用。
    res.setHeader("cache-control", "no-store");
    res.writeHead(503, { "content-type": "text/plain" });
    res.end("session store unavailable");
    deps.logger.error("login failed: session store unavailable");
    return;
  }
  admission.settle("success");
  const { token: sessionToken } = await store.create("token", deps.sessionTtl * 1000);
  res.setHeader("cache-control", "no-store");
  // 抑制发往 `/?token=` 那一跳的 Referer：登录页 URL 不作为下游 Referer 传播（与 dsh 303 同形）。
  res.setHeader("referrer-policy", "no-referrer");
  res.setHeader(
    "set-cookie",
    buildSetCookie(deps.cookieName, sessionToken, deps.sessionTtl, deps.cookieSecure),
  );
  const location = await resolvePostLoginLocation(deps.launchTokenBridge, next, deps.logger);
  res.writeHead(302, { location });
  res.end();
  deps.logger.info("session issued");
}
