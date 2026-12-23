# Agent Note: 服务端渲染登录页与首次配置页的中英文切换

Status: implemented

[English](2026-12-23-login-page-bilingual.md) | 中文

## Problem

本插件的服务端渲染页面此前只有英文：`/auth/login` 上的 token 与口令卡片、TOTP 挑战页、
通行密钥与 passkey-only 变体、401/429/403 失败卡片、`/auth/setup` 的首次配置向导、
token 结果页以及 `/auth/password` 自助改密页。DSH 原生「连接到此 Host」配对页跟随浏览器
语言，于是中文用户在原生入口看到中文、在本插件入口却看到英文卡片。提示与错误文案也都是
编译进代码的英文常量，既无法切换语言，也没有持久化的偏好。

## Decision

在 `src/host/shared/i18n/` 新增展示语言层，并把本插件自有的服务端渲染面全部本地化：

- 服务端渲染页面按以下优先级解析语言：GET 上合法的 `?lang=zh|en`（大小写归一、严格白名单）
  > 语言 cookie > `Accept-Language` > 英文。POST 忽略 `?lang=`，只按 cookie 再
  `Accept-Language` 解析；非法值直接忽略并正常渲染。`Accept-Language` 由纯函数解析且不抛异常：
  逗号分隔、标签转小写，`zh`/`zh-*` 归 `zh`，`en`/`en-*` 归 `en`，忽略 `*`；缺省
  `q` 为 1；出现 `q` 时必须严格符合 RFC qvalue 语法（`0`、最多 3 位小数的 `0.x`、`1`、最多 3 位
  零的 `1.0`）：没有等号的裸 `q`、空值、十六进制/指数/带符号/超精度/越界值、重复出现的 `q`
  参数（无论这两个值是否合法）以及 `q=0` 都丢弃该 range；其它参数忽略。支持语言中 `q` 最大者
  胜出，同 `q` 取请求头中先出现者。
- 偏好 cookie 名为 `<cookieName>_lang`：默认 `cookieName` 下即 `dsh_auth_lang`，追加后缀
  保证它永远不会等于会话 cookie（配置 `cookieName: "dsh_auth_lang"` 时会得到
  `dsh_auth_lang_lang`）。值只有 `zh` 或 `en`，属性复用共享的 `buildCookie`
  （`Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax`，`cookieSecure` 为 true 时加
  `Secure`，不设 `Domain`），且只在显式合法的 `?lang=` GET 上写入。它只是展示偏好，绝不参与
  门、会话、TOTP 或通行密钥鉴权。
- GET 带合法 `?lang=` 时返回 `302`，跳到由 `src/protocol/` 路径常量与经过校验的白名单参数
  拼出的规范 URL：`/auth/login` 保留 `next`（经 `validateNext`）、精确的
  `stage=password` 与精确的 `notice=password-changed`；`/auth/password` 只保留白名单内的
  notice；`/auth/setup` 不带参数。Location 绝不使用原始 `req.url`。响应在 `writeHead` 之前
  设置 `cache-control: no-store`、`referrer-policy: no-referrer` 与 `Set-Cookie`。切换 GET
  不清 TOTP 挑战 cookie，也不改变鉴权顺序；只有重定向后的规范 GET 才执行既有的
  `stage=password` 清理逻辑。TOTP 挑战在切换后保留，TOTP 卡片仍不放配对入口。
- 每张 SSR 卡片以及 setup、改密页面都在品牌链接之上的卡片页脚提供可见、无 JS 的语言切换：
  `<nav class="lang">`，固定 `English` 与 `中文` 两个锚点（带 `lang`、`hreflang`，
  当前语言带 `aria-current="true"`）。链接由已校验的 `next` 与适用的 `stage`/`notice`
  计算并转义；改密页只保留站内 `/auth/password?lang=...` 链接。一次性 token 结果页会本地化，
  但有意不放切换链接，避免导航丢失 token。`<html lang>` 输出 `en` 或 `zh-CN`，标题的
  `Error:` 前缀也本地化。
