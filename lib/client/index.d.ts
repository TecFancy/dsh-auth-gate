import type { AuthContext } from "./shared/api/index.ts";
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
export declare const inject: string[];
export declare function apply(ctx: AuthContext): void;
