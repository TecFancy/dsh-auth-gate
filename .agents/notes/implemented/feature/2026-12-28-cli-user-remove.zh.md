# Agent Note: CLI user removal, and why it stays CLI-only

Status: implemented

[English](2026-12-28-cli-user-remove.md) | 中文

## Problem

`users.yaml` 里的账号可以禁用、重新启用、降权和重置口令，但没有删除整条记录的命令。运维想删掉一个
账号（例如离职同事或退役测试号）只能手改 YAML 或调用内部 helper，而这恰恰应该是挂在一条有测试、
有锁的命令后面的破坏性操作。与此同时，插件文档早就承诺「从 `users.yaml` 删除的用户会在下一轮扫描
失去全部会话」，也就是说删除的运行时一侧早已支持，缺的只是运维入口。

## Decision

新增 `dsh-auth user remove <name> [--file <path>]`。它通过 `mutateUsersFile` 删除整条账号记录
（密码哈希、TOTP 密钥、passkey handle 与通行密钥），因此继承文件锁、CAS 重试、`.bak` 滚动备份和
0600 权限。该命令拒绝删出空表、删掉最后一位活跃管理员、最后启用用户或最后一位启用 passkey 持有者；
这些检查在锁内按最新快照执行。用户不存在时报 `user <name> not found`。不合法参数（未知 flag、多余
位置参数、重复 `--file`）打印 usage，不会被静默忽略。

Web 管理面按 D25 的决定维持「列表 + 重置」。删除账号不是角色变更，而是不可逆地移除另一个用户的
登录因子；需要它的人本来就持有本机运维权限，加一条远程删除意味着为很少的收益新增一个带 CSRF、
再认证、审计的 HTTP 提权面。CLI 会像 `user passwd` 一样打印扫描提示：旧会话在插件的下一轮扫描时
吊销，`revokeSweepMs: 0` 会关闭该扫描。

## Alternatives considered

- **Web 删除按钮 + `POST /auth/users/remove`。** 拒绝：相比 CLI 收益很小，却要新增一套更大的权限面
  （新鲜再认证、CSRF、审计、二阶段确认），而 D25 明确把管理面固定为列表和重置。
- **接受任意数量的 `--file` 或未知 flag。** 拒绝：删除不可逆，静默忽略写错的 flag 是错误默认值。
- **把保护放进 `users.yaml` / `mutateUsersFile`。** 存储层不变量已经拒绝移除最后一位活跃管理员；
  空表、最后启用用户、最后 passkey 持有者这三项保护是删除特有的（改名和禁用也走同一个 mutator），
  因此放在删除路径里。

## Consequences

删除最后一条记录永远不会重新打开首次引导窗口；不执行删除命令不会改变既有 `disable`/`enable`
路径。随包发布的 `dsh-auth-gate-config` 技能、README、`security.md` §6 和本笔记记录这套语义；
会话吊销文档里「内部 `token` subject 按名字豁免」的旧说法已按实际孤儿扫描行为修正。
