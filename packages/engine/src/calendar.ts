// 历法：节气、农历（定朔定气，依 GB/T 33661-2017 规则）、干支
import { julianDay, newMoonIndexBefore, newMoonJd, solarLongitude, solarTermInYear, ttFromUt, jdFromDate } from './astro';
import { BRANCHES, STEMS, ZODIAC, ganzhiName, mod } from './constants';

/** 以黄经度数为键的二十四节气名 */
export const JIEQI_BY_ANGLE: Record<number, string> = {
  0: '春分', 15: '清明', 30: '谷雨', 45: '立夏', 60: '小满', 75: '芒种', 90: '夏至', 105: '小暑', 120: '大暑', 135: '立秋', 150: '处暑', 165: '白露',
  180: '秋分', 195: '寒露', 210: '霜降', 225: '立冬', 240: '小雪', 255: '大雪', 270: '冬至', 285: '小寒', 300: '大寒', 315: '立春', 330: '雨水', 345: '惊蛰',
};
/** 一年内的节气顺序（从小寒开始） */
export const JIEQI_ORDER = [285, 300, 315, 330, 345, 0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240, 255, 270];
export const isJie = (angle: number) => mod(angle - 315, 30) === 0; // 立春、惊蛰…为“节”

/** 历法时区（小时）：1929 年前以北京地方平时，之后为东八区 */
const calendarTz = (year: number) => (year < 1929 ? 116.4083 / 15 : 8);

