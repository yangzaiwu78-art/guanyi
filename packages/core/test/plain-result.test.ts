// 「说白了」：每一类真实结果都能写出总结，没有空值、没有术语、没有漏掉英文。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { annualFangwei, bazhai } from '@yijing/engine';
import { createLocalBackend, type KV } from '../src/index';
import { makeT, plainResult, plainResultText, plainTerm, type PlainResult } from '@yijing/client';

const memKV = (): KV => { const d = new Map<string, string>(); return { getItem: async (k) => d.get(k) ?? null, setItem: async (k, v) => { d.set(k, v); }, removeItem: async (k) => { d.delete(k); } }; };
const t = makeT('zh-Hans'), en = makeT('en');
/** 不该出现在大白话正文里的行话 */
const HARD = /用神|忌神|喜用|旬空|官鬼|妻财|七杀|化忌|化禄|伏位|绝命|五鬼|廉贞|破军|体用|世爻|应爻|日主|十神|undefined|NaN|\[object|\{[a-z]+\}/;
function check(name: string, p: PlainResult | undefined): PlainResult {
  assert.ok(p, `${name} 没有总结`);
  assert.ok(p!.head.length > 6, name);
  for (const s of [p!.head, ...p!.good, ...p!.care, ...p!.todo]) assert.doesNotMatch(s, HARD, `${name}：${s}`);
  assert.ok(p!.good.length + p!.care.length + p!.todo.length >= 2, `${name} 内容过少`);
  for (const k of p!.terms) assert.ok(plainTerm(k), `${name} 生词「${k}」没有解释`);
  return p!;
}

test('说白了：各类测算都有通俗总结', async () => {
  const b: any = createLocalBackend({ storage: memKV(), secure: memKV(), getLang: () => 'zh-Hans' });
  const birth = (year: number, month: number, day: number, hour: number) => ({ calendar: 'solar', year, month, day, hour, minute: 30, timezone: 'Asia/Shanghai', longitude: 116.4 });
  const ids: string[] = [];
  for (const [i, x] of [[1990, 5, 17, 8], [1992, 3, 2, 9], [1948, 11, 9, 23], [1985, 8, 8, 0], [2001, 1, 30, 14], [1973, 6, 21, 17]].entries()) ids.push((await b.post('/api/profiles', { name: `人${i}`, gender: i % 2 ? 'female' : 'male', birth: birth(x[0], x[1], x[2], x[3]) })).id);
  const missing = new Set<string>();
  const rec = (s: string, v?: any) => { if (en(s) === s && /\p{Script=Han}/u.test(s)) missing.add(s); return t(s, v); };
  const run = (kind: string, r: any, o: any, name = kind) => { plainResult(kind, r, rec as any, o); return check(name, plainResult(kind, r, t, o)); };

  for (const id of ids) for (const year of [2025, 2026, 2027, 2031]) {
    const bz = await b.get(`/api/profiles/${id}/bazi?year=${year}`);
    assert.ok(run('bazi', bz, { insight: bz.insight, year }).head.includes(String(year)));
    const zw = await b.get(`/api/profiles/${id}/ziwei?year=${year}`);
    run('ziwei', zw, { insight: zw.insight, year });
  }
  const all: [string, string, any][] = [];
  for (let i = 0; i < 40; i++) {
    all.push(['liuyao', '/api/liuyao', { question: '换工作', category: ['事业', '财运', '感情', '健康'][i % 4], values: [0, 1, 2, 3, 4, 5].map((k) => 6 + ((i * 7 + k * k * 3 + (i >> k)) % 4)) }]);
    all.push(['meihua', '/api/meihua', { method: 'numbers', a: i + 1, b: i * 3 + 2 }]);
    all.push(['qimen', '/api/qimen', { ...(i % 3 ? { topic: ['事业', '谈判', '求财'][i % 3] } : {}), timeMs: Date.UTC(2026, i % 12, i + 1, i * 5) }]);
    all.push(['liuren', '/api/liuren', { timeMs: Date.UTC(2026, i % 12, i + 1, i * 5) }]);
    all.push(['yinzhai', '/api/yinzhai', { facingDeg: i * 9 + 0.5, year: 2024 + (i % 6), ...(i % 4 ? { waterExitDeg: (i * 47) % 360, waterFromDeg: (i * 83) % 360 } : {}), ...(i % 2 ? { deceasedBirthYear: 1930 + i } : {}) }]);
    all.push(['fengshui', '/api/fengshui', { facingDeg: i * 9, year: 2024 + (i % 6), ...(i % 2 ? { profileId: ids[i % 6], shaQi: [{ type: '路冲', detail: '正对' }] } : {}) }]);
    all.push(['haoma', '/api/haoma', { kind: 'phone', number: `138${String(10000019 + i * 1234567).slice(0, 8)}`, ...(i % 2 ? { profileId: ids[0] } : {}) }]);
  }
  for (const m of ['marriage', 'couple', 'partner']) for (const [x, y] of [[0, 1], [2, 3], [4, 5], [2, 1]]) all.push(['hehun', '/api/hehun', { profileA: ids[x], profileB: ids[y], mode: m }]);
  all.push(['naming', '/api/naming', { surname: '王', profileId: ids[0], length: 2, currentName: '王思然' }], ['xiangxue', '/api/xiangxue', { kind: 'face', features: { faceShape: 'round', eyes: 'bright' } }], ['xiangxue', '/api/xiangxue', { kind: 'palm', features: {} }]);
  for (const [kind, u, body] of all) {
    let r: any;
    try { r = await b.post(u, body); } catch (e) { if (kind === 'xiangxue') continue; throw e; }
    const full = await b.get(`/api/records/${r.id}`);
    run(kind, full.result, { insight: full.insight, year: full.input?.year }, `${kind} ${JSON.stringify(body)}`);
  }
  run('evaluate', await b.post('/api/naming/evaluate', { fullName: '王思然' }), {});
  for (let d = 0; d < 360; d += 15) { const bz = bazhai((d + 180) % 360), an = annualFangwei(2026, d); run('compass', { match: bz.match, directions: bz.directions, year: 2026, hits: an.hits, palaces: an.palaces }, {}); }
  assert.deepEqual([...missing], [], '缺英文');
});

test('说白了：结论跟着算出来的结果走', () => {
  // 水法有吉有凶时，不能一边说配得上、一边说配不好
  const water = (tones: string[]) => plainResult('yinzhai', { year: 2026, waterExit: '辰', findings: tones.map((tone) => ({ aspect: '水口', tone })) }, t)!;
  const mix = water(['吉', '吉', '凶']);
  assert.ok(!mix.good.some((s) => s.includes('水')) && mix.care.some((s) => s.includes('也有配不上的')));
  assert.ok(water(['吉']).good.some((s) => s.includes('配得上')) && !water(['吉']).care.length);
  const dirs = bazhai(0).directions; // 坐子向午
  const p = plainResult('compass', { directions: dirs, year: 2026, hits: annualFangwei(2026, 180).hits, palaces: annualFangwei(2026, 180).palaces }, t)!;
  assert.match(p.head, /不适合动土/); // 2026 坐子犯岁破、三煞
  assert.ok(p.care.some((s) => s.includes('敲墙') && s.includes('南')), '2026 五黄到南');
  const yes = dirs.filter((d) => d.luck.includes('吉')).map((d) => d.direction);
  for (const d of yes) assert.ok(p.good[0].includes(d));
  assert.match(plainResult('hehun', { mode: 'marriage', total: 85, items: [] }, t)!.head, /合得来/);
  assert.match(plainResult('haoma', { score: 40 }, t)!.head, /偏低/);
  assert.equal(plainResult('liuyao', {}, t), undefined, '旧记录缺字段时不显示，也不报错');
  assert.equal(plainResult('book', {}, t), undefined);
  const s = plainResultText('风水罗盘', p, t);
  assert.ok(s.includes('说白了') && s.includes('仅供参考') && s.includes(p.head));
});
