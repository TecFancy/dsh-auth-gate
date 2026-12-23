import type { ServerResponse } from "node:http";
import type { SetupEndpointDeps } from "./setup-endpoint.js";
import { BOOTSTRAP_SESSION_KIND, CONTINUE_PATH } from "../../../shared/protocol/index.js";
import { copyFor, type Language } from "../../../shared/i18n/index.js";
import { redirectTo, sendHtml, sendText } from "../model/respond.js";
import { setupPageHtml, setupResultHtml } from "../model/setup-page.js";

const SAVE_FAILED =
  "Could not store the access token. Set DSH_AUTH_TOKEN in the environment and restart dsh.";
const ADMIN_FAILED = "Could not create the administrator account. Check the users file and retry.";

/** token 模式：服务端生成并保存令牌 → 吊销 bootstrap 会话 → 签发正式会话 → 结果页。 */
export async function completeTokenSetup(
  deps: SetupEndpointDeps,
  res: ServerResponse,
  language: Language,
): Promise<void> {
  const outcome = await deps.saveToken();
  if (outcome.status === "failed") {
    deps.logger.warn("setup failed: access token not stored");
    sendText(res, 500, SAVE_FAILED);
    return;
  }
  await revokeBootstrapSessions(deps);
  await deps.issueFullSession("token", res);
  deps.logger.info("setup complete: access token saved");
  sendHtml(
    res,
    200,
    setupResultHtml({
      token: outcome.token ?? "",
      unreadable: outcome.status === "saved-unreadable",
      language,
    }),
  );
}

export interface PasswordForm {
  username: string;
  password: string;
  confirm: string;
}

/** password 模式：确认口令 → 建管理员 → 吊销 bootstrap 会话 → 签发正式会话 → 回首页。 */
export async function completePasswordSetup(
  deps: SetupEndpointDeps,
  res: ServerResponse,
  form: PasswordForm,
  language: Language,
): Promise<void> {
  const copy = copyFor(language);
  if (form.password !== form.confirm) {
    renderForm(deps, res, copy["setup.mismatch"], language);
    return;
  }
  const outcome = await deps.createAdmin(form.username, form.password);
  if (outcome === "invalid") {
    renderForm(deps, res, copy["setup.invalid"], language);
    return;
  }
  if (outcome === "conflict") {
    renderForm(deps, res, copy["setup.conflict"], language);
    return;
  }
  if (outcome === "failed") {
    deps.logger.warn("setup failed: administrator account not created");
    sendText(res, 500, ADMIN_FAILED);
    return;
  }
  await revokeBootstrapSessions(deps);
  await deps.issueFullSession(form.username, res, outcome.credentialVersion);
  deps.logger.info("setup complete: administrator created");
  redirectTo(res, CONTINUE_PATH);
}

/** 表单级失败：400 重渲染向导页（错误文案是当前语言的固定句子，不回显表单内容）。 */
function renderForm(
  deps: SetupEndpointDeps,
  res: ServerResponse,
  error: string,
  language: Language,
): void {
  sendHtml(res, 400, setupPageHtml({ ...pageInput(deps), error, language }));
}

export function pageInput(deps: SetupEndpointDeps): {
  mode: "token" | "password";
  tokenRef: string;
  cookieSecure: boolean;
  sessionTtl: number;
  usersPath: string;
} {
  return {
    mode: deps.mode,
    tokenRef: deps.tokenRef,
    cookieSecure: deps.cookieSecure,
    sessionTtl: deps.sessionTtlSeconds,
    usersPath: deps.usersPath,
  };
}

/** 关窗：向导完成后所有 bootstrap 会话立即失效；吊销失败不改变已经成立的成功语义。 */
export async function revokeBootstrapSessions(deps: SetupEndpointDeps): Promise<void> {
  const store = deps.sessions();
  if (store === undefined) return;
  try {
    const revoked = await store.revokeByKind(BOOTSTRAP_SESSION_KIND);
    if (revoked > 0) deps.logger.info(`bootstrap sessions revoked: ${revoked}`);
  } catch {
    deps.logger.warn("bootstrap session revoke failed");
  }
}
