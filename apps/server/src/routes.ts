// API 路由
import fs from 'node:fs';
import path from 'node:path';
import {
  almanac, bazhai, castCoins, computeLiuyao, evaluateName, FACE_FEATURES, flyingStars, generateNames, guaYearOf, hehun, interpretFeatures,
  jdnFromLunar, jdnFromYmd, lifeGua, lunarFromJdn, meihuaByNumbers, meihuaByTime, mountainOf, PALM_FEATURES, periodOf, QUESTION_CATEGORIES,
  type PairMode, computeZiwei, computeQimen, computeLiuren, qimenAdvice, QIMEN_TOPICS, generateBrandNames, suggestEnglishNames, INDUSTRY_ELEMENT, registerChars, resetCustomChars, CHAR_MAP, CHAR_DICT, ALL_HEXAGRAMS, TRIGRAMS, selectDays, solarTermsOfYear, ymdFromJdn, ZERI_EVENTS, BRANCHES, SURNAME_STROKES,
} from '@yijing/engine';
import { config } from './config';
import { mailConfigured, sendMail } from './mailer';
import { db, getSetting, q, setSetting } from './db';
import {
  HttpError, Router, STREAMED, decrypt, encrypt, hashPassword, maskKey, need, newId, now, num, randomToken, sha256, sseStart, verifyPassword, type Ctx, type User,
} from './util';
import {
  PROFILE_KINDS, baziReport, birthOfProfile, createProfile, fullBazi, getRecord, profileOut, profileRow, readingContext, saveRecord, updateProfile, validateBirth, insightOf, ziweiWithInsight,
} from './services';
import { DEFAULT_LIMITS, TIERS, checkQuota, extractJson, getRoute, runAI, tierOf, type Tier } from './ai/gateway';
import { PROVIDER_PRESETS, listModels, streamChat, type ProviderKind } from './ai/providers';
import { DEFAULT_PROMPTS, activePrompt, savePrompt } from './ai/prompts';
import { DEFAULT_CRISIS_MESSAGE, checkInput } from './ai/safety';

export const router = new Router();
const SESSION_DAYS = 90;

// ---------------- 认证 ----------------
export function issueToken(userId: string) {
  const token = randomToken();
  q.run('INSERT INTO sessions(token_hash, user_id, created_at, expires_at) VALUES(?,?,?,?)', sha256(token), userId, now(), now() + SESSION_DAYS * 86400000);
  return token;
}
export function userFromToken(token?: string): User | undefined {
  if (!token) return undefined;
  const r = q.get('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?', sha256(token), now());
  return r as User | undefined;
}
const userOut = (u: any) => ({ id: u.id, email: u.email, displayName: u.display_name, role: u.role, isGuest: !!u.is_guest, lang: u.lang });
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

router.post('/api/auth/guest', 'none', ({ body }) => {
  const id = newId('u_');
  q.run('INSERT INTO users(id, is_guest, lang, created_at) VALUES(?,?,?,?)', id, 1, body.lang || 'zh-Hans', now());
  return { token: issueToken(id), user: userOut(q.get('SELECT * FROM users WHERE id = ?', id)) };
});
router.post('/api/auth/register', 'optional', ({ body, user }) => {
  const email = String(body.email || '').trim().toLowerCase();
  const pw = String(body.password || '');
  if (!EMAIL.test(email)) throw new HttpError(400, '邮箱格式不正确');
  if (pw.length < 8) throw new HttpError(400, '密码至少 8 位');
  if (q.get('SELECT 1 FROM users WHERE email = ?', email)) throw new HttpError(409, '该邮箱已注册');
  const hasAdmin = !!q.get("SELECT 1 FROM users WHERE role = 'admin'");
  const role = !hasAdmin && !config.adminEmail ? 'admin' : 'user';
  let id: string;
  if (user && user.is_guest) {
    id = user.id; // 游客升级为正式账号，保留数据
    q.run('UPDATE users SET email = ?, password_hash = ?, display_name = ?, is_guest = 0, role = ? WHERE id = ?', email, hashPassword(pw), body.displayName || null, role, id);
  } else {
    id = newId('u_');
    q.run('INSERT INTO users(id, email, password_hash, display_name, role, is_guest, lang, created_at) VALUES(?,?,?,?,?,?,?,?)', id, email, hashPassword(pw), body.displayName || null, role, 0, body.lang || 'zh-Hans', now());
  }
  return { token: issueToken(id), user: userOut(q.get('SELECT * FROM users WHERE id = ?', id)) };
});
router.post('/api/auth/login', 'none', ({ body }) => {
  const email = String(body.email || '').trim().toLowerCase();
  const u = q.get('SELECT * FROM users WHERE email = ?', email);
  if (!u || !u.password_hash || !verifyPassword(String(body.password || ''), u.password_hash)) throw new HttpError(401, '邮箱或密码错误');
  return { token: issueToken(u.id), user: userOut(u) };
});
// 找回密码：配置了 SMTP_URL 时发送重置链接；无论邮箱是否存在都返回相同结果，避免泄露注册信息
router.post('/api/auth/forgot', 'none', async ({ body, ip }) => {
  if (!mailConfigured()) throw new HttpError(501, '站点未配置邮件服务，请联系管理员在后台重置密码', 'not_configured');
  const email = String(body.email || '').trim().toLowerCase();
  const recent = q.get('SELECT COUNT(*) AS n FROM usage_logs WHERE ip = ? AND task = ? AND created_at > ?', ip, 'auth.forgot', now() - 3600e3)?.n || 0;
  if (recent >= 5) throw new HttpError(429, '请求过于频繁，请一小时后再试');
  q.run('INSERT INTO usage_logs(user_id, ip, task, ok, created_at) VALUES(?,?,?,?,?)', null, ip, 'auth.forgot', 1, now());
  const u = q.get('SELECT * FROM users WHERE email = ? AND is_guest = 0', email);
  if (u) {
    const token = randomToken();
    q.run('INSERT INTO password_resets(token_hash, user_id, expires_at) VALUES(?,?,?)', sha256(token), u.id, now() + 3600e3);
    const base = (process.env.PUBLIC_URL || String(body.origin || '')).replace(/\/$/, '');
    const link = `${base}/#/reset?token=${token}`;
    try {
      await sendMail(email, '重置观易账号密码', `你好，\n\n请在 1 小时内打开下面的链接设置新密码：\n${link}\n\n如果不是你本人操作，请忽略这封邮件，你的密码不会改变。`);
    } catch (e) { throw new HttpError(502, `邮件发送失败：${(e as Error).message}`); }
  }
  return { ok: true };
});
router.post('/api/auth/reset', 'none', ({ body }) => {
  const token = String(body.token || '');
  const pw = String(body.password || '');
  if (pw.length < 8) throw new HttpError(400, '新密码至少 8 位');
  const r = q.get('SELECT * FROM password_resets WHERE token_hash = ?', sha256(token));
  if (!r || r.expires_at < now()) throw new HttpError(400, '链接无效或已过期，请重新申请');
  q.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(pw), r.user_id);
  q.run('DELETE FROM password_resets WHERE user_id = ?', r.user_id);
  q.run('DELETE FROM sessions WHERE user_id = ?', r.user_id); // 旧会话全部失效
  return { ok: true };
});
router.post('/api/auth/logout', 'user', ({ req }) => {
  const t = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  q.run('DELETE FROM sessions WHERE token_hash = ?', sha256(t));
  return { ok: true };
});
for (const p of ['sms', 'apple', 'google', 'wechat']) {
  router.post(`/api/auth/${p}`, 'none', () => { throw new HttpError(501, `${p} 登录需在部署时配置对应的开发者凭证（见 README「第三方登录」）`, 'not_configured'); });
}
router.get('/api/me', 'user', ({ user }) => userOut(user));
router.put('/api/me', 'user', ({ user, body }) => {
  const lang = ['zh-Hans', 'zh-Hant', 'en'].includes(body.lang) ? body.lang : user!.lang;
  q.run('UPDATE users SET display_name = ?, lang = ? WHERE id = ?', body.displayName ?? user!.display_name, lang, user!.id);
  return userOut(q.get('SELECT * FROM users WHERE id = ?', user!.id));
});
router.post('/api/me/password', 'user', ({ user, body, req }) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', user!.id)!;
  if (!u.password_hash) throw new HttpError(400, '游客账号请先注册');
  if (!verifyPassword(String(body.oldPassword || ''), u.password_hash)) throw new HttpError(400, '原密码不正确');
  const pw = String(body.newPassword || '');
  if (pw.length < 8) throw new HttpError(400, '新密码至少 8 位');
  q.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(pw), u.id);
  const cur = sha256((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
  q.run('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', u.id, cur); // 其他设备需重新登录
  return { ok: true };
});
router.get('/api/me/export', 'user', ({ user }) => ({
  user: userOut(user),
  profiles: q.all('SELECT * FROM profiles WHERE user_id = ?', user!.id).map(profileOut),
  records: q.all('SELECT * FROM records WHERE user_id = ?', user!.id).map((r) => ({ ...r, input_json: JSON.parse(r.input_json), result_json: JSON.parse(r.result_json) })),
  readings: q.all('SELECT id, task, content, created_at FROM readings WHERE user_id = ?', user!.id),
  conversations: q.all('SELECT * FROM conversations WHERE user_id = ?', user!.id).map((c) => ({ ...c, messages: q.all('SELECT role, content, created_at FROM messages WHERE conversation_id = ?', c.id) })),
}));
router.del('/api/me', 'user', ({ user }) => {
  for (const a of q.all('SELECT file FROM assets WHERE user_id = ?', user!.id)) fs.rmSync(a.file, { force: true });
  q.run('DELETE FROM users WHERE id = ?', user!.id); // 级联删除档案、记录、对话、图片记录
  return { ok: true };
});

