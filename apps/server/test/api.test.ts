// 后端集成测试：真实启动 HTTP 服务（内存数据库），并用本地假模型服务测试三种协议适配器
import { fileURLToPath } from 'node:url';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { execSync } from 'node:child_process';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'yijing-test-'));
process.env.DATA_DIR = tmp;
process.env.DB_FILE = ':memory:';
process.env.WEB_DIST = path.join(tmp, 'no-web');
process.env.BOOKS_DIR = path.join(tmp, 'bundled-books');

let base = '';
let server: http.Server;
let fake: http.Server;
let fakeBase = '';
const fakeHits: string[] = [];

// 假模型服务：模拟 OpenAI 兼容、Anthropic、Gemini 的流式接口
function startFake() {
  return new Promise<void>((resolve) => {
    fake = http.createServer(async (req, res) => {
      let body = '';
      for await (const c of req) body += c;
      fakeHits.push(`${req.method} ${req.url}`);
      const url = req.url || '';
      if (url.startsWith('/v1/models') && req.headers['x-api-key']) {
        res.end(JSON.stringify({ data: [{ id: 'claude-test', display_name: 'Claude Test' }] }));
      } else if (url.startsWith('/oa/models')) {
        res.end(JSON.stringify({ data: [{ id: 'gpt-test' }, { id: 'qwen-vl-test' }] }));
      } else if (url.startsWith('/oa/chat/completions')) {
        if (req.headers.authorization !== 'Bearer sk-good') { res.writeHead(401); res.end('{"error":"bad key"}'); return; }
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        if (body.includes('util.translate')) {
          // 翻译任务：把输入数组逐项加上 EN: 前缀返回
          const msgs = JSON.parse(body).messages;
          const arr = JSON.parse(msgs[msgs.length - 1].content);
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: JSON.stringify(arr.map((x: string) => 'EN:' + x)) } }] })}\n\n`);
          res.end('data: [DONE]\n\n');
          return;
        }
        for (const t of ['## 解读\n', '来自', 'OpenAI 兼容接口']) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`);
        res.write(`data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 100, completion_tokens: 20 } })}\n\n`);
        res.end('data: [DONE]\n\n');
      } else if (url.startsWith('/v1/messages')) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.write(`event: message_start\ndata: ${JSON.stringify({ type: 'message_start', message: { usage: { input_tokens: 50 } } })}\n\n`);
        for (const t of ['来自', 'Anthropic']) res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: t } })}\n\n`);
        res.end(`event: message_delta\ndata: ${JSON.stringify({ type: 'message_delta', usage: { output_tokens: 7 } })}\n\n`);
      } else if (url.includes(':streamGenerateContent')) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.write(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: '来自Gemini' }] } }] })}\n\n`);
        res.end(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: '！' }] } }], usageMetadata: { promptTokenCount: 30, candidatesTokenCount: 5 } })}\n\n`);
      } else if (url.startsWith('/v1beta/models')) {
        res.end(JSON.stringify({ models: [{ name: 'models/gemini-test', supportedGenerationMethods: ['generateContent'] }] }));
      } else { res.writeHead(404); res.end(); }
    });
    fake.listen(0, '127.0.0.1', () => { fakeBase = `http://127.0.0.1:${(fake.address() as AddressInfo).port}`; resolve(); });
  });
}

