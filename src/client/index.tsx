import {
  ACCOUNT_DICT_EN,
  ACCOUNT_DICT_ZH,
  ACCOUNT_KEYS,
  LOGOUT_DICT_EN,
  LOGOUT_DICT_ZH,
} from "./shared/i18n/index.ts";
import { installAccountNavIcon } from "./features/nav-icon/index.ts";
import { SettingsAccountSection } from "./widgets/account-section/index.ts";
import { ADMIN_DICT_EN, ADMIN_DICT_ZH } from "./features/admin-users/index.ts";
import type { AuthContext } from "./shared/api/index.ts";

/** 本插件文案的词典命名域（locale 服务按 (ns, locale) 分开注册）。 */
const AUTH_NS = "auth";

/** 「账号安全」设置页（自助改密）的 section id。 */
const ACCOUNT_SECTION_ID = "dsh-auth-gate-account";
/**
 * 「账号安全」页在设置导航里的排列位置。
 *
 * 已知占用：宿主 general 0 / models 10 / plugins 15 / agent-presets 20（0.1.7 起还有官方云账户
 * `account` -10），姊妹包 dsh-plugin-subscriptions 的订阅页 90，全部远小于 900，所以 900
 * 表示「大于已知的全部条目、落在导航靠后」（账号安全压轴是设置页惯例，宿主 nav 列也没有滚动条）。
 *
 * **不保证全局最后**：宿主只按 order 升序排、没有并列决胜（同值按插件注册顺序，跨安装不稳定），
 * 后来者随时可能注册更大或相同的值。谁先到谁先用 900，撞车时按 901/902 递增（ADR D24 已记录）。
 */
const ACCOUNT_SECTION_ORDER = 900;

/**
 * dsh-auth-gate client 半边：注册**一个**设置入口，即「账号安全」页
 * （`settings.section`，id dsh-auth-gate-account，order 900）。页内自上而下是自助改密、
 * 通行密钥、管理员管理块，**最后一个操作块**是登出 CTA（`SettingsLogoutAction`），排在
 * 版本页脚之前。文案挂进 dsh 现有的 locale 机制（与「设置」里的语言切换同一套）：注册
 * `auth` 词典（zh/en，logout + account + admin），再以 `locale: "auth"` 给分区条目注入
 * `t` seat，按钮文字随界面语言在「退出登录」/ "Sign out" 间实时切换。
 *
 * 登出 CTA 不再注册到 `settings.general.item`。**根因（2026-12-13）**：DSH 0.3 起「通用设置」
 * 页按 `settings.general.group` 分组渲染卡片，legacy 的 `settings.general.item` 只属于
 * 第一个「常规」分组；order 再大也只能在该卡片内垫底，按钮因此夹在「会话偏好」等分组
 * 之前（不再是页面底部）。挪进插件自己的、导航里最后一个分区页后，位置不再受宿主分组或
 * 第三方插件 order 影响；`logoutOrder` 配置因此退役（host 仍接受并回显，见 `src/index.ts`）。
 *
 * 换槽对比：不再往会话页 `conversation.session.header.utilities`、新会话页
 * `shell.overlay` 注册（右上角两处入口已移除），也不占侧边栏 footer 脚区；同样不再占用
 * 宿主的通用设置行。不改任何服务端端点/会话语义。
 *
 * 导航行图标（D24.1）：宿主 `settings.section` 没有 `icon` 选项（只有 id/order/label），
 * 第三方段的图标恒为宿主默认齿轮；插件侧没有官方挂载点，所以 `account-nav-icon.ts` 只对
 * 我们这一行做一次临时 DOM 垫片（自设计盾牌图标），上游支持 `icon` 后整体删除。
 */
export const inject = ["slots", "locale"];

export function apply(ctx: AuthContext): void {
  // 词典注册（zh/en 双语，挂 fiber 卸载级联）：登出 CTA + 账户页 + 管理块共用 auth
  // 命名域。logout / account.* / admin.* 三片键不重名，可安全合并。
  ctx.effect(
    () => [
      ctx.locale.register(AUTH_NS, "zh", {
        ...LOGOUT_DICT_ZH,
        ...ACCOUNT_DICT_ZH,
        ...ADMIN_DICT_ZH,
      }),
      ctx.locale.register(AUTH_NS, "en", {
        ...LOGOUT_DICT_EN,
        ...ACCOUNT_DICT_EN,
        ...ADMIN_DICT_EN,
      }),
    ],
    "auth: zh/en dictionaries (logout + account + admin)",
  );

  // 绑定 translate：读取活动语言（thunk 每次投影重读，跟随语言切换）。
  const t = ctx.locale.bind(AUTH_NS);

  // 「账号安全」设置页：注册 `settings.section`（root 作用域、可追加列表槽，导航按
  // order 升序）。内容是自助改密表单 + 登出 CTA；未登录由组件自查 `/auth/status` 后隐藏。
  ctx.slots.inject("settings.section", () =>
    ctx.slots.register(
      {
        name: "settings.section",
        id: ACCOUNT_SECTION_ID,
        locale: AUTH_NS,
        order: ACCOUNT_SECTION_ORDER,
        label: () => t(ACCOUNT_KEYS.nav),
      },
      SettingsAccountSection,
    ),
  );

  // 导航行图标垫片（D24.1）：只替换我们自己那一行，找不到就保持宿主齿轮；没有 DOM 的环境
  // （node 单测）直接 no-op。上游给 `settings.section` 加 `icon` 后，这一行与
  // account-nav-icon.ts 一起删除。
  ctx.effect(
    () => installAccountNavIcon(globalThis.document),
    "auth: account nav icon shim (D24.1)",
  );
}
