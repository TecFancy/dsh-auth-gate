/**
 * 登录失败页渲染（D20）：把「错凭据 / 锁定」两类失败从 `text/plain` 裸文本改为登录卡片
 * HTML（error slot），让浏览器表单能看见错误而不是落进空白页。状态码保持 401 / 429 / 403
 * 不变（P9/P14），文案只允许字典常量或由 `retry-after` 整数生成的模板，绝不读 query、
 * 绝不反射请求文本（防开放重定向式任意文案）。
 */
import type { ServerResponse } from "node:http";
import {
  lockoutMessage,
  passkeyOnlyLoginPageHtml,
  passwordLoginPageHtml,
  totpChallengePageHtml,
} from "../../../shared/login-page/index.js";
import { DEFAULT_LANGUAGE, copyFor, type Language } from "../../../shared/i18n/index.js";
import { setPasskeyPermissionsPolicy } from "../../../shared/http/index.js";
import { loginPath } from "../../../shared/protocol/index.js";

const EN = copyFor(DEFAULT_LANGUAGE);

/** 未知用户 / 错口令 / 禁用三态共用的唯一常量（P9 反枚举）。 */
export const INVALID_CREDENTIALS = EN["login.invalidCredentials"];

/**
 * 口令登录被策略关闭时的唯一常量（`passkey: "required"`）。不复用 `INVALID_CREDENTIALS`：
 * 这里凭据可能完全正确，说「用户名或密码错」会把用户引向改密码这条死路。
 */
export const PASSKEY_ONLY_DISABLED_TEXT = EN["login.passwordLoginDisabled"];

/**
 * TOTP 第二段拒绝的唯一常量（D21）：错码、重放码、账号已无 secret 三态共用。
 * 不复用 `INVALID_CREDENTIALS`：走到这一步口令是对的，说「用户名或密码错」会指向错误的
 * 手因；也不能细分重放/过期/漂移，否则等于给攻击者一个反馈探针。
 */
export const INVALID_TOTP_CODE = EN["login.invalidTotp"];

export interface FailurePageContext {
  /** 反钓鱼身份块 host（D14）。 */
  host: string;
  /** 校验过的 next（登录成功后的目标）。 */
  next: string;
  /** 用户刚提交的用户名（已 trim）；无条件回填，避免「只有真用户才回填」的枚举侧通道。 */
  username: string;
  /** 共存模式下 DSH 原生设备配对入口（仅最外层登录卡使用；TOTP 挑战页保持不放）。 */
  nativeLoginHref?: string | undefined;
  /** 本次请求解析出的展示语言；缺省英文。 */
  language?: Language | undefined;
}

function languageOf(ctx: { language?: Language | undefined }): Language {
  return ctx.language ?? DEFAULT_LANGUAGE;
}

/** 401 错凭据：HTML 卡片 + error slot（用户名回填、密码必然为空）。 */
export function sendInvalidCredentials(res: ServerResponse, ctx: FailurePageContext): void {
  const language = languageOf(ctx);
  sendHtml(
    res,
    401,
    passwordLoginPageHtml(ctx.next, copyFor(language)["login.invalidCredentials"], {
      host: ctx.host,
      username: ctx.username,
      nativeLoginHref: ctx.nativeLoginHref,
      language,
    }),
  );
}

/** 429 密码段：同一张卡片 + 锁定文案（静态秒数；按钮保持可用，无 JS 也能重试）。 */
export function sendLockout(
  res: ServerResponse,
  ctx: FailurePageContext,
  retryAfterSeconds: number,
): void {
  const language = languageOf(ctx);
  res.setHeader("retry-after", String(retryAfterSeconds));
  sendHtml(
    res,
    429,
    passwordLoginPageHtml(ctx.next, lockoutMessage(retryAfterSeconds, language), {
      host: ctx.host,
      username: ctx.username,
      nativeLoginHref: ctx.nativeLoginHref,
      language,
    }),
  );
}

/** 429 TOTP 段：挑战卡 + 锁定文案（挑战 cookie 保留，窗口过后可继续同一账号）。 */
export function sendTotpLockout(
  res: ServerResponse,
  ctx: FailurePageContext,
  retryAfterSeconds: number,
): void {
  const language = languageOf(ctx);
  res.setHeader("retry-after", String(retryAfterSeconds));
  sendHtml(
    res,
    429,
    totpChallengePageHtml(ctx.next, lockoutMessage(retryAfterSeconds, language), {
      host: ctx.host,
      who: ctx.username,
      resetHref: loginPath(ctx.next, "password"),
      language,
    }),
  );
}

/**
 * 403 口令登录已被策略关闭（`passkey: "required"`，issue #133）：渲染 passkey-only 卡片。
 *
 * 状态码取 403 而不是 401：凭据可能完全正确，拒绝的理由是策略而不是身份，401 会误导客户端
 * 去重试。响应与输入无关（不读用户名、不读密码、不读挑战 cookie），因此没有枚举侧信道。
 */
export function sendPasswordLoginDisabled(
  res: ServerResponse,
  ctx: {
    host: string;
    next: string;
    nativeLoginHref?: string | undefined;
    language?: Language | undefined;
  },
): void {
  const language = languageOf(ctx);
  sendHtml(
    res,
    403,
    passkeyOnlyLoginPageHtml(ctx.next, copyFor(language)["login.passwordLoginDisabled"], {
      host: ctx.host,
      nativeLoginHref: ctx.nativeLoginHref,
      language,
    }),
  );
}

/** 统一写出：no-store 必须在 writeHead 之前（headers sent 之后再 setHeader 会抛 ERR_HTTP_HEADERS_SENT）。 */
function sendHtml(res: ServerResponse, status: number, html: string): void {
  res.setHeader("cache-control", "no-store");
  setPasskeyPermissionsPolicy(res);
  res.writeHead(status, { "content-type": "text/html; charset=utf-8" });
  res.end(html);
}
