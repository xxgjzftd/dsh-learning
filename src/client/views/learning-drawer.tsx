import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { CloseIcon } from './icons';

/**
 * 学习目录抽屉。
 *
 * 非专注视图共用的右侧滑出浮层。关闭时保留整棵子树，只用 `hidden` 与 `data-open`
 * 从视觉和可访问性树中隐藏，避免测试与无动画环境失去对导航 DOM 的引用。打开后焦点
 * 移到关闭按钮；Escape、遮罩与关闭按钮都会关闭目录并恢复此前焦点。
 */
export function LearningDrawer({
  id,
  open,
  onClose,
  children,
}: {
  id: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}): ReactElement {
  const drawerRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      return;
    }
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (document.querySelector('[data-testid="import-dialog"]') !== null) {
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') {
        return;
      }
      const drawer = drawerRef.current;
      if (drawer === null) {
        return;
      }
      const candidates = Array.from(
        drawer.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], summary, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.closest('[hidden]') === null);
      // 真实浏览器用布局盒过滤不可见元素；jsdom 没有布局时退回全部候选项，
      // 以便焦点陷阱测试仍可验证首尾循环。
      const laidOut = candidates.filter((element) => element.getClientRects().length > 0);
      const focusable = laidOut.length > 0 ? laidOut : candidates;
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first === undefined || last === undefined) {
        return;
      }
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || active === drawer || !drawer.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !drawer.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (previous !== null && previous.isConnected) {
        previous.focus();
      }
    };
  }, [open]);

  return (
    <div
      className="dsh-learning-drawer-layer"
      data-testid="learning-drawer"
      data-open={open ? 'true' : 'false'}
      hidden={!open}
    >
      <div
        className="dsh-learning-drawer-scrim"
        data-testid="drawer-scrim"
        aria-hidden="true"
        onClick={onClose}
      />
      <aside
        ref={drawerRef}
        id={id}
        className="dsh-learning-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="学习目录"
        tabIndex={-1}
      >
        <header className="dsh-learning-drawer-head">
          <h2 className="dsh-learning-drawer-title">目录</h2>
          <button
            ref={closeRef}
            type="button"
            className="dsh-learning-drawer-close"
            aria-label="关闭目录"
            title="关闭目录"
            onClick={onClose}
            data-testid="nav-close"
          >
            <CloseIcon />
          </button>
        </header>
        <div className="dsh-learning-drawer-body">{children}</div>
      </aside>
    </div>
  );
}

export default LearningDrawer;
