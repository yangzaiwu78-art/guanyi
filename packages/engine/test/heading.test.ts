// 实景罗盘方向计算
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { angleDiff, fromAccelMag, fromEuler, pickHeading, relativeRole, smoothAngle } from '../src/heading';

const near = (a: number, b: number, tol = 0.5) => assert.ok(Math.abs(angleDiff(a, b)) <= tol, `${a} ≠ ${b}`);
const D = Math.PI / 180;
// 世界（东、北、天）→ 设备坐标：给定设备三轴在世界中的方向
const toDevice = (w: number[], ax: number[][]) => ax.map((v) => v[0] * w[0] + v[1] * w[1] + v[2] * w[2]);
const FIELD = [0, 20, -40]; // 北半球：指北、向下

test('加速度计 + 磁力计：平放时取顶端方位，竖拿时取摄像头方位（0–359° 每 15° 验证）', () => {
  for (let h = 0; h < 360; h += 15) {
    const s = Math.sin(h * D), c = Math.cos(h * D);
    // 平放：x 轴指向 h+90，y 轴指向 h，z 轴朝天
    const flat = [[c, -s, 0], [s, c, 0], [0, 0, 1]];
    const r1 = fromAccelMag({ x: 0, y: 0, z: 1 }, Object.fromEntries(['x', 'y', 'z'].map((k, i) => [k, toDevice(FIELD, flat)[i]])) as any)!;
    near(r1.top, h);
    assert.ok(r1.camHorizontal < 0.05);
    assert.equal(pickHeading(r1).mode, 'top');
    // 竖拿（人像）：x 轴指向 h+90，y 轴朝天，z 轴指向 h+180（背面朝 h）
    const up = [[c, -s, 0], [0, 0, 1], [-s, -c, 0]];
    const r2 = fromAccelMag({ x: 0, y: 1, z: 0 }, Object.fromEntries(['x', 'y', 'z'].map((k, i) => [k, toDevice(FIELD, up)[i]])) as any)!;
    near(r2.camera, h);
    assert.ok(Math.abs(r2.roll) < 0.5 && Math.abs(r2.elevation) < 0.5);
    assert.equal(pickHeading(r2).mode, 'camera');
    assert.ok(Math.abs(r2.field! - Math.hypot(20, 40)) < 1e-6);
  }
});

test('W3C 方向事件：竖拿人像时 alpha=360−方位，平放时顶端方位=360−alpha', () => {
  for (let h = 0; h < 360; h += 30) {
    const up = fromEuler((360 - h) % 360, 90, 0);
    near(up.camera, h);
    assert.ok(up.camHorizontal > 0.99 && Math.abs(up.roll) < 0.5);
    const flat = fromEuler((360 - h) % 360, 0, 0);
    near(flat.top, h);
    assert.ok(flat.camHorizontal < 0.01 && flat.elevation < -89);
  }
  // 竖拿并向右侧倾 10°：倾斜角约 10°
  const tilt = fromEuler(0, 80, 10);
  assert.ok(Math.abs(tilt.roll) > 1);
});

test('角度平滑跨越 0°、相对坐向的方位', () => {
  near(smoothAngle(359, 1, 0.5), 0);
  near(smoothAngle(10, 350, 0.5), 0);
  assert.equal(relativeRole(180, 180).role, '前方（向首）');
  assert.equal(relativeRole(0, 180).role, '后方（坐山）');
  assert.equal(relativeRole(90, 180).role, '左侧（青龙）'); // 面朝南，左手为东
  assert.equal(relativeRole(270, 180).role, '右侧（白虎）');
  assert.equal(relativeRole(135, 180).role, '左前方');
});

test('读数平均与摆动：跨 0° 也正确', async () => {
  const { headingStats } = await import('../src/heading');
  const s = headingStats([359.5, 0.5, 359.8, 0.2]);
  assert.ok(Math.abs(angleDiff(s.mean, 0)) < 0.2 && s.spread <= 0.6);
  assert.ok(headingStats([10, 14, 6]).spread >= 4);
});
