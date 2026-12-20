import type { Context } from "@deepseek-ai/cordis";
import { type HostSessionVerifier } from "./host-session-gate.js";
export interface HostSessionVerifierLog {
    error(message: unknown): void;
    info(message: unknown): void;
    warn?(message: unknown): void;
}
/**
 * 接入宿主认证注册表，供门在本地会话缺失时验证 DSH Token / Remote 会话。
 *
 * 注册表只在 `connection.authentication.authenticate` 确实存在时算可用；服务晚到或卸载
 * 都按不可用处理，门会拒绝而不是把请求当作匿名放行。结果必须是同步的 PeerAdmission：
 * thenable / 未知形状 / 非 owner / 已 abort 的 Peer 都按不可用或缺失处理。
 */
export declare function wireHostSessionVerifier(ctx: Context, log: HostSessionVerifierLog): HostSessionVerifier;
