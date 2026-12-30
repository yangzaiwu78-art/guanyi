// 阴宅专项：一百二十分金、坐山与亡命及后人生年的冲合、宜安葬年份与月份、安葬择日参考
// 分金取三合派通行说法：每山五个分金（各 3°），丙丁庚辛为旺相可用，甲壬为孤、乙癸为虚、戊己龟甲空亡不用。
// 各派说法不一，下葬前请以实地复测为准，仅供参考。
import { BRANCHES, STEMS, ZODIAC, branchRelations, ganzhiIndex, mod, nayin } from './constants';
import { MOUNTAINS, mountainOf } from './fengshui';
import { annualFangwei, monthlyStars } from './fangwei';
import { monthInfoAt, yearGanzhiIndexAt } from './calendar';
import { selectDays } from './huangli';

const isBranch = (m: string) => (BRANCHES as readonly string[]).includes(m);
/** 坐山所属地支：地支山取本支，干、维山取顺时针方向前一个地支（壬→亥、癸→子、艮→丑……） */
export function mountainBranch(m: string) {
  if (isBranch(m)) return m;
  let i = MOUNTAINS.indexOf(m);
  while (!isBranch(MOUNTAINS[i])) i = mod(i - 1, 24);
  return MOUNTAINS[i];
}
/** 双山同宫所属地支（壬子→子、癸丑→丑……），用于冲合 */
const PAIR_BRANCH = (m: string) => (isBranch(m) ? m : MOUNTAINS[mod(MOUNTAINS.indexOf(m) + 1, 24)]);

const FENJIN_KIND: Record<number, { kind: string; good: boolean }> = {
  0: { kind: '孤', good: false }, 1: { kind: '虚', good: false },
  2: { kind: '旺相', good: true }, 3: { kind: '旺相', good: true },
  4: { kind: '龟甲空亡', good: false }, 5: { kind: '龟甲空亡', good: false },
  6: { kind: '旺相', good: true }, 7: { kind: '旺相', good: true },
  8: { kind: '孤', good: false }, 9: { kind: '虚', good: false },
};
const NAYIN_EL = (gz: number) => nayin(gz).slice(-1) as '金' | '木' | '水' | '火' | '土';
const GEN: Record<string, string> = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const CTRL: Record<string, string> = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };

/** 分金纳音与亡命纳音：生我、比和为吉，我克为可用，克我为凶，我生为泄 */
function nayinRelation(fen: string, ming: string): { tone: '吉' | '凶' | '平'; text: string } {
  if (fen === ming) return { tone: '吉', text: `分金纳音${fen}与亡命纳音${ming}比和` };
  if (GEN[fen] === ming) return { tone: '吉', text: `分金纳音${fen}生亡命纳音${ming}，生我为吉` };
  if (CTRL[ming] === fen) return { tone: '平', text: `亡命纳音${ming}克分金纳音${fen}，我克为财，可用` };
  if (CTRL[fen] === ming) return { tone: '凶', text: `分金纳音${fen}克亡命纳音${ming}，克我不宜` };
  return { tone: '平', text: `亡命纳音${ming}生分金纳音${fen}，泄气，次选` };
}

/** 一百二十分金：坐山五个分金，当前度数落在哪一个，以及与亡命纳音的生克 */
export function fenjin(facingDeg: number, deceasedBirthYear?: number) {
  const sitDeg = mod(facingDeg + 180, 360);
  const sit = mountainOf(sitDeg);
  const br = mountainBranch(sit.name);
  const bi = BRANCHES.indexOf(br as (typeof BRANCHES)[number]);
  const start = sit.center - 7.5;
  const within = mod(sitDeg - start, 360);
  const cur = Math.min(4, Math.floor(within / 3));
  const mingGz = deceasedBirthYear ? mod(deceasedBirthYear - 4, 60) : undefined;
  const mingEl = mingGz !== undefined ? NAYIN_EL(mingGz) : undefined;
  const slots = Array.from({ length: 5 }, (_, i) => {
    const si = (bi % 2) + i * 2; // 阳支配阳干、阴支配阴干
    const gzI = ganzhiIndex(si, bi);
    const { kind, good } = FENJIN_KIND[si];
    const el = NAYIN_EL(gzI);
    const from = mod(start + i * 3, 360), to = mod(start + i * 3 + 3, 360);
    const rel = mingEl ? nayinRelation(el, mingEl) : undefined;
    return { ganzhi: STEMS[si] + br, kind, good, nayin: nayin(gzI), from: Math.round(from * 10) / 10, to: Math.round(to * 10) / 10, facingFrom: Math.round(mod(from + 180, 360) * 10) / 10, facingTo: Math.round(mod(to + 180, 360) * 10) / 10, rel };
  });
  const ranked = slots.filter((s) => s.good).sort((a, b) => (a.rel && b.rel ? ['吉', '平', '凶'].indexOf(a.rel.tone) - ['吉', '平', '凶'].indexOf(b.rel.tone) : 0));
  return {
    sitting: sit.name, branch: br, current: cur, slots,
    recommend: ranked[0],
    ming: mingGz !== undefined ? { ganzhi: STEMS[mingGz % 10] + BRANCHES[mingGz % 12], nayin: nayin(mingGz) } : undefined,
    note: '每山分五个分金（各 3°），以坐山论。丙丁庚辛为旺相，甲壬为孤、乙癸为虚、戊己为龟甲空亡，皆不用；有亡者生年时，取分金纳音生扶亡命者为上。下葬时以棺木中线对准所选分金。',
  };
}

