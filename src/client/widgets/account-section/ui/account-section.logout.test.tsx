// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ACCOUNT_DICT_ZH, formatCopy, LOGOUT_DICT_ZH } from "../../../shared/i18n/index.ts";
import { SettingsAccountSection } from "./account-section.tsx";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

function makeT(dict: Record<string, string>) {
  return (key: string, params?: Record<string, unknown>): string =>
    formatCopy(dict[key] ?? key, params);
}

// 与宿主注入的 `auth` 词典同形：account 分片 + logout 分片。
const zh = makeT({ ...LOGOUT_DICT_ZH, ...ACCOUNT_DICT_ZH });

function jsonResponse(body: unknown): unknown {
  return { ok: true, status: 200, json: () => Promise.resolve(body) };
}

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

/** 已登录的普通用户：身份字段齐，但 role 是 user（不渲染管理块）。 */
const SIGNED_IN = {
  authenticated: true,
  name: "yunfei",
  role: "user",
  disabled: false,
  totpEnabled: false,
  sessionKind: "full",
  mode: "password",
  version: "0.25.1",
};

interface Rendered {
  root: Root;
  container: HTMLDivElement;
}

async function render(): Promise<Rendered> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(createElement(SettingsAccountSection, { t: zh }));
    await flushMicrotasks();
  });
  return { root, container };
}

function cleanup({ root, container }: Rendered): void {
  act(() => root.unmount());
  container.remove();
}

/** 页面里的登出表单（`POST /auth/logout?next=/`）：不是改密表单。 */
function logoutForm(container: HTMLElement): HTMLFormElement | null {
  return container.querySelector<HTMLFormElement>('form[action="/auth/logout?next=/"]');
}

describe("SettingsAccountSection: sign-out CTA", () => {
  it("renders the sign-out form after the content and before the version footer", async () => {
    fetchMock.mockImplementation((input: unknown) => {
      const url = String(input);
      if (url === "/auth/status") return Promise.resolve(jsonResponse(SIGNED_IN));
      return Promise.resolve(jsonResponse({}));
    });
    const rendered = await render();
    const form = logoutForm(rendered.container);
    expect(form).not.toBeNull();
    expect(form?.getAttribute("method")).toBe("post");
    expect(form?.querySelector("button")?.textContent).toContain("退出 auth-gate 登录");
    expect(rendered.container.textContent).toContain("此按钮只退出 auth-gate 登录");
    // 版本页脚仍在最后一格：退出按钮是最后一块**操作**，排在页脚之前。
    const footer = rendered.container.querySelector("footer");
    expect(footer).not.toBeNull();
    const relation = form!.compareDocumentPosition(footer!);
    expect((relation & Node.DOCUMENT_POSITION_FOLLOWING) !== 0).toBe(true);
    cleanup(rendered);
  });

  it("does not render the sign-out form for an unauthenticated visitor", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ authenticated: false }));
    const rendered = await render();
    expect(rendered.container.textContent).toContain("当前浏览器没有有效的 auth-gate 登录会话");
    expect(logoutForm(rendered.container)).toBeNull();
    cleanup(rendered);
  });

  it("does not render the sign-out form when the status probe fails", async () => {
    fetchMock.mockRejectedValue(new Error("network"));
    const rendered = await render();
    expect(logoutForm(rendered.container)).toBeNull();
    cleanup(rendered);
  });
});
