# Agent Note: the configuration reference moved out of the README

Status: implemented

[English](2026-12-07-readme-config-reference-moved-to-docs.md) | 中文

## Problem

两份根 README 都越过了 50 KiB 的文档红线：英文 56.8 KB、中文 51.9 KB。超出的部分主要来自
`## Configuration` 一节——一张二十行的表，每个格子都在回答一个具体问题（共享 token 的长度下界、
反代改写 `Host` 时的 `publicHost`、每个通行密钥字段、`trustedProxyCidrs`）。这些都是参考资料，
却放在落地页上，于是每次改 README 都有继续变大的风险。`docs:check` 对 README 只告警不拦，
因为它就是发布出去的门面；这条告警已经挂了一阵子。

## Decision

字段级参考搬进 `docs/configuration.md`（配 `_zh` 对）：挂载与覆盖、完整字段表、共享 token 段和
TOTP 段原样搬过去，只把 telemetry 那一行的交叉引用改成指回它点名的 README 小节。落地页只留一段
摘要——默认模式、最常见的第一次覆盖，以及指向配置参考和部署文档的链接——读者仍然能在 README 里
回答「它支持 TOTP 和通行密钥吗」。两份 README 降到 40.6 KB 与 39.0 KB。

## Alternatives considered

- **就地删减单元格。** 单元格长是因为每一格都回答了一个被问过的问题；删掉就是丢掉答案，或者把它
  挪到下面的正文里——同样的字节数，更差的结构。
- **把 README 拆成骨架加 `references/`。** 那是 `docs/` 页面越过红线时的既定做法，不适用于落地页：
  README 不是参考文档，把门面拆开只会让安装更难。
- **改搬「效果预览」一节。** 它是第二大的一节，但截图是这一页的卖点，插件市场的卡片也读它们；
  字段表才是没人顺路读、只在开关出问题时才查的部分。

## Consequences

README 不再就地解释某个配置字段；参考资料只隔一次点击，文档地图（`docs/README.md`）加了一行，
所以这一页可达、也过得了孤岛检查。落地页回到了 50 KiB 告警线以下，离 80 KiB 硬上限还有约 40 KB 余量。
中文 README 仍是真翻译：搬走的是原本就存在的译文，两侧也保持一致性检查所比较的段落形状。
