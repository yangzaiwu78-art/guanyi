// 本机模式后端：在手机上直接运行全部排盘与业务逻辑，数据保存在本机，AI 由手机直接连到模型服务商。
// 与服务器 API 路径、返回结构保持一致，App 界面无需区分两种模式；以后可随时切回服务器模式。
import {
  ALL_HEXAGRAMS, computeZiwei, FACE_FEATURES, PALM_FEATURES, QUESTION_CATEGORIES, SURNAME_STROKES, TRIGRAMS, ZERI_EVENTS, almanac, type BirthInput,
} from '@yijing/engine';
import { AppError } from '../errors';
import { toHant } from '../hant';
import {
  READING_KINDS, almanacMonth, baziReport, brandReq, buildReadingContext, calendarConvert, chatBaseContext, englishReq, extractJson, fengshuiReq, hehunReq,
  industries, insightOf, jieqiOfYear, liurenReq, liuyaoReq, meihuaReq, namingEvaluate, namingReq, namingChars, normalizeProfile, parseDate, parseJsonArray, qimenReq,
  qimenTopics, todayCN, xiangxueReq, zeriReq, ziweiWithInsight, need, yinzhaiReq, yinForms, haomaReq, haomaPick, birthSensitivity, rectifyBirth, EVENT_TYPES, yinVisionContext, normalizeYinVision, type Dal, type NewRecord,
} from '../domain';
import { PROVIDER_PRESETS, listModels, streamChat, type ChatImage, type ChatMessage, type ProviderCfg } from '../ai/providers';
import { composeSystem } from '../ai/prompts';
import { TIERS, tierOf } from '../ai/tiers';
import { classifyInput, defaultKnowledge, retrieveFrom, type KnowledgeRow } from '../ai/safety';
import { Library, validateBookFile, type BookStore } from '../books/library';
import { bookIdOf, makeBook } from '../books/parse';
import { bookChatContext, classicsFor } from '../books/chat';

/** 与 AsyncStorage / SecureStore 兼容的键值存储 */
export interface KV { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void>; removeItem(k: string): Promise<void> }
export type Lang = 'zh-Hans' | 'zh-Hant' | 'en';
export interface StreamEvent { type: 'start' | 'delta' | 'done' | 'error'; text?: string; message?: string; code?: string; [k: string]: unknown }
export interface LocalOptions {
  storage: KV;
  /** 保存 API Key 的安全存储（如 SecureStore）；不提供时存在 storage 里 */
  secure?: KV;
  region?: 'global' | 'cn';
  getLang: () => Lang;
  /** 书房：App 内置的书 + 本机导入的书 */
  books?: BookStore;
}

interface Profile { id: string; name: string; relation: string; gender: 'male' | 'female'; birth: Omit<BirthInput, 'gender'>; createdAt: number }
interface Rec { id: string; kind: string; title: string; profileId?: string; input: unknown; result: any; feedback?: string; createdAt: number }
interface Conv { id: string; refId?: string; anchor: any; title: string; createdAt: number }
interface Msg { id: string; conversationId: string; role: 'user' | 'assistant'; content: string; savedNote?: boolean; createdAt: number }
interface Reading { id: string; cacheKey: string; content: string; provider: string; model: string; createdAt: number }
interface ModelCfg { preset: string; name: string; kind: ProviderCfg['kind']; baseUrl: string; apiKey: string; model?: string; visionModel?: string; models: { id: string; label?: string; vision?: boolean }[]; enabled: boolean; updatedAt: number }
interface Store {
  v: 1; me: { displayName?: string; lang?: Lang };
  profiles: Profile[]; records: Rec[]; conversations: Conv[]; messages: Msg[]; readings: Reading[]; translations: Record<string, string>;
}
/** 查询参数（React Native 自带的 URLSearchParams 不完整，自己解析） */
interface Query { get(k: string): string | null }
function parseQuery(qs: string): Query {
  const m = new Map<string, string>();
  for (const part of qs.split('&')) {
    if (!part) continue;
    const i = part.indexOf('=');
    const dec = (x: string) => { try { return decodeURIComponent(x.replace(/\+/g, ' ')); } catch { return x; } };
    const k = dec(i < 0 ? part : part.slice(0, i));
    if (!m.has(k)) m.set(k, dec(i < 0 ? '' : part.slice(i + 1)));
  }
  return { get: (k) => (m.has(k) ? m.get(k)! : null) };
}
const DATA_KEY = 'yj.local.data.v1', MODEL_KEY = 'yj.local.model.v1';
const empty = (): Store => ({ v: 1, me: {}, profiles: [], records: [], conversations: [], messages: [], readings: [], translations: {} });
const clone = <T>(x: T): T => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
let seq = 0;
const newId = (p: string) => `${p}${Date.now().toString(36)}${(seq++ % 1296).toString(36).padStart(2, '0')}${Math.random().toString(36).slice(2, 6)}`;
const maskKey = (k: string) => (k.length <= 4 ? '****' : `****${k.slice(-4)}`);
const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return `${h.toString(36)}_${s.length}`; };

