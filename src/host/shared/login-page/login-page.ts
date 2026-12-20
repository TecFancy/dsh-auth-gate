import {
  CARD_STYLE,
  EYE_CLOSED_SVG,
  EYE_OPEN_SVG,
  EYE_SCRIPT,
  SUBMIT_SCRIPT,
  TOTP_SCRIPT,
} from "./login-page-assets.js";
import { escapeHtml } from "./html-escape.js";
import {
  PASSKEY_STYLE,
  passkeyLoginFragment,
  passkeyLoginScript,
  type PasskeyLoginOptions,
} from "./passkey-login.js";
import { LOGIN_PATH } from "../protocol/index.js";

/** host 只做安全帽：防超长头撑爆页面；视觉截断交给 CSS（ellipsis + title 全文）。 */
const HOST_MAX_LENGTH = 253;

export interface LoginPageOptions {
  /** 当前实例的 origin/host（反钓鱼身份块）；空串或缺省时不渲染该行。 */
  host?: string | undefined;
  /** 已通过第一段的账号名（仅 TOTP 段拿得到），渲染为 "Signing in as ..."。 */
  who?: string | undefined;
  /** 「换一个账号」回退链接（仅 TOTP 段）；服务端需在该 GET 上清掉挑战 cookie。 */
  resetHref?: string | undefined;
  /**
   * 失败页回填的用户名（D20）：未知用户 / 错口令 / 禁用三态**同样回填**，
   * 否则「只有真用户才回填」本身就是账号存在性预言机。密码字段永不回填。
   */
  username?: string | undefined;
  /**
   * 卡片顶部的「原因」提示（P1.1 / D24）。只接受服务端白名单常量（调用方负责），
   * 绝不来自请求文本：本字段一律 escapeHtml，且不改变 error/hint 槽语义。
   */
  notice?: string | undefined;
  /**
   * passkey 登录入口（M6 §5.7）。缺省或 `enabled: false` → 页面与旧版逐字相同；
   * `conditionalUi` 只影响内联脚本与用户名框的 autocomplete 提示，不改变口令路径。
   */
  passkey?: PasskeyLoginOptions | undefined;
  /**
   * DSH 原生设备配对入口（`nativeLoginRoutes` 开启时由端点注入）：登录卡在表单/通行密钥
   * 入口下方显示站内链接与下一步提示；缺省时不改动任何旧页面输出。
   */
  nativeLoginHref?: string | undefined;
}

export interface FieldSpec {
  id: string;
  label: string;
  name: string;
  autocomplete: string;
  placeholder: string;
  type: "text" | "password";
  /** M2 §4.4 / M3 P13 冻结要求：token 字段与 password 表单的密码字段需要它。 */
  autofocus?: boolean;
  /** 表单级错误时标记该字段（密码/令牌/验证码），配 aria-describedby 指向错误槽。 */
  invalid?: boolean;
  /** 回填值（走 escapeHtml；仅非空时渲染 value，密码字段一律不设）。 */
  value?: string | undefined;
  /** 附加 HTML 属性字符串（原样拼入 input 标签；调用方保证转义）。 */
  attrs?: string;
  /** 额外 class（如 TOTP 的 code）。 */
  className?: string | undefined;
}

export interface LoginCardOptions {
  /** 文档标题（<title>）。 */
  title: string;
  /** kicker 文案（<h1>）：Sign in / Two-factor。 */
  kicker: string;
  /** 副标题/hint 文案；缺省不渲染。 */
  hint?: string | undefined;
  /** 每个字段：id/label/name/autocomplete/placeholder/type。 */
  fields: FieldSpec[];
  submitLabel: string;
  next: string;
  /** 显式允许 undefined：公开函数透传 `error?: string`（exactOptionalPropertyTypes）。 */
  error?: string | undefined;
  options?: LoginPageOptions | undefined;
  /** 仅 TOTP 段注入的内联增强脚本。 */
  script?: string | undefined;
  /** 追加到共享样式表末尾的页面专属样式（passkey 按钮；token/TOTP 页不传）。 */
  style?: string | undefined;
  /** 插在口令表单之后、回退链接之前的片段（passkey 入口；token/TOTP 页不传）。 */
  afterForm?: string | undefined;
  /**
   * `false` = 不渲染 `<form>` 骨架（passkey-only 页：没有可提交的字段，登录走 passkey 自己的
   * 隐藏表单）。此时 `fields`/`submitLabel`/`next` 都不参与渲染，`afterForm` 直接落在卡片主体里。
   */
  form?: false | undefined;
}

