import { DIAGRAM_KINDS } from "./constants";

/**
 * 五类图示的纯领域类型、文本安全判断、数值 token 提取与文字替代。
 *
 * 本模块不依赖 Zod、Node、DOM 或 DSH，Client 可直接引用。
 */

/** 图示类型。 */
export type DiagramKind = (typeof DIAGRAM_KINDS)[number];

/** 五类图示共有的标题、说明与逐字引文。 */
export interface DiagramSpecBase {
  kind: DiagramKind;
  title: string;
  description: string;
  /** 来自当前问题、目标回答或焦点引文的逐字引文，规范化后必须出现在对应文本中。 */
  sourceQuotes: string[];
}

/** 对比表行。`cells` 与 `columns` 等长。 */
export interface ComparisonDiagramRow {
  /** 行标题。 */
  label: string;
  /** 按列顺序排列的单元格文本。 */
  cells: string[];
}

/** 对比表。 */
export interface ComparisonDiagramSpec extends DiagramSpecBase {
  kind: "comparison";
  /** 列标题，2 至 5 列。 */
  columns: string[];
  /** 数据行，1 至 8 行。 */
  rows: ComparisonDiagramRow[];
}

/** 流程图节点。 */
export interface FlowDiagramNode {
  id: string;
  label: string;
}

/** 流程图连线。`label` 可省略。提供时必须非空。 */
export interface FlowDiagramEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
}

/** 流程图。 */
export interface FlowDiagramSpec extends DiagramSpecBase {
  kind: "flow";
  /** 起始节点 ID。 */
  startId: string;
  nodes: FlowDiagramNode[];
  edges: FlowDiagramEdge[];
}

/** 状态机状态。 */
export interface StateMachineState {
  id: string;
  label: string;
}

/** 状态机迁移。标签必填。 */
export interface StateMachineTransition {
  id: string;
  from: string;
  to: string;
  label: string;
}

/** 状态机。 */
export interface StateMachineDiagramSpec extends DiagramSpecBase {
  kind: "state_machine";
  initialStateId: string;
  /** 终态 ID 列表，可省略。 */
  finalStateIds?: string[];
  states: StateMachineState[];
  transitions: StateMachineTransition[];
}

/** 时序图参与者。 */
export interface SequenceParticipant {
  id: string;
  label: string;
}

/** 时序图消息。数组顺序即消息顺序。标签必填。 */
export interface SequenceMessage {
  id: string;
  from: string;
  to: string;
  label: string;
}

/** 时序图。 */
export interface SequenceDiagramSpec extends DiagramSpecBase {
  kind: "sequence";
  participants: SequenceParticipant[];
  messages: SequenceMessage[];
}

/** 概念关系图节点。 */
export interface ConceptMapNode {
  id: string;
  label: string;
}

/** 概念关系图关系。标签必填。 */
export interface ConceptMapRelation {
  id: string;
  from: string;
  to: string;
  label: string;
}

/** 概念关系图。 */
export interface ConceptMapDiagramSpec extends DiagramSpecBase {
  kind: "concept_map";
  nodes: ConceptMapNode[];
  relations: ConceptMapRelation[];
}

/** 五类图示规格的判别联合。 */
export type DiagramSpec =
  | ComparisonDiagramSpec
  | FlowDiagramSpec
  | StateMachineDiagramSpec
  | SequenceDiagramSpec
  | ConceptMapDiagramSpec;

/** 图示文本的字段路径与值。路径不含 `spec.` 前缀。 */
export interface DiagramTextEntry {
  path: string;
  text: string;
}

const HTML_PATTERN =
  /<\/?[A-Za-z][^>]*>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE[^>]*>/i;
const MARKDOWN_LINK_PATTERN = /!?\[[^\]]*\]\([^)]*\)|!?\[[^\]]*\]\[[^\]]*\]/;
const LINK_SCHEME_PATTERN =
  /\b(?:https?|ftp|file):\/\/|\bwww\.[A-Za-z0-9]|\b(?:javascript|vbscript):|\bdata:[a-z][a-z0-9.+-]*\/|\bmailto:[^\s]+|\btel:\+?[0-9]/i;
