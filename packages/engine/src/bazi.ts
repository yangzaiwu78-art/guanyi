// 八字排盘：四柱、藏干、十神、纳音、十二长生、神煞、空亡、胎元、命宫、身宫、起运、大运、流年
import {
  BRANCHES, BRANCH_ELEMENT, HIDDEN_STEMS, HIDDEN_WEIGHTS, STEMS, STEM_ELEMENT, ZODIAC, ganzhiIndex, ganzhiName, isYangStem, mod, nayin,
  sanheGroup, tenGod, twelveStage, type Element, type TenGod,
} from './constants';
import {
  dayGanzhiIndex, hourBranchOf, hourStem, jdnFromLunar, jdnFromYmd, lunarFromJdn, monthInfoAt, monthStem, solarTerm, ymdFromJdn, yearGanzhiIndexAt,
  type LunarDate,
} from './calendar';
import { fmtWall, trueSolarTime, tzOffsetMinutes, wallTimeToUtc, type WallTime } from './time';

export type Gender = 'male' | 'female';
export interface BirthInput {
  calendar?: 'solar' | 'lunar';
  year: number; month: number; day: number; hour?: number; minute?: number;
  /** 农历闰月 */
  leap?: boolean;
  /** IANA 时区或 +08:00 格式，默认 Asia/Shanghai */
  timezone?: string;
  /** 出生地经度（东经为正），提供后按真太阳时排盘 */
  longitude?: number;
  latitude?: number;
  placeName?: string;
  gender: Gender;
  /** 时辰不详 */
  hourUnknown?: boolean;
  /** 只知道时辰（时段）：0=早子时 00:00–01:00，1=丑时 … 11=亥时，12=晚子时 23:00–24:00。按所选时辰定时柱，不做真太阳时换算 */
  shichen?: number;
  /** 子时规则：next_day=23 点换日（默认）；split=早晚子时（晚子时日柱不换、时干按次日） */
  ziRule?: 'next_day' | 'split';
  useTrueSolarTime?: boolean;
}

export interface HiddenStem { stem: number; name: string; element: Element; tenGod: TenGod; weight: number }
export interface Pillar {
  key: 'year' | 'month' | 'day' | 'hour';
  label: string;
  index: number; stem: number; branch: number; name: string;
  stemName: string; branchName: string; stemElement: Element; branchElement: Element;
  stemTenGod: TenGod | '日主';
  hidden: HiddenStem[];
  nayin: string;
  /** 日主在此支的十二长生 */
  stage: string;
  /** 本柱天干自坐 */
  selfStage: string;
  kongwang: boolean;
  shensha: string[];
}
export interface LuckPillar { index: number; name: string; stemTenGod: TenGod; branchTenGod: TenGod; startAge: number; endAge: number; startYear: number; endYear: number; nayin: string }

export interface BaziChart {
  input: BirthInput;
  gender: Gender;
  solar: { text: string; utc: string; zoneOffset: number };
  trueSolar?: { text: string; longitudeCorrection: number; equationOfTime: number };
  lunar: LunarDate;
  zodiac: string;
  pillars: Pillar[];
  dayMaster: { stem: number; name: string; element: Element; yinYang: '阳' | '阴' };
  kongwang: { day: string[]; year: string[] };
  taiyuan: { name: string; nayin: string };
  minggong: { name: string; nayin: string };
  shengong: { name: string; nayin: string };
  qiyun: { forward: boolean; years: number; months: number; days: number; startAgeExact: number; startDate: string; basisJie: string; basisJieTime: string; text: string };
  dayun: LuckPillar[];
  jieqi: { prev: { name: string; time: string }; next: { name: string; time: string } };
  hourKnown: boolean;
  /** 若按时段排盘，为所选时段名称 */
  shichenLabel?: string;
}

const PILLAR_LABEL = { year: '年柱', month: '月柱', day: '日柱', hour: '时柱' } as const;

