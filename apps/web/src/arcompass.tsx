// 实景罗盘：全屏摄像头画面 + 叠加二十四山刻度带与盘面，摄像头所对即为「向」。
// 方向由系统罗盘与陀螺仪融合（转动跟手、读数稳定）；可叠加八卦、当年吉凶方（太岁、岁破、三煞、五黄、二黑）、八宅吉凶方；
// 可标记门、水口、路冲等方位，锁定读数、校准偏差、拍照（照片上印坐向、度数、时间）。画面只在本机处理。
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MOUNTAINS, bazhaiArcs, deepTraditional, directionInfo, ganzhiYearAt, inArc, luopanReading, relativeRole, toTraditional, wrap360, yearArcs, type ArArc } from '@yijing/engine';
import { useApp } from './lib';
import { prepareSensors as prep, sensorPermission, useWebHeading } from './heading';

export interface ArShot { dataUrl: string; deg: number; mountain: string; role?: string; takenAt: number }
export interface ArSlot { key: string; label: string; tip?: string; rel?: number | null }
export const prepareSensors = prep;

const OFFSET_KEY = 'arcOffset', LAYER_KEY = 'arcLayers';
const readOffset = () => { try { return Number(localStorage.getItem(OFFSET_KEY)) || 0; } catch { return 0; } };
const readLayers = (): Record<string, boolean> => { try { return { gua: true, year: true, bazhai: true, ...JSON.parse(localStorage.getItem(LAYER_KEY) || '{}') }; } catch { return { gua: true, year: true, bazhai: true }; } };
const MARK_LABELS = ['大门', '水口', '来水', '路冲', '尖角', '电塔', '山峰', '窗', '床头', '灶'];
const TONE_FILL: Record<ArArc['tone'], string> = { bad: 'rgba(230,70,60,.42)', warn: 'rgba(255,190,60,.38)', good: 'rgba(110,210,140,.32)' };
const HOUTIAN: [string, string, number][] = [['坎', '☵', 0], ['艮', '☶', 45], ['震', '☳', 90], ['巽', '☴', 135], ['离', '☲', 180], ['坤', '☷', 225], ['兑', '☱', 270], ['乾', '☰', 315]];
const arcSpan = (a: ArArc) => wrap360(a.to - a.from) || 360;

