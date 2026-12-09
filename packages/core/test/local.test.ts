// 本机模式（手机不连服务器、不登录）测试：用内存存储模拟 AsyncStorage，用假模型服务模拟服务商。
import { fileURLToPath } from 'node:url';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createLocalBackend, setHttpTransport, fetchTransport, type KV, type StreamEvent } from '../src/index';

let fake: http.Server;
let fakeBase = '';
const hits: string[] = [];
before(async () => {
  fake = http.createServer(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    hits.push(`${req.method} ${req.url}`);
    const url = req.url || '';
    if (url.startsWith('/oa/models')) { res.end(JSON.stringify({ data: [{ id: 'gpt-test' }, { id: 'vl-test' }] })); return; }
    if (url.startsWith('/oa/chat/completions')) {
      if (req.headers.authorization !== 'Bearer sk-good') { res.writeHead(401); res.end('{"error":"bad key"}'); return; }
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const j = JSON.parse(body);
      const sys = j.messages[0].content as string;
      const last = j.messages[j.messages.length - 1];
      if (sys.includes('翻译')) {
        const arr = JSON.parse(last.content);
        res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: JSON.stringify(arr.map((x: string) => 'EN:' + x)) } }] })}\n\ndata: [DONE]\n\n`);
        return;
      }
      if (Array.isArray(last.content)) { // 看图
        res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: '```json\n{"features":{"lifeLine":"long"},"notes":"ok"}\n```' } }] })}\n\ndata: [DONE]\n\n`);
        return;
      }
      for (const t of ['## 解读\n', '本机', '直连模型']) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`);
      res.end('data: [DONE]\n\n');
      return;
    }
    res.writeHead(404); res.end();
  });
  await new Promise<void>((r) => fake.listen(0, '127.0.0.1', () => r()));
  fakeBase = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`;
  setHttpTransport(fetchTransport);
});
after(() => fake.close());

const memKV = (): KV & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: async (k) => data.get(k) ?? null, setItem: async (k, v) => { data.set(k, v); }, removeItem: async (k) => { data.delete(k); } };
};
async function collect(b: ReturnType<typeof createLocalBackend>, path: string, body: unknown) {
  const ev: StreamEvent[] = [];
  await b.stream(path, body, (e) => ev.push(e));
  return { ev, text: ev.filter((e) => e.type === 'delta').map((e) => e.text).join(''), done: ev.find((e) => e.type === 'done'), error: ev.find((e) => e.type === 'error') };
}
const BIRTH = { calendar: 'solar', year: 1990, month: 5, day: 17, hour: 8, minute: 30, timezone: 'Asia/Shanghai', longitude: 116.4 };

