// 业务逻辑（服务器与手机本机模式共用）：参数校验、排盘、起卦、合婚、起名、风水、择日、AI 上下文。
// 数据读写通过 Dal 接口注入：服务器用数据库，手机用本机存储。
import {
  almanac, analyzeBazi, analyzeNumber, bazhai, branchRelations, TIANYI, ZODIAC, ELEMENT_COLOR, ELEMENT_DIRECTION, ELEMENT_NUMBER, BRANCH_ELEMENT, annualStar, STAR_NAMES, controls, SHICHEN_OPTIONS, tzOffsetMinutes, luckyDigits, suggestTails, yinzhai, YIN_FORMS, YIN_PHOTO_SLOTS, relativeRole, MOUNTAINS, BRANCHES, castCoins, CHAR_MAP, computeBazi, computeLiuren, computeLiuyao, computeQimen, computeZiwei, dailyFortune,
  evaluateName, splitName, luckyStrokeCombos, surnameStrokes, nameChar, SURNAME_READING, flyingStars, generateBrandNames, generateNames, guaYearOf, hehun, INDUSTRY_ELEMENT, interpretFeatures, jdnFromLunar, jdnFromYmd, lifeCurve,
  lifeGua, liunian, liuyue, lunarFromJdn, meihuaByNumbers, meihuaByTime, periodOf, qimenAdvice, QIMEN_TOPICS, QUESTION_CATEGORIES, selectDays, solarTermsOfYear,
  suggestEnglishNames, ymdFromJdn, ZERI_EVENTS, type BaziAnalysis, type BaziChart, type BirthInput, type PairMode,
  baziInsight, liuyaoInsight, meihuaInsight, hehunInsight, ziweiInsight, fengshuiInsight, xiangxueInsight, qimenInsight, liurenInsight, type Insight,
} from '@yijing/engine';
import { AppError } from './errors';
import { ziweiTexts, ziweiTextBrief } from './ziwei-texts';

export interface Dal {
  /** 档案的出生信息（含性别） */
  birthOf(profileId: string): BirthInput;
  profileName(profileId: string): string;
  getRecord(id: string): { id: string; kind: string; input: any; result: any };
}
/** 需要保存为记录的结果 */
export interface NewRecord { kind: string; title: string; input: unknown; result: any; profileId?: string }

export function need<T>(v: T | undefined | null, msg: string): T {
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) throw new AppError(400, msg);
  return v;
}
export function num(v: unknown, msg: string, min?: number, max?: number): number {
  const n = Number(v);
  if (!Number.isFinite(n) || (min !== undefined && n < min) || (max !== undefined && n > max)) throw new AppError(400, msg);
  return n;
}
export const todayCN = () => { const d = new Date(Date.now() + 8 * 3600e3); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
export const parseDate = (s: string | null | undefined) => {
  if (!s) return todayCN();
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (!m) throw new AppError(400, '日期格式应为 YYYY-MM-DD');
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
};
/** 起卦地时区（分钟），客户端传 -new Date().getTimezoneOffset() */
export const tzOffsetOf = (body: any) => { const n = Number(body?.tzOffset); return Number.isFinite(n) && n >= -720 && n <= 840 ? n : 480; };

// ---------------- 档案 ----------------
export function validateBirth(b: any): Omit<BirthInput, 'gender'> {
  if (!b || typeof b !== 'object') throw new AppError(400, '请填写出生信息');
  const y = Number(b.year), m = Number(b.month), d = Number(b.day);
  if (!(y >= 1901 && y <= 2099)) throw new AppError(400, '出生年份需在 1901–2099 之间');
  if (![y, m, d].every(Number.isInteger) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= (b.calendar === 'lunar' ? 30 : new Date(Date.UTC(y, m, 0)).getUTCDate()))) throw new AppError(400, '出生日期无效');
  const sc = b.shichen === undefined || b.shichen === null || b.shichen === '' ? undefined : Number(b.shichen);
  if (sc !== undefined && !(Number.isInteger(sc) && sc >= 0 && sc <= 12)) throw new AppError(400, '时段无效');
  const hourUnknown = sc === undefined && (!!b.hourUnknown || b.hour === undefined || b.hour === null || b.hour === '');
  const hour = hourUnknown || sc !== undefined ? undefined : Number(b.hour);
  const minute = Number(b.minute || 0);
  if (!hourUnknown && sc === undefined && !(hour! >= 0 && hour! <= 23 && minute >= 0 && minute <= 59)) throw new AppError(400, '出生时间无效');
  const lon = b.longitude === undefined || b.longitude === null || b.longitude === '' ? undefined : Number(b.longitude);
  if (lon !== undefined && !(lon >= -180 && lon <= 180)) throw new AppError(400, '经度无效');
  if (b.timezone) {
    try { new Intl.DateTimeFormat('en', { timeZone: b.timezone }); } catch { if (!/^[+-]\d{1,2}(:?\d{2})?$/.test(b.timezone)) throw new AppError(400, '时区无效'); }
  }
  return {
    calendar: b.calendar === 'lunar' ? 'lunar' : 'solar', year: y, month: m, day: d, hour: sc === undefined ? hour : undefined, minute: hourUnknown || sc !== undefined ? undefined : Number(b.minute || 0), shichen: sc,
    leap: !!b.leap, hourUnknown, timezone: b.timezone || 'Asia/Shanghai', longitude: lon, latitude: b.latitude === undefined || b.latitude === '' ? undefined : Number(b.latitude),
    placeName: b.placeName ? String(b.placeName).slice(0, 60) : undefined, ziRule: b.ziRule === 'split' ? 'split' : 'next_day', useTrueSolarTime: b.useTrueSolarTime !== false,
  };
}
/** 校验新建或修改的档案字段，返回规范化后的值 */
export function normalizeProfile(body: any, old?: { name: string; relation: string; gender: 'male' | 'female'; birth: Omit<BirthInput, 'gender'> }) {
  const name = body.name !== undefined ? String(body.name).trim().slice(0, 30) : old?.name || '';
  if (!name) throw new AppError(400, '请填写称呼');
  const gender: 'male' | 'female' = body.gender ? (body.gender === 'female' ? 'female' : 'male') : old?.gender || 'male';
  const birth = body.birth ? validateBirth(body.birth) : old?.birth;
  if (!birth) throw new AppError(400, '请填写出生信息');
  computeBazi({ ...birth, gender }); // 提前校验（如农历日期无效）
  return { name, relation: String(body.relation ?? old?.relation ?? '本人').slice(0, 20), gender, birth };
}

// ---------------- 八字、紫微 ----------------
export interface FullBazi { chart: BaziChart; analysis: BaziAnalysis }
export function fullBazi(input: BirthInput): FullBazi {
  const chart = computeBazi(input);
  return { chart, analysis: analyzeBazi(chart) };
}
export function baziReport(input: BirthInput, year: number, today: { y: number; m: number; d: number }) {
  const { chart, analysis } = fullBazi(input);
  const ln = liunian(chart, analysis, year), ly = liuyue(chart, analysis, year);
  const remedy = remedyKit(chart, analysis, year);
  return {
    chart, analysis, liunian: ln, liuyue: ly, remedy,
    insight: withRemedy(baziInsight(chart, analysis, ln, ly), remedy),
    curve: lifeCurve(chart, analysis, 90),
    daily: dailyFortune(chart, analysis, today.y, today.m, today.d),
  };
}
/** 把趋吉避凶要点落到方案里：具体月份、日期、方位、贵人 */
export function withRemedy(ins: Insight, r: ReturnType<typeof remedyKit>): Insight {
  const label = r.rolling ? '未来 12 个月' : `${r.year}年`;
  const plan = ins.plan.map((p) => (p.timing ? p : { ...p, timing: `${label}需谨慎月份：${r.cautionMonths.map((m) => `${m.name}（${m.from} 起）`).join('、')}` }));
  plan.push({
    key: 'year-guide', risk: `${label}行事节奏`, severity: '低', why: `按流月喜忌评分：较顺的月份 ${r.goodMonths.map((m) => `${m.name}${m.score}分`).join('、')}；较弱的月份 ${r.cautionMonths.map((m) => `${m.name}${m.score}分`).join('、')}`,
    actions: [
      `重要决定（签约、开业、跳槽、投资）尽量放在 ${r.goodMonths.map((m) => `${m.name}（${m.from}～${m.to}）`).join('、')}`,
      `${r.cautionMonths.map((m) => `${m.name}（${m.from}～${m.to}）`).join('、')} 以守为主，避免高风险投资、作保、冲动决定`,
      ...(r.days.sign.length ? [`近期适合签约的日子：${r.days.sign.join('、')}`] : []),
      `求助贵人可多接触属 ${r.guiren.slice(0, 4).join('、')} 的人`,
      `办公、睡床宜在 ${r.use.directions.join('、')}，当年飞星吉方 ${r.fengshui.lucky.slice(0, 2).join('、')}`,
    ],
    timing: `${r.range.from} 至 ${r.range.to}`, avoid: [`当年凶方 ${r.fengshui.bad.slice(0, 2).join('、')} 不宜动土、久坐`, ...(r.clash ? [r.clash] : [])],
  });
  return { ...ins, plan, general: [...ins.general, `幸运颜色：${r.use.colors.join('、')}；幸运数字：${r.use.numbers.join('、')}；有利时辰：${r.use.hours.slice(0, 3).join('、')}`] };
}
export const ziweiWithInsight = (z: ReturnType<typeof computeZiwei>) => ({ ...z, insight: ziweiInsight(z), texts: ziweiTexts(z) });
export function slimChart(c: BaziChart) {
  return {
    gender: c.gender, solar: c.solar.text, trueSolar: c.trueSolar?.text, lunar: c.lunar.text, zodiac: c.zodiac,
    pillars: c.pillars.map((p) => ({ label: p.label, name: p.name, stemTenGod: p.stemTenGod, hidden: p.hidden.map((h) => `${h.name}${h.tenGod}`), nayin: p.nayin, stage: p.stage, kongwang: p.kongwang, shensha: p.shensha })),
    dayMaster: c.dayMaster, kongwang: c.kongwang, taiyuan: c.taiyuan.name, minggong: c.minggong.name, shengong: c.shengong.name,
    qiyun: c.qiyun.text, dayun: c.dayun.map((d) => `${d.startAge}岁(${d.startYear}) ${d.name} ${d.stemTenGod}/${d.branchTenGod}`), hourKnown: c.hourKnown, shichen: c.shichenLabel,
  };
}

