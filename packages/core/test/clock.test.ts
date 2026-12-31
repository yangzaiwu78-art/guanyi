// 手机上手写的钟点与日期：各种常见写法都要认得，写错要拦住
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseClock, validYmd } from '@yijing/client';
import { validateBirth } from '../src/domain';

test('手写钟点：常见写法与错误写法', () => {
  const ok: [string, number, number][] = [['8:30', 8, 30], ['08：30', 8, 30], ['0830', 8, 30], ['830', 8, 30], ['8', 8, 0], ['8点', 8, 0], ['8点半', 8, 30], ['8点05分', 8, 5], ['晚上8点', 20, 0], ['下午3:15', 15, 15], ['中午12点', 12, 0], ['中午1点', 13, 0], ['凌晨12点', 0, 0], ['0:05', 0, 5], ['23.59', 23, 59], ['8:30 pm', 20, 30], ['12:10 am', 0, 10]];
  for (const [s, h, m] of ok) assert.deepEqual(parseClock(s), [h, m], s);
  for (const s of ['', '25:00', '8:75', 'abc', '8:3:1', '12345']) assert.equal(parseClock(s), null, s);
});

test('不存在的出生日期和时间会被拦住', () => {
  assert.ok(validYmd(2024, 2, 29) && !validYmd(2023, 2, 29) && !validYmd(2023, 4, 31) && !validYmd(2023, 1.5, 1) && validYmd(2023, 2, 30, true));
  const b = { calendar: 'solar', year: 2023, month: 2, day: 28, hour: 8, minute: 30 };
  assert.equal(validateBirth(b).day, 28);
  assert.throws(() => validateBirth({ ...b, day: 30 }), /出生日期无效/);
  assert.throws(() => validateBirth({ ...b, minute: 75 }), /出生时间无效/);
});
