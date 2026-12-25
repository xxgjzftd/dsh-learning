import { useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { InfoIcon } from './icons';

/**
 * 说明图标与弹出面板。
 *
 * 触发按钮只显示 icon，说明内容始终保留在 DOM 中，关闭时通过 `hidden` 移出可访问性树与
 * 视觉布局。打开后焦点进入面板，便于键盘与读屏用户直接阅读；点击触发按钮、点击外部或按
 * Escape 均可关闭，Escape 关闭后焦点回到触发按钮。面板在同一时间只由自身开关控制，不改变
 * 页面状态。
 */
export function InfoTip({
  label,
  title,
  align = 'start',
  placement = 'below',
  className,
  triggerClassName,
  panelClassName,
  triggerTestId,
  panelTestId,
  children,
}: {
  /** 触发按钮的可访问名称。 */
  label: string;
  /** 弹层标题与可访问名称，默认使用 `label`。 */
  title?: string;
  /** 弹层靠触发按钮左侧或右侧对齐。 */
  align?: 'start' | 'end';
  /** 弹层在触发按钮下方或上方显示。 */
  placement?: 'below' | 'above';
  className?: string;
  triggerClassName?: string;
  panelClassName?: string;
  triggerTestId?: string;
  panelTestId?: string;
  children: ReactNode;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    panelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') {
        return;
      }
      // 模态弹窗与行内重命名输入拥有自己的 Escape 语义，说明面板不抢占。
      if (
        document.querySelector(
          '[data-testid="import-dialog"], [data-testid="delete-topic-confirm"]',
        ) !== null
      ) {
        return;
      }
      if (
        event.target instanceof Element &&
        event.target.closest('[data-testid="rename-topic-input"]') !== null
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    };
    const onPointerDown = (event: MouseEvent | TouchEvent): void => {
      const root = rootRef.current;
      if (root !== null && event.target instanceof Node && root.contains(event.target)) {
        return;
      }
      if (document.activeElement instanceof HTMLElement && root?.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('mousedown', onPointerDown, true);
    document.addEventListener('touchstart', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('mousedown', onPointerDown, true);
      document.removeEventListener('touchstart', onPointerDown, true);
    };
  }, [open]);

  const rootClasses = ['dsh-learning-infotip', className]
    .filter((value) => value !== undefined && value.length > 0)
    .join(' ');
  const triggerClasses = ['dsh-learning-infotip-trigger', triggerClassName]
    .filter((value) => value !== undefined && value.length > 0)
    .join(' ');
  const panelClasses = [
    'dsh-learning-infotip-panel',
    align === 'end' ? 'dsh-learning-infotip-panel-end' : '',
    placement === 'above' ? 'dsh-learning-infotip-panel-above' : '',
    panelClassName ?? '',
  ]
    .filter((value) => value.length > 0)
    .join(' ');

  return (
    <div ref={rootRef} className={rootClasses}>
      <button
        ref={triggerRef}
        type="button"
        className={triggerClasses}
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        data-testid={triggerTestId}
        onClick={() => {
          if (open) {
            setOpen(false);
            triggerRef.current?.focus();
            return;
          }
          setOpen(true);
        }}
      >
        <InfoIcon />
      </button>
      <div
        ref={panelRef}
        id={panelId}
        role="dialog"
        aria-label={title ?? label}
        className={panelClasses}
        hidden={!open}
        tabIndex={-1}
        data-testid={panelTestId}
      >
        {children}
      </div>
    </div>
  );
}

export default InfoTip;
