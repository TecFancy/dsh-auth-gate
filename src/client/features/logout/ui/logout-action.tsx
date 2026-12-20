import { useState, type CSSProperties } from "react";
import { LOGOUT_URL } from "../../../shared/api/index.ts";
import { LOGOUT_KEY } from "../../../shared/i18n/index.ts";

/** 登出目标：POST-only（M22：next 仅从 query 取，校验回落 /）。 */
const LOGOUT_TARGET = LOGOUT_URL;

/**
 * 登出图标：16px 按钮图标（viewBox 24 不变，只设 width/height 16）。
 * 沿用原 32px 圆形按钮的同一个 SVG（方框 + 箭头）。
 */
function renderLogoutIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={16}
      height={16}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

/**
 * 设置面板内醒目的登出 CTA：错误强调色（危险动作语义）填充按钮 +
 * 反色标签 `--dsw-alias-label-primary-inverted`，面板内水平居中（账户页底部）。
 */
const CTA_STYLE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  padding: "10px 24px",
  borderRadius: 12,
  border: "1px solid var(--dsw-alias-state-error-primary)",
  background: "var(--dsw-alias-state-error-primary)",
  color: "var(--dsw-alias-label-primary-inverted)",
  fontFamily: "inherit",
  fontSize: 14,
  fontWeight: 500,
  lineHeight: "22px",
  cursor: "pointer",
};

/** hover 态轻微提亮（随主题自适应，不硬编码色值）。 */
const CTA_HOVER_FILTER = "brightness(1.08)";

/** 面板内水平居中容器（账户页最后一个操作块）。 */
const CTA_WRAP_STYLE: CSSProperties = {
  display: "flex",
  justifyContent: "center",
  padding: "20px 0 4px",
};

const formStyle: CSSProperties = {
  display: "contents",
};

/** 账户页注入的 translate 形（本插件 `auth` 词典的 `logout` 键）。 */
export type LogoutTranslate = (key: string, params?: Record<string, unknown>) => string;

/** 设置面板「账号安全」页底部的登出按钮组件。 */
export interface SettingsLogoutActionProps {
  /** 账户页透传的本地化 translate；缺席时英文兜底（不显示键名）。 */
  t?: LogoutTranslate;
}

/**
 * 登出提交按钮：原生 form POST（零 JS 依赖）+ 16px 方块图标 + 本地化文字。
 * 由「账号安全」页（`settings.section`）在版本页脚之前渲染成页面最后一个操作块；
 * 不再作为 `settings.general.item` 设置行注册（0.3 的分组布局会把它夹在
 * 「常规」卡片里，见 `src/client/index.tsx` 的注释）。
 * 水平居中、醒目；文案随界面语言在「退出 auth-gate 登录」/ "Sign out of auth-gate" 间切换，
 * 明确它不撤销同一浏览器里独立的 DSH 原生登录。
 *
 * **渲染门由页面持有**：账户页只在已登录内容里渲染它。组件本身不探 `/auth/status`：
 * 多一个订阅会在页面加载后补发第二次探针（C9），而这里没有「自己决定是否出现」的需求。
 */
export function SettingsLogoutAction({ t }: SettingsLogoutActionProps) {
  const [hovered, setHovered] = useState(false);
  const label = typeof t === "function" ? t(LOGOUT_KEY) : "Sign out of auth-gate";
  return (
    <form method="post" action={LOGOUT_TARGET} style={formStyle}>
      <div style={CTA_WRAP_STYLE}>
        <button
          type="submit"
          aria-label={label}
          title={label}
          style={{
            ...CTA_STYLE,
            filter: hovered ? CTA_HOVER_FILTER : undefined,
          }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
        >
          {renderLogoutIcon()}
          {label}
        </button>
      </div>
    </form>
  );
}
