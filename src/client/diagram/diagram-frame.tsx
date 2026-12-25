import { useId, type ReactElement } from 'react';
import { describeDiagram, type DiagramSpec } from '../../shared/diagram';
import type { DiagramFocus, DiagramRecord } from '../../shared/types';
import { ComparisonTable } from './comparison-table';
import { DiagramErrorBoundary } from './error-boundary';
import { GraphDiagram } from './graph-diagram';
import { SequenceDiagram } from './sequence-diagram';

/**
 * `DiagramFrame` 的属性。
 *
 * `expanded` 与 `onToggle` 构成受控折叠状态。`nodeQuestion` 提供时显示所属节点；
 * `onOpenNode` 提供时显示打开所属节点的按钮。
 * 折叠只改变视图，不修改图示记录，也不影响原回答。
 */
export interface DiagramFrameProps {
  /** 要显示的图示记录。 */
  diagram: DiagramRecord;
  /** 所属节点的当前问题，用于标注图示归属；省略时不显示归属行。 */
  nodeQuestion?: string;
  /** 是否展开图形、来源与文字替代。 */
  expanded: boolean;
  /** 点击折叠或展开按钮时调用。 */
  onToggle: () => void;
  /** 打开图示所属节点。省略时不显示入口。 */
  onOpenNode?: () => void;
}

function safeLabel(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : fallback;
}

function describeSafely(spec: DiagramSpec | undefined): string {
  try {
    if (spec !== undefined) {
      return describeDiagram(spec);
    }
  } catch {
    // 规格字段异常时退回到最小文字替代。
  }
  const title = safeLabel(spec?.title, '图示');
  const description = typeof spec?.description === 'string' ? spec.description : '';
  return description.trim().length > 0 ? `${title}\n${description}` : title;
}

function DiagramVisual({ spec }: { spec: DiagramSpec }): ReactElement {
  switch (spec.kind) {
    case 'comparison':
      return <ComparisonTable spec={spec} />;
    case 'flow':
    case 'state_machine':
    case 'concept_map':
      return <GraphDiagram spec={spec} />;
    case 'sequence':
      return <SequenceDiagram spec={spec} />;
    default: {
      const unexpected = spec as never;
      throw new Error(`不支持的图示类型：${String((unexpected as { kind?: unknown }).kind)}`);
    }
  }
}

function DiagramOwner({
  nodeQuestion,
  onOpenNode,
}: {
  nodeQuestion: string;
  onOpenNode?: () => void;
}): ReactElement {
  return (
    <div className="dsh-learning-diagram-owner">
      <span className="dsh-learning-diagram-owner-label">所属节点</span>
      <span className="dsh-learning-diagram-owner-question">{nodeQuestion}</span>
      {onOpenNode === undefined ? null : (
        <button type="button" className="dsh-learning-diagram-owner-button" onClick={onOpenNode}>
          打开所属节点
        </button>
      )}
    </div>
  );
}

function DiagramFocusBlock({ focus }: { focus: DiagramFocus }): ReactElement {
  return (
    <div className="dsh-learning-diagram-focus">
      <h4 className="dsh-learning-diagram-section-title">图示焦点</h4>
      {focus.contextBefore === undefined ? null : (
        <p className="dsh-learning-diagram-context">{focus.contextBefore}</p>
      )}
      <blockquote className="dsh-learning-diagram-quote">{focus.quote}</blockquote>
      {focus.contextAfter === undefined ? null : (
        <p className="dsh-learning-diagram-context">{focus.contextAfter}</p>
      )}
    </div>
  );
}

