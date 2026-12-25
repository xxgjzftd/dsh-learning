import type { ReactElement } from 'react';

/**
 * 学习视图的内联图标。
 *
 * 图标只承担装饰，统一 `aria-hidden`，颜色继承 `currentColor`，不引入外部资源。
 */

interface IconProps {
  className?: string;
}

/** 品牌标记：自绘的追问树分叉图形。 */
export function BrandMark({ className }: IconProps): ReactElement {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M12 6.2v3.1c0 2.3-3.7 2.4-3.7 4.8v1.7M12 9.3c0 2.3 3.7 2.4 3.7 4.8v1.7"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="12" cy="4.2" r="1.75" fill="currentColor" />
      <circle cx="8.3" cy="17.9" r="1.75" fill="currentColor" />
      <circle cx="15.7" cy="17.9" r="1.75" fill="currentColor" />
    </svg>
  );
}

/** 刷新图标。 */
export function RefreshIcon({ className }: IconProps): ReactElement {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      width="15"
      height="15"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M15.4 8.2A5.8 5.8 0 1 0 15.9 12"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M15.7 4.3v4h-4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 目录图标。 */
export function MenuIcon({ className }: IconProps): ReactElement {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      width="16"
      height="16"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3.5 5.5h13M3.5 10h13M3.5 14.5h8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** 关闭图标。 */
export function CloseIcon({ className }: IconProps): ReactElement {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      width="16"
      height="16"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="m5 5 10 10M15 5 5 15"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** 向右箭头。 */
export function ArrowRightIcon({ className }: IconProps): ReactElement {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      width="15"
      height="15"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M4 10h12M11 5l5 5-5 5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 学习总览图标。 */
export function HomeIcon({ className }: IconProps): ReactElement {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      width="15"
      height="15"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3.4 9.3 10 3.9l6.6 5.4v6.2a.9.9 0 0 1-.9.9h-3.6v-4.5H7.9v4.5H4.3a.9.9 0 0 1-.9-.9V9.3Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
