import { useId, type ReactElement } from 'react';
import { describeDiagram, type SequenceDiagramSpec } from '../../shared/diagram';
import { layoutSequenceDiagram } from './sequence-layout';
import { textLineBaseline } from './text-layout';

/**
 * 时序图的 SVG 渲染。
 *
 * 参与者列与消息行由 `layoutSequenceDiagram` 确定性排布。消息方向使用箭头、回环形状与
 * 文字标签表达，颜色不是唯一语义。
 */
export function SequenceDiagram({ spec }: { spec: SequenceDiagramSpec }): ReactElement {
  const descriptionId = useId();
  const layout = layoutSequenceDiagram(spec);
  const description = describeDiagram(spec);

  return (
    <svg
      className="dsh-learning-diagram-svg dsh-learning-diagram-svg-sequence"
      role="img"
      aria-label={spec.title}
      aria-describedby={descriptionId}
      width={layout.width}
      height={layout.height}
      viewBox={`${layout.viewBox.x} ${layout.viewBox.y} ${layout.viewBox.width} ${layout.viewBox.height}`}
      data-diagram-kind="sequence"
    >
      <desc id={descriptionId}>{description}</desc>

      <g className="dsh-learning-diagram-lifelines">
        {layout.lifelines.map((lifeline, index) => (
          <line
            key={index}
            className="dsh-learning-diagram-lifeline"
            x1={lifeline.x}
            y1={lifeline.top}
            x2={lifeline.x}
            y2={lifeline.bottom}
          />
        ))}
      </g>

      <g className="dsh-learning-diagram-messages">
        {layout.messages.map((message) => (
          <g
            key={message.id}
            className="dsh-learning-diagram-message"
            data-message-id={message.id}
            data-message-from={message.from}
            data-message-to={message.to}
            data-self-message={message.self ? 'true' : undefined}
          >
            <path className="dsh-learning-diagram-message-line" d={message.path} fill="none" />
            {message.arrowPoints.length > 0 ? (
              <polygon className="dsh-learning-diagram-arrow" points={message.arrowPoints} />
            ) : null}
          </g>
        ))}
      </g>

      <g className="dsh-learning-diagram-message-labels">
        {layout.messages.map((message) => (
          <g key={`${message.id}-label`} className="dsh-learning-diagram-message-label-group">
            <rect
              className="dsh-learning-diagram-message-label-bg"
              x={message.label.centerX - message.label.width / 2}
              y={message.label.top}
              width={message.label.width}
              height={message.label.height}
              rx={4}
            />
            <text
              className="dsh-learning-diagram-message-label"
              fontSize={message.label.fontSize}
              textAnchor="middle"
            >
              {message.label.lines.map((line, index) => (
                <tspan
                  key={index}
                  x={message.label.centerX}
                  y={textLineBaseline(
                    message.label.top + message.label.paddingY,
                    index,
                    message.label.lineHeight,
                    message.label.fontSize,
                  )}
                >
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        ))}
      </g>

      <g className="dsh-learning-diagram-participants">
        {layout.participants.map((participant) => (
          <g
            key={participant.id}
            className="dsh-learning-diagram-participant"
            data-participant-id={participant.id}
          >
            <rect
              className="dsh-learning-diagram-participant-rect"
              x={participant.x - participant.width / 2}
              y={participant.top}
              width={participant.width}
              height={participant.height}
              rx={8}
            />
            <text
              className="dsh-learning-diagram-participant-label"
              fontSize={participant.fontSize}
              fontWeight={500}
              textAnchor="middle"
            >
              {participant.lines.map((line, index) => (
                <tspan
                  key={index}
                  x={participant.x}
                  y={textLineBaseline(
                    participant.labelTop,
                    index,
                    participant.lineHeight,
                    participant.fontSize,
                  )}
                >
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
