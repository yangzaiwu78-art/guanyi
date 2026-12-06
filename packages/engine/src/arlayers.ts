// 实景罗盘的叠加层：当年太岁、岁破、三煞、五黄、二黑方位；八宅吉凶方；某一方向的详细信息。
import { mod } from './constants';
import { yearGanzhiIndexAt } from './calendar';
import { BAZHAI_STARS, MOUNTAINS, PALACE_DIR, annualStar, bazhai, mountainOf } from './fengshui';
import { MOUNTAIN_ELEMENT } from './luopan';

export interface ArArc { from: number; to: number; label: string; tone: 'good' | 'bad' | 'warn'; kind: 'year' | 'bazhai' }
const PALACE_CENTER: Record<string, number> = { 坎: 0, 艮: 45, 震: 90, 巽: 135, 离: 180, 坤: 225, 兑: 270, 乾: 315 };
const FLIGHT = ['中', '乾', '兑', '艮', '离', '坎', '坤', '震', '巽'];
const BRANCH_ORDER = '子丑寅卯辰巳午未申酉戌亥';
// 三合局对冲方为三煞：申子辰水局煞南，寅午戌火局煞北，巳酉丑金局煞东，亥卯未木局煞西
const SANSHA_BY: Record<string, { dir: string; ms: string[] }> = {
  申: { dir: '南', ms: ['巳', '午', '未'] }, 子: { dir: '南', ms: ['巳', '午', '未'] }, 辰: { dir: '南', ms: ['巳', '午', '未'] },
  寅: { dir: '北', ms: ['亥', '子', '丑'] }, 午: { dir: '北', ms: ['亥', '子', '丑'] }, 戌: { dir: '北', ms: ['亥', '子', '丑'] },
  巳: { dir: '东', ms: ['寅', '卯', '辰'] }, 酉: { dir: '东', ms: ['寅', '卯', '辰'] }, 丑: { dir: '东', ms: ['寅', '卯', '辰'] },
  亥: { dir: '西', ms: ['申', '酉', '戌'] }, 卯: { dir: '西', ms: ['申', '酉', '戌'] }, 未: { dir: '西', ms: ['申', '酉', '戌'] },
};
const mCenter = (m: string) => MOUNTAINS.indexOf(m) * 15;

/** 以立春换年的干支年（公历年份与年支） */
export function ganzhiYearAt(ms = Date.now()) {
  const g = yearGanzhiIndexAt(ms);
  return { year: g.year, branch: BRANCH_ORDER[mod(g.year - 4, 12)] };
}

/** 当年方位吉凶：太岁、岁破、三煞、五黄、二黑（弧段以度数表示，from 可大于 to 表示跨 0°） */
export function yearArcs(year: number): ArArc[] {
  const branch = BRANCH_ORDER[mod(year - 4, 12)];
  const center = annualStar(year);
  const starAt = (p: string) => mod(center - 1 + FLIGHT.indexOf(p), 9) + 1;
  const palaceOf = (star: number) => Object.keys(PALACE_CENTER).find((p) => starAt(p) === star)!;
  const p5 = palaceOf(5), p2 = palaceOf(2);
  const ss = SANSHA_BY[branch];
  const arcs: ArArc[] = [
    { from: mod(mCenter(branch) - 7.5, 360), to: mod(mCenter(branch) + 7.5, 360), label: `太岁（${branch}）`, tone: 'warn', kind: 'year' },
    { from: mod(mCenter(branch) + 172.5, 360), to: mod(mCenter(branch) + 187.5, 360), label: `岁破（${BRANCH_ORDER[mod(BRANCH_ORDER.indexOf(branch) + 6, 12)]}）`, tone: 'bad', kind: 'year' },
    { from: mod(mCenter(ss.ms[0]) - 7.5, 360), to: mod(mCenter(ss.ms[2]) + 7.5, 360), label: `三煞（${ss.dir}）`, tone: 'bad', kind: 'year' },
  ];
  if (p5) arcs.push({ from: mod(PALACE_CENTER[p5] - 22.5, 360), to: mod(PALACE_CENTER[p5] + 22.5, 360), label: `五黄（${PALACE_DIR[p5]}）`, tone: 'bad', kind: 'year' });
  if (p2) arcs.push({ from: mod(PALACE_CENTER[p2] - 22.5, 360), to: mod(PALACE_CENTER[p2] + 22.5, 360), label: `二黑（${PALACE_DIR[p2]}）`, tone: 'warn', kind: 'year' });
  return arcs;
}

/** 八宅：按坐山定宅卦，八方各为何星（生气、天医、延年、伏位为吉） */
export function bazhaiArcs(facingDeg: number): ArArc[] {
  const b = bazhai(mod(facingDeg + 180, 360));
  return b.directions.map((d) => ({ from: mod(PALACE_CENTER[d.palace] - 22.5, 360), to: mod(PALACE_CENTER[d.palace] + 22.5, 360), label: d.star, tone: (BAZHAI_STARS.indexOf(d.star as any) < 4 ? 'good' : 'bad') as ArArc['tone'], kind: 'bazhai' as const }));
}

export const inArc = (deg: number, a: ArArc) => { const d = mod(deg, 360); return a.from <= a.to ? d >= a.from && d < a.to : d >= a.from || d < a.to; };

/** 某一方向的详细信息：山、五行、阴阳、三元、八卦，当年吉凶，八宅星 */
export function directionInfo(deg: number, opt: { year: number; facingDeg?: number }) {
  const m = mountainOf(deg);
  const year = yearArcs(opt.year).filter((a) => inArc(deg, a)).map((a) => a.label);
  const bz = opt.facingDeg !== undefined ? bazhaiArcs(opt.facingDeg).find((a) => inArc(deg, a)) : undefined;
  return {
    mountain: m.name, element: MOUNTAIN_ELEMENT[m.name], yang: m.yang, yuan: m.yuan, palace: m.palace, direction: PALACE_DIR[m.palace],
    year, bazhai: bz ? { star: bz.label, good: bz.tone === 'good' } : undefined,
    advice: year.some((y) => /五黄|三煞|岁破/.test(y)) ? '当年此方忌动土、开新门、长期久坐；可放金属或静物，保持安静' : year.some((y) => /太岁|二黑/.test(y)) ? '当年此方宜静不宜动，忌大修' : '',
  };
}
