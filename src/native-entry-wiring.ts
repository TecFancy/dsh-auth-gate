import type { Context } from "@deepseek-ai/cordis";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { ConfiguredProbe } from "./host/features/bootstrap/index.js";
import {
  isBootstrapSession,
  sessionOfRequest,
  type SessionStore,
} from "./host/entities/session/index.js";
import { isRestrictedSession } from "./host/features/password/index.js";
import {
  denyReply,
  nativeExchangeTrigger,
  writeGuardReply,
  type GuardRequest,
  type NativeExchangeTrigger,
  type WrappableServer,
} from "./host/shared/guard/index.js";
import type { HostSessionVerifier } from "./host-session-gate.js";
import { secureNativeTokenCookies } from "./native-cookie-response.js";

type Next = () => Promise<void>;
type RequestListener = (req: IncomingMessage, res: ServerResponse, next: Next) => Promise<void>;

interface WebAuthFacts {
  readonly headers: IncomingMessage["headers"];
  readonly method: string | undefined;
  readonly url: URL;
  readonly transport: "http";
  readonly socket: IncomingMessage["socket"];
}

type WebAdmission =
  { readonly kind: "allow" } | { readonly kind: "deny"; readonly status: 401 | 403 | 503 };

interface NativeEventContext {
  on?(
    name: "webserver/request",
    listener: RequestListener,
    options?: { readonly prepend?: boolean },
  ): unknown;
  bail?(
    target: unknown,
    name: "webserver/authorize",
    request: WebAuthFacts,
    policy: "anonymous",
  ): WebAdmission | undefined;
}

export interface NativeEntryWiringInput {
  readonly ctx: Context;
  readonly server: WrappableServer;
  readonly hostSessionTrust: "off" | "owner";
  readonly nativeLoginRoutes: boolean;
  readonly probe: ConfiguredProbe;
  readonly sessions: () => SessionStore | undefined;
  readonly cookieName: string;
  readonly cookieSecure: boolean;
  readonly verifier: HostSessionVerifier;
  readonly log: { error(message: unknown): void; warn(message: unknown): void };
}

/**
 * 在 DSH 的 Token / QR 兑换监听器之前加一道前置判定。
 *
 * 兑换发生在 `webserver/request` 瀑布里、早于路由守卫；只改门会漏掉“原生登录开关关闭时
 * 仍能换取宿主会话”的路径。这里校验精确形状、开关、配置完成、本地会话限制、宿主能力与
 * 来源围栏，之后才 `await next()`；Token 兑换成功时还负责按 `cookieSecure` 补齐 Secure。
 */
export function mountNativeEntryWiring(input: NativeEntryWiringInput): void {
  if (input.hostSessionTrust !== "owner") return;
  const events = input.ctx as unknown as NativeEventContext;
  if (typeof events.on !== "function") {
    input.log.warn("native login entries unavailable: context has no webserver/request event");
    return;
  }
  events.on("webserver/request", (req, res, next) => handleRequest(input, events, req, res, next), {
    prepend: true,
  });
}

async function handleRequest(
  input: NativeEntryWiringInput,
  events: NativeEventContext,
  req: IncomingMessage,
  res: ServerResponse,
  next: Next,
): Promise<void> {
  const facts: GuardRequest = { url: req.url, method: req.method, headers: req.headers };
  const trigger = nativeExchangeTrigger(facts);
  if (trigger === undefined) {
    await next();
    return;
  }
  try {
    const denied = await precheck(input, events, req, trigger);
    if (denied !== undefined) {
      if (!res.destroyed && !res.writableEnded)
        writeGuardReply(res, denyReply(req, { deny: { status: denied } }));
      return;
    }
    if (res.destroyed || res.writableEnded) return;
    if (trigger.kind === "token" && input.cookieSecure) secureNativeTokenCookies(res);
    await next();
  } catch (error) {
    input.log.error(
      `native login pre-check failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    if (!res.destroyed && !res.writableEnded && !res.headersSent) {
      writeGuardReply(res, denyReply(req, { deny: { status: 503 } }));
    }
  }
}

/** 返回 undefined 表示放行；否则是要写出的拒绝状态码。 */
async function precheck(
  input: NativeEntryWiringInput,
  events: NativeEventContext,
  req: IncomingMessage,
  trigger: NativeExchangeTrigger,
): Promise<401 | 403 | 503 | undefined> {
  if (!trigger.valid) return 401;
  if (!input.nativeLoginRoutes) return 403;
  if (!input.verifier.isAvailable()) return 503;
  const store = input.sessions();
  if (store === undefined) return 503;
  const session = sessionOfRequest(req, input.cookieName, store);
  if (session !== undefined && (isBootstrapSession(session) || isRestrictedSession(session)))
    return 403;
  const probeState = await input.probe.state();
  if (probeState !== "configured") return probeState === "unknown" ? 503 : 403;
  return authorizeSource(input, events, req);
}

/** 只查来源：策略是 anonymous，不验证凭据；缺少决定或异常按 503 fail-closed。 */
function authorizeSource(
  input: NativeEntryWiringInput,
  events: NativeEventContext,
  req: IncomingMessage,
): 403 | 503 | undefined {
  if (typeof events.bail !== "function") return 503;
  let url: URL;
  try {
    url = new URL(req.url ?? "/", "http://x");
  } catch {
    return 403;
  }
  let admission: WebAdmission | undefined;
  try {
    admission = events.bail(
      input.server,
      "webserver/authorize",
      { headers: req.headers, method: req.method, url, transport: "http", socket: req.socket },
      "anonymous",
    );
  } catch {
    return 503;
  }
  if (admission === undefined) return 503;
  if (admission.kind === "allow") return undefined;
  return admission.status === 403 ? 403 : 503;
}
