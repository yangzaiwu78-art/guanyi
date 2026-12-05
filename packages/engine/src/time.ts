// 时区与真太阳时
import { equationOfTime, jdFromDate } from './astro';

export interface WallTime { year: number; month: number; day: number; hour: number; minute: number; second?: number }

/** tz 可为 IANA 时区（如 Asia/Hong_Kong）或固定偏移（如 +08:00） */
export function tzOffsetMinutes(utcMs: number, tz: string): number {
  const fixed = /^([+-])(\d{1,2}):?(\d{2})?$/.exec(tz);
  if (fixed) return (fixed[1] === '-' ? -1 : 1) * (Number(fixed[2]) * 60 + Number(fixed[3] || 0));
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  });
  const p: Record<string, number> = {};
  if (typeof dtf.formatToParts === 'function') {
    for (const part of dtf.formatToParts(new Date(utcMs))) if (part.type !== 'literal') p[part.type] = Number(part.value);
  } else {
    // 部分移动端 JS 引擎不支持 formatToParts：解析 "M/D/YYYY, HH:MM:SS"
    const m = /(\d+)\/(\d+)\/(\d+),?\s+(\d+):(\d+):(\d+)/.exec(dtf.format(new Date(utcMs)))!;
    Object.assign(p, { month: +m[1], day: +m[2], year: +m[3], hour: +m[4] % 24, minute: +m[5], second: +m[6] });
  }
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(utcMs / 1000) * 1000) / 60000);
}

/** 当地钟表时间 → UTC 毫秒（自动处理夏令时，如中国 1986–1991、香港历史夏令时） */
export function wallTimeToUtc(t: WallTime, tz: string): number {
  const guess = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second ?? 0);
  const o1 = tzOffsetMinutes(guess, tz);
  let utc = guess - o1 * 60000;
  const o2 = tzOffsetMinutes(utc, tz);
  if (o2 !== o1) utc = guess - o2 * 60000;
  return utc;
}

export function utcToWall(utcMs: number, offsetMinutes: number): WallTime {
  const d = new Date(utcMs + offsetMinutes * 60000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds() };
}

export interface SolarTimeInfo {
  /** 真太阳时（以 WallTime 表示） */
  trueSolar: WallTime;
  /** 经度时差（分钟） */
  longitudeCorrection: number;
  /** 均时差（分钟） */
  equationOfTime: number;
  /** 当地标准时（含夏令时）与 UTC 的偏移（分钟） */
  zoneOffset: number;
}

/** 由 UTC 时刻和经度求真太阳时 */
export function trueSolarTime(utcMs: number, longitude: number, zoneOffset: number): SolarTimeInfo {
  const eot = equationOfTime(jdFromDate(new Date(utcMs)));
  const lonMin = longitude * 4; // 相对 UTC 的平太阳时偏移
  const trueSolar = utcToWall(utcMs + (lonMin + eot) * 60000, 0);
  return { trueSolar, longitudeCorrection: lonMin - zoneOffset, equationOfTime: eot, zoneOffset };
}

export const pad2 = (n: number) => String(n).padStart(2, '0');
export const fmtWall = (w: WallTime) => `${w.year}-${pad2(w.month)}-${pad2(w.day)} ${pad2(w.hour)}:${pad2(w.minute)}`;
