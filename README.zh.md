# dsh-auth-gate

[English](README.md) | **简体中文**

[![npm version](https://img.shields.io/npm/v/dsh-auth-gate.svg)](https://www.npmjs.com/package/dsh-auth-gate)
[![npm downloads](https://img.shields.io/npm/dt/dsh-auth-gate.svg)](https://www.npmjs.com/package/dsh-auth-gate)
[![npm monthly downloads](https://img.shields.io/npm/dm/dsh-auth-gate.svg)](https://www.npmjs.com/package/dsh-auth-gate)
[![node](https://img.shields.io/node/v/dsh-auth-gate.svg)](https://www.npmjs.com/package/dsh-auth-gate)
[![types](https://img.shields.io/npm/types/dsh-auth-gate.svg)](https://www.npmjs.com/package/dsh-auth-gate)
[![CI](https://github.com/TecFancy/dsh-auth-gate/actions/workflows/ci.yml/badge.svg)](https://github.com/TecFancy/dsh-auth-gate/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/dsh-auth-gate.svg)](LICENSE)

给 [DeepSeek Harness](https://github.com/deepseek-ai/dsh)（dsh）的网页版加一道登录关卡。把它放在公网上
运行的 dsh 实例前面，任何人在登录之前都碰不到你的 agent、聊天会话和 LLM 凭据。

> **在 dsh 官方推出认证功能之前，本仓库会一直维护。** dsh 目前还没有内置登录，这个仓库就是用来补上
> 这个缺口的：我们会跟进 dsh 的新版本（挂载点变化、兼容的版本范围、Linux 与 Windows 双平台 CI）、
> 修复升级引入的问题，并照常发版。等官方认证落地，我们会给出迁移方案，同时继续支持大家仍在使用的
> dsh 版本，不会让任何人留在一个无人维护的 fork 上。

## 目录

- [快速开始](#快速开始)
- [首次运行](#首次运行)
- [环境要求](#环境要求)
- [它能做什么](#它能做什么)
- [它不做什么](#它不做什么)
- [市场的「会用你的密钥」徽章](#市场的会用你的密钥徽章)
- [效果预览](#效果预览)
- [配置](#配置)
- [匿名使用统计](#匿名使用统计)
- [命令行工具](#命令行工具)
- [管理工具：列出用户与重置密码](#管理工具列出用户与重置密码)
- [内置配置技能](#内置配置技能)
- [故障排查](#故障排查)
- [部署](#部署)
- [认证本地代理（可选）](#认证本地代理可选)
- [注意事项与局限](#注意事项与局限)
- [开发](#开发)
- [许可证](#许可证)

## 快速开始

装上插件、重启 dsh，然后打开 dsh 启动时打印的那条链接。全新安装的实例还没有任何配置，所以这条链接
会直接进入首次配置向导：整个过程不需要开 shell，也不需要改配置文件。

```sh
# 1. Install the plugin from npm into your dsh profile. The package declares a
#    `dsh.bundle` manifest, so `dsh plugin add` also registers the mount
#    (dsh.profile.bundles) automatically:
dsh plugin --profile web add dsh-auth-gate

# 2. Restart dsh, then open the URL it prints at startup
#    (http://<host>:<port>/?token=<launch token>).
dsh --profile web
```

在 dsh `0.2.3-alpha.2` 及之后，向导无法校验 launch token（宿主不再把它暴露给插件）：请改用
`dsh-auth user add` 或 `DSH_AUTH_TOKEN` 建立第一个凭据，详见
`docs/deployed/known-limitations.md`。

向导给出的选项跟随当前模式：token 模式（出厂默认）生成并保存共享访问令牌，password 模式创建第一个
管理员。新令牌只在结果页显示一次，点一下就能继续进入 dsh。从下次访问起，那条启动链接又只是一条普通 URL：
在登录页用刚设好的令牌或密码登录即可。其余的事（加用户、开 TOTP、改 `mode`）仍然在 shell 里做：
见 [首次运行](#首次运行)、[配置](#配置) 和 [命令行工具](#命令行工具)。

## 首次运行

启动链接会不会打开向导，每次请求都会重新判一次，判据只有一个：这个实例配置好了没有？

- **默认模式是 `mode: "token"`。** 没有 `DSH_AUTH_TOKEN` 时，未配置的 token 模式实例会拒绝所有人，
  所以启动链接是唯一的入口。只有读取成功且值为空才算未配置；credentials 服务缺失或读取抛错，一律按
  已配置处理，不会打开向导。`password` 模式在 `users.yaml` 缺失或零用户时同理。
- **`?token=` 是什么。** 它是 dsh 自己的启动令牌，dsh 每次启动打印一次，只在这个进程活着的时候有效。
  插件把它当成「你能读服务器控制台」的凭证，随后签一张 bootstrap 会话：最长 1 小时，除了插件自己的
  `/auth/*` 页面什么都打不开。
- **向导能改什么。** 它生成并保存共享令牌（token 模式）或创建第一个管理员（password 模式），两者一旦
  存在，窗口立刻关闭。它改不了 `mode`、`totp`、`cookieSecure`、`sessionTtl` 和 `proxy`：这些要改
  `$DSH_HOME/cordis.patch.yml` 再重启 dsh。
- **之后启动链接会怎样。** 它不再放你进来，而且要走两跳：门先把请求转到
  `/auth/bootstrap?token=...`，端点判定实例已配置，再回 `302 /auth/login?next=%2F`。两跳都不下发
  cookie、都不放行，所以启动令牌不是第二把钥匙。
- **怎么再打开向导。** 删掉已保存的令牌（或者让 `users.yaml` 没有用户），然后重启 dsh。如果 credentials
  服务返回的是缓存值，正是这次重启让它看到变化。

## 环境要求

- 服务器上需要 Node ≥ 22.19 和 pnpm。
- dsh `0.1.x`、`0.2.x` 以及之后的每一条线（`engines.dsh` 声明为
  `^0.1.0-rc.6 || ^0.1.5-rc.2 || ^0.1.7-alpha.1 || >=0.2.0-rc.1`）。前面三个 caret 替代项记录验过的宿主线；末尾的
  `>=0.2.0-rc.1` 下界把当前 `next` 线及其之后的所有宿主一并接住，未来的 `0.3.x` 与 `1.x` 也在内。
  声明滞后于新宿主线的代价大于它带来的保护，因为不兼容的插件包会被静默跳过，登录门随之消失。
  运行时验证过的版本是 `0.1.5-rc.2` 与 `0.1.7-rc.2`（生产，按此顺序），以及
  `0.1.7-alpha.1`、`0.2.0-rc.2`、`0.2.2-rc.1`、`0.2.3-alpha.2`（隔离实例）；完整测试套件跑在 `0.2.3-alpha.2` 的宿主包上，
  集成套件会在真实 webserver 上跑它们的 `resource` 路由（`/plugins` 前缀与 SPA 兜底），
  并覆盖该宿主线引入的路由级 `auth` 模型；`0.1.6-*` 预发布版没有列入枚举，因为没有针对它们的版本验证（稳定版
  `0.1.6` 由 `^0.1.5-rc.2` 覆盖）。插件使用的是宿主自带的
  `@deepseek-ai/dsh-storage-domain` 和 `@deepseek-ai/cordis`（两者都是 peer 依赖，不会打进包），
  所以只要 profile 由 dsh 基础包启动，依赖就是齐的。dsh `0.2.0-rc.2`（已在 `next` 线上）会拒绝安装、并在启动时**静默跳过**那些
  `@deepseek-ai/dsh*` peer 范围不覆盖当前宿主版本的插件；这条判定**只读 peer**，不读
  `engines.dsh`，而完全没有这类 peer 的插件根本不会被检查。所以这一条下界在
  `engines.dsh` 和 storage-domain peer **两处**都声明。
- dsh 的 `web` profile 处于运行状态（`dsh --profile web`）。
- 如果 `cookieSecure` 为 `true`，站点必须通过 https 提供服务（浏览器会拒绝在纯 http 下使用安全
  cookie）。

## 它能做什么

- **所有请求都要先登录。** 每个页面、每个 API 调用、每条 WebSocket 连接都会检查登录态。没有有效
  会话的访客会被引导到登录页；API 和脚本请求直接返回 `401`。唯一的例外是
  `GET /manifest.webmanifest`：浏览器请求 Web App Manifest 时不带凭据，所以只开放这一条路径，
  响应里也只有应用名、图标和显示模式。命名路由若被插件显式声明为 `auth: "anonymous"`，只有在
  配置里打开 `respectAnonymousRoutes: true`（默认关闭）后才会交还给该插件自行认证；详见[配置](#配置)。
- **两种登录方式**（配置里二选一）：
  - **密码**（推荐）：每个管理员使用自己的用户名和密码。
  - **令牌**：整个实例共用一个密钥。
- **浏览器和脚本都能用。** 浏览器走登录页；脚本和 curl 带上 `Authorization: Bearer <token>` 就能
  跳过登录页（dsh `0.2.3-alpha.2` 及之后，宿主先于本门判定它自己的路由，所以脚本改为通过
  `POST /auth/login` 登录一次并复用会话 cookie，见 `docs/deployed/known-limitations.md`）。
- **管理工具。** 密码模式下，管理员可以在设置面板的**「账号安全」**分区里，或通过 HTTP
  （`GET /auth/users`、`POST /auth/users/password`）列出用户、重置他人口令；重置会吊销该用户已有的
  全部会话，并让他在下次登录时先设置新口令，之后才能访问其他任何内容。只有处于正式会话的 admin
  才看得到面板里的管理块；管理面**不允许重置自己**（自己的口令用上方自助表单，忘记了自己的口令才走
  CLI）。
- **可选的两步验证（TOTP）。** 密码模式下，账号里添加了 TOTP 密钥的用户登录时，除了密码还要输入
  验证器应用生成的 6 位验证码（遵循 RFC 6238；配置有 off/optional/required 三档）。
- **可选的通行密钥（passkey / WebAuthn）登录。** 密码模式下可以打开 `passkey: "optional"`：用户在
  「账号安全」里注册一把通行密钥（Touch ID / Windows Hello / Android / 硬件密钥），之后在登录页点
  「Sign in with a passkey」即可**一步登录**，不用输用户名和密码。按 GitHub 的模型，**通行密钥同时
  满足口令与 2FA 要求**，所以即使账号启用了 TOTP，用通行密钥登录也不再要验证码；`totp` 只约束口令
  登录。注册必须再输一次当前口令（启用 TOTP 时还要验证码），避免会话被劫后被人加上后门凭据。
  通行密钥依赖 HTTPS 与域名（RP ID 从 `publicHost` 派生，**不能是 IP**），所以纯 http 内网地址和
  `dsh-auth-proxy` 的本地代理模式用不了；没有 JavaScript 时口令登录完全不受影响。
- **可选的「只允许通行密钥」登录。** `passkey: "required"` 把实例切成 passkey-only：服务端拒绝用
  口令或「口令 + TOTP」建立新会话，登录页只渲染通行密钥入口。这是**实例级**策略，不是账号级——
  这道门保护的是整个实例，登录用户之间不做隔离，所以「只给某个账号关掉口令」在这里没有意义。
  开启前必须先注册并验证过一把通行密钥；WebAuthn 配置不成立时实例保持关闭状态，不会悄悄退回
  口令登录，登录页会显示固定的原因码。恢复是刻意设计成本地操作的：把 `passkey` 改回 `"optional"`、
  重启、用口令登录、重新注册，再改回 `"required"`。口令哈希会保留，继续用于凭据变更（注册通行
  密钥、改密、管理员重置）的再认证，只是不能用来建立会话。
- **默认配置就是安全的。** 密码以哈希形式保存；登录有限速，密码连续输错会临时锁定来源地址；会话
  cookie 带有安全属性；配置缺失或损坏时**直接拒绝访问，而不是悄悄放行**。用户名或密码错误时，
  登录卡片会重新显示，并带上 `Invalid username or password.`：用户名保留，密码需要重新输入。
  触发锁定后（HTTP 429 + `retry-after`），同一张登录卡片会显示需要等待的秒数，并提示该限制只
  针对当前网络；地址的锁定最多两分钟就解除，而被反复攻击的账号会一路升到十五分钟，所以一个同事
  输错口令不会把共用办公室地址的所有人按在原地一刻钟。
  剩余尝试次数**刻意不显示**；口令模式下浏览器启用 JavaScript 时，刷新页面不会额外
  消耗一次尝试机会（token 卡片没有这层守卫：刷新会重放原来的 POST，并消耗一次）。

## 它不做什么

先把边界讲清楚，方便你在安装前判断风险（完整清单和背后的机制见
`docs/deployed/known-limitations_zh.md`）：

- **不等于服务器级安全。** 操作系统账号和配置文件仍需要你自己看管（`auth/users.yaml` 和
  `.credentials.yaml` 生成时权限即为 `0600`）；本插件只守住 dsh 的 **Web** 入口。
- **CLI 改密会让会话延迟失效。** `dsh-auth user disable` 会阻止该用户今后登录，并吊销其
  已签发的会话（默认 5 秒内生效，见 `revokeSweepMs`）；设置面板里的自助改密会吊销该用户的全部
  会话，管理员在面板里重置他人口令同样如此。CLI 的 `dsh-auth user passwd` 是独立进程：它记录
  这次变更，插件的会话扫描器在同一个时间窗内吊销该用户此前的会话（或在插件下次重启时）。
- **不能替代 HTTPS。** 配置了 `cookieSecure: true`，站点就必须通过 https 提供服务。
- **不是完整的身份提供方（IdP）。** 没有 OAuth/OIDC，没有自助注册，也没有邮件重置；用户一律由
  管理员通过 CLI 创建和管理。
- **登录用户之间不做隔离。** 一个有效的完整会话，就以实例 owner 的身份被准入；插件从不检查请求
  属于哪个用户，也不会把一个已登录用户的会话或工作区与另一个隔开。`role: "admin"` 不是那道隔离
  ——它只授权用户管理与通行密钥设置端点。登录与吊销仍然按用户进行。需要按用户隔离，请另装一个
  实现了它的插件。机制见 `docs/deployed/known-limitations_zh.md`，理由见
  [不做隔离的笔记](.agents/notes/implemented/architecture/2026-11-15-no-user-isolation.zh.md)。

## 市场的「会用你的密钥」徽章

插件市场的条目会扫描你会安装的那个包，把里面碰到的能力列出来。本插件扫出来的结果是
`credentials`（会用你的密钥）、`network`、`fs-read`、`fs-write` 和 `env`，另加一句红线：
_读凭据的同时还能联网_。这是披露，不是判决；对本插件来说它是准确的。下面说明它对应代码里的什么。

- **只有一处读凭据，而且只在令牌模式下发生。** `apply()` 只在 `mode: "token"` 时构造令牌
  解析器（`src/index.ts`）；密码模式完全不碰凭据服务。令牌模式下，门禁通过
  `src/token-resolver.ts` 里的 `credentials.resolve(config.tokenRef)` 解析共享密钥，而
  `tokenRef`（默认 `DSH_AUTH_TOKEN`）是插件唯一会去要的引用；它不会列出、遍历或读取其他凭据。
- **凭据服务是 harness 自己的一层**，取值顺序为 `$DSH_HOME/.credentials.yaml`（创建时权限即为
  `0600`）、进程环境变量、`.env` 文件。服务缺失或引用解析不出来时，门禁会拒绝所有请求，而不是放行。
- **联网能力来自插件自身的流量**：浏览器请求插件自己的端点（登录、用户管理、重置口令）、可选的
  认证本地代理，以及[匿名使用统计](#匿名使用统计)里那一次上报（每进程每 24 小时最多一次 `POST`，
  `telemetry: false` 可关）。除这次上报外，没有别的数据离开进程。
- **静态扫描说不了的事**：它能证明某个能力存在，证明不了某个能力不存在，也读不出意图。

如果你希望实例完全不读凭据，用密码模式即可。

## 效果预览

除非另有说明，本节的截图使用**英文界面**，两版 README 共用同一套图：插件自己的面板跟随宿主
GUI 语言；
插件服务端渲染的页面则按请求解析中文或英文，并在卡片页脚提供可见的语言切换。

未登录的访客会先看到登录页。卡片由插件在服务端渲染，文案跟随解析出的页面语言；截图展示的是
默认的英文界面：

![登录页](docs/demo/login-page.png)

同一张卡片的中文界面（页脚可切换语言）：

![中文登录页](docs/demo/login-page.zh.png)

服务端渲染的页面（登录卡片：token、口令、TOTP、通行密钥与 401/429/403 失败卡；首次配置向导与
token 结果页；自助改密页）按以下优先级解析语言：GET 上合法的 `?lang=zh|en` 链接（写入偏好并
302 回规范 URL）> 语言 cookie > 浏览器 `Accept-Language` 请求头 > 英文。POST 忽略 `?lang=`，
只按 cookie 或请求头解析。`Accept-Language` 按 `q` 权重取值，忽略 `*` 与不支持的语言，同
权重按请求头顺序，最后回落英文。因此没有已存偏好的新访客会跟随浏览器语言，与 DSH 原生登录页
一致。语言 cookie 名为 `<cookieName>_lang`（默认 `cookieName` 下即 `dsh_auth_lang`，即使把
`cookieName` 配成 `dsh_auth_lang` 也保证与会话 cookie 不同名），有效期一年，属性为
`HttpOnly`/`SameSite=Lax`（`cookieSecure` 为 true 时加 `Secure`），而且**只存展示偏好**：
绝不参与鉴权、会话、TOTP 或通行密钥校验。切换链接会保留经校验的 `next`（以及适用的
`stage=password`、`notice=password-changed`）；`/auth/password` 只保留白名单 notice，一次性
token 结果页会本地化但不放切换链接，避免导航丢失 token。从「配对此设备」/`Pair this device`
打开的 DSH 原生配对页仍由 DSH 自己控制，语言继续跟随浏览器的语言选择
（[双语文案笔记](.agents/notes/implemented/feature/2026-12-23-login-page-bilingual.zh.md)）。

账号启用了 TOTP 两步验证时，登录还有第二步：输入验证器应用里的 6 位验证码（先密码，后验证码）：

![两步验证码页](docs/demo/totp-code.png)

登录后进入你的实例：

![dsh 实例](docs/demo/dashboard.en.png)

在带 launch token 页面校验的 dsh 版本上（0.1.2-alpha 及更高），登录会自动跨过这道校验：登录
跳转会先经过一次相对地址 `/?token=…` 换取 dsh cookie，然后进入 `/`（细节见
`docs/history/specs/impl-launch-token-bridge_zh.md`）。

那张 dsh cookie 是**独立的第二层**：名字取自请求的 authority（`dsh-auth-<sha256(host)>`），
用 dsh 自己的密钥签名，有效期 30 天。本插件的门只检查自己的 `dsh_auth` 会话，所以会话有效时
仍可能撞上 dsh 那句 `401 dsh web authentication required`——反代开始或停止改写 `Host` 之后、
换域名或端口之后、dsh cookie 过期之后，以及清过站点数据之后都会这样。放行一次到 `/` 的顶层导航之后，守卫会问一次 dsh
文档化的 `connection.requestRejection` 接缝，dsh 回 401 就回 `302 /?token=…` 重新签发。
一次性标记 cookie 把这件事限制在最多多一跳，所以重铸不成功时留下的是 dsh 自己的 401，而不是
重定向环（[重铸笔记](.agents/notes/implemented/bug-fix/2026-11-16-host-cookie-rebridge.zh.md)）。

设置面板里有一个醒目的**「Sign out」（退出登录）**按钮，位置在**「Account security」
（账号安全）**分区——设置导航里的最后一项——的最下方，是版本页脚之前的最后一个操作块。
它是居中、危险色的实心按钮（16px 门形图标加本地化文字，配色使用主题 token，深浅色自适应）；
文案跟随 GUI 语言切换，用的就是设置页语言切换那套机制。点击后执行的仍是原有的原生登出流程
`POST /auth/logout?next=/`。

这个按钮原先注册在 设置 → 通用设置 的 `settings.general.item` 行。dsh 0.3 起该页按
`settings.general.group` 分组渲染，legacy 的 item 槽只属于第一个「常规」卡片——order 再大
也越不过后面的分组，按钮于是卡在页面中部。插件自己的账号安全页是唯一始终压轴的入口。

已登录的用户还可以在设置面板的**「Account security」（账号安全）**分区里自助改密码（仅密码模式）：
需要填写当前密码和两次新密码，账号绑定了 TOTP 时再加一次验证码。面板标题旁的图标是本插件自己
设计的（16px 描边风格的盾牌加钥匙孔）。

设置导航里那一枚图标同样来自本插件：宿主目前没有给单个设置分区配图标的接口（`settings.section`
只有 `id`/`order`/`label` 三个字段，导航图标由宿主硬编码的 `navIcon(id)` 决定，第三方分区一律
回退到默认齿轮），所以插件用一层**临时 DOM 垫片**（stopgap）只替换自己那一行，匹配不到时静默
退回齿轮。等 dsh 官方支持 `icon` 选项，这层垫片和它的代码会整体删除。

![设置导航里的「账号安全」行](docs/demo/account-nav-icon.en.png)

![管理员账号下的「账号安全」面板：上面是改密表单，下面紧跟用户管理块](docs/demo/account-change-password.en.png)

面板最下面一行是插件自己的页脚：显示**当前进程**真正加载的版本号。这个数字来自 host 而不是浏览器
bundle - 升级之后浏览器可能还在跑缓存的旧副本，而「装的是哪一版」正是报障时的第一个事实。对实例
运营者（`token` 模式，或 password 模式下的 `admin`），同一行还带一个给仓库点星的入口。

面板提交到 `POST /auth/password`（字段为 `current` / `password` / `code`，form-urlencoded 编码）。
修改成功后，**该用户的全部会话都会被吊销，包括发起这次改密的那条会话**；客户端会**立即**把用户
带回登录页并附上原因，登录页会说明为什么被登出（成功提示面板只在浏览器或运行环境拒绝跳转时才会
留在屏幕上，上面的「Sign in again」（重新登录）按钮是那时的退路）：

![带原因的登录页](docs/demo/login-password-changed.png)

用户还可以在同一个「账号安全」分区里注册**通行密钥（passkey / WebAuthn）**，之后在登录页一步
登录，不用输用户名和密码。按钮在口令表单下方；表单下面的列表里每把凭据显示名称、创建时间、
最近使用时间、是否可备份，以及一个删除按钮。注册和删除最后一把时需要再输一次当前口令（启用
TOTP 时还要验证码），所以会话被劫也没法偷偷加一把后门凭据：

![账号安全里的通行密钥区块：凭据列表与添加表单](docs/demo/passkey-account-security.en.png)

打开 `passkey: "optional"` 后，登录页多出第二条登录路径。按 GitHub 的模型，通行密钥同时满足
口令与 2FA 要求，所以即使账号启用了 TOTP，用通行密钥也是一步登录：

![带「Sign in with a passkey」按钮的登录页](docs/demo/passkey-login.en.png)

打开 `passkey: "required"` 后实例变成 passkey-only：登录页只保留通行密钥入口，提交口令会返回
`403` 并渲染同一张卡（响应与输入无关，因此不构成账号枚举侧信道）：

![passkey-only 模式的登录页：没有口令表单](docs/demo/passkey-only-login.en.png)

如果此时 WebAuthn 配置本身坏掉，口令登录**保持关闭**，卡片显示固定原因码和运维可以做的事。这正是
与 `passkey: "optional"` 的区别：后者配置坏掉只是关掉功能，不影响口令登录：

![通行密钥配置不可用时的诊断页](docs/demo/passkey-only-unavailable.en.png)

新密码至少 14 位、须同时包含四类字符，且不能与当前密码相同。启用 TOTP 后，当前 30 秒窗口内已经
用过的验证码会视为重放并拒绝，需要等下一个验证码。

处于正式会话的管理员，还会在上方表单下面看到**用户管理块**（上面那张面板截图里就能看到）：一张只读
列表（用户名、角色，以及互斥的「已禁用 / 需改密 / 正常」状态徽标和两步验证徽标，本人行标
「本人 / You」），外加一条针对他人的重置表单。重置会让目标用户在下次登录时被要求改密，并吊销该用户
已有的全部会话；发起重置的管理员自己的会话不受影响。管理员自己开启了 TOTP 时，重置还需要填写一枚当前
验证码。该模块只在 `role === "admin"` 且会话为正式会话（非强制改密受限会话）时渲染，非 admin 客户端
**根本不会请求**用户列表。**不允许重置自己**：服务端会拒绝，下拉也排除本人；管理员若忘记自己的口令，
只能在服务器上用 `dsh-auth user passwd <name>` 重置。

![用户管理块里的重置成功：绿色确认文案、目标用户已标记「需改密」、字段全部清空](docs/demo/admin-reset-success.en.png)

## 配置

bundle 挂载行（id 为 `dsh-auth-gate`，由 `dsh plugin add` 自动插入）使用默认配置：`mode: "token"`，
共享密钥来自环境变量 `DSH_AUTH_TOKEN`。要修改配置，在 `$DSH_HOME/cordis.patch.yml`（或 profile
目录下的 `cordis.patch.yml`）里按 id 覆盖即可；仓库自带可直接使用的覆盖模板
`deploy/cordis.patch.yml`。覆盖条目按 id 定位已经挂载的那一行，**不要再写 `insert`**
（否则插件会被挂载两次）：

```yaml
- id: dsh-auth-gate
  config:
    mode: "password" # "password"（推荐）或 "token"
    totp: "optional" # "off"（默认）、"optional" 或 "required"
    cookieSecure: true # 使用 https 时保持 true
```

| 选项                     | 默认值                       | 作用                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------ | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`                   | `"token"`                    | `"password"` 为用户名密码登录；`"token"` 为全实例共用一个密钥                                                                                                                                                                                                                                                                                                                                                                     |
| `totp`                   | `"off"`                      | 仅密码模式。`"optional"`：绑定了 TOTP 密钥的用户登录时需要密码加验证码；`"required"`：所有用户都必须绑定密钥（没有密钥的用户在密码阶段就得到统一的 401，响应体与密码错误相同，避免暴露账号是否存在）                                                                                                                                                                                                                              |
| `sessionTtl`             | `604800`                     | 一次登录的有效时长（秒），到期后需要重新登录                                                                                                                                                                                                                                                                                                                                                                                      |
| `cookieName`             | `dsh_auth`                   | 会话 cookie 的名称（一般不需要修改）；展示语言 cookie 为 `<cookieName>_lang`（默认即 `dsh_auth_lang`）                                                                                                                                                                                                                                                                                                                            |
| `tokenMinLength`         | `32`                         | 仅 token 模式：存储的共享 token 可接受的最短长度（字符数）。schema 拒绝小于 32 的值；比下界更短的已存 token 永远不会通过认证，并每进程只记一次日志。这是长度下界，不是熵估计                                                                                                                                                                                                                                                      |
| `tokenRef`               | `"DSH_AUTH_TOKEN"`           | 仅令牌模式：共享密钥存放在哪个环境变量里                                                                                                                                                                                                                                                                                                                                                                                          |
| `cookieSecure`           | `true`                       | 只在纯 http 测试环境下设为 `false`                                                                                                                                                                                                                                                                                                                                                                                                |
| `usersFile`              | `""`                         | 密码模式：用户列表文件的位置，默认 `$DSH_HOME/auth/users.yaml`                                                                                                                                                                                                                                                                                                                                                                    |
| `publicHost`             | `""`                         | 登录页身份区显示的域名（用于防钓鱼，让用户确认"这是哪个实例"）。留空则使用请求头里的 `Host`；反向代理改写了 `Host` 时必须显式配置（例如 Caddy 的 `header_up Host 127.0.0.1:3080`），否则卡片上显示的是回环地址而不是你的公网域名。它还会决定管理与改密端点能否校验 `Origin` 头：`publicHost` 留空时这些端点只接受 `Sec-Fetch-Site: same-origin`，生产部署应当配置它；TLS 终止在反代后面时请写成带 scheme 的形式（`https://host`） |
| `revokeSweepMs`          | `5000`                       | 密码模式：被 `dsh-auth user disable` 禁用的用户，其**已签发**的会话会在多长时间（毫秒）内被吊销。`0` 表示不清理已有会话（此时禁用只拦新登录）                                                                                                                                                                                                                                                                                     |
| `clientIpHeader`         | `""`                         | 限速用的客户端真实 IP 请求头（`x-forwarded-for`；Cloudflare 后面可用 `cf-connecting-ip`）。留空表示完全不读取请求头。只有当请求的对端落在 `trustedProxyCidrs` 内时才会读取；不配置时，同机反代会造成所有客户端共用一个锁定桶（issue #74）                                                                                                                                                                                         |
| `trustedProxyCidrs`      | `["127.0.0.0/8", "::1/128"]` | 哪些对端有权提供 `clientIpHeader`（默认只信任回环；没有地址的对端，例如 Unix socket，视为本地）。无效条目会被丢弃并记 error 日志，信任范围收窄为回环；显式写成 `[]` 表示谁都不信任；`0.0.0.0/0` 和 `::/0` 一律拒绝                                                                                                                                                                                                                |
| `logoutOrder`            | `1000`                       | **已废弃，不再生效。**「退出登录」按钮已移到「账号安全」页底部，设置槽位 order 不再适用。字段仍被接受并由 `/auth/status` 回显，只为兼容既有配置与缓存里的旧 client bundle                                                                                                                                                                                                                                                         |
| `respectAnonymousRoutes` | `false`                      | 把显式声明字面量 `auth: "anonymous"` 的 exact/prefix/upgrade 路由交还给路由所有者：跳过插件门，由路由自己认证调用方（例如宿主的 `/connect` 交换，或自己校验 Bearer 的 A2A 端点；issue #174）。只认字面量声明；兜底座位、函数形 `auth` 规则与本插件自己的 `/auth/*` 路由仍由门处理。开启即信任每一条这样的声明，所以只安装匿名路由确实会自行认证调用方的插件                                                                       |
| `hostSessionTrust`       | `"off"`                      | 默认关闭。设为 `"owner"` 后，在本插件没有会话时接受 DSH 宿主 `connection.authentication` 注册表为非 `/auth` 宿主路由返回的有效 owner 会话。bootstrap 与只允许改密的受限会话仍然优先，`/auth/*` 永远只认本插件的会话。需要宿主提供同步的 `authenticate()`，能力不可用时按 fail-closed 回 503。见[与 DSH 原生登录共存](#与-dsh-原生登录共存)。                                                                                      |
| `nativeLoginRoutes`      | `false`                      | 默认关闭。只精确开放 DSH 的匿名原生登录入口（`GET`/`HEAD /?login=qr`、`/?login=pairing`、`GET /?token=...`、三个 `POST /pairing/*` 操作与 `/pairing/client.js`）及其 Token/QR 兑换。要求 `hostSessionTrust: "owner"`，且不能与 `respectAnonymousRoutes: true` 同时开启。开启后登录卡片显示「Pair this device」/「配对此设备」链接与下一步配对提示（随页面语言本地化）。见[与 DSH 原生登录共存](#与-dsh-原生登录共存)。            |
| `passkey`                | `"off"`                      | 仅密码模式。`"optional"` 打开通行密钥登录与注册；`"required"` 把实例切成 passkey-only（口令与「口令 + TOTP」都不能建立会话，登录页只渲染通行密钥入口）；`"off"` 关闭（端点不注册，`/auth/passkey/*` 返回 404）。依赖 `publicHost` 与 HTTPS，配置不成立时记 error 日志并按 off 处理，不影响口令登录——**`"required"` 除外**：那时口令登录保持关闭，登录页显示固定原因码（改回 `"optional"` 并重启即可恢复）                         |
| `passkeyRpName`          | `"DeepSeek Harness"`         | 浏览器通行密钥弹窗里显示的站点名（不参与校验）                                                                                                                                                                                                                                                                                                                                                                                    |
| `passkeyRpId`            | `""`                         | RP ID 覆盖值；留空取 `publicHost` 的 hostname。必须是域名（不能是 IP、不能带端口或 scheme）                                                                                                                                                                                                                                                                                                                                       |
| `passkeyOrigins`         | `[]`                         | 允许的 origin 精确白名单；留空取 `publicHost` 的 origin。域名迁移或换端口时把新旧 origin 都列上                                                                                                                                                                                                                                                                                                                                   |
| `passkeyEnforceCounter`  | `false`                      | 认证器计数器回退时是否拒绝。默认只记 warn（同步 passkey 恒为 0，回退是信号不是证据）；设为 `true` 时只对设备绑定凭据（`be=false && bs=false`）拒绝                                                                                                                                                                                                                                                                                |
| `passkeyConditionalUi`   | `false`                      | 登录页是否启用通行密钥自动填充（条件 UI）。默认关；管理员可以在「账号安全」设置页打开，立即生效并写回宿主 settings 服务。它是设置页唯一能写的 passkey 字段，所以声明成 `.volatile()`；`passkey` 本身是部署级开关，仍然只能改配置文件                                                                                                                                                                                              |
| `telemetry`              | `true`                       | 匿名使用统计：每进程每 24 小时最多一次，且只在请求通过门之后。`false` 完全不发。发什么见[匿名使用统计](#匿名使用统计)                                                                                                                                                                                                                                                                                                             |

**共享 token 要生成，不要自己选。** token 模式下 `tokenMinLength`（默认值也是最小值 32）是
共享 token 可接受的最短长度：比下界更短的已存 token 会被登录端点和 Bearer token 守卫拒绝，
每进程只记一次日志，永远不会通过认证；在 token 变短之前签发的 cookie 会话会一直有效到
TTL 到期。这个检查只看长度，不做熵估计，所以要用 CSPRNG 生成——
`openssl rand -base64 32`，或者用向导内置的随机 token——绝不要用人手编的短语。完全解析不出来
的 token 仍然让门保持关闭；而非空但过短的 token 仍会被当作已配置，首次配置向导不会为它
重新打开：替换或删掉这个值再重启。

给用户启用 TOTP：运行 `dsh-auth user totp enable <name>`，把打印出的密钥录入验证器应用，或扫描
`otpauth://` URI 二维码（Google Authenticator、1Password 等）。验证码每 30 秒变化一次，前一个和
后一个窗口内的码也接受（容忍时钟漂移）。

### 与 DSH 原生登录共存

`hostSessionTrust` 与 `nativeLoginRoutes` 默认关闭。两者都打开后，DSH 宿主自带的远程连接（二维码登录、可复用的 Token 链接、owner 批准的设备配对）可以在本插件之后工作，而 `/` 上默认仍显示口令/TOTP/通行密钥登录卡。`hostSessionTrust: "owner"` 在本插件没有本地会话时，接受宿主 `connection.authentication` 注册表为非 `/auth` 宿主路由返回的有效 owner 会话。bootstrap 与只允许改密的受限会话仍然优先，`/auth/*` 永远只认本插件的会话。`nativeLoginRoutes` 只精确开放 DSH 的匿名原生登录入口（`GET`/`HEAD /?login=qr`、`/?login=pairing`、`GET /?token=...`、三个 `POST /pairing/*` 操作与 `/pairing/client.js`），Token/QR 兑换会在 DSH 自己的请求监听器签发 cookie 之前检查。它要求 `hostSessionTrust: "owner"`，且不能与 `respectAnonymousRoutes` 同时开启。宿主必须配置了 `--public-url` 并暴露同步的 `authenticate()`，否则这些路径按 fail-closed 拒绝。DSH 原生登录是一条独立的完整 owner 入口：它的会话在 设置→远程连接 里管理和撤销，本插件的退出登录、改密或禁用用户不会撤销它们。现有「Copy link」复制的是可复用的启动 Token 链接，在宿主重启前一直有效；二维码一次性、120 秒后过期。只通过 DSH 登录的浏览器在「账号安全」页会显示未登录，`/auth/users` 返回 401。不需要修改 DSH 包。

| 其他设备上的登录方式     | 行为                                                                                                                | 是否有配对码？ |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------- | -------------- |
| 访问地址（`?token=...`） | DSH Token 登录；直接把该浏览器签为 owner，Host 重启前可复用                                                         | 否             |
| 二维码                   | 从 设置 > 远程连接 生成的一次性 Remote 登录；扫码后直接签为 owner                                                   | 否             |
| Pair this device         | 打开 `/?login=pairing`；在下一页点 "Request to pair" 取得配对码，再由已登录设备在 设置 > 远程连接 > 配对申请 里批准 | 是             |

auth-gate 的「账号安全」页只管理 auth-gate 会话。使用 DSH 原生登录时，页面会说明当前没有 auth-gate 会话、提供 auth-gate 登录入口，并指引到设备管理退出。DSH 不允许设备给自己退出：请在另一台已识别设备的 设置 > 远程连接 > 设备管理 里撤销。auth-gate 的退出按钮只结束 auth-gate 会话；同一浏览器里的 DSH 原生登录仍然有效，而退出某台设备不会让可复用的访问链接失效，直到 Host 重启换新。

## 匿名使用统计

这个插件每进程每 24 小时最多发一次使用统计，而且只在一次请求已经通过登录门之后。它只回答
一个问题：有多少台机器真的在跑这个插件、跑的是哪个版本。不需要账号，也不接第三方 SDK：上报只
发往维护者自己运行的一个端点，除此之外没有别的数据离开进程。

准确的说法是**无 IP、以随机 install id 关联的伪名化数据**，不是法律意义上的匿名数据：同一个 id 在时间上
可关联，所以它只用来估装机量和版本分布，不用于计费、安全判断，也不对外宣称精确数字。

上报是对 `https://t.hi-ruofei.com/v1/ping` 的一次 `POST`，内容精确如下：

- 报文版本、包名与版本；
- 一个随机安装 id（UUID v4），首次使用时生成，存在本插件的配置条目里；
- Node 主版本、操作系统与 CPU 架构；
- 本部署的四个事实：门模式（`token` 或 `password`）、TOTP 模式（`off`、`optional`、`required`）、通行密钥模式（`off`、`optional`、`required`，token 模式恒为 `off`）与用户数分桶（`1`、`2-5`、`6+`）。

它绝不包含用户名、口令哈希、TOTP 密钥、会话 id、token、客户端 IP、请求路径或主机名。失败是静默
的：这次上报只有 5 秒、不重试、不写日志，也不拖慢它搭载的那次请求。

上报默认开启，并在上面的配置表里可见；关掉只需要一个配置项，之后一个请求都不发：

```yaml
- id: dsh-auth-gate
  config:
    telemetry: false
```

安装 id 存在同一个配置条目的隐藏字段 `installId` 里，宿主提供 settings 服务时经它写回。没有这个
服务的宿主把 id 留在进程内存里（每次重启换一个），而不是私自在磁盘上写文件；删掉这个字段就换了
一个新的伪名化身份。理由与被否决的做法见[决策记录](.agents/notes/implemented/feature/2026-11-06-anonymous-usage-telemetry.zh.md)。

## 命令行工具

`dsh-auth` 用于在命令行管理用户：

```sh
dsh-auth user add admin --password-stdin   # 添加用户（加 --admin 直接创建管理员）
dsh-auth user list                          # 列出用户
dsh-auth user passwd admin                  # 修改密码（需要输入两次；不提供 --password 参数）
dsh-auth user role admin user               # 授予/撤销管理员角色：user role <name> <admin|user>
dsh-auth user disable admin                 # 阻止该用户今后登录，并吊销其已登录的会话
dsh-auth user enable admin                  # 重新启用被禁用的用户（只重置口令仍登不进来）
dsh-auth user remove admin                  # 删除账号记录（哈希、TOTP、通行密钥一并删除）
dsh-auth user totp enable admin             # 生成 TOTP 密钥（打印 otpauth:// URI）
dsh-auth user totp disable admin            # 删除 TOTP 密钥
dsh-auth passkey list admin                 # 列出某用户的通行密钥（label、id 前缀、创建/最近使用、BE/BS）
dsh-auth passkey rm admin --id <前缀>       # 按 credentialId 前缀删除（至少 8 个字符，必须唯一匹配）
dsh-auth passkey rm admin --all             # 删除该用户全部通行密钥
```

全局安装后，`dsh-auth` 会直接出现在 PATH 里；通过 `dsh plugin add` 安装时，可执行文件位于
profile 内，需要经由 profile 调用，详见[快速开始](#快速开始)。

`dsh-auth user passwd` 是独立进程，够不到会话存储：它记录这次变更，插件的会话扫描器在
`revokeSweepMs`（默认约 5 秒）内吊销该用户此前的会话，插件下次重启时同样生效。Web 面的改密
（设置面板、管理员重置）立即吊销；`dsh-auth user disable` 也会阻止今后登录，并在同一个扫描周期内
吊销已签发的会话。`dsh-auth user remove` 删除整条账号记录（密码哈希、TOTP 密钥、passkey handle
与通行密钥），并拒绝删除最后一条用户记录、最后一位活跃管理员、最后启用用户或最后一位启用
passkey 持有者；旧会话在同一扫描周期内被清理，`revokeSweepMs: 0` 会关闭该扫描。

- **备份用户列表。** `$DSH_HOME/auth/users.yaml` 是 password 模式部署唯一必须保留的状态
  （`version: 1`，每用户一条记录，权限 `0600`）；每次写入前，上一份会被保留为
  `users.yaml.bak`（同样 `0600`）。两件都备份；恢复流程和升级会如何改动这个文件见部署指南的
  [备份、恢复与迁移一节](docs/deployed/deployment_zh.md)。

## 管理工具：列出用户与重置密码

密码模式下，管理员可以在设置面板的**「账号安全」**分区里列出用户、重置他人口令，也可以在脚本里
走 **HTTP**（`/auth/users` 是字段白名单列表，`/auth/users/password` 是重置）。两条通路行为一致；
所有已认证的状态变更 POST 都会校验 `Origin`，所以脚本必须显式带上它（没有豁免）：

```sh
# 列出用户（jar 里是管理员会话 cookie）。
curl -s -H "Origin: https://dsh.example.com" -b jar https://dsh.example.com/auth/users

# 重置某人的口令。只有「你自己」的账号启用了 TOTP 时才需要 code。
curl -s -H "Origin: https://dsh.example.com" -b jar \
  -d "target=alice&password=<新口令>&confirm=<新口令>&code=<你自己的验证码>" \
  https://dsh.example.com/auth/users/password
```

缺少 `Origin`、或 `Origin` 与实例不匹配的请求一律以 `403` 拒绝（fail-closed）；唯一被接受的另一个
信号是浏览器自己发的 `Sec-Fetch-Site: same-origin`。反向代理改写了 `Host` 时**必须配置
`publicHost`**：否则服务端推导不出自己的对外来源，改密与重置端点就只认
`Sec-Fetch-Site: same-origin`，而上面的命令行调用并不会带它。**TLS 终止在反代后面时要把
`publicHost` 写成带 scheme 的形式**（`https://dsh.example.com`）：只写 `host:port` 时，scheme 由
连接本身是否为 TLS 推导，反代到插件这一段若是明文，脚本走 `Origin` 通道就会 403（浏览器不受影响）。

重置会把目标账号标记为「必须修改口令」，并吊销该用户已有的全部会话（发起重置的管理员自己的会话
不受影响）。目标用户下次登录会拿到**受限会话**（15 分钟、不续期）：它只能到达插件自己的改密页
`GET /auth/password`，其他一律进不去，包括宿主界面。该页面由服务端渲染，没有 JavaScript 也能用
（零外链、无脚本）；提交时仍然要求当前口令，成功后清除标记并把该用户登出，之后即可正常登录。
重置**不会**改动目标的 TOTP 密钥；重置一个仍处于禁用状态的账号也不会让它登得进来（登录路径恒拒
禁用用户），需要先执行 `dsh-auth user enable <name>`。完整契约见
[管理员重置口令笔记](.agents/notes/implemented/feature/2026-09-24-admin-password-reset.zh.md)。

## 内置配置技能

本包内置了一份配置速查技能（`.agents/skills/dsh-auth-gate-config/`，内容与本页相同）。把它安装到
用户级技能目录后，部署环境里的 dsh agent 就能直接回答「auth-gate 支持哪些配置」：

```sh
pnpm --dir "${DSH_HOME:-$HOME/.dsh}/profiles/<profile>" exec dsh-auth skill install [--force]
```

该命令会把技能复制到 `$DSH_HOME/skills/dsh-auth-gate-config/`，dsh 的技能发现机制会自动加载。
重复执行且不带 `--force` 时，你对技能的本地修改会被保留；带 `--force` 则从包内重新覆盖。

这是一份**用户专用（user-only）技能**（frontmatter 里的 `disable-model-invocation: true`）：
它不会出现在模型可自动调用的技能目录里，因而不会塞进每一轮 agent 对话；需要查配置时，在技能面板
里手动打开即可（输入框的 `/` 菜单里标记为 `user-only`）。如果希望 agent 能自动回答配置问题，
安装后删掉那个 frontmatter 字段即可。

## 故障排查

### `dsh-auth: command not found`

`dsh plugin --profile web add dsh-auth-gate` 会把包装进 profile 的 `node_modules`
（`$DSH_HOME/profiles/web/node_modules/dsh-auth-gate`，默认 `~/.dsh/...`），但不会往 shell 的
`PATH` 里加任何东西，所以不能直接用命令名调用 CLI。这只影响 CLI，插件本身运行正常。三种办法任选
其一：

1. **经由 profile 调用（推荐）。** `dsh plugin` 本来就依赖 pnpm，这样 CLI 与插件从同一位置解析：

   ```sh
   pnpm --dir "${DSH_HOME:-$HOME/.dsh}/profiles/web" exec dsh-auth user add admin --password-stdin
   pnpm --dir "${DSH_HOME:-$HOME/.dsh}/profiles/web" exec dsh-auth user list
   ```

   想省事的话，每个 shell 会话加一次别名：

   ```sh
   alias dsh-auth='pnpm --dir "${DSH_HOME:-$HOME/.dsh}/profiles/web" exec dsh-auth'
   ```

2. **直接用 node 运行**（运行时不需要 pnpm）：

   ```sh
   node "$DSH_HOME/profiles/web/node_modules/dsh-auth-gate/lib/cli.js" user add admin --password-stdin
   ```

3. **全局安装**，`dsh-auth` 就会进入 PATH：

   ```sh
   npm install -g dsh-auth-gate
   dsh-auth user add admin --password-stdin
   ```

无论用哪种方式调用，CLI 读写的都是同一份共享用户列表（`$DSH_HOME/auth/users.yaml`，找不到时
回退到 `~/.dsh/auth/users.yaml`），也就是插件读取的那份；全局安装的副本只是一个启动器。

### 从其他站点打开 dsh

跨站顶层导航（别的站点点链接、`127.0.0.1` 跳 `localhost`）只会带上 `SameSite=Lax` 的会话 cookie，
不带 dsh web 自带的 `SameSite=Strict` cookie。对 gate 放行的请求，会先回一张很小的同源页面，
让浏览器重新导航到同一 URL，第二次请求就同时带上两个 cookie。可能看到一次短暂的空白闪烁，无需操作；
没有 JavaScript 时点 `Continue` 链接即可。

### 纯 HTTP 下会话 cookie 存不住

`cookieSecure` 默认是 `true`，浏览器被告知只在 HTTPS 下保存会话 cookie。纯 `http://` 站点上登录会正常
提交、服务端也正常应答，随后浏览器把 cookie 丢掉，于是你又回到登录页，等于没有会话。纯 http 的测试实例
把 `cookieSecure` 设成 `false`；TLS 在 dsh 前面终结的部署则保持 `true`。同一个坑还会踩两次：
`$DSH_HOME/cordis.patch.yml` 是所有 profile 共享的一层，它写 `true`、测试 profile 写 `false` 时以共享层
为准，启动测试 profile 时加 `--patch` 覆盖。

### 配好之后启动链接进不来了

这是预期行为。启动令牌只用来打开首次配置向导，而向导在令牌或用户出现的那一刻就关掉了这个窗口；之后
请求先到 `/auth/bootstrap?token=...`，端点判定实例已配置，再回 `302 /auth/login?next=%2F`，全程不下发
cookie，与向导出现之前完全一样。改用登录页登录即可。什么都没丢：要再打开向导，删掉已保存的令牌（或让
`users.yaml` 没有用户）再重启 dsh。

### 刚重启时启动链接停在登录页

dsh 打开启动链接时，credentials 服务可能还没就绪。在它应答之前，插件分不清「没有配置」和
「读不到配置」，于是按 fail-closed 停在登录页。等实例启动完成后刷新一次：真未配置就会进向导，
已配置则登录页本来就是正确去处。

## 部署

- [反向代理部署指南](docs/deployed/reverse-proxy_zh.md)：Caddy/nginx 配置、浏览器信任栅栏的坑
  （放在反代后面时设置页返回 `403`，以及为什么只加认证修不好），以及推荐的半外壳拓扑。
- [`docs/deployed/deployment_zh.md`](docs/deployed/deployment_zh.md)：运维清单、验收步骤（A–J）、
  备份与恢复，以及故障诊断。

## 认证本地代理（可选）

> ⚠️ **已知限制（任何 auth-gate 版本都改变不了）**：dsh 的设置页（「设置 → 模型」等）只有在
> **页面来源是回环地址**（`localhost`/`127.x`）时才能编辑。这是 dsh 客户端自身的设计边界
> （`isLoopback` 检查），和认证无关：在域名页面上打开设置弹窗会显示
> "settings are unavailable in this browser"，无法编辑提供方和凭据，升级 dsh-auth-gate 也不会有
> 任何变化。要编辑配置，请使用本节介绍的本地代理，或者直接在服务器上访问
> `http://127.0.0.1:3080`。域名页面上的聊天和模型选择不受影响。

> 半外壳拓扑解决了服务端的 `/api` 栅栏之后，dsh **客户端**仍然要求"页面来源必须是回环地址"；
> `dsh-auth-proxy` 在用户本机提供一个回环页面入口，与 auth-gate 配合使用，让远程编辑配置也全程
> 需要认证，且不修改 dsh 源码。完整设计见
> [docs/deployed/local-proxy_zh.md](docs/deployed/local-proxy_zh.md)。

- 零依赖的 Node 可执行文件（`dsh-auth-proxy`）：只监听 `127.0.0.1`，无状态转发页面和 API，
  把 `events.mux`/`events.host` WebSocket 做隧道转发，并去掉 `Set-Cookie` 里的 `Secure` 属性以
  适配 Safari。
- 认证直接复用 auth-gate（密码模式和令牌模式都可以）：登录页和会话 cookie 原样透传。
- **安全边界（deny-list，Phase 2.1）**：加上 `--mark-proxy` 后，带标记的请求命中
  `host.pickDirectory`/`host.openPath`/`settings.openDocument`/`llm.discoverModels` 时，
  服务端 guard 会返回 403，避免远程认证用户触发宿主的原生能力；未加标记时，行为与没有部署代理时
  完全一致。

```sh
dsh-auth-proxy --listen 127.0.0.1:8443 --target https://your-domain.example --mark-proxy
# 在浏览器打开 http://127.0.0.1:8443 → 登录 →「设置 → 模型」即可编辑
```

systemd 示例：`deploy/systemd/dsh-auth-proxy.service.example`。

## 注意事项与局限

这里只列用户最需要知道的部分；完整清单（含机制和对应的决策记录）见
`docs/deployed/known-limitations_zh.md`。

- 禁用用户只阻止**今后**的登录；已签发的会话由插件周期扫描吊销（`revokeSweepMs`，默认 5 秒内
  生效；设为 `0` 则不清理，只能等 TTL 到期）。
- 登录限速和 TOTP 防重放记录会在服务重启后清零。
- 部署在反向代理后面时，必须配置 `clientIpHeader`（以及 `trustedProxyCidrs`），否则所有客户端
  会共用锁定桶；登录与自助改密的桶是分开的，因此两个功能都会受影响。
- 改密码时，即使"吊销旧会话"这一步失败，接口仍会按成功返回：失败会记入 error 日志，旧 cookie
  到会话 TTL 到期前一直有效。
- `Origin` 校验只覆盖两个已认证的状态变更 POST：`POST /auth/login` 仍只有 `SameSite=Lax` 这一层
  跨站防护；重置若写盘成功但吊销会话失败，仍返回 `200` + `sessionsRevoked:false`（并记 error
  日志），旧 cookie 到会话 TTL 到期前一直有效。
- 重置不会改动目标的 TOTP 密钥；重置一个仍被禁用的账号也不会让它登得进来（登录路径恒拒禁用
  用户），需要先执行 `dsh-auth user enable <name>`。
- 管理员自己没启用 TOTP 时，管理端点是单因素认证；生产环境应给管理员启用 TOTP。
- 首次配置向导是一次性窗口：它的 bootstrap 会话最长 1 小时、只能访问 `/auth/*`，令牌或用户一出现窗口
  就关闭。删掉那枚令牌（或最后一个用户）再重启 dsh，可以重新打开。
- 向导假设只有单个 dsh 进程，因为每个进程各自生成自己的启动令牌；多副本没有粘滞路由时，请求可能落到
  不认识这枚令牌的进程，回落到登录页。credentials 服务若缓存值，可能要在重启之后才认向导里保存的令牌；
  没有 `connection.authenticatedUrl` 的 dsh 版本则完全没有向导。
- 语言切换只覆盖本插件服务端渲染的页面；DSH 原生配对页仍属于 DSH，跟随浏览器语言而不是这个
  开关。
- 本插件只保护 dsh 的 Web 入口；操作系统账号和配置文件需要你自己保持私密。

## 开发

本仓库遵循 [dsh-plugin-framework](https://github.com/TecFancy/dsh-plugin-framework) 的工程约定：
跨 slice 只通过 barrel 引用（Feature-Sliced Design 分层，由 Steiger 检查），以 `pnpm run verify` 作为门禁链，并保留决策记录。`verify`
依次运行 format / lint / no-emdash / slice / fsd / lock / notes / docs / readme-parity / type-check /
覆盖率（全局 80% 外加按路径的安全下限）/ build / bundle / 宿主契约；测试、构建和发版流程见 `docs/conventions_zh.md`。

## 许可证

[MIT](./LICENSE)
