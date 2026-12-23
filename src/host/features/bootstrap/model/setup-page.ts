import { CARD_STYLE, escapeHtml, languageSwitchHtml } from "../../../shared/login-page/index.js";
import {
  DEFAULT_LANGUAGE,
  copyFor,
  formatCopy,
  htmlLang,
  setupLanguageHref,
  type Language,
} from "../../../shared/i18n/index.js";
import { CONTINUE_PATH, LOGIN_PATH, SETUP_PATH } from "../../../shared/protocol/index.js";

/**
 * 首次配置向导的服务端渲染（中英文，与登录页同一套卡片样式）。
 *
 * 页面里只出现配置摘要与表单，绝不渲染 launch token、也绝不渲染既有访问令牌；
 * 新生成的访问令牌只在 `setupResultHtml` 里出现一次（结果页不含语言切换链接，
 * 避免导航丢失一次性令牌）。所有动态值一律 HTML-escape。
 */

/** 向导页的少量补充样式（卡片骨架与配色全部来自登录页的 `CARD_STYLE`）。 */
const SETUP_STYLE = `
.card.wide{max-width:27rem}
.summary{margin:1.15rem 0 0;padding-top:1.15rem;border-top:1px solid var(--line);font-size:13px;line-height:20px;color:var(--muted)}
.summary dt{margin-top:10px;font-size:12px;font-weight:500;line-height:18px;color:var(--ink)}
.summary dd{margin:2px 0 0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all}
.note{margin:12px 0 0;font-size:12px;line-height:18px;color:var(--muted)}
.token{margin:1.15rem 0 0;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--field)}
.token code{display:block;font:600 13px/20px ui-monospace,SFMono-Regular,Menlo,monospace;word-break:break-all}
`;

export interface SetupPageInput {
  mode: "token" | "password";
  tokenRef: string;
  cookieSecure: boolean;
  sessionTtl: number;
  usersPath: string;
  error?: string | undefined;
  /** 本页渲染语言；缺省英文。 */
  language?: Language | undefined;
}

export interface SetupResultInput {
  token: string;
  /** true = 写盘成功但当前进程读不回来：重启 dsh 后它才成为唯一凭据。 */
  unreadable: boolean;
  /** 本页渲染语言；缺省英文。 */
  language?: Language | undefined;
}

function page(title: string, body: string, language: Language): string {
  return `<!doctype html>
<html lang="${htmlLang(language)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${CARD_STYLE}${SETUP_STYLE}</style>
</head>
<body>
${body}
</body>
</html>
`;
}

function switchHtml(language: Language): string {
  return languageSwitchHtml({
    language,
    enHref: setupLanguageHref("en"),
    zhHref: setupLanguageHref("zh"),
  });
}

/** 配置摘要：告诉运营者当前生效的启动期设置，并指明要改得编辑哪个文件。 */
function summaryHtml(input: SetupPageInput, copy: ReturnType<typeof copyFor>): string {
  const rows: [string, string][] =
    input.mode === "token"
      ? [
          [copy["setup.rowMode"], copy["setup.modeToken"]],
          [copy["setup.rowCredentialRef"], input.tokenRef],
        ]
      : [
          [copy["setup.rowMode"], copy["setup.modePassword"]],
          [copy["setup.rowUsersFile"], input.usersPath],
        ];
  rows.push([
    copy["setup.rowCookieSecure"],
    input.cookieSecure ? copy["setup.cookieSecureOn"] : copy["setup.cookieSecureOff"],
  ]);
  rows.push([
    copy["setup.rowSessionLifetime"],
    formatCopy(copy["setup.sessionLifetime"], { seconds: input.sessionTtl }),
  ]);
  const items = rows
    .map(([name, value]) => `<dt>${escapeHtml(name)}</dt><dd>${escapeHtml(value)}</dd>`)
    .join("");
  const note = formatCopy(copy["setup.settingsNote"], {
    file: "<code>$DSH_HOME/cordis.patch.yml</code>",
  });
  return `<dl class="summary">${items}</dl>
<p class="note">${note}</p>`;
}