/** 可选的页面片段：缺省/空串时一个字节都不注入，旧页面因此保持逐字不变。 */
function blockHtml(value: string | undefined): string {
  return value === undefined || value === "" ? "" : `${value}\n`;
}

/** 原生登录入口链接与下一步提示；没有开关注入 href 时返回 undefined，旧页面保持逐字不变。 */
export function nativeLoginFragment(options: LoginPageOptions | undefined): string | undefined {
  const href = options?.nativeLoginHref;
  if (href === undefined || href === "") return undefined;
  return `<a class="back" href="${escapeHtml(href)}">Pair this device</a>
<p class="hint">On the next page, select "Request to pair" to get a pairing code; approve it on a signed-in device.</p>`;
}

/** 渲染公共卡片骨架（kicker/host/错误槽/hint/表单/页脚），全部动态文本 HTML-escape。 */
export function renderLoginCard(spec: LoginCardOptions): string {
  const opts = spec.options ?? {};
  const host = (opts.host ?? "").trim().slice(0, HOST_MAX_LENGTH);
  const hostHtml =
    host === ""
      ? ""
      : `<p class="host" title="${escapeHtml(host)}" dir="ltr"><span class="mark" aria-hidden="true"></span>${escapeHtml(host)}</p>`;
  const whoHtml =
    opts.who === undefined || opts.who === ""
      ? ""
      : `<p class="who">Signing in as ${escapeHtml(opts.who)}</p>`;
  // P1.1：原因提示（改密后跳回登录页时说明"为什么"）。排在 error 之前：两者同时出现
  // （理论上不会）时先读原因再读失败信息，比"先报错再祝贺"顺。
  const noticeHtml =
    opts.notice === undefined || opts.notice === ""
      ? ""
      : `<p class="notice" role="status">${escapeHtml(opts.notice)}</p>`;
  const errorHtml =
    spec.error === undefined
      ? ""
      : `<p class="error" id="err" role="alert">${escapeHtml(spec.error)}</p>`;
  const hintHtml = spec.hint === undefined ? "" : `<p class="hint">${escapeHtml(spec.hint)}</p>`;
  const fieldsHtml = spec.fields
    .map((field) => {
      const autofocusAttr = field.autofocus === true ? " autofocus" : "";
      const classAttr = field.className === undefined ? "" : ` class="${field.className}"`;
      const invalidAttr =
        spec.error !== undefined && field.invalid === true
          ? ' aria-invalid="true" aria-describedby="err"'
          : "";
      const extraAttr = field.attrs === undefined ? "" : ` ${field.attrs}`;
      const valueAttr =
        field.value === undefined || field.value === ""
          ? ""
          : ` value="${escapeHtml(field.value)}"`;
      const input = `<input id="${field.id}"${classAttr} type="${field.type}" name="${field.name}"${valueAttr} autocomplete="${field.autocomplete}" placeholder="${field.placeholder}" required${autofocusAttr}${invalidAttr}${extraAttr}>`;
      if (field.type === "password") {
        return `<div class="field"><label for="${field.id}">${field.label}</label><span class="pw">${input}<button type="button" class="eye" data-toggle="${field.id}" aria-label="Show password" aria-pressed="false"><span class="eye-open">${EYE_OPEN_SVG}</span><span class="eye-closed" hidden>${EYE_CLOSED_SVG}</span></button></span></div>`;
      }
      return `<div class="field"><label for="${field.id}">${field.label}</label>${input}</div>`;
    })
    .join("");
  const resetHtml =
    opts.resetHref === undefined
      ? ""
      : `<a class="back" href="${escapeHtml(opts.resetHref)}">Use a different account</a>`;
  // 缺省时逐字保持旧页面：不注入空行/空样式，既有页面快照断言不受影响。
  const styleHtml = spec.style ?? "";
  // 失败页标题前缀（可达性）：整页导航后已填充的 role="alert" 常不被读屏播报
  // （APG/MDN/ARIA19 一致），GOV.UK 的做法是让 <title> 先说 "Error:"。
  const docTitle = spec.error === undefined ? spec.title : `Error: ${spec.title}`;
  // passkey-only 页没有可提交字段：不渲染 <form>，片段直接进卡片主体。
  const bodyHtml =
    spec.form === false
      ? `${noticeHtml}${errorHtml}${hintHtml}${blockHtml(spec.afterForm)}`
      : `<form method="post" action="${LOGIN_PATH}">
<input type="hidden" name="next" value="${escapeHtml(spec.next)}">
${noticeHtml}${errorHtml}${hintHtml}${fieldsHtml}
<button type="submit">${escapeHtml(spec.submitLabel)}</button>
</form>
${blockHtml(spec.afterForm)}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(docTitle)}</title>
<style>${CARD_STYLE}${styleHtml}</style>
</head>
<body>
<main class="card">
<div class="head">
<h1 class="kicker">${escapeHtml(spec.kicker)}</h1>${hostHtml}${whoHtml}
</div>
${bodyHtml}${resetHtml}
<p class="meta"><a href="https://github.com/TecFancy/dsh-auth-gate" target="_blank" rel="noopener">Secured by dsh-auth-gate</a></p>
</main>
${spec.script ?? EYE_SCRIPT}
</body>
</html>
`;
}

