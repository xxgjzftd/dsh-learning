import dagre from '@dagrejs/dagre';
import type { EdgeLabel, GraphLabel, NodeLabel } from '@dagrejs/dagre';
import type {
  ConceptMapDiagramSpec,
  FlowDiagramSpec,
  StateMachineDiagramSpec,
} from '../../shared/diagram';
import {
  computeArrow,
  createBounds,
  includePoint,
  includeRect,
  polylinePath,
  roundCoordinate,
  toViewBox,
  type Point,
  type ViewBox,
} from './geometry';
import { measureDiagramText, wrapDiagramText, type TextLayout } from './text-layout';

/**
 * 流程图、状态机与概念关系图的确定性分层布局。
 *
 * 使用 `@dagrejs/dagre` 计算节点与连线的位置，再为边标签、自环与初始状态入口补齐几何。
 * 布局只依赖传入的规格与固定常量，不读取 DOM 尺寸或随机数。状态机的初始、终态与流程图
 * 的起点同时使用文字徽标与形状标记，颜色不是唯一语义。
 */

/** 使用 dagre 布局的图示类型。 */
export type GraphDiagramKind = 'flow' | 'state_machine' | 'concept_map';

/** 三类分层图的判别联合。 */
export type GraphDiagramSpec = FlowDiagramSpec | StateMachineDiagramSpec | ConceptMapDiagramSpec;

/** 节点内的文字徽标，如「初始」「终态」「起点」。 */
export interface GraphBadgeLayout {
  text: string;
  /** 徽标中心横坐标。 */
  x: number;
  /** 徽标顶边纵坐标。 */
  y: number;
  width: number;
  height: number;
  fontSize: number;
}

/** 已定位的图节点。 */
export interface GraphNodeLayout {
  id: string;
  label: string;
  lines: string[];
  /** 节点中心横坐标。 */
  x: number;
  /** 节点中心纵坐标。 */
  y: number;
  width: number;
  height: number;
  fontSize: number;
  lineHeight: number;
  /** 标签第一行的顶边纵坐标。 */
  labelTop: number;
  badge: GraphBadgeLayout | null;
  isInitial: boolean;
  isFinal: boolean;
  isStart: boolean;
}

/** 带背景的边标签或自环标签。 */
export interface GraphLabelLayout {
  lines: string[];
  /** 标签中心横坐标。 */
  x: number;
  /** 标签中心纵坐标。 */
  y: number;
  /** 背景矩形宽度，含内边距。 */
  width: number;
  /** 背景矩形高度，含内边距。 */
  height: number;
  fontSize: number;
  lineHeight: number;
  paddingY: number;
}

/** 已定位的有向边，含自环。 */
export interface GraphEdgeLayout {
  id: string;
  from: string;
  to: string;
  label: GraphLabelLayout | null;
  /** 主路径，终点已为箭头底边让出位置。 */
  path: string;
  /** 箭头三角形 `points` 文本。无法计算方向时为空字符串。 */
  arrowPoints: string;
  selfLoop: boolean;
}

/** 状态机的初始状态入口标记：圆点与短箭头。 */
export interface GraphInitialMarkerLayout {
  id: string;
  dotX: number;
  dotY: number;
  dotRadius: number;
  path: string;
  arrowPoints: string;
}

/** 分层图布局结果。 */
export interface GraphLayout {
  kind: GraphDiagramKind;
  nodes: GraphNodeLayout[];
  edges: GraphEdgeLayout[];
  initialMarkers: GraphInitialMarkerLayout[];
  viewBox: ViewBox;
  width: number;
  height: number;
}

interface GraphNodeInput {
  id: string;
  label: string;
}

interface GraphEdgeInput {
  id: string;
  from: string;
  to: string;
  label?: string;
}

interface GraphInput {
  kind: GraphDiagramKind;
  nodes: readonly GraphNodeInput[];
  edges: readonly GraphEdgeInput[];
  startId?: string;
  initialStateId?: string;
  finalStateIds?: readonly string[];
}