/** 吉凶一览、推演过程与规避方案（按需计算，旧记录也能用） */
export function insightOf(kind: string, result: any): Insight | undefined {
  try {
    if (kind === 'yinzhai') return yinzhaiInsight(result);
    if (kind === 'haoma') return haomaInsight(result);
    if (kind === 'liuyao' && result.judgement) return liuyaoInsight(result);
    if (kind === 'meihua') return meihuaInsight(result);
    if (kind === 'hehun') return hehunInsight(result);
    if (kind === 'fengshui') return fengshuiInsight(result);
    if (kind === 'xiangxue') return xiangxueInsight(result);
    if (kind === 'qimen') return qimenInsight(result);
    if (kind === 'liuren') return liurenInsight(result);
  } catch { /* 旧格式记录缺字段时不提供 */ }
  return undefined;
}

// ---------------- 出生时间校验 ----------------
const PNAME: Record<string, string> = { year: '年柱', month: '月柱', day: '日柱', hour: '时柱' };
/** 把出生时间前后挪动，看哪一柱会变：越靠近交界，越要确认出生时间 */
export function birthSensitivity(birth: BirthInput) {
  const base = computeBazi(birth);
  const notes: string[] = [];
  // 夏令时：出生时当地若实行夏令时，排盘已自动按标准时间换算
  let dst = 0;
  if (birth.timezone && !birth.hourUnknown && birth.shichen === undefined) {
    const jan = tzOffsetMinutes(Date.UTC(Number(base.solar.text.slice(0, 4)) || birth.year, 0, 15), birth.timezone);
    if (base.solar.zoneOffset - jan >= 30) { dst = base.solar.zoneOffset - jan; notes.push(`出生当时当地实行夏令时（比标准时间快 ${dst} 分钟），排盘已先扣除夏令时`); }
  }
  if (base.trueSolar) {
    // longitudeCorrection = 经度时 − 钟表时区（含夏令时），这里把两部分分开说明
    const lon = Math.round((base.trueSolar.longitudeCorrection + dst) * 10) / 10;
    notes.push(`已按出生地经度换算真太阳时：${base.trueSolar.text}（经度相对标准时区 ${lon > 0 ? '+' : ''}${lon} 分钟${dst ? `，夏令时 −${dst} 分钟` : ''}，均时差 ${base.trueSolar.equationOfTime > 0 ? '+' : ''}${base.trueSolar.equationOfTime} 分钟）`);
  }
  else if (birth.longitude === undefined && !birth.hourUnknown && birth.shichen === undefined) notes.push('未填写出生地经度，按时区标准时间排盘；不同地点真太阳时可相差数十分钟，时柱可能不同');
  if (birth.hourUnknown) return { mode: 'unknown' as const, items: [], notes: [...notes, '时辰不详：只排年、月、日三柱，时柱相关的判断（子女、晚年、时柱神煞）无法给出。可用「过往事件校验」推定时辰'], pillars: base.pillars.map((p) => p.name) };
  if (birth.shichen !== undefined) return { mode: 'shichen' as const, items: [], notes: [...notes, '按时段排时柱，未做真太阳时换算；若出生在两个时辰交界附近，可用「过往事件校验」比较相邻时辰'], pillars: base.pillars.map((p) => p.name) };
  const solar = birth.calendar === 'lunar' ? ymdFromJdn(jdnFromLunar(birth.year, birth.month, birth.day, !!birth.leap)) : { year: birth.year, month: birth.month, day: birth.day };
  const t0 = Date.UTC(solar.year, solar.month - 1, solar.day, birth.hour ?? 12, birth.minute ?? 0);
  const at = (delta: number) => {
    const d = new Date(t0 + delta * 60000);
    return computeBazi({ ...birth, calendar: 'solar', leap: false, year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes() });
  };
  const STEPS = [1, 2, 3, 5, 8, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 360, 720, 1440];
  const LIMIT: Record<string, number> = { hour: 30, day: 30, month: 360, year: 360 };
  const items: { pillar: string; key: string; minutes: number; direction: '提前' | '推后'; becomes: string; level: '高' | '中'; text: string }[] = [];
  for (const key of ['year', 'month', 'day', 'hour'] as const) {
    const cur = base.pillars.find((p) => p.key === key)?.name;
    if (!cur) continue;
    let found: { minutes: number; dir: '提前' | '推后'; to: string } | undefined;
    let prev = 0;
    for (const m of STEPS) {
      if (m > LIMIT[key]) break;
      for (const [sign, dir] of [[-1, '提前'], [1, '推后']] as const) {
        const nm = at(sign * m).pillars.find((p) => p.key === key)?.name;
        if (nm && nm !== cur) {
          // 在上一步与这一步之间二分，求出到交界的分钟数
          let lo = prev, hi = m;
          while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (at(sign * mid).pillars.find((p) => p.key === key)?.name !== cur) hi = mid; else lo = mid; }
          found = { minutes: hi, dir, to: nm }; break;
        }
      }
      if (found) break;
      prev = m;
    }
    if (found) {
      const level = found.minutes <= (key === 'hour' || key === 'day' ? 15 : 120) ? '高' : '中';
      const why = key === 'year' ? '出生时刻接近立春（年柱以立春为界，不以春节为界）' : key === 'month' ? '出生时刻接近节气交接（月柱以「节」为界）' : key === 'day' ? '出生时刻接近子时换日' : '出生时刻接近时辰交界';
      items.push({ pillar: PNAME[key], key, minutes: found.minutes, direction: found.dir, becomes: found.to, level, text: `${why}：出生时间${found.dir}约 ${found.minutes} 分钟，${PNAME[key]}就会由${cur}变为${found.to}` });
    }
  }
  if (items.length) notes.push('出生证明或家人记忆的时间常有 10–30 分钟误差；以上提示的柱位如有疑问，可用「过往事件校验」比较两种排法哪一种更符合你的经历');
  return { mode: 'exact' as const, items, notes, pillars: base.pillars.map((p) => p.name) };
}

