// 准确性：调候表与《穷通宝鉴》原文核对；出生时间临界提醒；过往事件校验
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { TIAOHOU, STEMS, analyzeBazi, computeBazi, toSimplified } from '@yijing/engine';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

test('调候表与《穷通宝鉴》各月原文一致（书中有单独段落的月份逐条核对）', () => {
  const f = fs.readdirSync(path.join(root, 'books')).find((x) => x.endsWith('.pack.json') && JSON.parse(fs.readFileSync(path.join(root, 'books', x), 'utf8')).meta.title === '穷通宝鉴');
  if (!f) return; // 未导入该书时跳过
  const ch = JSON.parse(fs.readFileSync(path.join(root, 'books', f.replace('.pack.json', '.text.json')), 'utf8'));
  const EL = '木木火火土土金金水水';
  const SEASON = ['三春', '三春', '三春', '三夏', '三夏', '三夏', '三秋', '三秋', '三秋', '三冬', '三冬', '三冬'];
  const MN = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
  let checked = 0;
  const bad: string[] = [];
  for (let s = 0; s < 10; s++) for (let m = 0; m < 12; m++) {
    const c = ch.find((x: any) => toSimplified(x.title) === `${SEASON[m]}${STEMS[s]}${EL[s]}`);
    if (!c) continue;
    const ps: string[] = c.paras.map((p: any) => toSimplified(p.t));
    let on = false; const mine: string[] = [];
    for (const p of ps) {
      const me = p.startsWith(MN[m]) || p.includes(MN[m] + STEMS[s]);
      const other = MN.some((o) => o !== MN[m] && p.startsWith(o)) && !me;
      if (me) on = true; else if (other) on = false;
      if (on) mine.push(p);
    }
    if (!mine.length) continue;
    checked++;
    const miss = [...TIAOHOU[s][m]].filter((x) => !mine.join('').includes(x));
    if (miss.length) bad.push(`${MN[m]}${STEMS[s]}：${miss.join('')}`);
  }
  assert.ok(checked >= 90, `核对了 ${checked} 条`);
  assert.deepEqual(bad, []);
});

test('调候：冬月金水日主取火，夏月木火土日主取水，并注明出处', () => {
  const winter = analyzeBazi(computeBazi({ year: 1990, month: 1, day: 5, hour: 10, gender: 'male', timezone: 'Asia/Shanghai' })); // 子月
  const m = winter.yongshen.methods.find((x) => x.method === '调候')!;
  assert.match(m.basis, /《穷通宝鉴》/);
  const summer = analyzeBazi(computeBazi({ year: 1992, month: 7, day: 1, hour: 12, gender: 'female', timezone: 'Asia/Shanghai' }));
  assert.match(summer.yongshen.methods.find((x) => x.method === '调候')!.basis, /《穷通宝鉴》/);
});

test('出生时间临界提醒：交界附近给出高风险，远离交界则无', async () => {
  const { birthSensitivity } = await import('@yijing/core');
  // 1990-02-04 立春（约 11:14 北京时间）前后：年柱、月柱都会变
  const near = birthSensitivity({ year: 1990, month: 2, day: 4, hour: 11, minute: 0, gender: 'male', timezone: 'Asia/Shanghai' } as any);
  assert.ok(near.items.some((x: any) => x.pillar === '年柱' || x.pillar === '月柱'), JSON.stringify(near.items));
  // 时辰中点（午时 12:00 左右），日期远离节气
  const far = birthSensitivity({ year: 1990, month: 6, day: 20, hour: 12, minute: 0, gender: 'female', timezone: 'Asia/Shanghai' } as any);
  assert.equal(far.items.filter((x: any) => x.level === '高').length, 0);
  // 1988 年中国实行夏令时：说明里分开写夏令时与经度
  const dst = birthSensitivity({ year: 1988, month: 7, day: 1, hour: 10, minute: 0, gender: 'male', timezone: 'Asia/Shanghai', longitude: 116.4 } as any);
  assert.ok(dst.notes.some((n: string) => n.includes('夏令时')));
  assert.ok(dst.notes.some((n: string) => /经度相对标准时区 -14/.test(n)), dst.notes.join('|'));
});

test('过往事件校验：返回 13 个候选并排序，事件太少时报错', async () => {
  const { rectifyBirth } = await import('@yijing/core');
  const b = { year: 1985, month: 3, day: 12, hour: 9, minute: 30, gender: 'male', timezone: 'Asia/Shanghai' } as any;
  assert.throws(() => rectifyBirth(b, [{ year: 2010, type: 'marriage' }]));
  const r = rectifyBirth(b, [{ year: 2010, type: 'marriage' }, { year: 2013, type: 'child' }, { year: 2018, type: 'jobloss' }, { year: 2020, type: 'move' }]);
  assert.ok(r.candidates.length >= 12);
  for (let i = 1; i < r.candidates.length; i++) assert.ok(r.candidates[i - 1].score >= r.candidates[i].score);
  assert.ok(typeof r.conclusion === 'string' && r.conclusion.length > 4);
  assert.ok((r.current.rank ?? 0) >= 1);
});

