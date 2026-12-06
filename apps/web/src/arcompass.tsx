// 实景罗盘：全屏摄像头画面 + 叠加二十四山刻度带与盘面，摄像头所对即为「向」。
// 支持锁定读数、校准偏差、拍照（照片上印坐向、度数、时间），给阴宅/阳宅方位照片用。
// 画面只在本机处理；照片只有在你点「识别」时才会上传。
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MOUNTAINS, deepTraditional, fromEuler, headingStats, luopanReading, pickHeading, relativeRole, smoothAngle, toTraditional, wrap360 } from '@yijing/engine';
import { useApp } from './lib';

export interface ArShot { dataUrl: string; deg: number; mountain: string; role?: string; takenAt: number }
export interface ArSlot { key: string; label: string; tip?: string; rel?: number | null }

let sensorPermission: 'granted' | 'denied' | 'unsupported' = 'granted';
/** iOS 需要在点击事件里申请方向传感器权限：打开实景罗盘的按钮先调用它 */
export async function prepareSensors(): Promise<'granted' | 'denied' | 'unsupported'> {
  const DOE: any = (window as any).DeviceOrientationEvent;
  if (!DOE) return (sensorPermission = 'unsupported');
  if (typeof DOE.requestPermission === 'function') {
    try { sensorPermission = (await DOE.requestPermission()) === 'granted' ? 'granted' : 'denied'; } catch { sensorPermission = 'denied'; }
    return sensorPermission;
  }
  return (sensorPermission = 'granted');
}

const OFFSET_KEY = 'arcOffset';
const readOffset = () => { try { return Number(localStorage.getItem(OFFSET_KEY)) || 0; } catch { return 0; } };

