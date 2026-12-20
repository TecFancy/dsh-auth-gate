/** `allow` 与带 Peer 的放行统一判定；失败返回 false 时调用方可以收窄为 `GateDeny`。 */
export function isGateAllow(decision) {
    return (decision === "allow" ||
        (typeof decision === "object" && decision !== null && "allow" in decision));
}
/** 放行决策要交给原 handler/resource 的 Peer：未携带时沿用宿主传入的 Peer。 */
export function gateAllowedPeer(decision, admittedPeer) {
    return decision === "allow" ? admittedPeer : (decision.allow.peer ?? admittedPeer);
}
/** M1 惰性门：恒放行。M2 用 token/密码门整体替换。 */
export const noopGate = { decide: () => "allow" };