export function ArCompass({ onClose, onUse, onCapture, slot, facingRef, initial = 180, useLabel = '用作向首' }: {
  onClose: () => void; onUse?: (deg: number) => void; onCapture?: (s: ArShot) => void;
  slot?: ArSlot; facingRef?: number; initial?: number; useLabel?: string;
}) {
  const { t, lang, config } = useApp() as any;
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [cam, setCam] = useState<'loading' | 'on' | 'off'>('loading');
  const h = useWebHeading(true);
  const [manualDeg, setManualDeg] = useState(initial);
  const [lockedDeg, setLockedDeg] = useState<number | null>(null);
  const [offset, setOffset] = useState(readOffset);
  const [panel, setPanel] = useState<'' | 'calib' | 'layers' | 'info' | 'mark'>('');
  const [layers, setLayers] = useState(readLayers);
  const [house, setHouse] = useState<number | undefined>(facingRef);
  const [marks, setMarks] = useState<{ deg: number; label: string }[]>([]);
  const [shot, setShot] = useState<ArShot | null>(null);
  const [msg, setMsg] = useState('');
  const [vw, setVw] = useState(() => window.innerWidth);
  const live = h.state === 'on' && h.heading !== null;
  const shown = Math.round(wrap360(lockedDeg ?? (live ? h.heading! + offset : manualDeg)) * 10) / 10;
  const gy = useMemo(() => ganzhiYearAt().year, []);
  const yArcs = useMemo(() => yearArcs(gy), [gy]);
  const bArcs = useMemo(() => (house !== undefined ? bazhaiArcs(house) : []), [house]);
  const arcs = [...(layers.year ? yArcs : []), ...(layers.bazhai ? bArcs : [])];

  useEffect(() => {
    const on = () => setVw(window.innerWidth);
    addEventListener('resize', on);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // 全屏时锁住背后页面的滚动
    return () => { removeEventListener('resize', on); document.body.style.overflow = prev; };
  }, []);
  useEffect(() => { try { localStorage.setItem(OFFSET_KEY, String(offset)); } catch { /* 忽略 */ } }, [offset]);
  useEffect(() => { try { localStorage.setItem(LAYER_KEY, JSON.stringify(layers)); } catch { /* 忽略 */ } }, [layers]);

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

  const nudge = (s: number) => { if (lockedDeg !== null) setLockedDeg(wrap360(lockedDeg + s)); else setManualDeg((d) => wrap360(d + s)); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if ((!live || lockedDeg !== null) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) nudge((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.1 : 1));
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });

  const r0 = luopanReading(shown);
  const r = lang === 'zh-Hant' ? deepTraditional(r0) : r0;
  const tr = (s: string) => (lang === 'zh-Hant' ? toTraditional(s) : s);
  const rel = facingRef !== undefined ? relativeRole(shown, facingRef) : house !== undefined && house !== shown ? relativeRole(shown, house) : undefined;
  const slotOff = slot?.rel !== undefined && slot.rel !== null && facingRef !== undefined ? Math.abs(((shown - (facingRef + slot.rel)) % 360 + 540) % 360 - 180) : 0;
  const info = directionInfo(shown, { year: gy, facingDeg: house });
  const names = useMemo(() => MOUNTAINS.map(tr), [lang]);

  // 刻度带拖动（没有方向传感器、或已锁定时手动微调）
  const drag = useRef<{ x: number; d: number } | null>(null);
  const tapeDown = (e: React.PointerEvent) => { if (live && lockedDeg === null) return; (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = { x: e.clientX, d: shown }; };
  const tapeMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const w = (e.currentTarget as Element).getBoundingClientRect().width, span = Math.max(40, Math.min(90, w / 16));
    const d = Math.round(wrap360(drag.current.d - ((e.clientX - drag.current.x) / w) * span * 2) * 10) / 10;
    if (lockedDeg !== null) setLockedDeg(d); else setManualDeg(d);
  };

  const capture = () => {
    const v = videoRef.current, box = boxRef.current;
    if (!v || !box || !v.videoWidth) { setMsg(t('摄像头还没有画面，无法拍照')); return; }
    const vw0 = v.videoWidth, vh = v.videoHeight, aspect = box.clientWidth / box.clientHeight;
    let sw = vw0, sh = vw0 / aspect;
    if (sh > vh) { sh = vh; sw = vh * aspect; }
    const sx = (vw0 - sw) / 2, sy = (vh - sh) / 2;
    const scale = Math.min(1, 1600 / Math.max(sw, sh));
    const W = Math.round(sw * scale), H = Math.round(sh * scale);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    g.drawImage(v, sx, sy, sw, sh, 0, 0, W, H);
    drawTape(g, W, Math.round(H * 0.075), shown, names, arcs);
    g.strokeStyle = 'rgba(230,60,50,.85)'; g.lineWidth = Math.max(2, W / 400);
    g.beginPath(); g.moveTo(W / 2, H * 0.075); g.lineTo(W / 2, H * 0.8); g.stroke();
    g.beginPath(); g.arc(W / 2, H / 2, W * 0.035, 0, Math.PI * 2); g.stroke();
    const when = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const lines: { text: string; size: number; color: string; bold?: boolean }[] = [
      { text: `${t('向')}${r.facing.name} ${shown.toFixed(1)}°　${t('坐')}${r.sitting.name}`, size: 0.062, color: '#fff', bold: true },
      ...(r.jian || r.kongwang ? [{ text: `${r.text}${r.warning ? `　${t(r.warning)}` : ''}`, size: 0.034, color: '#ffd166' }] : []),
      ...(slot || rel ? [{ text: [slot ? t(slot.label) : '', rel ? t(rel.role) : ''].filter(Boolean).join('　'), size: 0.036, color: 'rgba(255,255,255,.92)' }] : []),
      ...(info.year.length ? [{ text: `${gy}${t('年')}：${info.year.map(tr).join('、')}`, size: 0.032, color: '#ffb4a8' }] : []),
      { text: `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())} ${pad(when.getHours())}:${pad(when.getMinutes())}　${config?.branding?.appName || '观易'} ${t('实景罗盘')}${offset ? `（${t('校准')} ${offset > 0 ? '+' : ''}${offset}°）` : ''}`, size: 0.03, color: 'rgba(255,255,255,.75)' },
    ];
    const base = Math.min(W, H * 0.75);
    const font = (l: (typeof lines)[number], fs: number) => `${l.bold ? '600 ' : ''}${fs}px "Noto Serif SC","Songti SC",serif`;
    const sizes = lines.map((l) => { let fs = Math.round(base * l.size); g.font = font(l, fs); while (fs > 10 && g.measureText(l.text).width > W * 0.92) { fs -= 1; g.font = font(l, fs); } return fs; });
    const bh = sizes.reduce((a, b) => a + b * 1.45, 0) + base * 0.04;
    g.fillStyle = 'rgba(10,14,18,.62)'; g.fillRect(0, H - bh, W, bh);
    g.textBaseline = 'top';
    let y = H - bh + base * 0.02;
    lines.forEach((l, i) => { g.font = font(l, sizes[i]); g.fillStyle = l.color; g.fillText(l.text, W * 0.04, y); y += sizes[i] * 1.45; });
    setShot({ dataUrl: c.toDataURL('image/jpeg', 0.86), deg: shown, mountain: r0.facing.name, role: rel?.role, takenAt: Date.now() });
  };

  const lock = () => {
    if (lockedDeg !== null) { setLockedDeg(null); return; }
    // 锁定时取最近 1.5 秒读数的平均，减少手抖误差
    setLockedDeg(live && h.mean !== null ? Math.round(wrap360(h.mean + offset) * 10) / 10 : shown);
  };
  const status: string[] = [];
  if (h.state === 'manual') status.push(!window.isSecureContext ? t('当前不是 HTTPS 访问，浏览器不允许读取方向传感器和摄像头；请用 https 网址打开，或左右拖动刻度带手动对准')
    : sensorPermission() === 'denied' ? t('没有获得方向传感器权限：请在 Safari 设置里允许「运动与方向访问」后重新打开，或左右拖动刻度带手动对准')
    : t('此设备没有方向传感器：左右拖动刻度带手动对准'));
  else if (live && h.mode !== 'camera') status.push(t('请把手机竖起来，摄像头对准要测的方向'));
  else if (live && Math.abs(h.roll) > 8) status.push(t('手机左右倾斜 {d}°，扶正后读数更准', { d: Math.round(Math.abs(h.roll)) }));
  if (h.accuracy !== null && (h.accuracy < 0 || h.accuracy > 15)) status.push(t('方向精度偏低（±{d}°）：远离金属和电器，把手机在空中画 8 字校准', { d: h.accuracy < 0 ? '?' : Math.round(h.accuracy) }));
  if (slot && slotOff > 45) status.push(t('当前方向与「{s}」相差 {d}°，请确认对准的方位', { s: t(slot.label), d: Math.round(slotOff) }));
  const sens = live ? [h.sensors.compass && t('罗盘'), h.sensors.gyro && t('陀螺仪'), h.sensors.accel && t('加速度计')].filter(Boolean).join(' + ') : '';
  const markText = () => marks.map((m) => `${tr(m.label)}：${tr(luopanReading(m.deg).facing.name)}方 ${m.deg.toFixed(1)}°${house !== undefined ? `（${tr(relativeRole(m.deg, house).role)}）` : ''}`).join('\n');

  return createPortal(
    <div className="arc" role="dialog" aria-modal="true" aria-label={t('实景罗盘')} ref={boxRef}>
      <video ref={videoRef} className="arc-video" autoPlay playsInline muted />
      {cam === 'off' && <p className="arc-nocam">{t('无法打开摄像头：请在浏览器或系统设置里允许使用摄像头，或改用手机 App。')}</p>}
      <svg className="arc-tape" viewBox={`0 0 ${vw} 64`} onPointerDown={tapeDown} onPointerMove={tapeMove} onPointerUp={() => { drag.current = null; }} aria-hidden="true">
        <Tape deg={shown} names={names} w={vw} arcs={arcs} marks={marks} tr={tr} />
      </svg>
      <div className="arc-reticle" aria-hidden="true">
        <svg viewBox="-228 -228 456 456">
          <g transform={`rotate(${-shown})`}>
            {arcs.map((a, i) => <ArcBand key={i} a={a} r1={a.kind === 'bazhai' ? 172 : 189} r2={a.kind === 'bazhai' ? 187 : 204} label={tr(a.label.replace(/（.*）/, ''))} />)}
            <circle r={170} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth={1.2} />
            <circle r={138} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth={1} />
            {names.map((m, i) => {
              const a = i * 15, rad = ((a - 90) * Math.PI) / 180, x = Math.cos(rad) * 154, y = Math.sin(rad) * 154;
              const on = m === r.facing.name, back = m === r.sitting.name;
              return <text key={a} x={x} y={y} transform={`rotate(${a} ${x} ${y})`} textAnchor="middle" dy={6} fontSize={on || back ? 19 : 15} fontWeight={on || back ? 700 : 500} fill={on ? '#ff6b5e' : back ? '#9fd3e0' : '#fff'} className="arc-shan">{m}</text>;
            })}
            {Array.from({ length: 24 }, (_, i) => { const a = i * 15 + 7.5, rad = ((a - 90) * Math.PI) / 180; return <line key={i} x1={Math.cos(rad) * 138} y1={Math.sin(rad) * 138} x2={Math.cos(rad) * 170} y2={Math.sin(rad) * 170} stroke="rgba(255,255,255,.45)" />; })}
            {layers.gua && HOUTIAN.map(([n, sym, a]) => {
              const rad = ((a - 90) * Math.PI) / 180, x = Math.cos(rad) * 118, y = Math.sin(rad) * 118;
              return <text key={n} x={x} y={y} transform={`rotate(${a} ${x} ${y})`} textAnchor="middle" dy={5} fontSize={13} fill="rgba(255,236,190,.9)" className="arc-shan">{sym}{tr(n)}</text>;
            })}
            {layers.gua && <circle r={100} fill="none" stroke="rgba(255,255,255,.25)" />}
            {marks.map((m, i) => { const rad = ((m.deg - 90) * Math.PI) / 180; const cx = Math.cos(rad) * 214, cy = Math.sin(rad) * 214; return <g key={i}><circle cx={cx} cy={cy} r={5} fill="#5ec8ff" stroke="#fff" /><text x={cx} y={cy} dy={-8} textAnchor="middle" fontSize={11} fill="#fff" className="arc-shan" transform={`rotate(${m.deg} ${cx} ${cy})`}>{tr(m.label)}</text></g>; })}
            {house !== undefined && (() => { const rad = ((house - 90) * Math.PI) / 180; return <line x1={0} y1={0} x2={Math.cos(rad) * 136} y2={Math.sin(rad) * 136} stroke="#ffd166" strokeWidth={1.6} strokeDasharray="5 4" />; })()}
          </g>
          {/* 水平仪：随左右倾斜转动；上下表示仰角 */}
          <g transform={`rotate(${-h.roll}) translate(0 ${Math.max(-60, Math.min(60, h.elevation * 2))})`}>
            <line x1={-120} x2={-40} y1={0} y2={0} stroke={Math.abs(h.roll) < 3 ? '#7be08f' : '#ffd166'} strokeWidth={2.5} />
            <line x1={40} x2={120} y1={0} y2={0} stroke={Math.abs(h.roll) < 3 ? '#7be08f' : '#ffd166'} strokeWidth={2.5} />
          </g>
          <line x1={0} x2={0} y1={-228} y2={228} stroke="rgba(230,60,50,.85)" strokeWidth={1.6} />
          <circle r={14} fill="none" stroke="rgba(230,60,50,.9)" strokeWidth={2} />
        </svg>
      </div>

      <div className="arc-panel">
        {slot && <p className="arc-slot">{t('正在拍')}：<b>{t(slot.label)}</b>{slot.tip ? <span>　{t(slot.tip)}</span> : null}</p>}
        <div className="arc-read">
          <div><span className="arc-k">{t('向')}</span><b className="arc-big">{r.facing.name}</b><span className="arc-deg">{shown.toFixed(1)}°</span></div>
          <div><span className="arc-k">{t('坐')}</span><b className="arc-mid">{r.sitting.name}</b></div>
          <div className="arc-meta">{t(r.facing.direction)} · {r.facing.palace}{t('宫')} · {r.facing.yuan}{t('龙')}{rel ? ` · ${t(rel.role)}` : ''}{live ? ` · ${h.elevation >= 0 ? t('仰') : t('俯')} ${Math.abs(Math.round(h.elevation))}°` : ''}
            {lockedDeg !== null ? <span className="arc-chip">{t('已锁定')}</span> : live && h.spread !== null ? <span className={`arc-chip ${h.spread <= 1 ? 'ok' : ''}`}>{h.spread <= 1 ? t('读数稳定 ±{d}°', { d: h.spread }) : t('晃动 ±{d}°，稳住再锁定', { d: Math.round(h.spread) })}</span> : null}
            {sens && <span className="arc-chip ok">{sens}</span>}
          </div>
        </div>
        {info.year.length > 0 && <p className="arc-warn bad">{gy}{t('年')}：{info.year.map(tr).join('、')}。{t(info.advice)}</p>}
        {info.bazhai && <p className={`arc-warn ${info.bazhai.good ? 'ok' : 'bad'}`}>{t('八宅')}：{t('此方为')}{tr(info.bazhai.star)}{info.bazhai.good ? t('（吉）') : t('（凶）')}</p>}
        {r.warning && <p className={`arc-warn ${r.kongwang ? 'bad' : ''}`}>{t(r.warning)}</p>}
        {status.map((s) => <p key={s} className="arc-status">{s}</p>)}
        {msg && <p className="arc-status">{msg}</p>}
        {(!live || lockedDeg !== null) && (
          <div className="arc-fine">{[-15, -1, -0.1, 0.1, 1, 15].map((s) => <button key={s} type="button" onClick={() => nudge(s)}>{s > 0 ? `+${s}` : s}°</button>)}</div>
        )}
        {panel === 'calib' && (
          <div className="arc-fine">
            <span>{t('校准偏差')} {offset > 0 ? '+' : ''}{offset}°</span>
            {[-1, -0.1, 0.1, 1].map((s) => <button key={s} type="button" onClick={() => setOffset((o) => Math.round((o + s) * 10) / 10)}>{s > 0 ? `+${s}` : s}</button>)}
            <button type="button" onClick={() => setOffset(0)}>{t('归零')}</button>
            <span className="arc-hint">{t('与实体罗盘或地图上已知的道路走向对比，读数偏多少就反向调多少。')}</span>
          </div>
        )}
        {panel === 'layers' && (
          <div className="arc-fine">
            {([['gua', '八卦'], ['year', `${gy}年吉凶方`], ['bazhai', '八宅吉凶方']] as const).map(([k, l]) => (
              <label key={k} className="arc-toggle"><input type="checkbox" checked={!!layers[k]} onChange={(e) => setLayers({ ...layers, [k]: e.target.checked })} />{t(l)}</label>
            ))}
            <button type="button" onClick={() => setHouse(shown)}>{t('以当前方向为宅向')}</button>
            {house !== undefined && <span className="arc-hint">{t('宅向')}：{tr(luopanReading(house).text)}（{house.toFixed(1)}°），{tr(luopanReading(house).houseGua)}。{t('转动手机，彩色弧段即各方吉凶。')}</span>}
            {house === undefined && <span className="arc-hint">{t('先对准大门外（向首）点「以当前方向为宅向」，盘面会标出八宅吉凶方。')}</span>}
          </div>
        )}
        {panel === 'mark' && (
          <div className="arc-fine">
            <span>{t('把准星对准目标，点名称即记下方位')}：</span>
            {MARK_LABELS.map((l) => <button key={l} type="button" onClick={() => setMarks((m) => [...m, { deg: shown, label: l }].slice(-20))}>{t(l)}</button>)}
            {marks.length > 0 && (
              <div className="arc-hint arc-marks">
                {marks.map((m, i) => <span key={i}>{t(m.label)} {tr(luopanReading(m.deg).facing.name)} {m.deg.toFixed(1)}°{house !== undefined ? `（${t(relativeRole(m.deg, house).role)}）` : ''}<button type="button" aria-label={t('删除')} onClick={() => setMarks(marks.filter((_, j) => j !== i))}>✕</button></span>)}
                <button type="button" onClick={() => { navigator.clipboard?.writeText(markText()).then(() => setMsg(t('已复制标记'))).catch(() => setMsg(markText())); }}>{t('复制全部')}</button>
              </div>
            )}
          </div>
        )}
        {panel === 'info' && (
          <div className="arc-hint arc-info">
            <span>{tr(info.mountain)}{t('山')}：{t('五行')}{info.element}，{info.yang ? t('阳') : t('阴')}，{info.yuan}{t('元龙')}，{t('属')}{info.palace}{t('卦')}（{t(info.direction)}）</span>
            <span>{t('三盘')}：{t('地盘正针')}{r.facing.name}，{t('人盘中针')}{r.renPan.facing}，{t('天盘缝针')}{r.tianPan.facing}；{t('节气')} {r.jieqi}</span>
            <span>{t('偏离本山中线')} {r0.facing.offset > 0 ? '+' : ''}{r0.facing.offset.toFixed(1)}°{r.jian ? `（${t('兼向')}：${r.text}）` : ''}</span>
            {live && <span>{t('传感器')}：{sens || t('无')}{h.sensors.gyro ? `；${t('陀螺仪融合中，转动跟手、读数更稳')}` : `；${t('没有陀螺仪数据，只用系统罗盘')}`}</span>}
          </div>
        )}
        <div className="arc-tools">
          {([['layers', '图层'], ['mark', '标记'], ['info', '详情'], ['calib', '校准']] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={panel === k} onClick={() => setPanel(panel === k ? '' : k)}>{t(l)}{k === 'mark' && marks.length ? ` ${marks.length}` : ''}</button>
          ))}
        </div>
        <div className="arc-actions">
          <button type="button" className="arc-btn" autoFocus aria-pressed={lockedDeg !== null} onClick={lock}>{lockedDeg !== null ? t('解锁') : t('锁定')}</button>
          <span />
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

