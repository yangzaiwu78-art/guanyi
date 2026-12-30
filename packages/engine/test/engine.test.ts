import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_HEXAGRAMS, almanac, analyzeBazi, bazhai, computeBazi, computeLiuyao, dailyFortune, dayGanzhiIndex, evaluateName, flyingStars, ganzhiName,
  generateNames, hehun, hexagramByLines, interpretFeatures, jdnFromLunar, jdnFromYmd, leapMonthOf, lifeCurve, lifeGua, liunian, liuyue,
  lunarFromJdn, meihuaByNumbers, meihuaByTime, mountainOf, newMoonJd, periodOf, selectDays, solarTerm, toTraditional, wuge, ymdFromJdn, annualStar,
  dateFromJd, castCoins, CHAR_DICT, SURNAME_STROKES, computeZiwei, baziInsight, liuyaoInsight, meihuaInsight, ziweiInsight,
  computeQimen, computeLiuren, qimenAdvice, qimenInsight, liurenInsight, generateBrandNames, suggestEnglishNames, registerChars, resetCustomChars, xiangxueInsight,
} from '../src/index';

const cst = (ms: number) => new Date(ms + 8 * 3600000).toISOString().slice(0, 16).replace('T', ' ');

test('节气时刻与已知值误差不超过 2 分钟', () => {
  const cases: [number, number, string][] = [
    [2024, 315, '2024-02-04 16:27'], [2025, 315, '2025-02-03 22:10'], [2026, 315, '2026-02-04 04:02'],
    [2023, 0, '2023-03-21 05:24'], [2000, 315, '2000-02-04 20:40'], [2024, 270, '2024-12-21 17:20'], [2024, 90, '2024-06-21 04:51'],
  ];
  for (const [y, a, exp] of cases) {
    const t = solarTerm(y, a).utcMs;
    const diff = Math.abs(t - Date.parse(exp.replace(' ', 'T') + ':00+08:00')) / 60000;
    assert.ok(diff <= 2, `${y} ${a}° 得 ${cst(t)}，应为 ${exp}`);
  }
});

test('朔日：2024 春节与 2025 春节之朔', () => {
  const nm = (k: number) => dateFromJd(newMoonJd(k)).getTime();
  assert.equal(cst(nm(298)).slice(0, 10), '2024-02-10');
  assert.equal(cst(nm(310)).slice(0, 10), '2025-01-29');
});

test('春节日期 1900–2100 抽样', () => {
  const cny: Record<number, string> = { 1900: '1900-01-31', 1950: '1950-02-17', 1985: '1985-02-20', 1990: '1990-01-27', 2000: '2000-02-05', 2010: '2010-02-14', 2020: '2020-01-25', 2023: '2023-01-22', 2024: '2024-02-10', 2025: '2025-01-29', 2026: '2026-02-17', 2033: '2033-01-31', 2050: '2050-01-23', 2100: '2100-02-09' };
  for (const [y, d] of Object.entries(cny)) {
    const r = ymdFromJdn(jdnFromLunar(Number(y), 1, 1));
    assert.equal(`${r.year}-${String(r.month).padStart(2, '0')}-${String(r.day).padStart(2, '0')}`, d, `${y} 春节`);
  }
});

test('闰月（含 2033 闰十一月）', () => {
  const leaps: Record<number, number> = { 1984: 10, 1987: 6, 1990: 5, 1995: 8, 1998: 5, 2001: 4, 2004: 2, 2006: 7, 2009: 5, 2012: 4, 2014: 9, 2017: 6, 2020: 4, 2023: 2, 2025: 6, 2028: 5, 2031: 3, 2033: 11 };
  for (const [y, m] of Object.entries(leaps)) assert.equal(leapMonthOf(Number(y)), m, `${y}`);
  assert.equal(leapMonthOf(2024), 0);
});

test('公历农历互转往返一致', () => {
  for (let jdn = jdnFromYmd(1950, 1, 1); jdn < jdnFromYmd(2060, 1, 1); jdn += 97) {
    const l = lunarFromJdn(jdn);
    assert.equal(jdnFromLunar(l.year, l.month, l.day, l.leap), jdn);
  }
  assert.equal(lunarFromJdn(jdnFromYmd(2024, 9, 17)).text, '甲辰年八月十五');
});

test('日柱干支', () => {
  assert.equal(ganzhiName(dayGanzhiIndex(jdnFromYmd(2000, 1, 1))), '戊午');
  assert.equal(ganzhiName(dayGanzhiIndex(jdnFromYmd(2024, 2, 10))), '甲辰');
  assert.equal(ganzhiName(dayGanzhiIndex(jdnFromYmd(1949, 10, 1))), '甲子');
});