/** 过往事件：用实际发生过的事，比较几种候选时辰哪一种更能解释经历 */
export const EVENT_TYPES: Record<string, { label: string; good: boolean; dim: 'career' | 'wealth' | 'love' | 'health' | 'overall'; tags?: string[] }> = {
  marriage: { label: '结婚 / 确定关系', good: true, dim: 'love', tags: ['红鸾', '天喜', '合日支', '桃花'] },
  breakup: { label: '分手 / 离婚', good: false, dim: 'love', tags: ['冲日支'] },
  child: { label: '生子', good: true, dim: 'overall' },
  promotion: { label: '升职 / 考上 / 创业顺利', good: true, dim: 'career' },
  jobloss: { label: '失业 / 降职 / 生意受挫', good: false, dim: 'career', tags: ['冲太岁', '岁运并临'] },
  gain: { label: '明显进财', good: true, dim: 'wealth' },
  loss: { label: '破财 / 投资失利', good: false, dim: 'wealth' },
  illness: { label: '大病 / 手术 / 意外', good: false, dim: 'health', tags: ['冲太岁', '岁运并临', '刑太岁'] },
  bereavement: { label: '至亲离世', good: false, dim: 'overall', tags: ['冲太岁', '刑太岁', '岁运并临'] },
  move: { label: '搬迁 / 出国 / 远行定居', good: true, dim: 'overall', tags: ['冲太岁', '冲日支'] },
};
export function rectifyBirth(birth: BirthInput, events: { year: number; type: string }[]) {
  const evs = events.filter((e) => EVENT_TYPES[e.type] && e.year >= birth.year && e.year <= 2100).slice(0, 12);
  if (evs.length < 2) throw new AppError(400, '请至少填写两件发生过的事（年份与类型）');
  const scoreChart = (input: BirthInput) => {
    const chart = computeBazi(input);
    const an = analyzeBazi(chart);
    let total = 0, hit = 0;
    const detail = evs.map((e) => {
      const t = EVENT_TYPES[e.type];
      const ln = liunian(chart, an, e.year);
      const v = (ln as any)[t.dim] as number;
      let s = t.good ? (v - 55) / 10 : (55 - v) / 10;
      const tagHits = (t.tags || []).filter((x) => ln.tags.includes(x));
      s += tagHits.length * 0.8;
      // 时柱（子女宫、晚运）与流年的冲合：随候选时辰而变，是区分时辰的关键
      const hp = chart.pillars[3];
      if (hp) {
        const yb = (e.year - 4) % 12, rel = branchRelations(yb, hp.branch);
        if (rel.includes('冲')) { s += t.good && e.type !== 'move' ? -0.6 : 0.8; tagHits.push('冲时支'); }
        if (rel.includes('六合') || rel.includes('半合')) { s += t.good ? 0.6 : -0.3; tagHits.push('合时支'); }
        if (e.type === 'child' && (rel.includes('六合') || rel.includes('半合'))) s += 0.6;
      }
      if (s > 0) hit++;
      total += s;
      return { year: e.year, type: t.label, ganzhi: ln.ganzhi, value: v, tags: tagHits, fit: s > 0.3 ? '吻合' : s < -0.3 ? '不符' : '一般' };
    });
    return { pillars: chart.pillars.map((p) => p.name), yongshen: an.yongshen.summary, strength: an.strength.level, score: Math.round(total * 10) / 10, hit, detail };
  };
  const current = scoreChart(birth);
  const base: BirthInput = { ...birth };
  delete (base as any).hour; delete (base as any).minute; delete (base as any).hourUnknown;
  const candidates = SHICHEN_OPTIONS.map((label, i) => ({ shichen: i, label, ...scoreChart({ ...base, shichen: i, hourUnknown: false }) }))
    .filter((c, i, a) => a.findIndex((x) => x.pillars.join() === c.pillars.join()) === i)
    .sort((a, b) => b.score - a.score);
  const best = candidates[0];
  const curRank = candidates.findIndex((c) => c.pillars.join() === current.pillars.join()) + 1;
  const curInList = candidates.find((c) => c.pillars.join() === current.pillars.join());
  const gap = best.score - (curInList?.score ?? current.score);
  const tie = candidates.filter((c) => best.score - c.score < 0.6).length;
  return {
    events: evs.length, current: { ...current, rank: curRank || null }, candidates: candidates.slice(0, 13),
    conclusion: tie >= 4 ? `这几件往事对不同时辰的区分度不高（${tie} 个时辰得分接近），暂不能据此推定时辰。可以再补充与子女、搬迁、至亲变故有关的年份，这类事件与时柱关系最大。`
      : curRank === 1 || gap < 0.6 ? `现有排法对 ${evs.length} 件往事的解释度${curRank === 1 ? '最高' : '与最高者接近'}（${current.hit}/${evs.length} 件吻合），出生时间可信。`
      : `${best.label.split('（')[0]}（时柱 ${best.pillars[3] || '—'}）对往事的解释度最高（${best.hit}/${evs.length} 件吻合），现有排法排第 ${curRank || '—'}。如对出生时间没有把握，可考虑改用该时辰。`,
    confident: tie < 4 && gap >= 0.6,
    note: '这是用流年喜忌与往事比对的推定方法，事件越多、越具体越可靠；只作参考，不能替代准确的出生记录。',
  };
}

