import { dateKeyInTimeZone } from '../shared/pure';

/**
 * 本地日界线计时。
 *
 * 以请求使用的 IANA 时区的本地日历日为准，夏令时切换日可能为 23 或 25 小时，不按固定
 * 24 小时估算。
 */

const SEARCH_SPAN_MS = 48 * 60 * 60 * 1000;

/**
 * 计算从 `now` 到下一个本地日历日的毫秒数。
 *
 * 在 `now` 与 `now + 48h` 之间二分定位本地日期首次变化的 UTC 时刻，兼容 23 小时与 25 小时
 * 的夏令时切换日。返回值为该时刻到 `now` 的间隔加 500 毫秒缓冲，且至少 1000 毫秒。时区
 * 或时刻无效时回退 60 秒。
 *
 * @param now 当前时刻。
 * @param timeZone IANA 时区名称。
 * @returns 距下一个本地日界线的正毫秒数。
 */
export function millisUntilNextLocalMidnight(now: Date, timeZone: string): number {
  try {
    const start = now.getTime();
    const currentDay = dateKeyInTimeZone(now, timeZone);
    const highLimit = start + SEARCH_SPAN_MS;
    if (dateKeyInTimeZone(new Date(highLimit), timeZone) === currentDay) {
      throw new RangeError('未能定位下一个本地日期。');
    }
    let low = start;
    let high = highLimit;
    while (high - low > 1) {
      const middle = low + Math.floor((high - low) / 2);
      if (dateKeyInTimeZone(new Date(middle), timeZone) === currentDay) {
        low = middle;
      } else {
        high = middle;
      }
    }
    return Math.max(1000, high - start + 500);
  } catch {
    return 60_000;
  }
}
