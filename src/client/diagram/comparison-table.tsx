import type { ReactElement } from 'react';
import type { ComparisonDiagramSpec } from '../../shared/diagram';

/**
 * 对比表的语义化表格渲染。
 *
 * 使用原生 `<table>`、`<caption>`、列标题与行标题。单元格文本由 React 转义，不解释 Markdown
 * 或 HTML。宽表由外层可聚焦滚动容器承载。
 */
export function ComparisonTable({ spec }: { spec: ComparisonDiagramSpec }): ReactElement {
  return (
    <table className="dsh-learning-diagram-table" aria-label={spec.title}>
      <caption className="dsh-learning-diagram-table-caption">对比表：{spec.title}</caption>
      <thead>
        <tr>
          <td className="dsh-learning-diagram-table-corner" aria-hidden="true">
            <span className="dsh-learning-diagram-table-cell">对比项</span>
          </td>
          {spec.columns.map((column, index) => (
            <th key={`${column}-${index}`} scope="col" className="dsh-learning-diagram-table-col">
              <span className="dsh-learning-diagram-table-cell">{column}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {spec.rows.map((row, rowIndex) => (
          <tr key={`${row.label}-${rowIndex}`}>
            <th scope="row" className="dsh-learning-diagram-table-row">
              <span className="dsh-learning-diagram-table-cell">{row.label}</span>
            </th>
            {spec.columns.map((_, cellIndex) => (
              <td key={cellIndex} className="dsh-learning-diagram-table-data">
                <span className="dsh-learning-diagram-table-cell">
                  {row.cells[cellIndex] ?? ''}
                </span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
