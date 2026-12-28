export interface UserRemoveIo {
    out(line: string): void;
    err(line: string): void;
}
/** `user remove <name> [--file <path>]`；校验在 `Positionals` 之后、写盘之前。 */
export declare function removeUser(argv: string[], defaultFile: string, io: UserRemoveIo): Promise<number>;
