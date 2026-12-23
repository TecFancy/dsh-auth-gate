import type { IncomingMessage, ServerResponse } from "node:http";
import type { PasswordEndpointsDeps } from "./password-endpoints.js";
/**
 * `GET /auth/login`：按策略三选一渲染。
 *
 * - 口令可用（默认）：`?stage=password` 清挑战 cookie 后渲染密码卡；有合法挑战 cookie 渲染
 *   TOTP 卡；否则密码卡。
 * - `passkey: "required"` 且 WebAuthn 可用：**恒**渲染 passkey-only 卡。`?stage=password` 与
 *   残留挑战 cookie 都不改变结果 - 否则它们就成了绕过策略的入口。
 * - `passkey: "required"` 但 WebAuthn 配置不成立：渲染诊断卡（issue #133 第 4 点：配置失效
 *   不恢复口令登录，而是给出可诊断的错误）。
 *
 * 带合法 `?lang=` 的 GET 在这里先行处理：写语言偏好 cookie 并 302 到剔除 `lang` 的规范
 * URL；这一步不清挑战 cookie、不改变认证顺序，规范 GET 才走原有 stage/挑战逻辑。
 */
export declare function renderLoginPage(deps: PasswordEndpointsDeps, req: IncomingMessage, res: ServerResponse): void;
