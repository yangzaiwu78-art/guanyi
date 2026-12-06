// 实景罗盘的方向计算：把手机传感器读数换算成「摄像头所对方向」与「手机顶端方向」，并给出姿态（是否竖直、左右倾斜）。
// 网页用 W3C DeviceOrientation（绝对 alpha），安卓 App 用加速度计 + 磁力计（与 Android SensorManager.getRotationMatrix 同法）。
// 世界坐标：x 东、y 北、z 天。方位角自正北顺时针 0–360°。

export const wrap360 = (a: number) => ((a % 360) + 360) % 360;
/** a − b 的最短角差，范围 (−180, 180] */
export const angleDiff = (a: number, b: number) => {
  const d = wrap360(a - b);
  return d > 180 ? d - 360 : d;
};
/** 角度的指数平滑（跨 0° 不会跳变） */
export function smoothAngle(prev: number | null, next: number, k = 0.25) {
  if (prev === null || !Number.isFinite(prev)) return wrap360(next);
  return wrap360(prev + angleDiff(next, prev) * k);
}

export interface HeadingSample {
  /** 摄像头（手机背面）所对方位，手机竖拿时使用 */
  camera: number;
  /** 手机顶端所对方位，手机平放时使用 */
  top: number;
  /** 摄像头方向在水平面上的分量（0 = 正对地面或天空，1 = 水平） */
  camHorizontal: number;
  /** 摄像头仰角（度），正为朝上 */
  elevation: number;
  /** 竖拿时左右倾斜角（度），0 为端正 */
  roll: number;
  /** 磁场强度（微特斯拉），仅加速度计 + 磁力计方式提供 */
  field?: number;
}
const D = Math.PI / 180;
const deg = (r: number) => r / D;

/** W3C DeviceOrientation（alpha 为绝对方向）→ 方位与姿态 */
export function fromEuler(alpha: number, beta: number, gamma: number): HeadingSample {
  const cX = Math.cos(beta * D), sX = Math.sin(beta * D);
  const cY = Math.cos(gamma * D), sY = Math.sin(gamma * D);
  const cZ = Math.cos(alpha * D), sZ = Math.sin(alpha * D);
  // 设备 −z 轴（背面）在世界坐标中的方向
  const ce = -cZ * sY - sZ * sX * cY, cn = -sZ * sY + cZ * sX * cY, cu = -cX * cY;
  // 设备 y 轴（顶端）
  const te = -sZ * cX, tn = cZ * cX;
  // 屏幕平面内的重力方向：x 轴与 y 轴的竖直分量
  const xz = -cX * sY, yz = sX;
  return {
    camera: wrap360(deg(Math.atan2(ce, cn))), top: wrap360(deg(Math.atan2(te, tn))),
    camHorizontal: Math.hypot(ce, cn), elevation: deg(Math.asin(Math.max(-1, Math.min(1, cu)))), roll: deg(Math.atan2(xz, yz)),
  };
}

type V3 = { x: number; y: number; z: number };
/**
 * 加速度计（静止时为「向上」的反作用力，安卓坐标约定）+ 磁力计 → 方位与姿态。
 * iOS 的加速度计符号相反，调用前取反。
 */
export function fromAccelMag(a: V3, m: V3): HeadingSample | null {
  const an = Math.hypot(a.x, a.y, a.z);
  if (an < 0.1) return null;
  // H = E × A（指向东）
  let hx = m.y * a.z - m.z * a.y, hy = m.z * a.x - m.x * a.z, hz = m.x * a.y - m.y * a.x;
  const hn = Math.hypot(hx, hy, hz);
  if (hn < 0.1) return null; // 设备接近自由落体或靠近磁极
  hx /= hn; hy /= hn; hz /= hn;
  const ax = a.x / an, ay = a.y / an, az = a.z / an;
  // M = A × H（指向北）
  const mx = ay * hz - az * hy, my = az * hx - ax * hz, mz = ax * hy - ay * hx;
  return {
    camera: wrap360(deg(Math.atan2(-hz, -mz))), top: wrap360(deg(Math.atan2(hy, my))),
    camHorizontal: Math.hypot(hz, mz), elevation: deg(Math.asin(Math.max(-1, Math.min(1, -az)))), roll: deg(Math.atan2(ax, ay)),
    field: Math.hypot(m.x, m.y, m.z),
  };
}

/** 选用摄像头方向还是顶端方向：竖拿用摄像头，平放用顶端；中间带滞回，避免来回跳 */
export function pickHeading(s: HeadingSample, prevMode: 'camera' | 'top' = 'camera'): { mode: 'camera' | 'top'; heading: number } {
  const mode = s.camHorizontal > 0.6 ? 'camera' : s.camHorizontal < 0.4 ? 'top' : prevMode;
  return { mode, heading: mode === 'camera' ? s.camera : s.top };
}