export const DEFAULT_DISCLAIMER = '本应用内容基于中国传统文化理论，仅供参考与娱乐，不构成医疗、法律、投资建议。AI 生成内容可能存在错误。';

export function createLocalBackend(o: LocalOptions) {
  const secure = o.secure || o.storage;
  let db: Store = empty();
  let model: ModelCfg | null = null;
  let loaded: Promise<void> | null = null;
  const assets = new Map<string, { purpose: string; mime: string; data: string }>(); // 图片只在内存里，识别后即删
  let knowledge: KnowledgeRow[] | null = null;
  const library = new Library(o.books || { listPacks: async () => [], loadChapters: async () => { throw new AppError(404, '这本书还没有导入全文'); } }, { maxCached: 3 });
  const load = () => (loaded ??= (async () => {
    try { const s = await o.storage.getItem(DATA_KEY); if (s) db = { ...empty(), ...JSON.parse(s) }; } catch { db = empty(); }
    try { const m = await secure.getItem(MODEL_KEY); if (m) model = JSON.parse(m); } catch { model = null; }
  })());
  // 写入合并：连续的修改 250ms 内只写一次（整份数据序列化较大，避免每次操作都写盘造成卡顿）
  let saving: Promise<void> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let waiters: (() => void)[] = [];
  const writeNow = () => {
    if (timer) { clearTimeout(timer); timer = null; }
    const done = waiters; waiters = [];
    saving = saving.then(() => o.storage.setItem(DATA_KEY, JSON.stringify(db))).catch(() => undefined).then(() => done.forEach((f) => f()));
    return saving;
  };
  const persist = () => new Promise<void>((resolve) => { waiters.push(resolve); if (!timer) timer = setTimeout(writeNow, 250); });
  const saveModel = async () => { if (model) await secure.setItem(MODEL_KEY, JSON.stringify(model)); else await secure.removeItem(MODEL_KEY); };

  const presets = () => PROVIDER_PRESETS.filter((p) => p.key !== 'mock' && (o.region !== 'cn' || p.cnAllowed));
  const profileOf = (id: string) => { const p = db.profiles.find((x) => x.id === id); if (!p) throw new AppError(404, '档案不存在'); return p; };
  const recOf = (id: string) => { const r = db.records.find((x) => x.id === id); if (!r) throw new AppError(404, '记录不存在'); return r; };
  const dal: Dal = {
    birthOf: (id) => { const p = profileOf(id); return { ...p.birth, gender: p.gender } as BirthInput; },
    profileName: (id) => profileOf(id).name,
    getRecord: (id) => recOf(id),
  };
  const recordOut = (r: Rec) => ({ id: r.id, kind: r.kind, title: r.title, profileId: r.profileId ?? null, input: r.input, result: r.result, insight: insightOf(r.kind, r.result), feedback: r.feedback ?? null, createdAt: r.createdAt });
  const saveNew = (r: NewRecord) => {
    const rec: Rec = { id: newId('rc_'), kind: r.kind, title: String(r.title).slice(0, 80), profileId: r.profileId, input: r.input, result: r.result, createdAt: Date.now() };
    db.records.unshift(rec);
    if (db.records.length > 500) db.records.length = 500;
    void persist();
    return { id: rec.id, result: r.result, insight: insightOf(r.kind, r.result) };
  };
  const modelOut = () => model ? ({ preset: model.preset, name: model.name, kind: model.kind, baseUrl: model.baseUrl, keyMasked: model.apiKey ? maskKey(model.apiKey) : '', model: model.model, visionModel: model.visionModel, models: model.models, enabled: model.enabled, updatedAt: model.updatedAt }) : null;
  const providerOf = (m: ModelCfg): ProviderCfg => ({ id: 'local', name: m.name, kind: m.kind, baseUrl: m.baseUrl, apiKey: m.apiKey });
  const aiReady = () => !!(model?.enabled && model.model && model.apiKey);

  // ---------- AI ----------
  async function runAI(r: { task: string; context: unknown; terms?: string[]; messages: ChatMessage[]; images?: ChatImage[]; onDelta?: (t: string) => void; signal?: AbortSignal; noFallback?: boolean }) {
    const lang = o.getLang();
    const tier = tierOf(r.task);
    knowledge ??= defaultKnowledge();
    const system = composeSystem(r.task, lang, r.context, r.terms?.length ? retrieveFrom(knowledge, r.terms) : []);
    const messages = r.messages.map((m, i) => (i === r.messages.length - 1 && r.images?.length ? { ...m, images: r.images } : m));
    const chain: { p: ProviderCfg; model: string }[] = [];
    const mine = model?.enabled && model.apiKey ? (tier === 'vision' ? model.visionModel : model.model) : undefined;
    if (model && mine) chain.push({ p: providerOf(model), model: mine });
    if (!r.noFallback && tier !== 'vision') chain.push({ p: { id: 'mock', name: '离线模板', kind: 'mock', baseUrl: '', apiKey: '' }, model: 'template-v1' });
    if (!chain.length) throw new AppError(400, tier === 'vision' ? '请先在「我的 → 模型设置」选择看图模型，或直接手动选择特征' : '请先在「我的 → 模型设置」填写 API Key 并选择模型', 'no_model');
    const errors: string[] = [];
    const def = TIERS[tier];
    for (const item of chain) {
      let text = '', started = false;
      try {
        const gen = streamChat(item.p, { model: item.model, system, messages, temperature: def.temperature, maxTokens: def.maxTokens, signal: r.signal });
        for (let x = await gen.next(); !x.done; x = await gen.next()) { started = true; text += x.value; r.onDelta?.(x.value); }
        return { text, provider: item.p.name, model: item.model };
      } catch (e) {
        if (r.signal?.aborted) throw e;
        if (started) throw new AppError(502, '模型输出中断，请重试');
        errors.push(`${item.p.name}/${item.model}：${(e as Error).message}`);
      }
    }
    throw new AppError(503, `暂时无法连接 AI 模型（${errors.join('；')}）`);
  }

  // ---------- 路由 ----------
  type H = (body: any, params: Record<string, string>, query: Query) => any;
  const routes: [string, RegExp, string[], H][] = [];
  const on = (method: string, pattern: string, h: H) => {
    const keys: string[] = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    routes.push([method, re, keys, h]);
  };

  on('POST', '/api/auth/guest', () => ({ token: 'local' }));
  on('GET', '/api/public/config', () => ({
    mode: 'local', branding: { appName: '观易' }, region: o.region || 'global', languages: ['zh-Hans', 'zh-Hant', 'en'], disclaimer: DEFAULT_DISCLAIMER, modelDisclosure: '',
    questionCategories: Object.keys(QUESTION_CATEGORIES), zeriEvents: ZERI_EVENTS, palmFeatures: PALM_FEATURES, faceFeatures: FACE_FEATURES,
    aiReady: aiReady(), allowUserModels: true, mailEnabled: false,
  }));
  const meOut = () => ({ id: 'local', email: null, displayName: db.me.displayName || null, role: 'user', isGuest: false, local: true, lang: db.me.lang || o.getLang() });
  on('GET', '/api/me', meOut);
  on('PUT', '/api/me', (b) => { if (b.displayName !== undefined) db.me.displayName = String(b.displayName).slice(0, 30); if (b.lang) db.me.lang = b.lang; void persist(); return meOut(); });
  on('GET', '/api/me/export', () => ({ exportedAt: Date.now(), profiles: db.profiles, records: db.records, conversations: db.conversations, messages: db.messages }));
  on('DELETE', '/api/me', async () => { db = empty(); model = null; assets.clear(); await persist(); await saveModel(); return { ok: true }; });

  // 档案
  on('GET', '/api/profiles', () => db.profiles);
  on('POST', '/api/profiles', (b) => {
    if (db.profiles.length >= 50) throw new AppError(400, '最多保存 50 份档案');
    const p: Profile = { id: newId('pf_'), ...normalizeProfile(b), createdAt: Date.now() };
    db.profiles.push(p); void persist(); return p;
  });
  on('GET', '/api/profiles/:id', (_b, p) => profileOf(p.id));
  on('PUT', '/api/profiles/:id', (b, p) => { const old = profileOf(p.id); Object.assign(old, normalizeProfile(b, old)); void persist(); return old; });
  on('DELETE', '/api/profiles/:id', (_b, p) => { profileOf(p.id); db.profiles = db.profiles.filter((x) => x.id !== p.id); void persist(); return { ok: true }; });
  on('GET', '/api/profiles/:id/bazi', (_b, p, q) => baziReport(dal.birthOf(p.id), Number(q.get('year')) || todayCN().y, parseDate(q.get('date'))));
  on('GET', '/api/profiles/:id/ziwei', (_b, p, q) => ziweiWithInsight(computeZiwei(dal.birthOf(p.id), Number(q.get('year')) || todayCN().y)));

  on('GET', '/api/profiles/:id/sensitivity', (_b, p) => birthSensitivity(dal.birthOf(p.id)));
  on('POST', '/api/profiles/:id/rectify', (b, p) => rectifyBirth(dal.birthOf(p.id), Array.isArray(b.events) ? b.events.map((e: any) => ({ year: Number(e.year), type: String(e.type) })) : []));
  on('GET', '/api/rectify/events', () => Object.entries(EVENT_TYPES).map(([k, v]) => ({ key: k, label: v.label })));

  // 起卦、排盘
  on('POST', '/api/liuyao', (b) => saveNew(liuyaoReq(b)));
  on('POST', '/api/meihua', (b) => saveNew(meihuaReq(b)));
  on('POST', '/api/qimen', (b) => saveNew(qimenReq(b)));
  on('POST', '/api/liuren', (b) => saveNew(liurenReq(b)));
  on('GET', '/api/qimen/topics', () => qimenTopics());
  on('POST', '/api/hehun', (b) => saveNew(hehunReq(dal, b)));
  on('POST', '/api/naming', (b) => saveNew(namingReq(dal, b)));
  on('POST', '/api/naming/evaluate', (b) => namingEvaluate(dal, b));
  on('POST', '/api/naming/chars', (b) => namingChars(b));
  on('GET', '/api/naming/industries', () => industries());
  on('GET', '/api/naming/surnames', () => Object.keys(SURNAME_STROKES));
  on('POST', '/api/naming/brand', (b) => brandReq(dal, b));
  on('POST', '/api/naming/english', (b) => englishReq(dal, b));
  on('POST', '/api/fengshui', (b) => saveNew(fengshuiReq(dal, b)));
  on('POST', '/api/xiangxue', (b) => saveNew(xiangxueReq(b)));
  on('POST', '/api/yinzhai', (b) => saveNew(yinzhaiReq(dal, b)));
  on('GET', '/api/yinzhai/forms', () => yinForms());
  on('POST', '/api/haoma', (b) => saveNew(haomaReq(dal, b)));
  on('POST', '/api/haoma/pick', (b) => haomaPick(dal, b));
  on('GET', '/api/almanac', (_b, _p, q) => { const d = parseDate(q.get('date')); return almanac(d.y, d.m, d.d); });
  on('GET', '/api/almanac/month', (_b, _p, q) => almanacMonth(Number(q.get('year')), Number(q.get('month'))));
  on('GET', '/api/calendar/convert', (_b, _p, q) => calendarConvert({ calendar: q.get('calendar'), year: q.get('year'), month: q.get('month'), day: q.get('day'), leap: q.get('leap') }));
  on('GET', '/api/calendar/jieqi', (_b, _p, q) => jieqiOfYear(Number(q.get('year'))));
  on('POST', '/api/zeri', (b) => zeriReq(dal, b));
  on('GET', '/api/xuetang/hexagrams', () => ALL_HEXAGRAMS().map((h) => ({ number: h.number, name: h.name, fullName: h.fullName, lines: h.lines, judgment: h.judgment, upper: TRIGRAMS[h.upper].name, lower: TRIGRAMS[h.lower].name, palace: TRIGRAMS[h.palace].name + '宫', palaceOrder: h.palaceOrder, shi: h.shi, ying: h.ying })));
  on('GET', '/api/xuetang/trigrams', () => TRIGRAMS);

  // 书房
  on('GET', '/api/books', async () => (await library.list()).map((b) => ({ ...b, hasPdf: false })));
  on('GET', '/api/books/lookup', (_b, _p, q) => library.lookup({ terms: (q.get('terms') || '').split(',').map((x) => x.trim()).filter(Boolean), text: (q.get('text') || '').slice(0, 2000), kind: q.get('kind') || undefined, limit: Math.min(20, Number(q.get('limit')) || 8) }));
  on('GET', '/api/books/search', (_b, _p, q) => { const s = (q.get('q') || '').trim().slice(0, 40); if (!s) throw new AppError(400, '请输入要搜索的字词'); return library.search(s, { bookId: q.get('book') || undefined, limit: 60 }); });
  on('POST', '/api/books/refs', (b) => library.refs((Array.isArray(b.items) ? b.items : []).map((x: unknown) => String(x || '')), b.kind ? String(b.kind) : undefined, Math.min(3, Number(b.per) || 2)));
  on('GET', '/api/books/:id', async (_b, p) => { const m = await library.meta(p.id); return { ...m, meta: { ...m.meta, hasPdf: false } }; });
  on('GET', '/api/books/:id/chapters/:n', async (_b, p) => { const c = await library.chapter(p.id, Number(p.n)); return { ...c, meta: { ...c.meta, hasPdf: false } }; });
  /** 本机导入：TXT 全文（带书名）或书房导出的书文件 */
  on('POST', '/api/books/import', async (b) => {
    let book;
    if (b.book) book = validateBookFile(typeof b.book === 'string' ? JSON.parse(b.book) : b.book);
    else {
      const title = need(String(b.title || '').trim(), '请填写书名').slice(0, 40);
      const text = need(String(b.text || ''), '文件是空的');
      if (text.length > 6_000_000) throw new AppError(413, '文本太大（超过 600 万字），请拆成几册导入');
      book = makeBook({ id: bookIdOf(title), title, author: String(b.author || ''), dynasty: String(b.dynasty || ''), category: String(b.category || '易学'), modules: Array.isArray(b.modules) ? b.modules : [], summary: String(b.summary || ''), edition: '本机导入' }, { text });
    }
    await library.save(book);
    return { id: book.meta.id, chapters: book.meta.chapters, chars: book.meta.chars };
  });
  on('DELETE', '/api/books/:id', async (_b, p) => { await library.remove(p.id); return { ok: true }; });

  // 记录
  on('GET', '/api/records', (_b, _p, q) => { const k = q.get('kind'); return db.records.filter((r) => !k || r.kind === k).slice(0, 200).map((r) => ({ id: r.id, kind: r.kind, title: r.title, profileId: r.profileId ?? null, feedback: r.feedback ?? null, createdAt: r.createdAt })); });
  on('GET', '/api/records/:id', (_b, p) => recordOut(recOf(p.id)));
  on('DELETE', '/api/records/:id', (_b, p) => { recOf(p.id); db.records = db.records.filter((r) => r.id !== p.id); void persist(); return { ok: true }; });
  on('POST', '/api/records/:id/feedback', (b, p) => { recOf(p.id).feedback = String(b.feedback || '').slice(0, 200); void persist(); return { ok: true }; });

  // 图片（只在内存中，看图识别后删除）
  on('POST', '/api/assets', (b) => {
    const purpose = ['palm', 'face', 'floorplan', 'site', 'grave'].includes(b.purpose) ? b.purpose : null;
    if (!purpose) throw new AppError(400, '图片用途无效');
    if (['palm', 'face'].includes(purpose) && b.consent !== true) throw new AppError(400, '分析手相、面相照片前需要你的单独同意');
    const m = /^data:(image\/(png|jpeg|jpg|webp|heic));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.dataUrl || ''));
    if (!m) throw new AppError(400, '请上传 PNG、JPEG 或 WebP 图片');
    if (m[3].length * 0.75 > 8 * 1024 * 1024) throw new AppError(413, '图片不能超过 8MB');
    const id = newId('as_');
    assets.set(id, { purpose, mime: m[1], data: m[3] });
    return { id, purpose, size: Math.round(m[3].length * 0.75) };
  });
  on('DELETE', '/api/assets/:id', (_b, p) => { assets.delete(p.id); return { ok: true }; });
  on('POST', '/api/ai/vision', async (b) => {
    const kind = String(b.kind);
    if (!['palm', 'face', 'floorplan', 'site'].includes(kind)) throw new AppError(400, '识别类型无效');
    const a = assets.get(String(b.assetId || ''));
    if (!a) throw new AppError(404, '图片不存在');
    try {
      const r = await runAI({ task: `vision.${kind}`, context: { hint: String(b.hint || '').slice(0, 200) }, messages: [{ role: 'user', content: '请识别这张图片。' }], images: [{ mime: a.mime, data: a.data }] });
      const parsed = extractJson(r.text);
      if (kind === 'face' && parsed.notes === 'minor') throw new AppError(400, '为保护未成年人，暂不提供未成年人的面相分析');
      return { ...parsed, provider: r.provider, model: r.model };
    } finally { if (['palm', 'face'].includes(kind)) assets.delete(String(b.assetId)); }
  });

  on('POST', '/api/yinzhai/vision', async (b) => {
    const list = (Array.isArray(b.photos) ? b.photos : []).slice(0, 8);
    if (!list.length) throw new AppError(400, '请先拍摄或选择照片');
    const metas: { slot: string; deg?: number }[] = [];
    const images: { mime: string; data: string }[] = [];
    for (const p of list) {
      const a = assets.get(String(p?.assetId || ''));
      if (!a) throw new AppError(404, '图片不存在或已过期，请重新上传');
      images.push({ mime: a.mime, data: a.data });
      metas.push({ slot: String(p.slot || 'other'), deg: Number.isFinite(Number(p.deg)) && p.deg !== null && p.deg !== '' ? Number(p.deg) : undefined });
    }
    const facing = Number.isFinite(Number(b.facingDeg)) ? Number(b.facingDeg) : undefined;
    try {
      const r = await runAI({ task: 'vision.yinzhai', context: yinVisionContext(metas, facing), messages: [{ role: 'user', content: `请按顺序识别这 ${images.length} 张照片。` }], images });
      return { ...normalizeYinVision(extractJson(r.text), images.length), provider: r.provider, model: r.model };
    } finally { for (const p of list) assets.delete(String(p?.assetId || '')); } // 本机模式：识别后即删除内存中的原图
  });

  // 追问记录与收藏
  on('GET', '/api/conversations', (_b, _p, q) => { const ref = q.get('refId'); return db.conversations.filter((c) => !ref || c.refId === ref).slice(0, 100).map((c) => ({ id: c.id, title: c.title, anchor: c.anchor, createdAt: c.createdAt })); });
  on('GET', '/api/conversations/:id', (_b, p) => {
    const c = db.conversations.find((x) => x.id === p.id); if (!c) throw new AppError(404, '对话不存在');
    return { id: c.id, title: c.title, anchor: c.anchor, messages: db.messages.filter((m) => m.conversationId === c.id).map((m) => ({ id: m.id, role: m.role, content: m.content, saved_note: m.savedNote ? 1 : 0, created_at: m.createdAt })) };
  });
  on('POST', '/api/messages/:id/note', (b, p) => { const m = db.messages.find((x) => x.id === p.id); if (!m) throw new AppError(404, '消息不存在'); m.savedNote = b.saved !== false; void persist(); return { ok: true }; });
  on('GET', '/api/notes', (_b, _p, q) => {
    const ref = q.get('refId');
    return db.messages.filter((m) => m.savedNote).map((m) => ({ m, c: db.conversations.find((c) => c.id === m.conversationId)! })).filter(({ c }) => c && (!ref || c.refId === ref))
      .map(({ m, c }) => ({ id: m.id, content: m.content, createdAt: m.createdAt, conversationId: c.id, anchor: c.anchor }));
  });
  on('POST', '/api/readings/:id/rate', () => ({ ok: true }));

  // 正文翻译
  on('POST', '/api/translate', async (b) => {
    const texts: string[] = (Array.isArray(b.texts) ? b.texts : []).slice(0, 60).map((x: unknown) => String(x).slice(0, 2000));
    const out: (string | null)[] = texts.map((t) => db.translations[hash(t)] ?? null);
    const miss = texts.map((_, i) => (out[i] === null ? i : -1)).filter((i) => i >= 0);
    if (!miss.length || !aiReady()) return { translations: out };
    try {
      const r = await runAI({ task: 'util.translate', context: {}, messages: [{ role: 'user', content: JSON.stringify(miss.map((i) => texts[i])) }], noFallback: true });
      const arr = parseJsonArray(r.text);
      if (arr && arr.length === miss.length) miss.forEach((i, k) => { const v = String(arr[k] || '').trim(); if (v) { out[i] = v; db.translations[hash(texts[i])] = v; } });
      const keys = Object.keys(db.translations);
      if (keys.length > 3000) for (const k of keys.slice(0, keys.length - 3000)) delete db.translations[k];
      void persist();
    } catch { /* 网络或模型失败：保留中文 */ }
    return { translations: out };
  });

  // 模型设置（本机）
  on('GET', '/api/me/model', () => ({ allowed: true, guest: false, local: true, presets: presets(), config: modelOut(), site: [] }));
  on('PUT', '/api/me/model', async (b) => {
    const preset = presets().find((p) => p.key === b.preset) || presets().find((p) => p.key === model?.preset);
    if (!preset) throw new AppError(400, '请选择模型供应商');
    const same = preset.key === model?.preset;
    const baseUrl = String(b.baseUrl || (same ? model?.baseUrl : '') || preset.baseUrl || '').trim();
    if (preset.kind === 'openai' && !/^https?:\/\//.test(baseUrl)) throw new AppError(400, '请填写接口地址（http/https 开头）');
    const apiKey = b.apiKey ? String(b.apiKey).trim() : same ? model?.apiKey : '';
    if (!apiKey) throw new AppError(400, '请填写 API Key');
    model = {
      preset: preset.key, name: preset.name, kind: preset.kind, baseUrl, apiKey,
      model: b.model !== undefined ? String(b.model || '') || undefined : same ? model?.model : undefined,
      visionModel: b.visionModel !== undefined ? String(b.visionModel || '') || undefined : same ? model?.visionModel : undefined,
      models: same ? model!.models : [], enabled: b.enabled !== false, updatedAt: Date.now(),
    };
    await saveModel();
    return modelOut();
  });
  on('POST', '/api/me/model/models', async () => {
    if (!model) throw new AppError(400, '请先保存供应商和 API Key');
    try { model.models = await listModels(providerOf(model)); } catch (e) { throw new AppError(502, `获取模型列表失败：${(e as Error).message}`); }
    await saveModel();
    return model.models;
  });
  on('POST', '/api/me/model/test', async (b) => {
    if (!model) throw new AppError(400, '请先保存供应商和 API Key');
    const m = String(b.model || model.model || '');
    if (!m) throw new AppError(400, '请先选择模型');
    const t0 = Date.now();
    let text = '';
    try {
      const gen = streamChat(providerOf(model), { model: m, system: '你是测试助手。', messages: [{ role: 'user', content: '请用一句话介绍《周易》。' }], temperature: 0.3, maxTokens: 120 });
      for (let x = await gen.next(); !x.done; x = await gen.next()) text += x.value;
    } catch (e) { return { ok: false, error: (e as Error).message, latencyMs: Date.now() - t0 }; }
    return { ok: true, sample: text.slice(0, 200), latencyMs: Date.now() - t0 };
  });
  on('DELETE', '/api/me/model', async () => { model = null; await saveModel(); return { ok: true }; });

  async function request<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    await load();
    const [p, qs] = path.split('?');
    for (const [m, re, keys, h] of routes) {
      if (m !== method) continue;
      const mm = re.exec(p);
      if (!mm) continue;
      const params: Record<string, string> = {};
      keys.forEach((k, i) => { params[k] = decodeURIComponent(mm[i + 1]); });
      const out = clone(await h(clone(body) ?? {}, params, parseQuery(qs || '')));
      // 繁体界面：与服务器一致，把排盘数据转成繁体（用户输入的内容不转）
      return (o.getLang() === 'zh-Hant' ? toHant(out) : out) as T;
    }
    throw new AppError(404, `本机模式不支持：${method} ${p}`);
  }

  /** 流式：解读与追问 */
  async function stream(path: string, body: any, onEvent: (e: StreamEvent) => void, signal?: { abort?: () => void }): Promise<void> {
    await load();
    const ac = new AbortController();
    if (signal) signal.abort = () => ac.abort();
    try {
      if (path === '/api/ai/reading') {
        const kind = String(body.kind);
        if (!READING_KINDS.includes(kind)) throw new AppError(400, '解读类型无效');
        const task = `reading.${kind}`;
        const { context, terms, cacheRef } = buildReadingContext(dal, kind, { recordId: body.recordId, profileId: body.profileId, year: Number(body.year) || undefined, date: body.date });
        // 缓存按实际生成的模型区分：Key 失效时退回模板的结果，不会在修好 Key 后继续被当作模型解读
        const keyOf = (m: string) => `${task}:${cacheRef}:${o.getLang()}:${m}`;
        const cacheKey = keyOf(model?.enabled && model.apiKey && model.model ? model.model : 'template-v1');
        const cached = !body.force && db.readings.find((r) => r.cacheKey === cacheKey);
        if (cached) { onEvent({ type: 'delta', text: cached.content }); onEvent({ type: 'done', readingId: cached.id, cached: true, provider: cached.provider, model: cached.model }); return; }
        // 有模型时附上相关古籍原文（离线模板不需要）
        const classics = aiReady() ? await classicsFor(library, kind, context) : [];
        const r = await runAI({ task, context: classics.length ? { ...(context as object), classics } : context, terms, messages: [{ role: 'user', content: '请开始解读。' }], signal: ac.signal, onDelta: (t) => onEvent({ type: 'delta', text: t }) });
        const rd: Reading = { id: newId('rd_'), cacheKey: keyOf(r.model), content: r.text, provider: r.provider, model: r.model, createdAt: Date.now() };
        db.readings = [rd, ...db.readings.filter((x) => x.cacheKey !== rd.cacheKey)].slice(0, 200);
        void persist();
        onEvent({ type: 'done', readingId: rd.id, provider: r.provider, model: r.model });
        return;
      }
      if (path === '/api/ai/chat') {
        const message = need(String(body.message || '').trim(), '请输入问题').slice(0, 1000);
        let conv = body.conversationId ? db.conversations.find((c) => c.id === body.conversationId) : undefined;
        if (body.conversationId && !conv) throw new AppError(404, '对话不存在');
        if (!conv) {
          const anchor = body.anchor || {};
          if (!anchor.kind || !anchor.label) throw new AppError(400, '缺少追问对象');
          conv = { id: newId('cv_'), refId: anchor.refId ?? undefined, anchor, title: String(anchor.label).slice(0, 60), createdAt: Date.now() };
          db.conversations.unshift(conv);
        }
        const c = conv;
        db.messages.push({ id: newId('ms_'), conversationId: c.id, role: 'user', content: message, createdAt: Date.now() });
        onEvent({ type: 'start', conversationId: c.id });
        const verdict = classifyInput(message);
        if (verdict.action !== 'allow') {
          db.messages.push({ id: newId('ms_'), conversationId: c.id, role: 'assistant', content: verdict.message, createdAt: Date.now() });
          void persist();
          onEvent({ type: 'delta', text: verdict.message }); onEvent({ type: 'done', safety: verdict.action });
          return;
        }
        const history = db.messages.filter((m) => m.conversationId === c.id).slice(-12);
        const isBook = c.anchor.kind === 'book';
        const r = await runAI({
          task: isBook ? 'chat.book' : 'chat.followup', context: { anchor: c.anchor, base: isBook ? await bookChatContext(library, dal, c.anchor) : chatBaseContext(dal, c.anchor) },
          terms: [c.anchor.label, ...(String(c.anchor.value || '').match(/[一-鿿]{2,4}/g) || [])],
          messages: history.map((h) => ({ role: h.role, content: h.content })), signal: ac.signal, onDelta: (t) => onEvent({ type: 'delta', text: t }),
        });
        const mid = newId('ms_');
        db.messages.push({ id: mid, conversationId: c.id, role: 'assistant', content: r.text, createdAt: Date.now() });
        if (db.messages.length > 5000) db.messages = db.messages.slice(-5000);
        void persist();
        onEvent({ type: 'done', messageId: mid, provider: r.provider, model: r.model });
        return;
      }
      throw new AppError(404, `本机模式不支持：${path}`);
    } catch (e) {
      void persist(); // 已写入的提问也要保存
      if (ac.signal.aborted) return;
      onEvent({ type: 'error', message: (e as Error).message, code: (e as AppError).code });
    }
  }

  return {
    mode: 'local' as const,
    request, stream,
    ensureToken: async () => { await load(); },
    get: <T = any>(p: string) => request<T>('GET', p),
    post: <T = any>(p: string, b?: unknown) => request<T>('POST', p, b ?? {}),
    put: <T = any>(p: string, b?: unknown) => request<T>('PUT', p, b ?? {}),
    del: <T = any>(p: string) => request<T>('DELETE', p),
    login: async () => { throw new AppError(400, '本机模式无需登录'); },
    register: async () => { throw new AppError(400, '本机模式无需注册'); },
    logout: async () => undefined,
    /** 导出全部本机数据（备份或迁移到服务器用，不含 API Key） */
    exportData: async () => { await load(); await (timer ? writeNow() : saving); return JSON.stringify({ format: 'guanyi-local', version: 1, exportedAt: Date.now(), data: db }); },
    /** 从导出文件恢复（覆盖当前本机数据） */
    importData: async (json: string) => {
      await load();
      const j = JSON.parse(json);
      if (j?.format !== 'guanyi-local' || !j.data) throw new AppError(400, '不是有效的观易备份文件');
      db = { ...empty(), ...j.data };
      await persist();
      return { profiles: db.profiles.length, records: db.records.length };
    },
    /** 立即写入（App 切到后台时调用；测试也用它） */
    flush: () => (timer ? writeNow() : saving),
  };
}
export type LocalBackend = ReturnType<typeof createLocalBackend>;