// ---------------- 趋吉避凶要点（按喜用神与当年流年、流月计算） ----------------
const EL_INDUSTRY: Record<string, string> = {
  木: '教育、文化出版、设计、医药与保健、林业园艺、服装纺织', 火: '能源电力、餐饮、传媒演艺、互联网与电子、美容、照明',
  土: '房地产与建筑、农业、仓储物流、咨询与中介、保险、陶瓷建材', 金: '金融财务、机械制造、汽车、法律、珠宝五金、管理',
  水: '贸易物流、旅游、水产饮料、传播营销、航运、清洁与环保',
};
const EL_HOURS: Record<string, string[]> = { 木: ['寅时 3–5点', '卯时 5–7点'], 火: ['巳时 9–11点', '午时 11–13点'], 土: ['辰时 7–9点', '未时 13–15点', '戌时 19–21点', '丑时 1–3点'], 金: ['申时 15–17点', '酉时 17–19点'], 水: ['亥时 21–23点', '子时 23–1点'] };
const LIUHE_OF = [1, 0, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
// 年飞星方位（洛书顺飞）：中→乾→兑→艮→离→坎→坤→震→巽
const FLIGHT = ['中', '乾', '兑', '艮', '离', '坎', '坤', '震', '巽'];
const PDIR: Record<string, string> = { 坎: '正北', 艮: '东北', 震: '正东', 巽: '东南', 离: '正南', 坤: '西南', 兑: '正西', 乾: '西北', 中: '中宫' };
export function remedyKit(chart: BaziChart, an: BaziAnalysis, year: number) {
  // 只取用神 + 首个喜神：五行全列等于没说，越精确越好执行
  const fav = [...new Set([...an.yongshen.yong, ...an.yongshen.xi])].slice(0, 2) as any[];
  const ji = an.yongshen.ji as any[];
  const dm = chart.dayMaster.stem;
  const yb = chart.pillars[0].branch, db = chart.pillars[2].branch;
  const guiren = [...new Set([...TIANYI[dm], LIUHE_OF[db], ...sanheMates(db)])].map((b) => `${ZODIAC[b]}（${BRANCHES[b]}）`);
  // 当年：从今天起往后 12 个月（跨入下一年），已过去的月份不再提示；其他年份：整年
  const today = todayCN();
  const todayStr = `${today.y}-${String(today.m).padStart(2, '0')}-${String(today.d).padStart(2, '0')}`;
  const rolling = year === today.y;
  const span = (y: number) => {
    const ms = liuyue(chart, an, y);
    return ms.map((m, i) => ({ m, gy: y, name: `${BRANCHES[(i + 2) % 12]}月`, from: m.startDate, to: ms[i + 1]?.startDate || liuyue(chart, an, y + 1)[0].startDate }));
  };
  // 干支年以立春为界：一月份时仍处于上一个干支年的丑月
  const all = rolling ? [...span(year - 1), ...span(year), ...span(year + 1)].filter((x) => x.to > todayStr).slice(0, 12) : span(year);
  const fmt = (x: (typeof all)[number]) => ({ name: x.name, from: x.from, to: x.to, score: x.m.overall, tags: x.m.tags, note: x.m.notes[0] || '' });
  const byDate = (a: { from: string }, b: { from: string }) => a.from.localeCompare(b.from);
  const ranked = [...all].sort((a, b) => a.m.overall - b.m.overall);
  // 有门槛：整体平顺的年份不硬凑「谨慎月」，整体偏弱的年份也不硬凑「顺月」
  let caution = ranked.filter((x) => x.m.overall < 60).slice(0, 3);
  if (!caution.length) caution = ranked.slice(0, 1);
  let good = ranked.filter((x) => x.m.overall >= 65).slice(-3);
  if (!good.length) good = ranked.slice(-1);
  const cautionMonths = caution.map(fmt).sort(byDate), goodMonths = good.map(fmt).sort(byDate);
  // 窗口内涉及的干支年（以立春换年）：各自的太岁冲克与九宫飞星
  const gys = [...new Set(all.map((x) => x.gy))];
  const perYear = gys.map((gy) => {
    const ms = all.filter((x) => x.gy === gy);
    const ln = liunian(chart, an, gy);
    const lb = (((gy - 4) % 12) + 12) % 12;
    const hit = [yb, db].filter((b) => branchRelations(lb, b).includes('冲'));
    const center = annualStar(gy);
    const pos: Record<number, string> = {};
    FLIGHT.forEach((p, i) => { pos[((center - 1 + i) % 9) + 1] = p; });
    return {
      year: gy, from: ms[0].from, to: ms[ms.length - 1].to, center: STAR_NAMES[center],
      lucky: [8, 9, 1, 6].map((n) => `${PDIR[pos[n]]}（${STAR_NAMES[n]}）`),
      bad: [5, 2, 3, 7].map((n) => `${PDIR[pos[n]]}（${STAR_NAMES[n]}）`),
      clash: hit.length ? `${gy}年（${ln.ganzhi}，${ms[0].from} 起）冲命主${hit.map((b) => (b === yb ? '年支' : '日支') + BRANCHES[b]).join('、')}，该年变动多，宜稳妥行事、提前做好备案` : '',
    };
  });
  const cur = perYear[0];
  const favDirs = fav.map((e) => `${ELEMENT_DIRECTION[e as keyof typeof ELEMENT_DIRECTION]}（${e}）`);
  const persons = [{ name: '命主', branches: [yb, db], fav, ji }];
  const from = rolling ? today : { y: year, m: 1, d: 1 };
  const pickDays = (ev: string) => { try { return selectDays(ev, from, 60, [], persons).slice(0, 3).sort((a, b) => a.date.localeCompare(b.date)).map((d) => `${d.date}（${d.dayGz}）`); } catch { return []; } };
  return {
    year, rolling, range: { from: all[0].from, to: all[all.length - 1].to },
    use: { elements: fav, colors: fav.flatMap((e) => ELEMENT_COLOR[e as keyof typeof ELEMENT_COLOR]), numbers: [...new Set(fav.flatMap((e) => ELEMENT_NUMBER[e as keyof typeof ELEMENT_NUMBER]))], directions: favDirs, hours: fav.flatMap((e) => EL_HOURS[e]), industries: fav.map((e) => `${e}：${EL_INDUSTRY[e]}`) },
    avoid: { elements: ji, colors: ji.flatMap((e) => ELEMENT_COLOR[e as keyof typeof ELEMENT_COLOR]), directions: ji.map((e) => ELEMENT_DIRECTION[e as keyof typeof ELEMENT_DIRECTION]) },
    guiren,
    clash: perYear.map((y) => y.clash).filter(Boolean).join('；'),
    goodMonths, cautionMonths,
    fengshui: {
      lucky: cur.lucky, bad: cur.bad,
      note: `${cur.year}年${cur.center}入中${perYear.length > 1 ? `（${perYear[1].from} 立春后换为 ${perYear[1].year} 年${perYear[1].center}入中）` : ''}。宜在吉方安床、办公或开门；凶方（尤其五黄、二黑）避免动土、久坐，可放金属或白色物件化解。`,
      byYear: perYear.map(({ year: y, from: f, to: t, center: c, lucky, bad }) => ({ year: y, from: f, to: t, center: c, lucky, bad })),
    },
    days: { pray: pickDays('祈福'), sign: pickDays('签约'), travel: pickDays('出行') },
  };
}
function sanheMates(b: number) { const g = [[8, 0, 4], [2, 6, 10], [5, 9, 1], [11, 3, 7]].find((x) => x.includes(b))!; return g.filter((x) => x !== b); }

// ---------------- 财运 ----------------
const KU_OF: Record<string, string> = { 木: '未', 火: '戌', 金: '丑', 水: '辰', 土: '辰' };
/** 财运分析：财星强弱与喜忌、求财方式、财库、风险、未来十年财运节奏 */
export function wealthProfile(chart: BaziChart, an: BaziAnalysis, fromYear: number) {
  const tg = an.tenGodCounts;
  const n = (k: string) => tg[k] || 0;
  const zheng = n('正财'), pian = n('偏财'), cai = zheng + pian;
  const shishang = n('食神') + n('伤官'), bijie = n('比肩') + n('劫财'), guansha = n('正官') + n('七杀'), yin = n('正印') + n('偏印');
  const caiEl = controls(chart.dayMaster.element);
  const favor = an.yongshen.yong.includes(caiEl) || an.yongshen.xi.includes(caiEl) ? '喜' : an.yongshen.ji.includes(caiEl) ? '忌' : '平';
  const strong = an.strength.level === '身强' || an.strength.level === '从强';
  const weak = an.strength.level === '身弱' || an.strength.level === '从弱';
  const branches = chart.pillars.map((p) => p.branchName);
  const hasKu = branches.includes(KU_OF[caiEl]);
  const items: { key: string; title: string; text: string; basis: string; tone: '吉' | '凶' | '平' }[] = [];
  const caiLevel = cai >= 2.5 ? '财星旺' : cai >= 1 ? '财星有力' : cai > 0 ? '财星偏弱' : '财星不显';
  items.push({
    key: 'star', title: '财星', tone: favor === '喜' && cai >= 1 ? '吉' : favor === '忌' && cai >= 2.5 ? '凶' : '平',
    text: `财为日主所克之${caiEl}，命中${caiLevel}（正财约 ${zheng.toFixed(1)}、偏财约 ${pian.toFixed(1)}），财星为${favor === '喜' ? '喜用' : favor === '忌' ? '忌神' : '闲神'}。${favor === '喜' ? '求财顺势，钱财能为己所用。' : favor === '忌' ? '财多反成负担，钱来钱去，宜重守成。' : '财运平稳，取决于大运流年引动。'}`,
    basis: `十神分布与喜用神：${an.yongshen.summary}`,
  });
  items.push({
    key: 'balance', title: '身财平衡', tone: strong && cai >= 1 ? '吉' : weak && cai >= 2.5 ? '凶' : '平',
    text: strong ? (cai >= 1 ? '身强能任财，有能力把握机会、驾驭钱财。' : '身强而财轻，有本事但机会不足，宜主动开拓、借食伤生财。')
      : weak ? (cai >= 2.5 ? '财多身弱（富屋贫人之象）：见钱多却难留住，宜先强身（学历、技能、合伙）再求财，忌贪大冒进。' : '身弱财轻，求财宜稳，靠专业与贵人，不宜高杠杆。')
      : '日主中和，财运随大运起伏，量力而行即可。',
    basis: `旺衰：${an.strength.level}（${an.strength.basis.slice(0, 2).join('；')}）`,
  });
  items.push({
    key: 'style', title: '求财方式', tone: '平',
    text: `${zheng >= pian ? '正财为主：适合稳定薪资、长期经营、积少成多，理财偏保守。' : '偏财为主：适合业务提成、投资经营、副业与人脉生财，进出较大，需设止损。'}${shishang >= 1.5 ? '食伤有力，可靠技术、创意、口才、作品生财（食伤生财）。' : ''}${guansha >= 1.5 && strong ? '官杀有力，可借职位、平台与管理生财。' : ''}${yin >= 2 && weak ? '印星有力，宜靠资质、学历、长辈或机构支持求财。' : ''}`,
    basis: `正财 ${zheng.toFixed(1)}、偏财 ${pian.toFixed(1)}、食伤 ${shishang.toFixed(1)}、官杀 ${guansha.toFixed(1)}、印 ${yin.toFixed(1)}`,
  });
  if (bijie >= 2 && cai < 2) items.push({
    key: 'jiecai', title: '比劫夺财', tone: '凶',
    text: '比劫重而财星不旺，易因朋友、合伙、借贷、兄弟姐妹破财，合作宜分清账目、慎作担保。',
    basis: `比劫约 ${bijie.toFixed(1)}，财星约 ${cai.toFixed(1)}`,
  });
  items.push({
    key: 'ku', title: '财库', tone: hasKu ? '吉' : '平',
    text: hasKu ? `地支见${KU_OF[caiEl]}，为${caiEl}财之库，有聚财、置产的能力；库逢冲开之年（大运流年冲${KU_OF[caiEl]}）易有大额进出。` : `原局不见${caiEl}财之库（${KU_OF[caiEl]}），钱财宜靠制度化储蓄、定投与不动产来「补库」。`,
    basis: `财库：${caiEl}墓于${KU_OF[caiEl]}；原局地支 ${branches.join('')}`,
  });
  const years = Array.from({ length: 10 }, (_, i) => { const l = liunian(chart, an, fromYear + i); return { year: l.year, ganzhi: l.ganzhi, wealth: l.wealth, overall: l.overall, tags: l.tags }; });
  const best = [...years].sort((a, b) => b.wealth - a.wealth).slice(0, 3).sort((a, b) => a.year - b.year);
  const worst = [...years].sort((a, b) => a.wealth - b.wealth).slice(0, 2).sort((a, b) => a.year - b.year);
  const dayun = (an.dayunScores || []).map((d) => ({ name: d.name, ages: `${d.startAge}-${d.endAge}岁`, years: `${d.startYear}-${d.endYear}`, wealth: d.wealth, phase: d.phase }));
  const summary = `${caiLevel}，财为${favor === '喜' ? '喜用' : favor === '忌' ? '忌神' : '闲神'}，${an.strength.level}；未来十年财运较好的年份：${best.map((y) => `${y.year}（${y.wealth}分）`).join('、')}；需谨慎：${worst.map((y) => `${y.year}（${y.wealth}分）`).join('、')}。`;
  return { summary, items, years, best, worst, dayun, element: caiEl, favor };
}

// ---------------- AI 上下文 ----------------
/** 以档案为对象（而非记录）的解读类型 */
export const PROFILE_KINDS = ['bazi', 'liunian', 'daily', 'career', 'wealth', 'health', 'love', 'ziwei'];
export const READING_KINDS = ['bazi', 'liunian', 'daily', 'career', 'wealth', 'health', 'love', 'ziwei', 'liuyao', 'meihua', 'hehun', 'naming', 'fengshui', 'yinzhai', 'haoma', 'xiangxue', 'qimen', 'liuren'];

/** 为 AI 构建上下文（只给模型需要的字段，控制长度） */
export function buildReadingContext(dal: Dal, kind: string, ref: { recordId?: string; profileId?: string; year?: number; date?: string }) {
  const todayParts = (ref.date || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)).split('-').map(Number);
  if (PROFILE_KINDS.includes(kind)) {
    const pid = ref.profileId || '';
    const birth = dal.birthOf(pid);
    if (kind === 'ziwei') {
      const y = ref.year || new Date().getFullYear();
      const z = computeZiwei(birth, y);
      return { context: { ziwei: z, insight: ziweiInsight(z) }, terms: [] as string[], cacheRef: `${pid}:${y}` };
    }
    const { chart, analysis } = fullBazi(birth);
    const slim = slimChart(chart);
    const terms = [...chart.pillars.flatMap((p) => p.shensha), analysis.geju.name];
    const y0i = ref.year || new Date().getFullYear();
    const remedy = remedyKit(chart, analysis, y0i);
    const insight = withRemedy(baziInsight(chart, analysis, liunian(chart, analysis, y0i), liuyue(chart, analysis, y0i)), remedy);
    if (kind === 'bazi') return { context: { chart: slim, analysis, insight, remedy }, terms, cacheRef: pid };
    if (kind === 'wealth') {
      const y0 = new Date().getFullYear();
      return { context: { topic: 'wealth', chart: slim, analysis: { strength: analysis.strength, yongshen: analysis.yongshen, geju: analysis.geju, tenGodCounts: analysis.tenGodCounts }, wealth: wealthProfile(chart, analysis, y0), insight }, terms: [...terms, '正财', '偏财', '财星'], cacheRef: `${pid}:${y0}` };
    }
    if (['career', 'health', 'love'].includes(kind)) {
      const y0 = new Date().getFullYear();
      const years = Array.from({ length: 10 }, (_, i) => { const l = liunian(chart, analysis, y0 + i); return { year: l.year, ganzhi: l.ganzhi, overall: l.overall, career: l.career, wealth: l.wealth, love: l.love, health: l.health, tags: l.tags }; });
      return { context: { topic: kind, chart: slim, analysis, nextTenYears: years, insight, remedy }, terms, cacheRef: `${pid}:${y0}` };
    }
    if (kind === 'liunian') {
      const y = ref.year || new Date().getFullYear();
      return { context: { chart: slim, analysis: { strength: analysis.strength, yongshen: analysis.yongshen, geju: analysis.geju }, liunian: liunian(chart, analysis, y), liuyue: liuyue(chart, analysis, y), insight, remedy: y === y0i ? remedy : remedyKit(chart, analysis, y) }, terms, cacheRef: `${pid}:${y}` };
    }
    const d = dailyFortune(chart, analysis, todayParts[0], todayParts[1], todayParts[2]);
    return { context: { chart: { pillars: slim.pillars, dayMaster: slim.dayMaster }, analysis: { yongshen: analysis.yongshen }, daily: d }, terms: [] as string[], cacheRef: `${pid}:${d.date}` };
  }
  const rec = dal.getRecord(ref.recordId || '');
  if (rec.kind !== kind) throw new AppError(400, '记录类型不匹配');
  let res: any = rec.result;
  // 照片缩略图不发给模型（只发拍摄方位和识别到的文字描述）
  if (kind === 'yinzhai' && Array.isArray(res?.photos)) res = { ...res, photos: res.photos.map(({ thumb: _t, ...p }: any) => p) };
  // 起名：候选名只给要点，避免上下文过长
  if (kind === 'naming' && Array.isArray(res?.names)) res = { ...res, names: res.names.slice(0, 12).map((n: any) => ({ name: n.name, score: n.score, breakdown: n.breakdown, reasons: n.reasons, chars: n.chars?.map((c: any) => `${c.char}（${c.mark || c.pinyin}，${c.element}，${c.strokes}画）${c.meaning || ''}`), wuge: n.wuge && { ren: n.wuge.ren, di: n.wuge.di, zong: n.wuge.zong, wai: n.wuge.wai, luck: n.wuge.luck, sancai: n.wuge.sancai?.text } })) };
  const terms: string[] = [];
  if (kind === 'liuyao') terms.push(res.main?.name, res.changed?.name);
  if (kind === 'meihua') terms.push(res.main?.name, res.changed?.name, res.hu?.name);
  return { context: { question: rec.input?.question, ...(kind === 'naming' ? { names: res.names?.slice(0, 8), yongshen: res.yongshen } : { result: res, input: rec.input, insight: insightOf(kind, res) }) }, terms, cacheRef: rec.id };
}
/** 追问时取所追问对象的上下文（取不到时返回 undefined） */
export function chatBaseContext(dal: Dal, anchor: any) {
  try {
    const k = String(anchor.kind);
    if (PROFILE_KINDS.includes(k)) return buildReadingContext(dal, k, { profileId: anchor.refId, year: anchor.year }).context;
    if (READING_KINDS.includes(k)) return buildReadingContext(dal, k, { recordId: anchor.refId }).context;
  } catch { /* 记录已删除等 */ }
  return undefined;
}

