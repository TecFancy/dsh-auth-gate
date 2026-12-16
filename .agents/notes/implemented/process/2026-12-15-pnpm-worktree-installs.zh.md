# Agent Note: Use pnpm for dependency installs

Status: implemented

[English](2026-12-15-pnpm-worktree-installs.md) | 中文

## Problem

每个任务都在独立的 git worktree 里开发，而每个 worktree 之前都要为 498 个包重新执行一次 `npm ci`（约 268 MB 的 `node_modules`）。npm 缓存避免了大部分下载，但每个 worktree 仍然展开自己的一份副本，磁盘占用和安装时间随任务数量增长。

## Decision

仓库在 `packageManager` 里固定 pnpm 11.22.0。`pnpm-workspace.yaml` 保留 `lockfileIncludeTarballUrl: true`、`strictDepBuilds: true`，并且只对 `fsevents` 和 `unrs-resolver` 开放 `allowBuilds`（pnpm 11 用 `allowBuilds` 取代了 `onlyBuiltDependencies`）。`pnpm-lock.yaml` 针对公共 registry 生成并取代 `package-lock.json`；`scripts/check-lockfile-registry.mjs` 使用现有的 `yaml` 依赖解析它，要求每个包都有 `registry.npmjs.org` 上的 https tarball URL 和 integrity 哈希，并拒绝非 registry 的 importer 来源。CI 和发布流程使用 pnpm 安装并显式指定公共 registry；Release workflow 对仍然带着 `package-lock.json` 的手工派发旧 tag 回退到 npm。钩子使用 `pnpm exec` 和 `pnpm run`，门禁注册表的接线和 `verify` 链同样调用 pnpm。

`npm publish`、OIDC Trusted Publishing 流程、`npm pack`、`npm view`，以及 npm 和 pnpm 两种消费者安装模拟都继续留在 npm 上。`prepack` 保持 `npm run build`，这样由 npm 驱动的打包不要求环境里有 pnpm。工作空间任务脚本在存在 `pnpm-lock.yaml` 时已经优先执行 `pnpm install`。

## Alternatives considered

**继续留在 npm。** 这样不用更换包管理器，但每个 worktree 仍然保留完整的 `node_modules`；共享缓存只减少下载，不减少重复展开。

**用软链接或硬链接副本在多个 worktree 之间共享一份 `node_modules`。** 拒绝：不同分支可能带着不同的锁文件，而包管理器和生命周期脚本会原地改写或删除条目，worktree 之间会互相破坏。

**沿用 pnpm 10 的构建配置（`onlyBuiltDependencies`）。** 拒绝：pnpm 11 移除了这个配置，等价的白名单配置是 `allowBuilds`。

**依赖 pnpm 默认不记录 tarball URL 的锁文件。** 对这个仓库拒绝：锁文件 registry 门禁将无法证明每个包的来源，因此保留 `lockfileIncludeTarballUrl`。

## Consequences

每个新的 worktree 仍然要创建自己的 `node_modules` 链接和元数据，但当 store 和 worktree 共享文件系统时，包文件可以从全局 store hardlink 过来；这里 store 和 worktree 处在同一个 ext4 卷上。真正的安装收益仍取决于 store 是否已经预热，验收时要实测而不是假设。贡献者需要 pnpm 11.22.0，非登录 shell 的 `PATH` 也必须能找到 pnpm。锁文件 registry 门禁现在报告的是声明的来源，不是本地安装实际走过的网络路径。pnpm 11 更严格的布局可能暴露未声明的依赖；正确的修法是补上声明，而不是全局提升。Release workflow 为旧 tag 保留条件 npm 路径，因此在这些旧 tag 不再需要重新发布之前，安装和构建步骤都多一个分支。