/** 盘外圈的吉凶弧段 */
function ArcBand({ a, r1, r2, label }: { a: ArArc; r1: number; r2: number; label: string }) {
  const span = arcSpan(a), large = span > 180 ? 1 : 0;
  const p = (deg: number, r: number) => { const rad = ((deg - 90) * Math.PI) / 180; return `${Math.cos(rad) * r} ${Math.sin(rad) * r}`; };
  const d = `M ${p(a.from, r2)} A ${r2} ${r2} 0 ${large} 1 ${p(a.from + span, r2)} L ${p(a.from + span, r1)} A ${r1} ${r1} 0 ${large} 0 ${p(a.from, r1)} Z`;
  const mid = a.from + span / 2, rad = ((mid - 90) * Math.PI) / 180, x = Math.cos(rad) * ((r1 + r2) / 2), y = Math.sin(rad) * ((r1 + r2) / 2);
  return <g><path d={d} fill={TONE_FILL[a.tone]} stroke="rgba(255,255,255,.25)" strokeWidth={0.6} /><text x={x} y={y} dy={4} transform={`rotate(${mid} ${x} ${y})`} textAnchor="middle" fontSize={12} fill="#fff" className="arc-shan">{label}</text></g>;
}

function Tape({ deg, names, w, arcs, marks, tr }: { deg: number; names: string[]; w: number; arcs: ArArc[]; marks: { deg: number; label: string }[]; tr: (s: string) => string }) {
  // 手机上视野 ±40°；宽屏按每度约 8px 加宽视野
  const span = Math.max(40, Math.min(90, w / 16)), px = w / (span * 2), x = (a: number) => w / 2 + (((a - deg + 540) % 360) - 180) * px;
  const items: React.ReactNode[] = [];
  // 吉凶弧段：刻度带底部的色带
  arcs.forEach((a, i) => {
    const s = arcSpan(a);
    for (const shift of [-360, 0, 360]) {
      const x0 = w / 2 + (a.from + shift - deg) * px, x1 = x0 + s * px;
      if (x1 < 0 || x0 > w) continue;
      items.push(<rect key={`a${i}${shift}`} x={x0} y={a.kind === 'year' ? 52 : 58} width={x1 - x0} height={6} fill={TONE_FILL[a.tone]} />);
    }
  });
  for (let a = Math.ceil(deg - span); a <= deg + span; a++) {
    const n = wrap360(a), X = x(a), major = n % 5 === 0;
    items.push(<line key={`t${a}`} x1={X} x2={X} y1={64} y2={major ? 50 : 56} stroke="rgba(255,255,255,.8)" strokeWidth={major ? 1.2 : 0.6} />);
    if (n % 15 === 0) items.push(<text key={`m${a}`} x={X} y={26} textAnchor="middle" fontSize={17} fontWeight={700} fill="#fff" className="arc-shan">{names[n / 15]}</text>);
    if (n % 10 === 0) items.push(<text key={`d${a}`} x={X} y={46} textAnchor="middle" fontSize={8.5} fill="rgba(255,255,255,.8)">{n}</text>);
  }
  for (let b = Math.ceil((deg - span - 7.5) / 15) * 15 + 7.5; b <= deg + span; b += 15) items.push(<line key={`b${b}`} x1={x(b)} x2={x(b)} y1={6} y2={64} stroke="rgba(255,209,102,.6)" strokeWidth={0.9} />);
  marks.forEach((m, i) => {
    const X = x(m.deg);
    if (X < 0 || X > w) return;
    items.push(<g key={`k${i}`}><polygon points={`${X - 5},34 ${X + 5},34 ${X},42`} fill="#5ec8ff" /><text x={X} y={33} textAnchor="middle" fontSize={9} fill="#bfe9ff">{tr(m.label)}</text></g>);
  });
  return (
    <>
      <rect x={0} y={0} width={w} height={64} fill="rgba(10,14,18,.45)" />
      {items}
      <polygon points={`${w / 2 - 6},0 ${w / 2 + 6},0 ${w / 2},9`} fill="#ff5a4e" />
      <line x1={w / 2} x2={w / 2} y1={0} y2={64} stroke="#ff5a4e" strokeWidth={1.8} />
    </>
  );
}

