import { Component, type ReactNode } from 'react';

/** 图示错误边界的属性。 */
export interface DiagramErrorBoundaryProps {
  children: ReactNode;
  /** 子内容渲染失败时显示的回退内容。 */
  fallback: ReactNode;
}

interface DiagramErrorBoundaryState {
  failed: boolean;
}

/**
 * 图示局部错误边界。
 *
 * 渲染异常时只替换边界内的图示内容，不修改学习数据，也不影响原回答与其他界面。回退内容
 * 由调用方提供，必须只含标题、说明、文字替代等静态文本。
 */
export class DiagramErrorBoundary extends Component<
  DiagramErrorBoundaryProps,
  DiagramErrorBoundaryState
> {
  state: DiagramErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): DiagramErrorBoundaryState {
    return { failed: true };
  }

  render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