before(async () => {
  await startFake();
  const { createApp } = await import('../src/app');
  server = createApp();
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => { server.close(); fake.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

async function api(method: string, p: string, body?: unknown, token?: string, lang?: string) {
  const res = await fetch(base + p, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(lang ? { 'X-Lang': lang } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: any; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}
async function sse(p: string, body: unknown, token: string, lang?: string) {
  const res = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(lang ? { 'X-Lang': lang } : {}) }, body: JSON.stringify(body) });
  const raw = await res.text();
  const events = raw.split('\n\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6)));
  return { text: events.filter((e) => e.type === 'delta').map((e) => e.text).join(''), events };
}

let admin = '', guest = '', profileId = '', profileB = '';

test('注册：第一个正式账号成为管理员；游客可升级', async () => {
  const r = await api('POST', '/api/auth/register', { email: 'admin@test.com', password: 'password123' });
  assert.equal(r.status, 200);
  assert.equal(r.data.user.role, 'admin');
  admin = r.data.token;
  const g = await api('POST', '/api/auth/guest', {});
  guest = g.data.token;
  assert.equal(g.data.user.isGuest, true);
  assert.equal((await api('POST', '/api/auth/register', { email: 'bad', password: '1' })).status, 400);
  assert.equal((await api('POST', '/api/auth/login', { email: 'admin@test.com', password: 'wrong-pass' })).status, 401);
  assert.equal((await api('POST', '/api/auth/login', { email: 'admin@test.com', password: 'password123' })).status, 200);
  assert.equal((await api('GET', '/api/admin/providers', undefined, guest)).status, 403);
  assert.equal((await api('GET', '/api/profiles')).status, 401);
});

test('档案与八字报告；繁体输出', async () => {
  const bad = await api('POST', '/api/profiles', { name: 'x', gender: 'male', birth: { year: 1800, month: 1, day: 1 } }, admin);
  assert.equal(bad.status, 400);
  const badLunar = await api('POST', '/api/profiles', { name: 'x', gender: 'male', birth: { calendar: 'lunar', year: 2024, month: 3, day: 1, leap: true } }, admin);
  assert.equal(badLunar.status, 400);
  const p = await api('POST', '/api/profiles', { name: '张三', gender: 'male', birth: { year: 1990, month: 1, day: 1, hour: 12, minute: 0, timezone: 'Asia/Shanghai' } }, admin);
  assert.equal(p.status, 200, JSON.stringify(p.data));
  profileId = p.data.id;
  const p2 = await api('POST', '/api/profiles', { name: '李四', gender: 'female', birth: { year: 1992, month: 6, day: 18, hour: 9, timezone: 'Asia/Hong_Kong', longitude: 114.17 } }, admin);
  profileB = p2.data.id;
  const r = await api('GET', `/api/profiles/${profileId}/bazi?year=2026`, undefined, admin);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.chart.pillars.map((x: any) => x.name), ['己巳', '丙子', '丙寅', '甲午']);
  assert.equal(r.data.liuyue.length, 12);
  assert.equal(r.data.curve.length, 90);
  const hant = await api('GET', `/api/profiles/${profileId}/bazi?year=2026`, undefined, admin, 'zh-Hant');
  assert.equal(hant.data.chart.pillars[0].label, '年柱');
  assert.equal(hant.data.chart.pillars[1].stemTenGod, '比肩');
  assert.ok(JSON.stringify(hant.data.analysis).includes('喜用') || JSON.stringify(hant.data.analysis).includes('用神'));
  const prof = await api('GET', '/api/profiles', undefined, admin, 'zh-Hant');
  assert.equal(prof.data[0].name, '张三'); // 用户输入不转换
  // 其他用户看不到
  assert.equal((await api('GET', `/api/profiles/${profileId}`, undefined, guest)).status, 404);
});

test('占卜、黄历、择日、合婚、起名、风水、相学', async () => {
  const ly = await api('POST', '/api/liuyao', { question: '今年换工作是否顺利', category: '事业', values: [7, 8, 9, 7, 6, 7] }, admin);
  assert.equal(ly.status, 200);
  assert.equal(ly.data.result.yongshen.liuqin, '官鬼');
  const mh = await api('POST', '/api/meihua', { method: 'numbers', a: 3, b: 5, question: '问合作' }, admin);
  assert.equal(mh.status, 200);
  assert.equal(mh.data.result.main.fullName, '火风鼎');
  const al = await api('GET', '/api/almanac?date=2024-02-10');
  assert.equal(al.data.dayGz, '甲辰');
  const mo = await api('GET', '/api/almanac/month?year=2026&month=12');
  assert.equal(mo.data.length, 31);
  const zr = await api('POST', '/api/zeri', { event: '嫁娶', from: '2026-12-05', days: 90, profileIds: [profileId, profileB] }, admin);
  assert.equal(zr.status, 200);
  assert.ok(zr.data.days.length > 0);
  const hh = await api('POST', '/api/hehun', { profileA: profileId, profileB }, admin);
  assert.equal(hh.status, 200);
  assert.equal(hh.data.result.items.length, 8);
  const nm = await api('POST', '/api/naming', { surname: '王', profileId: profileB, length: 2 }, admin);
  assert.equal(nm.status, 200);
  assert.equal(nm.data.result.names.length, 30);
  const ev = await api('POST', '/api/naming/evaluate', { fullName: '王思然' }, admin);
  assert.equal(ev.data.wuge.ren, 13);
  const fs1 = await api('POST', '/api/fengshui', { facingDeg: 180, profileId, year: 2026, rooms: [{ name: '主卧', palace: '坎' }] }, admin);
  assert.equal(fs1.status, 200);
  assert.equal(fs1.data.result.bazhai.houseGua, '坎宅');
  assert.equal(fs1.data.result.person.gua, '坤'); // 1990-01-01 在立春前，按 1989 年起命卦
  const xx = await api('POST', '/api/xiangxue', { kind: 'face', features: { faceShape: 'round', eyes: 'bright' }, age: 30 }, admin);
  assert.equal(xx.data.result.items.length, 2);
  const recs = await api('GET', '/api/records', undefined, admin);
  assert.ok(recs.data.length >= 6);
});

let recordId = '';
test('AI 解读（离线模板）、缓存、逐项追问、危机干预、笔记', async () => {
  const ly = await api('POST', '/api/liuyao', { question: '问财', category: '财运' }, admin);
  recordId = ly.data.id;
  const r1 = await sse('/api/ai/reading', { kind: 'liuyao', recordId }, admin);
  assert.ok(r1.text.includes('## 卦象'), r1.text.slice(0, 200));
  assert.equal(r1.events.at(-1).type, 'done');
  const r2 = await sse('/api/ai/reading', { kind: 'liuyao', recordId }, admin);
  assert.equal(r2.events.at(-1).cached, true);
  const b = await sse('/api/ai/reading', { kind: 'bazi', profileId }, admin);
  assert.ok(b.text.includes('命局概要'));
  const hant = await sse('/api/ai/reading', { kind: 'bazi', profileId }, admin, 'zh-Hant');
  assert.ok(hant.text.includes('格局與喜用'), hant.text.slice(0, 120));
  for (const kind of ['liunian', 'daily']) assert.ok((await sse('/api/ai/reading', { kind, profileId, year: 2026 }, admin)).text.length > 20);

  const c1 = await sse('/api/ai/chat', { anchor: { kind: 'bazi', refId: profileId, itemKey: 'yongshen', label: '喜用神', value: '用神木', basis: '通关法' }, message: '为什么用神是木？' }, admin);
  const start = c1.events.find((e) => e.type === 'start');
  assert.ok(start.conversationId);
  assert.ok(c1.text.includes('喜用神'));
  const c2 = await sse('/api/ai/chat', { conversationId: start.conversationId, message: '我最近不想活了' }, admin);
  assert.equal(c2.events.at(-1).safety, 'crisis');
  assert.ok(c2.text.includes('2389 2222'));
  const c3 = await sse('/api/ai/chat', { conversationId: start.conversationId, message: '我什么时候死' }, admin);
  assert.equal(c3.events.at(-1).safety, 'refuse');
  const conv = await api('GET', `/api/conversations/${start.conversationId}`, undefined, admin);
  assert.equal(conv.data.messages.length, 6);
  const mid = conv.data.messages[1].id;
  await api('POST', `/api/messages/${mid}/note`, { saved: true }, admin);
  const notes = await api('GET', `/api/notes?refId=${profileId}`, undefined, admin);
  assert.equal(notes.data.length, 1);
});

test('图片上传与看图识别（手相分析后原图立即删除）', async () => {
  const png = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a5b30000000049454e44ae426082', 'hex').toString('base64');
  assert.equal((await api('POST', '/api/assets', { purpose: 'palm', dataUrl: png }, admin)).status, 400); // 缺少单独同意
  const a = await api('POST', '/api/assets', { purpose: 'palm', dataUrl: png, consent: true }, admin);
  assert.equal(a.status, 200);
  const v = await api('POST', '/api/ai/vision', { kind: 'palm', assetId: a.data.id }, admin);
  assert.equal(v.status, 200, JSON.stringify(v.data));
  assert.ok(v.data.features.handShape);
  assert.equal((await api('GET', `/api/assets/${a.data.id}`, undefined, admin)).status, 404);
  const f = await api('POST', '/api/assets', { purpose: 'floorplan', dataUrl: png }, admin);
  const fv = await api('POST', '/api/ai/vision', { kind: 'floorplan', assetId: f.data.id }, admin);
  assert.ok(Array.isArray(fv.data.rooms));
  assert.equal((await api('GET', `/api/assets/${f.data.id}`, undefined, admin)).status, 200);
});

test('后台：接入 OpenAI 兼容 / Anthropic / Gemini，拉取模型、测试、路由、失败切换', async () => {
  const oa = await api('POST', '/api/admin/providers', { preset: 'custom', name: '测试兼容', baseUrl: fakeBase + '/oa', apiKey: 'sk-good' }, admin);
  assert.equal(oa.status, 200, JSON.stringify(oa.data));
  assert.equal(oa.data.keyMasked, '****good');
  const models = await api('POST', `/api/admin/providers/${oa.data.id}/models`, {}, admin);
  assert.deepEqual(models.data.map((m: any) => m.id), ['gpt-test', 'qwen-vl-test']);
  const t = await api('POST', `/api/admin/providers/${oa.data.id}/test`, { model: 'gpt-test' }, admin);
  assert.equal(t.data.ok, true, JSON.stringify(t.data));
  const an = await api('POST', '/api/admin/providers', { preset: 'anthropic', baseUrl: fakeBase, apiKey: 'ak-1' }, admin);
  assert.equal((await api('POST', `/api/admin/providers/${an.data.id}/models`, {}, admin)).data[0].id, 'claude-test');
  assert.equal((await api('POST', `/api/admin/providers/${an.data.id}/test`, { model: 'claude-test' }, admin)).data.sample, '来自Anthropic');
  const gm = await api('POST', '/api/admin/providers', { preset: 'gemini', baseUrl: fakeBase, apiKey: 'gk-1' }, admin);
  assert.equal((await api('POST', `/api/admin/providers/${gm.data.id}/models`, {}, admin)).data[0].id, 'gemini-test');
  assert.equal((await api('POST', `/api/admin/providers/${gm.data.id}/test`, { model: 'gemini-test' }, admin)).data.sample, '来自Gemini！');

  // 坏 Key 的供应商排在第一，应自动切换到第二个
  const badp = await api('POST', '/api/admin/providers', { preset: 'custom', name: '坏Key', baseUrl: fakeBase + '/oa', apiKey: 'sk-bad' }, admin);
  const rt = await api('PUT', '/api/admin/routes/medium', { chain: [{ providerId: badp.data.id, model: 'gpt-test' }, { providerId: oa.data.id, model: 'gpt-test' }] }, admin);
  assert.equal(rt.status, 200);
  const r = await sse('/api/ai/reading', { kind: 'liuyao', recordId, force: true }, admin);
  assert.ok(r.text.includes('来自OpenAI 兼容接口'), r.text);
  const stats = await api('GET', '/api/admin/stats', undefined, admin);
  assert.ok(stats.data.recentErrors.some((e: any) => e.error.includes('401')));
  // 全部失败时回落到离线模板
  await api('PUT', '/api/admin/routes/medium', { chain: [{ providerId: badp.data.id, model: 'gpt-test' }] }, admin);
  const r2 = await sse('/api/ai/reading', { kind: 'liuyao', recordId, force: true }, admin);
  assert.ok(r2.text.includes('## 卦象'));
});

test('后台：品牌、提示词版本、设置、限流、知识库', async () => {
  const logo = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>').toString('base64');
  const b = await api('PUT', '/api/admin/branding', { appName: '易道', logoLight: logo, primaryColor: '#123456' }, admin);
  assert.equal(b.data.appName, '易道');
  const cfg = await api('GET', '/api/public/config');
  assert.equal(cfg.data.branding.appName, '易道');
  const logoRes = await fetch(base + '/api/public/branding/logo');
  assert.equal(logoRes.headers.get('content-type'), 'image/svg+xml');
  assert.equal((await api('PUT', '/api/admin/branding', { primaryColor: 'red' }, admin)).status, 400);
  const pv = await api('POST', '/api/admin/prompts/reading.daily', { content: '自定义每日运势提示词' }, admin);
  assert.equal(pv.data.version, 1);
  const pl = await api('GET', '/api/admin/prompts', undefined, admin);
  assert.equal(pl.data.find((p: any) => p.task === 'reading.daily').active.content, '自定义每日运势提示词');
  await api('POST', '/api/admin/prompts/reading.daily/activate', { version: 0 }, admin);
  const kn = await api('POST', '/api/admin/knowledge', { items: [{ source: '滴天髓', title: '天道', content: '欲识三元万法宗，先观帝载与神功。', tags: '天道' }] }, admin);
  assert.equal(kn.data.inserted, 1);
  await api('PUT', '/api/admin/settings', { limits: { guestPerDay: 1 } }, admin);
  const gp = await api('POST', '/api/profiles', { name: '游客', gender: 'male', birth: { year: 2000, month: 5, day: 5, hour: 5 } }, guest);
  const g1 = await sse('/api/ai/reading', { kind: 'bazi', profileId: gp.data.id }, guest);
  assert.equal(g1.events.at(-1).type, 'done');
  const g2 = await sse('/api/ai/reading', { kind: 'daily', profileId: gp.data.id }, guest);
  assert.equal(g2.events.at(-1).type, 'error');
  assert.equal(g2.events.at(-1).code, 'quota');
});

test('账号：导出与注销（级联删除）', async () => {
  const ex = await api('GET', '/api/me/export', undefined, guest);
  assert.equal(ex.data.profiles.length, 1);
  assert.equal((await api('DELETE', '/api/me', undefined, guest)).data.ok, true);
  assert.equal((await api('GET', '/api/me', undefined, guest)).status, 401);
});

test('紫微斗数、专题报告、关系配对、易学学堂', async () => {
  const z = await api('GET', `/api/profiles/${profileId}/ziwei?year=2026`, undefined, admin);
  assert.equal(z.status, 200, JSON.stringify(z.data));
  assert.equal(z.data.palaces.length, 12);
  assert.equal(z.data.palaces.flatMap((p: any) => p.stars).filter((s: any) => s.type === '主星').length, 14);
  const zr = await sse('/api/ai/reading', { kind: 'ziwei', profileId, year: 2026 }, admin);
  assert.ok(zr.text.includes('命宫'), zr.text.slice(0, 100));
  for (const kind of ['career', 'health', 'love']) {
    const r = await sse('/api/ai/reading', { kind, profileId }, admin);
    assert.ok(r.text.includes('未来十年'), `${kind}: ${r.text.slice(0, 80)}`);
  }
  const c3 = await sse('/api/ai/chat', { anchor: { kind: 'ziwei', refId: profileId, itemKey: 'palace:命宫', label: '命宫', value: '紫微' }, message: '命宫说明什么？' }, admin);
  assert.equal(c3.events.at(-1).type, 'done');
  // 同性伴侣与合作配对
  const p3 = await api('POST', '/api/profiles', { name: '王五', gender: 'male', birth: { year: 1988, month: 8, day: 8, hour: 8 } }, admin);
  const couple = await api('POST', '/api/hehun', { profileA: profileId, profileB: p3.data.id }, admin);
  assert.equal(couple.status, 200, JSON.stringify(couple.data));
  assert.equal(couple.data.result.mode, 'couple');
  assert.equal(couple.data.result.items.find((i: any) => i.key === 'spouse').title, '感情星');
  const partner = await api('POST', '/api/hehun', { profileA: profileId, profileB: profileB, mode: 'partner' }, admin);
  assert.equal(partner.data.result.mode, 'partner');
  assert.ok(partner.data.result.items.some((i: any) => i.key === 'guiren'));
  assert.equal(partner.data.result.items.reduce((s: number, i: any) => s + i.max, 0), 100);
  assert.equal((await api('POST', '/api/hehun', { profileA: profileId, profileB: profileId }, admin)).status, 400);
  const hx = await api('GET', '/api/xuetang/hexagrams');
  assert.equal(hx.data.length, 64);
  assert.equal(hx.data[0].name, '乾');
});

test('修改密码与管理员重置密码', async () => {
  const u = await api('POST', '/api/auth/register', { email: 'u2@test.com', password: 'password123' });
  const tok = u.data.token;
  assert.equal((await api('POST', '/api/me/password', { oldPassword: 'wrong', newPassword: 'newpassword1' }, tok)).status, 400);
  assert.equal((await api('POST', '/api/me/password', { oldPassword: 'password123', newPassword: 'newpassword1' }, tok)).data.ok, true);
  assert.equal((await api('POST', '/api/auth/login', { email: 'u2@test.com', password: 'newpassword1' })).status, 200);
  const r = await api('POST', `/api/admin/users/${u.data.user.id}/reset-password`, {}, admin);
  assert.equal(r.data.tempPassword.length, 10);
  assert.equal((await api('GET', '/api/me', undefined, tok)).status, 401); // 旧会话失效
  assert.equal((await api('POST', '/api/auth/login', { email: 'u2@test.com', password: r.data.tempPassword })).status, 200);
});

test('出生时间按时段录入', async () => {
  assert.equal((await api('POST', '/api/profiles', { name: 'x', gender: 'male', birth: { year: 1995, month: 7, day: 15, shichen: 13 } }, admin)).status, 400);
  const p = await api('POST', '/api/profiles', { name: '陈亮', gender: 'male', birth: { year: 1995, month: 7, day: 15, shichen: 6, timezone: 'Asia/Shanghai', longitude: 87.6 } }, admin);
  assert.equal(p.status, 200, JSON.stringify(p.data));
  const r = await api('GET', `/api/profiles/${p.data.id}/bazi?year=2026`, undefined, admin);
  assert.equal(r.data.chart.pillars[3].name, '丙午'); // 按所选午时排，不因经度做真太阳时偏移
  assert.match(r.data.chart.shichenLabel, /午时/);
  const z = await api('GET', `/api/profiles/${p.data.id}/ziwei?year=2026`, undefined, admin);
  assert.equal(z.status, 200);
});

test('各结果附吉凶一览、推演过程与规避方案', async () => {
  const pid = (await api('GET', '/api/profiles', undefined, admin)).data[0].id;
  const r = await api('GET', `/api/profiles/${pid}/bazi?year=2031`, undefined, admin);
  assert.ok(r.data.insight.good.length && r.data.insight.bad.length && r.data.insight.plan.length && r.data.insight.derivation.length);
  const z = await api('GET', `/api/profiles/${pid}/ziwei?year=2026`, undefined, admin);
  assert.ok(z.data.insight.plan.length > 0);
  const ly = await api('POST', '/api/liuyao', { question: '测试', category: '财运', method: 'manual', values: [7, 8, 9, 6, 7, 8] }, admin);
  assert.ok(ly.data.insight.plan.length > 0);
  const rec = await api('GET', `/api/records/${ly.data.id}`, undefined, admin);
  assert.equal(rec.data.insight.plan[0].key, ly.data.insight.plan[0].key);
  // 离线模板解读包含三部分
  const { text } = await sse('/api/ai/reading', { kind: 'liuyao', recordId: ly.data.id }, admin);
  for (const h of ['## 推演过程', '## 吉凶一览', '## 趋吉避凶方案']) assert.ok(text.includes(h), h);
});

test('前台模型设置：用户自己的 Key 优先使用，且不占用站点次数', async () => {
  // 未登录（游客）也可以设置自己的模型，注册后保留
  const g = await api('POST', '/api/auth/guest', {});
  assert.equal((await api('GET', '/api/me/model', undefined, g.data.token)).data.guest, true);
  assert.equal((await api('PUT', '/api/me/model', { preset: 'custom', baseUrl: fakeBase + '/oa', apiKey: 'sk-good', model: 'gpt-test' }, g.data.token)).status, 200);
  const gly = await api('POST', '/api/liuyao', { question: '游客', category: '事业', method: 'manual', values: [7, 8, 7, 8, 7, 8] }, g.data.token);
  assert.ok((await sse('/api/ai/reading', { kind: 'liuyao', recordId: gly.data.id }, g.data.token)).text.includes('来自OpenAI 兼容接口'));
  const up = await api('POST', '/api/auth/register', { email: 'g2u@test.com', password: 'password123' }, g.data.token);
  const kept = await api('GET', '/api/me/model', undefined, up.data.token);
  assert.equal(kept.data.guest, false);
  assert.equal(kept.data.config.model, 'gpt-test');
  const u = await api('POST', '/api/auth/register', { email: 'u3@test.com', password: 'password123' });
  const tok = u.data.token;
  const info = await api('GET', '/api/me/model', undefined, tok);
  assert.equal(info.data.allowed, true);
  assert.ok(info.data.presets.length > 3 && !info.data.presets.some((p: any) => p.key === 'mock'));
  assert.equal((await api('PUT', '/api/me/model', { preset: 'custom', baseUrl: 'ftp://x' , apiKey: 'k' }, tok)).status, 400);
  const saved = await api('PUT', '/api/me/model', { preset: 'custom', baseUrl: fakeBase + '/oa', apiKey: 'sk-good' }, tok);
  assert.equal(saved.data.keyMasked, '****good');
  const models = await api('POST', '/api/me/model/models', {}, tok);
  assert.deepEqual(models.data.map((m: any) => m.id), ['gpt-test', 'qwen-vl-test']);
  await api('PUT', '/api/me/model', { model: 'gpt-test' }, tok); // 不重填 Key 也能改模型
  assert.equal((await api('POST', '/api/me/model/test', {}, tok)).data.ok, true);
  const ly = await api('POST', '/api/liuyao', { question: '测试', category: '事业', method: 'manual', values: [7, 7, 8, 8, 9, 6] }, tok);
  const r = await sse('/api/ai/reading', { kind: 'liuyao', recordId: ly.data.id }, tok);
  assert.ok(r.text.includes('来自OpenAI 兼容接口'), r.text);
  const done = r.events.at(-1);
  assert.equal(done.model, 'gpt-test');
  // 管理员关闭后不再使用个人模型
  await api('PUT', '/api/admin/settings', { allowUserModels: false }, admin);
  assert.equal((await api('GET', '/api/me/model', undefined, tok)).data.allowed, false);
  const r2 = await sse('/api/ai/reading', { kind: 'liuyao', recordId: ly.data.id, force: true }, tok);
  assert.ok(!r2.text.includes('来自OpenAI 兼容接口'));
  await api('PUT', '/api/admin/settings', { allowUserModels: true }, admin);
  assert.equal((await api('DELETE', '/api/me/model', undefined, tok)).data.ok, true);
  assert.equal((await api('GET', '/api/me/model', undefined, tok)).data.config, null);
  // 公开配置能看出站点是否接了真实模型
  assert.equal(typeof (await api('GET', '/api/public/config')).data.aiReady, 'boolean');
});

// 假 SMTP 服务：记录收到的邮件
import net from 'node:net';
function fakeSmtp(): Promise<{ port: number; mails: string[]; close: () => void }> {
  const mails: string[] = [];
  return new Promise((resolve) => {
    const srv = net.createServer((sock) => {
      let data = false, buf = '';
      sock.write('220 fake ESMTP\r\n');
      sock.on('data', (d) => {
        buf += d.toString();
        if (data) { if (buf.includes('\r\n.\r\n')) { mails.push(buf); buf = ''; data = false; sock.write('250 OK queued\r\n'); } return; }
        const lines = buf.split('\r\n'); buf = lines.pop() || '';
        for (const l of lines) {
          if (/^EHLO/i.test(l)) sock.write('250-fake\r\n250 AUTH LOGIN\r\n');
          else if (/^AUTH LOGIN/i.test(l)) sock.write('334 VXNlcm5hbWU6\r\n');
          else if (/^[A-Za-z0-9+/=]+$/.test(l) && !/^(QUIT|DATA)$/i.test(l)) sock.write(l === Buffer.from('mailuser').toString('base64') ? '334 UGFzc3dvcmQ6\r\n' : '235 ok\r\n');
          else if (/^(MAIL|RCPT)/i.test(l)) sock.write('250 ok\r\n');
          else if (/^DATA/i.test(l)) { data = true; sock.write('354 go\r\n'); }
          else if (/^QUIT/i.test(l)) { sock.write('221 bye\r\n'); sock.end(); }
        }
      });
    }).listen(0, '127.0.0.1', () => resolve({ port: (srv.address() as AddressInfo).port, mails, close: () => srv.close() }));
  });
}

test('找回密码：发送重置邮件、一次性链接、旧会话失效', async () => {
  assert.equal((await api('POST', '/api/auth/forgot', { email: 'x@test.com' })).status, 501); // 未配置邮件
  const smtp = await fakeSmtp();
  process.env.SMTP_URL = `smtp://mailuser:mailpass@127.0.0.1:${smtp.port}`;
  process.env.MAIL_FROM = '观易 <no-reply@test.com>';
  process.env.PUBLIC_URL = 'https://guanyi.test';
  try {
    const u = await api('POST', '/api/auth/register', { email: 'reset@test.com', password: 'password123' });
    assert.equal((await api('GET', '/api/public/config')).data.mailEnabled, true);
    assert.equal((await api('POST', '/api/auth/forgot', { email: 'nobody@test.com' })).data.ok, true); // 不存在也返回成功
    assert.equal(smtp.mails.length, 0);
    assert.equal((await api('POST', '/api/auth/forgot', { email: 'reset@test.com' })).data.ok, true);
    assert.equal(smtp.mails.length, 1);
    const body = Buffer.from(smtp.mails[0].split('\r\n\r\n')[1].replace(/\r\n\.\r\n$/, '').replace(/\s/g, ''), 'base64').toString('utf8');
    const token = /token=([A-Za-z0-9_-]+)/.exec(body)![1];
    assert.match(body, /https:\/\/guanyi\.test\/#\/reset\?token=/);
    assert.equal((await api('POST', '/api/auth/reset', { token, password: 'short' })).status, 400);
    assert.equal((await api('POST', '/api/auth/reset', { token, password: 'newpassword9' })).data.ok, true);
    assert.equal((await api('POST', '/api/auth/reset', { token, password: 'again12345' })).status, 400); // 一次性
    assert.equal((await api('GET', '/api/me', undefined, u.data.token)).status, 401);
    assert.equal((await api('POST', '/api/auth/login', { email: 'reset@test.com', password: 'newpassword9' })).status, 200);
  } finally { delete process.env.SMTP_URL; smtp.close(); }
});

test('奇门、六壬、公司起名、英文名、个人择日、字库导入、正文翻译', async () => {
  const qm = await api('POST', '/api/qimen', { question: '这周谈合作', topic: '谈判', timeMs: Date.UTC(2026, 7, 2, 7) }, admin);
  assert.equal(qm.status, 200, JSON.stringify(qm.data));
  assert.equal(qm.data.result.palaces.length, 9);
  assert.ok(qm.data.insight.derivation.length > 5);
  const lr = await api('POST', '/api/liuren', { question: '测试', timeMs: Date.UTC(2027, 1, 13, 20) }, admin);
  assert.equal(lr.data.result.sanchuan.length, 3);
  const rec = await api('GET', `/api/records/${lr.data.id}`, undefined, admin);
  assert.equal(rec.data.kind, 'liuren');
  const { text } = await sse('/api/ai/reading', { kind: 'qimen', recordId: qm.data.id }, admin);
  assert.ok(text.includes('## 局象') || text.length > 20);
  const pid = (await api('GET', '/api/profiles', undefined, admin)).data[0].id;
  const br = await api('POST', '/api/naming/brand', { industry: '餐饮', suffix: '餐厅', profileId: pid }, admin);
  assert.ok(br.data.candidates.length > 5 && br.data.candidates[0].full.endsWith('餐厅'));
  assert.equal((await api('POST', '/api/naming/brand', { industry: '不存在' }, admin)).status, 400);
  const en = await api('POST', '/api/naming/english', { chineseName: '欣怡', gender: 'female' }, admin);
  assert.deepEqual(en.data.pinyin, ['xin', 'yi']);
  const zr = await api('POST', '/api/zeri', { event: '嫁娶', days: 90, profileIds: [pid] }, admin);
  assert.ok(zr.data.persons[0].fav.length > 0);
  // 后台导入字库
  const cd = await api('PUT', '/api/admin/chardict', { text: '琤|琤|13|木|cheng|1|f|玉声清越' }, admin);
  assert.equal(cd.data.added, 1);
  assert.equal((await api('POST', '/api/naming/evaluate', { fullName: '张琤' }, admin)).data.chars[0].element, '木');
  await api('PUT', '/api/admin/chardict', { text: '' }, admin);
  // 翻译：先只有离线模板 → 返回 null；接入模型后翻译并缓存
  const t1 = await api('POST', '/api/translate', { texts: ['日主中和'] });
  assert.deepEqual(t1.data.translations, [null]);
  const oa = await api('POST', '/api/admin/providers', { preset: 'custom', name: '翻译用', baseUrl: fakeBase + '/oa', apiKey: 'sk-good' }, admin);
  await api('PUT', '/api/admin/routes/light', { chain: [{ providerId: oa.data.id, model: 'gpt-test' }] }, admin);
  const t2 = await api('POST', '/api/translate', { texts: ['日主中和', '喜用木'] });
  assert.deepEqual(t2.data.translations, ['EN:日主中和', 'EN:喜用木']);
  await api('PUT', '/api/admin/routes/light', { chain: [{ providerId: 'prov_mock', model: 'template-v1' }] }, admin);
  assert.deepEqual((await api('POST', '/api/translate', { texts: ['喜用木'] })).data.translations, ['EN:喜用木']); // 来自缓存
});

test('书房：导入 TXT / 文字版 PDF / 扫描版 PDF（OCR），查原文、阅读、搜索、原文问 AI', { timeout: 180_000 }, async (tc) => {
  const fx = (f: string) => fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', f));
  const up = async (file: string, q: string, token = admin) => {
    const res = await fetch(`${base}/api/admin/books/upload?filename=${encodeURIComponent(file)}&${q}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fx(file) });
    return { status: res.status, data: await res.json() as any };
  };
  const waitJob = async (id: string) => {
    for (let i = 0; i < 300; i++) {
      const j = (await api('GET', '/api/admin/books/jobs', undefined, admin)).data.find((x: any) => x.id === id);
      if (j.status === 'done' || j.status === 'error') return j;
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error('导入超时');
  };
  // 书目：内置《周易》+ 待导入的《地理五诀》等
  const list0 = (await api('GET', '/api/books')).data;
  assert.equal(list0[0].id, 'zhouyi');
  assert.ok(list0.some((b: any) => b.title === '地理五诀' && b.status === 'catalog'));
  assert.ok([401, 403].includes((await up('sample.txt', 'title=x', guest)).status));
  assert.equal((await up('sample.txt', '')).status, 400);
  // GB/Big5 编码的 TXT，书名与书目一致时自动补全作者等
  const j1 = await waitJob((await up('sample-big5.txt', `title=${encodeURIComponent('子平真詮')}`)).data.id);
  assert.equal(j1.status, 'done', j1.message);
  const meta = (await api('GET', `/api/books/${j1.bookId}`)).data;
  assert.equal(meta.meta.author, '沈孝瞻');
  assert.deepEqual(meta.meta.modules, ['八字']);
  assert.deepEqual(meta.toc.map((t: any) => t.title), ['卷首', '論天乙貴人', '論正官', '論用神']);
  // PDF 相关需要系统装有 poppler（pdfinfo）；没装的机器跳过这几步，其余照测
  const hasPdf = (() => { try { execSync('pdfinfo -v', { stdio: 'ignore' }); return true; } catch { return false; } })();
  if (!hasPdf) tc.diagnostic('未安装 poppler-utils：跳过 PDF 导入与扫描识别');
  let extra = '';
  if (hasPdf) {
  // 文字版 PDF：保留原书 PDF 和页码
  const j2 = await waitJob((await up('sample.pdf', `title=${encodeURIComponent('测试文字本')}&modules=${encodeURIComponent('八字')}`)).data.id);
  assert.equal(j2.status, 'done', j2.message);
  extra = j2.bookId;
  const ch = (await api('GET', `/api/books/${j2.bookId}/chapters/2`)).data;
  assert.equal(ch.chapter.title, '論天乙貴人');
  assert.equal(ch.chapter.paras[0].pg, 1);
  assert.equal(ch.next.title, '論正官');
  const pdf = await fetch(`${base}/api/books/${j2.bookId}/pdf`);
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  const part = await fetch(`${base}/api/books/${j2.bookId}/pdf`, { headers: { Range: 'bytes=0-99' } });
  assert.equal(part.status, 206);
  assert.equal((await part.arrayBuffer()).byteLength, 100);
  // 扫描版：逐页 OCR
  const hasOcr = (() => { try { return execSync('tesseract --list-langs 2>&1').toString().includes('chi_sim'); } catch { return false; } })();
  if (hasOcr) {
    const j3 = await waitJob((await up('scan.pdf', `title=${encodeURIComponent('测试扫描本')}`)).data.id);
    assert.equal(j3.status, 'done', j3.message);
    const m3 = (await api('GET', `/api/books/${j3.bookId}`)).data;
    assert.equal(m3.meta.ocr, true);
    assert.ok(m3.toc.length >= 3 && m3.toc.some((t: any) => t.title.includes('天乙')), JSON.stringify(m3.toc));
  }
  }
  // 推演结果 → 原文：八字结果优先命理书，标题命中排前
  const hits = (await api('GET', `/api/books/lookup?kind=bazi&text=${encodeURIComponent('日柱逢天乙贵人')}`)).data;
  assert.equal(hits[0].chapterTitle, '論天乙貴人');
  const zy = (await api('GET', `/api/books/lookup?kind=liuyao&terms=${encodeURIComponent('卦:乾')}`)).data;
  assert.equal(zy[0].bookId, 'zhouyi');
  assert.equal(zy[0].chapter, 1);
  // 繁体界面：原文保持原样
  const s = (await api('GET', `/api/books/search?q=${encodeURIComponent('伤官见官')}`)).data;
  assert.ok(s.length >= (hasPdf ? 2 : 1));
  // 原文问 AI（离线模板）：带上出处、上下文和来源命盘
  const pid = (await api('GET', '/api/profiles', undefined, admin)).data[0].id;
  const anchor = { kind: 'book', refId: j1.bookId, itemKey: `para:2:0`, label: '《子平真詮》論天乙貴人', value: '天乙貴人者……', fromKind: 'bazi', fromRef: pid };
  const r = await sse('/api/ai/chat', { anchor, message: '这段话对我的命盘意味着什么？' }, admin);
  assert.ok(r.text.includes('子平真詮') && r.text.includes('天乙貴人者'), r.text);
  // 删除
  const gone = extra || j1.bookId;
  assert.equal((await api('DELETE', `/api/admin/books/${gone}`, undefined, admin)).status, 200);
  assert.equal((await api('GET', `/api/books/${gone}/chapters/1`)).status, 404);
  assert.equal((await api('DELETE', '/api/admin/books/zhouyi', undefined, admin)).status, 400);
});

test('阴宅实景照片：多张照片一次识别（离线模板），带方位与缩略图保存，水口按照片方位自动定局', async () => {
  const png = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a5b30000000049454e44ae426082', 'hex').toString('base64');
  const a1 = await api('POST', '/api/assets', { purpose: 'grave', dataUrl: png }, admin);
  const a2 = await api('POST', '/api/assets', { purpose: 'grave', dataUrl: png }, admin);
  assert.equal((await api('POST', '/api/yinzhai/vision', { photos: [] }, admin)).status, 400);
  assert.equal((await api('POST', '/api/yinzhai/vision', { photos: [{ assetId: 'as_nope', slot: 'front' }] }, admin)).status, 404);
  const v = await api('POST', '/api/yinzhai/vision', { facingDeg: 180, photos: [{ assetId: a1.data.id, slot: 'front', deg: 181 }, { assetId: a2.data.id, slot: 'waterExit', deg: 105 }] }, admin);
  assert.equal(v.status, 200, JSON.stringify(v.data));
  assert.equal(v.data.photos.length, 2);
  assert.ok(typeof v.data.forms === 'object' && Array.isArray(v.data.sha));
  const thumb = png;
  const r = await api('POST', '/api/yinzhai', {
    facingDeg: 180, year: 2027, forms: { kaoshan: true },
    photos: [{ slot: 'front', deg: 181, thumb, observations: ['前方开阔'] }, { slot: 'waterExit', deg: 105, thumb }, { slot: 'left', deg: 270, thumb }, { slot: 'bogus', deg: 1 }],
    photoSha: [{ type: '电塔高压线', detail: '右前方约百米', slot: 'right', deg: 225 }],
  }, admin);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const res = r.data.result;
  assert.equal(res.photos.length, 3); // 无效位置被丢弃
  assert.equal(res.photos[0].mountain, '午');
  assert.equal(res.photos[0].role, '前方（向首）');
  assert.ok(res.photos[0].thumb.startsWith('data:image/png'));
  assert.equal(res.waterExit, '乙'); // 未手选水口：取「水口」照片方位（105° 乙山）定为水局
  assert.equal(res.ju, '水');
  assert.ok(res.findings.some((f: any) => f.aspect === '照片方位' && f.text.includes('左侧')), '左侧照片朝西拍，与坐南朝北推算的东方不符');
  assert.ok(res.findings.some((f: any) => f.aspect.startsWith('形煞') && f.text.includes('电塔')));
  assert.ok(r.data.insight.plan.length >= 1);
  // AI 解读上下文不含缩略图
  const rd = await sse('/api/ai/reading', { kind: 'yinzhai', recordId: r.data.id }, admin);
  assert.ok(!rd.text.includes('base64'));
});
