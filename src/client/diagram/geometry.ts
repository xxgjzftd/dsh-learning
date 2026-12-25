/**
 * 图示布局共用的几何计算。
 *
 * 所有坐标、路径与边界均为确定性纯计算，不读取 DOM、随机数或环境状态。
 */

/** 二维坐标。 */
export interface Point {
  x: number;
  y: number;
}

/** 轴对齐边界。 */
export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** SVG 视口矩形。 */
export interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 箭头几何：线段终点与三角形顶点。 */
export interface ArrowGeometry {
  /** 箭头底边中心，线段应在此结束。 */
  base: Point;
  /** 三角形 `points` 属性文本。 */
  points: string;
}

const COORDINATE_PRECISION = 100;

/** 将坐标保留两位小数，保证相同输入产生相同输出。 */
export function roundCoordinate(value: number): number {
  return Math.round(value * COORDINATE_PRECISION) / COORDINATE_PRECISION;
}

/** 将点格式化为 SVG 坐标文本。 */
export function formatPoint(point: Point): string {
  return `${roundCoordinate(point.x)} ${roundCoordinate(point.y)}`;
}

/** 将折线点序列转换为 SVG 路径。 */
export function polylinePath(points: readonly Point[]): string {
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${formatPoint(point)}`).join(' ');
}

/** 创建空边界。 */
export function createBounds(): Bounds {
  return { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
}

/** 扩展边界以包含一个点。 */
export function includePoint(bounds: Bounds, point: Point): void {
  bounds.minX = Math.min(bounds.minX, point.x);
  bounds.minY = Math.min(bounds.minY, point.y);
  bounds.maxX = Math.max(bounds.maxX, point.x);
  bounds.maxY = Math.max(bounds.maxY, point.y);
}

/** 扩展边界以包含一个矩形。 */
export function includeRect(
  bounds: Bounds,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  includePoint(bounds, { x, y });
  includePoint(bounds, { x: x + width, y: y + height });
}

/**
 * 计算从 `from` 指向 `to` 的箭头。
 *
 * 返回箭头底边中心与三角形 `points` 属性文本。两点距离过近时返回 `null`，由调用方只绘制
 * 线段。箭头长度按线段长度缩短，避免短边被完全覆盖。
 */
export function computeArrow(
  from: Point,
  to: Point,
  headLength = 8,
  headWidth = 7,
): ArrowGeometry | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < 0.01) {
    return null;
  }
  const effectiveLength = Math.min(headLength, length * 0.6);
  const ux = dx / length;
  const uy = dy / length;
  const base: Point = {
    x: to.x - ux * effectiveLength,
    y: to.y - uy * effectiveLength,
  };
  const halfWidth = headWidth / 2;
  const left: Point = {
    x: base.x - uy * halfWidth,
    y: base.y + ux * halfWidth,
  };
  const right: Point = {
    x: base.x + uy * halfWidth,
    y: base.y - ux * halfWidth,
  };
  return {
    base,
    points: `${formatPoint(to)} ${formatPoint(left)} ${formatPoint(right)}`,
  };
}

/** 为边界增加留白并取整为可用的 SVG 视口。 */
export function toViewBox(bounds: Bounds, padding: number): ViewBox {
  const x = Math.floor(bounds.minX - padding);
  const y = Math.floor(bounds.minY - padding);
  const right = Math.ceil(bounds.maxX + padding);
  const bottom = Math.ceil(bounds.maxY + padding);
  return {
    x,
    y,
    width: Math.max(1, right - x),
    height: Math.max(1, bottom - y),
  };
}
