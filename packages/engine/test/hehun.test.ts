// 合婚：纳音、命卦游年、孤鸾日、婚期
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeBazi, computeBazi, hehun, marriageYears } from '../src/index';

const P = (y: number, m: number, d: number, h: number, g: 'male' | 'female') => { const c = computeBazi({ year: y, month: m, day: d, hour: h, gender: g, timezone: 'Asia/Shanghai' }); return [c, analyzeBazi(c)] as const; };

test('合婚：八项满分 100，纳音与命卦按古法、命卦以立春换年', () => {
  const [a, aa] = P(1990, 5, 12, 9, 'male');
  const [b, ba] = P(1992, 11, 3, 20, 'female');
  const r = hehun(a, aa, b, ba, 'marriage', 2026);
  assert.equal(r.items.length, 8);
  assert.equal(r.items.reduce((s, i) => s + i.max, 0), 100);
  const nayin = r.items.find((i) => i.key === 'nayin')!;
  assert.match(nayin.detail, /路旁土.*剑锋金.*男方生女方/); // 庚午路旁土，壬申剑锋金：土生金
  const gua = r.items.find((i) => i.key === 'gua')!;
  assert.match(gua.detail, /坎卦.*兑卦.*祸害/);
  assert.ok(r.items.every((i) => i.basis && i.basis.length > 4));
  // 1990 年 1 月出生仍属己巳年（立春前）：命卦按 1989 年起
  const [c] = P(1990, 1, 20, 9, 'male');
  const [d, da] = P(1990, 6, 1, 9, 'female');
  const g2 = hehun(c, analyzeBazi(c), d, da, 'marriage', 2026).items.find((i) => i.key === 'gua')!;
  assert.match(g2.detail, /男方坤卦/); // 1989 男：(100-89)%9=2 → 坤
});

test('合婚：孤鸾日、阴差阳错计入神煞；婚期避开冲夫妻宫之年', () => {
  // 找一个日柱为孤鸾日（丙午）的生日
  let found: any;
  for (let day = 1; day <= 60 && !found; day++) {
    const [c, ca] = P(1990, 3, day, 12, 'female');
    if (c.pillars[2].name === '丙午') found = [c, ca];
  }
  assert.ok(found);
  const [m, ma] = P(1988, 8, 8, 8, 'male');
  const r = hehun(m, ma, found[0], found[1], 'marriage', 2026);
  assert.match(r.items.find((i) => i.key === 'shensha')!.detail, /孤鸾日/);
  const ys = marriageYears(m, ma, found[0], found[1], 'marriage', 2026, 12);
  // 子年冲午：女方日支午，2032 壬子年应在宜避之列
  assert.ok(ys.avoid.some((y) => y.year === 2032 && y.reasons.some((x) => x.includes('夫妻宫') && x.includes('冲'))));
  assert.ok(ys.good.every((y) => y.score >= 2.5));
});

test('玄空：星曜组合断语与全局格局（伏吟、反吟、父母三般卦）', async () => {
  const { flyingStars, starCombos } = await import('../src/index');
  const c = starCombos(2, 5, undefined, 9);
  assert.equal(c[0].tone, 'bad'); assert.match(c[0].text, /二五交加/);
  assert.match(starCombos(1, 4, undefined, 9)[0].text, /一四同宫/);
  assert.match(starCombos(9, 1, undefined, 9)[0].text, /合十/);
  assert.ok(starCombos(3, 6, 5, 9).some((x) => x.text.includes('五黄同宫')));
  const f9 = flyingStars(0, 9);
  assert.equal(f9.pattern, '双星到坐');
  assert.ok(f9.patterns.some((p: any) => p.name === '山星反吟'));
  const f8 = flyingStars(45, 8);
  assert.ok(f8.patterns.some((p: any) => p.name === '向星伏吟'));
  assert.ok(f8.patterns.some((p: any) => p.name === '父母三般卦'));
  assert.ok(f8.chart.every((x: any) => Array.isArray(x.advice.combos)));
});

test('流年与原局：天克地冲、合日主、三合局、空亡、个人吉时', async () => {
  const { analyzeBazi, computeBazi, liunian, dailyFortune } = await import('../src/index');
  const c = computeBazi({ year: 1990, month: 5, day: 12, hour: 9, gender: 'male', timezone: 'Asia/Shanghai' }); // 日柱丁丑
  const an = analyzeBazi(c);
  // 癸未年：癸克丁、未冲丑 → 天克地冲
  const y = [2003, 2063].find((x) => liunian(c, an, x).ganzhi === '癸未')!;
  assert.ok(liunian(c, an, y).tags.includes('天克地冲'));
  // 壬年合丁
  const r = liunian(c, an, 2032); // 壬子
  assert.ok(r.tags.includes('合日主'));
  const kong = c.kongwang.day;
  const yk = Array.from({ length: 12 }, (_, i) => 2026 + i).find((x) => kong.includes('子丑寅卯辰巳午未申酉戌亥'[(x - 4) % 12]))!;
  assert.ok(liunian(c, an, yk).tags.includes('空亡'));
  const d = dailyFortune(c, an, 2026, 12, 6);
  assert.ok(d.hours.good.length >= 1 && d.hours.good.every((h: any) => h.score >= 3 && h.why.length > 0));
});
