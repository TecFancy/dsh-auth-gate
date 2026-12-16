# Agent Note: 匿名路由委托是显式开关且默认关闭

Status: implemented

[English](2026-12-16-explicit-anonymous-route-delegation.md) | 中文

## Problem

宿主 `0.2.3-alpha.2` 把鉴权移进了路由表：宿主在分发之前解析路由的 `auth` 策略，对 `anonymous`
路由不要求 Peer 就放行，把凭证校验留给路由所有者。宿主自己的 `/connect` 交换，以及第三方自行
认证的端点（例如自己校验 Bearer 凭证的 A2A 路由），正是为此声明 `auth: "anonymous"`。本插件的
守卫包装了每个 handler，并在宿主放行之后仍运行自己的会话门，于是这些端点拿到的是门的 `401` 或
登录跳转，而不是到达自己的 handler；宿主的 `/connect` 交换也被拦截（issue #174）。

## Decision

新增部署级布尔配置项 `respectAnonymousRoutes`，默认 `false`。设为 `true` 后，注册时显式声明字面量
`auth: "anonymous"` 的 exact、prefix 或 upgrade 路由会交还给路由所有者：包装器跳过插件的会话门、
`onAdmit`、跨站弹回与 cookie 重铸，把请求和 Peer 原样传给原入口。代理标记禁行仍然执行。入口仍然
被包装，所以启动自检、逐条 unwrap 与 `GUARDED` 记录继续有效。

委托范围被刻意收窄：

- 只认命名路由（exact、prefix、upgrade）上的字面量 `auth: "anonymous"`。函数形的 `auth` 规则
  绝不由包装器求值；宿主已经求值过，再求一次会引入副作用，且包装器无法忠实复现宿主的请求形状。
- fallback 座位永不委托。门的 fallback 鉴权适配器正是为了把宿主 `required` 降级成 `anonymous`，
  好让门发出登录跳转；委托 fallback 会让 SPA resource 在没有门、没有 Peer 的情况下直接执行。
- 即使命中被委托的路由，`/auth` 与 `/auth/*` 仍由门处理。插件自己的面依赖这一点，包括受限会话
  离开 `/auth/login` 的跳转。
- 默认 `false` 让既有部署保持「所有请求都要先登录」的产品立场。显式开启即接受所有符合条件的声明
  都被信任：`anonymous` 只说明宿主不要求 Peer，并不证明 handler 校验了凭证。

`connection.authentication` 的 Provider 与 fallback 鉴权适配器保持不变；这里只补上反方向。它部分
取代了[宿主路由鉴权笔记](../architecture/2026-11-23-host-route-auth-model.zh.md)中「每个路由之后仍要
穿过被包装的门」的结论：那仍是默认行为，而显式声明字面量 `anonymous` 的命名路由现在可以被显式委托。

## Alternatives considered

- **完全不包装 anonymous 路由。** 这会丢掉这些路由的自检、逐条 unwrap 与代理围栏，也会跳过插件
  自己的 `/auth/*` 路由，失去受限会话处理。包装必须保留，改变的只是会话门的判定。拒绝。
- **把委托设为默认。** 这会静默放宽既有部署，也违背「所有请求都要先登录」的产品立场。安装了
  声明 `anonymous` 的插件的运维者应当显式选择这份信任。拒绝，改为默认关闭的开关。
- **在守卫里求值函数形 auth 规则。** 宿主已经在分发前求值过；再调用一次会引入副作用，还需要镜像
  请求对象。字面量声明在包装时读取即可，精确且安全。拒绝。
- **把路由策略传进 `Gate.decide`。** 门需要认识宿主的路由词汇，每个调用方也都要提供它，等于
  重复实现宿主的策略解析。把判定留在入口包装器上，门的契约保持不变。拒绝。
- **原规则是 `anonymous` 时也委托 fallback。** 适配器自己就会为未认证浏览器生成 `anonymous`，
  这等于绕过登录跳转和 SPA resource 的 Peer 要求。拒绝。

## Consequences

- 在运维者设置 `respectAnonymousRoutes: true` 之前，既有部署的行为完全不变。开启后，宿主的
  `/connect` 交换与第三方自行认证的端点无需插件会话即可到达自己的 handler。
- 被委托的路由原样收到宿主放行的 Peer，并保留代理标记的 `403`；它不算一次门放行，不进入遥测
  计数，不触发跨站弹回，也不触发 cookie 重铸。
- `anonymous` 是信任转移，不是认证检查：打开开关即信任每个插件的 `anonymous` 声明，包括公开的
  发现端点，以及任何自行校验凭证的 handler。
- required 路由、省略 `auth` 的路由、`deny` 路由、动态规则、fallback 座位与 `/auth/*` 继续受原先
  的不变量约束。集成套件在开关开启与关闭两种配置下挂载真实宿主 webserver，覆盖匿名 handler、
  prefix 与晚注册路由，覆盖 fallback 与 required 路由，以及受限会话访问 `/auth/login` 的跳转。
