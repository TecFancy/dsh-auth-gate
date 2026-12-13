# Agent Note: Sign out at the account page bottom

Status: implemented

[English](2026-12-13-logout-cta-at-account-page-bottom.md) | 中文

## Problem

dsh 0.3 起「通用设置」页按 `settings.general.group` 渲染，每个分组只拥有自己的设置行槽位。legacy 的 `settings.general.item` 属于第一个分组「常规」，插件自 v0.10 起注册在那里的退出按钮行因此离不开那张卡片：order 只在同一分组内排序。它下面的「会话偏好」「交互与快捷键」「数据管理」「版本与更新」仍然排在更后面，按钮于是停在页面中部而不是底部。

## Decision

退出 CTA 改由插件自己的 `settings.section` 页渲染——「账号安全」，设置导航最后一项（order 900）——作为版本页脚之前的最后一个操作块。`src/client/index.tsx` 只注册一个槽位（`settings.section`）；`settings.general.item` 注册与 `/auth/status` 的 `logoutOrder` 探针都已删除。

`SettingsLogoutAction` 回归纯 form POST：登录门由页面持有，组件不再调用 `useAccountStatus`，整页仍只发一次 `/auth/status` 请求（C9）。

`logoutOrder` 留在 Config schema 与 `/auth/status` 载荷里，标记为 deprecated：既有配置文件继续通过校验，缓存里的旧 client bundle 仍能读到它熟悉的 order。当前 client 忽略它。

## Alternatives considered

- **调大 `logoutOrder`**——拒绝：该值只在同一分组的卡片内排序，任何数字都无法把行挪到后面的分组之后。
- **在 order 1000 注册一个自定义 `settings.general.group`**——拒绝：页面会为一个动作多画分组标题和卡片，且位置仍取决于其他分组不注册更大的 order。
- **追加到最后一个内置分组（`settings.general.group.updates.item`）**——拒绝：分组只在非空时渲染，按钮会让版本分组凭空出现，并把安全动作混进去。
- **直接删除 `logoutOrder`**——暂不采用：这同时是配置格式与 wire 变更；保留 deprecated 回显可让旧 bundle 与 override 文件继续工作。

## Consequences

按钮真正位于最后，且不受其他插件槽位 order 影响。代价：一个文档化的配置项不再生效；`/auth/status` 保留一个当前 client 从不读取的字段；退出按钮不再出现在「通用设置」页。`account-section.logout.test.tsx` 钉住位置：表单在账号页底部版本 `<footer>` 之前。

## Related

- [Configurable logout CTA order](../../archived/feature/2026-08-30-configurable-logout-order.zh.md)——本次变更退役的选项。
