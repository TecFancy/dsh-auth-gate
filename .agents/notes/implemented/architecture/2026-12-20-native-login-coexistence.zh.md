# Agent Note: DSH 原生登录与登录门共存

Status: implemented

[English](2026-12-20-native-login-coexistence.md) | 中文

## Problem

DSH 0.3.0-rc.4 自带浏览器登录：Token 与 Remote connection 的 Provider 注册在 `connection.authentication` 上，Remote 插件还拥有二维码兑换、启动 Token 链接和 owner 批准设备配对等匿名登录入口。dsh-auth-gate 包装的是同一张 `webServer` 路由表，却只认自己的 `dsh_auth` 会话，于是未登录访问 `/?login=qr` 会被重定向到 `/auth/login`，匿名配对请求被重新拦截，DSH 签发的会话也无法通过门。补上 public URL 只能让远程连接面板公告一个地址，不能把两条登录路径从门后面接出来。

## Decision

新增两个部署级开关，默认都关闭。`hostSessionTrust: "owner"` 允许门在没有本地 auth-gate 会话的非 `/auth` 宿主路由上，接受宿主已经放行的 owner Peer，或者同步调用 `connection.authentication.authenticate(request)` 得到的 owner 会话。本地 bootstrap 或只允许改密的受限会话仍然先决定，`/auth/*` 永远只认 auth-gate 会话。只接受存活状态下的 `owner` Peer；宿主能力不可用、Provider 抛错、503 与未知返回形状都按 fail-closed 处理。门接受的 Peer 会经现有守卫包装传给 HTTP handler、resource、SPA fallback 渲染与 WebSocket 升级。

`nativeLoginRoutes: true`（要求 `hostSessionTrust: "owner"`，且不能与 `respectAnonymousRoutes` 同时开启）只精确开放 DSH 的字面量 `anonymous` 登录入口：`GET`/`HEAD /?login=qr`、`/?login=pairing`、`GET /?token=...`、三个 `POST /pairing/*` 操作与 `/pairing/client.js`。匹配依据是原始 exact 路由声明，而不是宽泛的匿名委托或路径前缀。一个前置的 `webserver/request` 监听器排在 DSH 自己的 Token/QR 兑换监听器之前，检查触发形状、功能开关、verifier 可用性、会话存储是否就绪、本地受限/引导会话状态、配置探针状态，并通过 `webserver/authorize` 的 `anonymous` 策略做来源授权，全部通过后才调用 `next()`。当 `cookieSecure` 为 true 时，它给 Token 兑换响应的 `Set-Cookie` 追加 `Secure`，因为 TLS 反代后面的回环 HTTP 监听器自己分辨不出 HTTPS。开关打开时，auth-gate 的口令和 token 登录卡会链接到 `/?login=pairing`。

这个设计不需要修改 DSH 包。它把 DSH 的 Token 与 Remote 会话当作独立的完整 owner 登录方式。两套登录各自维护生命周期与撤销：auth-gate 退出登录、改密与禁用用户不会撤销 DSH 会话，DSH 的设备管理也不会撤销 auth-gate 会话。现有的「Copy link」仍然是可复用的启动 Token 链接；二维码票据仍然一次性（120 秒），配对申请 300 秒后过期。

## Alternatives considered

**打开 `respectAnonymousRoutes: true`，让 DSH 登录页占 `/`。** 这还会开放每一条第三方匿名路由，并把默认登录页从口令/TOTP/通行密钥卡换成 DSH 的 token/配对页。否决，因为共存需求应该是加法，不应改变默认入口或扩大无关信任。

**把插件改成纯宿主认证 Provider，去掉路由包装。** 纯 Provider 方案会让 DSH 的路由鉴权成为唯一决策点，但会放弃旧宿主线依赖的显式门，并重写更大的安全面。第一版共存不采用。

**把登录门放到反向代理后面，或者跑第二个实例。** 两者都不能去掉进程内那道拦下 `/?login=qr` 与配对路由的门，第二个实例还会分裂用户、会话与设备记录。否决。

**只接受 Remote Provider 的会话，不接受 Token Provider。** DSH 的 `PeerAdmission` 不带 Provider 来源，门无法在不复制私有 cookie 校验的前提下分辨 Peer 来自哪个 Provider。否决；把宿主注册表返回的 owner Peer 当作同一类身份接受。

**在同一次改动里做统一当前设备退出与一次性复制链接按钮。** DSH 没有公开的跨 Provider 当前设备撤销接口，复制一次性票据按钮还需要占用宿主的设置插槽，超出这次需求的验收范围。推迟；文档改为明确说明分开退出的行为。

## Consequences

- 开启后，DSH Token 与 Remote connection 成为另一种完整 owner 登录方式。拿到可复用 Token 链接的人在 Host 重启前都能换到 owner 会话；任何已安装并返回 owner Peer 的 DSH 认证 Provider 也按同一规则被接受。
- 缺少宿主能力时功能以 503 fail-closed，而不是退回匿名访问。默认关闭的部署保持现有行为。
- `/auth/*` 管理面仍然只认 auth-gate 会话；只通过 DSH 登录的浏览器在账号安全页显示未登录，并收到 `/auth/users` 的 401。原生 DSH 会话会一直活到在 远程连接 的设备管理里单独撤销，不随 auth-gate 退出登录、改密或禁用用户失效。
- 原生兑换的来源授权依赖宿主发布 `webserver/authorize`；缺少决定、抛错或 authority 不受信任都返回 503/403。新的 `webserver/request` 前置检查是本插件唯一注册的请求瀑布监听器，且只在开启宿主会话信任时注册。