/** 照片顶部印刻度带（含吉凶色带） */
function drawTape(g: CanvasRenderingContext2D, W: number, h: number, deg: number, names: string[], arcs: ArArc[]) {
  g.fillStyle = 'rgba(10,14,18,.45)'; g.fillRect(0, 0, W, h);
  const px = W / 80, x = (a: number) => W / 2 + (((a - deg + 540) % 360) - 180) * px;
  for (const a of arcs) for (const shift of [-360, 0, 360]) {
    const x0 = W / 2 + (a.from + shift - deg) * px, x1 = x0 + arcSpan(a) * px;
    if (x1 < 0 || x0 > W) continue;
    g.fillStyle = TONE_FILL[a.tone]; g.fillRect(x0, h * 0.82, x1 - x0, h * 0.1);
  }
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let a = Math.ceil(deg - 40); a <= deg + 40; a++) {
    const n = wrap360(a), X = x(a);
    g.lineWidth = n % 5 === 0 ? 2 : 1;
    g.beginPath(); g.moveTo(X, h); g.lineTo(X, h - (n % 5 === 0 ? h * 0.25 : h * 0.12)); g.stroke();
    if (n % 15 === 0) { g.font = `700 ${Math.round(h * 0.38)}px "Noto Serif SC","Songti SC",serif`; g.fillStyle = '#fff'; g.fillText(names[n / 15], X, h * 0.38); }
  }
  g.strokeStyle = '#ff5a4e'; g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, h); g.stroke();
  g.textAlign = 'start';
}