/** token 模式登录页：单字段（共享访问令牌），恒时校验由端点负责。 */
export function loginPageHtml(next: string, error?: string, options?: LoginPageOptions): string {
  return renderLoginCard({
    title: "Sign in - dsh-auth-gate",
    kicker: "Sign in",
    hint: "Paste the access token issued by this instance's owner.",
    fields: [
      {
        id: "token",
        label: "Access token",
        name: "token",
        autocomplete: "current-password",
        placeholder: "Paste your token",
        type: "password",
        autofocus: true,
        invalid: true,
        attrs: 'spellcheck="false" autocapitalize="off"',
      },
    ],
    submitLabel: "Continue",
    next,
    error,
    options,
    afterForm: nativeLoginFragment(options),
  });
}

/** password 模式登录页（P13）：username + password 两字段，同款卡片样式。 */
export function passwordLoginPageHtml(
  next: string,
  error?: string,
  options?: LoginPageOptions,
): string {
  const username = options?.username ?? "";
  // passkey 入口默认不渲染（缺省/未启用时页面与旧版逐字相同）；条件 UI 开启时
  // 用户名框加 `webauthn` autocomplete 提示，凭据才会出现在浏览器的自动填充里。
  const passkey = options?.passkey;
  const passkeyEnabled = passkey?.enabled === true;
  const conditionalUi = passkeyEnabled && passkey?.conditionalUi === true;
  // 失败页焦点策略：用户名为空（空提交 / 手机上被 autofill 清掉）→ 焦点给用户名；
  // 否则给密码框（用户只需重敲密码，且 aria-describedby 会把错误一起读出来）。
  const focusUsername = error !== undefined && username.trim() === "";
  const afterForm = [
    passkey === undefined ? "" : passkeyLoginFragment(next, passkey),
    nativeLoginFragment(options) ?? "",
  ]
    .filter((part) => part !== "")
    .join("\n");
  return renderLoginCard({
    title: "Sign in - dsh-auth-gate",
    kicker: "Sign in",
    hint: "Use the credentials issued by this instance's owner.",
    fields: [
      {
        id: "username",
        label: "Username",
        name: "username",
        autocomplete: conditionalUi ? "username webauthn" : "username",
        placeholder: "Enter your username",
        type: "text",
        autofocus: focusUsername,
        invalid: true,
        value: username,
        attrs: 'autocapitalize="off" spellcheck="false"',
      },
      {
        id: "password",
        label: "Password",
        name: "password",
        autocomplete: "current-password",
        placeholder: "Enter your password",
        type: "password",
        autofocus: !focusUsername,
        invalid: true,
      },
    ],
    submitLabel: "Continue",
    next,
    error,
    options,
    script: EYE_SCRIPT + SUBMIT_SCRIPT + (passkeyEnabled ? passkeyLoginScript(conditionalUi) : ""),
    style: passkeyEnabled ? PASSKEY_STYLE : undefined,
    afterForm: afterForm === "" ? undefined : afterForm,
  });
}

/** TOTP 挑战页（M4 T6）：单验证码字段，两段式登录第二段。 */
export function totpChallengePageHtml(
  next: string,
  error?: string,
  options?: LoginPageOptions,
): string {
  return renderLoginCard({
    title: "Two-factor - dsh-auth-gate",
    kicker: "Two-factor",
    hint: "Enter the 6-digit code from your authenticator app.",
    fields: [
      {
        id: "code",
        label: "Verification code",
        name: "code",
        autocomplete: "one-time-code",
        placeholder: "000000",
        type: "text",
        autofocus: true,
        invalid: true,
        className: "code",
        attrs:
          'inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocapitalize="off" spellcheck="false"',
      },
    ],
    submitLabel: "Verify",
    next,
    error,
    options,
    script: TOTP_SCRIPT,
  });
}