/** 模式相关的表单主体：token 模式只有一个按钮，password 模式是三个字段的建号表单。 */
function formBodyHtml(input: SetupPageInput, copy: ReturnType<typeof copyFor>): string {
  if (input.mode === "token") {
    return `<p class="hint">${escapeHtml(copy["setup.tokenHint"])}</p>
<button type="submit">${escapeHtml(copy["setup.generateToken"])}</button>`;
  }
  return `<p class="hint">${escapeHtml(copy["setup.passwordHint"])}</p>
<div class="field"><label for="username">${escapeHtml(copy["setup.usernameLabel"])}</label><input id="username" type="text" name="username" autocomplete="username" placeholder="${escapeHtml(copy["setup.usernamePlaceholder"])}" required autofocus spellcheck="false"></div>
<div class="field"><label for="password">${escapeHtml(copy["setup.passwordLabel"])}</label><input id="password" type="password" name="password" autocomplete="new-password" placeholder="${escapeHtml(copy["setup.passwordPlaceholder"])}" required></div>
<div class="field"><label for="confirm">${escapeHtml(copy["setup.confirmLabel"])}</label><input id="confirm" type="password" name="confirm" autocomplete="new-password" placeholder="${escapeHtml(copy["setup.confirmPlaceholder"])}" required></div>
<button type="submit">${escapeHtml(copy["setup.createAdministrator"])}</button>`;
}

/** 向导页（GET，bootstrap 会话）。 */
export function setupPageHtml(input: SetupPageInput): string {
  const language = input.language ?? DEFAULT_LANGUAGE;
  const copy = copyFor(language);
  const errorHtml =
    input.error === undefined
      ? ""
      : `<p class="error" id="err" role="alert">${escapeHtml(input.error)}</p>`;
  return page(
    copy["setup.title"],
    `<main class="card wide">
<div class="head">
<h1 class="kicker">${escapeHtml(copy["setup.kicker"])}</h1>
<p class="host" dir="ltr">${escapeHtml(copy["setup.host"])}</p>
</div>
<form method="post" action="${SETUP_PATH}">
${errorHtml}${formBodyHtml(input, copy)}
</form>
${summaryHtml(input, copy)}
<div class="meta">${switchHtml(language)}</div>
</main>`,
    language,
  );
}

/** token 模式的提交结果页：新令牌只在这里出现一次，因此不放语言切换链接。 */
export function setupResultHtml(input: SetupResultInput): string {
  const language = input.language ?? DEFAULT_LANGUAGE;
  const copy = copyFor(language);
  const unreadableHtml = input.unreadable
    ? `<p class="note">${escapeHtml(copy["setup.resultUnreadable"])}</p>`
    : "";
  return page(
    copy["setup.resultTitle"],
    `<main class="card wide">
<div class="head">
<h1 class="kicker">${escapeHtml(copy["setup.resultKicker"])}</h1>
<p class="host" dir="ltr">${escapeHtml(copy["setup.resultHost"])}</p>
</div>
<p class="hint">${escapeHtml(copy["setup.resultHint"])}</p>
<div class="token"><code>${escapeHtml(input.token)}</code></div>
${unreadableHtml}
<a class="back" href="${CONTINUE_PATH}">${escapeHtml(copy["setup.resultContinue"])}</a>
</main>`,
    language,
  );
}

/** 已有正式会话访问向导：实例已经配置过，说明去哪儿。 */
export function setupConfiguredHtml(language: Language = DEFAULT_LANGUAGE): string {
  const copy = copyFor(language);
  return page(
    copy["setup.configuredTitle"],
    `<main class="card">
<div class="head">
<h1 class="kicker">${escapeHtml(copy["setup.configuredKicker"])}</h1>
<p class="host" dir="ltr">${escapeHtml(copy["setup.configuredHost"])}</p>
</div>
<p class="hint">${escapeHtml(copy["setup.configuredHint"])}</p>
<a class="back" href="/">${escapeHtml(copy["setup.goHome"])}</a>
<a class="back" href="${LOGIN_PATH}">${escapeHtml(copy["setup.signIn"])}</a>
<div class="meta">${switchHtml(language)}</div>
</main>`,
    language,
  );
}
