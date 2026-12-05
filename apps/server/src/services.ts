// 业务服务：档案、排盘计算、记录读写、AI 上下文构建
import {
  computeZiwei, analyzeBazi, computeBazi, dailyFortune, lifeCurve, liunian, liuyue, type BaziAnalysis, type BaziChart, type BirthInput,
  baziInsight, liuyaoInsight, meihuaInsight, hehunInsight, ziweiInsight, fengshuiInsight, xiangxueInsight, qimenInsight, liurenInsight, type Insight,
} from '@yijing/engine';
import { q } from './db';
import { HttpError, decrypt, encrypt, newId, now, type User } from './util';

export interface ProfileInput { name: string; relation?: string; gender: 'male' | 'female'; birth: Omit<BirthInput, 'gender'> }

export function validateBirth(b: any): Omit<BirthInput, 'gender'> {
  if (!b || typeof b !== 'object') throw new HttpError(400, '请填写出生信息');
  const y = Number(b.year), m = Number(b.month), d = Number(b.day);
  if (!(y >= 1901 && y <= 2099)) throw new HttpError(400, '出生年份需在 1901–2099 之间');
  if (!(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) throw new HttpError(400, '出生日期无效');
  const sc = b.shichen === undefined || b.shichen === null || b.shichen === '' ? undefined : Number(b.shichen);
  if (sc !== undefined && !(Number.isInteger(sc) && sc >= 0 && sc <= 12)) throw new HttpError(400, '时段无效');
  const hourUnknown = sc === undefined && (!!b.hourUnknown || b.hour === undefined || b.hour === null || b.hour === '');
  const hour = hourUnknown || sc !== undefined ? undefined : Number(b.hour);
  if (!hourUnknown && sc === undefined && !(hour! >= 0 && hour! <= 23)) throw new HttpError(400, '出生时间无效');
  const lon = b.longitude === undefined || b.longitude === null || b.longitude === '' ? undefined : Number(b.longitude);
  if (lon !== undefined && !(lon >= -180 && lon <= 180)) throw new HttpError(400, '经度无效');
  if (b.timezone) {
    try { new Intl.DateTimeFormat('en', { timeZone: b.timezone }); } catch { if (!/^[+-]\d{1,2}(:?\d{2})?$/.test(b.timezone)) throw new HttpError(400, '时区无效'); }
  }
  return {
    calendar: b.calendar === 'lunar' ? 'lunar' : 'solar', year: y, month: m, day: d, hour: sc === undefined ? hour : undefined, minute: hourUnknown || sc !== undefined ? undefined : Number(b.minute || 0), shichen: sc,
    leap: !!b.leap, hourUnknown, timezone: b.timezone || 'Asia/Shanghai', longitude: lon, latitude: b.latitude === undefined || b.latitude === '' ? undefined : Number(b.latitude),
    placeName: b.placeName ? String(b.placeName).slice(0, 60) : undefined, ziRule: b.ziRule === 'split' ? 'split' : 'next_day', useTrueSolarTime: b.useTrueSolarTime !== false,
  };
}

export function profileRow(user: User, id: string) {
  const r = q.get('SELECT * FROM profiles WHERE id = ? AND user_id = ?', id, user.id);
  if (!r) throw new HttpError(404, '档案不存在');
  return r;
}
export function profileOut(r: any) {
  return { id: r.id, name: r.name, relation: r.relation, gender: r.gender, birth: JSON.parse(decrypt(r.birth_enc)), createdAt: r.created_at };
}
export function createProfile(user: User, body: any) {
  const name = String(body.name || '').trim().slice(0, 30);
  if (!name) throw new HttpError(400, '请填写称呼');
  const gender = body.gender === 'female' ? 'female' : 'male';
  const birth = validateBirth(body.birth);
  computeBazi({ ...birth, gender }); // 提前校验（如农历日期无效）
  const count = q.get('SELECT COUNT(*) AS n FROM profiles WHERE user_id = ?', user.id)?.n || 0;
  if (count >= 50) throw new HttpError(400, '最多保存 50 份档案');
  const id = newId('pf_');
  q.run('INSERT INTO profiles(id, user_id, name, relation, gender, birth_enc, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?)', id, user.id, name, String(body.relation || '本人').slice(0, 20), gender, encrypt(JSON.stringify(birth)), now(), now());
  return profileOut(profileRow(user, id));
}
export function updateProfile(user: User, id: string, body: any) {
  const old = profileOut(profileRow(user, id));
  const name = body.name !== undefined ? String(body.name).trim().slice(0, 30) : old.name;
  const gender = body.gender ? (body.gender === 'female' ? 'female' : 'male') : old.gender;
  const birth = body.birth ? validateBirth(body.birth) : old.birth;
  computeBazi({ ...birth, gender });
  q.run('UPDATE profiles SET name = ?, relation = ?, gender = ?, birth_enc = ?, updated_at = ? WHERE id = ?', name, body.relation ?? old.relation, gender, encrypt(JSON.stringify(birth)), now(), id);
  return profileOut(profileRow(user, id));
}

export function birthOfProfile(user: User, id: string): BirthInput {
  const p = profileOut(profileRow(user, id));
  return { ...p.birth, gender: p.gender };
}

export interface FullBazi { chart: BaziChart; analysis: BaziAnalysis }
export function fullBazi(input: BirthInput): FullBazi {
  const chart = computeBazi(input);
  return { chart, analysis: analyzeBazi(chart) };
}
export function baziReport(input: BirthInput, year: number, today: { y: number; m: number; d: number }) {
  const { chart, analysis } = fullBazi(input);
  const ln = liunian(chart, analysis, year), ly = liuyue(chart, analysis, year);
  return {
    chart, analysis,
    liunian: ln,
    liuyue: ly,
    insight: baziInsight(chart, analysis, ln, ly),
    curve: lifeCurve(chart, analysis, 90),
    daily: dailyFortune(chart, analysis, today.y, today.m, today.d),
  };
}

export function saveRecord(user: User, kind: string, title: string, input: unknown, result: unknown, profileId?: string) {
  const id = newId('rc_');
  q.run('INSERT INTO records(id, user_id, kind, profile_id, title, input_json, result_json, created_at) VALUES(?,?,?,?,?,?,?,?)', id, user.id, kind, profileId ?? null, title.slice(0, 80), JSON.stringify(input), JSON.stringify(result), now());
  return id;
}
export function getRecord(user: User, id: string) {
  const r = q.get('SELECT * FROM records WHERE id = ? AND user_id = ?', id, user.id);
  if (!r) throw new HttpError(404, '记录不存在');
  const result = JSON.parse(r.result_json);
  return { id: r.id, kind: r.kind, title: r.title, profileId: r.profile_id, input: JSON.parse(r.input_json), result, insight: insightOf(r.kind, result), feedback: r.feedback, createdAt: r.created_at };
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
export const ziweiWithInsight = (z: ReturnType<typeof computeZiwei>) => ({ ...z, insight: ziweiInsight(z) });

/** 以档案为对象（而非记录）的解读类型 */
export const PROFILE_KINDS = ['bazi', 'liunian', 'daily', 'career', 'health', 'love', 'ziwei'];

/** 为 AI 构建上下文（只给模型需要的字段，控制长度） */
export function readingContext(user: User, kind: string, ref: { recordId?: string; profileId?: string; year?: number; date?: string }) {
  const todayParts = (ref.date || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)).split('-').map(Number);
  if (PROFILE_KINDS.includes(kind)) {
    const pid = ref.profileId || '';
    const birth = birthOfProfile(user, pid);
    if (kind === 'ziwei') {
      const y = ref.year || new Date().getFullYear();
      const z = computeZiwei(birth, y);
      return { context: { ziwei: z, insight: ziweiInsight(z) }, terms: [], cacheRef: `${pid}:${y}` };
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
    return { context: { chart: { pillars: slim.pillars, dayMaster: slim.dayMaster }, analysis: { yongshen: analysis.yongshen }, daily: d }, terms: [], cacheRef: `${pid}:${d.date}` };
  }
  const rec = getRecord(user, ref.recordId || '');
  if (rec.kind !== kind) throw new HttpError(400, '记录类型不匹配');
  const res: any = rec.result;
  const terms: string[] = [];
  if (kind === 'liuyao') terms.push(res.main?.name, res.changed?.name);
  if (kind === 'meihua') terms.push(res.main?.name, res.changed?.name, res.hu?.name);
  return { context: { question: rec.input?.question, ...(kind === 'naming' ? { names: res.names?.slice(0, 8), yongshen: res.yongshen } : { result: res, input: rec.input, insight: insightOf(kind, res) }) }, terms, cacheRef: rec.id };
}

export function slimChart(c: BaziChart) {
  return {
    gender: c.gender, solar: c.solar.text, trueSolar: c.trueSolar?.text, lunar: c.lunar.text, zodiac: c.zodiac,
    pillars: c.pillars.map((p) => ({ label: p.label, name: p.name, stemTenGod: p.stemTenGod, hidden: p.hidden.map((h) => `${h.name}${h.tenGod}`), nayin: p.nayin, stage: p.stage, kongwang: p.kongwang, shensha: p.shensha })),
    dayMaster: c.dayMaster, kongwang: c.kongwang, taiyuan: c.taiyuan.name, minggong: c.minggong.name, shengong: c.shengong.name,
    qiyun: c.qiyun.text, dayun: c.dayun.map((d) => `${d.startAge}岁(${d.startYear}) ${d.name} ${d.stemTenGod}/${d.branchTenGod}`), hourKnown: c.hourKnown, shichen: c.shichenLabel,
  };
}
