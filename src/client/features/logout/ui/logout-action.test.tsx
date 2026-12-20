// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { SettingsLogoutAction } from "./logout-action.tsx";

// React 18 的 act() 需要显式声明测试环境（否则只警告不生效）。
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** 渲染组件到独立容器（jsdom），返回 root 供卸载。 */
async function renderElement(
  element: ReturnType<typeof createElement>,
): Promise<{ root: Root; container: HTMLDivElement }> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(element);
    await Promise.resolve();
  });
  return { root, container };
}

function enT(): () => string {
  return () => "Sign out of auth-gate";
}

/**
 * 组件是纯展示的提交按钮：渲染门（已登录 / 未登录）由「账号安全」页持有，见
 * `account-section.logout.test.tsx`。这里只钉按钮本身的形与文案。
 */
describe("SettingsLogoutAction", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("renders a prominent logout CTA (post form + 16px icon + en text)", async () => {
    const { root, container } = await renderElement(
      createElement(SettingsLogoutAction, { t: enT() }),
    );
    const form = container.querySelector("form");
    expect(form).not.toBeNull();
    expect(form?.getAttribute("action")).toBe("/auth/logout?next=/");
    expect(form?.getAttribute("method")).toBe("post");
    const button = container.querySelector("button");
    expect(button?.getAttribute("aria-label")).toBe("Sign out of auth-gate");
    expect(button?.getAttribute("title")).toBe("Sign out of auth-gate");
    expect(button?.querySelector("svg")).not.toBeNull();
    expect(button?.textContent).toContain("Sign out of auth-gate");
    root.unmount();
    container.remove();
  });

  it("shows the zh label when the injected t translates logout to 退出 auth-gate 登录", async () => {
    const zh = () => "退出 auth-gate 登录";
    const { root, container } = await renderElement(createElement(SettingsLogoutAction, { t: zh }));
    const button = container.querySelector("button");
    expect(button?.getAttribute("aria-label")).toBe("退出 auth-gate 登录");
    expect(button?.textContent).toContain("退出 auth-gate 登录");
    root.unmount();
    container.remove();
  });

  it("falls back to the en label when no translate is injected", async () => {
    const { root, container } = await renderElement(createElement(SettingsLogoutAction, {}));
    expect(container.querySelector("button")?.textContent).toContain("Sign out of auth-gate");
    root.unmount();
    container.remove();
  });

  it("brightens the CTA on hover and clears the filter on leave", async () => {
    const { root, container } = await renderElement(
      createElement(SettingsLogoutAction, { t: enT() }),
    );
    const button = container.querySelector("button")!;
    expect(button.style.filter).toBe("");
    act(() => {
      button.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    });
    expect(button.style.filter).toBe("brightness(1.08)");
    act(() => {
      button.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
    });
    expect(button.style.filter).toBe("");
    root.unmount();
    container.remove();
  });
});