/** 由输入得到出生时刻与排盘用时间 */
export function resolveBirthTime(inp: BirthInput) {
  const tz = inp.timezone || 'Asia/Shanghai';
  let { year, month, day } = inp;
  if (inp.calendar === 'lunar') {
    const ymd = ymdFromJdn(jdnFromLunar(inp.year, inp.month, inp.day, !!inp.leap));
    ({ year, month, day } = ymd);
  }
  const sc = typeof inp.shichen === 'number' && inp.shichen >= 0 && inp.shichen <= 12 ? inp.shichen : undefined;
  const hourKnown = sc !== undefined || (!inp.hourUnknown && inp.hour !== undefined);
  const hh = sc !== undefined ? shichenHour(sc) : { hour: inp.hour ?? 12, minute: inp.minute ?? 0 };
  const wall: WallTime = { year, month, day, hour: hourKnown ? hh.hour : 12, minute: hourKnown ? hh.minute : 0 };
  const utc = wallTimeToUtc(wall, tz);
  const zoneOffset = tzOffsetMinutes(utc, tz);
  const useTrue = inp.useTrueSolarTime !== false && typeof inp.longitude === 'number';
  const ts = useTrue ? trueSolarTime(utc, inp.longitude!, zoneOffset) : undefined;
  // 选择时辰时以所选时辰为准，不再用真太阳时改变时辰
  const chartTime: WallTime = ts && hourKnown && sc === undefined ? ts.trueSolar : wall;
  return { tz, wall, utc, zoneOffset, ts, chartTime, hourKnown, shichen: sc };
}

/** 十三个时段（早子、丑…亥、晚子），附通俗说法 */
export const SHICHEN_OPTIONS = [
  '早子时（00:00–01:00，半夜）', '丑时（01:00–03:00，凌晨）', '寅时（03:00–05:00，黎明前）', '卯时（05:00–07:00，清晨）', '辰时（07:00–09:00，早上）', '巳时（09:00–11:00，上午）',
  '午时（11:00–13:00，中午）', '未时（13:00–15:00，午后）', '申时（15:00–17:00，下午）', '酉时（17:00–19:00，傍晚）', '戌时（19:00–21:00，晚上）', '亥时（21:00–23:00，深夜）', '晚子时（23:00–24:00，半夜）',
];
/** 时段的代表时刻：取该时辰中点（早子 00:30，晚子 23:30） */
export function shichenHour(sc: number) {
  if (sc === 0) return { hour: 0, minute: 30 };
  if (sc === 12) return { hour: 23, minute: 30 };
  return { hour: sc * 2, minute: 0 };
}

