import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAIN_LIST, plainDaily, plainFor, plainShareText } from '../../client/src/plain';

const a = (kind: string, itemKey: string, label: string, value = '', basis = '') => ({ kind, refId: 'x', itemKey, label, value, basis }) as any;

test('大白话：词条不重复、三段都有内容', () => {
  assert.equal(new Set(PLAIN_LIST.map((e) => e.term)).size, PLAIN_LIST.length);
  for (const e of PLAIN_LIST) assert.ok(e.what && e.mean && e.todo, e.term);
});

test('大白话：各页面的结果项都能认出讲的是什么', () => {
  const cases: [any, string][] = [
    [a('compass', 'liunian', '2026年吉凶方位'), '当年吉凶方位'],
    [a('compass', 'liunian:三煞', '2026年三煞'), '三煞'],
    [a('compass', 'liunian:灸退', '2026年灸退'), '灸退'],
    [a('compass', 'liunian:离', '2026年南', '五黄廉贞，太岁'), '五黄'],
    [a('compass', 'liuyue:3', '2026年四月'), '流月'],
    [a('compass', 'fenjin', '坐子分金'), '分金'],
    [a('compass', 'zeri:2027-03-01', '2027-03-01安葬'), '安葬择日'],
    [a('compass', 'shuikou:辛戌', '水出辛戌（火局）'), '四大水口'],
    [a('compass', 'shanshui:baihu', '右手边'), '白虎'],
    [a('compass', 'wujue:龙', '地理五诀·龙'), '觅龙'],
    [a('yinzhai', 'shuifa:杀人黄泉', '杀人黄泉'), '杀人黄泉'],
    [a('yinzhai', 'shuifa:all', '逐山水法'), '逐山水法'],
    [a('fengshui', 'pattern', '双星到向'), '双星到向'],
    [a('fengshui', 'bazhai:乾', '西北绝命'), '绝命'],
    [a('bazi', 'strength', '日主旺衰：身弱', '身弱'), '身弱'],
    [a('bazi', 'yongshen', '喜用神'), '用神'],
    [a('bazi', 'pillar:day', '日柱'), '日柱'],
    [a('bazi', 'shensha:day:驿马', '驿马'), '驿马'],
    [a('bazi', 'dayun:甲子', '甲子大运'), '大运'],
    [a('liunian', 'liunian:2026', '2026年运势'), '流年'],
    [a('ziwei', 'palace:财帛', '财帛（甲子）', '武曲'), '财帛宫'],
    [a('ziwei', 'palace:命宫', '命宫（甲子）', '紫微'), '命宫'],
    [a('liuyao', 'line:3', '第3爻 妻财甲辰'), '爻'],
    [a('meihua', 'tiyong', '体用：用生体'), '体用'],
    [a('hehun', 'total', '婚配总评'), '合婚打分'],
  ];
  for (const [x, want] of cases) assert.equal(plainFor(x)?.main.term, want, x.itemKey);
  // 同名不同义：山形的贪狼不能弹出紫微星，紫微的七杀不能弹出八字十神
  assert.equal(plainFor(a('compass', 'wujue:龙:贪狼', '觅龙·贪狼'))!.main.term, '觅龙');
  assert.equal(plainFor(a('ziwei', 'term:七杀', '七杀'))!.main.term, '七杀星');
  assert.ok(!plainFor(a('liuyao', 'line:3', '第3爻', '青龙，阳爻'))!.related.includes('青龙'));
  assert.ok(plainFor(a('ziwei', 'palace:财帛', '财帛（甲子）', '武曲化忌'))!.related.includes('武曲'));
});

test('大白话：没有对应词条的术语不硬凑；分享默认不带个人结果', () => {
  assert.equal(plainFor(a('bazi', 'term:某某某', '某某某')), undefined);
  assert.equal(plainFor(a('book', 'para:1', '《某书》')), undefined);
  const p = plainFor(a('bazi', 'pillar:day', '日柱', '甲子，张三'))!;
  assert.ok(!plainShareText(p.main).includes('张三'));
  assert.ok(plainShareText(p.main, { label: '日柱', value: '甲子' }).includes('甲子'));
});

test('大白话：步骤、要点、规避方案先讲具体的事，占卜用神不混成八字用神', () => {
  const cases: [any, string][] = [
    [a('liuyao', 'yongshen', '用神官鬼'), '用神（占卜）'], [a('bazi', 'yongshen', '喜用神'), '用神'], [a('bazi', 'yongshen:扶抑', '扶抑法取用神'), '扶抑法'],
    [a('liuyao', 'judge:六冲卦', '六冲卦'), '六冲卦'], [a('liuyao', 'judge:忌神发动', '忌神发动'), '忌神发动'], [a('liuyao', 'plan:0', '规避方案：六冲卦，事易散、变化快'), '六冲卦'],
    [a('bazi', 'derive:旺衰', '推演·旺衰'), '日主旺衰'], [a('ziwei', 'plan:0', '规避方案：流年化忌入兄弟'), '化忌'], [a('ziwei', 'texts:career', '事业（官禄）'), '官禄宫'],
    [a('fengshui', 'plan:0', '规避方案：西北二五交加'), '二五交加'], [a('yinzhai', 'shuifa:黄泉', '黄泉', '丁向，水往坤方去，为救贫黄泉，主吉'), '救贫黄泉'],
    [a('hehun', 'zodiac', '生肖配对'), '生肖配对'], [a('xiangxue', 'faceShape', '脸型：圆脸（水形）'), '脸型'], [a('bazi', 'derive:结论', '推演·结论'), '推演'],
  ];
  for (const [x, want] of cases) assert.equal(plainFor(x)?.main.term, want, x.label);
  assert.match(plainDaily({ overall: 44, career: 49, wealth: 57, love: 56, health: 40 }), /费劲.*财运.*健康/);
  assert.doesNotMatch(plainDaily({ overall: 60, career: 60, wealth: 61, love: 62, health: 63 }), /弱/);
});