test('八字排盘：四柱、立春边界、子时、夏令时、真太阳时', () => {
  const c = computeBazi({ year: 1990, month: 1, day: 1, hour: 12, minute: 0, gender: 'male' });
  assert.deepEqual(c.pillars.map((p) => p.name), ['己巳', '丙子', '丙寅', '甲午']);
  assert.equal(c.pillars[0].nayin, '大林木');
  assert.equal(c.pillars[0].stemTenGod, '伤官');
  assert.equal(c.qiyun.forward, false); // 阴年男命逆排
  assert.equal(c.dayun[0].name, '乙亥');
  // 立春 2000-02-04 20:40
  const before = computeBazi({ year: 2000, month: 2, day: 4, hour: 20, minute: 38, gender: 'male' });
  const after = computeBazi({ year: 2000, month: 2, day: 4, hour: 20, minute: 43, gender: 'male' });
  assert.equal(before.pillars[0].name, '己卯');
  assert.equal(after.pillars[0].name, '庚辰');
  assert.equal(after.pillars[1].name, '戊寅');
  // 23:30 晚子时：默认换日；split 规则日柱不换、时干按次日
  const z1 = computeBazi({ year: 2024, month: 3, day: 1, hour: 23, minute: 30, gender: 'female' });
  const z2 = computeBazi({ year: 2024, month: 3, day: 1, hour: 23, minute: 30, gender: 'female', ziRule: 'split' });
  const d0 = ganzhiName(dayGanzhiIndex(jdnFromYmd(2024, 3, 1)));
  const d1 = ganzhiName(dayGanzhiIndex(jdnFromYmd(2024, 3, 2)));
  assert.equal(z1.pillars[2].name, d1);
  assert.equal(z2.pillars[2].name, d0);
  assert.equal(z1.pillars[3].name, z2.pillars[3].name);
  // 1988 年中国夏令时：12:00 钟表时 = 11:00 标准时
  const dst = computeBazi({ year: 1988, month: 6, day: 1, hour: 12, minute: 0, gender: 'male', timezone: 'Asia/Shanghai' });
  assert.equal(dst.solar.zoneOffset, 540);
  // 真太阳时：乌鲁木齐经度 87.6°E，北京时间 12:00 约为真太阳时 9:50 左右
  const ts = computeBazi({ year: 2024, month: 6, day: 1, hour: 12, minute: 0, gender: 'male', longitude: 87.6 });
  assert.ok(ts.trueSolar && ts.trueSolar.text.startsWith('2024-06-01 09:'));
  assert.equal(ts.pillars[3].branchName, '巳');
  // 香港时区与农历输入
  const lunar = computeBazi({ calendar: 'lunar', year: 2024, month: 8, day: 15, hour: 8, gender: 'female', timezone: 'Asia/Hong_Kong' });
  assert.equal(lunar.solar.text.slice(0, 10), '2024-09-17');
  // 时辰不详
  const nh = computeBazi({ year: 1995, month: 5, day: 5, gender: 'male', hourUnknown: true });
  assert.equal(nh.pillars.length, 3);
});

test('命局分析与流年', () => {
  const c = computeBazi({ year: 1985, month: 8, day: 20, hour: 9, minute: 30, gender: 'female', timezone: 'Asia/Singapore', longitude: 103.8 });
  const a = analyzeBazi(c);
  assert.equal(a.elements.reduce((s, e) => s + e.percent, 0) >= 98, true);
  assert.ok(['身强', '身弱', '中和', '从强', '从弱'].includes(a.strength.level));
  assert.ok(a.yongshen.yong.length >= 1);
  assert.equal(a.yongshen.methods.length, 3);
  const ln = liunian(c, a, 2026);
  assert.equal(ln.ganzhi, '丙午');
  assert.equal(lifeCurve(c, a, 80).length, 80);
  const ly = liuyue(c, a, 2026);
  assert.equal(ly.length, 12);
  assert.equal(ly[0].ganzhi, '庚寅');
  const df = dailyFortune(c, a, 2026, 12, 5);
  assert.ok(df.overall >= 20 && df.overall <= 98);
});

test('六十四卦与八宫世应', () => {
  const all = ALL_HEXAGRAMS();
  assert.equal(all.length, 64);
  assert.equal(new Set(all.map((h) => h.palace)).size, 8);
  assert.ok(all.every((h) => h.palace >= 0 && h.shi >= 1));
  const qian = hexagramByLines([1, 1, 1, 1, 1, 1]);
  assert.equal(qian.name, '乾'); assert.equal(qian.shi, 6); assert.equal(qian.ying, 3);
  const gou = hexagramByLines([0, 1, 1, 1, 1, 1]);
  assert.equal(gou.name, '姤'); assert.equal(gou.palaceOrder, '一世');
  const jin = hexagramByLines([0, 0, 0, 1, 0, 1]);
  assert.equal(jin.name, '晋'); assert.equal(jin.palaceOrder, '游魂'); assert.equal(jin.shi, 4);
  const dayou = hexagramByLines([1, 1, 1, 1, 0, 1]);
  assert.equal(dayou.name, '大有'); assert.equal(dayou.palaceOrder, '归魂');
});

test('六爻装卦', () => {
  const t = Date.parse('2026-12-05T10:00:00+08:00');
  const r = computeLiuyao({ values: [7, 8, 9, 7, 6, 7], timeMs: t, category: '财运', question: '年底投资是否顺利' });
  assert.equal(r.lines.length, 6);
  assert.deepEqual(r.movingPositions, [3, 5]);
  assert.ok(r.changed);
  assert.equal(r.lines.filter((l) => l.shi).length, 1);
  assert.equal(r.lines.filter((l) => l.ying).length, 1);
  assert.equal(r.yongshen.liuqin, '妻财');
  // 乾为天：子寅辰午申戌
  const q = computeLiuyao({ values: [7, 7, 7, 7, 7, 7], timeMs: t });
  assert.deepEqual(q.lines.map((l) => l.branch), ['子', '寅', '辰', '午', '申', '戌']);
  assert.deepEqual(q.lines.map((l) => l.liuqin), ['子孙', '妻财', '父母', '官鬼', '兄弟', '父母']);
  const coins = castCoins(() => 0.1);
  assert.deepEqual(coins, [9, 9, 9, 9, 9, 9]);
});

test('梅花易数', () => {
  const t = Date.parse('2026-12-05T10:00:00+08:00');
  const a = meihuaByNumbers(3, 5, t, '', false);
  assert.equal(a.main.fullName, '火风鼎');
  assert.equal(a.movingLine, 2);
  assert.ok(['大吉', '吉', '平', '小凶', '凶'].includes(a.verdict));
  const b = meihuaByTime(t);
  assert.equal(b.stages.length, 3);
});

