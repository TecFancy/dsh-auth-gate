# 配置

[English](configuration.md)

`dsh-auth-gate` 挂载行的全部字段、默认值和作用。部署时读它（[deployment](deployed/deployment_zh.md)
里有安装、验收清单与升级），或者某个开关的行为出乎意料时读它。

## 挂载与覆盖

bundle 挂载行（id 为 `dsh-auth-gate`，由 `dsh plugin add` 自动插入）使用默认配置：`mode: "token"`，
共享密钥来自环境变量 `DSH_AUTH_TOKEN`。要修改配置，在 `$DSH_HOME/cordis.patch.yml`（或 profile
目录下的 `cordis.patch.yml`）里按 id 覆盖即可；仓库自带可直接使用的覆盖模板
`deploy/cordis.patch.yml`。覆盖条目按 id 定位已经挂载的那一行，**不要再写 `insert`**
（否则插件会被挂载两次）：

```yaml
- id: dsh-auth-gate
  config:
    mode: "password" # "password" (recommended) or "token"
    totp: "optional" # "off" (default), "optional", or "required"
    cookieSecure: true # keep true when you use https
```

## 选项

| 选项                    | 默认值                       | 作用                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`                  | `"token"`                    | `"password"` 为用户名密码登录；`"token"` 为全实例共用一个密钥                                                                                                                                                                                                                                                                                                                                                                     |
| `totp`                  | `"off"`                      | 仅密码模式。`"optional"`：绑定了 TOTP 密钥的用户登录时需要密码加验证码；`"required"`：所有用户都必须绑定密钥（没有密钥的用户在密码阶段就得到统一的 401，响应体与密码错误相同，避免暴露账号是否存在）                                                                                                                                                                                                                              |
| `sessionTtl`            | `604800`                     | 一次登录的有效时长（秒），到期后需要重新登录                                                                                                                                                                                                                                                                                                                                                                                      |
| `cookieName`            | `dsh_auth`                   | 会话 cookie 的名称（一般不需要修改）                                                                                                                                                                                                                                                                                                                                                                                              |
| `tokenMinLength`        | `32`                         | 仅 token 模式：存储的共享 token 可接受的最短长度（字符数）。schema 拒绝小于 32 的值；比下界更短的已存 token 永远不会通过认证，并每进程只记一次日志。这是长度下界，不是熵估计                                                                                                                                                                                                                                                      |
| `tokenRef`              | `"DSH_AUTH_TOKEN"`           | 仅令牌模式：共享密钥存放在哪个环境变量里                                                                                                                                                                                                                                                                                                                                                                                          |
| `cookieSecure`          | `true`                       | 只在纯 http 测试环境下设为 `false`                                                                                                                                                                                                                                                                                                                                                                                                |
| `usersFile`             | `""`                         | 密码模式：用户列表文件的位置，默认 `$DSH_HOME/auth/users.yaml`                                                                                                                                                                                                                                                                                                                                                                    |
| `publicHost`            | `""`                         | 登录页身份区显示的域名（用于防钓鱼，让用户确认"这是哪个实例"）。留空则使用请求头里的 `Host`；反向代理改写了 `Host` 时必须显式配置（例如 Caddy 的 `header_up Host 127.0.0.1:3080`），否则卡片上显示的是回环地址而不是你的公网域名。它还会决定管理与改密端点能否校验 `Origin` 头：`publicHost` 留空时这些端点只接受 `Sec-Fetch-Site: same-origin`，生产部署应当配置它；TLS 终止在反代后面时请写成带 scheme 的形式（`https://host`） |
| `revokeSweepMs`         | `5000`                       | 密码模式：被 `dsh-auth user disable` 禁用的用户，其**已签发**的会话会在多长时间（毫秒）内被吊销。`0` 表示不清理已有会话（此时禁用只拦新登录）                                                                                                                                                                                                                                                                                     |
| `clientIpHeader`        | `""`                         | 限速用的客户端真实 IP 请求头（`x-forwarded-for`；Cloudflare 后面可用 `cf-connecting-ip`）。留空表示完全不读取请求头。只有当请求的对端落在 `trustedProxyCidrs` 内时才会读取；不配置时，同机反代会造成所有客户端共用一个锁定桶（issue #74）                                                                                                                                                                                         |
| `trustedProxyCidrs`     | `["127.0.0.0/8", "::1/128"]` | 哪些对端有权提供 `clientIpHeader`（默认只信任回环；没有地址的对端，例如 Unix socket，视为本地）。无效条目会被丢弃并记 error 日志，信任范围收窄为回环；显式写成 `[]` 表示谁都不信任；`0.0.0.0/0` 和 `::/0` 一律拒绝                                                                                                                                                                                                                |
| `logoutOrder`           | `1000`                       | 「退出登录」按钮在 设置 → 通用设置 页里的排序值（数值越大越靠下）。如果其他插件注册了更大的值，可以调大这个数                                                                                                                                                                                                                                                                                                                     |
| `passkey`               | `"off"`                      | 仅密码模式。`"optional"` 打开通行密钥登录与注册；`"required"` 把实例切成 passkey-only（口令与「口令 + TOTP」都不能建立会话，登录页只渲染通行密钥入口）；`"off"` 关闭（端点不注册，`/auth/passkey/*` 返回 404）。依赖 `publicHost` 与 HTTPS，配置不成立时记 error 日志并按 off 处理，不影响口令登录——**`"required"` 除外**：那时口令登录保持关闭，登录页显示固定原因码（改回 `"optional"` 并重启即可恢复）                         |
| `passkeyRpName`         | `"DeepSeek Harness"`         | 浏览器通行密钥弹窗里显示的站点名（不参与校验）                                                                                                                                                                                                                                                                                                                                                                                    |
| `passkeyRpId`           | `""`                         | RP ID 覆盖值；留空取 `publicHost` 的 hostname。必须是域名（不能是 IP、不能带端口或 scheme）                                                                                                                                                                                                                                                                                                                                       |
| `passkeyOrigins`        | `[]`                         | 允许的 origin 精确白名单；留空取 `publicHost` 的 origin。域名迁移或换端口时把新旧 origin 都列上                                                                                                                                                                                                                                                                                                                                   |
| `passkeyEnforceCounter` | `false`                      | 认证器计数器回退时是否拒绝。默认只记 warn（同步 passkey 恒为 0，回退是信号不是证据）；设为 `true` 时只对设备绑定凭据（`be=false && bs=false`）拒绝                                                                                                                                                                                                                                                                                |
| `passkeyConditionalUi`  | `false`                      | 登录页是否启用通行密钥自动填充（条件 UI）。默认关；管理员可以在「账号安全」设置页打开，立即生效并写回宿主 settings 服务。它是设置页唯一能写的 passkey 字段，所以声明成 `.volatile()`；`passkey` 本身是部署级开关，仍然只能改配置文件                                                                                                                                                                                              |
| `telemetry`             | `true`                       | 匿名使用统计：每进程每 24 小时最多一次，且只在请求通过门之后。`false` 完全不发。发什么见[匿名使用统计](../README.zh.md)                                                                                                                                                                                                                                                                                                             |

## 共享 token

**共享 token 要生成，不要自己选。** token 模式下 `tokenMinLength`（默认值也是最小值 32）是
共享 token 可接受的最短长度：比下界更短的已存 token 会被登录端点和 Bearer token 守卫拒绝，
每进程只记一次日志，永远不会通过认证；在 token 变短之前签发的 cookie 会话会一直有效到
TTL 到期。这个检查只看长度，不做熵估计，所以要用 CSPRNG 生成——
`openssl rand -base64 32`，或者用向导内置的随机 token——绝不要用人手编的短语。完全解析不出来
的 token 仍然让门保持关闭；而非空但过短的 token 仍会被当作已配置，首次配置向导不会为它
重新打开：替换或删掉这个值再重启。

## TOTP

给用户启用 TOTP：运行 `dsh-auth user totp enable <name>`，把打印出的密钥录入验证器应用，或扫描
`otpauth://` URI 二维码（Google Authenticator、1Password 等）。验证码每 30 秒变化一次，前一个和
后一个窗口内的码也接受（容忍时钟漂移）。