const NODE_FONT_SIZE = 13;
const NODE_LINE_HEIGHT = 18;
const NODE_MAX_TEXT_WIDTH = 170;
const NODE_PADDING_X = 14;
const NODE_PADDING_Y = 10;
const NODE_MIN_WIDTH = 96;
const NODE_MIN_HEIGHT = 44;
const BADGE_FONT_SIZE = 11;
const BADGE_HEIGHT = 16;
const BADGE_GAP = 4;
const BADGE_PADDING_X = 7;
const EDGE_LABEL_FONT_SIZE = 12;
const EDGE_LABEL_LINE_HEIGHT = 16;
const EDGE_LABEL_MAX_TEXT_WIDTH = 120;
const EDGE_LABEL_PADDING_X = 6;
const EDGE_LABEL_PADDING_Y = 3;
const GRAPH_MARGIN = 16;
const SELF_LOOP_HALF_WIDTH = 12;
const SELF_LOOP_BASE_HEIGHT = 30;
const SELF_LOOP_HEIGHT_STEP = 12;
const SELF_LOOP_LABEL_GAP = 8;
const LABEL_COLLISION_GAP = 8;
const LABEL_COLLISION_PADDING = 2;
const INITIAL_MARKER_OFFSET_X = 4;
const INITIAL_MARKER_OFFSET_Y = 20;
const INITIAL_MARKER_RADIUS = 4;
const DAGRE_NODE_SEPARATION = 80;
const DAGRE_EDGE_SEPARATION = 16;
const DAGRE_RANK_SEPARATION = 72;

interface NodeMetrics {
  input: GraphNodeInput;
  text: TextLayout;
  badge: string | null;
  badgeWidth: number;
  isInitial: boolean;
  isFinal: boolean;
  isStart: boolean;
  width: number;
  height: number;
}

type PreparedLabel = Omit<GraphLabelLayout, 'x' | 'y'>;

interface EdgePlan {
  input: GraphEdgeInput;
  selfLoop: boolean;
  label: PreparedLabel | null;
}

interface SelfLoopState {
  cursor: number;
  index: number;
}

interface LayoutRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function rectsOverlap(a: LayoutRect, b: LayoutRect, padding = 0): boolean {
  return (
    a.x - padding < b.x + b.width &&
    a.x + a.width + padding > b.x &&
    a.y - padding < b.y + b.height &&
    a.y + a.height + padding > b.y
  );
}

function placeLabelAvoiding(
  preferredCenterX: number,
  preferredCenterY: number,
  width: number,
  height: number,
  occupied: readonly LayoutRect[],
): { x: number; y: number; rect: LayoutRect } {
  const rectAt = (centerX: number, centerY: number): LayoutRect => ({
    x: centerX - width / 2,
    y: centerY - height / 2,
    width,
    height,
  });
  const preferred = rectAt(preferredCenterX, preferredCenterY);
  const colliding = occupied.filter((rect) => rectsOverlap(preferred, rect, LABEL_COLLISION_GAP));
  if (colliding.length === 0) {
    return { x: preferredCenterX, y: preferredCenterY, rect: preferred };
  }
  const candidates: { x: number; y: number }[] = [];
  for (const rect of colliding) {
    candidates.push({
      x: preferredCenterX,
      y: rect.y - LABEL_COLLISION_GAP - height / 2,
    });
    candidates.push({
      x: preferredCenterX,
      y: rect.y + rect.height + LABEL_COLLISION_GAP + height / 2,
    });
    candidates.push({
      x: rect.x + rect.width + LABEL_COLLISION_GAP + width / 2,
      y: preferredCenterY,
    });
    candidates.push({
      x: rect.x - LABEL_COLLISION_GAP - width / 2,
      y: preferredCenterY,
    });
  }
  candidates.sort(
    (a, b) =>
      Math.hypot(a.x - preferredCenterX, a.y - preferredCenterY) -
      Math.hypot(b.x - preferredCenterX, b.y - preferredCenterY),
  );
  for (const candidate of candidates) {
    const rect = rectAt(candidate.x, candidate.y);
    if (!occupied.some((other) => rectsOverlap(rect, other, LABEL_COLLISION_PADDING))) {
      return { x: candidate.x, y: candidate.y, rect };
    }
  }
  return { x: preferredCenterX, y: preferredCenterY, rect: preferred };
}