test('黄历', () => {
  const a = almanac(2024, 2, 10);
  assert.equal(a.dayGz, '甲辰');
  assert.equal(a.lunarMonthDay, '正月初一');
  assert.ok(a.festivals.includes('春节'));
  assert.equal(a.hours.length, 12);
  assert.equal(a.yearGz, '甲辰');
  const b = almanac(2024, 2, 4);
  assert.equal(b.solarTerm, '立春');
  const days = selectDays('嫁娶', { y: 2026, m: 12, d: 1 }, 60, [6]);
  assert.ok(days.length > 0);
  assert.ok(days.every((d) => !d.reasons.some((r) => r.includes('冲'))));
});

test('起名与五格', () => {
  const w = wuge([7], [6, 15]); // 李 + 宇 德
  assert.equal(w.tian, 8); assert.equal(w.ren, 13); assert.equal(w.di, 21); assert.equal(w.zong, 28); assert.equal(w.wai, 16);
  const names = generateNames({ surname: '李', gender: 'male', yong: ['水'], xi: ['金'], ji: ['土'], limit: 20 });
  assert.equal(names.length, 20);
  assert.ok(names.every((n) => n.chars.every((c) => c.element !== '土')));
  assert.ok(names[0].score >= names[19].score);
  const ev = evaluateName('欧阳明', {});
  assert.equal(ev.surname, '欧阳');
  assert.throws(() => evaluateName({ surname: '张', given: 'ab' }), /汉字/);
  assert.ok(CHAR_DICT.length >= 150);
  assert.ok(Object.keys(SURNAME_STROKES).length >= 200);
});

test('合婚', () => {
  const a = computeBazi({ year: 1992, month: 3, day: 15, hour: 10, gender: 'male' });
  const b = computeBazi({ year: 1994, month: 7, day: 8, hour: 16, gender: 'female' });
  const r = hehun(a, analyzeBazi(a), b, analyzeBazi(b));
  assert.equal(r.items.length, 8);
  assert.equal(r.items.reduce((s, i) => s + i.max, 0), 100);
  assert.ok(r.total > 0 && r.total <= 100);
});

test('风水：二十四山、命卦、八宅、飞星', () => {
  assert.equal(mountainOf(0).name, '子');
  assert.equal(mountainOf(180).name, '午');
  assert.equal(mountainOf(45).name, '艮');
  assert.equal(mountainOf(352.6).name, '子');
  assert.equal(lifeGua(1990, 'male').gua, '坎'); // 1990 男命一白坎
  assert.equal(lifeGua(1990, 'female').gua, '艮'); // 1990 女命八白艮
  assert.equal(lifeGua(2000, 'male').gua, '离');
  const bz = bazhai(0, { gua: '坎' });
  assert.equal(bz.houseGua, '坎宅');
  assert.equal(bz.directions.find((d) => d.palace === '巽')!.star, '生气');
  assert.equal(periodOf(2026), 9); assert.equal(periodOf(2010), 8); assert.equal(periodOf(2044), 1);
  assert.equal(annualStar(2026), 1); assert.equal(annualStar(2024), 3);
  const fs = flyingStars(0, 8);
  assert.equal(fs.pattern, '双星到向'); // 八运子山午向
  const fs9 = flyingStars(180, 9, 2026);
  assert.equal(fs9.chart.find((c) => c.palace === '中')!.yun, 9);
  assert.equal(fs9.chart.find((c) => c.palace === '中')!.annual, 1);
});

test('相学规则与简繁转换', () => {
  const r = interpretFeatures('palm', { handShape: 'metal', lifeLine: 'long_deep', heartLine: 'between' });
  assert.equal(r.items.length, 3);
  const f = interpretFeatures('face', { faceShape: 'round' }, 28);
  assert.equal(f.liunian?.position, '印堂');
  assert.equal(toTraditional('黄历与农历，龙年运势'), '黃曆與農曆，龍年運勢');
  assert.equal(toTraditional('天干地支，后台设置'), '天干地支，後台設置');
});

test('紫微斗数：紫微定位表、主星完整、命身宫、四化、大限', async () => {
  const { computeZiwei, ziweiPosition, MAIN_STARS } = await import('../src/index');
  const B = (b: number) => '子丑寅卯辰巳午未申酉戌亥'[b];
  // 安紫微诀抽查：水二局初一丑、初二寅、初四卯；木三局初一辰；金四局初一亥；土五局初一午；火六局初一酉；三十日
  assert.equal(B(ziweiPosition(2, 1)), '丑'); assert.equal(B(ziweiPosition(2, 2)), '寅'); assert.equal(B(ziweiPosition(2, 4)), '卯');
  assert.equal(B(ziweiPosition(3, 1)), '辰'); assert.equal(B(ziweiPosition(4, 1)), '亥'); assert.equal(B(ziweiPosition(5, 1)), '午'); assert.equal(B(ziweiPosition(6, 1)), '酉');
  assert.equal(B(ziweiPosition(2, 30)), '辰'); assert.equal(B(ziweiPosition(6, 30)), '午'); assert.equal(B(ziweiPosition(6, 2)), '午'); assert.equal(B(ziweiPosition(6, 3)), '亥'); assert.equal(B(ziweiPosition(6, 7)), '戌');
  const z = computeZiwei({ calendar: 'lunar', year: 1990, month: 1, day: 15, hour: 0, minute: 30, gender: 'male' }, 2026);
  assert.equal(z.mingBranch, '寅'); // 正月子时命宫在寅
  assert.equal(z.shenBranch, '寅');
  const all = z.palaces.flatMap((p) => p.stars.filter((s) => s.type === '主星').map((s) => s.name));
  assert.deepEqual([...all].sort(), [...MAIN_STARS].sort());
  assert.equal(new Set(z.palaces.map((p) => p.name)).size, 12);
  assert.equal(z.palaces.find((p) => p.branchName === '寅')!.name, '命宫');
  assert.equal(z.palaces.find((p) => p.branchName === '丑')!.name, '兄弟');
  // 庚午年：太阳化禄
  assert.equal(z.yearGanzhi, '庚午');
  assert.equal(z.sihua[0].star, '太阳');
  const zwB = z.palaces.find((p) => p.stars.some((s) => s.name === '紫微'))!.branch;
  const tfB = z.palaces.find((p) => p.stars.some((s) => s.name === '天府'))!.branch;
  assert.equal((zwB + tfB) % 12, 4); // 紫微天府以寅申为轴对称
  assert.equal(z.palaces.find((p) => p.name === '命宫')!.daxian.from, z.juNumber);
  assert.throws(() => computeZiwei({ year: 1990, month: 1, day: 1, gender: 'male', hourUnknown: true }), /时辰/);
});