export function computeBazi(inp: BirthInput): BaziChart {
  const { wall, utc, zoneOffset, ts, chartTime, hourKnown, shichen } = resolveBirthTime(inp);
  const ziRule = inp.ziRule || 'next_day';

  // 年、月柱以真实时刻对比节气
  const y = yearGanzhiIndexAt(utc);
  const yStem = y.index % 10;
  const mi = monthInfoAt(utc);
  const mStem = monthStem(yStem, mi.monthIndex);
  const mIdx = ganzhiIndex(mStem, mi.branch);

  // 日、时柱以（真太阳）时间为准
  let jdn = jdnFromYmd(chartTime.year, chartTime.month, chartTime.day);
  const lateZi = hourKnown && chartTime.hour >= 23;
  if (lateZi && ziRule === 'next_day') jdn += 1;
  const dIdx = dayGanzhiIndex(jdn);
  const dStem = dIdx % 10;
  let hIdx = -1;
  if (hourKnown) {
    const hb = hourBranchOf(chartTime.hour);
    const stemBase = lateZi && ziRule === 'split' ? (dStem + 1) % 10 : dStem;
    hIdx = ganzhiIndex(hourStem(stemBase, hb), hb);
  }

  const dm = dStem;
  const dayXun = dIdx - (dIdx % 10);
  const kongDay = [mod((dayXun % 12) + 10, 12), mod((dayXun % 12) + 11, 12)];
  const yearXun = y.index - (y.index % 10);
  const kongYear = [mod((yearXun % 12) + 10, 12), mod((yearXun % 12) + 11, 12)];

  const mk = (key: Pillar['key'], idx: number): Pillar => {
    const stem = idx % 10, branch = idx % 12;
    const hs = HIDDEN_STEMS[branch];
    const w = HIDDEN_WEIGHTS[hs.length];
    return {
      key, label: PILLAR_LABEL[key], index: idx, stem, branch, name: ganzhiName(idx),
      stemName: STEMS[stem], branchName: BRANCHES[branch], stemElement: STEM_ELEMENT[stem], branchElement: BRANCH_ELEMENT[branch],
      stemTenGod: key === 'day' ? '日主' : tenGod(dm, stem),
      hidden: hs.map((s, i) => ({ stem: s, name: STEMS[s], element: STEM_ELEMENT[s], tenGod: tenGod(dm, s), weight: w[i] })),
      nayin: nayin(idx), stage: twelveStage(dm, branch), selfStage: twelveStage(stem, branch),
      kongwang: key !== 'day' && kongDay.includes(branch), shensha: [],
    };
  };
  const pillars: Pillar[] = [mk('year', y.index), mk('month', mIdx), mk('day', dIdx)];
  if (hIdx >= 0) pillars.push(mk('hour', hIdx));
  applyShensha(pillars, inp.gender);

  // 胎元：月干进一、月支进三
  const tyIdx = ganzhiIndex(mod(mStem + 1, 10), mod(mi.branch + 3, 12));
  // 命宫、身宫（常用公式：月以寅为1，时以子为1）
  const m1 = mi.monthIndex + 1;
  const h1 = hIdx >= 0 ? (hIdx % 12) + 1 : 7; // 时辰不详按午时
  let mg = 14 - (m1 + h1);
  if (mg <= 0) mg += 12;
  const mgBranch = mod(mg - 1 + 2, 12);
  const sgBranch = mod(2 + (m1 - 1) + (h1 - 1), 12);
  const palaceStem = (b: number) => monthStem(yStem, mod(b - 2, 12));
  const mgIdx = ganzhiIndex(palaceStem(mgBranch), mgBranch);
  const sgIdx = ganzhiIndex(palaceStem(sgBranch), sgBranch);

  // 起运：阳男阴女顺排，阴男阳女逆排
  const forward = isYangStem(yStem) === (inp.gender === 'male');
  const jie = forward ? mi.nextJie : mi.prevJie;
  const diffDays = Math.abs(jie.utcMs - utc) / 86400000;
  const totalMonths = diffDays * 4; // 3 天折 1 年，1 天折 4 个月
  const qyYears = Math.floor(totalMonths / 12);
  const qyMonths = Math.floor(totalMonths % 12);
  const qyDays = Math.floor((totalMonths - Math.floor(totalMonths)) * 30);
  const start = new Date(utc);
  start.setUTCFullYear(start.getUTCFullYear() + qyYears);
  start.setUTCMonth(start.getUTCMonth() + qyMonths);
  start.setUTCDate(start.getUTCDate() + qyDays);
  const birthYear = wall.year;
  const startAgeExact = totalMonths / 12;
  const dayun: LuckPillar[] = [];
  for (let i = 1; i <= 10; i++) {
    const idx = mod(mIdx + (forward ? i : -i), 60);
    const sYear = start.getUTCFullYear() + (i - 1) * 10;
    dayun.push({
      index: idx, name: ganzhiName(idx), stemTenGod: tenGod(dm, idx % 10), branchTenGod: tenGod(dm, HIDDEN_STEMS[idx % 12][0]),
      startAge: sYear - birthYear, endAge: sYear - birthYear + 9, startYear: sYear, endYear: sYear + 9, nayin: nayin(idx),
    });
  }
  const fmtUtc8 = (ms: number) => fmtWall({ ...msToWall(ms + 8 * 3600000) });
  const lunar = lunarFromJdn(jdnFromYmd(wall.year, wall.month, wall.day));

  return {
    input: inp, gender: inp.gender,
    solar: { text: fmtWall(wall), utc: new Date(utc).toISOString(), zoneOffset },
    trueSolar: ts ? { text: fmtWall(ts.trueSolar), longitudeCorrection: round1(ts.longitudeCorrection), equationOfTime: round1(ts.equationOfTime) } : undefined,
    lunar, zodiac: ZODIAC[y.index % 12],
    pillars,
    dayMaster: { stem: dm, name: STEMS[dm], element: STEM_ELEMENT[dm], yinYang: isYangStem(dm) ? '阳' : '阴' },
    kongwang: { day: kongDay.map((b) => BRANCHES[b]), year: kongYear.map((b) => BRANCHES[b]) },
    taiyuan: { name: ganzhiName(tyIdx), nayin: nayin(tyIdx) },
    minggong: { name: ganzhiName(mgIdx), nayin: nayin(mgIdx) },
    shengong: { name: ganzhiName(sgIdx), nayin: nayin(sgIdx) },
    qiyun: {
      forward, years: qyYears, months: qyMonths, days: qyDays, startAgeExact: round1(startAgeExact),
      startDate: `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}-${String(start.getUTCDate()).padStart(2, '0')}`,
      basisJie: jie.name, basisJieTime: fmtUtc8(jie.utcMs),
      text: `出生后${qyYears}年${qyMonths}个月${qyDays}天起运（${forward ? '顺' : '逆'}排，${forward ? '距下一' : '距上一'}节${jie.name}${round1(diffDays)}天）`,
    },
    dayun,
    jieqi: { prev: { name: mi.prevJie.name, time: fmtUtc8(mi.prevJie.utcMs) }, next: { name: mi.nextJie.name, time: fmtUtc8(mi.nextJie.utcMs) } },
    hourKnown,
    shichenLabel: shichen !== undefined ? SHICHEN_OPTIONS[shichen].replace(/，.*）/, '）') : undefined,
  };
}
const round1 = (n: number) => Math.round(n * 10) / 10;
function msToWall(ms: number): WallTime {
  const d = new Date(ms);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes() };
}