// ---------------- 起卦 ----------------
export function liuyaoReq(body: any, nowMs = Date.now()): NewRecord {
  let values: (6 | 7 | 8 | 9)[];
  let method = '铜钱摇卦';
  if (body.method === 'manual') {
    values = (body.values || []).map(Number);
    if (values.length !== 6 || values.some((v) => ![6, 7, 8, 9].includes(v))) throw new AppError(400, '手动起卦需要 6 个爻值（6/7/8/9，自下而上）');
    method = '手动装卦';
  } else if (Array.isArray(body.values) && body.values.length === 6) {
    values = body.values.map(Number); // 客户端摇卦动画的结果
    if (values.some((v) => ![6, 7, 8, 9].includes(v))) throw new AppError(400, '爻值无效');
  } else values = castCoins();
  const timeMs = body.timeMs ? Number(body.timeMs) : nowMs;
  const category = (QUESTION_CATEGORIES as Record<string, unknown>)[body.category] ? body.category : '其他';
  const result = computeLiuyao({ values, timeMs, offsetMinutes: tzOffsetOf(body), question: String(body.question || '').slice(0, 200), category, gender: body.gender === 'female' ? 'female' : 'male', method });
  return { kind: 'liuyao', title: body.question || `${result.main.fullName}`, input: { question: body.question, category, method, values }, result };
}
export function meihuaReq(body: any, nowMs = Date.now()): NewRecord {
  const timeMs = body.timeMs ? Number(body.timeMs) : nowMs;
  const question = String(body.question || '').slice(0, 200);
  const result = body.method === 'numbers'
    ? meihuaByNumbers(num(body.a, '请输入第一个数', 1, 1e9), num(body.b, '请输入第二个数', 1, 1e9), timeMs, question, true, tzOffsetOf(body))
    : meihuaByTime(timeMs, question, tzOffsetOf(body));
  return { kind: 'meihua', title: question || result.main.fullName, input: { question, method: result.method }, result };
}
export function qimenReq(body: any, nowMs = Date.now()): NewRecord {
  const timeMs = body.timeMs ? Number(body.timeMs) : nowMs;
  const topic = QIMEN_TOPICS[body.topic] ? body.topic : '事业';
  const question = String(body.question || '').slice(0, 200);
  const chart = computeQimen(timeMs, tzOffsetOf(body));
  const result = { ...chart, question, advice: qimenAdvice(chart, topic) };
  return { kind: 'qimen', title: question || `奇门 ${chart.juName}`, input: { question, topic, timeMs }, result };
}
export function liurenReq(body: any, nowMs = Date.now()): NewRecord {
  const timeMs = body.timeMs ? Number(body.timeMs) : nowMs;
  const question = String(body.question || '').slice(0, 200);
  const result = { ...computeLiuren(timeMs, tzOffsetOf(body)), question };
  return { kind: 'liuren', title: question || `六壬 ${result.dayGz}日${result.hourGz}时`, input: { question, timeMs }, result };
}
export const qimenTopics = () => Object.entries(QIMEN_TOPICS).map(([k, v]) => ({ key: k, note: v.note }));