function badgeFor(input: GraphInput, id: string): string | null {
  const parts: string[] = [];
  if (input.kind === 'state_machine') {
    if (id === input.initialStateId) {
      parts.push('初始');
    }
    if (input.finalStateIds?.includes(id) === true) {
      parts.push('终态');
    }
  } else if (input.kind === 'flow' && id === input.startId) {
    parts.push('起点');
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

function buildNodeMetrics(input: GraphInput, node: GraphNodeInput): NodeMetrics {
  const text = wrapDiagramText(node.label, {
    fontSize: NODE_FONT_SIZE,
    lineHeight: NODE_LINE_HEIGHT,
    maxWidth: NODE_MAX_TEXT_WIDTH,
  });
  const badge = badgeFor(input, node.id);
  const badgeWidth =
    badge === null ? 0 : measureDiagramText(badge, BADGE_FONT_SIZE) + BADGE_PADDING_X * 2;
  const contentHeight = text.height + (badge === null ? 0 : BADGE_GAP + BADGE_HEIGHT);
  return {
    input: node,
    text,
    badge,
    badgeWidth,
    isInitial: input.kind === 'state_machine' && node.id === input.initialStateId,
    isFinal: input.finalStateIds?.includes(node.id) === true,
    isStart: input.kind === 'flow' && node.id === input.startId,
    width: Math.max(
      NODE_MIN_WIDTH,
      Math.ceil(Math.max(text.width, badgeWidth)) + NODE_PADDING_X * 2,
    ),
    height: Math.max(NODE_MIN_HEIGHT, Math.ceil(contentHeight) + NODE_PADDING_Y * 2),
  };
}

function prepareEdgeLabel(text: string): PreparedLabel {
  const layout = wrapDiagramText(text, {
    fontSize: EDGE_LABEL_FONT_SIZE,
    lineHeight: EDGE_LABEL_LINE_HEIGHT,
    maxWidth: EDGE_LABEL_MAX_TEXT_WIDTH,
  });
  return {
    lines: layout.lines,
    width: Math.ceil(layout.width) + EDGE_LABEL_PADDING_X * 2,
    height: Math.ceil(layout.height) + EDGE_LABEL_PADDING_Y * 2,
    fontSize: EDGE_LABEL_FONT_SIZE,
    lineHeight: EDGE_LABEL_LINE_HEIGHT,
    paddingY: EDGE_LABEL_PADDING_Y,
  };
}

function buildEdgePlan(edge: GraphEdgeInput): EdgePlan {
  const selfLoop = edge.from === edge.to;
  const label =
    edge.label === undefined || edge.label.trim().length === 0
      ? null
      : prepareEdgeLabel(edge.label);
  return { input: edge, selfLoop, label };
}

function normalisePoints(points: readonly Point[] | undefined): Point[] {
  if (points === undefined) {
    return [];
  }
  return points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
}

function buildPolylineEdge(points: readonly Point[]): {
  path: string;
  arrowPoints: string;
} {
  const tip = points[points.length - 1];
  if (tip === undefined) {
    throw new Error('图示连线布局失败：缺少终点。');
  }
  let prior = points[0] ?? tip;
  for (let index = points.length - 2; index >= 0; index -= 1) {
    const candidate = points[index];
    if (candidate !== undefined && Math.hypot(tip.x - candidate.x, tip.y - candidate.y) > 0.5) {
      prior = candidate;
      break;
    }
  }
  const arrow = computeArrow(prior, tip);
  const drawable = points.slice(0, -1);
  drawable.push(arrow?.base ?? tip);
  return {
    path: polylinePath(drawable),
    arrowPoints: arrow?.points ?? '',
  };
}

function layoutGraph(input: GraphInput): GraphLayout {
  const metrics = input.nodes.map((node) => buildNodeMetrics(input, node));
  const edgePlans = input.edges.map(buildEdgePlan);

  const graph = new dagre.graphlib.Graph<GraphLabel, NodeLabel, EdgeLabel>({
    multigraph: true,
  });
  graph.setGraph({
    rankdir: 'LR',
    nodesep: DAGRE_NODE_SEPARATION,
    edgesep: DAGRE_EDGE_SEPARATION,
    ranksep: DAGRE_RANK_SEPARATION,
    marginx: GRAPH_MARGIN,
    marginy: GRAPH_MARGIN,
    acyclicer: 'greedy',
    ranker: 'network-simplex',
  });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const metric of metrics) {
    graph.setNode(metric.input.id, {
      width: metric.width,
      height: metric.height,
    });
  }
  for (const plan of edgePlans) {
    const label =
      plan.selfLoop || plan.label === null
        ? {}
        : {
            width: plan.label.width,
            height: plan.label.height,
            labelpos: 'c' as const,
          };
    graph.setEdge(plan.input.from, plan.input.to, label, plan.input.id);
  }
  dagre.layout(graph);

  const bounds = createBounds();
  const nodes: GraphNodeLayout[] = [];
  const nodesById = new Map<string, GraphNodeLayout>();
  for (const metric of metrics) {
    const positioned = graph.node(metric.input.id);
    const x = positioned?.x;
    const y = positioned?.y;
    if (typeof x !== 'number' || typeof y !== 'number') {
      throw new Error('图示节点布局失败：缺少节点坐标。');
    }
    const left = x - metric.width / 2;
    const top = y - metric.height / 2;
    const contentHeight =
      metric.text.height + (metric.badge === null ? 0 : BADGE_GAP + BADGE_HEIGHT);
    const labelTop = top + (metric.height - contentHeight) / 2;
    const badge: GraphBadgeLayout | null =
      metric.badge === null
        ? null
        : {
            text: metric.badge,
            x,
            y: labelTop + metric.text.height + BADGE_GAP,
            width: metric.badgeWidth,
            height: BADGE_HEIGHT,
            fontSize: BADGE_FONT_SIZE,
          };
    const node: GraphNodeLayout = {
      id: metric.input.id,
      label: metric.input.label,
      lines: metric.text.lines,
      x,
      y,
      width: metric.width,
      height: metric.height,
      fontSize: NODE_FONT_SIZE,
      lineHeight: NODE_LINE_HEIGHT,
      labelTop,
      badge,
      isInitial: metric.isInitial,
      isFinal: metric.isFinal,
      isStart: metric.isStart,
    };
    nodes.push(node);
    nodesById.set(node.id, node);
    includeRect(bounds, left, top, metric.width, metric.height);
  }

  const initialMarkers: GraphInitialMarkerLayout[] = [];
  for (const node of nodes) {
    if (!node.isInitial) {
      continue;
    }
    const left = node.x - node.width / 2;
    const top = node.y - node.height / 2;
    const dotX = left + INITIAL_MARKER_OFFSET_X;
    const dotY = top - INITIAL_MARKER_OFFSET_Y;
    const start: Point = { x: dotX + 2, y: dotY + 4 };
    const tip: Point = { x: left + 16, y: top - 1 };
    const arrow = computeArrow(start, tip);
    initialMarkers.push({
      id: node.id,
      dotX,
      dotY,
      dotRadius: INITIAL_MARKER_RADIUS,
      path: polylinePath([start, arrow?.base ?? tip]),
      arrowPoints: arrow?.points ?? '',
    });
    includePoint(bounds, {
      x: dotX - INITIAL_MARKER_RADIUS,
      y: dotY - INITIAL_MARKER_RADIUS,
    });
    includePoint(bounds, {
      x: dotX + INITIAL_MARKER_RADIUS,
      y: dotY + INITIAL_MARKER_RADIUS,
    });
    includePoint(bounds, tip);
  }

  const nodeRects: LayoutRect[] = nodes.map((node) => ({
    x: node.x - node.width / 2,
    y: node.y - node.height / 2,
    width: node.width,
    height: node.height,
  }));
  const occupiedLabelRects: LayoutRect[] = [];
  const edgeLayouts = new Map<string, GraphEdgeLayout>();

  for (const plan of edgePlans) {
    if (plan.selfLoop) {
      continue;
    }
    const fromNode = nodesById.get(plan.input.from);
    const toNode = nodesById.get(plan.input.to);
    if (fromNode === undefined || toNode === undefined) {
      throw new Error('图示连线布局失败：端点不存在。');
    }
    const dagreEdge = graph.edge(plan.input.from, plan.input.to, plan.input.id);
    const points = normalisePoints(dagreEdge?.points);
    if (points.length < 2) {
      throw new Error('图示连线布局失败：缺少路径点。');
    }
    const geometry = buildPolylineEdge(points);
    let label: GraphLabelLayout | null = null;
    if (plan.label !== null) {
      const firstPoint = points[0];
      const lastPoint = points[points.length - 1];
      const fallback =
        firstPoint !== undefined && lastPoint !== undefined
          ? {
              x: (firstPoint.x + lastPoint.x) / 2,
              y: (firstPoint.y + lastPoint.y) / 2,
            }
          : { x: fromNode.x, y: fromNode.y };
      const labelX = typeof dagreEdge?.x === 'number' ? dagreEdge.x : fallback.x;
      const labelY = typeof dagreEdge?.y === 'number' ? dagreEdge.y : fallback.y;
      label = { ...plan.label, x: labelX, y: labelY };
      const rect = {
        x: labelX - label.width / 2,
        y: labelY - label.height / 2,
        width: label.width,
        height: label.height,
      };
      occupiedLabelRects.push(rect);
      includeRect(bounds, rect.x, rect.y, rect.width, rect.height);
    }
    for (const point of points) {
      includePoint(bounds, point);
    }
    edgeLayouts.set(plan.input.id, {
      id: plan.input.id,
      from: plan.input.from,
      to: plan.input.to,
      label,
      path: geometry.path,
      arrowPoints: geometry.arrowPoints,
      selfLoop: false,
    });
  }

  const selfLoops = new Map<string, SelfLoopState>();
  for (const plan of edgePlans) {
    if (!plan.selfLoop) {
      continue;
    }
    const fromNode = nodesById.get(plan.input.from);
    if (fromNode === undefined) {
      throw new Error('图示连线布局失败：端点不存在。');
    }
    const state: SelfLoopState = selfLoops.get(fromNode.id) ?? {
      cursor: fromNode.x - fromNode.width / 2 + (fromNode.isInitial ? 44 : SELF_LOOP_HALF_WIDTH),
      index: 0,
    };
    const top = fromNode.y - fromNode.height / 2;
    const bottom = fromNode.y + fromNode.height / 2;
    const labelWidth = plan.label?.width ?? 24;
    const labelHeight = plan.label?.height ?? 0;
    const labelExtent = plan.label === null ? 0 : SELF_LOOP_LABEL_GAP + labelHeight;
    const span = Math.max(SELF_LOOP_HALF_WIDTH * 2, labelWidth) + SELF_LOOP_HALF_WIDTH;
    const loopHeight = SELF_LOOP_BASE_HEIGHT + (state.index % 2) * SELF_LOOP_HEIGHT_STEP;
    const otherNodeRects = nodeRects.filter((_, index) => nodes[index]?.id !== fromNode.id);
    const topRegion: LayoutRect = {
      x: state.cursor,
      y: top - loopHeight - labelExtent,
      width: span,
      height: loopHeight + labelExtent,
    };
    const bottomRegion: LayoutRect = {
      x: state.cursor,
      y: bottom,
      width: span,
      height: loopHeight + labelExtent,
    };
    const topCollisions = otherNodeRects.filter((rect) =>
      rectsOverlap(topRegion, rect, LABEL_COLLISION_GAP),
    ).length;
    const bottomCollisions = otherNodeRects.filter((rect) =>
      rectsOverlap(bottomRegion, rect, LABEL_COLLISION_GAP),
    ).length;
    const onTop = bottomCollisions >= topCollisions;
    const centerX = state.cursor + span / 2;
    const startX = centerX - SELF_LOOP_HALF_WIDTH;
    const endX = centerX + SELF_LOOP_HALF_WIDTH;
    const edgeY = onTop ? top : bottom;
    const control: Point = {
      x: centerX,
      y: onTop ? top - loopHeight * 2 : bottom + loopHeight * 2,
    };
    const end: Point = { x: endX, y: edgeY };
    const arrow = computeArrow(control, end);
    const base = arrow?.base ?? end;
    const loopRect: LayoutRect = {
      x: startX,
      y: onTop ? top - loopHeight : bottom,
      width: endX - startX,
      height: loopHeight,
    };
    let label: GraphLabelLayout | null = null;
    if (plan.label !== null) {
      const preferredY = onTop
        ? top - loopHeight - SELF_LOOP_LABEL_GAP - labelHeight / 2
        : bottom + loopHeight + SELF_LOOP_LABEL_GAP + labelHeight / 2;
      const placed = placeLabelAvoiding(centerX, preferredY, labelWidth, labelHeight, [
        ...occupiedLabelRects,
        ...nodeRects,
        loopRect,
      ]);
      label = { ...plan.label, x: placed.x, y: placed.y };
      occupiedLabelRects.push(placed.rect);
      includeRect(bounds, placed.rect.x, placed.rect.y, placed.rect.width, placed.rect.height);
    }
    edgeLayouts.set(plan.input.id, {
      id: plan.input.id,
      from: plan.input.from,
      to: plan.input.to,
      label,
      path: `M ${roundCoordinate(startX)} ${roundCoordinate(edgeY)} Q ${roundCoordinate(
        control.x,
      )} ${roundCoordinate(control.y)} ${roundCoordinate(base.x)} ${roundCoordinate(base.y)}`,
      arrowPoints: arrow?.points ?? '',
      selfLoop: true,
    });
    includePoint(bounds, { x: startX, y: edgeY });
    includePoint(bounds, { x: endX, y: edgeY });
    includePoint(bounds, {
      x: centerX,
      y: onTop ? top - loopHeight : bottom + loopHeight,
    });
    includeRect(bounds, loopRect.x, loopRect.y, loopRect.width, loopRect.height);
    selfLoops.set(fromNode.id, {
      cursor: state.cursor + span,
      index: state.index + 1,
    });
  }

  const edges: GraphEdgeLayout[] = edgePlans.map((plan) => {
    const layout = edgeLayouts.get(plan.input.id);
    if (layout === undefined) {
      throw new Error('图示连线布局失败：缺少连线结果。');
    }
    return layout;
  });

  const viewBox = toViewBox(bounds, GRAPH_MARGIN);
  return {
    kind: input.kind,
    nodes,
    edges,
    initialMarkers,
    viewBox,
    width: viewBox.width,
    height: viewBox.height,
  };
}

/**
 * 计算流程图、状态机或概念关系图的布局。
 *
 * 返回节点、连线、初始标记与视口。给定相同规格始终返回相同结果。不读取 DOM。
 */
export function layoutGraphDiagram(spec: GraphDiagramSpec): GraphLayout {
  switch (spec.kind) {
    case 'flow':
      return layoutGraph({
        kind: 'flow',
        nodes: spec.nodes,
        edges: spec.edges,
        startId: spec.startId,
      });
    case 'state_machine':
      return layoutGraph({
        kind: 'state_machine',
        nodes: spec.states,
        edges: spec.transitions,
        initialStateId: spec.initialStateId,
        finalStateIds: spec.finalStateIds ?? [],
      });
    case 'concept_map':
      return layoutGraph({
        kind: 'concept_map',
        nodes: spec.nodes,
        edges: spec.relations.map((relation) => ({
          id: relation.id,
          from: relation.from,
          to: relation.to,
          label: relation.label,
        })),
      });
    default: {
      const unexpected = spec as never;
      throw new Error(`不支持的图示类型：${String((unexpected as { kind?: unknown }).kind)}`);
    }
  }
}
