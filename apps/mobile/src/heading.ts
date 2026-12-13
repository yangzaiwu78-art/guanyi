// 手机方向：罗盘读数（iOS 用系统罗盘，Core Location 已做倾斜补偿；安卓用加速度计 + 磁力计自行换算，系统接口竖拿时会乱跳）
// 再与陀螺仪融合（互补滤波）：转动跟手、读数稳定，短时磁场干扰也能撑住。并检测磁场干扰。
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { Accelerometer, Gyroscope, Magnetometer } from 'expo-sensors';
import { HeadingFusion, fieldOk, fromAccelMag, headingStats, pickHeading, wrap360 } from '@yijing/engine';

export interface DeviceHeading {
  heading: number | null;
  /** 竖拿（摄像头方向）还是平放（顶端方向） */
  upright: boolean;
  roll: number;
  /** 摄像头仰角（度） */
  elevation: number;
  /** 0–3，3 最准（iOS 来自系统；安卓按磁场强度估计） */
  accuracy: number | null;
  interference: boolean;
  error: string;
  /** 最近 1.5 秒的平均方位（已含校准）与摆动幅度 */
  mean: number | null;
  spread: number | null;
  sensors: { gyro: boolean; mag: boolean; accel: boolean };
}

export function useDeviceHeading(active: boolean, offset = 0): DeviceHeading {
  const [st, setSt] = useState<DeviceHeading>({ heading: null, upright: true, roll: 0, elevation: 0, accuracy: null, interference: false, error: '', mean: null, spread: null, sensors: { gyro: false, mag: false, accel: false } });
  const off = useRef(offset); off.current = offset;
  useEffect(() => {
    if (!active) return;
    let dead = false, mode: 'camera' | 'top' = 'camera', last = 0;
    const f = new HeadingFusion();
    const subs: { remove: () => void }[] = [];
    // 异步建立的订阅：若此时已关闭（dead），立即取消，避免每开关一次就残留一个系统罗盘监听
    const keep = (s: { remove: () => void }) => { if (dead) { try { s.remove(); } catch { /* 已失效 */ } } else subs.push(s); };
    const sign = Platform.OS === 'ios' ? -1 : 1; // iOS 加速度计符号与安卓相反
    let acc = { x: 0, y: 1, z: 0 }, up = { x: 0, y: 1, z: 0 };
    let pose = { upright: true, roll: 0, elevation: 0 }, accuracy: number | null = null, interference = false;
    const sensors = { gyro: false, mag: false, accel: false };
    let hist: { t: number; h: number }[] = [];
    const push = (force = false) => {
      const now = Date.now();
      if (!force && now - last < 60) return; // 约 16 帧/秒刷新界面
      last = now;
      if (dead || f.heading === null) return;
      hist = [...hist.filter((x) => now - x.t < 1500), { t: now, h: f.heading }];
      const s = hist.length >= 5 ? headingStats(hist.map((x) => x.h)) : null;
      setSt({
        heading: Math.round(wrap360(f.heading + off.current) * 10) / 10, ...pose, accuracy, interference, error: '',
        mean: s ? Math.round(wrap360(s.mean + off.current) * 10) / 10 : null, spread: s ? s.spread : null, sensors: { ...sensors },
      });
    };
    (async () => {
      try {
        Accelerometer.setUpdateInterval(40);
        subs.push(Accelerometer.addListener((a: any) => {
          sensors.accel = true;
          acc = { x: a.x * sign, y: a.y * sign, z: a.z * sign };
          up = { x: up.x * 0.8 + acc.x * 0.2, y: up.y * 0.8 + acc.y * 0.2, z: up.z * 0.8 + acc.z * 0.2 };
          const n = Math.hypot(up.x, up.y, up.z) || 1;
          const k = up.y < 0 ? -1 : 1; // 与整体符号无关：竖拿时取朝上的一端
          pose = { upright: Math.abs(up.z / n) < 0.6, roll: (Math.atan2(up.x * k, up.y * k) * 180) / Math.PI, elevation: (Math.asin(Math.max(-1, Math.min(1, -up.z / n))) * 180) / Math.PI };
        }));
        Gyroscope.setUpdateInterval(20);
        subs.push(Gyroscope.addListener((g: any) => {
          sensors.gyro = true;
          f.gyro({ x: g.x, y: g.y, z: g.z }, up, Date.now());
          push();
        }));
        if (Platform.OS === 'ios') {
          const p = await Location.requestForegroundPermissionsAsync();
          if (dead) return;
          if (!p.granted) throw new Error('需要定位权限才能读取罗盘（只用于方向，不记录位置）');
          keep(await Location.watchHeadingAsync((h: any) => {
            if (dead) return;
            sensors.mag = true;
            accuracy = typeof h.accuracy === 'number' ? h.accuracy : null;
            f.mag(h.magHeading, accuracy !== null && accuracy < 2 ? 0.4 : 1);
            push(); // 系统罗盘回调很频繁，与陀螺仪共用 60ms 限速，减少重绘
          }));
        } else {
          Magnetometer.setUpdateInterval(40);
          subs.push(Magnetometer.addListener((m: any) => {
            const s = fromAccelMag(acc, m);
            if (!s) return;
            sensors.mag = true;
            const p = pickHeading(s, mode); mode = p.mode;
            interference = !fieldOk(s.field);
            accuracy = interference ? 1 : 3;
            // 磁场异常时降低磁力计权重，主要靠陀螺仪
            f.mag(p.heading, interference ? 0.15 : 1);
            push();
          }));
        }
      } catch (e) { if (!dead) setSt((s) => ({ ...s, error: (e as Error).message || '此设备无法读取罗盘' })); }
    })();
    return () => { dead = true; subs.forEach((x) => { try { x.remove(); } catch { /* 已失效 */ } }); subs.length = 0; };
  }, [active]);
  return st;
}

/** 普通罗盘（平放）用：把融合后的方位写回页面的度数，并报告错误 */
export function useLiveCompass(live: boolean, set: (d: number) => void, onError: (m: string) => void) {
  const h = useDeviceHeading(live);
  const last = useRef(-999);
  useEffect(() => {
    if (!live || h.heading === null) return;
    if (Math.abs(((h.heading - last.current + 540) % 360) - 180) < 0.2) return;
    last.current = h.heading;
    set(h.heading);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, h.heading]);
  useEffect(() => { if (live && h.error) onError(h.error); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [live, h.error]);
  return h;
}

/** 传感器状态一句话：如「罗盘 + 陀螺仪融合 · 读数稳定 ±0.4°」 */
export function sensorLine(h: DeviceHeading, t: (s: string, v?: any) => string) {
  if (h.heading === null) return h.error ? t(h.error) : t('正在读取罗盘…');
  const parts = [h.sensors.mag ? t('罗盘') : '', h.sensors.gyro ? t('陀螺仪') : ''].filter(Boolean).join(' + ');
  return `${parts}${h.sensors.gyro ? t('融合') : ''}${h.spread !== null ? ` · ${h.spread <= 1 ? t('读数稳定 ±{d}°', { d: h.spread }) : t('晃动 ±{d}°，稳住再锁定', { d: Math.round(h.spread) })}` : ''}${h.interference ? ` · ${t('附近磁场异常')}` : ''}`;
}
