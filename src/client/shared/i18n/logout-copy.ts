/**
 * `auth` 词典的 logout 分片：登出按钮文案。
 *
 * 与 account/admin 分片同域（`auth`）：`index.tsx` 把它们一起注册进 locale 服务，
 * `account-section.tsx` 把槽位注入的 `t` 透传给登出 CTA；`t` 缺席时组件用英文词典兜底，
 * 所以这一片也进入账户页的降级词典（见 `account-section.tsx`）。
 *
 * 键名保持 `logout`（不是 `account.*`）：v0.10 起就注册在这个键上，既有部署的旧
 * client bundle 与新 bundle 共用同一个 `auth` 命名域，不为了文件归类改键。
 */

/** 登出按钮在 `auth` 词典里的键。 */
export const LOGOUT_KEY = "logout";

export const LOGOUT_DICT_ZH: Record<string, string> = {
  [LOGOUT_KEY]: "退出 auth-gate 登录",
};

export const LOGOUT_DICT_EN: Record<string, string> = {
  [LOGOUT_KEY]: "Sign out of auth-gate",
};
