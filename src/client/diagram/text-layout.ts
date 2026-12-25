import { roundCoordinate } from './geometry';

/**
 * 图示文本的确定性换行与尺寸估算。
 *
 * 不调用 DOM 测量 API，也不依赖字体文件。宽度按字符类别估算并保留余量，使相同标签在
 * 任意环境下得到相同的换行、节点尺寸与布局输入。
 */

/** 文本换行参数。 */
export interface TextWrapOptions {
  /** 字号，单位为 px。 */
  fontSize: number;
  /** 行高，单位为 px。 */
  lineHeight: number;
  /** 单行最大估算宽度，单位为 px。 */
  maxWidth: number;
}

/** 换行后的文本与估算尺寸。 */
export interface TextLayout {
  lines: string[];
  /** 最长行的估算宽度，单位为 px。 */
  width: number;
  /** 行数乘以行高，单位为 px。 */
  height: number;
}

const WIDE_RANGES: readonly (readonly [number, number])[] = [
  [0x1100, 0x115f],
  [0x2e80, 0xa4cf],
  [0xac00, 0xd7a3],
  [0xf900, 0xfaff],
  [0xfe30, 0xfe4f],
  [0xff00, 0xff60],
  [0xffe0, 0xffe6],
  [0x1f300, 0x1faff],
];

/** 渲染字体宽度与估算值的安全余量。 */
const MEASURE_SLACK = 1.04;

function isWideCharacter(codePoint: number): boolean {
  return WIDE_RANGES.some(([start, end]) => codePoint >= start && codePoint <= end);
}

function isWhitespace(character: string): boolean {
  return /\s/u.test(character);
}

function characterWidthUnits(character: string): number {
  if (isWhitespace(character)) {
    return 0.32;
  }
  const codePoint = character.codePointAt(0) ?? 0;
  if (isWideCharacter(codePoint)) {
    return 1;
  }
  if (/[A-Z]/.test(character)) {
    return 0.68;
  }
  if (/[0-9]/.test(character)) {
    return 0.58;
  }
  if (/[a-z]/.test(character)) {
    return 0.56;
  }
  if (/[.,:;'`|!ilI]/.test(character)) {
    return 0.32;
  }
  return 0.58;
}

function measureWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const character of text) {
    units += characterWidthUnits(character);
  }
  return units * fontSize * MEASURE_SLACK;
}

/**
 * 估算一段文本的渲染宽度。
 *
 * 用于为徽标等不换行文本预留宽度。相同文本与字号始终得到相同的整数像素值。
 */
export function measureDiagramText(text: string, fontSize: number): number {
  return Math.ceil(measureWidth(text, fontSize));
}

interface TextToken {
  value: string;
  space: boolean;
}

function tokenize(paragraph: string): TextToken[] {
  const tokens: TextToken[] = [];
  let word = '';
  const flushWord = (): void => {
    if (word.length > 0) {
      tokens.push({ value: word, space: false });
      word = '';
    }
  };
  for (const character of paragraph) {
    if (isWhitespace(character)) {
      flushWord();
      const last = tokens[tokens.length - 1];
      if (last !== undefined && !last.space) {
        tokens.push({ value: ' ', space: true });
      }
      continue;
    }
    const codePoint = character.codePointAt(0) ?? 0;
    if (isWideCharacter(codePoint)) {
      flushWord();
      tokens.push({ value: character, space: false });
      continue;
    }
    word += character;
  }
  flushWord();
  return tokens;
}

function wrapParagraph(paragraph: string, maxWidth: number, fontSize: number): string[] {
  const tokens = tokenize(paragraph);
  const lines: string[] = [];
  let line = '';
  let lineWidth = 0;
  const flushLine = (): void => {
    const trimmed = line.trimEnd();
    if (trimmed.length > 0) {
      lines.push(trimmed);
    }
    line = '';
    lineWidth = 0;
  };

  for (const token of tokens) {
    if (token.space) {
      if (line.length === 0) {
        continue;
      }
      const spaceWidth = measureWidth(' ', fontSize);
      if (lineWidth + spaceWidth <= maxWidth) {
        line += ' ';
        lineWidth += spaceWidth;
      } else {
        flushLine();
      }
      continue;
    }

    const tokenWidth = measureWidth(token.value, fontSize);
    if (tokenWidth > maxWidth) {
      for (const character of token.value) {
        const characterWidth = measureWidth(character, fontSize);
        if (line.length > 0 && lineWidth + characterWidth > maxWidth) {
          flushLine();
        }
        line += character;
        lineWidth += characterWidth;
      }
      continue;
    }

    if (line.length > 0 && lineWidth + tokenWidth > maxWidth) {
      flushLine();
    }
    line += token.value;
    lineWidth += tokenWidth;
  }
  flushLine();

  if (lines.length === 0) {
    lines.push('');
  }
  return lines;
}

/**
 * 将图示标签换行为可绘制文本行。
 *
 * 按显式换行符分段，段内中文按字断行、拉丁词尽量整体换行，超长词再按字符拆分。返回值
 * 只依赖入参，不读取 DOM。
 */
export function wrapDiagramText(text: string, options: TextWrapOptions): TextLayout {
  const paragraphs = text
    .split(/\r?\n/u)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
  const sourceParagraphs = paragraphs.length > 0 ? paragraphs : [''];
  const lines: string[] = [];
  for (const paragraph of sourceParagraphs) {
    lines.push(...wrapParagraph(paragraph, options.maxWidth, options.fontSize));
  }
  const longestLine = Math.max(0, ...lines.map((line) => measureWidth(line, options.fontSize)));
  return {
    lines,
    width: Math.ceil(longestLine),
    height: lines.length * options.lineHeight,
  };
}

/**
 * 计算一行文本在给定文本块顶边下的基线纵坐标。
 *
 * 以行高和字号的近似中心定位，不依赖 `dominant-baseline`。
 */
export function textLineBaseline(
  top: number,
  lineIndex: number,
  lineHeight: number,
  fontSize: number,
): number {
  return roundCoordinate(top + lineIndex * lineHeight + lineHeight / 2 + fontSize * 0.35);
}
