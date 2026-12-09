// 紫微十三维断语：按盘取段、署名、去除倪海厦原话
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeZiwei } from '@yijing/engine';
import { ZIWEI_TOPICS, ziweiTexts, ziweiTextBrief, ziweiWithInsight } from '@yijing/core';
import DATA from '../src/ziwei-texts.data';

const birth = (y: number, m: number, d: number, h: number, gender: 'male' | 'female') => computeZiwei({ calendar: 'solar', year: y, month: m, day: d, hour: h, minute: 0, gender, timezone: 'Asia/Shanghai' } as any, 2026);

test('十三维断语：每项都有总览、定调与核心论断，并带署名', () => {
  for (const [y, m, d, h, g] of [[1990, 1, 1, 0, 'male'], [1985, 6, 15, 14, 'female'], [2001, 11, 30, 22, 'male'], [1972, 3, 8, 6, 'female']] as const) {
    const r = ziweiTexts(birth(y, m, d, h, g));
    assert.equal(r.topics.length, ZIWEI_TOPICS.length);
    assert.match(r.source, /紫微斗数开源解读数据集 v4\.0.*Renhuai123\/ziwei-doushu.*王多鱼AI/);
    for (const t of r.topics) {
      const keys = t.sections.map((s) => s.key);
      for (const k of ['总览', '定调', '论断']) assert.ok(keys.includes(k), `${y}-${m}-${d} ${t.label} 缺少${k}`);
    }
  }
});

test('十三维断语：1990-01-01 子时男命与数据集原文一致', () => {
  const r = ziweiTexts(birth(1990, 1, 1, 0, 'male'));
  const ov = r.topics.find((t) => t.key === 'overview')!;
  assert.match(ov.sections.find((s) => s.key === '总览')!.lines[0], /^你是天生的守护者/);
  const love = r.topics.find((t) => t.key === 'love')!;
  assert.ok(love.sections.find((s) => s.key === '定调')!.lines.includes('适合晚婚，两人聚少离多，另一半脾气硬。'));
  assert.ok(love.sections.some((s) => s.key === '辅曜' && s.lines.some((l) => l.startsWith('武曲 + 地空'))));
});

test('十三维断语：不含倪海厦原话与集数时间码', () => {
  const texts: string[] = (DATA as any).texts;
  assert.ok(texts.length > 3000);
  for (const s of texts) {
    assert.doesNotMatch(s, /《天纪》|第\d+集|\d\d:\d\d:\d\d/, s.slice(0, 80));
    if (/倪/.test(s)) assert.doesNotMatch(s, /倪[^。；]{0,12}(说|讲|原话|明言)[：:]?「/, s.slice(0, 80));
  }
});

test('十三维断语：接口与 AI 上下文', () => {
  const z = birth(1985, 6, 15, 14, 'female');
  const w: any = ziweiWithInsight(z);
  assert.equal(w.texts.topics.length, 13);
  const brief = ziweiTextBrief(z);
  assert.equal(brief.length, 13);
  assert.ok(brief.every((b) => b.gist.length > 20));
});
