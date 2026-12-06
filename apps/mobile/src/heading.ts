// 手机方向：iOS 用系统罗盘（Core Location 已做倾斜补偿，竖拿时即摄像头方向）；
// 安卓用加速度计 + 磁力计自行换算（系统接口竖拿时会乱跳），并检测磁场干扰。
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { Accelerometer, Magnetometer } from 'expo-sensors';
import { fieldOk, fromAccelMag, headingStats, pickHeading, smoothAngle, wrap360 } from '@yijing/engine';

export interface DeviceHeading {
  heading: number | null;
  upright: boolean;
  roll: number;
  /** 0–3，3 最准（iOS 来自系统；安卓按磁场强度估计） */
  accuracy: number | null;
  interference: boolean;
  error: string;
  /** 最近 1.5 秒的平均方位（已含校准）与摆动幅度 */
  mean: number | null;
  spread: number | null;
}

export function useDeviceHeading(active: boolean, offset = 0): DeviceHeading {
  const [st, setSt] = useState<DeviceHeading>({ heading: null, upright: true, roll: 0, accuracy: null, interference: false, error: '', mean: null, spread: null });
  const off = useRef(offset); off.current = offset;
  useEffect(() => {
    if (!active) return;
    let dead = false, smooth: number | null = null, mode: 'camera' | 'top' = 'camera', last = 0;
    const subs: { remove: () => void }[] = [];
    const sign = Platform.OS === 'ios' ? -1 : 1; // iOS 加速度计符号与安卓相反
    let acc = { x: 0, y: 1, z: 0 };
    let hist: { t: number; h: number }[] = [];
    const stats = (raw: number) => {
      const now = Date.now();
      hist = [...hist.filter((x) => now - x.t < 1500), { t: now, h: raw }];
      if (hist.length < 5) return { mean: null, spread: null };
      const s = headingStats(hist.map((x) => x.h));
      return { mean: Math.round(wrap360(s.mean + off.current) * 10) / 10, spread: s.spread };
    };
    const push = (patch: Partial<DeviceHeading>) => {
      const now = Date.now();
      if (now - last < 60 && patch.heading !== undefined) return; // 约 16 帧/秒刷新界面
      last = now;
      if (!dead) setSt((s) => ({ ...s, ...patch }));
    };
    (async () => {
      try {
        Accelerometer.setUpdateInterval(60);
        subs.push(Accelerometer.addListener((a: any) => {
          acc = { x: a.x * sign, y: a.y * sign, z: a.z * sign };
          const n = Math.hypot(acc.x, acc.y, acc.z) || 1;
          const upright = Math.abs(acc.z / n) < 0.6;
          const k = acc.y < 0 ? -1 : 1; // 与整体符号无关：竖拿时取朝上的一端
          const roll = (Math.atan2(acc.x * k, acc.y * k) * 180) / Math.PI;
          if (Platform.OS === 'ios') push({ upright, roll });
        }));
        if (Platform.OS === 'ios') {
          const p = await Location.requestForegroundPermissionsAsync();
          if (!p.granted) throw new Error('需要定位权限才能读取罗盘（只用于方向，不记录位置）');
          subs.push(await Location.watchHeadingAsync((h: any) => {
            smooth = smoothAngle(smooth, h.magHeading, 0.35);
            push({ ...stats(h.magHeading), heading: Math.round(((smooth + off.current) % 360 + 360) % 360 * 10) / 10, accuracy: typeof h.accuracy === 'number' ? h.accuracy : null });
          }));
        } else {
          Magnetometer.setUpdateInterval(60);
          subs.push(Magnetometer.addListener((m: any) => {
            const s = fromAccelMag(acc, m);
            if (!s) return;
            const p = pickHeading(s, mode); mode = p.mode;
            smooth = smoothAngle(smooth, p.heading, 0.2);
            const bad = !fieldOk(s.field);
            push({ ...stats(p.heading), heading: Math.round(((smooth + off.current) % 360 + 360) % 360 * 10) / 10, upright: mode === 'camera', roll: s.roll, interference: bad, accuracy: bad ? 1 : 3 });
          }));
        }
      } catch (e) { if (!dead) setSt((s) => ({ ...s, error: (e as Error).message || '此设备无法读取罗盘' })); }
    })();
    return () => { dead = true; subs.forEach((x) => x.remove()); };
  }, [active]);
  return st;
}
