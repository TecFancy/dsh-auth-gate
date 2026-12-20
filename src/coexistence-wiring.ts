/** 宿主会话互认与原生登录入口的组合接线（只在显式开启时安装）。 */
import type { Context } from "@deepseek-ai/cordis";
import type { ConfiguredProbe } from "./host/features/bootstrap/index.js";
import type { SessionStore } from "./host/entities/session/index.js";
import type { Gate, WrappableServer } from "./host/shared/guard/index.js";
import { HostSessionGate, localSessionKind } from "./host-session-gate.js";
import { wireHostSessionVerifier } from "./host-session-wiring.js";
import { mountNativeEntryWiring } from "./native-entry-wiring.js";

export interface CoexistenceConfig {
  readonly hostSessionTrust: "off" | "owner";
  readonly nativeLoginRoutes: boolean;
  readonly respectAnonymousRoutes: boolean;
  readonly cookieName: string;
  readonly cookieSecure: boolean;
}

export interface CoexistenceAuth {
  readonly gate: Gate;
  readonly sessions: SessionStore | undefined;
}

export interface CoexistenceLog {
  error(message: unknown): void;
  info(message: unknown): void;
  warn(message: unknown): void;
}

export interface CoexistenceInput {
  readonly ctx: Context;
  readonly server: WrappableServer;
  readonly config: CoexistenceConfig;
  readonly auth: CoexistenceAuth;
  readonly log: CoexistenceLog;
}

export interface CoexistenceWiring {
  readonly gate: Gate | undefined;
  /** 在首次引导语义就绪后挂前置兑换检查；未开启宿主会话信任时为空操作。 */
  mountNativeEntry(probe: ConfiguredProbe): void;
}

/** 两个共存开关的启动期约束：原生登录必须落在宿主会话信任之上，且不与匿名路由委托混用。 */
export function assertCoexistenceConfig(
  config: Pick<
    CoexistenceConfig,
    "hostSessionTrust" | "nativeLoginRoutes" | "respectAnonymousRoutes"
  >,
): void {
  if (config.nativeLoginRoutes && config.hostSessionTrust !== "owner") {
    throw new Error('dsh-auth-gate: nativeLoginRoutes requires hostSessionTrust: "owner"');
  }
  if (config.nativeLoginRoutes && config.respectAnonymousRoutes) {
    throw new Error(
      "dsh-auth-gate: nativeLoginRoutes cannot be combined with respectAnonymousRoutes",
    );
  }
}

/** 建宿主会话验证器与组合门，并在稍后给原生登录入口挂前置监听器。 */
export function wireCoexistence(input: CoexistenceInput): CoexistenceWiring {
  const verifier =
    input.config.hostSessionTrust === "owner"
      ? wireHostSessionVerifier(input.ctx, input.log)
      : undefined;
  const gate =
    verifier === undefined
      ? undefined
      : new HostSessionGate({
          base: () => input.auth.gate,
          verifier,
          trustHostSessions: true,
          nativeLoginRoutes: input.config.nativeLoginRoutes,
          localSession: (req) =>
            localSessionKind(req, input.config.cookieName, input.auth.sessions),
        });
  return {
    gate,
    mountNativeEntry(probe: ConfiguredProbe): void {
      if (verifier === undefined) return;
      mountNativeEntryWiring({
        ctx: input.ctx,
        server: input.server,
        hostSessionTrust: input.config.hostSessionTrust,
        nativeLoginRoutes: input.config.nativeLoginRoutes,
        probe,
        sessions: () => input.auth.sessions,
        cookieName: input.config.cookieName,
        cookieSecure: input.config.cookieSecure,
        verifier,
        log: input.log,
      });
    },
  };
}
