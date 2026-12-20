/** 会话层软接：storageDomain 缺失或打开失败时保持守卫挂载与 fail-closed。 */
import type { Context } from "@deepseek-ai/cordis";
import { SessionStore } from "./host/entities/session/index.js";
export interface SessionDomainLog {
    error(message: unknown): void;
    info(message: unknown): void;
}
/**
 * 会话层软接（M1 逻辑不变）：storageDomain 缺失 → error 日志后守卫照常挂载；
 * 存在 → effect 内 open domain，就绪后把 SessionStore 挂到 auth.sessions，再通知 `onReady`
 * （首次引导的启动清扫要等这一刻）。
 *
 * 异步就绪与释放的竞态由 `closed` 旗标收口：释放之后解析出来的 domain 只关闭、不发布
 * （`auth.sessions` 不再被赋值、`onReady` 不再触发）。成功路径本身也可能抛错（`table()`
 * 或 `SessionStore` 构造），此时同样只记 error、不发布：失败必须让操作员看见，且守卫
 * 保持挂载（fail-closed：没有会话存储 = 会话通道拒绝，而不是放行）。
 */
export declare function mountSessionDomain(ctx: Context, auth: {
    sessions: SessionStore | undefined;
}, log: SessionDomainLog, onReady?: (store: SessionStore) => void): (() => () => Promise<void>) | undefined;
