// 业务逻辑（服务器与手机本机模式共用）：参数校验、排盘、起卦、合婚、起名、风水、择日、AI 上下文。
// 数据读写通过 Dal 接口注入：服务器用数据库，手机用本机存储。
import {
  almanac, analyzeBazi, analyzeNumber, bazhai, controls, luckyDigits, suggestTails, yinzhai, YIN_FORMS, BRANCHES, castCoins, CHAR_MAP, computeBazi, computeLiuren, computeLiuyao, computeQimen, computeZiwei, dailyFortune,
  evaluateName, flyingStars, generateBrandNames, generateNames, guaYearOf, hehun, INDUSTRY_ELEMENT, interpretFeatures, jdnFromLunar, jdnFromYmd, lifeCurve,
  lifeGua, liunian, liuyue, lunarFromJdn, meihuaByNumbers, meihuaByTime, periodOf, qimenAdvice, QIMEN_TOPICS, QUESTION_CATEGORIES, selectDays, solarTermsOfYear,
  suggestEnglishNames, ymdFromJdn, ZERI_EVENTS, type BaziAnalysis, type BaziChart, type BirthInput, type PairMode,
  baziInsight, liuyaoInsight, meihuaInsight, hehunInsight, ziweiInsight, fengshuiInsight, xiangxueInsight, qimenInsight, liurenInsight, type Insight,
} from '@yijing/engine';
import { AppError } from './errors';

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
  if (!(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) throw new AppError(400, '出生日期无效');
  const sc = b.shichen === undefined || b.shichen === null || b.shichen === '' ? undefined : Number(b.shichen);
  if (sc !== undefined && !(Number.isInteger(sc) && sc >= 0 && sc <= 12)) throw new AppError(400, '时段无效');
  const hourUnknown = sc === undefined && (!!b.hourUnknown || b.hour === undefined || b.hour === null || b.hour === '');
  const hour = hourUnknown || sc !== undefined ? undefined : Number(b.hour);
  if (!hourUnknown && sc === undefined && !(hour! >= 0 && hour! <= 23)) throw new AppError(400, '出生时间无效');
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
  return {
    chart, analysis, liunian: ln, liuyue: ly,
    insight: baziInsight(chart, analysis, ln, ly),
    curve: lifeCurve(chart, analysis, 90),
    daily: dailyFortune(chart, analysis, today.y, today.m, today.d),
  };
}
export const ziweiWithInsight = (z: ReturnType<typeof computeZiwei>) => ({ ...z, insight: ziweiInsight(z) });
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
    const insight = baziInsight(chart, analysis, liunian(chart, analysis, y0i), liuyue(chart, analysis, y0i));
    if (kind === 'bazi') return { context: { chart: slim, analysis, insight }, terms, cacheRef: pid };
    if (kind === 'wealth') {
      const y0 = new Date().getFullYear();
      return { context: { topic: 'wealth', chart: slim, analysis: { strength: analysis.strength, yongshen: analysis.yongshen, geju: analysis.geju, tenGodCounts: analysis.tenGodCounts }, wealth: wealthProfile(chart, analysis, y0), insight }, terms: [...terms, '正财', '偏财', '财星'], cacheRef: `${pid}:${y0}` };
    }
    if (['career', 'health', 'love'].includes(kind)) {
      const y0 = new Date().getFullYear();
      const years = Array.from({ length: 10 }, (_, i) => { const l = liunian(chart, analysis, y0 + i); return { year: l.year, ganzhi: l.ganzhi, overall: l.overall, career: l.career, wealth: l.wealth, love: l.love, health: l.health, tags: l.tags }; });
      return { context: { topic: kind, chart: slim, analysis, nextTenYears: years, insight }, terms, cacheRef: `${pid}:${y0}` };
    }
    if (kind === 'liunian') {
      const y = ref.year || new Date().getFullYear();
      return { context: { chart: slim, analysis: { strength: analysis.strength, yongshen: analysis.yongshen, geju: analysis.geju }, liunian: liunian(chart, analysis, y), liuyue: liuyue(chart, analysis, y), insight }, terms, cacheRef: `${pid}:${y}` };
    }
    const d = dailyFortune(chart, analysis, todayParts[0], todayParts[1], todayParts[2]);
    return { context: { chart: { pillars: slim.pillars, dayMaster: slim.dayMaster }, analysis: { yongshen: analysis.yongshen }, daily: d }, terms: [] as string[], cacheRef: `${pid}:${d.date}` };
  }
  const rec = dal.getRecord(ref.recordId || '');
  if (rec.kind !== kind) throw new AppError(400, '记录类型不匹配');
  const res: any = rec.result;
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
export function namingReq(dal: Dal, body: any): NewRecord {
  const surname = need(String(body.surname || '').trim(), '请填写姓氏');
  let yong = body.yong, xi = body.xi, ji = body.ji, gender = body.gender === 'female' ? 'female' : 'male';
  let summary = '';
  if (body.profileId) {
    const { chart, analysis } = fullBazi(dal.birthOf(body.profileId));
    ({ yong, xi, ji } = analysis.yongshen);
    gender = chart.gender;
    summary = `${chart.pillars.map((p) => p.name).join(' ')}，${analysis.yongshen.summary}`;
  } else if (body.birth) {
    const { chart, analysis } = fullBazi({ ...validateBirth(body.birth), gender: gender as 'male' | 'female' });
    ({ yong, xi, ji } = analysis.yongshen);
    summary = `${chart.pillars.map((p) => p.name).join(' ')}，${analysis.yongshen.summary}`;
  }
  if (!Array.isArray(yong) || !yong.length) throw new AppError(400, '请选择档案或填写出生信息以确定喜用神');
  const strokes = Array.isArray(body.surnameStrokes) && body.surnameStrokes.length ? body.surnameStrokes.map(Number) : undefined;
  const names = generateNames({
    surname, surnameStrokes: strokes, gender: gender as 'male' | 'female', yong, xi, ji, length: body.length === 1 ? 1 : 2,
    generationChar: body.generationChar || undefined, generationPos: body.generationPos === 2 ? 2 : 1,
    preferChars: body.preferChars ? [...String(body.preferChars)] : undefined, avoidChars: body.avoidChars ? [...String(body.avoidChars)] : undefined, limit: 30,
  });
  return { kind: 'naming', title: `${surname}姓起名`, input: { surname, gender, profileId: body.profileId }, result: { names, yongshen: { yong, xi, ji, summary } }, profileId: body.profileId };
}
export function namingEvaluate(dal: Dal, body: any) {
  let yong: string[] | undefined;
  if (body.profileId) yong = fullBazi(dal.birthOf(body.profileId)).analysis.yongshen.yong;
  return evaluateName(need(String(body.fullName || '').trim(), '请输入姓名'), { surnameStrokes: body.surnameStrokes, givenStrokes: body.givenStrokes, yong: yong as any });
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
export function yinzhaiReq(dal: Dal, body: any): NewRecord {
  const facingDeg = num(body.facingDeg, '请填写向首度数（0–360）', 0, 360);
  const opt = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : num(v, '方位度数应在 0–360 之间', 0, 360));
  const forms: Record<string, boolean> = {};
  for (const f of YIN_FORMS) if (typeof body.forms?.[f.key] === 'boolean') forms[f.key] = body.forms[f.key];
  let deceasedBirthYear = body.deceasedBirthYear ? num(body.deceasedBirthYear, '亡者出生年份无效', 1850, 2100) : undefined;
  if (!deceasedBirthYear && body.profileId) { const b = dal.birthOf(body.profileId); deceasedBirthYear = b.year; }
  const year = body.year ? num(body.year, '年份无效', 1901, 2099) : todayCN().y;
  const r = yinzhai({ facingDeg, waterExitDeg: opt(body.waterExitDeg), waterFromDeg: opt(body.waterFromDeg), year, forms, deceasedBirthYear });
  const result = { ...r, notes: String(body.notes || '').slice(0, 500), name: String(body.name || '').slice(0, 30), deceasedBirthYear };
  return { kind: 'yinzhai', title: body.name ? `${String(body.name).slice(0, 20)} 坐${r.sitting.name}向${r.facing.name}` : `阴宅 坐${r.sitting.name}向${r.facing.name}`, input: { facingDeg, year, waterExitDeg: body.waterExitDeg, waterFromDeg: body.waterFromDeg }, result, profileId: body.profileId };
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
