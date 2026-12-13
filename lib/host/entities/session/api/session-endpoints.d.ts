import type { IncomingMessage, ServerResponse } from "node:http";
import type { AuthMode } from "../../../shared/protocol/index.js";
import type { UsersLoadResult } from "../../user/@x/session.js";
import { type SessionStore } from "../model/session-store.js";
/**
 * token 与 password 两个认证面共用的端点件的会话半边（D29：`entities/session` 的 `api` 段）。
 *
 * logout / status 依赖 `SessionStore`、`buildSetCookie`、`Session` 与 `UsersLoadResult`，
 * 故归会话实体；与会话无关的纯 HTTP 小件在 `shared/http`（`endpoints.ts`）。
 *
 * 两个认证面的 deps 结构上都满足 `AuthHttpDeps`：这里只声明本模块真实需要的字段，
 * 不依赖任何一方的完整 deps 形状，也不 import 任何 features/ slice。
 */
export interface AuthHttpDeps {
    /** 会话访问器（M16：domain 异步就绪，端点内每次现取；undefined = 会话通道不可用）。 */
    readonly sessions: () => SessionStore | undefined;
    readonly cookieName: string;
    readonly cookieSecure: boolean;
    /** @deprecated `logoutOrder` 已退役（退出按钮在「账号安全」页底部）；仅为旧 client 回显。 */
    readonly logoutOrder: number;
    /**
     * passkey 登录是否对本实例启用（配置透传）：恒写进 `/auth/status`，缺省 `false`。
     * 只表示实例能力，不表示「当前用户是否已注册通行密钥」。
     */
    readonly passkeyEnabled?: boolean | undefined;
    /**
     * 口令登录是否被策略关闭（`passkey: "required"`）：恒写进 `/auth/status`，缺省 `false`。
     * 与 `passkeyEnabled` 正交 - WebAuthn 配置写坏时前者仍是 `true`。
     */
    readonly passwordLoginDisabled?: boolean | undefined;
    /**
     * 实例认证模式（`mode` 配置）：已知才写进 `/auth/status`，缺省不写该键（客户端视为"不知道"）。
     * 客户端只用它决定设置页页脚的受众，不参与任何授权判定（授权每次现读 users.yaml）。
     */
    readonly mode?: AuthMode | undefined;
    /**
     * 本包版本号（运行中进程的 `package.json`，见 `shared/lib/version.ts`）：非空才写进
     * `/auth/status`。与身份无关，未认证响应同样带它（报障时先问版本）。
     */
    readonly version?: string | undefined;
    /**
     * P2：`/auth/status` 的「关于我」字段来源（password 模式注入；token 模式缺省）。
     * 缺省 = 不追加身份字段（加法兼容）。
     */
    readonly loadUsers?: (() => Promise<UsersLoadResult>) | undefined;
    readonly logger: {
        info(message: unknown): void;
        error?(message: unknown): void;
    };
}
/** POST /auth/logout 路由入口：非 POST 405，其余交给 logout。 */
export declare function handleLogout(deps: AuthHttpDeps, req: IncomingMessage, res: ServerResponse): void | Promise<void>;
/**
 * GET /auth/status：只认 cookie（M5，Bearer 不参与）。
 *
 * P2 起在 password 模式追加「关于我」字段（§1）：`name`/`role`/`disabled`/`totpEnabled`/
 * `mustChangePassword`/`sessionKind`。三条硬边界：
 * 1. **只含关于我**：绝不出现他人的任何记录（面板身份判断只依赖这些字段）。
 * 2. **键集合相等**：未认证 / subject 已不在 users.yaml / users 不可读 -> 只有基础字段
 *    （`authenticated`/`logoutOrder`/`passkeyEnabled`），不出现 `role: null` 之类的占位
 *    （不泄漏用户是否存在）。
 * 3. 授权判定不读这里：管理端点每请求现读 users.yaml，禁止信 status 或会话快照。
 */
export declare function handleStatus(deps: AuthHttpDeps, req: IncomingMessage, res: ServerResponse): void | Promise<void>;
