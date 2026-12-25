import { useId, type ReactElement } from 'react';
import { describeDiagram } from '../../shared/diagram';
import { layoutGraphDiagram, type GraphDiagramSpec } from './graph-layout';
import { textLineBaseline } from './text-layout';

/**
 * 流程图、状态机与概念关系图的 SVG 渲染。
 *
 * 几何来自 `layoutGraphDiagram` 的确定性结果，颜色全部由 `.dsh-learning-diagram-*` 类的
 * 配色变量控制。初始、终态与起点同时使用徽标文字与形状标记。
 */
export function GraphDiagram({ spec }: { spec: GraphDiagramSpec }): ReactElement {
  const descriptionId = useId();
  const layout = layoutGraphDiagram(spec);
  const description = describeDiagram(spec);

  return (
    <svg
      className="dsh-learning-diagram-svg dsh-learning-diagram-svg-graph"
      role="img"
      aria-label={spec.title}
      aria-describedby={descriptionId}
      width={layout.width}
      height={layout.height}
      viewBox={`${layout.viewBox.x} ${layout.viewBox.y} ${layout.viewBox.width} ${layout.viewBox.height}`}
      data-diagram-kind={spec.kind}
    >
      <desc id={descriptionId}>{description}</desc>

      <g className="dsh-learning-diagram-edges">
        {layout.edges.map((edge) => (
          <g
            key={edge.id}
            className="dsh-learning-diagram-edge"
            data-edge-id={edge.id}
            data-edge-from={edge.from}
            data-edge-to={edge.to}
            data-self-loop={edge.selfLoop ? 'true' : undefined}
          >
            <path className="dsh-learning-diagram-edge-line" d={edge.path} fill="none" />
            {edge.arrowPoints.length > 0 ? (
              <polygon className="dsh-learning-diagram-arrow" points={edge.arrowPoints} />
            ) : null}
          </g>
        ))}
      </g>

      <g className="dsh-learning-diagram-edge-labels">
        {layout.edges.map((edge) => {
          const label = edge.label;
          if (label === null) {
            return null;
          }
          return (
            <g key={`${edge.id}-label`} className="dsh-learning-diagram-edge-label-group">
              <rect
                className="dsh-learning-diagram-edge-label-bg"
                x={label.x - label.width / 2}
                y={label.y - label.height / 2}
                width={label.width}
                height={label.height}
                rx={4}
              />
              <text
                className="dsh-learning-diagram-edge-label"
                fontSize={label.fontSize}
                textAnchor="middle"
              >
                {label.lines.map((line, index) => (
                  <tspan
                    key={index}
                    x={label.x}
                    y={textLineBaseline(
                      label.y - label.height / 2 + label.paddingY,
                      index,
                      label.lineHeight,
                      label.fontSize,
                    )}
                  >
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}
      </g>

      <g className="dsh-learning-diagram-initial-markers">
        {layout.initialMarkers.map((marker) => (
          <g key={marker.id} className="dsh-learning-diagram-initial-marker">
            <circle
              className="dsh-learning-diagram-initial-dot"
              cx={marker.dotX}
              cy={marker.dotY}
              r={marker.dotRadius}
            />
            <path className="dsh-learning-diagram-edge-line" d={marker.path} fill="none" />
            {marker.arrowPoints.length > 0 ? (
              <polygon className="dsh-learning-diagram-arrow" points={marker.arrowPoints} />
            ) : null}
          </g>
        ))}
      </g>

      <g className="dsh-learning-diagram-nodes">
        {layout.nodes.map((node) => {
          const cornerRadius = spec.kind === 'concept_map' ? node.height / 2 : 8;
          return (
            <g
              key={node.id}
              className="dsh-learning-diagram-node"
              data-node-id={node.id}
              data-node-state={
                node.isInitial || node.isFinal || node.isStart
                  ? [
                      node.isInitial ? 'initial' : null,
                      node.isFinal ? 'final' : null,
                      node.isStart ? 'start' : null,
                    ]
                      .filter((part): part is string => part !== null)
                      .join(' ')
                  : undefined
              }
            >
              <rect
                className="dsh-learning-diagram-node-rect"
                x={node.x - node.width / 2}
                y={node.y - node.height / 2}
                width={node.width}
                height={node.height}
                rx={cornerRadius}
              />
              {node.isFinal ? (
                <rect
                  className="dsh-learning-diagram-node-inner"
                  x={node.x - node.width / 2 + 3}
                  y={node.y - node.height / 2 + 3}
                  width={node.width - 6}
                  height={node.height - 6}
                  rx={Math.max(2, cornerRadius - 3)}
                />
              ) : null}
              <text
                className="dsh-learning-diagram-node-label"
                fontSize={node.fontSize}
                fontWeight={500}
                textAnchor="middle"
              >
                {node.lines.map((line, index) => (
                  <tspan
                    key={index}
                    x={node.x}
                    y={textLineBaseline(node.labelTop, index, node.lineHeight, node.fontSize)}
                  >
                    {line}
                  </tspan>
                ))}
              </text>
              {node.badge === null ? null : (
                <g className="dsh-learning-diagram-node-badge-group">
                  <rect
                    className="dsh-learning-diagram-node-badge"
                    x={node.badge.x - node.badge.width / 2}
                    y={node.badge.y}
                    width={node.badge.width}
                    height={node.badge.height}
                    rx={node.badge.height / 2}
                  />
                  <text
                    className="dsh-learning-diagram-node-badge-text"
                    x={node.badge.x}
                    y={textLineBaseline(node.badge.y, 0, node.badge.height, node.badge.fontSize)}
                    fontSize={node.badge.fontSize}
                    fontWeight={600}
                    textAnchor="middle"
                  >
                    {node.badge.text}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
