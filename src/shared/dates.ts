import {
  INITIAL_REVIEW_INTERVAL_DAYS,
  MASTERED_MIN_INTERVAL_DAYS,
  MAX_REVIEW_INTERVAL_DAYS,
  NOT_MASTERED_INTERVAL_DAYS,
  PARTIALLY_MASTERED_INTERVAL_DAYS,
  REVIEW_RATINGS,
} from "./constants";
import type { DateKey, ReviewRating, UtcInstant } from "./types";

/**
 * 日历日、时区、UTC 时刻与复习调度。
 *
 * 日期加减按年月日分量在 UTC 日历上完成，不使用毫秒累加，不受运行环境本地时区影响。
 * 所有函数均为纯函数，只依赖 ECMAScript 与 ECMA-402，不依赖 Node 或 DOM。
 */

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const UTC_INSTANT_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/;
const OFFSET_TIME_ZONE_PATTERN = /^[+-]/;

/** 一次评分后的复习调度结果。 */
export interface ReviewSchedule {
  intervalDays: number;
  dueOn: DateKey;
}

/** `nextReviewSchedule` 的对象参数。 */
export interface NextReviewScheduleInput {
  rating: ReviewRating;
  /** 实际复习日，按该日起算下次到期日。 */
  reviewedOn: DateKey;
  /** 上次复习间隔，首次评分为 1。 */
  previousIntervalDays?: number;
}

function isValidYmd(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function formatDateKey(year: number, month: number, day: number): DateKey {
  if (year < 0 || year > 9999) {
    throw new RangeError("日期超出支持范围，年份必须为 0000 至 9999。");
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

interface DateParts {
  year: number;
  month: number;
  day: number;
}

function requireDateKeyParts(value: DateKey, label: string): DateParts {
  const match = typeof value === "string" ? DATE_KEY_PATTERN.exec(value) : null;
  if (!match) {
    throw new RangeError(`${label}必须为有效的 YYYY-MM-DD 日期。`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidYmd(year, month, day)) {
    throw new RangeError(`${label}必须为有效的 YYYY-MM-DD 日期。`);
  }
  return { year, month, day };
}

/**
 * 判断值是否为有效的 `YYYY-MM-DD` 本地日历日。
 *
 * 校验真实公历日期，拒绝 `2026-02-30` 等不存在的日期。
 */
export function isDateKey(value: unknown): value is DateKey {
  return typeof value === "string" && isValidDateKeyText(value);
}

function isValidDateKeyText(value: string): boolean {
  const match = DATE_KEY_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  return isValidYmd(Number(match[1]), Number(match[2]), Number(match[3]));
}

/**
 * 判断值是否为有效的 IANA 时区名称。
 *
 * 拒绝空白、首尾空白、数字偏移量与 Intl 无法识别的名称。`UTC` 与 IANA 链接名称可用。
 */
export function isValidTimeZone(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.trim() !== value
  ) {
    return false;
  }
  if (OFFSET_TIME_ZONE_PATTERN.test(value)) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(0);
    return true;
  } catch {
    return false;
  }
}

/**
 * 判断字符串是否为 UTC ISO 8601 时刻，如 `2026-01-01T00:00:00.000Z`。
 *
 * 只接受 `Z` 结尾的 UTC 表示，毫秒可省略。校验真实日期与时分秒范围。
 */
export function isUtcInstant(value: unknown): value is UtcInstant {
  if (typeof value !== "string") {
    return false;
  }
  const match = UTC_INSTANT_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  return (
    isValidYmd(year, month, day) &&
    hour >= 0 &&
    hour <= 23 &&
    minute >= 0 &&
    minute <= 59 &&
    second >= 0 &&
    second <= 59
  );
}

/**
 * 将 Date、时刻字符串或毫秒时间戳规范化为 UTC ISO 8601。
 *
 * 输入无法解析为有效时刻时抛出 `RangeError`。
 */
export function toUtcInstant(value: Date | string | number): UtcInstant {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError("时刻必须为有效的 Date 或可解析的日期字符串。");
  }
  return date.toISOString();
}

/**
 * 计算某一时刻在指定 IANA 时区下的本地日历日。
 *
 * 只读取该时区的年月日分量。不使用运行环境本地时区，也不做毫秒加减。
 *
 * @param now 时刻，接受 Date、可解析日期字符串或毫秒时间戳。
 * @param timeZone IANA 时区名称。
 * @returns `YYYY-MM-DD`。
 * @throws {RangeError} 时区无效或时刻无法解析时。
 */
export function dateKeyInTimeZone(
  now: Date | string | number,
  timeZone: string,
): DateKey {
  if (!isValidTimeZone(timeZone)) {
    throw new RangeError("timeZone 必须为有效的 IANA 时区名称。");
  }
  const date = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError("now 必须为有效时刻。");
  }
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    calendar: "gregory",
    numberingSystem: "latn",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  let year: number | undefined;
  let month: number | undefined;
  let day: number | undefined;
  for (const part of formatter.formatToParts(date)) {
    if (part.type === "year") {
      year = Number(part.value);
    } else if (part.type === "month") {
      month = Number(part.value);
    } else if (part.type === "day") {
      day = Number(part.value);
    }
  }
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    !isValidYmd(year, month, day)
  ) {
    throw new RangeError("无法计算该时刻的本地日期。");
  }
  return formatDateKey(year, month, day);
}

