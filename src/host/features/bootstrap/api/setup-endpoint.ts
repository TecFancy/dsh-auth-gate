import type { IncomingMessage, ServerResponse } from "node:http";
import type { HttpHandler } from "../../../shared/guard/index.js";
import { isNavigationRequest } from "../../../shared/guard/index.js";
import {
  checkRequestOrigin,
  parseCookieHeader,
  parseFormBody,
  queryOf,
} from "../../../shared/http/index.js";
import {
  languageFromQueryValue,
  requestLanguage,
  sendLanguageSwitch,
  setupLanguageSwitchLocation,
} from "../../../shared/i18n/index.js";
import type { Session, SessionStore } from "../../../entities/session/index.js";
import { isBootstrapSession } from "../../../entities/session/index.js";
import type { ConfiguredProbe } from "../model/probe.js";
import { redirectToLogin, sendHtml, sendText } from "../model/respond.js";
import { setupConfiguredHtml, setupPageHtml } from "../model/setup-page.js";
import {
  completePasswordSetup,
  completeTokenSetup,
  pageInput,
  revokeBootstrapSessions,
} from "./setup-complete.js";

/** token 模式的写入结果：`saved-unreadable` = 写盘成功但当前进程读不回新值。 */
export interface SetupTokenOutcome {
  status: "saved" | "saved-unreadable" | "failed";
  /** 只在 saved / saved-unreadable 时给页面渲染一次。 */
  token?: string | undefined;
}

export interface SetupEndpointDeps {
  mode: "token" | "password";
  /** 未配置探针：每次渲染/提交前复查，配置一旦成立就拒绝继续写盘。 */
  probe: ConfiguredProbe;
  sessions: () => SessionStore | undefined;
  cookieName: string;
  cookieSecure: boolean;
  sessionTtlSeconds: number;
  publicHost: string;
  tokenRef: string;
  usersPath: string;
  /** token 模式：服务端自己生成并保存访问令牌（没有 body 参数）。 */
  saveToken: () => Promise<SetupTokenOutcome>;
  /** password 模式：建第一个管理员；策略由实现方判定。成功时带回建号写下的凭证版本。 */
  createAdmin: (username: string, password: string) => Promise<CreateAdminResult>;
  /** 向导完成的正式会话（写 Set-Cookie）：token 模式 subject=token，password 模式=用户名。 */
  issueFullSession: (
    subject: string,
    res: ServerResponse,
    credentialVersion?: string,
  ) => Promise<void>;
  logger: {
    info(message: unknown): void;
    warn(message: unknown): void;
    error(message: unknown): void;
  };
}

const UNTRUSTED_ORIGIN = "untrusted origin";

/** `createAdmin` 的结果：成功必须带回新管理员写下的 `password_changed_at`。 */
export type CreateAdminResult =
  "conflict" | "invalid" | "failed" | { outcome: "ok"; credentialVersion: string };
const ALREADY_CONFIGURED = "already configured";
const UNAUTHORIZED = "unauthorized";

export interface SetupHandlers {
  get: HttpHandler;
  post: HttpHandler;
}

/**
 * 首次配置向导的两个方法（`/auth/setup`：GET 渲染、POST 提交；webserver 的 exact 表按
 * pathname 建键，GET/POST 不能注册成两条路由）。
 *
 * 三条硬约束：只有有效的 `bootstrap` 会话能进（正式会话看到「已配置」页，无会话回登录页）；
 * **每次 GET/POST 都复查未配置探针**：bootstrap 会话能跨重启活最多 1 小时，期间运维可能已经
 * 用 CLI 补好凭据，配置一旦成立就不能再从这张旧会话写盘；POST 还必须过同源校验，与既有写路径
 * 同一条纪律。向导完成后先吊销全部 bootstrap 会话，再给当前响应签发正式会话。
 *
 * 展示语言按「`?lang=` 显式切换 → 语言 cookie → Accept-Language → en」解析；带合法
 * `?lang=` 的 GET 只写偏好 cookie 并 302 回无参数的规范 `/auth/setup`。POST 忽略 query。
 */
