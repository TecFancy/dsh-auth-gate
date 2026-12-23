import type { IncomingMessage, ServerResponse } from "node:http";
import {
  passkeyOnlyLoginPageHtml,
  passkeyOnlyUnavailablePageHtml,
  passwordLoginPageHtml,
  totpChallengePageHtml,
} from "../../../shared/login-page/index.js";
import {
  parseCookieHeader,
  queryOf,
  resolvePublicHost,
  setPasskeyPermissionsPolicy,
  validateNext,
} from "../../../shared/http/index.js";
import { loginPath } from "../../../shared/protocol/index.js";
import {
  languageFromQueryValue,
  loginLanguageSwitchLocation,
  requestLanguage,
  sendLanguageSwitch,
  type Language,
} from "../../../shared/i18n/index.js";
import { buildSetCookie } from "../../../entities/session/index.js";
import { CHALLENGE_COOKIE, parseChallengeValue } from "../model/challenge-cookie.js";
import { resolveLoginNotice } from "../model/login-notice.js";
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
export function renderLoginPage(
  deps: PasswordEndpointsDeps,
  req: IncomingMessage,
  res: ServerResponse,
): void {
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
  const host = resolvePublicHost(deps.publicHost, req.headers.host);
  // P1.1 / D24：改密后客户端跳回本页说明原因。白名单解析（只认常量键），
  // 未知/注入值一律忽略；卡片文案永不来自请求文本。**只挂在密码卡上**：TOTP 挑战页
  // 的下一步是输验证码，"用新密码登录"那半句在那里是错的。
  const notice = resolveLoginNotice(query.get("notice"), language);
  // 2026-09-17 重设计：TOTP 段提供「换一个账号」回退。GET ?stage=password 显式清掉
  // 挑战 cookie 并渲染密码页。只清 cookie、不放行任何凭据：下次提交仍需密码 + TOTP。
  // 注意顺序：set-cookie 必须早于 writeHead（Node 在 headers sent 之后 setHeader 会抛
  // ERR_HTTP_HEADERS_SENT，线上表现为连接被重置、客户端拿不到任何响应）。
  const resetStage = query.get("stage") === "password";
  res.setHeader("cache-control", "no-store");
  setPasskeyPermissionsPolicy(res);
  if (resetStage) {
    res.setHeader("set-cookie", buildSetCookie(CHALLENGE_COOKIE, "", 0, deps.cookieSecure));
  }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  if (deps.passwordLoginDisabled === true) {
    res.end(passkeyOnlyPageHtml(deps, next, host, language, resetStage));
    return;
  }
  if (resetStage) {
    res.end(
      passwordLoginPageHtml(next, undefined, {
        host,
        notice,
        passkey: passkeyOf(deps),
        nativeLoginHref: deps.nativeLoginHref,
        language,
        stage: "password",
      }),
    );
    return;
  }
  // M4 T6：合法挑战 cookie → 渲染 TOTP 挑战页；否则密码页。
  // off 模式忽略 TOTP（T4）：残留/伪造 cookie 一律渲染密码页。
  const challenge = parseChallengeValue(
    parseCookieHeader(req.headers.cookie, CHALLENGE_COOKIE),
    deps.now(),
    deps.challengeMacKey,
  );
  const showTotp = challenge !== undefined && deps.totpMode !== "off";
  res.end(
    showTotp
      ? totpChallengePageHtml(next, undefined, {
          host,
          who: challenge,
          resetHref: loginPath(next, "password"),
          language,
        })
      : passwordLoginPageHtml(next, undefined, {
          host,
          notice,
          passkey: passkeyOf(deps),
          nativeLoginHref: deps.nativeLoginHref,
          language,
        }),
  );
}

/**
 * passkey-only 策略下的登录卡：WebAuthn 可用 → 通行密钥入口；不可用 → 诊断卡。
 * 两者都不渲染任何口令字段，`?stage=password` 与残留挑战 cookie 一律无效。
 */
function passkeyOnlyPageHtml(
  deps: PasswordEndpointsDeps,
  next: string,
  host: string,
  language: Language,
  resetStage: boolean,
): string {
  const options = {
    host,
    nativeLoginHref: deps.nativeLoginHref,
    language,
    ...(resetStage ? { stage: "password" as const } : {}),
  };
  if (passkeyOf(deps)?.enabled === true) return passkeyOnlyLoginPageHtml(next, undefined, options);
  return passkeyOnlyUnavailablePageHtml(deps.passkeyDisabledReason ?? "unavailable", options, next);
}

/** 登录页 passkey 入口的当前值（每次渲染现取，条件 UI 开关可运行时改写）。 */
function passkeyOf(
  deps: PasswordEndpointsDeps,
): { readonly enabled: boolean; readonly conditionalUi: boolean } | undefined {
  return deps.passkey?.();
}
