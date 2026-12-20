/** 槽位注入的标准 `t` seat（host locale translate 的形）。 */
export type AccountTranslate = (key: string, params?: Record<string, unknown>) => string;
/** 本面板用到的词典键（集中常量，避免散落字符串）。 */
export declare const ACCOUNT_KEYS: {
    readonly nav: "account";
    readonly title: "account.title";
    readonly intro: "account.intro";
    /** 作用域说明（P1.1）：0.1.7 起宿主有官方「账户」段，这里要讲清"管的是本地登录凭据"。 */
    readonly scope: "account.scope";
    readonly loading: "account.loading";
    /** 未登录页标题：明确是 auth-gate 会话缺失，而不是把 DSH 原生登录说成没登录。 */
    readonly loginRequiredTitle: "account.loginRequired.title";
    readonly loginRequired: "account.loginRequired";
    /** 退出 DSH 原生登录的路径：只能从另一台已识别设备操作。 */
    readonly loginRequiredSignOut: "account.loginRequired.signOut";
    readonly loginRequiredAction: "account.loginRequired.action";
    readonly current: "account.current";
    readonly password: "account.password";
    readonly confirm: "account.confirm";
    readonly code: "account.code";
    readonly codeHint: "account.codeHint";
    readonly policyHint: "account.policyHint";
    readonly submit: "account.submit";
    readonly submitting: "account.submitting";
    readonly success: "account.success";
    /**
     * 成功态按钮（P1.1 / D24）：不再是「关闭」：服务端此刻已吊销全部会话，关掉弹窗只会
     * 停在「死会话 SPA」上；改为直接去登录页。
     */
    readonly relogin: "account.relogin";
    readonly currentRequired: "account.currentRequired";
    readonly passwordRequired: "account.passwordRequired";
    readonly mismatch: "account.mismatch";
    readonly invalidCredentials: "account.invalidCredentials";
    readonly invalidTotp: "account.invalidTotp";
    /** 401 `unauthorized`：会话失效（不是当前口令错），要带「重新登录」入口（C1）。 */
    readonly expired: "account.expired";
    /** 403 `bad_origin`：跨源提交被拒，与「口令错」无关（C1）。 */
    readonly badOrigin: "account.badOrigin";
    /** 渲染期异常的错误边界兜底文案（C7）。 */
    readonly loadFailed: "account.loadFailed";
    readonly policyIntro: "account.policyIntro";
    readonly locked: "account.locked";
    readonly lockedPlain: "account.lockedPlain";
    readonly unavailable: "account.unavailable";
    readonly generic: "account.generic";
    readonly ruleMinLength: "account.rule.minLength";
    readonly ruleMaxLength: "account.rule.maxLength";
    readonly ruleUppercase: "account.rule.uppercase";
    readonly ruleLowercase: "account.rule.lowercase";
    readonly ruleDigit: "account.rule.digit";
    readonly ruleSpecial: "account.rule.special";
    readonly ruleSameAsOld: "account.rule.sameAsOld";
    readonly contextLocal: "account.context.local";
    readonly roleAdmin: "account.role.admin";
    readonly roleUser: "account.role.user";
    readonly totpOn: "account.totp.on";
    readonly totpOff: "account.totp.off";
    readonly codeHintOn: "account.codeHintOn";
    readonly codeHintOff: "account.codeHintOff";
    readonly retry: "account.retry";
    readonly adminAreaTitle: "account.adminArea.title";
    readonly adminAreaIntro: "account.adminArea.intro";
    /**
     * passkey-only 提示（`passkey: "required"`，issue #133）：改密表单仍然可用，但改完不能
     * 用它登录 - 不说明的话，用户会以为改完密码就能回到登录页。
     */
    readonly passkeyOnlyNotice: "account.passkeyOnlyNotice";
    readonly footerVersion: "account.footer.version";
    readonly starCta: "account.footer.star";
    readonly starHint: "account.footer.starHint";
    /** 已认证页底部退出按钮的范围说明：只退出 auth-gate 会话。 */
    readonly logoutScope: "account.logoutScope";
};
/** 规则名翻译；未知规则原样回显（不发明契约之外的文案）。 */
export declare function ruleText(rule: string, t: AccountTranslate): string;
/** host locale 的插值规则（`{name}`；缺参数时保留占位符不吞字）。 */
export declare function formatCopy(template: string, params?: Record<string, unknown>): string;
/** 用一套词典兜底成 translate（槽位未注入 `t` 时降级为英文，不显示键名）。 */
export declare function translateFrom(dict: Record<string, string>): AccountTranslate;
/** 中文词典。 */
export declare const ACCOUNT_DICT_ZH: Record<string, string>;
/** 英文词典。 */
export declare const ACCOUNT_DICT_EN: Record<string, string>;