const brIdx = (b: string) => BRANCHES.indexOf(b as (typeof BRANCHES)[number]);
const yearBranch = (y: number) => BRANCHES[mod(y - 4, 12)];

/** 坐山、安葬年与亡者、后人生年的冲合 */
export function mingCheck(facingDeg: number, burialYear: number, deceasedBirthYear?: number, descendants: number[] = []) {
  const sit = mountainOf(facingDeg + 180);
  const sb = PAIR_BRANCH(sit.name);
  const yb = yearBranch(burialYear);
  const people = [
    ...(deceasedBirthYear ? [{ who: '亡者', year: deceasedBirthYear }] : []),
    ...descendants.map((y, i) => ({ who: `后人${descendants.length > 1 ? i + 1 : ''}`, year: y })),
  ];
  const items = people.map((p) => {
    const pb = yearBranch(p.year);
    const out: { tone: '吉' | '凶' | '平'; text: string }[] = [];
    const rs = branchRelations(brIdx(pb), brIdx(sb));
    if (rs.includes('冲')) out.push({ tone: '凶', text: `属${ZODIAC[brIdx(pb)]}（${pb}）与坐山${sit.name}（${sb}）相冲${p.who === '亡者' ? '，宜调整坐向' : '，此人宜回避下葬时辰或另择'}` });
    if (rs.includes('六合')) out.push({ tone: '吉', text: `${pb}与坐山${sb}六合，有情` });
    if (rs.includes('半合') || rs.includes('同')) out.push({ tone: '吉', text: `${pb}与坐山${sb}${rs.includes('同') ? '同支' : '三合'}，有助` });
    if (rs.includes('刑')) out.push({ tone: '平', text: `${pb}与坐山${sb}相刑，宜留意` });
    const ry = branchRelations(brIdx(pb), brIdx(yb));
    if (ry.includes('冲')) out.push({ tone: '凶', text: `${burialYear}年（${yb}）冲${p.who}${pb}命，${p.who === '亡者' ? '当年安葬宜另择年或以日课化解' : '下葬时宜回避'}` });
    if (!out.length) out.push({ tone: '平', text: `${pb}与坐山、${burialYear}年无冲合` });
    return { ...p, branch: pb, zodiac: ZODIAC[brIdx(pb)], items: out };
  });
  return { sitting: sit.name, sittingBranch: sb, yearBranch: yb, people: items };
}

/** 未来若干年中，此坐山宜不宜安葬、修坟 */
export function burialYears(facingDeg: number, from: number, n = 8, deceasedBirthYear?: number) {
  const sit = mountainOf(facingDeg + 180);
  return Array.from({ length: n }, (_, i) => {
    const y = from + i;
    const an = annualFangwei(y, facingDeg);
    const bad: string[] = [];
    if (an.suipo === sit.name || an.suipo === PAIR_BRANCH(sit.name)) bad.push('坐岁破');
    if (an.sansha.mountains.includes(sit.name)) bad.push('坐三煞');
    if (an.dutian.includes(sit.name)) bad.push('坐都天');
    if (an.jiutui === sit.name) bad.push('坐灸退');
    const p5 = an.palaces.find((p) => p.star === 5)!;
    if (p5.palace === sit.palace) bad.push('五黄到坐');
    if (deceasedBirthYear && branchRelations(brIdx(yearBranch(deceasedBirthYear)), brIdx(an.taisui)).includes('冲')) bad.push('年冲亡命');
    const good: string[] = [];
    if (an.suide === sit.name) good.push('坐岁德');
    if (an.taisui === sit.name || an.taisui === PAIR_BRANCH(sit.name)) good.push('坐太岁（宜坐不宜向，可用）');
    return { year: y, ganzhi: an.ganzhi, ok: !bad.length, bad, good };
  });
}

