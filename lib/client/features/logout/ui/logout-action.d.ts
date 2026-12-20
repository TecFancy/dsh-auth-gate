/** 账户页注入的 translate 形（本插件 `auth` 词典的 `logout` 键）。 */
export type LogoutTranslate = (key: string, params?: Record<string, unknown>) => string;
/** 设置面板「账号安全」页底部的登出按钮组件。 */
export interface SettingsLogoutActionProps {
    /** 账户页透传的本地化 translate；缺席时英文兜底（不显示键名）。 */
    t?: LogoutTranslate;
}
/**
 * 登出提交按钮：原生 form POST（零 JS 依赖）+ 16px 方块图标 + 本地化文字。
 * 由「账号安全」页（`settings.section`）在版本页脚之前渲染成页面最后一个操作块；
 * 不再作为 `settings.general.item` 设置行注册（0.3 的分组布局会把它夹在
 * 「常规」卡片里，见 `src/client/index.tsx` 的注释）。
 * 水平居中、醒目；文案随界面语言在「退出 auth-gate 登录」/ "Sign out of auth-gate" 间切换，
 * 明确它不撤销同一浏览器里独立的 DSH 原生登录。
 *
 * **渲染门由页面持有**：账户页只在已登录内容里渲染它。组件本身不探 `/auth/status`：
 * 多一个订阅会在页面加载后补发第二次探针（C9），而这里没有「自己决定是否出现」的需求。
 */
export declare function SettingsLogoutAction({ t }: SettingsLogoutActionProps): import("react").JSX.Element;