// ---------- 神煞 ----------
export const TIANYI: number[][] = [[1, 7], [0, 8], [11, 9], [11, 9], [1, 7], [0, 8], [6, 2], [6, 2], [3, 5], [3, 5]]; // 甲戊并牛羊，乙己鼠猴乡，丙丁猪鸡位，壬癸兔蛇藏，庚辛逢马虎
const WENCHANG = [5, 6, 8, 9, 8, 9, 11, 0, 2, 3];
const LU = [2, 3, 5, 6, 5, 6, 8, 9, 11, 0];
const YANGREN = [3, 4, 6, 7, 6, 7, 9, 10, 0, 1];
const JINYU = [4, 5, 7, 8, 7, 8, 10, 11, 1, 2];
const TIANDE: (string)[] = ['巳', '庚', '丁', '申', '壬', '辛', '亥', '甲', '癸', '寅', '丙', '乙']; // 按月支 子..亥
const YUEDE_STEM = (mb: number) => ({ 水: '壬', 火: '丙', 木: '甲', 金: '庚' } as Record<string, string>)[sanheGroup(mb).element];
const KUIGANG = new Set(['庚辰', '庚戌', '壬辰', '戊戌']);

function sanheStar(base: number, offsets: { 水: number; 火: number; 金: number; 木: number }) {
  return (offsets as Record<string, number>)[sanheGroup(base).element];
}

