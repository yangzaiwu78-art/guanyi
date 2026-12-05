// 风水罗盘：九层盘面（先天、后天洛书、八方、地盘正针、三元龙、人盘中针、天盘缝针、二十四节气、周天度数）
// 支持拖动转盘、键盘与按钮微调、手机罗盘、放大刻度、兼向与空亡判断
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { deepTraditional, luopanReading, luopanRings, MOUNTAINS, type LuopanRing } from '@yijing/engine';
import { useApp } from './lib';

const R = 290;
const EL_VAR: Record<string, string> = { 木: 'var(--mu)', 火: 'var(--huo)', 土: 'var(--tu)', 金: 'var(--jin)', 水: 'var(--shui)' };
const rad = (a: number) => ((a - 90) * Math.PI) / 180;
const pt = (a: number, r: number) => [Math.cos(rad(a)) * r, Math.sin(rad(a)) * r];
const norm = (a: number) => ((a % 360) + 360) % 360;
function wedge(a0: number, a1: number, r0: number, r1: number) {
  const [x0, y0] = pt(a0, r1), [x1, y1] = pt(a1, r1), [x2, y2] = pt(a1, r0), [x3, y3] = pt(a0, r0);
  const large = norm(a1 - a0) > 180 ? 1 : 0;
  return `M${x0} ${y0}A${r1} ${r1} 0 ${large} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${large} 0 ${x3} ${y3}Z`;
}