// ---------------- 黄历、历法、择日 ----------------
export function almanacMonth(y: number, m: number) {
  num(y, '年份无效', 1901, 2099); num(m, '月份无效', 1, 12);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => {
    const a = almanac(y, m, i + 1);
    return { date: a.date, weekday: a.weekday, lunarDay: a.lunarMonthDay, dayGz: a.dayGz, solarTerm: a.solarTerm, festivals: a.festivals, huangdao: a.huangdao.good, level: a.level, yi: a.yi.slice(0, 3), ji: a.ji.slice(0, 3) };
  });
}
export function calendarConvert(p: { calendar?: string | null; year?: unknown; month?: unknown; day?: unknown; leap?: string | null }) {
  const jdn = p.calendar === 'lunar'
    ? jdnFromLunar(num(p.year, '年份无效', 1901, 2099), num(p.month, '月份无效', 1, 12), num(p.day, '日期无效', 1, 30), p.leap === '1')
    : jdnFromYmd(num(p.year, '年份无效', 1901, 2099), num(p.month, '月份无效', 1, 12), num(p.day, '日期无效', 1, 31));
  return { solar: ymdFromJdn(jdn), lunar: lunarFromJdn(jdn) };
}
export const jieqiOfYear = (y: number) => solarTermsOfYear(num(y, '年份无效', 1901, 2099)).map((t) => ({ name: t.name, time: new Date(t.utcMs + 8 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') }));
export function zeriReq(dal: Dal, body: any) {
  const event = String(body.event || '');
  if (!(ZERI_EVENTS as readonly string[]).includes(event)) throw new AppError(400, '请选择事项');
  const from = parseDate(body.from || null);
  const days = Math.min(180, Math.max(7, Number(body.days) || 60));
  const branches: number[] = [];
  const persons: { name: string; branches: number[]; fav: string[]; ji: string[] }[] = [];
  for (const pid of (body.profileIds || []).slice(0, 4)) {
    const { chart, analysis } = fullBazi(dal.birthOf(pid));
    const bs = [chart.pillars[0].branch, chart.pillars[2].branch];
    branches.push(...bs);
    persons.push({ name: dal.profileName(pid), branches: bs, fav: [...analysis.yongshen.yong, ...analysis.yongshen.xi], ji: analysis.yongshen.ji });
  }
  const list = selectDays(event, from, days, [], persons);
  return { event, avoid: [...new Set(branches)].map((b) => BRANCHES[b]), persons: persons.map((p) => ({ name: p.name, fav: p.fav, ji: p.ji })), days: list.slice(0, 30) };
}

// ---------------- 合婚 ----------------
export function hehunReq(dal: Dal, body: any): NewRecord {
  const pa = need(body.profileA, '请选择第一位档案'), pb = need(body.profileB, '请选择第二位档案');
  if (pa === pb) throw new AppError(400, '请选择两份不同的档案');
  const a = fullBazi(dal.birthOf(pa));
  const b = fullBazi(dal.birthOf(pb));
  const sameGender = a.chart.gender === b.chart.gender;
  let mode: PairMode = ['marriage', 'couple', 'partner'].includes(body.mode) ? body.mode : sameGender ? 'couple' : 'marriage';
  if (mode === 'marriage' && sameGender) mode = 'couple';
  // 男女合婚按惯例男命在前
  const [x, y, nx, ny] = mode === 'marriage' && a.chart.gender === 'female' ? [b, a, pb, pa] : [a, b, pa, pb];
  const names = [dal.profileName(nx), dal.profileName(ny)];
  const result = {
    ...hehun(x.chart, x.analysis, y.chart, y.analysis, mode),
    persons: [x, y].map((p, i) => ({ name: names[i], gender: p.chart.gender, pillars: p.chart.pillars.map((q) => q.name), yongshen: p.analysis.yongshen.summary })),
  };
  const label = mode === 'marriage' ? '合婚' : mode === 'couple' ? '伴侣配对' : '合作配对';
  return { kind: 'hehun', title: `${names[0]} × ${names[1]}（${label}）`, input: { profileA: pa, profileB: pb, mode }, result };
}

// ---------------- 起名 ----------------
/** 按档案或出生信息取喜用神 */
function namingBazi(dal: Dal, body: any) {
  let gender: 'male' | 'female' = body.gender === 'female' ? 'female' : 'male';
  if (body.profileId) {
    const { chart, analysis } = fullBazi(dal.birthOf(body.profileId));
    return { ...analysis.yongshen, gender: chart.gender, summary: `${chart.pillars.map((p) => p.name).join(' ')}，${analysis.yongshen.summary}` };
  }
  if (body.birth) {
    const { chart, analysis } = fullBazi({ ...validateBirth(body.birth), gender });
    return { ...analysis.yongshen, gender, summary: `${chart.pillars.map((p) => p.name).join(' ')}，${analysis.yongshen.summary}` };
  }
  if (Array.isArray(body.yong) && body.yong.length) return { yong: body.yong, xi: body.xi || [], ji: body.ji || [], gender, summary: '' };
  return null;
}
const strokesList = (v: unknown) => (Array.isArray(v) && v.length ? v.map(Number).filter((n) => n > 0 && n < 70) : typeof v === 'string' && v.trim() ? v.split(/[,，\s]+/).map(Number).filter((n) => n > 0 && n < 70) : undefined);

export function namingReq(dal: Dal, body: any): NewRecord {
  const surname = need(String(body.surname || '').trim(), '请填写姓氏');
  if ([...surname].length > 4 || ![...surname].every((c) => /\p{Script=Han}/u.test(c))) throw new AppError(400, '姓氏应为 1–4 个汉字');
  const bz = namingBazi(dal, body);
  if (!bz) throw new AppError(400, '请选择档案或填写出生信息以确定喜用神');
  const strokes = strokesList(body.surnameStrokes);
  const length = body.length === 1 ? 1 : 2;
  let names;
  try {
    names = generateNames({
      surname, surnameStrokes: strokes, gender: bz.gender, yong: bz.yong as any, xi: bz.xi as any, ji: bz.ji as any, length,
      generationChar: body.generationChar || undefined, generationPos: body.generationPos === 2 ? 2 : 1,
      preferChars: body.preferChars ? [...String(body.preferChars)].filter((c) => /\p{Script=Han}/u.test(c)) : undefined,
      avoidChars: body.avoidChars ? [...String(body.avoidChars)] : undefined, limit: 30,
    });
  } catch (e) { throw new AppError(400, (e as Error).message); }
  // 改名：先测评现在的名字，候选名逐个与之对比
  let current: any;
  if (body.currentName) {
    const full = String(body.currentName).trim();
    const sp = full.startsWith(surname) ? { surname, given: full.slice(surname.length) } : splitName(full);
    if (sp.surname !== surname) throw new AppError(400, `现名的姓「${sp.surname}」与填写的姓「${surname}」不一致`);
    try { current = evaluateName({ surname, given: sp.given, surnameStrokes: strokes, yong: bz.yong as any, xi: bz.xi as any, ji: bz.ji as any, gender: bz.gender }); } catch (e) { throw new AppError(400, (e as Error).message); }
  }
  const combos = luckyStrokeCombos(surnameStrokes(surname, strokes), length as 1 | 2, 12);
  return {
    kind: 'naming', title: current ? `${current.surname}${current.given} 改名` : `${surname}姓起名`,
    input: { surname, gender: bz.gender, profileId: body.profileId, currentName: body.currentName || undefined },
    result: { names, yongshen: { yong: bz.yong, xi: bz.xi, ji: bz.ji, summary: bz.summary }, current, combos }, profileId: body.profileId,
  };
}
/** 逐字查询：康熙笔画、繁体、读音、五行（取法）、是否常用 */
export function namingChars(body: any) {
  const text = [...String(body.text || '')].filter((c) => /\p{Script=Han}/u.test(c)).slice(0, 8);
  const sur = body.surname ? String(body.surname) : '';
  return text.map((c, i) => {
    const n = nameChar(c, { reading: i < [...sur].length ? (SURNAME_READING[sur] || [])[i] || SURNAME_READING[c]?.[0] : undefined });
    return n ? { char: c, trad: n.trad, kangxi: n.kangxi, strokes: n.strokes, mark: n.mark, element: n.element, elementMethod: n.elementMethod, common: n.common, polyphonic: n.polyphonic, meaning: n.meaning } : { char: c, missing: true };
  });
}
export function namingEvaluate(dal: Dal, body: any) {
  const bz = namingBazi(dal, body);
  const given = body.given !== undefined ? String(body.given).trim() : undefined;
  const sur = body.surname !== undefined ? String(body.surname).trim() : undefined;
  if (!given && !body.fullName) throw new AppError(400, '请输入名字');
  try {
    const r = evaluateName({
      surname: sur || undefined, given, fullName: body.fullName ? String(body.fullName).trim() : undefined,
      surnameStrokes: strokesList(body.surnameStrokes), givenStrokes: strokesList(body.givenStrokes),
      yong: bz?.yong as any, xi: bz?.xi as any, ji: bz?.ji as any, gender: bz?.gender || (body.gender === 'female' ? 'female' : body.gender === 'male' ? 'male' : undefined),
    });
    return { ...r, yongshen: bz ? { yong: bz.yong, xi: bz.xi, ji: bz.ji, summary: bz.summary } : null };
  } catch (e) { throw new AppError(400, (e as Error).message); }
}
export const industries = () => Object.entries(INDUSTRY_ELEMENT).map(([name, element]) => ({ name, element }));
export function brandReq(dal: Dal, body: any) {
  const industry = String(body.industry || '');
  if (!INDUSTRY_ELEMENT[industry]) throw new AppError(400, '请选择行业');
  let fav: string[] | undefined, ji: string[] | undefined, owner = '';
  if (body.profileId) {
    const { analysis } = fullBazi(dal.birthOf(body.profileId));
    fav = [...analysis.yongshen.yong, ...analysis.yongshen.xi]; ji = analysis.yongshen.ji; owner = analysis.yongshen.summary;
  }
  const list = generateBrandNames({ industry, suffix: String(body.suffix || '').slice(0, 20), city: String(body.city || '').slice(0, 10), ownerFav: fav as any, ownerJi: ji as any, preferChars: String(body.preferChars || ''), avoidChars: String(body.avoidChars || ''), count: 24 });
  return { industry, industryElement: INDUSTRY_ELEMENT[industry], owner, candidates: list.map((c) => ({ ...c, chars: c.chars.map((x) => ({ char: x.char, element: x.element, strokes: x.strokes, pinyin: x.pinyin, meaning: x.meaning })) })) };
}
export function englishReq(dal: Dal, body: any) {
  let gender: 'male' | 'female' = body.gender === 'female' ? 'female' : 'male';
  let fav: string[] = [];
  if (body.profileId) {
    const { chart, analysis } = fullBazi(dal.birthOf(body.profileId));
    gender = chart.gender; fav = [...analysis.yongshen.yong, ...analysis.yongshen.xi];
  }
  const given = String(body.chineseName || '').trim();
  let pinyin: string[] = String(body.pinyin || '').trim().split(/[\s,，]+/).filter(Boolean);
  if (!pinyin.length && given) pinyin = [...given].map((c) => CHAR_MAP.get(c)?.pinyin || '').filter(Boolean);
  if (!pinyin.length) throw new AppError(400, '请填写中文名（字库内的字）或拼音');
  return { pinyin, gender, candidates: suggestEnglishNames({ pinyin, gender, fav: fav as any, count: 12 }) };
}

// ---------------- 风水、相学 ----------------
export function fengshuiReq(dal: Dal, body: any): NewRecord {
  const kind = body.kind === 'yin' ? 'yin' : 'yang';
  const facingDeg = num(body.facingDeg, '请填写朝向度数（0–360）', 0, 360);
  const sittingDeg = (facingDeg + 180) % 360;
  const year = Number(body.year) || todayCN().y;
  const period = Number(body.period) || periodOf(Number(body.builtYear) || year);
  let person: { gua: string } | undefined;
  let personInfo: any;
  if (body.profileId) {
    const b = dal.birthOf(body.profileId);
    const solarY = b.calendar === 'lunar' ? ymdFromJdn(jdnFromLunar(b.year, b.month, b.day, !!b.leap)) : { year: b.year, month: b.month, day: b.day };
    personInfo = lifeGua(guaYearOf(solarY.year, solarY.month, solarY.day), b.gender);
    person = { gua: personInfo.gua };
  }
  const result = {
    kind, facingDeg, person: personInfo, bazhai: bazhai(sittingDeg, person), flyingStars: flyingStars(sittingDeg, period, year),
    rooms: Array.isArray(body.rooms) ? body.rooms.slice(0, 30) : [], shaQi: Array.isArray(body.shaQi) ? body.shaQi.slice(0, 20) : [],
    observations: Array.isArray(body.observations) ? body.observations.slice(0, 20) : [], notes: String(body.notes || '').slice(0, 500),
    assetIds: Array.isArray(body.assetIds) ? body.assetIds.slice(0, 6) : [],
  };
  return { kind: 'fengshui', title: body.title || `${kind === 'yin' ? '阴宅' : '阳宅'} 坐${result.bazhai.sitting.name}向${result.bazhai.facing.name}`, input: { kind, facingDeg, period, year }, result, profileId: body.profileId };
}
export function xiangxueReq(body: any): NewRecord {
  const kind = body.kind === 'face' ? 'face' : 'palm';
  const result = interpretFeatures(kind, body.features || {}, body.age ? Number(body.age) : undefined);
  if (!result.items.length) throw new AppError(400, '请至少确认一项特征');
  return { kind: 'xiangxue', title: kind === 'palm' ? '手相分析' : '面相分析', input: { kind, features: body.features, age: body.age }, result, profileId: body.profileId };
}

// ---------------- 阴宅 ----------------
const YIN_ACTIONS: Record<string, { risk: string; actions: string[]; avoid?: string[] }> = {
  分金: { risk: '向首接近空亡线', actions: ['下葬前用罗盘在穴前、穴后各测一次，取平均', '偏离山中线超过 6° 时调整至本山正中（避开骑缝）', '请地师以分金复核后再定穴'], avoid: ['骑线出卦'] },
  向与局: { risk: '向与水口不配', actions: ['按水口所定之局，改立生、旺、墓、养等吉向', '若地形无法改向，可用人工砂水调整来去水路'], avoid: ['立死、绝、病位之向'] },
  去水: { risk: '去水冲破生旺', actions: ['修整排水沟，使水从墓库、绝方流出', '在破口处培土植树作关锁'], avoid: ['水从长生、帝旺、临官方直去'] },
  来水: { risk: '来水方位不吉', actions: ['引水改从生旺方入堂，或以矮墙、植被遮挡不吉来水'], avoid: ['病、死、绝方来水直冲穴前'] },
  黄泉: { risk: '犯八路黄泉', actions: ['黄泉方填高、植树，不开水路、不设排水口'], avoid: ['黄泉方来水或去水'] },
  飞星: { risk: '上山下水', actions: ['坐后宜实（有山）、向前宜虚（有水），如反之可人工堆土或开池调整', '或改变下葬年份以换元运'], avoid: ['坐后见水、向前见高山逼压'] },
  三煞: { risk: '当年三煞', actions: ['改年安葬，或暂厝后择吉年迁葬', '必须当年进行时，以日课制煞（请择日师）'], avoid: ['当年在坐山动土'] },
  岁破: { risk: '当年岁破', actions: ['改年安葬'], avoid: ['岁破年动土修坟'] },
  五黄: { risk: '五黄到坐山', actions: ['当年不在坐山方动土；必须动工时择五黄退位之月'], avoid: ['五黄方大兴土木'] },
  亡命: { risk: '年冲亡命', actions: ['改年安葬，或择日课合亡命化冲'], avoid: [] },
  坐山冲命: { risk: '坐山冲亡命', actions: ['请地师调整坐向，或以日课化解'], avoid: [] },
};
export function yinzhaiInsight(r: any): Insight {
  const good = r.findings.filter((f: any) => f.tone === '吉').map((f: any) => ({ aspect: f.aspect, text: f.text, basis: f.basis }));
  const bad = r.findings.filter((f: any) => f.tone === '凶').map((f: any) => ({ aspect: f.aspect, text: f.text, basis: f.basis }));
  const plan = r.findings.filter((f: any) => f.tone === '凶').map((f: any, i: number) => {
    const key = String(f.aspect).split('·')[0];
    const a = YIN_ACTIONS[key] || YIN_ACTIONS[f.aspect];
    const form = YIN_FORMS.find((x) => f.aspect.endsWith(x.ref));
    return {
      key: `yin${i}`, risk: a?.risk || `${f.aspect}不足`, severity: /三煞|岁破|黄泉|分金|上山下水/.test(f.aspect + f.text) ? '高' as const : '中' as const, why: `${f.text}（${f.basis}）`,
      actions: a?.actions || (form ? [`${form.group}不足：可通过培土、植树、筑墙、修整水路等方式补救（${form.good}）`, '请专业地师现场复核'] : ['请专业地师现场复核']),
      ...(a?.avoid?.length ? { avoid: a.avoid } : {}),
    };
  });
  return {
    derivation: r.steps, good, bad, plan,
    general: ['阴宅以「龙真、穴的、砂秀、水抱、向吉」为要，形峦为体、理气为用。', '下葬日课另择：在「黄历择日」选「安葬」，并加入主事孝子的档案。', '修坟、立碑同样看当年三煞、岁破与五黄。'],
    summary: `有利 ${good.length} 项，不利 ${bad.length} 项${r.ju ? `；${r.ju}局` : ''}。`,
  };
}
const YIN_SLOT_KEYS = new Set(YIN_PHOTO_SLOTS.map((x) => x.key));
const optDeg = (v: unknown) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? undefined : Math.round((((Number(v) % 360) + 360) % 360) * 10) / 10);
/** 阴宅实景照片：只保留缩略图（看结果用）、拍摄位置、罗盘方位和识别描述 */
export function yinPhotoMeta(raw: unknown, facingDeg?: number) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 12).filter((p: any) => p && YIN_SLOT_KEYS.has(String(p.slot))).map((p: any) => {
    const deg = optDeg(p.deg);
    const thumb = typeof p.thumb === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.thumb) && p.thumb.length <= 160_000 ? p.thumb : undefined;
    return {
      slot: String(p.slot), deg, mountain: deg !== undefined ? mountainOfDeg(deg) : undefined,
      role: deg !== undefined && facingDeg !== undefined ? relativeRole(deg, facingDeg).role : undefined,
      thumb, observations: Array.isArray(p.observations) ? p.observations.slice(0, 6).map((x: unknown) => String(x).slice(0, 200)) : undefined,
      takenAt: Number(p.takenAt) || undefined,
    };
  });
}
const mountainOfDeg = (d: number) => MOUNTAINS[Math.round(d / 15) % 24];
/** 给看图模型的说明：每张照片的拍摄位置与方位 */
export function yinVisionContext(photos: { slot: string; deg?: number }[], facingDeg?: number) {
  return {
    facing: facingDeg !== undefined ? { deg: facingDeg, mountain: mountainOfDeg(facingDeg) } : undefined,
    photos: photos.map((p, i) => {
      const sl = YIN_PHOTO_SLOTS.find((x) => x.key === p.slot);
      return { index: i + 1, slot: sl?.label || p.slot, deg: p.deg, mountain: p.deg !== undefined ? mountainOfDeg(p.deg) : undefined, role: p.deg !== undefined && facingDeg !== undefined ? relativeRole(p.deg, facingDeg).role : undefined, checks: sl?.forms };
    }),
  };
}
/** 整理看图模型的输出：只接受已知的形峦项与合理的字段 */
export function normalizeYinVision(parsed: any, n: number) {
  const forms: Record<string, boolean> = {};
  for (const f of YIN_FORMS) { const v = parsed?.forms?.[f.key]; if (typeof v === 'boolean') forms[f.key] = v; }
  const photos = Array.from({ length: n }, (_, i) => {
    const p = (Array.isArray(parsed?.photos) ? parsed.photos : []).find((x: any) => Number(x?.index) === i + 1);
    return { index: i + 1, observations: Array.isArray(p?.observations) ? p.observations.slice(0, 6).map((x: unknown) => String(x).slice(0, 200)).filter(Boolean) : [] };
  });
  const sha = (Array.isArray(parsed?.sha) ? parsed.sha : []).slice(0, 10).map((x: any) => ({ type: String(x?.type || '其他').slice(0, 20), detail: String(x?.detail || '').slice(0, 160), photo: Number(x?.photo) >= 1 && Number(x?.photo) <= n ? Number(x.photo) : undefined }));
  return { photos, forms, sha, notes: String(parsed?.notes || '').slice(0, 300) };
}