const MERMAID_PATTERN =
  /(?:```|~~~)\s*mermaid\b|^\s*(?:flowchart|graph)\s+(?:TD|TB|BT|RL|LR)\b|^\s*(?:stateDiagram(?:-v2)?|sequenceDiagram|classDiagram(?:-v2)?|erDiagram|gantt|pie|journey|gitGraph|mindmap|timeline|quadrantChart|requirementDiagram|sankey-beta|xychart-beta|block-beta|packet-beta|architecture-beta|kanban|radar-beta|treemap-beta)\b/im;

/**
 * 判断图示文本是否不含 HTML、SVG、Mermaid 源码与链接。
 *
 * 图示字段是结构化纯文本，渲染时按文本节点显示。包含标签样式、Mermaid 声明或 Markdown
 * 链接、URL 的文本不进入图示规格。
 */
export function isSafeDiagramText(value: string): boolean {
  return (
    !HTML_PATTERN.test(value) &&
    !MARKDOWN_LINK_PATTERN.test(value) &&
    !LINK_SCHEME_PATTERN.test(value) &&
    !MERMAID_PATTERN.test(value)
  );
}

/**
 * 提取文本中的数值 token。
 *
 * 先做 NFKC，并把 Unicode 减号 U+2212 归一为 ASCII 减号。token 由可选正负号、整数或小数、
 * 可选百分号组成，如 `-3.5`、`25%`、`.5`。返回顺序与出现顺序一致，不做去重。
 */
export function extractNumericTokens(text: string): string[] {
  const normalized = text.normalize("NFKC").replace(/\u2212/g, "-");
  return normalized.match(/[+-]?(?:\d+(?:\.\d+)?|\.\d+)%?/g) ?? [];
}

/**
 * 收集图示中需要做数值来源校验的文本字段。
 *
 * 包含标题、说明、逐字引文与全部可见标签、单元格文本。ID 字段、端点引用字段与 `kind`
 * 不参与提取。返回路径相对于 `spec`。
 */
export function collectDiagramTextEntries(
  spec: DiagramSpec,
): DiagramTextEntry[] {
  const entries: DiagramTextEntry[] = [
    { path: "title", text: spec.title },
    { path: "description", text: spec.description },
    ...spec.sourceQuotes.map((text, index) => ({
      path: `sourceQuotes[${index}]`,
      text,
    })),
  ];

  switch (spec.kind) {
    case "comparison":
      spec.columns.forEach((text, index) => {
        entries.push({ path: `columns[${index}]`, text });
      });
      spec.rows.forEach((row, rowIndex) => {
        entries.push({ path: `rows[${rowIndex}].label`, text: row.label });
        row.cells.forEach((text, cellIndex) => {
          entries.push({ path: `rows[${rowIndex}].cells[${cellIndex}]`, text });
        });
      });
      break;
    case "flow":
      spec.nodes.forEach((node, index) => {
        entries.push({ path: `nodes[${index}].label`, text: node.label });
      });
      spec.edges.forEach((edge, index) => {
        if (edge.label !== undefined) {
          entries.push({ path: `edges[${index}].label`, text: edge.label });
        }
      });
      break;
    case "state_machine":
      spec.states.forEach((state, index) => {
        entries.push({ path: `states[${index}].label`, text: state.label });
      });
      spec.transitions.forEach((transition, index) => {
        entries.push({
          path: `transitions[${index}].label`,
          text: transition.label,
        });
      });
      break;
    case "sequence":
      spec.participants.forEach((participant, index) => {
        entries.push({
          path: `participants[${index}].label`,
          text: participant.label,
        });
      });
      spec.messages.forEach((message, index) => {
        entries.push({ path: `messages[${index}].label`, text: message.label });
      });
      break;
    case "concept_map":
      spec.nodes.forEach((node, index) => {
        entries.push({ path: `nodes[${index}].label`, text: node.label });
      });
      spec.relations.forEach((relation, index) => {
        entries.push({
          path: `relations[${index}].label`,
          text: relation.label,
        });
      });
      break;
  }

  return entries;
}

function labelsById(
  items: readonly { id: string; label: string }[],
): Map<string, string> {
  return new Map(items.map((item) => [item.id, item.label]));
}

function labelFor(labels: ReadonlyMap<string, string>, id: string): string {
  return labels.get(id) ?? id;
}

/**
 * 生成图示的结构化文字替代。
 *
 * 返回值依次包含标题、说明与图形结构，覆盖全部节点、列、单元格、关系、迁移与消息标签。
 * 与 `DiagramSpec` 一一对应，不读取 DOM，不包含 HTML。
 */
export function describeDiagram(spec: DiagramSpec): string {
  const parts: string[] = [spec.title, spec.description];

  switch (spec.kind) {
    case "comparison": {
      parts.push(
        `对比表，共 ${spec.columns.length} 列、${spec.rows.length} 行。列：${spec.columns.join("、")}。`,
      );
      for (const row of spec.rows) {
        const cells = spec.columns
          .map((column, index) => `${column}：${row.cells[index] ?? ""}`)
          .join("；");
        parts.push(`行「${row.label}」：${cells}。`);
      }
      break;
    }
    case "flow": {
      const labels = labelsById(spec.nodes);
      parts.push(
        `流程图，共 ${spec.nodes.length} 个节点、${spec.edges.length} 条连线。从「${labelFor(labels, spec.startId)}」开始。`,
      );
      parts.push(`节点：${spec.nodes.map((node) => node.label).join("、")}。`);
      parts.push(
        `连线：${spec.edges
          .map((edge) => {
            const label = edge.label === undefined ? "" : `（${edge.label}）`;
            return `${labelFor(labels, edge.from)} → ${labelFor(labels, edge.to)}${label}`;
          })
          .join("；")}。`,
      );
      break;
    }
    case "state_machine": {
      const labels = labelsById(spec.states);
      const finals = (spec.finalStateIds ?? []).map((id) =>
        labelFor(labels, id),
      );
      parts.push(
        `状态机，初始状态「${labelFor(labels, spec.initialStateId)}」，共 ${spec.states.length} 个状态、${spec.transitions.length} 条迁移。${
          finals.length > 0 ? `终态：${finals.join("、")}。` : "无终态。"
        }`,
      );
      parts.push(
        `状态：${spec.states.map((state) => state.label).join("、")}。`,
      );
      parts.push(
        `迁移：${spec.transitions
          .map(
            (transition) =>
              `${labelFor(labels, transition.from)} --${transition.label}--> ${labelFor(labels, transition.to)}`,
          )
          .join("；")}。`,
      );
      break;
    }
    case "sequence": {
      const labels = labelsById(spec.participants);
      parts.push(
        `时序图，共 ${spec.participants.length} 个参与者、${spec.messages.length} 条消息。参与者：${spec.participants
          .map((participant) => participant.label)
          .join("、")}。`,
      );
      parts.push(
        `消息：${spec.messages
          .map(
            (message, index) =>
              `${index + 1}. ${labelFor(labels, message.from)} → ${labelFor(labels, message.to)}：${message.label}`,
          )
          .join("；")}。`,
      );
      break;
    }
    case "concept_map": {
      const labels = labelsById(spec.nodes);
      parts.push(
        `概念关系图，共 ${spec.nodes.length} 个概念、${spec.relations.length} 条关系。概念：${spec.nodes
          .map((node) => node.label)
          .join("、")}。`,
      );
      parts.push(
        `关系：${spec.relations
          .map(
            (relation) =>
              `${labelFor(labels, relation.from)} —${relation.label}→ ${labelFor(labels, relation.to)}`,
          )
          .join("；")}。`,
      );
      break;
    }
  }

  return parts.join("\n");
}