test('流月飞星、都天灸退、逐山水法、分金与安葬择日', async () => {
  const { annualFangwei, monthlyStars, shuifa, fenjin, mingCheck, burialYears, burialMonths, burialDays, WUJUE_DETAIL, ganzhiYearRange } = await import('../src/index');
  // 子午卯酉年正月八白入中，辰戌丑未年五黄入中，寅申巳亥年二黑入中，逐月逆退
  assert.equal(monthlyStars(2026)[0].center, 8);
  assert.equal(monthlyStars(2026)[1].center, 7);
  assert.equal(monthlyStars(2024)[0].center, 5);
  assert.equal(monthlyStars(2025)[0].center, 2);
  assert.equal(monthlyStars(2026)[0].wuhuang, '坤');
  assert.equal(monthlyStars(2026)[0].yuepo, '申');
  assert.deepEqual(ganzhiYearRange(2026), { start: '2026-02-04', end: '2027-02-03' });
  const a = annualFangwei(2026, 180);
  assert.deepEqual(a.dutian, ['戌', '亥']); // 丙辛年五虎遁：戊戌、己亥
  assert.equal(a.jiutui, '酉'); // 寅午戌年灸退在酉
  assert.equal(a.suide, '丙');
  assert.ok(a.dongtu.no.some((d) => d.startsWith('北')) && a.dongtu.ok.includes('东'));
  assert.equal(a.months.length, 12);
  // 午向，水出辛戌（火局）：向在帝旺 → 正旺向，左水倒右；来水卯在沐浴 → 收水不合
  const s = shuifa(180, '辛', '卯');
  assert.equal(s.ju, '火');
  assert.equal(s.xiang.name, '正旺向');
  assert.equal(s.flow.name, '左水倒右');
  assert.equal(s.rows.length, 24);
  assert.match(s.conclusion, /出煞合法.*收水不合/);
  // 未测水口时按最合的水口推算
  assert.match(shuifa(0).basedOn, /乙辰/);
  // 黄泉（《地理五诀》）：庚向坤水来为救贫、去为杀人；丁向相反
  const hqOf = (deg: number, exit?: string, from?: string) => shuifa(deg, exit, from).checks.map((c) => c.label);
  assert.ok(hqOf(255, undefined, '坤').includes('救贫黄泉'));
  assert.ok(hqOf(255, '坤').includes('杀人黄泉'));
  assert.ok(hqOf(195, '坤').includes('救贫黄泉'));
  assert.ok(hqOf(195, undefined, '坤').includes('杀人黄泉'));
  // 四库、四维水口的六种吉向
  const { xiangOf } = await import('../src/index');
  assert.deepEqual([['坤', '乙'], ['壬', '乙'], ['巽', '乙'], ['甲', '乙'], ['乙', '巽'], ['丁', '巽'], ['辛', '乾'], ['癸', '乾'], ['癸', '艮'], ['乙', '艮'], ['丁', '坤']].map(([x, w]) => xiangOf(x, w).name),
    ['正生向', '正旺向', '自生向', '自旺向', '正墓向', '正养向', '正墓向', '正养向', '正墓向', '正养向', '正墓向']);
  // 灸退可向不可坐：2026 年在酉
  assert.ok(annualFangwei(2026, 90).hits.some((h) => h.tone === '凶' && h.text.includes('灸退')));
  assert.ok(!annualFangwei(2026, 270).hits.some((h) => h.tone === '凶' && h.text.includes('灸退')));
  // 分金：坐子五个分金，丙子、庚子旺相；壬山借亥
  const fj = fenjin(180, 1940);
  assert.deepEqual(fj.slots.map((x) => x.ganzhi), ['甲子', '丙子', '戊子', '庚子', '壬子']);
  assert.deepEqual(fj.slots.filter((x) => x.good).map((x) => x.ganzhi), ['丙子', '庚子']);
  assert.equal(fj.recommend!.ganzhi, '庚子'); // 壁上土生白蜡金
  assert.deepEqual(fenjin(165).slots.map((x) => x.ganzhi), ['乙亥', '丁亥', '己亥', '辛亥', '癸亥']);
  const mc = mingCheck(180, 2026, 1940, [1972]);
  assert.ok(mc.people[1].items.some((i) => i.tone === '凶' && i.text.includes('冲'))); // 1972 属鼠，2026 午年冲
  const ys = burialYears(180, 2026, 3);
  assert.deepEqual(ys[0].bad, ['坐岁破', '坐三煞']);
  assert.equal(burialMonths(180, Date.UTC(2026, 11, 14)).length, 12);
  const bd = burialDays(180, { y: 2026, m: 12, d: 14 }, 120, [1940]);
  assert.ok(bd.days.every((d) => d.date >= '2027-02-04')); // 2026 干支年坐子犯岁破三煞，全部跳过
  assert.ok(bd.days.every((d) => d.dayGz[1] !== '午'));
  assert.deepEqual(Object.keys(WUJUE_DETAIL), ['龙', '穴', '砂', '水', '向']);
});

