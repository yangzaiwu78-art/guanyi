// 「存为 PDF」的排版内容：用本机真实计算结果生成每一类报告，确认没有空值、没有未转义的内容。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLocalBackend, type KV } from '../src/index';
import { makeT, mdHtml, reportFileName, reportHtml, txPeek, ziweiHtml, type Lang, type ReportInput } from '@yijing/client';

const memKV = (): KV => { const d = new Map<string, string>(); return { getItem: async (k) => d.get(k) ?? null, setItem: async (k, v) => { d.set(k, v); }, removeItem: async (k) => { d.delete(k); } }; };
const build = (lang: Lang, r: Omit<ReportInput, 'date'>) => reportHtml({ date: '2026-12-29', ...r }, { t: makeT(lang), x: (s) => txPeek(lang, s) });
const text = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
function clean(h: string, name: string) {
  const m = text(h).match(/.{0,20}(undefined|NaN|\[object|\bnull\b).{0,20}/);
  assert.equal(m, null, `${name} 有空值：${m?.[0]}`);
  assert.ok(h.startsWith('<!DOCTYPE html>') && h.includes('仅供参考'), name);
  for (const tag of ['table', 'tr', 'td', 'ul', 'ol', 'div', 'p', 'h2', 'h3']) assert.equal((h.match(new RegExp(`<${tag}[ >]`, 'g')) || []).length, (h.match(new RegExp(`</${tag}>`, 'g')) || []).length, `${name} <${tag}> 未闭合`);
}

test('PDF：每一类结果（含历史记录）都能排出完整报告', async () => {
  const b = createLocalBackend({ storage: memKV(), secure: memKV(), getLang: () => 'zh-Hans' });
  const birth = { calendar: 'solar', year: 1990, month: 5, day: 17, hour: 8, minute: 30, timezone: 'Asia/Shanghai', longitude: 116.4 };
  const p = await b.post('/api/profiles', { name: '本人', gender: 'male', birth });
  const q = await b.post('/api/profiles', { name: '伴侣', gender: 'female', birth: { calendar: 'solar', year: 1992, month: 3, day: 2, hourUnknown: true, timezone: 'Asia/Shanghai' } });
  const png = 'data:image/png;base64,iVBORw0KGgo=';
  const saved: Record<string, any> = {
    liuyao: await b.post('/api/liuyao', { question: '换工作<b>可好', category: '事业', values: [7, 8, 9, 7, 6, 8] }),
    liuyaoStill: await b.post('/api/liuyao', { question: '静卦', category: '事业', values: [7, 8, 7, 7, 8, 8] }),
    meihua: await b.post('/api/meihua', { method: 'numbers', a: 3, b: 8 }),
    qimen: await b.post('/api/qimen', { topic: '事业', timeMs: Date.UTC(2026, 0, 1, 4) }),
    liuren: await b.post('/api/liuren', { timeMs: Date.UTC(2026, 0, 1, 4) }),
    hehun: await b.post('/api/hehun', { profileA: q.id, profileB: p.id }),
    naming: await b.post('/api/naming', { surname: '王', profileId: p.id, length: 2, currentName: '王思然' }),
    fengshui: await b.post('/api/fengshui', { facingDeg: 180, profileId: p.id, year: 2026, rooms: [{ name: '主卧', palace: '坎' }], shaQi: [{ type: '路冲', detail: '正对' }], observations: ['门前有树'] }),
    fengshuiBare: await b.post('/api/fengshui', { facingDeg: 7.4 }),
    yinzhai: await b.post('/api/yinzhai', { facingDeg: 195, year: 2026, waterExitDeg: 225, waterFromDeg: 90, deceasedBirthYear: 1940, descendantYears: [1968], photos: [{ slot: 'back', deg: 15, thumb: png }] }),
    yinzhaiBare: await b.post('/api/yinzhai', { facingDeg: 0, year: 2026 }),
    haoma: await b.post('/api/haoma', { kind: 'phone', number: '138 1368 6831', profileId: p.id }),
    haomaPlate: await b.post('/api/haoma', { kind: 'plate', number: '粤B·3H819' }),
    xiangxue: await b.post('/api/xiangxue', { kind: 'face', features: { faceShape: 'round', eyes: 'bright' } }),
  };
  for (const [name, r] of Object.entries(saved)) {
    const rec = await b.get(`/api/records/${r.id}`);
    const kind = name.replace(/(Still|Bare|Plate)$/, '');
    for (const lang of ['zh-Hans', 'zh-Hant', 'en'] as Lang[]) {
      const h = build(lang, { kind, result: rec.result, insight: rec.insight, input: rec.input });
      if (lang === 'zh-Hans') clean(h, name);
      assert.ok(text(h).length > 300, `${name} 内容过少`);
    }
  }
  const html = build('zh-Hans', { kind: 'liuyao', result: saved.liuyao.result, insight: saved.liuyao.insight });
  assert.ok(html.includes('换工作&lt;b&gt;可好'), '用户输入要转义');
  const yz = await b.get(`/api/records/${saved.yinzhai.id}`);
  assert.ok(build('zh-Hans', { kind: 'yinzhai', result: yz.result, insight: yz.insight }).includes(`<img src="${png}"`), '实景照片要进 PDF');
  assert.ok(!build('zh-Hans', { kind: 'yinzhai', result: { ...yz.result, photos: [{ thumb: 'https://example.com/x.png' }] } }).includes('<img'), '不引用外部图片');

  for (const id of [p.id, q.id]) {
    const bz = await b.get(`/api/profiles/${id}/bazi?year=2026`);
    clean(build('zh-Hans', { kind: 'bazi', result: bz, insight: bz.insight, year: 2026, who: '某人' }), 'bazi');
  }
  const zw = await b.get(`/api/profiles/${p.id}/ziwei?year=2026`);
  clean(ziweiHtml(zw, 2026, makeT('zh-Hans'), undefined, { who: '某人', date: '2026-12-29' }), 'ziwei');
  clean(build('zh-Hans', { kind: 'evaluate', result: await b.post('/api/naming/evaluate', { fullName: '王思然' }) }), 'evaluate');
  for (const deg of [0, 7.5, 195, 359.9]) clean(build('zh-Hans', { kind: 'compass', year: 2026, result: { facingDeg: deg, exitM: deg === 195 ? '坤' : '', fromM: '' } }), `compass ${deg}`);
  clean(build('zh-Hans', { kind: 'zeri', input: { event: '嫁娶' }, result: await b.post('/api/zeri', { event: '嫁娶', from: '2026-06-01', days: 60, profileIds: [p.id] }) }), 'zeri');
});

test('PDF：AI 解读一并写入，标记不生效；文件名可用', () => {
  const h = build('zh-Hans', { kind: 'reading', readings: [{ label: '综合命书', text: '## 总论\n**稳**字当头\n- 一\n<script>x</script>', model: 'm' }, { label: '空', text: '  ' }] });
  assert.ok(h.includes('<h2>综合命书</h2>') && h.includes('<b>稳</b>') && h.includes('&lt;script&gt;') && !h.includes('<script'));
  assert.ok(!h.includes('<h2>空</h2>'));
  assert.equal(mdHtml('---'), '');
  assert.equal(reportFileName('bazi', '2026-12-29', '张/三:'), '观易_八字命盘_张三_2026-12-29.pdf');
});