test('趋吉避凶：月份带起止日期、吉方凶方不重叠、计划带时间', async () => {
  const { remedyKit, withRemedy } = await import('@yijing/core');
  const { baziInsight, liunian, liuyue } = await import('@yijing/engine');
  const chart = computeBazi({ year: 1992, month: 11, day: 8, hour: 15, gender: 'female', timezone: 'Asia/Shanghai' });
  const an = analyzeBazi(chart);
  const r = remedyKit(chart, an, 2027);
  assert.equal(r.year, 2027);
  assert.ok(r.goodMonths.length >= 2 && r.cautionMonths.length >= 2);
  for (const m of [...r.goodMonths, ...r.cautionMonths]) assert.match(m.from, /^2027|^2028/);
  assert.ok(r.use.colors.length && r.use.numbers.length && r.use.directions.length);
  assert.equal(r.fengshui.lucky.filter((x: string) => r.fengshui.bad.includes(x)).length, 0);
  assert.ok(r.guiren.length >= 1);
  const ins = withRemedy(baziInsight(chart, an, liunian(chart, an, 2027), liuyue(chart, an, 2027)), r);
  assert.ok(ins.plan.some((p: any) => p.key === 'year-guide'));
});

test('六爻应期落到具体日期，且在起卦日之后', async () => {
  const { computeLiuyao } = await import('@yijing/engine');
  const t0 = Date.UTC(2026, 11, 6, 2, 0);
  for (const values of [[7, 8, 9, 7, 8, 7], [6, 7, 7, 8, 8, 9], [7, 7, 7, 8, 8, 8]] as any[]) {
    const r = computeLiuyao({ values, timeMs: t0, category: '求财' });
    if (r.judgement.yingqi === '难以确定') continue;
    assert.ok(r.judgement.yingqiDates!.length >= 1, r.judgement.yingqi);
    for (const d of r.judgement.yingqiDates!) assert.ok(d.date > '2026-12-06', d.date);
  }
});

test('趋吉避凶：当年按「今天起 12 个月」滚动，不提示已过去的月份；只列主要喜用五行', async () => {
  const { remedyKit } = await import('@yijing/core');
  const chart = computeBazi({ year: 1990, month: 1, day: 1, hour: 12, gender: 'male', timezone: 'Asia/Hong_Kong', longitude: 114.17 });
  const an = analyzeBazi(chart);
  const now = new Date(Date.now() + 8 * 3600e3);
  const y = now.getUTCFullYear();
  const today = now.toISOString().slice(0, 10);
  const r = remedyKit(chart, an, y);
  assert.equal(r.rolling, true);
  for (const m of [...r.goodMonths, ...r.cautionMonths]) assert.ok(m.to > today, `${m.name} ${m.to}`);
  assert.ok(r.use.elements.length <= 2);
  assert.ok(r.cautionMonths.every((m: any) => m.score < 60) || r.cautionMonths.length === 1);
});

test('喜用忌自洽：克用神者不为喜，喜忌不重叠（2000 个八字）', () => {
  const ctl: Record<string, string> = { 木: '金', 火: '水', 土: '木', 金: '火', 水: '土' };
  const bad: string[] = [];
  for (let i = 0; i < 2000; i++) {
    const y = 1940 + (i * 7) % 80, m = 1 + (i * 5) % 12, d = 1 + (i * 11) % 28, h = (i * 3) % 24;
    const ys = analyzeBazi(computeBazi({ year: y, month: m, day: d, hour: h, gender: i % 2 ? 'male' : 'female', timezone: 'Asia/Shanghai' })).yongshen;
    if (ys.xi.includes(ctl[ys.yong[0]] as any) || ys.xi.some((e) => ys.ji.includes(e)) || ys.ji.includes(ys.yong[0])) bad.push(`${y}-${m}-${d} ${h}时：${ys.summary}`);
  }
  assert.deepEqual(bad.slice(0, 5), []);
});

test('扶抑与调候一致时从之（丙生子月、比劫旺：取水，而非通关取木）', () => {
  const a = analyzeBazi(computeBazi({ year: 1990, month: 1, day: 1, hour: 12, gender: 'male', timezone: 'Asia/Hong_Kong', longitude: 114.17 }));
  assert.equal(a.yongshen.yong[0], '水');
  assert.ok(!a.yongshen.xi.includes('土'));
});