test('当年吉凶方位与坐向山水方位', async () => {
  const { annualFangwei, shanshui, DILI_WUJUE } = await import('../src/index');
  const a = annualFangwei(2026, 0); // 2026 丙午年：一白入中，五黄到离（南），二黑到乾；三煞在北（亥子丑），岁破在子
  assert.equal(a.ganzhi, '丙午');
  assert.equal(a.center, 1);
  assert.equal(a.palaces.find((p) => p.palace === '离')!.star, 5);
  assert.equal(a.palaces.find((p) => p.palace === '乾')!.star, 2);
  assert.equal(a.suipo, '子');
  assert.deepEqual([a.sansha.dir, a.sansha.jie, a.sansha.zai, a.sansha.sui], ['北', '亥', '子', '丑']);
  // 向子（0°）坐午：坐太岁、坐五黄
  assert.ok(a.hits.some((h) => h.text.includes('坐太岁')));
  assert.ok(a.hits.some((h) => h.text.includes('五黄到坐方')));
  // 坐子向午（180°）：坐犯岁破与三煞
  const b = annualFangwei(2026, 180);
  assert.ok(b.hits.some((h) => h.text.includes('岁破')) && b.hits.some((h) => h.text.includes('三煞')));
  // 午向：火局（水出辛戌）长生在寅，午为帝旺 → 宜出辛戌；水局中午为胎
  const s = shanshui(180);
  assert.equal(s.options.find((o) => o.ju === '火')!.stage, '帝旺');
  assert.equal(s.options.find((o) => o.ju === '水')!.stage, '胎');
  assert.ok(s.suggested.includes('辛戌'));
  assert.equal(s.positions.find((p) => p.key === 'qinglong')!.name, '卯'); // 向南时左手为东
  assert.equal(DILI_WUJUE.length, 5);
});

test('罗盘完整盘：八煞、双山五行、黄泉、穿山七十二龙', async () => {
  const { luopanRings, luopanReading, chuanShan72 } = await import('../src/index');
  const full = luopanRings(true);
  assert.equal(full.length, 13);
  for (let i = 1; i < full.length; i++) assert.equal(full[i].inner, full[i - 1].outer); // 各层首尾相接
  assert.equal(full[0].inner, 0.15); assert.equal(full.at(-1)!.outer, 1);
  assert.equal(luopanRings().length, 9); // 标准盘不变
  const l72 = chuanShan72();
  assert.equal(l72.length, 72);
  assert.equal(l72.filter((x) => !x.empty).length, 60); // 六十甲子各一次
  assert.equal(new Set(l72.filter((x) => !x.empty).map((x) => x.text)).size, 60);
  assert.deepEqual(l72.slice(0, 6).map((x) => x.text), ['壬', '甲子', '丙子', '戊子', '庚子', '壬子']); // 甲子起于壬山
  assert.deepEqual(l72.slice(6, 12).map((x) => x.text), ['癸', '乙丑', '丁丑', '己丑', '辛丑', '癸丑']);
  const ss = full.find((r) => r.key === 'shuangshan')!;
  assert.equal(ss.labels.find((l) => l.sub === '壬子')!.text, '水'); assert.equal(ss.labels.find((l) => l.sub === '艮寅')!.text, '火'); assert.equal(ss.labels.find((l) => l.sub === '乾亥')!.text, '木');
  const a = luopanReading(180); // 子山午向
  assert.equal(a.basha, '辰'); assert.equal(a.huangquan, ''); assert.equal(a.long72.text, '庚子'); assert.equal(a.long72.zhubao, true);
  assert.equal(luopanReading(0).basha, '亥'); // 坐午（离宫）忌亥
  assert.equal(luopanReading(165).huangquan, '巽'); // 丙向忌巽
  assert.equal(luopanReading(225).huangquan, '庚丁'); // 坤向忌庚丁
});

test('罗盘：盘面各层与读数（兼向、空亡、中针缝针、节气）', async () => {
  const { luopanRings, luopanReading } = await import('../src/index');
  const rings = luopanRings();
  assert.equal(rings.find((r) => r.key === 'di')!.labels.length, 24);
  assert.equal(rings.find((r) => r.key === 'xiantian')!.labels.find((l) => l.sub === '乾')!.angle, 180); // 先天乾南
  assert.equal(rings.find((r) => r.key === 'houtian')!.labels.find((l) => l.text === '离')!.sub, '9');
  assert.equal(rings.find((r) => r.key === 'yuan')!.labels[0].text, '天'); // 子为天元龙
  const a = luopanReading(180);
  assert.equal(a.text, '子山午向'); assert.equal(a.jieqi, '夏至'); assert.equal(a.kongwang, ''); assert.equal(a.houseGua, '坎宅');
  assert.equal(luopanReading(185).text, '子山午向兼癸丁');
  assert.equal(luopanReading(175).text, '子山午向兼壬丙');
  assert.equal(luopanReading(186.5).kongwang, '小空亡');
  assert.equal(luopanReading(201).kongwang, '大空亡');
  const b = luopanReading(0);
  assert.equal(b.facing.name, '子'); assert.equal(luopanReading(354).renPan.facing, '子'); assert.equal(luopanReading(6).tianPan.facing, '子');
  assert.equal(luopanReading(5).renPan.facing, '癸'); // 中针比正针逆转半格
  assert.equal(luopanReading(355).tianPan.facing, '壬'); // 缝针比正针顺转半格
  assert.equal(luopanReading(45).text, '坤山艮向');
});

