// 网页端方向：系统罗盘（iOS webkitCompassHeading / 安卓绝对方向）+ 陀螺仪（devicemotion.rotationRate）融合。
// 平放时取手机顶端方向，竖拿时取摄像头方向；输出姿态、精度和各传感器是否在工作。
import { useEffect, useRef, useState } from 'react';
import { HeadingFusion, fromEuler, headingStats, pickHeading, wrap360 } from '@yijing/engine';

export interface WebHeading {
  state: 'wait' | 'on' | 'manual';
  heading: number | null;
  mode: 'camera' | 'top';
  roll: number; elevation: number;
  /** iOS 系统给出的方向误差（度），其他平台为 null */
  accuracy: number | null;
  sensors: { gyro: boolean; accel: boolean; compass: boolean };
  /** 最近 1.5 秒的平均方位与摆动幅度 */
  mean: number | null; spread: number | null;
}

let permission: 'granted' | 'denied' | 'unsupported' = 'granted';
export const sensorPermission = () => permission;
/** iOS 13+ 需要在点击事件里申请方向与运动传感器权限 */
export async function prepareSensors(): Promise<'granted' | 'denied' | 'unsupported'> {
  const DOE: any = (window as any).DeviceOrientationEvent, DME: any = (window as any).DeviceMotionEvent;
  if (!DOE) return (permission = 'unsupported');
  try {
    const a = typeof DOE.requestPermission === 'function' ? await DOE.requestPermission() : 'granted';
    const b = DME && typeof DME.requestPermission === 'function' ? await DME.requestPermission().catch(() => 'denied') : 'granted';
    permission = a === 'granted' ? 'granted' : 'denied';
    if (b !== 'granted' && permission === 'granted') permission = 'granted'; // 没有运动权限仍可用罗盘，只是没有陀螺仪融合
  } catch { permission = 'denied'; }
  return permission;
}

export function useWebHeading(active: boolean): WebHeading {
  const [st, setSt] = useState<WebHeading>({ state: 'wait', heading: null, mode: 'camera', roll: 0, elevation: 0, accuracy: null, sensors: { gyro: false, accel: false, compass: false }, mean: null, spread: null });
  const fusion = useRef(new HeadingFusion());
  useEffect(() => {
    if (!active) return;
    const f = (fusion.current = new HeadingFusion());
    let raf = 0, mode: 'camera' | 'top' = 'camera', got = false, gyro = false, accel = false;
    let pose = { roll: 0, elevation: 0 }, acc: number | null = null;
    let up = { x: 0, y: 1, z: 0 };
    let hist: { t: number; h: number }[] = [];
    const flush = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (f.heading === null) return;
        const now = performance.now();
        hist = [...hist.filter((x) => now - x.t < 1500), { t: now, h: f.heading }];
        const s = hist.length >= 5 ? headingStats(hist.map((x) => x.h)) : null;
        setSt({ state: 'on', heading: Math.round(f.heading * 10) / 10, mode, roll: pose.roll, elevation: pose.elevation, accuracy: acc, sensors: { gyro, accel, compass: got }, mean: s ? s.mean : null, spread: s ? s.spread : null });
      });
    };
    const onOri = (e: any) => {
      if (e.alpha === null && typeof e.webkitCompassHeading !== 'number') return;
      const s = fromEuler(e.alpha || 0, e.beta || 0, e.gamma || 0);
      let h: number;
      if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) {
        h = e.webkitCompassHeading; // iOS：系统已做倾斜补偿，竖拿时即摄像头方向
        mode = s.camHorizontal > 0.6 ? 'camera' : s.camHorizontal < 0.4 ? 'top' : mode;
      } else if (e.absolute || e.type === 'deviceorientationabsolute') {
        const p = pickHeading(s, mode); mode = p.mode; h = p.heading;
      } else return; // 只有相对方向，无法当罗盘
      if (mode === 'top') h += Number((screen as any).orientation?.angle ?? (window as any).orientation ?? 0);
      got = true;
      pose = { roll: s.roll, elevation: s.elevation };
      acc = typeof e.webkitCompassAccuracy === 'number' ? e.webkitCompassAccuracy : null;
      const trust = acc !== null && (acc < 0 || acc > 20) ? 0.4 : 1;
      f.mag(wrap360(h), trust);
      flush();
    };
    const onMotion = (e: DeviceMotionEvent) => {
      const g = e.accelerationIncludingGravity;
      if (g && g.x !== null && g.y !== null && g.z !== null) {
        accel = true;
        // 低通滤波得到重力方向（W3C 约定：平放朝上时 z≈+9.8）
        up = { x: up.x * 0.8 + (g.x || 0) * 0.2, y: up.y * 0.8 + (g.y || 0) * 0.2, z: up.z * 0.8 + (g.z || 0) * 0.2 };
      }
      const r = e.rotationRate;
      if (r && r.alpha !== null && r.beta !== null && r.gamma !== null) {
        gyro = true;
        const k = Math.PI / 180; // rotationRate 单位为度/秒：alpha 绕 z、beta 绕 x、gamma 绕 y
        f.gyro({ x: (r.beta || 0) * k, y: (r.gamma || 0) * k, z: (r.alpha || 0) * k }, up, e.timeStamp || performance.now());
        if (got) flush();
      }
    };
    addEventListener('deviceorientationabsolute', onOri);
    addEventListener('deviceorientation', onOri);
    addEventListener('devicemotion', onMotion);
    const timer = setTimeout(() => { if (!got) setSt((s) => ({ ...s, state: 'manual' })); }, 1500);
    return () => {
      cancelAnimationFrame(raf); clearTimeout(timer);
      removeEventListener('deviceorientationabsolute', onOri); removeEventListener('deviceorientation', onOri); removeEventListener('devicemotion', onMotion);
    };
  }, [active]);
  return st;
}
