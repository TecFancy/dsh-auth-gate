/** 会话层软接：storageDomain 缺失或打开失败时保持守卫挂载与 fail-closed。 */
import type { Context } from "@deepseek-ai/cordis";
import { sessionDomainSpec, SessionStore } from "./host/entities/session/index.js";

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
export function mountSessionDomain(
  ctx: Context,
  auth: { sessions: SessionStore | undefined },
  log: SessionDomainLog,
  onReady?: (store: SessionStore) => void,
): (() => () => Promise<void>) | undefined {
  const storageDomain = ctx.get("storageDomain");
  if (storageDomain === undefined) {
    log.error(
      "storage-domain is unavailable: session persistence is disabled (guards stay mounted)",
    );
    return undefined;
  }
  return () => {
    let closed = false;
    let published: SessionStore | undefined;
    const opening = storageDomain.open(sessionDomainSpec);
    const ready = opening.then(
      (domain) => {
        if (closed) {
          void Promise.resolve(domain.close()).catch(() => undefined);
          return;
        }
        try {
          const store = new SessionStore(domain.table("sessions"));
          published = store;
          auth.sessions = store;
          onReady?.(store);
          log.info("session domain opened: dsh_auth_sessions");
        } catch (error) {
          log.error(
            `session domain setup failed: ${reasonOf(error)} (every session-gated request is denied)`,
          );
          void Promise.resolve(domain.close()).catch(() => undefined);
        }
      },
      (error: unknown) => {
        log.error(
          `session domain open failed: ${reasonOf(error)} (every session-gated request is denied until the plugin restarts)`,
        );
      },
    );
    return async () => {
      closed = true;
      await ready.catch(() => undefined);
      // 只清自己发布的 store：插件的下一次 apply 可能已经换了新的。
      if (published !== undefined && auth.sessions === published) auth.sessions = undefined;
      const domain = await opening.catch(() => undefined);
      await domain?.close();
    };
  };
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
