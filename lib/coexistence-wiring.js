import { HostSessionGate, localSessionKind } from "./host-session-gate.js";
import { wireHostSessionVerifier } from "./host-session-wiring.js";
import { mountNativeEntryWiring } from "./native-entry-wiring.js";
/** 两个共存开关的启动期约束：原生登录必须落在宿主会话信任之上，且不与匿名路由委托混用。 */
export function assertCoexistenceConfig(config) {
    if (config.nativeLoginRoutes && config.hostSessionTrust !== "owner") {
        throw new Error('dsh-auth-gate: nativeLoginRoutes requires hostSessionTrust: "owner"');
    }
    if (config.nativeLoginRoutes && config.respectAnonymousRoutes) {
        throw new Error("dsh-auth-gate: nativeLoginRoutes cannot be combined with respectAnonymousRoutes");
    }
}
/** 建宿主会话验证器与组合门，并在稍后给原生登录入口挂前置监听器。 */
export function wireCoexistence(input) {
    const verifier = input.config.hostSessionTrust === "owner"
        ? wireHostSessionVerifier(input.ctx, input.log)
        : undefined;
    const gate = verifier === undefined
        ? undefined
        : new HostSessionGate({
            base: () => input.auth.gate,
            verifier,
            trustHostSessions: true,
            nativeLoginRoutes: input.config.nativeLoginRoutes,
            localSession: (req) => localSessionKind(req, input.config.cookieName, input.auth.sessions),
        });
    return {
        gate,
        mountNativeEntry(probe) {
            if (verifier === undefined)
                return;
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
