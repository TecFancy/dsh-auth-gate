import type { PasskeyFlags } from "./host/features/passkey/index.js";

/**
 * `--file <path>` 参数：缺省时返回默认 `users.yaml` 路径；`--file` 后无值返回 undefined（usage 错误）。
 * 默认路径由调用方传入，避免本模块依赖 user entity。
 */
export function pickFile(argv: string[], defaultFile: string): string | undefined {
  const at = argv.indexOf("--file");
  if (at === -1) return defaultFile;
  const value = argv[at + 1];
  if (value === undefined || value.startsWith("--")) return undefined;
  return value;
}

/**
 * 位置参数：剥离 boolean flag、`--file <path>` 与 `--id <prefix>` 的值（缺值由各自入口报 usage）。
 * `--id` 的值必须一并跳过，否则 `passkey rm --id <prefix> <name>` 会把前缀当成用户名。
 */
export function positionals(argv: string[]): string[] {
  const args: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index] ?? "";
    if (token === "--file" || token === "--id") index += 1;
    else if (!token.startsWith("--")) args.push(token);
  }
  return args;
}

/**
 * passkey flags：`--id <prefix>` 的值与 `--all` / `--force` 布尔（值已在 positionals 里一并剔除）。
 * `--force` 是删掉最后一把的显式确认（passkey-only 下删光等于锁死账号）。
 */
export function passkeyFlags(argv: string[]): PasskeyFlags {
  const at = argv.indexOf("--id");
  const value = at === -1 ? undefined : argv[at + 1];
  const id = value === undefined || value.startsWith("--") ? undefined : value;
  return {
    ...(id === undefined ? {} : { id }),
    all: argv.includes("--all"),
    force: argv.includes("--force"),
  };
}