function DiagramSources({ quotes }: { quotes: readonly string[] }): ReactElement {
  return (
    <div className="dsh-learning-diagram-sources">
      <h4 className="dsh-learning-diagram-section-title">图示依据</h4>
      <ul className="dsh-learning-diagram-source-list">
        {quotes.map((quote, index) => (
          <li key={index} className="dsh-learning-diagram-source">
            <blockquote className="dsh-learning-diagram-quote">{quote}</blockquote>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DiagramAlternative({ text }: { text: string }): ReactElement {
  return (
    <details className="dsh-learning-diagram-alt">
      <summary className="dsh-learning-diagram-alt-summary">文字替代</summary>
      <p className="dsh-learning-diagram-alt-text">{text}</p>
    </details>
  );
}

function DiagramBodyFallback({ spec }: { spec: DiagramSpec }): ReactElement {
  return (
    <div className="dsh-learning-diagram-fallback" role="group" aria-label="图示文字替代">
      <p className="dsh-learning-diagram-fallback-note">图示无法绘制，以下为文字替代。</p>
      <p className="dsh-learning-diagram-alt-text">{describeSafely(spec)}</p>
    </div>
  );
}

function DiagramFrameFallback({
  diagram,
  nodeQuestion,
  onOpenNode,
}: DiagramFrameProps): ReactElement {
  const titleId = useId();
  const spec = diagram?.spec;
  const title = safeLabel(spec?.title, '图示');
  const description = typeof spec?.description === 'string' ? spec.description : '';
  const alternative = describeSafely(spec);
  return (
    <section
      className="dsh-learning-diagram dsh-learning-diagram-fallback"
      aria-labelledby={titleId}
      data-diagram-state="fallback"
    >
      <div className="dsh-learning-diagram-header">
        <div className="dsh-learning-diagram-heading">
          <h3 id={titleId} className="dsh-learning-diagram-title">
            {title}
          </h3>
          {description.length > 0 ? (
            <p className="dsh-learning-diagram-description">{description}</p>
          ) : null}
        </div>
      </div>
      {typeof nodeQuestion === 'string' && nodeQuestion.length > 0 ? (
        <DiagramOwner nodeQuestion={nodeQuestion} onOpenNode={onOpenNode} />
      ) : null}
      <div className="dsh-learning-diagram-body">
        <p className="dsh-learning-diagram-fallback-note">图示无法绘制，以下为文字替代。</p>
        <p className="dsh-learning-diagram-alt-text">{alternative}</p>
      </div>
    </section>
  );
}

function DiagramFrameContent({
  diagram,
  nodeQuestion,
  expanded,
  onToggle,
  onOpenNode,
}: DiagramFrameProps): ReactElement {
  const titleId = useId();
  const descriptionId = useId();
  const bodyId = useId();
  const spec = diagram.spec;
  const alternative = describeDiagram(spec);

  return (
    <section
      className="dsh-learning-diagram"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      data-diagram-id={diagram.id}
      data-diagram-kind={spec.kind}
    >
      <div className="dsh-learning-diagram-header">
        <div className="dsh-learning-diagram-heading">
          <h3 id={titleId} className="dsh-learning-diagram-title">
            {spec.title}
          </h3>
          <p id={descriptionId} className="dsh-learning-diagram-description">
            {spec.description}
          </p>
        </div>
        <button
          type="button"
          className="dsh-learning-diagram-toggle"
          aria-expanded={expanded}
          aria-controls={expanded ? bodyId : undefined}
          onClick={onToggle}
        >
          {expanded ? '折叠图示' : '展开图示'}
        </button>
      </div>

      {nodeQuestion !== undefined && nodeQuestion.length > 0 ? (
        <DiagramOwner nodeQuestion={nodeQuestion} onOpenNode={onOpenNode} />
      ) : null}

      {expanded ? (
        <div id={bodyId} className="dsh-learning-diagram-body">
          <DiagramErrorBoundary
            key={`${diagram.id}:${spec.kind}:visual`}
            fallback={<DiagramBodyFallback spec={spec} />}
          >
            <div
              className="dsh-learning-diagram-scroll"
              role="region"
              aria-label={`${spec.title}（可横向滚动）`}
              tabIndex={0}
            >
              <DiagramVisual spec={spec} />
            </div>
          </DiagramErrorBoundary>
          {diagram.focus === null ? null : <DiagramFocusBlock focus={diagram.focus} />}
          <DiagramSources quotes={spec.sourceQuotes} />
          <DiagramAlternative text={alternative} />
        </div>
      ) : null}
    </section>
  );
}

/**
 * 图示框架。
 *
 * 统一显示标题、说明、所属节点、折叠控制、图形、图示焦点、来源引文与结构化文字替代。
 * 正常节点视图、复述结果与复习反馈共用本组件。复习提交前与盲测不得挂载。渲染异常时由
 * 局部错误边界回退为文字替代，不删除记录，也不隐藏原回答。布局不读取 DOM。
 */
export function DiagramFrame(props: DiagramFrameProps): ReactElement {
  const resetKey = `${props.diagram?.id ?? ''}:${props.diagram?.spec?.kind ?? ''}`;
  return (
    <DiagramErrorBoundary key={resetKey} fallback={<DiagramFrameFallback {...props} />}>
      <DiagramFrameContent {...props} />
    </DiagramErrorBoundary>
  );
}