const Ring = React.memo(RingImpl, (a, b) => a.ring === b.ring && JSON.stringify(a.hi) === JSON.stringify(b.hi));
function RingImpl({ ring, hi }: { ring: LuopanRing; hi?: { center: number; half: number; color: string }[] }) {
  const r0 = ring.inner * R, r1 = ring.outer * R, rm = (r0 + r1) / 2;
  const fs = ring.key === 'jieqi' ? 11 : ring.key === 'yuan' ? 10 : ring.key === 'dir' ? 12 : ring.key === 'di' ? 19 : ring.key === 'xiantian' ? 20 : ring.key === 'houtian' ? 15 : 14;
  return (
    <g>
      <title>{ring.name}</title>
      {hi?.map((h, i) => <path key={i} d={wedge(h.center - h.half, h.center + h.half, r0, r1)} fill={h.color} />)}
      <circle r={r1} fill="none" stroke="var(--line)" strokeWidth={ring.key === 'di' || ring.key === 'deg' ? 1.4 : 0.8} />
      {ring.divisions.map((a) => { const [x0, y0] = pt(a, r0), [x1, y1] = pt(a, r1); return <line key={a} x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--line)" strokeWidth={0.8} />; })}
      {ring.key !== 'deg' && ring.labels.map((l, i) => {
        const [x, y] = pt(l.angle, rm);
        const color = l.element ? EL_VAR[l.element] : 'var(--dai)';
        return (
          <g key={i} transform={`translate(${x} ${y}) rotate(${l.angle})`}>
            {ring.key === 'jieqi' ? (
              <text textAnchor="middle" fontSize={fs} fill="var(--dai-soft)" dy={4}>{l.text}</text>
            ) : ring.key === 'houtian' ? (
              <><text textAnchor="middle" fontSize={fs} fontWeight={700} fill="var(--dai)" dy={-2} fontFamily="var(--serif)">{l.text}</text><text textAnchor="middle" fontSize={10} fill="var(--zhusha)" dy={12}>{l.sub}</text></>
            ) : ring.key === 'xiantian' ? (
              <text textAnchor="middle" fontSize={fs} fill="var(--dai)" dy={7}>{l.text}<title>{`先天${l.sub}`}</title></text>
            ) : (
              <>
                <text textAnchor="middle" fontSize={fs} fontWeight={l.strong ? 700 : 400} fill={color} dy={fs / 3} fontFamily="var(--serif)">{l.text}</text>
                {ring.key === 'di' && <circle cy={-fs * 0.95} r={2.2} fill={l.yang ? 'var(--zhusha)' : 'none'} stroke={l.yang ? 'none' : 'var(--dai-soft)'} strokeWidth={0.9} />}
              </>
            )}
          </g>
        );
      })}
    </g>
  );
}

// 盘面刻度与文字只在语言变化时重绘，读数变化只动指针（手机陀螺仪每秒几十次读数）
const DegreeRing = React.memo(DegreeRingImpl);
function DegreeRingImpl({ ring }: { ring: LuopanRing }) {
  const r0 = ring.inner * R, r1 = ring.outer * R;
  return (
    <g>
      <title>{ring.name}</title>
      <circle r={r1} fill="none" stroke="var(--dai-soft)" strokeWidth={1.2} />
      {Array.from({ length: 360 }, (_, a) => {
        const len = a % 10 === 0 ? 12 : a % 5 === 0 ? 8 : 4;
        const [x0, y0] = pt(a, r0), [x1, y1] = pt(a, r0 + len);
        return <line key={a} x1={x0} y1={y0} x2={x1} y2={y1} stroke={a % 90 === 0 ? 'var(--zhusha)' : 'var(--dai-soft)'} strokeWidth={a % 10 === 0 ? 1 : 0.6} />;
      })}
      {ring.labels.map((l) => { const [x, y] = pt(l.angle, r1 - 9); return <text key={l.angle} transform={`translate(${x} ${y}) rotate(${l.angle})`} textAnchor="middle" fontSize={9.5} fill="var(--dai-soft)" dy={3}>{l.text}</text>; })}
    </g>
  );
}

/** 放大刻度条：朝向两侧各 20°，显示 0.5° 刻度、山界、兼向区与空亡区 */
function ZoomStrip({ deg }: { deg: number }) {
  const { t } = useApp();
  const narrow = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 600px)').matches;
  const W = narrow ? 360 : 640, H = 96, span = narrow ? 10 : 20, px = W / (span * 2);
  const x = (a: number) => W / 2 + (a - deg) * px;
  const ticks: number[] = [];
  for (let a = Math.ceil((deg - span) * 2) / 2; a <= deg + span; a += 0.5) ticks.push(a);
  const bounds: number[] = [];
  for (let b = Math.ceil((deg - span - 7.5) / 15) * 15 + 7.5; b <= deg + span; b += 15) bounds.push(b);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="lp-strip" role="img" aria-label={t('放大刻度')}>
      {bounds.map((b) => {
        const palaceEdge = norm(b - 22.5) % 45 === 0;
        return (
          <g key={b}>
            <rect x={x(b - 1.5)} y={0} width={3 * px} height={H} fill={palaceEdge ? 'var(--zhusha)' : 'var(--tenghuang)'} opacity={0.14} />
            <rect x={x(b - 3)} y={0} width={1.5 * px} height={H} fill="var(--tenghuang)" opacity={0.06} />
            <rect x={x(b + 1.5)} y={0} width={1.5 * px} height={H} fill="var(--tenghuang)" opacity={0.06} />
            <line x1={x(b)} x2={x(b)} y1={0} y2={H} stroke={palaceEdge ? 'var(--zhusha)' : 'var(--dai-soft)'} strokeWidth={palaceEdge ? 1.5 : 1} />
          </g>
        );
      })}
      {bounds.map((b) => { const c = b + 7.5; const m = MOUNTAINS[Math.round(norm(c) / 15) % 24]; return <text key={`m${b}`} x={x(c)} y={26} textAnchor="middle" fontSize={20} fontWeight={700} fontFamily="var(--serif)" fill="var(--dai)">{t(m)}</text>; })}
      {bounds.length > 0 && [bounds[0] - 7.5].map((c) => { const m = MOUNTAINS[Math.round(norm(c) / 15) % 24]; return <text key="first" x={x(c)} y={26} textAnchor="middle" fontSize={20} fontWeight={700} fontFamily="var(--serif)" fill="var(--dai)">{t(m)}</text>; })}
      {ticks.map((a) => {
        const whole = Math.abs(a - Math.round(a)) < 1e-6;
        const five = whole && Math.round(a) % 5 === 0;
        return (
          <g key={a}>
            <line x1={x(a)} x2={x(a)} y1={H - (five ? 26 : whole ? 18 : 10)} y2={H} stroke="var(--dai-soft)" strokeWidth={five ? 1.2 : 0.7} />
            {five && <text x={x(a)} y={H - 30} textAnchor="middle" fontSize={11} fill="var(--dai-soft)">{norm(Math.round(a))}°</text>}
          </g>
        );
      })}
      <line x1={W / 2} x2={W / 2} y1={34} y2={H} stroke="var(--zhusha)" strokeWidth={2.5} />
      <polygon points={`${W / 2 - 6},34 ${W / 2 + 6},34 ${W / 2},44`} fill="var(--zhusha)" />
    </svg>
  );
}

