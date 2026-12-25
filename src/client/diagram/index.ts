/**
 * Client 图示渲染模块的公开入口。
 *
 * 视图使用 `DiagramFrame` 与 `diagramCss`。布局函数是无 DOM 依赖的纯函数，供测试与需要
 * 复用几何结果的地方直接调用。
 */
export { DiagramFrame, type DiagramFrameProps } from './diagram-frame';
export { diagramCss } from './styles';
export {
  layoutGraphDiagram,
  type GraphBadgeLayout,
  type GraphDiagramKind,
  type GraphDiagramSpec,
  type GraphEdgeLayout,
  type GraphInitialMarkerLayout,
  type GraphLabelLayout,
  type GraphLayout,
  type GraphNodeLayout,
} from './graph-layout';
export {
  layoutSequenceDiagram,
  type SequenceLayout,
  type SequenceLifelineLayout,
  type SequenceMessageLabelLayout,
  type SequenceMessageLayout,
  type SequenceParticipantLayout,
} from './sequence-layout';
export {
  measureDiagramText,
  textLineBaseline,
  wrapDiagramText,
  type TextLayout,
  type TextWrapOptions,
} from './text-layout';