test('出生时间按时段（时辰）排盘', async () => {
  const { computeBazi, computeZiwei, SHICHEN_OPTIONS } = await import('../src/index');
  assert.equal(SHICHEN_OPTIONS.length, 13);
  const a = computeBazi({ year: 1990, month: 1, day: 1, shichen: 6, gender: 'male' });
  assert.deepEqual(a.pillars.map((p) => p.name), ['己巳', '丙子', '丙寅', '甲午']);
  assert.equal(a.shichenLabel, '午时（11:00–13:00）');
  // 选了时辰就不再被真太阳时改变：乌鲁木齐经度下仍为午时
  const b = computeBazi({ year: 2024, month: 6, day: 1, shichen: 6, gender: 'male', longitude: 87.6 });
  assert.equal(b.pillars[3].branchName, '午');
  // 晚子时：默认换日；早子时：当日
  const late = computeBazi({ year: 2024, month: 3, day: 1, shichen: 12, gender: 'female' });
  const early = computeBazi({ year: 2024, month: 3, day: 2, shichen: 0, gender: 'female' });
  assert.equal(late.pillars[2].name, early.pillars[2].name);
  assert.equal(late.pillars[3].name, early.pillars[3].name);
  assert.equal(computeZiwei({ calendar: 'lunar', year: 1990, month: 1, day: 15, shichen: 0, gender: 'male' }, 2026).mingBranch, '寅');
});

test('性格分析：分维度、附依据', () => {
  const c = computeBazi({ calendar: 'solar', year: 1990, month: 1, day: 1, hour: 12, minute: 0, gender: 'male', timezone: 'Asia/Shanghai' });
  const p = analyzeBazi(c).personality;
  assert.ok(p.items.length >= 5);
  for (const k of ['daymaster', 'strength', 'tengod', 'work', 'relation']) assert.ok(p.items.some((i) => i.key === k), k);
  assert.ok(p.items.every((i) => i.text && i.basis));
  assert.ok(p.strengths.length >= 2 && p.cautions.length >= 1);
  assert.match(p.items.find((i) => i.key === 'relation')!.basis, /日支寅/);
  // 无时辰也能出性格（三柱）
  const c3 = computeBazi({ calendar: 'solar', year: 1990, month: 1, day: 1, hourUnknown: true, gender: 'female', timezone: 'Asia/Shanghai' });
  assert.ok(analyzeBazi(c3).personality.items.length >= 4);
});

test('六亲、健康、大运评分', () => {
  const c = computeBazi({ calendar: 'solar', year: 1990, month: 1, day: 1, hour: 12, minute: 0, gender: 'male', timezone: 'Asia/Shanghai' });
  const an = analyzeBazi(c);
  assert.deepEqual(an.liuqin.map((x) => x.key), ['parents', 'siblings', 'spouse', 'children']);
  assert.match(an.liuqin[2].palace, /日支寅/);
  assert.ok(an.health.all.length === 5 && an.health.disclaimer.includes('不构成医疗诊断'));
  assert.ok(an.health.focus.some((h) => h.element === '金' && h.level === '偏弱')); // 金仅 3%
  assert.equal(an.dayunScores.length, c.dayun.length);
  assert.ok(an.dayunScores.every((d) => d.overall >= 20 && d.overall <= 98 && ['顺遂期', '平稳期', '谨慎期'].includes(d.phase)));
  const f = analyzeBazi(computeBazi({ calendar: 'solar', year: 1990, month: 1, day: 1, hour: 12, minute: 0, gender: 'female', timezone: 'Asia/Shanghai' }));
  assert.match(f.liuqin[2].star, /官杀/);
});

test('六爻自动断卦：六冲六合、伏神、应期', () => {
  const t = Date.parse('2026-12-05T06:00:00Z');
  assert.ok(computeLiuyao({ values: [7, 7, 7, 7, 7, 7], timeMs: t, category: '财运' }).judgement.special.includes('六冲卦'));
  assert.ok(computeLiuyao({ values: [9, 8, 7, 6, 8, 7], timeMs: t, category: '财运' }).judgement.special.includes('六合卦')); // 山火贲
  const j = computeLiuyao({ values: [7, 8, 9, 6, 7, 8], timeMs: t, category: '财运' }).judgement; // 既济，妻财伏于三爻
  assert.ok(j.points.some((p) => p.title === '伏神'));
  assert.ok(j.points.some((p) => p.title === '忌神发动'));
  assert.ok(['吉', '小吉', '平', '偏忧', '凶'].includes(j.verdict) && j.yingqi.length > 0);
});

test('黄历：二十八宿、喜神财神、凶煞', () => {
  const a = almanac(2025, 1, 1);
  assert.equal(a.xiu.full, '参水猿');
  assert.deepEqual(a.directions, { xishen: '西北', caishen: '正东', fushen: '西南', yanggui: '正南', yingui: '东北' }); // 庚日
  assert.ok(a.xiongsha.includes('月破') && a.level === '不宜大事');
  const b = almanac(2026, 10, 17);
  assert.equal(b.xiu.name, '氐');
  assert.deepEqual(b.directions, { xishen: '东北', caishen: '东北', fushen: '正北', yanggui: '西南', yingui: '东北' }); // 甲日
  // 2026-10-18 至 10-26（乙至癸日）逐日核对福神、阳贵、阴贵
  const exp: [number, string, string, string][] = [[18, '西南', '西南', '正北'], [19, '西北', '正西', '西北'], [20, '东南', '西北', '正西'], [21, '东北', '东北', '西南'], [22, '正北', '正北', '西南'], [24, '西北', '东北', '正南'], [25, '东南', '正东', '东南'], [26, '东北', '东南', '正东']];
  for (const [d, f, yg, yn] of exp) { const x = almanac(2026, 10, d).directions; assert.deepEqual([x.fushen, x.yanggui, x.yingui], [f, yg, yn], `10-${d}`); }
  assert.ok(almanac(2027, 2, 3).xiongsha.includes('四绝')); // 立春前一日
});

