import type { SequenceDiagramSpec } from '../../shared/diagram';
import { computeArrow, polylinePath, roundCoordinate, type Point, type ViewBox } from './geometry';
import { wrapDiagramText } from './text-layout';

/**
 * 时序图的确定性布局。
 *
 * 参与者按规格数组顺序从左到右排成列，消息按数组顺序从上到下排成行。布局只依赖规格与
 * 固定常量，不读取 DOM 尺寸或随机数。自消息在参与者生命线右侧绘制回环。
 */

/** 已定位的参与者列。 */
export interface SequenceParticipantLayout {
  id: string;
  label: string;
  lines: string[];
  /** 列中心横坐标。 */
  x: number;
  top: number;
  width: number;
  height: number;
  fontSize: number;
  lineHeight: number;
  /** 标签第一行的顶边纵坐标。 */
  labelTop: number;
}

/** 已定位的消息标签。 */
export interface SequenceMessageLabelLayout {
  lines: string[];
  /** 标签中心横坐标。 */
  centerX: number;
  /** 标签背景顶边纵坐标。 */
  top: number;
  width: number;
  height: number;
  fontSize: number;
  lineHeight: number;
  paddingY: number;
}

/** 已定位的消息行。 */
export interface SequenceMessageLayout {
  id: string;
  from: string;
  to: string;
  fromX: number;
  toX: number;
  /** 消息箭头所在行的纵坐标。 */
  arrowY: number;
  self: boolean;
  /** 主路径，终点已为箭头底边让出位置。 */
  path: string;
  arrowPoints: string;
  label: SequenceMessageLabelLayout;
}

/** 参与者的生命线。 */
export interface SequenceLifelineLayout {
  x: number;
  top: number;
  bottom: number;
}

/** 时序图布局结果。 */
export interface SequenceLayout {
  kind: 'sequence';
  participants: SequenceParticipantLayout[];
  messages: SequenceMessageLayout[];
  lifelines: SequenceLifelineLayout[];
  viewBox: ViewBox;
  width: number;
  height: number;
}

const PARTICIPANT_FONT_SIZE = 13;
const PARTICIPANT_LINE_HEIGHT = 18;
const PARTICIPANT_MAX_TEXT_WIDTH = 132;
const PARTICIPANT_PADDING_X = 14;
const PARTICIPANT_PADDING_Y = 10;
const PARTICIPANT_MIN_WIDTH = 96;
const PARTICIPANT_MAX_WIDTH = 160;
const PARTICIPANT_MIN_HEIGHT = 44;
const SLOT_MIN_WIDTH = 180;
const SLOT_GAP = 24;
const MESSAGE_FONT_SIZE = 12;
const MESSAGE_LINE_HEIGHT = 16;
const MESSAGE_MAX_TEXT_WIDTH = 150;
const MESSAGE_PADDING_X = 6;
const MESSAGE_PADDING_Y = 3;
const MESSAGE_LABEL_GAP = 10;
const MESSAGE_ROW_TAIL = 14;
const SELF_LOOP_WIDTH = 42;
const SELF_LOOP_HALF_HEIGHT = 10;
const SELF_LOOP_LABEL_OFFSET = 54;
const SELF_LOOP_ROW_MIN_HEIGHT = 54;
const SELF_LOOP_ROW_PADDING = 20;
const HEADER_TOP = 16;
const LIFELINE_TOP_GAP = 10;
const HEADER_TO_MESSAGES = 22;
const LIFELINE_BOTTOM_GAP = 8;
const BOTTOM_PADDING = 22;
const HORIZONTAL_MARGIN = 16;

interface PreparedParticipant {
  id: string;
  label: string;
  lines: string[];
  textWidth: number;
  textHeight: number;
  width: number;
  height: number;
}

function prepareParticipant(id: string, label: string): PreparedParticipant {
  const text = wrapDiagramText(label, {
    fontSize: PARTICIPANT_FONT_SIZE,
    lineHeight: PARTICIPANT_LINE_HEIGHT,
    maxWidth: PARTICIPANT_MAX_TEXT_WIDTH,
  });
  return {
    id,
    label,
    lines: text.lines,
    textWidth: text.width,
    textHeight: text.height,
    width: Math.max(
      PARTICIPANT_MIN_WIDTH,
      Math.min(PARTICIPANT_MAX_WIDTH, Math.ceil(text.width) + PARTICIPANT_PADDING_X * 2),
    ),
    height: Math.max(PARTICIPANT_MIN_HEIGHT, Math.ceil(text.height) + PARTICIPANT_PADDING_Y * 2),
  };
}

/**
 * 计算时序图的参与者列、生命线、消息行与标签位置。
 *
 * 返回全部 SVG 几何与视口。给定相同规格始终返回相同结果。不读取 DOM。
 */