// ---------------- 公共配置 ----------------
export const DEFAULT_BRANDING = { appName: '观易', slogan: '以易观心 · 知命而行', primaryColor: '#B23A2E', logoLight: '', logoDark: '', splash: '' };
export const DEFAULT_DISCLAIMER = '本应用内容基于中国传统文化理论，仅供参考与娱乐，不构成医疗、法律、投资建议。AI 生成内容可能存在错误。';
router.get('/api/public/config', 'none', () => ({
  branding: getSetting('branding', DEFAULT_BRANDING), region: config.region, languages: ['zh-Hans', 'zh-Hant', 'en'],
  disclaimer: getSetting('disclaimer', DEFAULT_DISCLAIMER), modelDisclosure: getSetting('modelDisclosure', ''),
  questionCategories: Object.keys(QUESTION_CATEGORIES), zeriEvents: ZERI_EVENTS, palmFeatures: PALM_FEATURES, faceFeatures: FACE_FEATURES,
  /** 站点是否已配置真实模型（否则只有离线模板） */
  aiReady: (Object.keys(TIERS) as Tier[]).filter((t) => t !== 'vision').some((t) => getRoute(t).chain.some((c) => c.providerId !== 'prov_mock' && q.get('SELECT 1 FROM providers WHERE id = ? AND enabled = 1', c.providerId))),
  allowUserModels: getSetting('allowUserModels', true),
  mailEnabled: mailConfigured(),
}));
router.get('/api/public/branding/logo', 'none', ({ res, url }) => {
  const b = getSetting('branding', DEFAULT_BRANDING);
  const data = url.searchParams.get('dark') ? b.logoDark || b.logoLight : b.logoLight;
  const m = /^data:([^;]+);base64,(.+)$/.exec(data || '');
  if (!m) throw new HttpError(404, '未设置 Logo');
  res.writeHead(200, { 'Content-Type': m[1], 'Cache-Control': 'public, max-age=300', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" });
  res.end(Buffer.from(m[2], 'base64'));
  return STREAMED;
});

// ---------------- 档案 ----------------
router.get('/api/profiles', 'user', ({ user }) => q.all('SELECT * FROM profiles WHERE user_id = ? ORDER BY created_at', user!.id).map(profileOut));
router.post('/api/profiles', 'user', ({ user, body }) => createProfile(user!, body));
router.get('/api/profiles/:id', 'user', ({ user, params }) => profileOut(profileRow(user!, params.id)));
router.put('/api/profiles/:id', 'user', ({ user, params, body }) => updateProfile(user!, params.id, body));
router.del('/api/profiles/:id', 'user', ({ user, params }) => { profileRow(user!, params.id); q.run('DELETE FROM profiles WHERE id = ?', params.id); return { ok: true }; });

const todayCN = () => { const d = new Date(Date.now() + 8 * 3600e3); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
const parseDate = (s: string | null) => {
  if (!s) return todayCN();
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (!m) throw new HttpError(400, '日期格式应为 YYYY-MM-DD');
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
};

// ---------------- 八字 ----------------
router.get('/api/profiles/:id/bazi', 'user', ({ user, params, url }) => {
  const year = Number(url.searchParams.get('year')) || todayCN().y;
  return baziReport(birthOfProfile(user!, params.id), year, parseDate(url.searchParams.get('date')));
});
router.post('/api/bazi', 'optional', ({ body }) => {
  const birth = validateBirth(body.birth);
  return baziReport({ ...birth, gender: body.gender === 'female' ? 'female' : 'male' }, Number(body.year) || todayCN().y, todayCN());
});

// ---------------- 紫微斗数 ----------------
router.get('/api/profiles/:id/ziwei', 'user', ({ user, params, url }) => ziweiWithInsight(computeZiwei(birthOfProfile(user!, params.id), Number(url.searchParams.get('year')) || todayCN().y)));

// ---------------- 易学学堂 ----------------
router.get('/api/xuetang/hexagrams', 'none', () => ALL_HEXAGRAMS().map((h) => ({
  number: h.number, name: h.name, fullName: h.fullName, lines: h.lines, judgment: h.judgment,
  upper: TRIGRAMS[h.upper].name, lower: TRIGRAMS[h.lower].name, palace: TRIGRAMS[h.palace].name + '宫', palaceOrder: h.palaceOrder, shi: h.shi, ying: h.ying,
})));
router.get('/api/xuetang/trigrams', 'none', () => TRIGRAMS);

// ---------------- 占卜 ----------------
/** 起卦地时区（分钟），客户端传 -new Date().getTimezoneOffset() */
const tzOffsetOf = (body: any) => { const n = Number(body.tzOffset); return Number.isFinite(n) && n >= -720 && n <= 840 ? n : 480; };
router.post('/api/liuyao', 'user', ({ user, body }) => {
  let values: (6 | 7 | 8 | 9)[];
  let method = '铜钱摇卦';
  if (body.method === 'manual') {
    values = (body.values || []).map(Number);
    if (values.length !== 6 || values.some((v) => ![6, 7, 8, 9].includes(v))) throw new HttpError(400, '手动起卦需要 6 个爻值（6/7/8/9，自下而上）');
    method = '手动装卦';
  } else if (Array.isArray(body.values) && body.values.length === 6) {
    values = body.values.map(Number); // 客户端摇卦动画的结果
    if (values.some((v) => ![6, 7, 8, 9].includes(v))) throw new HttpError(400, '爻值无效');
  } else values = castCoins();
  const timeMs = body.timeMs ? Number(body.timeMs) : now();
  const category = QUESTION_CATEGORIES[body.category] ? body.category : '其他';
  const result = computeLiuyao({ values, timeMs, offsetMinutes: tzOffsetOf(body), question: String(body.question || '').slice(0, 200), category, gender: body.gender === 'female' ? 'female' : 'male', method });
  const id = saveRecord(user!, 'liuyao', body.question || `${result.main.fullName}`, { question: body.question, category, method, values }, result);
  return { id, result, insight: insightOf('liuyao', result) };
});
router.post('/api/meihua', 'user', ({ user, body }) => {
  const timeMs = body.timeMs ? Number(body.timeMs) : now();
  const question = String(body.question || '').slice(0, 200);
  const result = body.method === 'numbers'
    ? meihuaByNumbers(num(body.a, '请输入第一个数', 1, 1e9), num(body.b, '请输入第二个数', 1, 1e9), timeMs, question, true, tzOffsetOf(body))
    : meihuaByTime(timeMs, question, tzOffsetOf(body));
  const id = saveRecord(user!, 'meihua', question || result.main.fullName, { question, method: result.method }, result);
  return { id, result, insight: insightOf('meihua', result) };
});

// ---------------- 奇门遁甲、大六壬 ----------------
router.post('/api/qimen', 'user', ({ user, body }) => {
  const timeMs = body.timeMs ? Number(body.timeMs) : now();
  const topic = QIMEN_TOPICS[body.topic] ? body.topic : '事业';
  const question = String(body.question || '').slice(0, 200);
  const chart = computeQimen(timeMs, tzOffsetOf(body));
  const result = { ...chart, question, advice: qimenAdvice(chart, topic) };
  const id = saveRecord(user!, 'qimen', question || `奇门 ${chart.juName}`, { question, topic, timeMs }, result);
  return { id, result, insight: insightOf('qimen', result) };
});
router.post('/api/liuren', 'user', ({ user, body }) => {
  const timeMs = body.timeMs ? Number(body.timeMs) : now();
  const question = String(body.question || '').slice(0, 200);
  const result = { ...computeLiuren(timeMs, tzOffsetOf(body)), question };
  const id = saveRecord(user!, 'liuren', question || `六壬 ${result.dayGz}日${result.hourGz}时`, { question, timeMs }, result);
  return { id, result, insight: insightOf('liuren', result) };
});
router.get('/api/qimen/topics', 'none', () => Object.entries(QIMEN_TOPICS).map(([k, v]) => ({ key: k, note: v.note })));

// ---------------- 黄历 / 历法 ----------------
router.get('/api/almanac', 'none', ({ url }) => { const d = parseDate(url.searchParams.get('date')); return almanac(d.y, d.m, d.d); });
router.get('/api/almanac/month', 'none', ({ url }) => {
  const y = num(url.searchParams.get('year'), '年份无效', 1901, 2099), m = num(url.searchParams.get('month'), '月份无效', 1, 12);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => {
    const a = almanac(y, m, i + 1);
    return { date: a.date, weekday: a.weekday, lunarDay: a.lunarMonthDay, dayGz: a.dayGz, solarTerm: a.solarTerm, festivals: a.festivals, huangdao: a.huangdao.good, level: a.level, yi: a.yi.slice(0, 3), ji: a.ji.slice(0, 3) };
  });
});
router.get('/api/calendar/convert', 'none', ({ url }) => {
  const sp = url.searchParams;
  let jdn: number;
  if (sp.get('calendar') === 'lunar') jdn = jdnFromLunar(num(sp.get('year'), '年份无效', 1901, 2099), num(sp.get('month'), '月份无效', 1, 12), num(sp.get('day'), '日期无效', 1, 30), sp.get('leap') === '1');
  else jdn = jdnFromYmd(num(sp.get('year'), '年份无效', 1901, 2099), num(sp.get('month'), '月份无效', 1, 12), num(sp.get('day'), '日期无效', 1, 31));
  return { solar: ymdFromJdn(jdn), lunar: lunarFromJdn(jdn) };
});
router.get('/api/calendar/jieqi', 'none', ({ url }) => {
  const y = num(url.searchParams.get('year'), '年份无效', 1901, 2099);
  return solarTermsOfYear(y).map((t) => ({ name: t.name, time: new Date(t.utcMs + 8 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') }));
});
router.post('/api/zeri', 'user', ({ user, body }) => {
  const event = String(body.event || '');
  if (!(ZERI_EVENTS as readonly string[]).includes(event)) throw new HttpError(400, '请选择事项');
  const from = parseDate(body.from || null);
  const days = Math.min(180, Math.max(7, Number(body.days) || 60));
  const branches: number[] = [];
  const persons: { name: string; branches: number[]; fav: string[]; ji: string[] }[] = [];
  for (const pid of (body.profileIds || []).slice(0, 4)) {
    const { chart, analysis } = fullBazi(birthOfProfile(user!, pid));
    const bs = [chart.pillars[0].branch, chart.pillars[2].branch];
    branches.push(...bs);
    persons.push({ name: profileRow(user!, pid).name, branches: bs, fav: [...analysis.yongshen.yong, ...analysis.yongshen.xi], ji: analysis.yongshen.ji });
  }
  const list = selectDays(event, from, days, [], persons);
  return { event, avoid: [...new Set(branches)].map((b) => BRANCHES[b]), persons: persons.map((p) => ({ name: p.name, fav: p.fav, ji: p.ji })), days: list.slice(0, 30) };
});

// ---------------- 公司店铺起名、英文名 ----------------
// 启动时载入后台导入的字库
try { const txt = getSetting('customChars', ''); if (txt) registerChars(txt); } catch { /* 忽略 */ }
router.get('/api/naming/industries', 'none', () => Object.entries(INDUSTRY_ELEMENT).map(([name, element]) => ({ name, element })));
router.post('/api/naming/brand', 'user', ({ user, body }) => {
  const industry = String(body.industry || '');
  if (!INDUSTRY_ELEMENT[industry]) throw new HttpError(400, '请选择行业');
  let fav: string[] | undefined, ji: string[] | undefined, owner = '';
  if (body.profileId) {
    const { analysis } = fullBazi(birthOfProfile(user!, body.profileId));
    fav = [...analysis.yongshen.yong, ...analysis.yongshen.xi]; ji = analysis.yongshen.ji; owner = analysis.yongshen.summary;
  }
  const list = generateBrandNames({ industry, suffix: String(body.suffix || '').slice(0, 20), city: String(body.city || '').slice(0, 10), ownerFav: fav as any, ownerJi: ji as any, preferChars: String(body.preferChars || ''), avoidChars: String(body.avoidChars || ''), count: 24 });
  return { industry, industryElement: INDUSTRY_ELEMENT[industry], owner, candidates: list.map((c) => ({ ...c, chars: c.chars.map((x) => ({ char: x.char, element: x.element, strokes: x.strokes, pinyin: x.pinyin, meaning: x.meaning })) })) };
});
router.post('/api/naming/english', 'user', ({ user, body }) => {
  let gender: 'male' | 'female' = body.gender === 'female' ? 'female' : 'male';
  let fav: string[] = [];
  if (body.profileId) {
    const { chart, analysis } = fullBazi(birthOfProfile(user!, body.profileId));
    gender = chart.gender; fav = [...analysis.yongshen.yong, ...analysis.yongshen.xi];
  }
  const given = String(body.chineseName || '').trim();
  let pinyin: string[] = String(body.pinyin || '').trim().split(/[\s,，]+/).filter(Boolean);
  if (!pinyin.length && given) pinyin = [...given].map((c) => CHAR_MAP.get(c)?.pinyin || '').filter(Boolean);
  if (!pinyin.length) throw new HttpError(400, '请填写中文名（字库内的字）或拼音');
  return { pinyin, gender, candidates: suggestEnglishNames({ pinyin, gender, fav: fav as any, count: 12 }) };
});

// ---------------- 合婚 ----------------
router.post('/api/hehun', 'user', ({ user, body }) => {
  const pa = need(body.profileA, '请选择第一位档案'), pb = need(body.profileB, '请选择第二位档案');
  if (pa === pb) throw new HttpError(400, '请选择两份不同的档案');
  const a = fullBazi(birthOfProfile(user!, pa));
  const b = fullBazi(birthOfProfile(user!, pb));
  const sameGender = a.chart.gender === b.chart.gender;
  let mode: PairMode = ['marriage', 'couple', 'partner'].includes(body.mode) ? body.mode : sameGender ? 'couple' : 'marriage';
  if (mode === 'marriage' && sameGender) mode = 'couple';
  // 男女合婚按惯例男命在前
  const [x, y, nx, ny] = mode === 'marriage' && a.chart.gender === 'female' ? [b, a, pb, pa] : [a, b, pa, pb];
  const names = [profileRow(user!, nx).name, profileRow(user!, ny).name];
  const result = {
    ...hehun(x.chart, x.analysis, y.chart, y.analysis, mode),
    persons: [x, y].map((p, i) => ({ name: names[i], gender: p.chart.gender, pillars: p.chart.pillars.map((q) => q.name), yongshen: p.analysis.yongshen.summary })),
  };
  const label = mode === 'marriage' ? '合婚' : mode === 'couple' ? '伴侣配对' : '合作配对';
  const id = saveRecord(user!, 'hehun', `${names[0]} × ${names[1]}（${label}）`, { profileA: pa, profileB: pb, mode }, result);
  return { id, result, insight: insightOf('hehun', result) };
});

// ---------------- 起名 ----------------
router.post('/api/naming', 'user', ({ user, body }) => {
  const surname = need(String(body.surname || '').trim(), '请填写姓氏');
  let yong = body.yong, xi = body.xi, ji = body.ji, gender = body.gender === 'female' ? 'female' : 'male';
  let summary = '';
  if (body.profileId) {
    const { chart, analysis } = fullBazi(birthOfProfile(user!, body.profileId));
    ({ yong, xi, ji } = analysis.yongshen);
    gender = chart.gender;
    summary = `${chart.pillars.map((p) => p.name).join(' ')}，${analysis.yongshen.summary}`;
  } else if (body.birth) {
    const { chart, analysis } = fullBazi({ ...validateBirth(body.birth), gender: gender as 'male' | 'female' });
    ({ yong, xi, ji } = analysis.yongshen);
    summary = `${chart.pillars.map((p) => p.name).join(' ')}，${analysis.yongshen.summary}`;
  }
  if (!Array.isArray(yong) || !yong.length) throw new HttpError(400, '请选择档案或填写出生信息以确定喜用神');
  const strokes = Array.isArray(body.surnameStrokes) && body.surnameStrokes.length ? body.surnameStrokes.map(Number) : undefined;
  const names = generateNames({
    surname, surnameStrokes: strokes, gender: gender as 'male' | 'female', yong, xi, ji, length: body.length === 1 ? 1 : 2,
    generationChar: body.generationChar || undefined, generationPos: body.generationPos === 2 ? 2 : 1,
    preferChars: body.preferChars ? [...String(body.preferChars)] : undefined, avoidChars: body.avoidChars ? [...String(body.avoidChars)] : undefined, limit: 30,
  });
  const result = { names, yongshen: { yong, xi, ji, summary } };
  const id = saveRecord(user!, 'naming', `${surname}姓起名`, { surname, gender, profileId: body.profileId }, result, body.profileId);
  return { id, result, insight: insightOf('naming', result) };
});
router.post('/api/naming/evaluate', 'user', ({ user, body }) => {
  let yong: string[] | undefined;
  if (body.profileId) yong = fullBazi(birthOfProfile(user!, body.profileId)).analysis.yongshen.yong;
  return evaluateName(need(String(body.fullName || '').trim(), '请输入姓名'), { surnameStrokes: body.surnameStrokes, givenStrokes: body.givenStrokes, yong: yong as any });
});
router.get('/api/naming/surnames', 'none', () => Object.keys(SURNAME_STROKES));

// ---------------- 风水 ----------------
router.get('/api/fengshui/mountain', 'none', ({ url }) => mountainOf(num(url.searchParams.get('deg'), '度数无效', -720, 720)));
router.post('/api/fengshui', 'user', ({ user, body }) => {
  const kind = body.kind === 'yin' ? 'yin' : 'yang';
  const facingDeg = num(body.facingDeg, '请填写朝向度数（0–360）', 0, 360);
  const sittingDeg = (facingDeg + 180) % 360;
  const year = Number(body.year) || todayCN().y;
  const period = Number(body.period) || periodOf(Number(body.builtYear) || year);
  let person: { gua: string } | undefined;
  let personInfo: any;
  if (body.profileId) {
    const b = birthOfProfile(user!, body.profileId);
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
  const id = saveRecord(user!, 'fengshui', body.title || `${kind === 'yin' ? '阴宅' : '阳宅'} 坐${result.bazhai.sitting.name}向${result.bazhai.facing.name}`, { kind, facingDeg, period, year }, result, body.profileId);
  return { id, result, insight: insightOf('fengshui', result) };
});

// ---------------- 相学 ----------------
router.post('/api/xiangxue', 'user', ({ user, body }) => {
  const kind = body.kind === 'face' ? 'face' : 'palm';
  const result = interpretFeatures(kind, body.features || {}, body.age ? Number(body.age) : undefined);
  if (!result.items.length) throw new HttpError(400, '请至少确认一项特征');
  const id = saveRecord(user!, 'xiangxue', kind === 'palm' ? '手相分析' : '面相分析', { kind, features: body.features, age: body.age }, result, body.profileId);
  return { id, result, insight: insightOf('xiangxue', result) };
});

// ---------------- 图片 ----------------
const PURPOSES = ['palm', 'face', 'floorplan', 'site', 'grave'];
router.post('/api/assets', 'user', ({ user, body }) => {
  const purpose = PURPOSES.includes(body.purpose) ? body.purpose : null;
  if (!purpose) throw new HttpError(400, '图片用途无效');
  if (['palm', 'face'].includes(purpose) && body.consent !== true) throw new HttpError(400, '分析手相、面相照片前需要你的单独同意');
  const m = /^data:(image\/(png|jpeg|jpg|webp|heic));base64,([A-Za-z0-9+/=]+)$/.exec(String(body.dataUrl || ''));
  if (!m) throw new HttpError(400, '请上传 PNG、JPEG 或 WebP 图片');
  const buf = Buffer.from(m[3], 'base64');
  if (buf.length > 8 * 1024 * 1024) throw new HttpError(413, '图片不能超过 8MB');
  const id = newId('as_');
  const file = path.join(config.dataDir, 'uploads', `${id}.${m[2] === 'jpeg' ? 'jpg' : m[2]}`);
  fs.writeFileSync(file, buf);
  const retention = getSetting('imageRetentionDays', config.imageRetentionDays);
  q.run('INSERT INTO assets(id, user_id, purpose, mime, file, size, expires_at, created_at) VALUES(?,?,?,?,?,?,?,?)', id, user!.id, purpose, m[1], file, buf.length, now() + retention * 86400000, now());
  return { id, purpose, size: buf.length };
});
router.get('/api/assets/:id', 'user', ({ user, params, res }) => {
  const a = q.get('SELECT * FROM assets WHERE id = ? AND user_id = ?', params.id, user!.id);
  if (!a || !fs.existsSync(a.file)) throw new HttpError(404, '图片不存在或已过期删除');
  res.writeHead(200, { 'Content-Type': a.mime, 'Cache-Control': 'private, max-age=300' });
  res.end(fs.readFileSync(a.file));
  return STREAMED;
});
router.del('/api/assets/:id', 'user', ({ user, params }) => {
  const a = q.get('SELECT * FROM assets WHERE id = ? AND user_id = ?', params.id, user!.id);
  if (a) { fs.rmSync(a.file, { force: true }); q.run('DELETE FROM assets WHERE id = ?', a.id); }
  return { ok: true };
});
export function purgeExpiredAssets() {
  for (const a of q.all('SELECT * FROM assets WHERE expires_at IS NOT NULL AND expires_at < ?', now())) {
    fs.rmSync(a.file, { force: true });
    q.run('DELETE FROM assets WHERE id = ?', a.id);
  }
}

// ---------------- 记录 ----------------
router.get('/api/records', 'user', ({ user, url }) => {
  const kind = url.searchParams.get('kind');
  const rows = kind ? q.all('SELECT id, kind, title, profile_id, feedback, created_at FROM records WHERE user_id = ? AND kind = ? ORDER BY created_at DESC LIMIT 200', user!.id, kind)
    : q.all('SELECT id, kind, title, profile_id, feedback, created_at FROM records WHERE user_id = ? ORDER BY created_at DESC LIMIT 200', user!.id);
  return rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, profileId: r.profile_id, feedback: r.feedback, createdAt: r.created_at }));
});
router.get('/api/records/:id', 'user', ({ user, params }) => getRecord(user!, params.id));
router.del('/api/records/:id', 'user', ({ user, params }) => { getRecord(user!, params.id); q.run('DELETE FROM records WHERE id = ?', params.id); return { ok: true }; });
router.post('/api/records/:id/feedback', 'user', ({ user, params, body }) => {
  getRecord(user!, params.id);
  q.run('UPDATE records SET feedback = ? WHERE id = ?', String(body.feedback || '').slice(0, 200), params.id);
  return { ok: true };
});

// ---------------- AI：解读、逐项追问、看图 ----------------
const READING_KINDS = ['bazi', 'liunian', 'daily', 'career', 'health', 'love', 'ziwei', 'liuyao', 'meihua', 'hehun', 'naming', 'fengshui', 'xiangxue', 'qimen', 'liuren'];

router.post('/api/ai/reading', 'user', async (ctx) => {
  const { user, body, ip, res, lang } = ctx;
  const kind = String(body.kind);
  if (!READING_KINDS.includes(kind)) throw new HttpError(400, '解读类型无效');
  const task = `reading.${kind}`;
  const { context, terms, cacheRef } = readingContext(user!, kind, { recordId: body.recordId, profileId: body.profileId, year: Number(body.year) || undefined, date: body.date });
  const version = activePrompt(task).version;
  const cacheKey = `${task}:${cacheRef}:${lang}:v${version}`;
  const cached = !body.force && q.get('SELECT id, content, provider, model FROM readings WHERE user_id = ? AND cache_key = ? ORDER BY created_at DESC LIMIT 1', user!.id, cacheKey);
  const send = sseStart(res);
  if (cached) {
    send({ type: 'delta', text: cached.content });
    send({ type: 'done', readingId: cached.id, cached: true, provider: cached.provider, model: cached.model });
    res.end();
    return STREAMED;
  }
  try {
    checkQuota(user, ip);
    const ac = new AbortController();
    res.on('close', () => { if (!res.writableEnded) ac.abort(); });
    const r = await runAI({ task, lang, context, knowledgeTerms: terms, messages: [{ role: 'user', content: '请开始解读。' }], user, ip, signal: ac.signal, onDelta: (t) => send({ type: 'delta', text: t }) });
    const id = newId('rd_');
    q.run('INSERT INTO readings(id, user_id, record_id, task, cache_key, provider, model, prompt_version, content, tokens_in, tokens_out, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
      id, user!.id, body.recordId ?? body.profileId ?? null, task, cacheKey, r.provider, r.model, r.promptVersion, r.text, r.tokensIn, r.tokensOut, now());
    send({ type: 'done', readingId: id, provider: r.provider, model: r.model });
  } catch (e) {
    send({ type: 'error', message: (e as Error).message, code: (e as HttpError).code });
  }
  res.end();
  return STREAMED;
});
router.post('/api/readings/:id/rate', 'user', ({ user, params, body }) => {
  q.run('UPDATE readings SET rating = ? WHERE id = ? AND user_id = ?', Math.max(1, Math.min(5, Number(body.rating) || 0)), params.id, user!.id);
  return { ok: true };
});

/** 逐项追问：anchor = { kind, refId, itemKey, label, value, basis } */
router.post('/api/ai/chat', 'user', async ({ user, body, ip, res, lang }) => {
  const message = need(String(body.message || '').trim(), '请输入问题').slice(0, 1000);
  let conv = body.conversationId ? q.get('SELECT * FROM conversations WHERE id = ? AND user_id = ?', body.conversationId, user!.id) : undefined;
  if (body.conversationId && !conv) throw new HttpError(404, '对话不存在');
  if (!conv) {
    const anchor = body.anchor || {};
    if (!anchor.kind || !anchor.label) throw new HttpError(400, '缺少追问对象');
    const id = newId('cv_');
    q.run('INSERT INTO conversations(id, user_id, record_id, anchor_json, title, created_at) VALUES(?,?,?,?,?,?)', id, user!.id, anchor.refId ?? null, JSON.stringify(anchor).slice(0, 20000), String(anchor.label).slice(0, 60), now());
    conv = q.get('SELECT * FROM conversations WHERE id = ?', id)!;
  }
  const anchor = JSON.parse(conv.anchor_json);
  q.run('INSERT INTO messages(id, conversation_id, role, content, created_at) VALUES(?,?,?,?,?)', newId('ms_'), conv.id, 'user', message, now());
  const send = sseStart(res);
  send({ type: 'start', conversationId: conv.id });
  const verdict = checkInput(message, user!.id);
  if (verdict.action !== 'allow') {
    q.run('INSERT INTO messages(id, conversation_id, role, content, created_at) VALUES(?,?,?,?,?)', newId('ms_'), conv.id, 'assistant', verdict.message, now());
    send({ type: 'delta', text: verdict.message });
    send({ type: 'done', safety: verdict.action });
    res.end();
    return STREAMED;
  }
  try {
    checkQuota(user, ip);
    let base: unknown;
    try {
      const k = String(anchor.kind);
      if (PROFILE_KINDS.includes(k)) base = readingContext(user!, k, { profileId: anchor.refId, year: anchor.year }).context;
      else if (READING_KINDS.includes(k)) base = readingContext(user!, k, { recordId: anchor.refId }).context;
    } catch { base = undefined; }
    const history = q.all('SELECT role, content FROM messages WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 12', conv.id).reverse();
    const ac = new AbortController();
    res.on('close', () => { if (!res.writableEnded) ac.abort(); });
    const r = await runAI({
      task: 'chat.followup', lang, context: { anchor, base }, knowledgeTerms: [anchor.label, ...(String(anchor.value || '').match(/[一-鿿]{2,4}/g) || [])],
      messages: history.map((h) => ({ role: h.role as 'user' | 'assistant', content: h.content })), user, ip, signal: ac.signal,
      onDelta: (t) => send({ type: 'delta', text: t }),
    });
    const mid = newId('ms_');
    q.run('INSERT INTO messages(id, conversation_id, role, content, created_at) VALUES(?,?,?,?,?)', mid, conv.id, 'assistant', r.text, now());
    send({ type: 'done', messageId: mid, provider: r.provider, model: r.model });
  } catch (e) {
    send({ type: 'error', message: (e as Error).message, code: (e as HttpError).code });
  }
  res.end();
  return STREAMED;
});
router.get('/api/conversations', 'user', ({ user, url }) => {
  const ref = url.searchParams.get('refId');
  const rows = ref ? q.all('SELECT * FROM conversations WHERE user_id = ? AND record_id = ? ORDER BY created_at DESC', user!.id, ref)
    : q.all('SELECT * FROM conversations WHERE user_id = ? ORDER BY created_at DESC LIMIT 100', user!.id);
  return rows.map((c) => ({ id: c.id, title: c.title, anchor: JSON.parse(c.anchor_json), createdAt: c.created_at }));
});
router.get('/api/conversations/:id', 'user', ({ user, params }) => {
  const c = q.get('SELECT * FROM conversations WHERE id = ? AND user_id = ?', params.id, user!.id);
  if (!c) throw new HttpError(404, '对话不存在');
  return { id: c.id, title: c.title, anchor: JSON.parse(c.anchor_json), messages: q.all('SELECT id, role, content, saved_note, created_at FROM messages WHERE conversation_id = ? ORDER BY created_at', c.id) };
});
router.post('/api/messages/:id/note', 'user', ({ user, params, body }) => {
  const m = q.get('SELECT m.id FROM messages m JOIN conversations c ON c.id = m.conversation_id WHERE m.id = ? AND c.user_id = ?', params.id, user!.id);
  if (!m) throw new HttpError(404, '消息不存在');
  q.run('UPDATE messages SET saved_note = ? WHERE id = ?', body.saved === false ? 0 : 1, params.id);
  return { ok: true };
});
router.get('/api/notes', 'user', ({ user, url }) => {
  const ref = url.searchParams.get('refId');
  return q.all(`SELECT m.id, m.content, m.created_at, c.anchor_json, c.id AS conversation_id FROM messages m JOIN conversations c ON c.id = m.conversation_id
    WHERE c.user_id = ? AND m.saved_note = 1 ${ref ? 'AND c.record_id = ?' : ''} ORDER BY m.created_at DESC`, ...(ref ? [user!.id, ref] : [user!.id]))
    .map((r) => ({ id: r.id, content: r.content, createdAt: r.created_at, conversationId: r.conversation_id, anchor: JSON.parse(r.anchor_json) }));
});

router.post('/api/ai/vision', 'user', async ({ user, body, ip, lang }) => {
  const kind = String(body.kind);
  if (!['palm', 'face', 'floorplan', 'site'].includes(kind)) throw new HttpError(400, '识别类型无效');
  const a = q.get('SELECT * FROM assets WHERE id = ? AND user_id = ?', String(body.assetId || ''), user!.id);
  if (!a || !fs.existsSync(a.file)) throw new HttpError(404, '图片不存在');
  checkQuota(user, ip);
  try {
    const r = await runAI({
      task: `vision.${kind}`, lang, context: { hint: String(body.hint || '').slice(0, 200) }, messages: [{ role: 'user', content: '请识别这张图片。' }],
      images: [{ mime: a.mime, data: fs.readFileSync(a.file).toString('base64') }], user, ip,
    });
    const parsed = extractJson(r.text);
    if (kind === 'face' && parsed.notes === 'minor') throw new HttpError(400, '为保护未成年人，暂不提供未成年人的面相分析');
    return { ...parsed, provider: r.provider, model: r.model };
  } finally {
    if (['palm', 'face'].includes(kind)) { fs.rmSync(a.file, { force: true }); q.run('DELETE FROM assets WHERE id = ?', a.id); } // 手相面相照片分析后立即删除
  }
});

// ---------------- 正文翻译（英文） ----------------
router.post('/api/translate', 'optional', async ({ body, user, ip }) => {
  const texts: string[] = (Array.isArray(body.texts) ? body.texts : []).slice(0, 60).map((x: unknown) => String(x).slice(0, 2000));
  const lang = 'en';
  const hashes = texts.map((x) => sha256(x));
  const out: (string | null)[] = hashes.map((h) => q.get('SELECT dst FROM translations WHERE hash = ? AND lang = ?', h, lang)?.dst ?? null);
  const miss = texts.map((x, i) => (out[i] === null ? i : -1)).filter((i) => i >= 0);
  if (!miss.length) return { translations: out };
  try {
    const r = await runAI({ task: 'util.translate', lang: 'en', context: {}, messages: [{ role: 'user', content: JSON.stringify(miss.map((i) => texts[i])) }], user, ip });
    if (r.model !== 'template-v1') {
      const raw = r.text.replace(/```json|```/g, '');
      let arr: unknown;
      try { arr = JSON.parse(raw.slice(raw.indexOf('['), raw.lastIndexOf(']') + 1)); } catch { arr = undefined; }
      if (Array.isArray(arr) && arr.length === miss.length) miss.forEach((i, k) => {
        const v = String(arr[k] || '').trim();
        if (!v) return;
        out[i] = v;
        q.run('INSERT OR REPLACE INTO translations(hash, lang, dst, created_at) VALUES(?,?,?,?)', hashes[i], lang, v, now());
      });
    }
  } catch { /* 无模型或调用失败：返回 null，前端保留中文 */ }
  return { translations: out };
});

// ---------------- 我的模型（前台设置，仅本人使用） ----------------
const myModelOut = (r: any) => r ? ({
  preset: r.preset, name: r.name, kind: r.kind, baseUrl: r.base_url, keyMasked: r.api_key_enc ? maskKey(decrypt(r.api_key_enc)) : '',
  model: r.model, visionModel: r.vision_model, models: JSON.parse(r.models_json), enabled: !!r.enabled, updatedAt: r.updated_at,
}) : null;
const needMember = (user?: User) => {
  if (!user || user.is_guest) throw new HttpError(403, '请先注册账号再设置自己的模型（游客账号无法保存 Key）', 'need_account');
  if (!getSetting('allowUserModels', true)) throw new HttpError(403, '管理员已关闭个人模型设置', 'disabled');
};
const myPresets = () => PROVIDER_PRESETS.filter((p) => p.key !== 'mock' && (config.region === 'global' || p.cnAllowed));
router.get('/api/me/model', 'user', ({ user }) => ({
  allowed: !user!.is_guest && getSetting('allowUserModels', true), presets: myPresets(),
  config: myModelOut(q.get('SELECT * FROM user_models WHERE user_id = ?', user!.id)),
  site: (Object.keys(TIERS) as Tier[]).map((t) => ({ tier: t, label: TIERS[t].label, models: getRoute(t).chain.map((c) => `${q.get('SELECT name FROM providers WHERE id = ?', c.providerId)?.name || c.providerId} / ${c.model}`) })),
}));
router.put('/api/me/model', 'user', ({ user, body }) => {
  needMember(user);
  const old = q.get('SELECT * FROM user_models WHERE user_id = ?', user!.id);
  const preset = myPresets().find((p) => p.key === body.preset) || myPresets().find((p) => p.key === old?.preset);
  if (!preset) throw new HttpError(400, '请选择模型供应商');
  const baseUrl = String(body.baseUrl || (preset.key === old?.preset ? old?.base_url : '') || preset.baseUrl || '').trim();
  if (preset.kind === 'openai' && !/^https?:\/\//.test(baseUrl)) throw new HttpError(400, '请填写接口地址（http/https 开头）');
  const keyEnc = body.apiKey ? encrypt(String(body.apiKey).trim()) : preset.key === old?.preset ? old?.api_key_enc : null;
  if (!keyEnc) throw new HttpError(400, '请填写 API Key');
  const samePreset = preset.key === old?.preset;
  q.run(`INSERT INTO user_models(user_id, preset, name, kind, base_url, api_key_enc, model, vision_model, models_json, enabled, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET preset = excluded.preset, name = excluded.name, kind = excluded.kind, base_url = excluded.base_url, api_key_enc = excluded.api_key_enc,
    model = excluded.model, vision_model = excluded.vision_model, models_json = excluded.models_json, enabled = excluded.enabled, updated_at = excluded.updated_at`,
    user!.id, preset.key, preset.name, preset.kind, baseUrl, keyEnc,
    body.model !== undefined ? String(body.model || '') || null : samePreset ? old?.model : null,
    body.visionModel !== undefined ? String(body.visionModel || '') || null : samePreset ? old?.vision_model : null,
    samePreset ? old!.models_json : '[]', body.enabled === false ? 0 : 1, now());
  return myModelOut(q.get('SELECT * FROM user_models WHERE user_id = ?', user!.id));
});
const myCfg = (user: User) => {
  const r = q.get('SELECT * FROM user_models WHERE user_id = ?', user.id);
  if (!r) throw new HttpError(400, '请先保存供应商和 API Key');
  return { id: `user:${user.id}`, name: r.name, kind: r.kind as ProviderKind, baseUrl: r.base_url || '', apiKey: r.api_key_enc ? decrypt(r.api_key_enc) : '' };
};
router.post('/api/me/model/models', 'user', async ({ user }) => {
  needMember(user);
  let models;
  try { models = await listModels(myCfg(user!)); } catch (e) { throw new HttpError(502, `获取模型列表失败：${(e as Error).message}`); }
  q.run('UPDATE user_models SET models_json = ?, updated_at = ? WHERE user_id = ?', JSON.stringify(models), now(), user!.id);
  return models;
});
router.post('/api/me/model/test', 'user', async ({ user, body }) => {
  needMember(user);
  const p = myCfg(user!);
  const model = String(body.model || q.get('SELECT model FROM user_models WHERE user_id = ?', user!.id)?.model || '');
  if (!model) throw new HttpError(400, '请先选择模型');
  const t0 = now();
  let text = '';
  try {
    const gen = streamChat(p, { model, system: '你是测试助手。', messages: [{ role: 'user', content: '请用一句话介绍《周易》。' }], temperature: 0.3, maxTokens: 120 });
    for (let r = await gen.next(); !r.done; r = await gen.next()) text += r.value;
  } catch (e) { return { ok: false, error: (e as Error).message, latencyMs: now() - t0 }; }
  return { ok: true, sample: text.slice(0, 200), latencyMs: now() - t0 };
});
router.del('/api/me/model', 'user', ({ user }) => { q.run('DELETE FROM user_models WHERE user_id = ?', user!.id); return { ok: true }; });

// ---------------- 管理后台 ----------------
router.get('/api/admin/chardict', 'admin', () => ({ custom: getSetting('customChars', ''), total: CHAR_DICT.length }));
router.put('/api/admin/chardict', 'admin', ({ body }) => {
  const text = String(body.text || '').slice(0, 2_000_000);
  resetCustomChars();
  const r = registerChars(text);
  setSetting('customChars', text);
  return r;
});
const providerOut = (r: any) => ({
  id: r.id, name: r.name, kind: r.kind, baseUrl: r.base_url, enabled: !!r.enabled, cnAllowed: !!r.cn_allowed,
  keyMasked: r.api_key_enc ? maskKey(decrypt(r.api_key_enc)) : '', models: JSON.parse(r.models_json), monthlyTokenLimit: r.monthly_token_limit,
});
router.get('/api/admin/presets', 'admin', () => PROVIDER_PRESETS.filter((p) => config.region === 'global' || p.cnAllowed));
router.get('/api/admin/providers', 'admin', () => q.all('SELECT * FROM providers ORDER BY created_at').map(providerOut));
router.post('/api/admin/providers', 'admin', ({ body }) => {
  const preset = PROVIDER_PRESETS.find((p) => p.key === body.preset) || PROVIDER_PRESETS.find((p) => p.key === 'custom')!;
  const kind: ProviderKind = (['openai', 'anthropic', 'gemini', 'mock'] as const).includes(body.kind) ? body.kind : preset.kind;
  const baseUrl = String(body.baseUrl || preset.baseUrl || '').trim();
  if (kind === 'openai' && !/^https?:\/\//.test(baseUrl)) throw new HttpError(400, '请填写接口地址（http/https 开头）');
  if (kind !== 'mock' && !body.apiKey) throw new HttpError(400, '请填写 API Key');
  if (config.region === 'cn' && !preset.cnAllowed && !body.cnAllowed) throw new HttpError(400, '大陆版只能添加已备案的国产模型供应商');
  const id = newId('prov_');
  q.run('INSERT INTO providers(id, name, kind, base_url, api_key_enc, enabled, models_json, monthly_token_limit, cn_allowed, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
    id, String(body.name || preset.name).slice(0, 40), kind, baseUrl, body.apiKey ? encrypt(String(body.apiKey).trim()) : null, 1, '[]', body.monthlyTokenLimit ? Number(body.monthlyTokenLimit) : null, preset.cnAllowed || body.cnAllowed ? 1 : 0, now());
  return providerOut(q.get('SELECT * FROM providers WHERE id = ?', id));
});
router.put('/api/admin/providers/:id', 'admin', ({ params, body }) => {
  const r = q.get('SELECT * FROM providers WHERE id = ?', params.id);
  if (!r) throw new HttpError(404, '供应商不存在');
  q.run('UPDATE providers SET name = ?, base_url = ?, api_key_enc = ?, enabled = ?, monthly_token_limit = ?, models_json = ? WHERE id = ?',
    body.name ?? r.name, body.baseUrl ?? r.base_url, body.apiKey ? encrypt(String(body.apiKey).trim()) : r.api_key_enc,
    body.enabled === undefined ? r.enabled : body.enabled ? 1 : 0, body.monthlyTokenLimit === undefined ? r.monthly_token_limit : body.monthlyTokenLimit || null,
    body.models ? JSON.stringify(body.models) : r.models_json, params.id);
  return providerOut(q.get('SELECT * FROM providers WHERE id = ?', params.id));
});
router.del('/api/admin/providers/:id', 'admin', ({ params }) => {
  if (params.id === 'prov_mock') throw new HttpError(400, '离线模板是兜底供应商，可以停用但不能删除');
  q.run('DELETE FROM providers WHERE id = ?', params.id);
  return { ok: true };
});
function providerCfg(id: string) {
  const r = q.get('SELECT * FROM providers WHERE id = ?', id);
  if (!r) throw new HttpError(404, '供应商不存在');
  return { id: r.id, name: r.name, kind: r.kind as ProviderKind, baseUrl: r.base_url || '', apiKey: r.api_key_enc ? decrypt(r.api_key_enc) : '' };
}
router.post('/api/admin/providers/:id/models', 'admin', async ({ params }) => {
  const p = providerCfg(params.id);
  let models;
  try { models = await listModels(p); } catch (e) { throw new HttpError(502, `获取模型列表失败：${(e as Error).message}`); }
  const old = new Map((JSON.parse(q.get('SELECT models_json FROM providers WHERE id = ?', p.id)!.models_json) as any[]).map((m) => [m.id, m]));
  const merged = models.map((m) => ({ ...m, enabled: old.get(m.id)?.enabled ?? false }));
  q.run('UPDATE providers SET models_json = ? WHERE id = ?', JSON.stringify(merged), p.id);
  return merged;
});
router.post('/api/admin/providers/:id/test', 'admin', async ({ params, body }) => {
  const p = providerCfg(params.id);
  const t0 = now();
  let text = '';
  try {
    const gen = streamChat(p, { model: need(body.model, '请选择模型'), system: '你是测试助手。', messages: [{ role: 'user', content: '请用一句话介绍《周易》。' }], temperature: 0.3, maxTokens: 120 });
    for (let r = await gen.next(); !r.done; r = await gen.next()) text += r.value;
  } catch (e) { return { ok: false, error: (e as Error).message, latencyMs: now() - t0 }; }
  return { ok: true, sample: text.slice(0, 200), latencyMs: now() - t0 };
});
router.get('/api/admin/routes', 'admin', () => (Object.keys(TIERS) as Tier[]).map((t) => ({ ...getRoute(t), label: TIERS[t].label, tasks: TIERS[t].tasks })));
router.put('/api/admin/routes/:tier', 'admin', ({ params, body }) => {
  const tier = params.tier as Tier;
  if (!TIERS[tier]) throw new HttpError(404, '档位不存在');
  const chain = (body.chain || []).filter((c: any) => c.providerId && c.model).slice(0, 5);
  if (!chain.length) throw new HttpError(400, '至少选择一个模型');
  for (const c of chain) if (!q.get('SELECT 1 FROM providers WHERE id = ?', c.providerId)) throw new HttpError(400, '供应商不存在');
  q.run('INSERT INTO task_routes(task, chain_json, temperature, max_tokens) VALUES(?,?,?,?) ON CONFLICT(task) DO UPDATE SET chain_json = excluded.chain_json, temperature = excluded.temperature, max_tokens = excluded.max_tokens',
    tier, JSON.stringify(chain), Number(body.temperature ?? TIERS[tier].temperature), Number(body.maxTokens ?? TIERS[tier].maxTokens));
  return getRoute(tier);
});
router.get('/api/admin/prompts', 'admin', () => Object.keys(DEFAULT_PROMPTS).map((task) => ({
  task, tier: tierOf(task), active: activePrompt(task), default: DEFAULT_PROMPTS[task],
  versions: q.all('SELECT version, active, note, created_at FROM prompts WHERE task = ? ORDER BY version DESC', task),
})));
router.post('/api/admin/prompts/:task', 'admin', ({ params, body }) => {
  if (!DEFAULT_PROMPTS[params.task]) throw new HttpError(404, '任务不存在');
  return { version: savePrompt(params.task, need(String(body.content || ''), '提示词不能为空'), body.note || '') };
});
router.post('/api/admin/prompts/:task/activate', 'admin', ({ params, body }) => {
  const v = Number(body.version);
  if (v === 0) { q.run('UPDATE prompts SET active = 0 WHERE task = ?', params.task); return { ok: true }; }
  if (!q.get('SELECT 1 FROM prompts WHERE task = ? AND version = ?', params.task, v)) throw new HttpError(404, '版本不存在');
  q.run('UPDATE prompts SET active = CASE WHEN version = ? THEN 1 ELSE 0 END WHERE task = ?', v, params.task);
  return { ok: true };
});
router.get('/api/admin/branding', 'admin', () => getSetting('branding', DEFAULT_BRANDING));
router.put('/api/admin/branding', 'admin', ({ body }) => {
  const cur = getSetting('branding', DEFAULT_BRANDING);
  for (const k of ['logoLight', 'logoDark', 'splash']) {
    const v = body[k];
    if (v && !/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(v)) throw new HttpError(400, 'Logo 需为 PNG、JPEG、WebP 或 SVG 图片');
    if (v && v.length > 2_800_000) throw new HttpError(413, 'Logo 图片不能超过 2MB');
  }
  if (body.primaryColor && !/^#[0-9a-fA-F]{6}$/.test(body.primaryColor)) throw new HttpError(400, '主题色格式应为 #RRGGBB');
  const next = { ...cur, ...Object.fromEntries(Object.entries(body).filter(([k]) => k in DEFAULT_BRANDING)) };
  setSetting('branding', next);
  return next;
});
router.get('/api/admin/settings', 'admin', () => ({
  limits: getSetting('limits', DEFAULT_LIMITS), crisisMessage: getSetting('crisisMessage', DEFAULT_CRISIS_MESSAGE), disclaimer: getSetting('disclaimer', DEFAULT_DISCLAIMER),
  modelDisclosure: getSetting('modelDisclosure', ''), fallbackToTemplate: getSetting('fallbackToTemplate', true), allowUserModels: getSetting('allowUserModels', true), imageRetentionDays: getSetting('imageRetentionDays', config.imageRetentionDays), region: config.region,
}));
router.put('/api/admin/settings', 'admin', ({ body }) => {
  if (body.limits) setSetting('limits', { ...DEFAULT_LIMITS, ...Object.fromEntries(Object.entries(body.limits).map(([k, v]) => [k, Math.max(0, Number(v) || 0)])) });
  for (const k of ['crisisMessage', 'disclaimer', 'modelDisclosure']) if (typeof body[k] === 'string') setSetting(k, body[k].slice(0, 4000));
  if (typeof body.fallbackToTemplate === 'boolean') setSetting('fallbackToTemplate', body.fallbackToTemplate);
  if (typeof body.allowUserModels === 'boolean') setSetting('allowUserModels', body.allowUserModels);
  if (body.imageRetentionDays !== undefined) setSetting('imageRetentionDays', Math.max(1, Math.min(365, Number(body.imageRetentionDays) || 30)));
  return { ok: true };
});
router.get('/api/admin/stats', 'admin', ({ url }) => {
  const days = Math.min(90, Number(url.searchParams.get('days')) || 30);
  const since = now() - days * 86400000;
  return {
    users: q.get('SELECT COUNT(*) AS n, SUM(is_guest) AS guests FROM users'),
    profiles: q.get('SELECT COUNT(*) AS n FROM profiles')?.n, records: q.all('SELECT kind, COUNT(*) AS n FROM records GROUP BY kind'),
    usageByProvider: q.all('SELECT provider, model, COUNT(*) AS calls, SUM(ok) AS ok, SUM(tokens_in) AS tokensIn, SUM(tokens_out) AS tokensOut, AVG(latency_ms) AS avgLatency FROM usage_logs WHERE created_at >= ? GROUP BY provider, model', since),
    usageByTask: q.all('SELECT task, COUNT(*) AS calls, SUM(tokens_in + tokens_out) AS tokens FROM usage_logs WHERE created_at >= ? GROUP BY task', since),
    daily: q.all(`SELECT strftime('%Y-%m-%d', created_at / 1000, 'unixepoch') AS day, COUNT(*) AS calls, SUM(tokens_in + tokens_out) AS tokens FROM usage_logs WHERE created_at >= ? GROUP BY day ORDER BY day`, since),
    recentErrors: q.all('SELECT task, provider, model, error, created_at FROM usage_logs WHERE ok = 0 ORDER BY created_at DESC LIMIT 20'),
    ratings: q.all('SELECT task, AVG(rating) AS avg, COUNT(rating) AS n FROM readings WHERE rating IS NOT NULL GROUP BY task'),
  };
});
router.get('/api/admin/users', 'admin', () => q.all('SELECT id, email, display_name, role, is_guest, created_at FROM users ORDER BY created_at DESC LIMIT 500'));
router.put('/api/admin/users/:id', 'admin', ({ params, body, user }) => {
  if (params.id === user!.id) throw new HttpError(400, '不能修改自己的角色');
  q.run('UPDATE users SET role = ? WHERE id = ?', body.role === 'admin' ? 'admin' : 'user', params.id);
  return { ok: true };
});
router.post('/api/admin/users/:id/reset-password', 'admin', ({ params }) => {
  const u = q.get('SELECT * FROM users WHERE id = ? AND is_guest = 0', params.id);
  if (!u) throw new HttpError(404, '用户不存在');
  const temp = randomToken().replace(/[-_]/g, '').slice(0, 10);
  q.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(temp), u.id);
  q.run('DELETE FROM sessions WHERE user_id = ?', u.id);
  return { tempPassword: temp };
});
router.get('/api/admin/knowledge', 'admin', ({ url }) => {
  const kw = url.searchParams.get('q');
  return kw ? q.all('SELECT * FROM knowledge WHERE title LIKE ? OR content LIKE ? LIMIT 200', `%${kw}%`, `%${kw}%`) : q.all('SELECT * FROM knowledge ORDER BY id DESC LIMIT 200');
});
router.post('/api/admin/knowledge', 'admin', ({ body }) => {
  const items = Array.isArray(body.items) ? body.items : [body];
  let n = 0;
  db.exec('BEGIN');
  try {
    for (const it of items.slice(0, 5000)) {
      if (!it.source || !it.title || !it.content) continue;
      q.run('INSERT INTO knowledge(source, title, content, tags) VALUES(?,?,?,?)', String(it.source).slice(0, 40), String(it.title).slice(0, 80), String(it.content).slice(0, 4000), String(it.tags || '').slice(0, 200));
      n++;
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return { inserted: n };
});
router.del('/api/admin/knowledge/:id', 'admin', ({ params }) => { q.run('DELETE FROM knowledge WHERE id = ?', Number(params.id)); return { ok: true }; });
router.get('/api/admin/moderation', 'admin', () => q.all('SELECT * FROM moderation_logs ORDER BY created_at DESC LIMIT 200'));

export type { Ctx };