export function makeSetupHandlers(deps: SetupEndpointDeps): SetupHandlers {
  return {
    get: (req, res) => handleGet(deps, req, res),
    post: (req, res) => handlePost(deps, req, res),
  };
}

async function handleGet(
  deps: SetupEndpointDeps,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const session = sessionOf(deps, req);
  if (session === undefined) {
    redirectToLogin(res);
    return;
  }
  // 正式会话、或配置在 bootstrap 会话签发之后成立了：都只给「已配置」页，绝不再渲染向导。
  const configured = !isBootstrapSession(session) || (await deps.probe.state()) !== "unconfigured";
  const query = queryOf(req);
  const queryLang = languageFromQueryValue(query.get("lang"));
  if (queryLang !== undefined) {
    sendLanguageSwitch(res, {
      sessionCookieName: deps.cookieName,
      cookieSecure: deps.cookieSecure,
      language: queryLang,
      location: setupLanguageSwitchLocation(),
    });
    return;
  }
  const language = requestLanguage(req, deps.cookieName);
  if (configured) {
    sendHtml(res, 200, setupConfiguredHtml(language));
    return;
  }
  sendHtml(res, 200, setupPageHtml({ ...pageInput(deps), language }));
}

async function handlePost(
  deps: SetupEndpointDeps,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const language = requestLanguage(req, deps.cookieName);
  if (!isBootstrapSession(sessionOf(deps, req))) {
    denyUnauthenticated(req, res);
    return;
  }
  if ((await deps.probe.state()) !== "unconfigured") {
    await denyAlreadyConfigured(deps, req, res);
    return;
  }
  const origin = checkRequestOrigin(req, deps.publicHost);
  if (!origin.ok) {
    deps.logger.warn(`setup rejected: ${origin.detail}`);
    sendText(res, 403, UNTRUSTED_ORIGIN);
    return;
  }
  const params = await readForm(req, res);
  if (params === undefined) return;
  if (deps.mode === "token") {
    await completeTokenSetup(deps, res, language);
    return;
  }
  await completePasswordSetup(
    deps,
    res,
    {
      username: params.get("username") ?? "",
      password: params.get("password") ?? "",
      confirm: params.get("confirm") ?? "",
    },
    language,
  );
}

/** 会话行（只认 cookie）：无 store / 无 cookie / 已吊销 / 已过期 → undefined。 */
function sessionOf(deps: SetupEndpointDeps, req: IncomingMessage): Session | undefined {
  const store = deps.sessions();
  if (store === undefined) return undefined;
  const cookie = parseCookieHeader(req.headers.cookie, deps.cookieName);
  return cookie === undefined || cookie === "" ? undefined : store.getByToken(cookie);
}

/**
 * 配置已经成立、但持着旧 bootstrap 会话的 POST：先吊销全部 bootstrap 会话，再拒绝。
 * 导航 302 登录页（浏览器表单就是导航），其余 403 固定句。**绝不写盘。**
 */
async function denyAlreadyConfigured(
  deps: SetupEndpointDeps,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  deps.logger.warn("setup rejected: instance already configured");
  await revokeBootstrapSessions(deps);
  if (isNavigationRequest(req)) {
    redirectToLogin(res);
    return;
  }
  sendText(res, 403, ALREADY_CONFIGURED);
}

/** 未认证的 POST：导航 302 登录页（浏览器表单就是导航），其余 401。 */
function denyUnauthenticated(req: IncomingMessage, res: ServerResponse): void {
  if (isNavigationRequest(req)) {
    redirectToLogin(res);
    return;
  }
  sendText(res, 401, UNAUTHORIZED);
}

/** 读表单体；413/415 在这里直接写响应，其余流异常向上抛（webserver 统一处理）。 */
async function readForm(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<URLSearchParams | undefined> {
  try {
    return await parseFormBody(req);
  } catch (error) {
    const failed = error as { status?: number; message?: string };
    if (typeof failed.status !== "number") throw error;
    if (failed.status === 413) res.setHeader("connection", "close");
    sendText(res, failed.status, failed.message ?? "bad request");
    return undefined;
  }
}