export function Luopan({ deg, onChange }: { deg: number; onChange: (d: number) => void }) {
  const { t, lang } = useApp();
  // 繁体模式：盘面文字与读数转为繁体（数值不变）
  const rings = useMemo(() => (lang === 'zh-Hant' ? deepTraditional(luopanRings()) : luopanRings()), [lang]);
  const [rotate, setRotate] = useState(() => localStorage.getItem('luopanRotate') === '1');
  const [live, setLive] = useState(false);
  const [big, setBig] = useState(false);
  const [msg, setMsg] = useState('');
  // 实景模式：摄像头画面在下，罗盘半透明叠在上面（画面只在本机显示，不上传）
  const [ar, setAr] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (videoRef.current && ar) videoRef.current.srcObject = ar; }, [ar]);
  useEffect(() => () => ar?.getTracks().forEach((tr) => tr.stop()), [ar]);
  const toggleAr = async () => {
    if (ar) { ar.getTracks().forEach((tr) => tr.stop()); setAr(null); return; }
    setMsg('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('nomedia');
      const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      setAr(st); setRotate(true);
      if (!live) startLive();
      setMsg(t('实景模式：手机竖直拿稳，摄像头对准门外（向首）方向；罗盘已切换为「向在上」。画面只在本机显示，不会上传。'));
    } catch { setMsg(t('无法打开摄像头：请在浏览器或系统设置里允许使用摄像头，或改用手机 App。')); }
  };
  const svgRef = useRef<SVGSVGElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (big && el) { el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2; el.scrollTop = (el.scrollHeight - el.clientHeight) / 2; }
  }, [big]);
  const drag = useRef<{ start: number; deg: number } | null>(null);
  const r0 = luopanReading(deg);
  const r = lang === 'zh-Hant' ? deepTraditional(r0) : r0;
  const set = (v: number) => onChange(Math.round(norm(v) * 10) / 10);
  useEffect(() => { localStorage.setItem('luopanRotate', rotate ? '1' : '0'); }, [rotate]);

  useEffect(() => {
    if (!live) return;
    let raf = 0, pending: number | null = null, lastDeg = -999;
    const h = (e: any) => {
      // 罗盘以磁北为准（与传统罗盘一致）：iOS 用 webkitCompassHeading，Android 用绝对方向
      const heading = typeof e.webkitCompassHeading === 'number' ? e.webkitCompassHeading : e.absolute && typeof e.alpha === 'number' ? (360 - e.alpha) % 360 : null;
      if (heading === null || Math.abs(((heading - lastDeg + 540) % 360) - 180) < 0.3) return;
      // 每帧最多更新一次
      pending = heading;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (pending !== null) { lastDeg = pending; set(pending); } });
    };
    addEventListener('deviceorientationabsolute', h as any);
    addEventListener('deviceorientation', h as any);
    return () => { cancelAnimationFrame(raf); removeEventListener('deviceorientationabsolute', h as any); removeEventListener('deviceorientation', h as any); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);
  const startLive = async () => {
    if (live) { setLive(false); setMsg(''); return; }
    setMsg('');
    try {
      const D: any = (window as any).DeviceOrientationEvent;
      if (!D) throw new Error();
      if (D.requestPermission) { const p = await D.requestPermission(); if (p !== 'granted') throw new Error(); }
      setLive(true);
      setMsg(t('手机平放、远离金属和电器，站在屋内面向大门（或主要采光面）方向。读数以磁北为准，与传统罗盘一致。'));
    } catch { setMsg(t('此设备或浏览器无法读取罗盘，请用手机 App 或实体罗盘测量后手动填写度数。')); }
  };

  const angleAt = (e: React.PointerEvent) => {
    const box = svgRef.current!.getBoundingClientRect();
    const dx = e.clientX - (box.left + box.width / 2), dy = e.clientY - (box.top + box.height / 2);
    return norm((Math.atan2(dy, dx) * 180) / Math.PI + 90);
  };
  const onDown = (e: React.PointerEvent) => {
    if (live || big) return; // 放大时用手指平移查看，转动请用按钮
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { start: angleAt(e), deg };
    if (!rotate) set(angleAt(e));
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const a = angleAt(e);
    set(rotate ? drag.current.deg - (a - drag.current.start) : a);
  };
  const onUp = () => { drag.current = null; };
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : e.altKey ? 15 : 1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { set(deg + step); e.preventDefault(); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { set(deg - step); e.preventDefault(); }
  };

  const di = rings.find((x) => x.key === 'di')!;
  const fC = r.facing.offset !== undefined ? norm(deg - r.facing.offset) : deg;
  const hiDi = [{ center: fC, half: 7.5, color: 'color-mix(in srgb, var(--zhusha) 16%, transparent)' }, { center: norm(fC + 180), half: 7.5, color: 'color-mix(in srgb, var(--shiqing) 16%, transparent)' }];
  const renC = norm(Math.floor(norm(deg + 7.5) / 15) * 15 - 7.5), tianC = norm(Math.floor(norm(deg - 7.5 + 7.5) / 15) * 15 + 7.5);
  const soft = (c: number) => [{ center: c, half: 7.5, color: 'color-mix(in srgb, var(--zhusha) 9%, transparent)' }, { center: norm(c + 180), half: 7.5, color: 'color-mix(in srgb, var(--shiqing) 9%, transparent)' }];
  const dialRot = rotate ? -deg : 0;
  const [fx, fy] = pt(deg, R + 2), [sx, sy] = pt(deg + 180, R + 2), [px1, py1] = pt(deg + 90, R), [px2, py2] = pt(deg - 90, R);

  return (
    <div className="lp">
      <div className={`lp-dial-wrap ${big ? 'big' : ''} ${ar ? 'ar' : ''}`}>
        <div className="lp-scroll" ref={scrollRef}>
        {ar && <video ref={videoRef} className="lp-ar-video" autoPlay playsInline muted />}
        <svg ref={svgRef} viewBox={`${-R - 14} ${-R - 14} ${2 * R + 28} ${2 * R + 28}`} className="lp-dial" role="slider" tabIndex={0}
          aria-label={t('罗盘：朝向 {d} 度', { d: deg })} aria-valuemin={0} aria-valuemax={360} aria-valuenow={deg} aria-valuetext={`${r.text} ${deg}°`}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}>
          <circle r={R + 12} fill="var(--xuan)" stroke="var(--tu)" strokeWidth={3} />
          <g transform={`rotate(${dialRot})`} style={{ transition: drag.current || live ? 'none' : 'transform .25s ease-out' }}>
            {rings.map((ring) => ring.key === 'deg' ? <DegreeRing key={ring.key} ring={ring} /> : (
              <Ring key={ring.key} ring={ring} hi={ring.key === 'di' ? hiDi : ring.key === 'ren' ? soft(renC) : ring.key === 'tian' ? soft(tianC) : undefined} />
            ))}
            {/* 天池与磁针（指向磁北） */}
            <circle r={0.15 * R} fill="var(--yuebai)" stroke="var(--line)" />
            <circle r={0.15 * R - 6} fill="none" stroke="var(--line)" strokeDasharray="2 3" />
            <line x1={0} y1={-0.15 * R + 10} x2={0} y2={0.15 * R - 10} stroke="var(--zhusha)" strokeWidth={1} opacity={0.5} />
            <polygon points={`0,${-0.15 * R + 9} 5,0 0,${0.15 * R - 9} -5,0`} fill="var(--dai-soft)" />
            <polygon points={`0,${-0.15 * R + 9} 5,0 -5,0`} fill="var(--zhusha)" />
            <circle r={3.5} fill="var(--xuan)" stroke="var(--dai)" />
          </g>
          {/* 天心十道：红线为向，墨线为坐 */}
          <g pointerEvents="none">
            <line x1={px1} y1={py1} x2={px2} y2={py2} stroke="var(--zhusha)" strokeWidth={0.8} strokeDasharray="4 4" opacity={0.6} transform={`rotate(${dialRot + 0})`} />
            <g transform={`rotate(${dialRot})`}>
              <line x1={0} y1={0} x2={fx} y2={fy} stroke="var(--zhusha)" strokeWidth={2} />
              <line x1={0} y1={0} x2={sx} y2={sy} stroke="var(--dai)" strokeWidth={1.4} />
              <g transform={`translate(${pt(deg, R + 9)[0]} ${pt(deg, R + 9)[1]}) rotate(${deg})`}><polygon points="-7,6 7,6 0,-6" fill="var(--zhusha)" /></g>
            </g>
          </g>
        </svg>
        </div>
        <div className="lp-mode seg" role="group">
          <button type="button" aria-pressed={!rotate} onClick={() => setRotate(false)}>{t('北在上')}</button>
          <button type="button" aria-pressed={rotate} onClick={() => setRotate(true)}>{t('向在上')}</button>
        </div>
        <button type="button" className="lp-zoom-btn" onClick={() => setBig(!big)} aria-pressed={big}>{big ? t('缩小盘面') : t('放大盘面')}</button>
        <button type="button" className="lp-ar-btn" onClick={toggleAr} aria-pressed={!!ar}>{ar ? t('关闭实景') : t('实景模式')}</button>
      </div>

      <div className="lp-side">
        <p className="lp-text">{r.text}</p>
        <p className="lp-deg">{deg.toFixed(1)}°</p>
        {r.warning && <p className={`small ${r.kongwang ? 'lp-warn' : 'muted'}`}>{t(r.warning)}</p>}
        <table className="plain small lp-table">
          <tbody>
            <tr><th>{t('地盘正针')}</th><td>{t('坐')}{r.sitting.name} · {t('向')}{r.facing.name}<span className="muted">（{t('偏离中线')} {r.facing.offset > 0 ? '+' : ''}{r.facing.offset}°）</span></td></tr>
            <tr><th>{t('人盘中针')}</th><td>{t('坐')}{r.renPan.sitting} · {t('向')}{r.renPan.facing}</td></tr>
            <tr><th>{t('天盘缝针')}</th><td>{t('坐')}{r.tianPan.sitting} · {t('向')}{r.tianPan.facing}</td></tr>
            <tr><th>{t('向')}</th><td>{t(r.facing.direction)} · {r.facing.palace}{t('宫')} · {r.facing.yuan}{t('龙')} · {r.facing.yang ? t('阳') : t('阴')} · <span style={{ color: EL_VAR[r.facing.element] }}>{r.facing.element}</span></td></tr>
            <tr><th>{t('坐')}</th><td>{t(r.sitting.direction)} · {r.sitting.palace}{t('宫')} · {r.sitting.yuan}{t('龙')} · {r.sitting.yang ? t('阳') : t('阴')} · <span style={{ color: EL_VAR[r.sitting.element] }}>{r.sitting.element}</span></td></tr>
            <tr><th>{t('宅卦')}</th><td>{r.houseGua} · {t('向首节气')} {r.jieqi}</td></tr>
          </tbody>
        </table>
        <label className="field" style={{ marginTop: '.5rem' }}>{t('朝向（度，0 为正北）')}
          <input type="number" min={0} max={360} step="0.1" value={deg} onChange={(e) => set(Number(e.target.value) || 0)} style={{ width: 130 }} />
        </label>
        <div className="row lp-fine" style={{ marginTop: '.5rem' }}>
          {[-15, -1, -0.1, 0.1, 1, 15].map((s) => <button type="button" key={s} onClick={() => set(deg + s)}>{s > 0 ? `+${s}` : s}°</button>)}
        </div>
        <div className="row" style={{ marginTop: '.25rem' }}>
          {([['北', 0], ['东', 90], ['南', 180], ['西', 270]] as [string, number][]).map(([n, v]) => <button type="button" key={n} className="quiet" onClick={() => set(v)}>{t('正')}{t(n)}</button>)}
        </div>
        <button type="button" className={live ? 'primary' : ''} onClick={startLive} style={{ marginTop: '.5rem' }}>{live ? t('停止读取罗盘') : t('使用手机罗盘')}</button>
        {msg && <p className="small muted">{msg}</p>}
      </div>

      <div className="lp-zoom">
        <ZoomStrip deg={deg} />
        <p className="small muted">{t('放大刻度：红线为当前朝向；山界两侧 1.5° 内为空亡（红色为出卦大空亡），4.5° 以外为兼向。拖动罗盘、方向键（Shift 键 0.1°）或按钮均可微调。')}</p>
      </div>
      <details className="small lp-legend">
        <summary>{t('盘面说明（由内向外）')}</summary>
        <ol>{[...rings].map((x) => <li key={x.key}>{t(x.name)}</li>)}</ol>
        <p className="muted">{t('地盘正针每山上方：实心红点为阳山，空心点为阴山；山名颜色表示五行。')}</p>
      </details>
    </div>
  );
}