export function yinzhaiReq(dal: Dal, body: any): NewRecord {
  const facingDeg = num(body.facingDeg, '请填写向首度数（0–360）', 0, 360);
  const opt = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : num(v, '方位度数应在 0–360 之间', 0, 360));
  const forms: Record<string, boolean> = {};
  for (const f of YIN_FORMS) if (typeof body.forms?.[f.key] === 'boolean') forms[f.key] = body.forms[f.key];
  let deceasedBirthYear = body.deceasedBirthYear ? num(body.deceasedBirthYear, '亡者出生年份无效', 1850, 2100) : undefined;
  if (!deceasedBirthYear && body.profileId) { const b = dal.birthOf(body.profileId); deceasedBirthYear = b.year; }
  const year = body.year ? num(body.year, '年份无效', 1901, 2099) : todayCN().y;
  const photos = yinPhotoMeta(body.photos, facingDeg);
  // 水口、来水没有手选时，用对准该方向拍的照片方位
  const fromPhoto = (slot: string) => photos.find((p) => p.slot === slot && p.deg !== undefined)?.deg;
  const waterExitDeg = opt(body.waterExitDeg) ?? fromPhoto('waterExit');
  const waterFromDeg = opt(body.waterFromDeg) ?? fromPhoto('waterFrom');
  const photoSha = (Array.isArray(body.photoSha) ? body.photoSha : []).slice(0, 10).map((x: any) => ({ type: need(String(x?.type || '').trim(), '形煞类型不能为空').slice(0, 20), detail: String(x?.detail || '').slice(0, 160), slot: YIN_SLOT_KEYS.has(String(x?.slot)) ? String(x.slot) : undefined, deg: optDeg(x?.deg) }));
  const r = yinzhai({ facingDeg, waterExitDeg, waterFromDeg, year, forms, deceasedBirthYear, photos: photos.map((p) => ({ slot: p.slot, deg: p.deg })), photoSha });
  const descendantYears = (Array.isArray(body.descendantYears) ? body.descendantYears : []).map(Number).filter((y: number) => Number.isInteger(y) && y >= 1900 && y <= 2100).slice(0, 6);
  const result = { ...r, notes: String(body.notes || '').slice(0, 500), name: String(body.name || '').slice(0, 30), deceasedBirthYear, descendantYears, photos, photoSha };
  return { kind: 'yinzhai', title: body.name ? `${String(body.name).slice(0, 20)} 坐${r.sitting.name}向${r.facing.name}` : `阴宅 坐${r.sitting.name}向${r.facing.name}`, input: { facingDeg, year, waterExitDeg, waterFromDeg }, result, profileId: body.profileId };
}
export const yinForms = () => YIN_FORMS;