export function layoutSequenceDiagram(spec: SequenceDiagramSpec): SequenceLayout {
  const prepared = spec.participants.map((participant) =>
    prepareParticipant(participant.id, participant.label),
  );
  const maxBoxWidth = Math.max(0, ...prepared.map((participant) => participant.width));
  const maxBoxHeight = Math.max(0, ...prepared.map((participant) => participant.height));
  const slotWidth = Math.max(SLOT_MIN_WIDTH, maxBoxWidth + SLOT_GAP * 2);
  const totalSlotsWidth = HORIZONTAL_MARGIN * 2 + spec.participants.length * slotWidth;
  const headerBottom = HEADER_TOP + maxBoxHeight;
  const lifelineTop = headerBottom + LIFELINE_TOP_GAP;

  const participants: SequenceParticipantLayout[] = prepared.map((participant, index) => {
    const x = HORIZONTAL_MARGIN + slotWidth / 2 + index * slotWidth;
    return {
      id: participant.id,
      label: participant.label,
      lines: participant.lines,
      x,
      top: HEADER_TOP,
      width: participant.width,
      height: participant.height,
      fontSize: PARTICIPANT_FONT_SIZE,
      lineHeight: PARTICIPANT_LINE_HEIGHT,
      labelTop: HEADER_TOP + (participant.height - participant.textHeight) / 2,
    };
  });

  const participantX = new Map(participants.map((participant) => [participant.id, participant.x]));
  const messages: SequenceMessageLayout[] = [];
  let cursor = headerBottom + HEADER_TO_MESSAGES;
  let maxRight = totalSlotsWidth;

  for (const message of spec.messages) {
    const fromX = participantX.get(message.from);
    const toX = participantX.get(message.to);
    if (fromX === undefined || toX === undefined) {
      throw new Error('时序图消息的参与者不存在。');
    }
    const text = wrapDiagramText(message.label, {
      fontSize: MESSAGE_FONT_SIZE,
      lineHeight: MESSAGE_LINE_HEIGHT,
      maxWidth: MESSAGE_MAX_TEXT_WIDTH,
    });
    const labelWidth = Math.ceil(text.width) + MESSAGE_PADDING_X * 2;
    const labelHeight = Math.ceil(text.height) + MESSAGE_PADDING_Y * 2;
    const labelBase = {
      lines: text.lines,
      width: labelWidth,
      height: labelHeight,
      fontSize: MESSAGE_FONT_SIZE,
      lineHeight: MESSAGE_LINE_HEIGHT,
      paddingY: MESSAGE_PADDING_Y,
    };

    if (message.from === message.to) {
      const rowHeight = Math.max(SELF_LOOP_ROW_MIN_HEIGHT, labelHeight + SELF_LOOP_ROW_PADDING);
      const arrowY = cursor + rowHeight / 2;
      const labelTop = cursor + (rowHeight - labelHeight) / 2;
      const labelCenterX = fromX + SELF_LOOP_LABEL_OFFSET + labelWidth / 2;
      const start: Point = {
        x: fromX + 2,
        y: arrowY - SELF_LOOP_HALF_HEIGHT,
      };
      const control1: Point = {
        x: fromX + SELF_LOOP_WIDTH + 4,
        y: arrowY - SELF_LOOP_HALF_HEIGHT,
      };
      const control2: Point = {
        x: fromX + SELF_LOOP_WIDTH + 4,
        y: arrowY + SELF_LOOP_HALF_HEIGHT,
      };
      const end: Point = {
        x: fromX + 6,
        y: arrowY + SELF_LOOP_HALF_HEIGHT,
      };
      const arrow = computeArrow(control2, end);
      const base = arrow?.base ?? end;
      messages.push({
        id: message.id,
        from: message.from,
        to: message.to,
        fromX,
        toX,
        arrowY,
        self: true,
        path: `M ${roundCoordinate(start.x)} ${roundCoordinate(start.y)} C ${roundCoordinate(
          control1.x,
        )} ${roundCoordinate(control1.y)}, ${roundCoordinate(control2.x)} ${roundCoordinate(
          control2.y,
        )}, ${roundCoordinate(base.x)} ${roundCoordinate(base.y)}`,
        arrowPoints: arrow?.points ?? '',
        label: {
          ...labelBase,
          centerX: labelCenterX,
          top: labelTop,
        },
      });
      maxRight = Math.max(maxRight, labelCenterX + labelWidth / 2 + HORIZONTAL_MARGIN);
      cursor += rowHeight;
      continue;
    }

    const rowTop = cursor;
    const arrowY = rowTop + labelHeight + MESSAGE_LABEL_GAP;
    const rowHeight = labelHeight + MESSAGE_LABEL_GAP + MESSAGE_ROW_TAIL;
    const labelCenterX = (fromX + toX) / 2;
    const start: Point = { x: fromX, y: arrowY };
    const tip: Point = { x: toX, y: arrowY };
    const arrow = computeArrow(start, tip);
    messages.push({
      id: message.id,
      from: message.from,
      to: message.to,
      fromX,
      toX,
      arrowY,
      self: false,
      path: polylinePath([start, arrow?.base ?? tip]),
      arrowPoints: arrow?.points ?? '',
      label: {
        ...labelBase,
        centerX: labelCenterX,
        top: rowTop,
      },
    });
    maxRight = Math.max(maxRight, labelCenterX + labelWidth / 2 + HORIZONTAL_MARGIN);
    cursor += rowHeight;
  }

  const lifelineBottom = Math.max(lifelineTop + 20, cursor + LIFELINE_BOTTOM_GAP);
  const height = Math.ceil(lifelineBottom + BOTTOM_PADDING);
  const width = Math.ceil(Math.max(totalSlotsWidth, maxRight));
  const lifelines: SequenceLifelineLayout[] = participants.map((participant) => ({
    x: participant.x,
    top: lifelineTop,
    bottom: lifelineBottom,
  }));
  const viewBox: ViewBox = { x: 0, y: 0, width, height };
  return {
    kind: 'sequence',
    participants,
    messages,
    lifelines,
    viewBox,
    width,
    height,
  };
}
