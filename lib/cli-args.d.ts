import type { PasskeyFlags } from "./host/features/passkey/index.js";
/**
 * `--file <path>` 参数：缺省时返回默认 `users.yaml` 路径；`--file` 后无值返回 undefined（usage 错误）。
 * 默认路径由调用方传入，避免本模块依赖 user entity。
 */
export declare function pickFile(argv: string[], defaultFile: string): string | undefined;
/**
 * 位置参数：剥离 boolean flag、`--file <path>` 与 `--id <prefix>` 的值（缺值由各自入口报 usage）。
 * `--id` 的值必须一并跳过，否则 `passkey rm --id <prefix> <name>` 会把前缀当成用户名。
 */
export declare function positionals(argv: string[]): string[];
/**
 * passkey flags：`--id <prefix>` 的值与 `--all` / `--force` 布尔（值已在 positionals 里一并剔除）。
 * `--force` 是删掉最后一把的显式确认（passkey-only 下删光等于锁死账号）。
 */
export declare function passkeyFlags(argv: string[]): PasskeyFlags;
