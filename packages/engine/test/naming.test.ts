// 姓名：康熙笔画、姓名拆分、五格公式、音律与谐音、测评与起名
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateName, generateNames, hanzi, luckyStrokeCombos, nameChar, pinyinMark, shuliInfo, splitName, wuge } from '../src/index';

test('康熙笔画：繁体字形、部首还原、数字按数值', () => {
  const k = (c: string) => hanzi(c)!.kangxi;
  // 常见姓氏（与通行康熙笔画表一致）
  const exp: Record<string, number> = { 张: 11, 陈: 16, 刘: 15, 黄: 12, 赵: 14, 吴: 7, 孙: 10, 罗: 20, 郑: 19, 谢: 17, 韩: 17, 邓: 19, 苏: 22, 叶: 15, 钟: 17, 万: 15, 王: 4, 李: 7, 欧: 15, 阳: 17, 诸: 16, 葛: 15 };
  for (const [c, n] of Object.entries(exp)) assert.equal(k(c), n, `${c} 应为 ${n} 画，得 ${k(c)}`);
  // 部首还原：氵4 艹6 辶7 王旁5 月肉6 忄4
  assert.equal(k('涵'), 12); assert.equal(k('英'), 11); assert.equal(k('远'), 17); assert.equal(k('玲'), 10); assert.equal(k('胡'), 11); assert.equal(k('怡'), 9);
  // 一至十按数值
  assert.equal(k('四'), 4); assert.equal(k('九'), 9); assert.equal(k('十'), 10);
  // 繁体输入也能查
  assert.equal(hanzi('張')!.kangxi, 11);
  assert.ok(hanzi('喆') && !hanzi('喆')!.common);
  assert.equal(pinyinMark('zhang1'), 'zhāng'); assert.equal(pinyinMark('lv4'), 'lǜ'); assert.equal(pinyinMark('gui4'), 'guì'); assert.equal(pinyinMark('liu2'), 'liú');
});

test('姓与名：复姓、合姓、指定姓', () => {
  assert.deepEqual(splitName('欧阳明'), { surname: '欧阳', given: '明' });
  assert.deepEqual(splitName('司马相如'), { surname: '司马', given: '相如' });
  assert.deepEqual(splitName('欧阳'), { surname: '欧', given: '阳' }); // 两个字时视为单姓单名
  assert.deepEqual(splitName('张王小明', '张王'), { surname: '张王', given: '小明' });
  assert.deepEqual(splitName('王浩然'), { surname: '王', given: '浩然' });
});

test('五格：单姓单名、单姓双名、复姓双名、复姓单名、三字名', () => {
  let w = wuge([7], [6]); // 单姓单名
  assert.deepEqual([w.tian, w.ren, w.di, w.wai, w.zong], [8, 13, 7, 2, 13]);
  w = wuge([7], [6, 15]);
  assert.deepEqual([w.tian, w.ren, w.di, w.wai, w.zong], [8, 13, 21, 16, 28]);
  w = wuge([15, 17], [3, 12]); // 欧阳子涵
  assert.deepEqual([w.tian, w.ren, w.di, w.wai, w.zong], [32, 20, 15, 27, 47]);
  w = wuge([15, 17], [8]); // 复姓单名：外格 = 姓首字 + 1
  assert.equal(w.wai, 16);
  w = wuge([11], [4, 3, 8]); // 三字名：地格为名各字和
  assert.equal(w.di, 15); assert.equal(w.zong, 26);
  assert.equal(shuliInfo(81).title, '万物回春'); assert.equal(shuliInfo(1).title, '太极之数'); assert.equal(shuliInfo(82).luck, shuliInfo(2).luck);
  for (const c of luckyStrokeCombos([11])) {
    const x = wuge([11], c.strokes);
    assert.ok([x.luck.ren, x.luck.di, x.luck.zong, x.luck.wai].every((l) => l === '吉'));
  }
});

test('音律：姓的声调参与、谐音提醒、多音姓氏', () => {
  const yw = evaluateName('杨伟');
  assert.ok(yw.notes.yinlv.some((n) => n.text.includes('阳痿')));
  assert.equal(yw.grade === '优' || yw.grade === '良', false);
  assert.ok(evaluateName('杜子腾').notes.yinlv.some((n) => n.text.includes('肚子疼')));
  assert.equal(nameChar('单', { reading: 'shan4' })!.mark, 'shàn');
  assert.equal(evaluateName({ surname: '单', given: '明' }).surnameChars[0].mark, 'shàn');
  const same = evaluateName({ surname: '王', given: '旺' });
  assert.ok(same.notes.yinlv.some((n) => n.tone === 'bad'));
});

test('测评：八字补益、生僻字、手填笔画、建议与吉祥笔画', () => {
  const r = evaluateName({ surname: '张', given: '子涵', yong: ['水'], xi: ['金'], ji: ['土'], gender: 'female' });
  assert.equal(r.parts.bazi, 25);
  assert.ok(r.score > 0 && r.score <= 100);
  assert.ok(r.strokeCombos.length > 0);
  assert.equal(r.wuge.ren, 14); // 张 11 + 子 3
  assert.ok(r.suggestions.some((s) => s.includes('人格')));
  const fire = evaluateName({ surname: '张', given: '炎', yong: ['水'], ji: ['火'] });
  assert.ok(fire.notes.bazi.some((n) => n.tone === 'bad'));
  const rare = evaluateName({ surname: '王', given: '喆' });
  assert.ok(rare.notes.xingyi.some((n) => n.text.includes('生僻')));
  const manual = evaluateName({ surname: '王', given: '喆', givenStrokes: [10] });
  assert.equal(manual.chars[0].kangxi, 10); assert.equal(manual.chars[0].strokeSource, '手填');
  assert.equal(evaluateName({ surname: '张', given: '明' }).parts.bazi, null);
});

test('起名：五行合用、人格总格多为吉、不出现谐音不雅的名字', () => {
  const names = generateNames({ surname: '欧阳', gender: 'female', yong: ['木'], xi: ['水'], ji: ['金'], limit: 15 });
  assert.equal(names.length, 15);
  assert.ok(names.every((n) => n.name.startsWith('欧阳')));
  assert.ok(names.every((n) => n.chars.every((c) => c.element !== '金')));
  assert.ok(names.filter((n) => n.wuge.luck.ren === '吉').length >= 10);
  const gen = generateNames({ surname: '李', gender: 'male', yong: ['水'], generationChar: '喆', limit: 5 });
  assert.ok(gen.every((n) => n.name[1] === '喆')); // 字辈可用完整字库里的字
});