export function ArCompass({ onClose, onUse, onCapture, slot, facingRef, initial = 180, useLabel = '用作向首' }: {
  onClose: () => void; onUse?: (deg: number) => void; onCapture?: (s: ArShot) => void;
  slot?: ArSlot; facingRef?: number; initial?: number; useLabel?: string;
}) {
  const { t, lang, config } = useApp() as any;
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [cam, setCam] = useState<'loading' | 'on' | 'off'>('loading');
  const [sensor, setSensor] = useState<'wait' | 'on' | 'manual'>('wait');
  const [deg, setDeg] = useState(initial);
  const [pose, setPose] = useState({ roll: 0, elevation: 0, upright: true });
  const [acc, setAcc] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [offset, setOffset] = useState(readOffset);
  const [calib, setCalib] = useState(false);
  const [shot, setShot] = useState<ArShot | null>(null);
  const [msg, setMsg] = useState('');
  const [spread, setSpread] = useState<number | null>(null);
  const hist = useRef<{ t: number; h: number }[]>([]);
  const lockedRef = useRef(false); lockedRef.current = locked;
  const offsetRef = useRef(offset); offsetRef.current = offset;
  const shown = wrap360(deg);
  const [vw, setVw] = useState(() => window.innerWidth);
  useEffect(() => {
    const on = () => setVw(window.innerWidth);
    addEventListener('resize', on);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // 全屏时锁住背后页面的滚动
    return () => { removeEventListener('resize', on); document.body.style.overflow = prev; };
  }, []);

  // 摄像头
  useEffect(() => {
    let stream: MediaStream | null = null, dead = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error();
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (dead) { stream.getTracks().forEach((x) => x.stop()); return; }
        if (videoRef.current) videoRef.current.srcObject = stream;
        setCam('on');
      } catch { setCam('off'); }
    })();
    return () => { dead = true; stream?.getTracks().forEach((x) => x.stop()); };
  }, []);

  // 方向传感器：iOS 用 webkitCompassHeading（系统已做倾斜补偿），安卓用绝对 alpha 自行换算摄像头方向
  useEffect(() => {
    let raf = 0, smooth: number | null = null, mode: 'camera' | 'top' = 'camera', got = false;
    let pending: { h: number; roll: number; elevation: number; upright: boolean; acc: number | null } | null = null;
    const onOri = (e: any) => {
      if (e.alpha === null && typeof e.webkitCompassHeading !== 'number') return;
      const s = fromEuler(e.alpha || 0, e.beta || 0, e.gamma || 0);
      let h: number;
      if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) {
        h = e.webkitCompassHeading;
        mode = s.camHorizontal > 0.6 ? 'camera' : s.camHorizontal < 0.4 ? 'top' : mode;
      } else if (e.absolute || e.type === 'deviceorientationabsolute') {
        const p = pickHeading(s, mode); mode = p.mode; h = p.heading;
      } else return; // 只有相对方向，无法当罗盘
      if (mode === 'top') h += Number((screen as any).orientation?.angle ?? (window as any).orientation ?? 0);
      got = true;
      smooth = smoothAngle(smooth, h, 0.3);
      const now = performance.now();
      hist.current = [...hist.current.filter((x) => now - x.t < 1500), { t: now, h: wrap360(h) }];
      pending = { h: smooth, roll: s.roll, elevation: s.elevation, upright: mode === 'camera', acc: typeof e.webkitCompassAccuracy === 'number' ? e.webkitCompassAccuracy : null };
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0;
        if (!pending) return;
        setSensor('on');
        setPose({ roll: pending.roll, elevation: pending.elevation, upright: pending.upright });
        setAcc(pending.acc);
        if (hist.current.length >= 5) setSpread(headingStats(hist.current.map((x) => x.h)).spread);
        if (!lockedRef.current) setDeg(Math.round(wrap360(pending.h + offsetRef.current) * 10) / 10);
      });
    };
    addEventListener('deviceorientationabsolute', onOri);
    addEventListener('deviceorientation', onOri);
    const timer = setTimeout(() => { if (!got) setSensor('manual'); }, 1500);
    return () => { cancelAnimationFrame(raf); clearTimeout(timer); removeEventListener('deviceorientationabsolute', onOri); removeEventListener('deviceorientation', onOri); };
  }, []);

  useEffect(() => { try { localStorage.setItem(OFFSET_KEY, String(offset)); } catch { /* 忽略 */ } }, [offset]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (sensor !== 'on' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) setDeg((d) => wrap360(d + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.1 : 1)));
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose, sensor]);

  const r0 = luopanReading(shown);
  const r = lang === 'zh-Hant' ? deepTraditional(r0) : r0;
  const rel = facingRef !== undefined ? relativeRole(shown, facingRef) : undefined;
  const slotOff = slot?.rel !== undefined && slot.rel !== null && facingRef !== undefined ? Math.abs(((shown - (facingRef + slot.rel)) % 360 + 540) % 360 - 180) : 0;

  // 刻度带拖动（没有方向传感器时手动对准）
  const drag = useRef<{ x: number; d: number } | null>(null);
  const tapeDown = (e: React.PointerEvent) => { if (sensor === 'on' && !locked) return; (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, d: shown }; };
  const tapeMove = (e: React.PointerEvent) => { if (!drag.current) return; const w = (e.currentTarget as Element).getBoundingClientRect().width; const span = Math.max(40, Math.min(90, w / 16)); setDeg(Math.round(wrap360(drag.current.d - ((e.clientX - drag.current.x) / w) * span * 2) * 10) / 10); };

  const capture = () => {
    const v = videoRef.current, box = boxRef.current;
    if (!v || !box || !v.videoWidth) { setMsg(t('摄像头还没有画面，无法拍照')); return; }
    const vw = v.videoWidth, vh = v.videoHeight, aspect = box.clientWidth / box.clientHeight;
    let sw = vw, sh = vw / aspect;
    if (sh > vh) { sh = vh; sw = vh * aspect; }
    const sx = (vw - sw) / 2, sy = (vh - sh) / 2;
    const scale = Math.min(1, 1600 / Math.max(sw, sh));
    const W = Math.round(sw * scale), H = Math.round(sh * scale);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    g.drawImage(v, sx, sy, sw, sh, 0, 0, W, H);
    drawTape(g, W, Math.round(H * 0.075), shown, names);
    // 准星
    g.strokeStyle = 'rgba(230,60,50,.85)'; g.lineWidth = Math.max(2, W / 400);
    g.beginPath(); g.moveTo(W / 2, H * 0.075); g.lineTo(W / 2, H * 0.8); g.stroke();
    g.beginPath(); g.arc(W / 2, H / 2, W * 0.035, 0, Math.PI * 2); g.stroke();
    // 底部读数（按宽度自动缩小字号，竖拍也放得下）
    const when = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const lines: { text: string; size: number; color: string; bold?: boolean }[] = [
      { text: `${t('向')}${r.facing.name} ${shown.toFixed(1)}°　${t('坐')}${r.sitting.name}`, size: 0.062, color: '#fff', bold: true },
      ...(r.jian || r.kongwang ? [{ text: `${r.text}${r.warning ? `　${t(r.warning)}` : ''}`, size: 0.034, color: '#ffd166' }] : []),
      ...(slot || rel ? [{ text: [slot ? t(slot.label) : '', rel ? t(rel.role) : ''].filter(Boolean).join('　'), size: 0.036, color: 'rgba(255,255,255,.92)' }] : []),
      { text: `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())} ${pad(when.getHours())}:${pad(when.getMinutes())}　${config?.branding?.appName || '观易'} ${t('实景罗盘')}${offset ? `（${t('校准')} ${offset > 0 ? '+' : ''}${offset}°）` : ''}`, size: 0.03, color: 'rgba(255,255,255,.75)' },
    ];
    const base = Math.min(W, H * 0.75);
    const fit = (l: (typeof lines)[number]) => {
      let fs = Math.round(base * l.size);
      g.font = `${l.bold ? '600 ' : ''}${fs}px "Noto Serif SC","Songti SC",serif`;
      while (fs > 10 && g.measureText(l.text).width > W * 0.92) { fs -= 1; g.font = `${l.bold ? '600 ' : ''}${fs}px "Noto Serif SC","Songti SC",serif`; }
      return fs;
    };
    const sizes = lines.map(fit);
    const bh = sizes.reduce((a, b) => a + b * 1.45, 0) + base * 0.04;
    g.fillStyle = 'rgba(10,14,18,.62)'; g.fillRect(0, H - bh, W, bh);
    g.textBaseline = 'top';
    let y = H - bh + base * 0.02;
    lines.forEach((l, i) => { g.font = `${l.bold ? '600 ' : ''}${sizes[i]}px "Noto Serif SC","Songti SC",serif`; g.fillStyle = l.color; g.fillText(l.text, W * 0.04, y); y += sizes[i] * 1.45; });
    const s: ArShot = { dataUrl: c.toDataURL('image/jpeg', 0.86), deg: shown, mountain: r0.facing.name, role: rel?.role, takenAt: Date.now() };
    setShot(s);
  };

  const status: string[] = [];
  if (sensor === 'manual') status.push(!window.isSecureContext ? t('当前不是 HTTPS 访问，浏览器不允许读取方向传感器和摄像头；请用 https 网址打开，或左右拖动刻度带手动对准')
    : sensorPermission === 'denied' ? t('没有获得方向传感器权限：请在 Safari 设置里允许「运动与方向访问」后重新打开，或左右拖动刻度带手动对准')
    : t('此设备没有方向传感器：左右拖动刻度带手动对准'));
  else if (sensor === 'on' && !pose.upright) status.push(t('请把手机竖起来，摄像头对准要测的方向'));
  else if (sensor === 'on' && Math.abs(pose.roll) > 8) status.push(t('手机左右倾斜 {d}°，扶正后读数更准', { d: Math.round(Math.abs(pose.roll)) }));
  if (acc !== null && (acc < 0 || acc > 15)) status.push(t('方向精度偏低（±{d}°）：远离金属和电器，把手机在空中画 8 字校准', { d: acc < 0 ? '?' : Math.round(acc) }));
  if (slot && slotOff > 45) status.push(t('当前方向与「{s}」相差 {d}°，请确认对准的方位', { s: t(slot.label), d: Math.round(slotOff) }));

  const names = useMemo(() => MOUNTAINS.map((m) => (lang === 'zh-Hant' ? toTraditional(m) : m)), [lang]);
  const ring = names.map((m, i) => ({ m, a: i * 15 }));
  // 挂到 body 下：避免被页面里的层叠上下文盖住
  return createPortal(
    <div className="arc" role="dialog" aria-modal="true" aria-label={t('实景罗盘')} ref={boxRef}>
      <video ref={videoRef} className="arc-video" autoPlay playsInline muted />
      {cam === 'off' && <p className="arc-nocam">{t('无法打开摄像头：请在浏览器或系统设置里允许使用摄像头，或改用手机 App。')}</p>}
      <svg className="arc-tape" viewBox={`0 0 ${vw} 64`} onPointerDown={tapeDown} onPointerMove={tapeMove} onPointerUp={() => { drag.current = null; }} aria-hidden="true">
        <Tape deg={shown} names={names} w={vw} />
      </svg>
      <div className="arc-reticle" aria-hidden="true">
        <svg viewBox="-200 -200 400 400">
          <g transform={`rotate(${-shown})`}>
            <circle r={170} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth={1.2} />
            <circle r={138} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth={1} />
            {ring.map(({ m, a }) => {
              const rad = ((a - 90) * Math.PI) / 180, x = Math.cos(rad) * 154, y = Math.sin(rad) * 154;
              const on = m === r.facing.name, back = m === r.sitting.name;
              return <text key={a} x={x} y={y} transform={`rotate(${a} ${x} ${y})`} textAnchor="middle" dy={6} fontSize={on || back ? 19 : 15} fontWeight={on || back ? 700 : 500} fill={on ? '#ff6b5e' : back ? '#9fd3e0' : '#fff'} className="arc-shan">{m}</text>;
            })}
            {Array.from({ length: 24 }, (_, i) => { const a = i * 15 + 7.5, rad = ((a - 90) * Math.PI) / 180; return <line key={i} x1={Math.cos(rad) * 138} y1={Math.sin(rad) * 138} x2={Math.cos(rad) * 170} y2={Math.sin(rad) * 170} stroke="rgba(255,255,255,.45)" />; })}
          </g>
          {/* 水平仪：随左右倾斜转动 */}
          <g transform={`rotate(${-pose.roll})`}>
            <line x1={-120} x2={-40} y1={0} y2={0} stroke={Math.abs(pose.roll) < 3 ? '#7be08f' : '#ffd166'} strokeWidth={2.5} />
            <line x1={40} x2={120} y1={0} y2={0} stroke={Math.abs(pose.roll) < 3 ? '#7be08f' : '#ffd166'} strokeWidth={2.5} />
          </g>
          <line x1={0} x2={0} y1={-200} y2={200} stroke="rgba(230,60,50,.85)" strokeWidth={1.6} />
          <circle r={14} fill="none" stroke="rgba(230,60,50,.9)" strokeWidth={2} />
        </svg>
      </div>

      <div className="arc-panel">
        {slot && <p className="arc-slot">{t('正在拍')}：<b>{t(slot.label)}</b>{slot.tip ? <span>　{t(slot.tip)}</span> : null}</p>}
        <div className="arc-read">
          <div><span className="arc-k">{t('向')}</span><b className="arc-big">{r.facing.name}</b><span className="arc-deg">{shown.toFixed(1)}°</span></div>
          <div><span className="arc-k">{t('坐')}</span><b className="arc-mid">{r.sitting.name}</b></div>
          <div className="arc-meta">{t(r.facing.direction)} · {r.facing.palace}{t('宫')} · {r.facing.yuan}{t('龙')}{rel ? ` · ${t(rel.role)}` : ''}
            {locked ? <span className="arc-chip">{t('已锁定')}</span> : sensor === 'on' && spread !== null ? <span className={`arc-chip ${spread <= 1 ? 'ok' : ''}`}>{spread <= 1 ? t('读数稳定 ±{d}°', { d: spread }) : t('晃动 ±{d}°，稳住再锁定', { d: Math.round(spread) })}</span> : null}</div>
        </div>
        {r.warning && <p className={`arc-warn ${r.kongwang ? 'bad' : ''}`}>{t(r.warning)}</p>}
        {status.map((s) => <p key={s} className="arc-status">{s}</p>)}
        {msg && <p className="arc-status">{msg}</p>}
        {(sensor !== 'on' || locked) && (
          <div className="arc-fine">
            {[-15, -1, -0.1, 0.1, 1, 15].map((s) => <button key={s} type="button" onClick={() => setDeg((d) => Math.round(wrap360(d + s) * 10) / 10)}>{s > 0 ? `+${s}` : s}°</button>)}
          </div>
        )}
        {calib && (
          <div className="arc-fine">
            <span>{t('校准偏差')} {offset > 0 ? '+' : ''}{offset}°</span>
            {[-1, -0.1, 0.1, 1].map((s) => <button key={s} type="button" onClick={() => setOffset((o) => Math.round((o + s) * 10) / 10)}>{s > 0 ? `+${s}` : s}</button>)}
            <button type="button" onClick={() => setOffset(0)}>{t('归零')}</button>
            <span className="arc-hint">{t('与实体罗盘或地图上已知的道路走向对比，读数偏多少就反向调多少。')}</span>
          </div>
        )}
        <div className="arc-actions">
          <button type="button" className="arc-btn" autoFocus aria-pressed={locked} onClick={() => {
            // 锁定时取最近 1.5 秒读数的平均，减少手抖带来的误差
            if (!locked && sensor === 'on' && hist.current.length >= 5) setDeg(Math.round(wrap360(headingStats(hist.current.map((x) => x.h)).mean + offset) * 10) / 10);
            setLocked(!locked);
          }}>{locked ? t('解锁') : t('锁定')}</button>
          <button type="button" className="arc-btn" aria-pressed={calib} onClick={() => setCalib(!calib)}>{t('校准')}</button>
          <button type="button" className="arc-shutter" onClick={capture} disabled={cam !== 'on'} aria-label={t('拍照')}><span /></button>
          {onUse ? <button type="button" className="arc-btn primary" onClick={() => { onUse(shown); onClose(); }}>{t(useLabel)}</button> : <span />}
          <button type="button" className="arc-btn" onClick={onClose}>{t('关闭')}</button>
        </div>
      </div>

      {shot && (
        <div className="arc-review">
          <img src={shot.dataUrl} alt={t('实景罗盘照片')} />
          <div className="arc-actions">
            <button type="button" className="arc-btn" onClick={() => setShot(null)}>{t('重拍')}</button>
            <a className="arc-btn" href={shot.dataUrl} download={`罗盘-${shot.mountain}-${shot.deg.toFixed(1)}.jpg`}>{t('保存图片')}</a>
            {onCapture && <button type="button" className="arc-btn primary" onClick={() => { onCapture(shot); onClose(); }}>{t('使用这张')}</button>}
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}

function Tape({ deg, names, w }: { deg: number; names: string[]; w: number }) {
  // 手机上视野 ±40°；宽屏按每度约 8px 加宽视野
  const span = Math.max(40, Math.min(90, w / 16)), px = w / (span * 2), x = (a: number) => w / 2 + (((a - deg + 540) % 360) - 180) * px;
  const items: React.ReactNode[] = [];
  for (let a = Math.ceil(deg - span); a <= deg + span; a++) {
    const n = wrap360(a), X = x(a);
    const major = n % 5 === 0;
    items.push(<line key={`t${a}`} x1={X} x2={X} y1={64} y2={major ? 50 : 56} stroke="rgba(255,255,255,.8)" strokeWidth={major ? 1.2 : 0.6} />);
    if (n % 15 === 0) items.push(<text key={`m${a}`} x={X} y={26} textAnchor="middle" fontSize={17} fontWeight={700} fill="#fff" className="arc-shan">{names[n / 15]}</text>);
    if (n % 10 === 0) items.push(<text key={`d${a}`} x={X} y={46} textAnchor="middle" fontSize={8.5} fill="rgba(255,255,255,.8)">{n}</text>);
  }
  // 山与山的分界（7.5° 处）
  for (let b = Math.ceil((deg - span - 7.5) / 15) * 15 + 7.5; b <= deg + span; b += 15) {
    const X = x(b);
    items.push(<line key={`b${b}`} x1={X} x2={X} y1={6} y2={64} stroke="rgba(255,209,102,.6)" strokeWidth={0.9} />);
  }
  return (
    <>
      <rect x={0} y={0} width={w} height={64} fill="rgba(10,14,18,.45)" />
      {items}
      <polygon points={`${w / 2 - 6},0 ${w / 2 + 6},0 ${w / 2},9`} fill="#ff5a4e" />
      <line x1={w / 2} x2={w / 2} y1={0} y2={64} stroke="#ff5a4e" strokeWidth={1.8} />
    </>
  );
}

/** 照片顶部印刻度带 */
function drawTape(g: CanvasRenderingContext2D, W: number, h: number, deg: number, names: string[]) {
  g.fillStyle = 'rgba(10,14,18,.45)'; g.fillRect(0, 0, W, h);
  const px = W / 80, x = (a: number) => W / 2 + (((a - deg + 540) % 360) - 180) * px;
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let a = Math.ceil(deg - 40); a <= deg + 40; a++) {
    const n = wrap360(a), X = x(a);
    g.lineWidth = n % 5 === 0 ? 2 : 1;
    g.beginPath(); g.moveTo(X, h); g.lineTo(X, h - (n % 5 === 0 ? h * 0.25 : h * 0.12)); g.stroke();
    if (n % 15 === 0) { g.font = `700 ${Math.round(h * 0.38)}px "Noto Serif SC","Songti SC",serif`; g.fillText(names[n / 15], X, h * 0.38); }
  }
  g.strokeStyle = '#ff5a4e'; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, h); g.stroke();
  g.textAlign = 'start';
}