test('本机模式：无需登录，档案、八字、紫微、起卦、合婚都在手机上算', async () => {
  const storage = memKV(), secure = memKV();
  const b = createLocalBackend({ storage, secure, getLang: () => 'zh-Hans' });
  await b.ensureToken();
  const cfg = await b.get('/api/public/config');
  assert.equal(cfg.mode, 'local');
  assert.equal(cfg.aiReady, false);
  const me = await b.get('/api/me');
  assert.equal(me.isGuest, false);
  await assert.rejects(b.login(), /无需登录/);

  const p = await b.post('/api/profiles', { name: '本人', gender: 'male', birth: BIRTH });
  const q = await b.post('/api/profiles', { name: '伴侣', relation: '伴侣', gender: 'female', birth: { ...BIRTH, year: 1992, month: 3, day: 2 } });
  await assert.rejects(b.post('/api/profiles', { name: '', birth: BIRTH }), /称呼/);
  await assert.rejects(b.post('/api/profiles', { name: 'x', birth: { ...BIRTH, year: 1800 } }), /1901/);
  const bz = await b.get(`/api/profiles/${p.id}/bazi?year=2026&date=2026-12-05`);
  assert.equal(bz.chart.pillars.length, 4);
  assert.ok(bz.insight.good.length + bz.insight.bad.length > 0);
  assert.ok(bz.analysis.personality);
  const zw = await b.get(`/api/profiles/${p.id}/ziwei?year=2026`);
  assert.equal(zw.palaces.length, 12);
  assert.ok(zw.insight);

  const ly = await b.post('/api/liuyao', { question: '今年换工作可好', category: '事业', values: [7, 8, 9, 7, 6, 8] });
  assert.ok(ly.id && ly.result.main && ly.insight);
  const mh = await b.post('/api/meihua', { method: 'numbers', a: 3, b: 8 });
  assert.ok(mh.result.main);
  const qm = await b.post('/api/qimen', { topic: '事业', timeMs: Date.UTC(2026, 0, 1, 4) });
  assert.ok(qm.result.juName);
  const lr = await b.post('/api/liuren', { timeMs: Date.UTC(2026, 0, 1, 4) });
  assert.ok(lr.result.sanchuan);
  const hh = await b.post('/api/hehun', { profileA: q.id, profileB: p.id });
  assert.equal(hh.result.persons[0].name, '本人'); // 男命在前
  const nm = await b.post('/api/naming', { surname: '李', profileId: p.id });
  assert.ok(nm.result.names.length > 5);
  const fs = await b.post('/api/fengshui', { facingDeg: 180, profileId: p.id, year: 2026 });
  assert.ok(fs.result.flyingStars && fs.insight);
  const zr = await b.post('/api/zeri', { event: '嫁娶', from: '2026-12-05', days: 60, profileIds: [p.id, q.id] });
  assert.ok(zr.days.length > 0);
  assert.ok((await b.get('/api/almanac?date=2026-12-05')).dayGz);
  assert.equal((await b.get('/api/almanac/month?year=2026&month=2')).length, 28);
  assert.ok((await b.post('/api/naming/brand', { industry: Object.keys(Object.fromEntries((await b.get('/api/naming/industries')).map((x: any) => [x.name, 1])))[0] })).candidates.length);
  assert.ok((await b.post('/api/naming/english', { pinyin: 'ming hua', gender: 'female' })).candidates.length);

  const recs = await b.get('/api/records');
  assert.equal(recs.length, 7);
  const r1 = await b.get(`/api/records/${ly.id}`);
  assert.ok(r1.insight);
  await b.del(`/api/records/${mh.id}`);
  assert.equal((await b.get('/api/records?kind=meihua')).length, 0);

  // 重启 App 后数据仍在
  await b.flush();
  const b2 = createLocalBackend({ storage, secure, getLang: () => 'zh-Hans' });
  assert.equal((await b2.get('/api/profiles')).length, 2);
  assert.equal((await b2.get('/api/records')).length, 6);
});

test('本机模式：没设模型时解读与追问用离线模板，危机内容走安全回复', async () => {
  const b = createLocalBackend({ storage: memKV(), getLang: () => 'zh-Hans' });
  const p = await b.post('/api/profiles', { name: '本人', gender: 'female', birth: BIRTH });
  const r = await collect(b, '/api/ai/reading', { kind: 'bazi', profileId: p.id });
  assert.ok(!r.error, String(r.error?.message));
  assert.ok(r.text.length > 50);
  assert.equal(r.done?.model, 'template-v1');
  const c = await collect(b, '/api/ai/chat', { anchor: { kind: 'bazi', refId: p.id, itemKey: 'section:性格', label: '性格' }, message: '我适合什么工作？' });
  assert.ok(c.text.length > 10 && c.done?.messageId);
  const conv = c.ev.find((e) => e.type === 'start')!.conversationId as string;
  await b.post(`/api/messages/${c.done!.messageId}/note`, { saved: true });
  assert.equal((await b.get(`/api/notes?refId=${p.id}`)).length, 1);
  const c2 = await collect(b, '/api/ai/chat', { conversationId: conv, message: '我不想活了' });
  assert.equal(c2.done?.safety, 'crisis');
  assert.equal((await b.get(`/api/conversations/${conv}`)).messages.length, 4);
  // 看图需要先设置模型
  const as = await b.post('/api/assets', { purpose: 'floorplan', dataUrl: 'data:image/png;base64,iVBORw0KGgo=' });
  await assert.rejects(b.post('/api/ai/vision', { kind: 'floorplan', assetId: as.id }), /模型设置/);
  // 没模型时翻译保留原文
  assert.deepEqual((await b.post('/api/translate', { texts: ['你好'] })).translations, [null]);
});