/** 未来 12 个月：月三煞、月破是否临坐山，五黄是否到坐 */
export function burialMonths(facingDeg: number, utcMs = Date.now()) {
  const sit = mountainOf(facingDeg + 180);
  const out: { label: string; start: string; ok: boolean; bad: string[] }[] = [];
  let idx = monthInfoAt(utcMs).monthIndex;
  let gzYear = yearGanzhiIndexAt(utcMs).year;
  for (let k = 0; k < 12; k++) {
    const ms = monthlyStars(gzYear)[idx];
    const bad: string[] = [];
    if (ms.sansha.mountains.includes(sit.name)) bad.push('月三煞临坐');
    if (ms.yuepo === PAIR_BRANCH(sit.name)) bad.push('月破临坐');
    if (ms.wuhuang === sit.palace) bad.push('月五黄到坐');
    const yb = burialYears(facingDeg, gzYear, 1)[0].bad.filter((b) => b !== '年冲亡命');
    if (yb.length) bad.push(`本年${yb.join('、')}`);
    out.push({ label: `${gzYear}年${ms.name}`, start: ms.start, ok: !bad.length, bad });
    idx += 1;
    if (idx === 12) { idx = 0; gzYear += 1; }
  }
  return out;
}

/** 安葬择日：黄历宜安葬的日子里，去掉冲坐山、冲亡者与后人、月三煞临坐山的日子 */
export function burialDays(facingDeg: number, from: { y: number; m: number; d: number }, days = 120, years: number[] = [], limit = 12) {
  const sit = mountainOf(facingDeg + 180);
  const sb = PAIR_BRANCH(sit.name);
  const personBranches = years.map((y) => mod(y - 4, 12));
  const list = selectDays('安葬', from, days, personBranches);
  const res = [] as (typeof list[number] & { extra: string[] })[];
  const yearInfo = new Map<number, ReturnType<typeof burialYears>[number]>();
  const skipped = { year: new Set<string>(), count: 0 };
  for (const d of list) {
    const db = d.dayGz[1];
    if (branchRelations(brIdx(db), brIdx(sb)).includes('冲')) continue;
    const [yy, mm, dd] = d.date.split('-').map(Number);
    const noon = Date.UTC(yy, mm - 1, dd, 4);
    const gy = yearGanzhiIndexAt(noon).year;
    if (!yearInfo.has(gy)) yearInfo.set(gy, burialYears(facingDeg, gy, 1)[0]);
    const yi = yearInfo.get(gy)!;
    const strict = yi.bad.filter((b) => b !== '五黄到坐' && b !== '年冲亡命' && b !== '坐灸退');
    if (strict.length) { skipped.year.add(`${gy}年${strict.join('、')}`); skipped.count++; continue; }
    const mi = monthInfoAt(noon);
    const mBranch = BRANCHES[mi.branch];
    const sanheEl = ({ 申: '水', 子: '水', 辰: '水', 寅: '火', 午: '火', 戌: '火', 巳: '金', 酉: '金', 丑: '金', 亥: '木', 卯: '木', 未: '木' } as Record<string, string>)[mBranch];
    const mSha = ({ 水: ['巳', '丙', '午', '丁', '未'], 火: ['亥', '壬', '子', '癸', '丑'], 金: ['寅', '甲', '卯', '乙', '辰'], 木: ['申', '庚', '酉', '辛', '戌'] } as Record<string, string[]>)[sanheEl];
    if (mSha.includes(sit.name)) continue;
    const extra: string[] = [`日支${db}不冲坐山${sit.name}`];
    const r = branchRelations(brIdx(db), brIdx(sb));
    if (r.includes('六合') || r.includes('半合')) { extra.push(`日支与坐山${sb}相合`); d.score += 6; }
    if (yi.bad.includes('坐灸退')) { extra.push(`注意：${gy}年坐灸退，宜慎`); d.score -= 8; }
    if (yi.bad.includes('五黄到坐')) { extra.push(`注意：${gy}年五黄到坐，宜慎`); d.score -= 15; }
    res.push({ ...d, extra });
  }
  return {
    days: res.sort((a, b) => b.score - a.score || a.date.localeCompare(b.date)).slice(0, limit),
    skipped: [...skipped.year],
    note: '先取黄历宜安葬、非破日与四废等的日子，再去掉冲坐山、冲亡者与后人、月三煞临坐山的日子，以及坐山逢岁破、三煞、都天的年份。',
  };
}