/**
 * 在日历日上增减天数。
 *
 * 按日期分量相加，跨越月末、闰年与夏令时边界时结果稳定。`days` 可为负。
 *
 * @param dateKey 起始 `YYYY-MM-DD`。
 * @param days 增减天数，必须为安全整数。
 * @throws {RangeError} 日期或天数无效，或结果年份超出 0000 至 9999 时。
 */
export function addCalendarDays(dateKey: DateKey, days: number): DateKey {
  const parts = requireDateKeyParts(dateKey, "起始日期");
  if (!Number.isSafeInteger(days)) {
    throw new RangeError("增减天数必须为安全整数。");
  }
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(parts.year, parts.month - 1, parts.day);
  date.setUTCDate(date.getUTCDate() + days);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError("日期超出支持范围。");
  }
  return formatDateKey(
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
  );
}

/** 判断值是否为三档复习评分之一。 */
export function isReviewRating(value: unknown): value is ReviewRating {
  return (
    typeof value === "string" &&
    (REVIEW_RATINGS as readonly string[]).includes(value)
  );
}

/**
 * 计算一次复习评分后的间隔与下次到期日。
 *
 * 未掌握为 1 天，部分掌握为 3 天，已掌握为 `min(180, max(7, previousIntervalDays × 2))` 天，
 * 到期日自 `reviewedOn` 起按日历日相加。首次评分时 `previousIntervalDays` 为 1。
 *
 * 支持对象参数与位置参数。位置参数推荐 `(rating, reviewedOn, previousIntervalDays)`，
 * 也接受 `(rating, previousIntervalDays, reviewedOn)` 与 `(reviewedOn, rating, previousIntervalDays)`。
 *
 * @throws {RangeError} 评分、日期或间隔无效时。
 */
export function nextReviewSchedule(
  input: NextReviewScheduleInput,
): ReviewSchedule;
export function nextReviewSchedule(
  rating: ReviewRating,
  reviewedOn: DateKey,
  previousIntervalDays?: number,
): ReviewSchedule;
export function nextReviewSchedule(
  rating: ReviewRating,
  previousIntervalDays: number,
  reviewedOn: DateKey,
): ReviewSchedule;
export function nextReviewSchedule(
  reviewedOn: DateKey,
  rating: ReviewRating,
  previousIntervalDays?: number,
): ReviewSchedule;
export function nextReviewSchedule(
  first: NextReviewScheduleInput | ReviewRating | DateKey,
  second?: ReviewRating | DateKey | number,
  third?: DateKey | number,
): ReviewSchedule {
  let rating: ReviewRating | undefined;
  let reviewedOn: DateKey | undefined;
  let previousIntervalDays: number = INITIAL_REVIEW_INTERVAL_DAYS;

  if (typeof first === "object" && first !== null) {
    rating = first.rating;
    reviewedOn = first.reviewedOn;
    previousIntervalDays =
      first.previousIntervalDays ?? INITIAL_REVIEW_INTERVAL_DAYS;
  } else if (isReviewRating(first)) {
    rating = first;
    if (typeof second === "string" && typeof third === "number") {
      reviewedOn = second;
      previousIntervalDays = third;
    } else if (typeof second === "number" && typeof third === "string") {
      previousIntervalDays = second;
      reviewedOn = third;
    } else if (typeof second === "string" && third === undefined) {
      reviewedOn = second;
    } else {
      throw new RangeError("复习评分的日期或上次间隔无效。");
    }
  } else if (typeof first === "string" && isDateKey(first)) {
    reviewedOn = first;
    if (isReviewRating(second)) {
      rating = second;
      if (typeof third === "number") {
        previousIntervalDays = third;
      } else if (third !== undefined) {
        throw new RangeError("上次复习间隔必须为正整数。");
      }
    }
  }

  if (rating === undefined) {
    throw new RangeError("复习评分无效。");
  }
  if (reviewedOn === undefined || !isDateKey(reviewedOn)) {
    throw new RangeError("复习日期必须为有效的 YYYY-MM-DD 日期。");
  }
  if (!Number.isSafeInteger(previousIntervalDays) || previousIntervalDays < 1) {
    throw new RangeError("上次复习间隔必须为正整数。");
  }

  let intervalDays: number;
  switch (rating) {
    case "not_mastered":
      intervalDays = NOT_MASTERED_INTERVAL_DAYS;
      break;
    case "partially_mastered":
      intervalDays = PARTIALLY_MASTERED_INTERVAL_DAYS;
      break;
    case "mastered":
      intervalDays = Math.min(
        MAX_REVIEW_INTERVAL_DAYS,
        Math.max(MASTERED_MIN_INTERVAL_DAYS, previousIntervalDays * 2),
      );
      break;
  }

  return { intervalDays, dueOn: addCalendarDays(reviewedOn, intervalDays) };
}