test('紫微：流年、大限四化与小限、三方四正', () => {
  const z = computeZiwei({ calendar: 'solar', year: 1990, month: 1, day: 1, hour: 12, gender: 'male', timezone: 'Asia/Shanghai' }, 2026);
  assert.deepEqual(z.liunianSihua.map((s) => s.star), ['天同', '天机', '文昌', '廉贞']); // 丙年
  assert.deepEqual(z.daxianSihua!.map((s) => s.star), ['贪狼', '太阴', '右弼', '天机']); // 戊干大限
  assert.equal(z.xiaoxianBranch, '申');
  const ming = z.palaces.find((p) => p.name === '命宫')!;
  assert.equal(ming.sanfang.length, 4);
  assert.ok(ming.reading.includes('命宫'));
});

test('紫微进阶：杂曜、十二神、飞化、流月（期望值取自 iztro 独立排盘）', () => {
  const z = computeZiwei({ calendar: 'solar', year: 1990, month: 5, day: 17, shichen: 4, gender: 'male' }, 2026);
  const at = (b: string) => z.palaces.find((p) => p.branchName === b)!;
  const has = (b: string, names: string) => names.split(' ').forEach((n) => assert.ok(at(b).minor.includes(n), `${b} ${n}`));
  has('子', '天刑 天哭 天虚'); has('巳', '三台 天贵 破碎'); has('戌', '解神 龙池 台辅 旬空'); has('午', '封诰 天福 截空 天伤'); has('申', '孤辰 阴煞 天使'); has('亥', '天巫 天官 月德 旬空');
  assert.deepEqual(at('寅').shen, { changsheng: '长生', boshi: '飞廉', jiangqian: '指背', suiqian: '白虎' });
  assert.equal(z.months.length, 12);
  assert.equal(z.months[4].branch, 11); assert.equal(z.months[4].ganzhi, '甲午');
  assert.deepEqual(z.months[4].sihua, ['廉贞化禄', '破军化权', '武曲化科', '太阳化忌']);
  for (const p of z.palaces) { assert.equal(p.fly.length, 4); assert.equal(p.fly.filter((f) => f.endsWith('入本宫')).length, p.selfHua.length); }
});

test('紫微格局：昌曲夹命合《全书》注文，凶格都有应对并列入不利', () => {
  let chang = 0, bad = 0;
  for (let m = 1; m <= 12; m++) for (let h = 0; h < 12; h++) {
    const z = computeZiwei({ calendar: 'lunar', year: 1984 + (m % 10), month: m, day: 1 + h * 2, shichen: h, gender: 'male' }, 2026);
    const b = (s: string) => z.palaces.find((p) => p.stars.some((x) => x.name === s))!.branch;
    const ming = z.palaces.find((p) => p.name === '命宫')!.branch;
    // 「假若命在丑宫，文昌在寅，文曲在子是也」
    const jia = [1, 11].includes((b('文昌') - ming + 12) % 12) && (b('文昌') + b('文曲') - 2 * ming + 24) % 12 === 0;
    assert.equal(z.patterns.some((p) => p.name === '昌曲夹命'), jia);
    if (jia) chang++;
    const ins = ziweiInsight(z);
    for (const p of z.patterns.filter((x) => x.tone === 'bad')) {
      bad++;
      assert.ok(p.actions!.length >= 2);
      assert.ok(ins.bad.some((x) => x.aspect === `格局·${p.name}`) && ins.plan.some((x) => x.key === `geju:${p.name}`));
    }
  }
  assert.ok(chang > 0 && bad > 0);
});

test('风水建议与梅花类象、字库', () => {
  const f = flyingStars(0, 9, 2026);
  assert.ok(f.annualAlerts.some((x) => x.includes('五黄') && x.includes('离宫')));
  assert.ok(f.chart.every((c) => c.advice.tips.length >= 1));
  const m = meihuaByTime(Date.parse('2026-12-05T06:00:00Z'), '', 420);
  assert.ok(m.xiang.ti.people && m.yingqi.includes('先天数'));
  assert.ok(CHAR_DICT.length >= 260);
  assert.equal(new Set(CHAR_DICT.map((c) => c.char)).size, CHAR_DICT.length);
});

test('吉凶一览、推演过程、规避方案：好坏都列出，不利项都有方案', () => {
  const c = computeBazi({ calendar: 'solar', year: 1990, month: 1, day: 1, hour: 12, minute: 0, gender: 'male', timezone: 'Asia/Shanghai' });
  const an = analyzeBazi(c);
  const ins = baziInsight(c, an, liunian(c, an, 2026), liuyue(c, an, 2026));
  assert.ok(ins.good.length > 0 && ins.bad.length > 0, '八字应同时有有利与不利项');
  assert.deepEqual(ins.derivation.slice(0, 4).map((d) => d.step), ['排盘', '定日主', '五行力量', '旺衰']);
  assert.ok(ins.derivation.every((d) => d.result && d.basis !== undefined));
  assert.ok(ins.plan.length >= 3 && ins.plan.every((p) => p.actions.length >= 2 && p.why));
  assert.ok(ins.plan.some((p) => p.key === 'yongshen'));
  // 冲太岁的流年要给出太岁方案（1990 己巳年生，2031 辛亥年冲巳）
  const ins31 = baziInsight(c, an, liunian(c, an, 2031), liuyue(c, an, 2031));
  const ts = ins31.plan.find((p) => p.key === 'taisui');
  assert.ok(ts && ts.severity === '高' && ts.avoid!.length > 0);
  assert.ok(ins31.bad.some((b) => b.text.startsWith('冲太岁')), '计划中的风险必须同时出现在不利一栏');
  // 六爻：伏神作用神时，忌神、原神按伏神五行取（既济问财：用神午火伏，忌神水、原神木）
  const li = liuyaoInsight(computeLiuyao({ values: [7, 8, 9, 6, 7, 8], timeMs: Date.parse('2026-12-05T06:00:00Z'), category: '财运' }));
  const js = li.plan.find((p) => p.key === 'jishen')!;
  assert.match(js.why, /忌神水/);
  assert.match(js.actions[0], /子孙/);
  assert.ok(li.derivation.some((d) => d.step === '取用神') && li.derivation.at(-1)!.step === '结论');
  // 梅花、紫微
  const mh = meihuaInsight(meihuaByTime(Date.parse('2026-12-05T06:00:00Z'), '', 420));
  assert.ok(mh.derivation.some((d) => d.step === '体用生克') && mh.plan.length >= 1);
  const zi = ziweiInsight(computeZiwei({ calendar: 'solar', year: 1990, month: 1, day: 1, hour: 12, gender: 'male', timezone: 'Asia/Shanghai' }, 2026));
  assert.ok(zi.plan.some((p) => p.risk === '流年化忌入兄弟' && p.severity === '高'));
  assert.ok(zi.good.some((g) => g.aspect === '流年化禄'));
});

