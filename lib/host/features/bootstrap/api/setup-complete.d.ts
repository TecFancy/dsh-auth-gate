import type { ServerResponse } from "node:http";
import type { SetupEndpointDeps } from "./setup-endpoint.js";
import { type Language } from "../../../shared/i18n/index.js";
/** token 模式：服务端生成并保存令牌 → 吊销 bootstrap 会话 → 签发正式会话 → 结果页。 */
export declare function completeTokenSetup(deps: SetupEndpointDeps, res: ServerResponse, language: Language): Promise<void>;
export interface PasswordForm {
    username: string;
    password: string;
    confirm: string;
}
/** password 模式：确认口令 → 建管理员 → 吊销 bootstrap 会话 → 签发正式会话 → 回首页。 */
export declare function completePasswordSetup(deps: SetupEndpointDeps, res: ServerResponse, form: PasswordForm, language: Language): Promise<void>;
export declare function pageInput(deps: SetupEndpointDeps): {
    mode: "token" | "password";
    tokenRef: string;
    cookieSecure: boolean;
    sessionTtl: number;
    usersPath: string;
};
/** 关窗：向导完成后所有 bootstrap 会话立即失效；吊销失败不改变已经成立的成功语义。 */
export declare function revokeBootstrapSessions(deps: SetupEndpointDeps): Promise<void>;