// ---------------- 号码 ----------------
function favOf(dal: Dal, profileId?: string) {
  if (!profileId) return undefined;
  const { analysis } = fullBazi(dal.birthOf(profileId));
  return { yong: analysis.yongshen.yong, xi: analysis.yongshen.xi, ji: analysis.yongshen.ji, summary: analysis.yongshen.summary, name: dal.profileName(profileId) };
}
export function haomaReq(dal: Dal, body: any): NewRecord {
  const kind = body.kind === 'plate' ? 'plate' : 'phone';
  const number = need(String(body.number || '').trim(), kind === 'phone' ? '请输入手机号码' : '请输入车牌号').slice(0, 30);
  const fav = favOf(dal, body.profileId);
  let analysis;
  try { analysis = analyzeNumber(number, { kind, yong: fav?.yong as any, xi: fav?.xi as any, ji: fav?.ji as any }); } catch (e) { throw new AppError(400, (e as Error).message); }
  const result = { ...analysis, owner: fav ? { name: fav.name, summary: fav.summary, yong: fav.yong, xi: fav.xi, ji: fav.ji, lucky: luckyDigits([...fav.yong, ...fav.xi] as any), unlucky: luckyDigits(fav.ji as any) } : undefined };
  return { kind: 'haoma', title: `${kind === 'phone' ? '手机号' : '车牌'} ${number}`, input: { kind, number }, result, profileId: body.profileId };
}
/** 选号：比较多个候选号码，或按喜用推荐尾号 */
export function haomaPick(dal: Dal, body: any) {
  const kind = body.kind === 'plate' ? 'plate' : 'phone';
  const fav = favOf(dal, body.profileId);
  const list: string[] = (Array.isArray(body.candidates) ? body.candidates : String(body.candidates || '').split(/[\s,，;；]+/)).map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 50);
  const ranked = list.map((n) => { try { const a = analyzeNumber(n, { kind, yong: fav?.yong as any, xi: fav?.xi as any, ji: fav?.ji as any }); return { number: n, score: a.score, level: a.level, tail: a.tail.pair?.star || '', stars: a.pairs.map((p) => p.star) }; } catch (e) { return { number: n, error: (e as Error).message, score: -1 }; } }).sort((a, b) => b.score - a.score);
  const tails = suggestTails({ length: Math.min(5, Math.max(2, Number(body.tailLength) || (kind === 'phone' ? 4 : 3))), yong: fav?.yong as any, xi: fav?.xi as any, ji: fav?.ji as any, prefix: String(body.prefix || ''), avoid4: body.avoid4 !== false, count: 12 });
  return { kind, owner: fav ? { name: fav.name, summary: fav.summary, lucky: luckyDigits([...fav.yong, ...fav.xi] as any), unlucky: luckyDigits(fav.ji as any) } : undefined, ranked, tails };
}
export function haomaInsight(r: any): Insight {
  const good = r.findings.filter((f: any) => f.tone === '吉').map((f: any) => ({ aspect: f.aspect, text: f.text, basis: f.basis }));
  const bad = r.findings.filter((f: any) => f.tone === '凶').map((f: any) => ({ aspect: f.aspect, text: f.text, basis: f.basis }));
  const plan: Insight['plan'] = [];
  if (bad.length) plan.push({
    key: 'haoma', risk: r.kind === 'phone' ? '号码磁场或五行不利' : '车牌数字不利', severity: r.score < 50 ? '高' : '中', why: bad.map((b: any) => b.text).join(' '),
    actions: r.kind === 'phone'
      ? ['能换号时：用「选号」按喜用推荐尾号挑选新号码', '不便换号：可办一个吉号作副号，用于工作与收款', r.owner ? `日常多用喜用五行数字（${(r.owner.lucky || []).join('、')}）` : '先选择命主档案，结合八字喜用再判断']
      : ['可选号时：用「选号」比较候选车牌，优先尾数为喜用五行', '已上牌：不必强求更换，行车以安全驾驶为本'],
    avoid: r.owner?.unlucky?.length ? [`尾数忌用 ${r.owner.unlucky.join('、')}`] : undefined,
  });
  return {
    derivation: [
      { step: '取数字', result: r.digits, basis: r.kind === 'phone' ? '手机号去掉国家区号；磁场主要看号段之后的八位' : '车牌只取数字部分' },
      { step: '数字磁场', result: r.pairs.map((p: any) => `${p.pair}${p.star}`).join(' ') || '无', basis: '洛书数配后天八卦，两两相邻按八宅游年定生气、天医、延年、伏位、绝命、五鬼、六煞、祸害；0 隐、5 显' },
      ...(r.fav ? [{ step: '五行喜忌', result: `喜用 ${r.fav.good}，忌 ${r.fav.bad}，尾数属${r.fav.tailElement}（${r.fav.tailFav}）`, basis: '河图数五行与命主喜用神比对，越靠后的数字权重越高' }] : []),
      { step: '81 数理', result: `余 ${r.shuli.value}，${r.shuli.luck}`, basis: '尾四位 ÷ 80 取余' },
      { step: '综合评分', result: `${r.score} 分，${r.level}`, basis: '磁场（尾部加倍）＋五行喜忌＋数理' },
    ],
    good, bad, plan,
    general: ['号码吉凶为民间与现代数字能量学说法，仅供参考，命运更多取决于自身行动。'],
    summary: `${r.level}（${r.score} 分），有利 ${good.length} 项，不利 ${bad.length} 项。`,
  };
}

/** 从模型输出中提取 JSON（用于看图识别） */
export function extractJson(text: string): any {
  const m = /\{[\s\S]*\}/.exec(text.replace(/```json|```/g, ''));
  if (!m) throw new AppError(502, '模型未返回有效的识别结果');
  try { return JSON.parse(m[0]); } catch { throw new AppError(502, '模型返回的识别结果格式有误'); }
}
/** 解析翻译结果（JSON 字符串数组） */
export function parseJsonArray(text: string): unknown[] | undefined {
  const raw = text.replace(/```json|```/g, '');
  try { const a = JSON.parse(raw.slice(raw.indexOf('['), raw.lastIndexOf(']') + 1)); return Array.isArray(a) ? a : undefined; } catch { return undefined; }
}