test('本机模式：手机直接连模型服务商（Key 存安全存储），失败时退回离线模板', async () => {
  const storage = memKV(), secure = memKV();
  const b = createLocalBackend({ storage, secure, getLang: () => 'en' });
  const m0 = await b.get('/api/me/model');
  assert.equal(m0.local, true);
  assert.ok(m0.presets.some((x: any) => x.key === 'custom'));
  await assert.rejects(b.put('/api/me/model', { preset: 'custom', baseUrl: `${fakeBase}/oa` }), /API Key/);
  await b.put('/api/me/model', { preset: 'custom', baseUrl: `${fakeBase}/oa`, apiKey: 'sk-good' });
  const models = await b.post('/api/me/model/models');
  assert.deepEqual(models.map((x: any) => x.id), ['gpt-test', 'vl-test']);
  const saved = await b.put('/api/me/model', { preset: 'custom', model: 'gpt-test', visionModel: 'vl-test' });
  assert.equal(saved.keyMasked, '****good');
  assert.ok(!JSON.stringify(saved).includes('sk-good'));
  assert.ok([...secure.data.values()].some((v) => v.includes('sk-good')), 'Key 应保存在安全存储');
  assert.ok(![...storage.data.values()].some((v) => v.includes('sk-good')), '普通存储里不能有 Key');
  assert.equal((await b.post('/api/me/model/test', {})).ok, true);
  assert.equal((await b.get('/api/public/config')).aiReady, true);

  const p = await b.post('/api/profiles', { name: 'Me', gender: 'male', birth: BIRTH });
  const r = await collect(b, '/api/ai/reading', { kind: 'liunian', profileId: p.id, year: 2026 });
  assert.equal(r.text, '## 解读\n本机直连模型');
  assert.equal(r.done?.model, 'gpt-test');
  const again = await collect(b, '/api/ai/reading', { kind: 'liunian', profileId: p.id, year: 2026 });
  assert.equal(again.done?.cached, true);
  const ly = await b.post('/api/liuyao', { values: [7, 7, 7, 8, 8, 8] });
  const c = await collect(b, '/api/ai/chat', { anchor: { kind: 'liuyao', refId: ly.id, itemKey: 'line:1', label: '初爻' }, message: 'What does it mean?' });
  assert.equal(c.text, '## 解读\n本机直连模型');

  // 看图识别
  const as = await b.post('/api/assets', { purpose: 'palm', consent: true, dataUrl: 'data:image/jpeg;base64,/9j/4AAQ' });
  const v = await b.post('/api/ai/vision', { kind: 'palm', assetId: as.id });
  assert.equal(v.features.lifeLine, 'long');
  await assert.rejects(b.post('/api/ai/vision', { kind: 'palm', assetId: as.id }), /不存在/); // 手相照片识别后即删

  // 翻译并缓存
  const tr = await b.post('/api/translate', { texts: ['甲木', '乙木'] });
  assert.deepEqual(tr.translations, ['EN:甲木', 'EN:乙木']);
  const n = hits.length;
  await b.post('/api/translate', { texts: ['甲木'] });
  assert.equal(hits.length, n, '已翻译的内容不再请求模型');

  // Key 失效：退回离线模板，不报错
  await b.put('/api/me/model', { preset: 'custom', apiKey: 'sk-bad' });
  const fb = await collect(b, '/api/ai/reading', { kind: 'bazi', profileId: p.id, force: true });
  assert.ok(!fb.error);
  assert.equal(fb.done?.model, 'template-v1');
  await b.put('/api/me/model', { preset: 'custom', apiKey: 'sk-good' });
  const fixed = await collect(b, '/api/ai/reading', { kind: 'bazi', profileId: p.id });
  assert.equal(fixed.done?.model, 'gpt-test', 'Key 修好后不应返回之前缓存的模板结果');

  // 备份与恢复（备份里没有 Key）
  const dump = await b.exportData();
  assert.ok(!dump.includes('sk-'));
  const other = createLocalBackend({ storage: memKV(), getLang: () => 'zh-Hans' });
  const res = await other.importData(dump);
  assert.equal(res.profiles, 1);
  assert.equal((await other.get('/api/records')).length, 1);
  await assert.rejects(other.importData('{"x":1}'), /备份文件/);

  // 清空本机数据
  await b.del('/api/me');
  assert.equal((await b.get('/api/profiles')).length, 0);
  assert.equal((await b.get('/api/me/model')).config, null);
});