- 中文文案覆盖完整的登录/TOTP/通行密钥/锁定面、改密后提示、原生配对入口（配对此设备与
  申请配对提示）、配置向导及其表单错误、token 结果页与已配置页，以及改密页。英文输出保持
  逐字不变（包括 1 秒单数锁定措辞）。`SUBMIT_SCRIPT` 的提交中标签改为取自字典，不再硬编码。
- 范围：`/auth/login` 的全部卡片（token、口令、TOTP、通行密钥、passkey-only 及其配置不可用
  诊断）与全部 401/429/403 失败/锁定卡片、`/auth/setup`（含已配置页与 token 结果页）以及
  `/auth/password`。不做：DSH 原生配对页（语言由 DSH 控制）、跨站弹回页、纯文本/JSON 协议错误
  （415/413、503 存储错误、401 unauthorized、403 untrusted origin/already configured）以及
  client 账号面板（已跟随宿主 locale）。
- 卡片样式预算从 6 KiB（6144 字节）上调到 6.5 KiB（6656 字节）：可见切换让 `CARD_STYLE`
  增加约 0.3 KiB。现有视觉与无障碍样式（焦点环、`-webkit-font-smoothing`、下划线偏移与
  减少动效）全部保留，两处预算测试与注释同步更新。

## Alternatives considered

- **只跟随 `Accept-Language`，不做可见切换。** 与 DSH 原生页一致，但用户无法在浏览器语言
  不符时自行选择，也没有持久偏好。否；改为在同一默认值之上叠加显式切换。
- **把偏好存到 `localStorage`，用 client JavaScript 切换。** 会给本来无 JS 也能用的页面加
  脚本与状态，而且首屏仍要服务端选语言。由 GET 切换写入 cookie 能保持无 JS 且以服务端为准。
  否。
- **固定用 `dsh_auth_lang`，仅在冲突时改用备用名。** 部署若配置
  `cookieName: "dsh_auth_lang"` 就会撞名；派生 `<cookieName>_lang` 对任意配置名都不可能
  冲突，同时默认仍是 `dsh_auth_lang`。否。
- **用 `req.url` 或回显 query 参数拼切换 Location。** 会打开反射与开放重定向面，还会让未知
  参数穿过规范跳。用协议路径常量加校验后的白名单参数重建，闭合 URL。否。
- **在门里读取语言 cookie，或把语言并入会话。** 展示偏好不是凭证；让它参与准入或会话生命周期
  等于为了无收益的便利增加一枚会改变安全决定的 cookie。否；该 cookie 只被页面渲染器读取。
- **由本插件本地化 DSH 原生配对页。** 插件不渲染那一页，也无法控制它的 locale；该限制写进
  README。否。
- **维持 6 KiB 样式预算并删掉既有样式。** 为塞进切换而删焦点环或字体平滑，是拿无障碍换字节。
  改为把预算上调 0.5 KiB。否。

## Consequences

- 本插件自有的每个 SSR 页面都以中英文为一等公民；没有已存偏好的新访客跟随浏览器
  `Accept-Language`，显式切换则持久一年。非法 `?lang=` 既不写 cookie 也不跳转。
- 认证与跳转流程仍使用同样的状态码、挑战 cookie 语义、限速、TOTP/通行密钥校验与会话签发；
  语言选择不会以不同方式准入、拒绝或清理认证状态。
- 切换是原生链接，零新增 JS、零外部资源，键盘与读屏可达；一次性 token 结果页不会因切换而
  导航离开。
- 卡片链接的 DSH 原生配对页仍使用 DSH 自己的语言，所以当浏览器语言与插件已存偏好不一致时，
  相邻两个页面可能语言不同；README 把这一点记为已知限制。
- 服务端渲染响应仍为 `cache-control: no-store`，因此不需要 `Vary`；偏好 cookie 由
  `cookieName` 派生，并在文档中按默认名 `dsh_auth_lang` 说明。
