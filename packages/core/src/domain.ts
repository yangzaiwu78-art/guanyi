// 业务逻辑（服务器与手机本机模式共用）：参数校验、排盘、起卦、合婚、起名、风水、择日、AI 上下文。
// 数据读写通过 Dal 接口注入：服务器用数据库，手机用本机存储。
import {
  almanac, analyzeBazi, bazhai, BRANCHES, castCoins, CHAR_MAP, computeBazi, computeLiuren, computeLiuyao, computeQimen, computeZiwei, dailyFortune,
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

// ---------------- AI 上下文 ----------------
/** 以档案为对象（而非记录）的解读类型 */
export const PROFILE_KINDS = ['bazi', 'liunian', 'daily', 'career', 'health', 'love', 'ziwei'];
export const READING_KINDS = ['bazi', 'liunian', 'daily', 'career', 'health', 'love', 'ziwei', 'liuyao', 'meihua', 'hehun', 'naming', 'fengshui', 'xiangxue', 'qimen', 'liuren'];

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