test('本机模式书房：内置书 + 本机导入 TXT，查原文、原文问 AI（离线模板）', async () => {
  const fsm = await import('node:fs');
  const pathm = await import('node:path');
  const sample = fsm.readFileSync(pathm.join(pathm.dirname(fileURLToPath(import.meta.url)), '../../../apps/server/test/fixtures/sample.txt'), 'utf8');
  const packs = new Map<string, any>(), texts = new Map<string, any>();
  const books = {
    listPacks: async () => [...packs.values()],
    loadChapters: async (id: string) => texts.get(id),
    save: async (b: any) => { const { chapters, ...pack } = b; packs.set(b.meta.id, pack); texts.set(b.meta.id, chapters); },
    remove: async (id: string) => { packs.delete(id); texts.delete(id); },
  };
  const b = createLocalBackend({ storage: memKV(), getLang: () => 'zh-Hans', books });
  const imp = await b.post('/api/books/import', { title: '测试命书', text: sample, modules: ['八字'] });
  assert.equal(imp.chapters, 4);
  const list = await b.get('/api/books');
  assert.ok(list.some((x: any) => x.id === imp.id && x.status === 'full'));
  const refs = await b.post('/api/books/refs', { kind: 'bazi', items: ['年支见天乙贵人', '没有术语的句子'] });
  assert.equal(refs[0][0].chapterTitle, '論天乙貴人');
  assert.deepEqual(refs[1], []);
  const ch = await b.get(`/api/books/${imp.id}/chapters/${refs[0][0].chapter}`);
  assert.equal(ch.meta.hasPdf, false);
  const p = await b.post('/api/profiles', { name: '本人', gender: 'male', birth: BIRTH });
  const c = await collect(b, '/api/ai/chat', { anchor: { kind: 'book', refId: imp.id, itemKey: `para:${refs[0][0].chapter}:0`, label: '《测试命书》論天乙貴人', fromKind: 'bazi', fromRef: p.id }, message: '什么意思？' });
  assert.ok(c.text.includes('测试命书') && c.text.includes('天乙貴人者'), c.text);
  await b.del(`/api/books/${imp.id}`);
  assert.ok((await b.get('/api/books')).every((x: any) => x.id !== imp.id || x.status === 'catalog'));
});

test('财运专题：财星喜忌、身财平衡、财库、未来十年财运（离线模板也有内容）', async () => {
  const b = createLocalBackend({ storage: memKV(), getLang: () => 'zh-Hans' });
  const p = await b.post('/api/profiles', { name: '本人', gender: 'male', birth: BIRTH });
  const r = await collect(b, '/api/ai/reading', { kind: 'wealth', profileId: p.id });
  assert.ok(!r.error, String(r.error?.message));
  for (const k of ['财运概要', '财星', '身财平衡', '求财方式', '财库', '未来十年']) assert.ok(r.text.includes(k), k);
  assert.ok(/\d{4}年（..）：财运 \d+ 分/.test(r.text));
});

test('号码吉凶与选号、阴宅分析（本机）', async () => {
  const b = createLocalBackend({ storage: memKV(), getLang: () => 'zh-Hans' });
  const p = await b.post('/api/profiles', { name: '本人', gender: 'male', birth: BIRTH });
  const h = await b.post('/api/haoma', { kind: 'phone', number: '138 1368 6831', profileId: p.id });
  assert.equal(h.result.digits, '13813686831');
  assert.ok(h.result.pairs.length >= 5 && h.result.fav && h.result.owner.lucky.length);
  assert.ok(h.insight.derivation.length >= 4);
  await assert.rejects(b.post('/api/haoma', { kind: 'phone', number: '123' }), /完整/);
  const plate = await b.post('/api/haoma', { kind: 'plate', number: '粤B·3H819' });
  assert.equal(plate.result.digits, '3819');
  const pick = await b.post('/api/haoma/pick', { kind: 'phone', profileId: p.id, candidates: '13800138000, 13912345678 15013686831', prefix: '1381234' });
  assert.equal(pick.ranked.length, 3);
  assert.ok(pick.ranked[0].score >= pick.ranked[2].score);
  assert.ok(pick.tails.length > 3 && pick.tails.every((x: any) => !x.tail.includes('4')));
  const r = await collect(b, '/api/ai/reading', { kind: 'haoma', recordId: h.id });
  assert.ok(r.text.includes('数字磁场'));

  const forms = await b.get('/api/yinzhai/forms');
  assert.ok(forms.length >= 10);
  const y = await b.post('/api/yinzhai', { facingDeg: 225, waterExitDeg: 112, waterFromDeg: 300, year: 2027, forms: { kaoshan: true, mingtang: false }, deceasedBirthYear: 1940 });
  assert.equal(y.result.ju, '水');
  assert.ok(y.insight.good.some((g: any) => g.aspect === '水口'));
  assert.ok(y.insight.plan.length >= 1);
  const y2 = await b.post('/api/yinzhai', { facingDeg: 0, year: 2026 }); // 坐午山，2026 午年
  assert.ok(y2.result.findings.length >= 0);
  const yr = await collect(b, '/api/ai/reading', { kind: 'yinzhai', recordId: y.id });
  assert.ok(yr.text.includes('坐艮向坤'), yr.text);
  // 推演条目能找到《地理五诀》等风水书（本机无书时为空数组，不报错）
  assert.ok(Array.isArray(await b.post('/api/books/refs', { kind: 'yinzhai', items: ['水出乙辰'] })));
});

