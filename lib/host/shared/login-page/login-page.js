import { submitScript, EYE_SCRIPT, TOTP_SCRIPT } from "./login-page-assets.js";
import { languageOf, nativeLoginFragment, renderLoginCard } from "./login-card.js";
import { PASSKEY_STYLE, passkeyLoginFragment, passkeyLoginScript, } from "./passkey-login.js";
import { copyFor } from "../i18n/index.js";
/** token 模式登录页：单字段（共享访问令牌），恒时校验由端点负责。 */
export function loginPageHtml(next, error, options) {
    const language = languageOf(options);
    const copy = copyFor(language);
    return renderLoginCard({
        title: copy["login.title"],
        kicker: copy["login.kicker"],
        hint: copy["login.tokenHint"],
        fields: [
            {
                id: "token",
                label: copy["login.tokenLabel"],
                name: "token",
                autocomplete: "current-password",
                placeholder: copy["login.tokenPlaceholder"],
                type: "password",
                autofocus: true,
                invalid: true,
                attrs: 'spellcheck="false" autocapitalize="off"',
            },
        ],
        submitLabel: copy["login.continue"],
        next,
        error,
        options,
        afterForm: nativeLoginFragment(options),
    });
}
/** password 模式登录页（P13）：username + password 两字段，同款卡片样式。 */
export function passwordLoginPageHtml(next, error, options) {
    const language = languageOf(options);
    const copy = copyFor(language);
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
        passkey === undefined ? "" : passkeyLoginFragment(next, passkey, language),
        nativeLoginFragment(options) ?? "",
    ]
        .filter((part) => part !== "")
        .join("\n");
    return renderLoginCard({
        title: copy["login.title"],
        kicker: copy["login.kicker"],
        hint: copy["login.passwordHint"],
        fields: [
            {
                id: "username",
                label: copy["login.usernameLabel"],
                name: "username",
                autocomplete: conditionalUi ? "username webauthn" : "username",
                placeholder: copy["login.usernamePlaceholder"],
                type: "text",
                autofocus: focusUsername,
                invalid: true,
                value: username,
                attrs: 'autocapitalize="off" spellcheck="false"',
            },
            {
                id: "password",
                label: copy["login.passwordLabel"],
                name: "password",
                autocomplete: "current-password",
                placeholder: copy["login.passwordPlaceholder"],
                type: "password",
                autofocus: !focusUsername,
                invalid: true,
            },
        ],
        submitLabel: copy["login.continue"],
        next,
        error,
        options,
        script: EYE_SCRIPT +
            submitScript(language) +
            (passkeyEnabled ? passkeyLoginScript(conditionalUi) : ""),
        style: passkeyEnabled ? PASSKEY_STYLE : undefined,
        afterForm: afterForm === "" ? undefined : afterForm,
    });
}
/** TOTP 挑战页（M4 T6）：单验证码字段，两段式登录第二段。 */
export function totpChallengePageHtml(next, error, options) {
    const language = languageOf(options);
    const copy = copyFor(language);
    return renderLoginCard({
        title: copy["login.totpTitle"],
        kicker: copy["login.totpKicker"],
        hint: copy["login.totpHint"],
        fields: [
            {
                id: "code",
                label: copy["login.codeLabel"],
                name: "code",
                autocomplete: "one-time-code",
                placeholder: copy["login.codePlaceholder"],
                type: "text",
                autofocus: true,
                invalid: true,
                className: "code",
                attrs: 'inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocapitalize="off" spellcheck="false"',
            },
        ],
        submitLabel: copy["login.verify"],
        next,
        error,
        options,
        script: TOTP_SCRIPT,
    });
}
