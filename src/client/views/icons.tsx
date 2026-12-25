import type { ReactElement } from 'react';

/**
 * 学习视图的内联图标。
 *
 * 图标只承担装饰，统一 `aria-hidden`，颜色继承 `currentColor`，不引入外部资源。
 */

interface IconProps {
  className?: string;
}

/** 说明图标：圆圈内的 i。 */
export function InfoIcon({ className }: IconProps): ReactElement {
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
      <circle cx="10" cy="10" r="7.4" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M10 9.1v4.2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="10" cy="6.5" r="0.95" fill="currentColor" />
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

/** 向上箭头：发送根问题。 */
export function ArrowUpIcon({ className }: IconProps): ReactElement {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M8 13V3.4M3.7 7.7 8 3.4l4.3 4.3"
        stroke="currentColor"
        strokeWidth="1.7"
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

/** 分类标签图标。 */
export function TagIcon({ className }: IconProps): ReactElement {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      width="12"
      height="12"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M3.4 10.6V4.4a.9.9 0 0 1 .9-.9h6.2l6.1 6.1a1 1 0 0 1 0 1.4l-4.7 4.7a1 1 0 0 1-1.4 0l-6.1-6.1Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="7" cy="7" r="1" fill="currentColor" />
    </svg>
  );
}

/** 向下箭头：展开或关闭分类菜单。 */
export function ChevronDownIcon({ className }: IconProps): ReactElement {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      width="11"
      height="11"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="m5.2 7.8 4.8 4.6 4.8-4.6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 向右箭头：目录入口与可进入的行。 */
export function ChevronRightIcon({ className }: IconProps): ReactElement {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      width="13"
      height="13"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="m7.6 4.8 5 5.2-5 5.2"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 向左箭头：返回学习脉络。 */
export function ArrowLeftIcon({ className }: IconProps): ReactElement {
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
        d="M16 10H4M9 5l-5 5 5 5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 学习脉络图标：从一个根问题分出的追问分支。 */
export function ThreadsIcon({ className }: IconProps): ReactElement {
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
      <circle cx="5" cy="10" r="1.8" stroke="currentColor" strokeWidth="1.45" />
      <circle cx="14.8" cy="4.9" r="1.7" stroke="currentColor" strokeWidth="1.45" />
      <circle cx="14.8" cy="15.1" r="1.7" stroke="currentColor" strokeWidth="1.45" />
      <path
        d="M6.9 10h2.3a3 3 0 0 0 3-3V6.6M9.2 10a3 3 0 0 0 3 3h1"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** 未解问题图标：带问号的圆圈。 */
export function UnresolvedIcon({ className }: IconProps): ReactElement {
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
      <circle cx="10" cy="10" r="7.2" stroke="currentColor" strokeWidth="1.45" />
      <path
        d="M7.8 7.7a2.3 2.3 0 1 1 3.5 2c-.8.5-1.3 1-1.3 1.9"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <circle cx="10" cy="14.2" r="0.85" fill="currentColor" />
    </svg>
  );
}

/** 复习图标：时钟。 */
export function ReviewIcon({ className }: IconProps): ReactElement {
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
      <circle cx="10" cy="10" r="7.2" stroke="currentColor" strokeWidth="1.45" />
      <path
        d="M10 5.8v4.4l2.8 1.7"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 盲测图标：遮住的眼睛。 */
export function BlindIcon({ className }: IconProps): ReactElement {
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
        d="M3.3 10s2.4-4.5 6.7-4.5 6.7 4.5 6.7 4.5-2.4 4.5-6.7 4.5S3.3 10 3.3 10Z"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="round"
      />
      <circle cx="10" cy="10" r="2" stroke="currentColor" strokeWidth="1.45" />
      <path
        d="m4.3 4.3 11.4 11.4"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** 盲测记录图标：带回转箭头的时钟。 */
export function BlindRecordIcon({ className }: IconProps): ReactElement {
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
        d="M4.6 7.9A6.2 6.2 0 1 1 5 13"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <path
        d="M4.4 4.3v3.9h3.9M10 7.4v2.9l2.1 1.3"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** 数据图标：圆柱形存储。 */
export function DataIcon({ className }: IconProps): ReactElement {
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
      <ellipse cx="10" cy="5.3" rx="5.4" ry="2.2" stroke="currentColor" strokeWidth="1.45" />
      <path
        d="M4.6 5.3v4.4c0 1.2 2.4 2.2 5.4 2.2s5.4-1 5.4-2.2V5.3M4.6 9.7v4.4c0 1.2 2.4 2.2 5.4 2.2s5.4-1 5.4-2.2V9.7"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** 上传图标：选择 ZIP 文件导入。 */
export function UploadIcon({ className }: IconProps): ReactElement {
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
        d="M10 12.7V3.6M6.2 7.4 10 3.6l3.8 3.8M4 13.7v1.7a1.2 1.2 0 0 0 1.2 1.2h9.6a1.2 1.2 0 0 0 1.2-1.2v-1.7"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