test('本机模式繁体：排盘结果转繁体，用户输入的称呼和问题不转', async () => {
  let lang: any = 'zh-Hant';
  const b = createLocalBackend({ storage: memKV(), getLang: () => lang });
  const p = await b.post('/api/profiles', { name: '张三丰', relation: '本人', gender: 'male', birth: BIRTH });
  assert.equal(p.name, '张三丰');
  const bz = await b.get(`/api/profiles/${p.id}/bazi?year=2026`);
  assert.equal(bz.chart.pillars[0].label, '年柱');
  assert.ok(JSON.stringify(bz.insight).includes('財') || JSON.stringify(bz.insight).includes('運'));
  const ly = await b.post('/api/liuyao', { question: '换工作吗', values: [7, 8, 9, 7, 6, 8] });
  assert.equal(ly.result.question, '换工作吗');
  lang = 'zh-Hans';
  assert.ok(!JSON.stringify(await b.get(`/api/profiles/${p.id}/bazi?year=2026`)).includes('運'));
});

test('本机模式：出生时间校验、过往事件推定时辰、趋吉避凶要点、离线命书含行事日历', async () => {
  const b = createLocalBackend({ storage: memKV(), getLang: () => 'zh-Hans' });
  const p = await b.post('/api/profiles', { name: '本人', gender: 'male', birth: BIRTH });
  const s = await b.get(`/api/profiles/${p.id}/sensitivity`);
  assert.ok(Array.isArray(s.items) && Array.isArray(s.notes));
  const ev = await b.get('/api/rectify/events');
  assert.ok(ev.length >= 8 && ev[0].key && ev[0].label);
  const r = await b.post(`/api/profiles/${p.id}/rectify`, { events: [{ year: 2012, type: 'marriage' }, { year: 2015, type: 'child' }, { year: 2020, type: 'move' }] });
  assert.ok(r.candidates.length >= 12 && r.conclusion);
  const bz = await b.get(`/api/profiles/${p.id}/bazi`);
  assert.ok(bz.remedy && bz.remedy.goodMonths.length && bz.remedy.use.directions.length);
  assert.ok(bz.insight.plan.some((x: any) => x.key === 'year-guide'));
  const rd = await collect(b, '/api/ai/reading', { kind: 'bazi', profileId: p.id });
  assert.ok(rd.text.includes('行事日历'), rd.text.slice(-400));
});

test('本机模式阴宅照片：没设看图模型时提示设置，照片仍可按方位保存进记录', async () => {
  const b = createLocalBackend({ storage: memKV(), getLang: () => 'zh-Hans' });
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/58BAwAI/AL+p9alswAAAABJRU5ErkJggg==';
  const a = await b.post('/api/assets', { purpose: 'grave', dataUrl: png });
  await assert.rejects(b.post('/api/yinzhai/vision', { facingDeg: 0, photos: [{ assetId: a.id, slot: 'back', deg: 180 }] }), /看图模型/);
  const r = await b.post('/api/yinzhai', { facingDeg: 0, photos: [{ slot: 'back', deg: 180, thumb: png }, { slot: 'waterFrom', deg: 300 }] });
  assert.equal(r.result.photos.length, 2);
  assert.equal(r.result.photos[0].role, '后方（坐山）');
  assert.ok(r.result.steps.some((s: any) => s.step === '实景照片'));
});