test('奇门遁甲：与公开排盘例逐宫一致（阴遁四局，旬首甲寅癸，庚申时）', () => {
  let c: any;
  for (let d = 0; d < 400 && !c; d++) for (const h of [15, 16]) {
    const x = computeQimen(Date.UTC(2026, 0, 1) + d * 86400000 + (h - 8) * 3600000);
    if (x.dun === '阴' && x.ju === 4 && x.ganzhi.hour === '庚申') { c = x; break; }
  }
  assert.ok(c);
  assert.equal(c.xunShou, '甲寅癸'); assert.equal(c.zhiFu, '天任'); assert.equal(c.zhiShi, '生门');
  const at = (n: number) => c.palaces.find((p: any) => p.palace === n);
  // 例：天任+癸→坤二，天冲+己→兑七，天辅+戊→乾六，天英+壬→坎一，天芮+庚→艮八，天柱+丁→震三，天心+丙→巽四，天蓬+辛→离九
  for (const [p, star, stem] of [[2, '天任', '癸'], [7, '天冲', '己'], [6, '天辅', '戊'], [1, '天英', '壬'], [8, '天芮', '庚'], [3, '天柱', '丁'], [4, '天心', '丙'], [9, '天蓬', '辛']] as const) {
    assert.equal(at(p).star, star); assert.equal(at(p).heaven, stem);
  }
  for (const [p, gate] of [[2, '生门'], [7, '伤门'], [6, '杜门'], [1, '景门']] as const) assert.equal(at(p).gate, gate);
  assert.equal(at(2).god, '值符'); assert.equal(at(9).god, '螣蛇'); // 阴遁八神逆排
  const adv = qimenAdvice(c, '求财');
  assert.ok(adv.usePalaces.some((p: any) => p.gate === '生门'));
  const ins = qimenInsight({ ...c, advice: adv });
  assert.ok(ins.derivation.some((d) => d.step === '定局') && ins.plan.length >= 1);
});

test('大六壬：手推课例（甲子日子将寅时 → 元首，三传戌申午）', () => {
  let c: any;
  for (let d = 0; d < 800 && !c; d++) {
    const x = computeLiuren(Date.UTC(2025, 0, 1) + d * 86400000 + (4 - 8) * 3600000);
    if (x.dayGz === '甲子' && x.yueJiang.branch === '子') c = x;
  }
  assert.ok(c);
  assert.deepEqual(c.ke.map((k: any) => k.upperName), ['子', '戌', '戌', '申']);
  assert.equal(c.method, '元首');
  assert.deepEqual(c.sanchuan.map((s: any) => s.branch), ['戌', '申', '午']);
  assert.deepEqual(c.sanchuan.map((s: any) => s.liuqin), ['妻财', '官鬼', '子孙']);
  assert.equal(c.guiren.branch, '未'); // 甲日夜贵在未
  // 月将与占时相同即伏吟，约占 1/12
  let fu = 0;
  for (let h = 0; h < 240; h++) if (computeLiuren(Date.UTC(2026, 0, 1) + h * 7200000).method === '伏吟') fu++;
  assert.ok(fu >= 15 && fu <= 25, String(fu));
  assert.ok(liurenInsight(c).derivation.some((d) => d.step === '发用'));
});

test('替卦、个人择日、公司起名、英文名、字库导入', () => {
  const xia = flyingStars(0, 9, 2026), ti = flyingStars(0, 9, 2026, true);
  assert.deepEqual([xia.starts.shan, xia.starts.xiang], [5, 4]);
  assert.deepEqual([ti.starts.shan, ti.starts.xiang], [1, 6]); // 子→贪狼一；巽→武曲六
  const days = selectDays('嫁娶', { y: 2027, m: 3, d: 1 }, 60, [], [{ name: '甲', branches: [6], fav: ['木'], ji: ['金'] }]);
  assert.ok(days.length > 0 && days.every((d) => !d.reasons.some((r) => r.includes('冲'))));
  assert.ok(days[0].hours.length > 0);
  const brands = generateBrandNames({ industry: '餐饮', ownerFav: ['木'], ownerJi: ['水'], count: 10 });
  assert.equal(brands.length, 10);
  assert.ok(brands.every((b) => b.shuli !== '凶' && !b.chars.some((c) => c.element === '水')));
  assert.equal(new Set(brands.map((b) => [...b.name].sort().join(''))).size, 10);
  const en = suggestEnglishNames({ pinyin: ['xin', 'yi'], gender: 'female', fav: ['木'] });
  assert.ok(en[0].reasons.length > 0 && en.every((n) => n.gender !== 'm'));
  const r = registerChars('琤|琤|13|金|cheng|1|f|玉声清越\n错|行');
  assert.equal(r.added, 1); assert.equal(r.errors.length, 1);
  resetCustomChars();
  assert.ok(!CHAR_DICT.some((c) => c.char === '琤'));
  const xi = xiangxueInsight(interpretFeatures('palm', { lifeLine: 'shallow', handShape: 'metal' }));
  assert.ok(xi.bad.length === 1 && xi.good.length === 1 && xi.plan[0].actions.length >= 2);
});