/** 地磁强度正常范围（全球约 25–65 µT），超出时多半附近有金属、磁铁或电器 */
export const fieldOk = (f?: number) => f === undefined || (f >= 22 && f <= 72);

/** 拍摄方位相对坐向的位置：站在墓前（或门口）面朝向首时，前、后、左（青龙）、右（白虎） */
export function relativeRole(featureDeg: number, facingDeg: number) {
  const d = angleDiff(featureDeg, facingDeg); // 正为顺时针（右手边）
  const a = Math.abs(d);
  const role = a <= 22.5 ? '前方（向首）' : a >= 157.5 ? '后方（坐山）' : a >= 67.5 && a <= 112.5 ? (d < 0 ? '左侧（青龙）' : '右侧（白虎）')
    : a < 67.5 ? (d < 0 ? '左前方' : '右前方') : d < 0 ? '左后方' : '右后方';
  return { role, diff: Math.round(d * 10) / 10 };
}

/** 最近一段时间读数的圆周平均与摆动幅度：锁定时取平均，摆动小于 1° 视为稳定 */
export function headingStats(samples: number[]) {
  if (!samples.length) return { mean: NaN, spread: Infinity };
  let sx = 0, sy = 0;
  for (const h of samples) { sx += Math.sin((h * Math.PI) / 180); sy += Math.cos((h * Math.PI) / 180); }
  const mean = wrap360((Math.atan2(sx, sy) * 180) / Math.PI);
  const spread = Math.max(...samples.map((h) => Math.abs(angleDiff(h, mean))));
  return { mean: Math.round(mean * 10) / 10, spread: Math.round(spread * 10) / 10 };
}

/**
 * 陀螺仪 + 磁力计融合（互补滤波）：陀螺仪积分得到平滑、即时的转动，磁力计（或系统罗盘）慢慢把漂移拉回。
 * 磁场异常时降低磁力计权重，靠陀螺仪撑过干扰区。并自动校正陀螺仪方向符号（各平台坐标约定不一）。
 */
export class HeadingFusion {
  heading: number | null = null;
  gyroSign = 1;
  private lastGyro = 0;
  private gyroSinceMag = 0;
  private winMag: number | null = null;
  private winGyro = 0;
  private winN = 0;
  private signVotes = 0;
  /** 最近一次陀螺仪读数的时间（毫秒），用来判断陀螺仪是否在工作 */
  gyroAt = 0;
  constructor(public k = 0.04) {}
  /** omega：设备坐标下的角速度（弧度/秒）；up：设备坐标下「向上」的方向（加速度计静止读数，安卓约定）；t：毫秒 */
  gyro(omega: V3, up: V3, t: number) {
    const n = Math.hypot(up.x, up.y, up.z);
    if (!n) return;
    const dt = this.lastGyro ? Math.min(0.2, Math.max(0, (t - this.lastGyro) / 1000)) : 0;
    this.lastGyro = t; this.gyroAt = t;
    // 绕竖直轴的角速度：逆时针（俯视）为正 → 方位角减小
    const rate = (-(omega.x * up.x + omega.y * up.y + omega.z * up.z) / n) * (180 / Math.PI) * this.gyroSign;
    const d = rate * dt;
    this.gyroSinceMag += d;
    if (this.heading !== null) this.heading = wrap360(this.heading + d);
  }
  /** 磁力计 / 系统罗盘读数；trust 0–1（磁场异常时调低） */
  mag(h: number, trust = 1) {
    if (this.heading === null) { this.heading = wrap360(h); this.winMag = h; this.gyroSinceMag = 0; return this.heading; }
    // 陀螺仪方向符号自检：在一段明显的转动里，陀螺仪积分与磁力计变化应同向
    this.winGyro += this.gyroSinceMag; this.gyroSinceMag = 0; this.winN++;
    const dm = angleDiff(h, this.winMag ?? h);
    if (Math.abs(dm) > 12 && Math.abs(this.winGyro) > 6) {
      this.signVotes += Math.sign(dm) === Math.sign(this.winGyro) ? 1 : -1;
      this.signVotes = Math.max(-5, Math.min(5, this.signVotes));
      if (this.signVotes <= -3) { this.gyroSign *= -1; this.signVotes = 0; this.heading = wrap360(h); }
      this.winMag = h; this.winGyro = 0; this.winN = 0;
    } else if (this.winN > 150) { this.winMag = h; this.winGyro = 0; this.winN = 0; }
    const gyroLive = this.gyroAt > 0;
    const k = gyroLive ? this.k * trust : 0.35; // 没有陀螺仪时退化为普通平滑
    const diff = angleDiff(h, this.heading);
    // 偏差过大（如刚校准、长时间干扰后）直接跳到磁力计读数
    this.heading = Math.abs(diff) > 45 && trust >= 1 ? wrap360(h) : wrap360(this.heading + diff * k);
    return this.heading;
  }
}