export function applyShensha(pillars: Pillar[], gender: Gender) {
  const [yp, mp, dp] = pillars;
  const dm = dp.stem, yb = yp.branch, db = dp.branch, mb = mp.branch, ys = yp.stem;
  const gu = [[11, 0, 1], [2, 3, 4], [5, 6, 7], [8, 9, 10]].findIndex((g) => g.includes(yb));
  const guchen = [2, 5, 8, 11][gu];
  const guasu = [10, 1, 4, 7][gu];
  const hongluan = mod(3 - yb, 12);
  const tianxi = mod(hongluan + 6, 12);
  for (const p of pillars) {
    const s: string[] = [];
    const b = p.branch;
    if (TIANYI[dm].includes(b) || TIANYI[ys].includes(b)) s.push('天乙贵人');
    if (WENCHANG[dm] === b) s.push('文昌');
    if (LU[dm] === b) s.push('禄神');
    if (YANGREN[dm] === b) s.push('羊刃');
    if (JINYU[dm] === b) s.push('金舆');
    for (const base of [yb, db]) {
      if (p.key === 'year' && base === yb && p.branch === yb) continue;
      if (b === sanheStar(base, { 水: 9, 火: 3, 金: 6, 木: 0 }) && !s.includes('桃花')) s.push('桃花');
      if (b === sanheStar(base, { 水: 2, 火: 8, 金: 11, 木: 5 }) && !s.includes('驿马')) s.push('驿马');
      if (b === sanheStar(base, { 水: 4, 火: 10, 金: 1, 木: 7 }) && !s.includes('华盖')) s.push('华盖');
      if (b === sanheStar(base, { 水: 0, 火: 6, 金: 9, 木: 3 }) && !s.includes('将星')) s.push('将星');
      if (b === sanheStar(base, { 水: 5, 火: 11, 金: 2, 木: 8 }) && !s.includes('劫煞')) s.push('劫煞');
      if (b === sanheStar(base, { 水: 11, 火: 5, 金: 8, 木: 2 }) && !s.includes('亡神')) s.push('亡神');
    }
    if (p.key !== 'year') {
      if (b === hongluan) s.push('红鸾');
      if (b === tianxi) s.push('天喜');
      if (b === guchen && gender === 'male') s.push('孤辰');
      if (b === guasu && gender === 'female') s.push('寡宿');
    }
    const td = TIANDE[mb];
    if (td === p.stemName || td === p.branchName) s.push('天德贵人');
    if (YUEDE_STEM(mb) === p.stemName) s.push('月德贵人');
    if (p.key === 'day' && KUIGANG.has(p.name)) s.push('魁罡');
    if (b === mod(mb - 1, 12) && p.key !== 'month') s.push('天医');
    p.shensha = s;
  }
}

export const SHENSHA_DESC: Record<string, string> = {
  天乙贵人: '最吉之神，主逢凶化吉、得人相助。',
  文昌: '主聪明好学，利考试文书。',
  禄神: '主衣禄、福气与自立能力。',
  羊刃: '主刚强果断，过旺则易冲动，宜有制化。',
  金舆: '主车马、配偶助力与生活品质。',
  桃花: '主人缘、魅力与情感机会。',
  驿马: '主奔波、迁动、出行与外出发展。',
  华盖: '主聪慧孤高，近艺术、宗教与玄学。',
  将星: '主领导力与掌权。',
  劫煞: '主变动与意外，宜谨慎。',
  亡神: '主心机谋略，亦主是非。',
  红鸾: '主婚恋喜庆。',
  天喜: '主喜事、添丁与好心情。',
  孤辰: '主性情独立，感情宜多经营。',
  寡宿: '主性情独立，感情宜多经营。',
  天德贵人: '主仁慈、福荫与逢凶化吉。',
  月德贵人: '主平安、福厚与贵人扶持。',
  魁罡: '主性格刚毅、聪明果决。',
  天医: '主健康意识，利医药与照护相关事业。',
};