/** UT 儒略日 → 北京（历法时区）日序号（等于该日的儒略日数 JDN） */
export const chinaDayNumber = (jdUt: number) => {
  const y = 2000 + (jdUt - 2451545) / 365.25;
  return Math.floor(jdUt + 0.5 + calendarTz(y) / 24);
};
export const jdnFromYmd = (y: number, m: number, d: number) => Math.floor(julianDay(y, m, d) + 0.5);
export function ymdFromJdn(jdn: number) {
  const d = new Date((jdn - 2440588) * 86400000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}
export const weekdayOfJdn = (jdn: number) => mod(jdn + 1, 7); // 0=周日

export interface SolarTerm { name: string; angle: number; jd: number; utcMs: number; jdn: number }

const termCache = new Map<string, SolarTerm>();
export function solarTerm(year: number, angle: number): SolarTerm {
  const key = `${year}:${angle}`;
  let t = termCache.get(key);
  if (!t) {
    const jd = solarTermInYear(year, angle);
    t = { name: JIEQI_BY_ANGLE[angle], angle, jd, utcMs: Math.round((jd - 2440587.5) * 86400000), jdn: chinaDayNumber(jd) };
    termCache.set(key, t);
  }
  return t;
}
/** 某公历年的 24 个节气（按时间顺序） */
export const solarTermsOfYear = (year: number) => JIEQI_ORDER.map((a) => solarTerm(year, a));

// ---------- 农历 ----------
export interface LunarMonth { lunarYear: number; month: number; leap: boolean; start: number; end: number; days: number }
const suiCache = new Map<number, LunarMonth[]>();

/** 岁：从 Y-1 年冬至所在月（十一月）开始，到 Y 年冬至所在月之前 */
function sui(Y: number): LunarMonth[] {
  const cached = suiCache.get(Y);
  if (cached) return cached;
  const ws0 = solarTerm(Y - 1, 270).jdn;
  const ws1 = solarTerm(Y, 270).jdn;
  const nmDay = (k: number) => chinaDayNumber(newMoonJd(k));
  const firstK = (wsDay: number) => {
    let k = newMoonIndexBefore(solarTerm(wsDay === ws0 ? Y - 1 : Y, 270).jd + 1);
    while (nmDay(k) > wsDay) k--;
    while (nmDay(k + 1) <= wsDay) k++;
    return k;
  };
  const k0 = firstK(ws0);
  const k1 = firstK(ws1);
  const n = k1 - k0;
  // 中气日（冬至、大寒、雨水……小雪、冬至）
  const zq: number[] = [solarTerm(Y - 1, 270).jdn, solarTerm(Y, 300).jdn];
  for (const a of [330, 0, 30, 60, 90, 120, 150, 180, 210, 240, 270]) zq.push(solarTerm(Y, a).jdn);
  const months: LunarMonth[] = [];
  let leapFound = n !== 13;
  let num = 11;
  for (let i = 0; i < n; i++) {
    const start = nmDay(k0 + i);
    const end = nmDay(k0 + i + 1) - 1;
    let leap = false;
    if (!leapFound && i > 0 && !zq.some((z) => z >= start && z <= end)) { leap = true; leapFound = true; }
    if (i > 0 && !leap) num = num === 12 ? 1 : num + 1;
    months.push({ lunarYear: 0, month: num, leap, start, end, days: end - start + 1 });
  }
  // 正月之前的十一、十二月属于上一农历年
  let seenFirst = false;
  for (const m of months) {
    if (m.month === 1 && !m.leap) seenFirst = true;
    m.lunarYear = seenFirst ? Y : Y - 1;
  }
  suiCache.set(Y, months);
  return months;
}

export const LUNAR_MONTH_NAMES = ['', '正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];
const DAY_PREFIX = ['初', '十', '廿', '三'];
const NUM_CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
export function lunarDayName(d: number) {
  if (d === 10) return '初十';
  if (d === 20) return '二十';
  if (d === 30) return '三十';
  return DAY_PREFIX[Math.floor(d / 10)] + NUM_CN[d % 10];
}

export interface LunarDate {
  year: number; month: number; day: number; leap: boolean; monthDays: number;
  yearGanzhi: string; zodiac: string; monthName: string; dayName: string; text: string;
}

export function lunarFromJdn(jdn: number): LunarDate {
  const { year } = ymdFromJdn(jdn);
  let months = sui(year);
  if (jdn > months[months.length - 1].end) months = sui(year + 1);
  else if (jdn < months[0].start) months = sui(year - 1);
  const m = months.find((x) => jdn >= x.start && jdn <= x.end);
  if (!m) throw new Error('lunar month not found');
  const day = jdn - m.start + 1;
  const ygz = mod(m.lunarYear - 4, 60);
  const monthName = (m.leap ? '闰' : '') + LUNAR_MONTH_NAMES[m.month] + '月';
  return {
    year: m.lunarYear, month: m.month, day, leap: m.leap, monthDays: m.days,
    yearGanzhi: ganzhiName(ygz), zodiac: ZODIAC[mod(m.lunarYear - 4, 12)], monthName, dayName: lunarDayName(day),
    text: `${ganzhiName(ygz)}年${monthName}${lunarDayName(day)}`,
  };
}

/** 农历 → 公历 JDN */
export function jdnFromLunar(lunarYear: number, month: number, day: number, leap = false): number {
  for (const Y of [lunarYear, lunarYear + 1]) {
    const m = sui(Y).find((x) => x.lunarYear === lunarYear && x.month === month && x.leap === leap);
    if (m) {
      if (day < 1 || day > m.days) throw new Error(`农历${month}月只有${m.days}天`);
      return m.start + day - 1;
    }
  }
  throw new Error(leap ? `${lunarYear}年没有闰${month}月` : '农历日期无效');
}
/** 某农历年的闰月（0 表示无闰月） */
export function leapMonthOf(lunarYear: number): number {
  for (const Y of [lunarYear, lunarYear + 1]) {
    const m = sui(Y).find((x) => x.lunarYear === lunarYear && x.leap);
    if (m) return m.month;
  }
  return 0;
}

// ---------- 干支 ----------
export const dayGanzhiIndex = (jdn: number) => mod(jdn + 49, 60);

/** 某时刻（UTC 毫秒）所属的干支年（以立春为界）序号 */
export function yearGanzhiIndexAt(utcMs: number): { index: number; year: number } {
  const d = new Date(utcMs + 8 * 3600000);
  let y = d.getUTCFullYear();
  if (utcMs < solarTerm(y, 315).utcMs) y -= 1;
  return { index: mod(y - 4, 60), year: y };
}

/** 某时刻的节令月：返回月支、月序（寅=0）及所在节、下一节 */
export function monthInfoAt(utcMs: number) {
  const jd = jdFromDate(new Date(utcMs));
  const lon = solarLongitude(ttFromUt(jd));
  const monthIdx = Math.floor(mod(lon - 315, 360) / 30); // 寅月=0
  const branch = mod(monthIdx + 2, 12);
  const jieAngle = mod(315 + monthIdx * 30, 360);
  const d = new Date(utcMs + 8 * 3600000);
  const y = d.getUTCFullYear();
  // 找到本月节（在 utcMs 之前最近的一个）与下一个节
  const candidates: SolarTerm[] = [];
  for (const yy of [y - 1, y, y + 1]) for (let a = 0; a < 360; a += 30) candidates.push(solarTerm(yy, mod(315 + a, 360)));
  candidates.sort((a, b) => a.utcMs - b.utcMs);
  const idx = candidates.findIndex((t) => t.utcMs > utcMs);
  const prevJie = candidates[idx - 1];
  const nextJie = candidates[idx];
  return { monthIndex: monthIdx, branch, solarLongitude: lon, jieAngle, prevJie, nextJie };
}

/** 月干：五虎遁 */
export const monthStem = (yearStem: number, monthIndex: number) => mod((yearStem % 5) * 2 + 2 + monthIndex, 10);
/** 时干：五鼠遁 */
export const hourStem = (dayStem: number, hourBranch: number) => mod((dayStem % 5) * 2 + hourBranch, 10);
export const hourBranchOf = (hour: number) => Math.floor((hour + 1) / 2) % 12;

export const FESTIVALS_LUNAR: Record<string, string> = { '1-1': '春节', '1-15': '元宵节', '2-2': '龙抬头', '5-5': '端午节', '7-7': '七夕', '7-15': '中元节', '8-15': '中秋节', '9-9': '重阳节', '12-8': '腊八节', '12-23': '北方小年' };

export function festivalsOf(jdn: number): string[] {
  const res: string[] = [];
  const l = lunarFromJdn(jdn);
  if (!l.leap) {
    const f = FESTIVALS_LUNAR[`${l.month}-${l.day}`];
    if (f) res.push(f);
    if (l.month === 12 && l.day === l.monthDays) res.push('除夕');
  }
  const { year } = ymdFromJdn(jdn);
  for (const a of [15, 270]) if (solarTerm(year, a).jdn === jdn) res.push(a === 15 ? '清明节' : '冬至节');
  return res;
}
/** 当日交节（如有） */
export function solarTermOnDay(jdn: number): SolarTerm | undefined {
  const { year } = ymdFromJdn(jdn);
  return solarTermsOfYear(year).find((t) => t.jdn === jdn);
}
export { STEMS, BRANCHES };
