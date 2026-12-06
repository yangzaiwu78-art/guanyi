// 阴宅实景照片：按方位拍（实景罗盘自动记下方位）或从相册选，一次交给看图模型识别形峦与形煞
import React, { useRef, useState } from 'react';
import { MOUNTAINS, YIN_PHOTO_SLOTS, relativeRole } from '@yijing/engine';
import { ArCompass, prepareSensors, type ArShot } from '../arcompass';
import { ErrorText, api, fileToDataUrl, useApp } from '../lib';

export interface YinPhoto { id: string; slot: string; dataUrl: string; thumb: string; deg?: number; takenAt: number; observations?: string[] }
export interface YinVision { forms: Record<string, boolean>; sha: { type: string; detail: string; photo?: number }[]; notes: string; model?: string }

export function makeThumb(dataUrl: string, side = 480): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, side / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}
const mName = (d?: number) => (d === undefined ? '' : MOUNTAINS[Math.round(d / 15) % 24]);

export function YinPhotos({ facing, photos, setPhotos, onVision, onDeg }: {
  facing: number; photos: YinPhoto[]; setPhotos: (f: (p: YinPhoto[]) => YinPhoto[]) => void;
  onVision: (v: YinVision, photos: YinPhoto[]) => void; onDeg: (slot: string, deg: number) => void;
}) {
  const { t } = useApp();
  const [ar, setAr] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const pickSlot = useRef('');
  const add = async (slot: string, dataUrl: string, deg?: number, takenAt = Date.now()) => {
    const thumb = await makeThumb(dataUrl);
    const p: YinPhoto = { id: Math.random().toString(36).slice(2), slot, dataUrl, thumb, deg, takenAt };
    setPhotos((list) => (slot === 'other' ? [...list, p].slice(-12) : [...list.filter((x) => x.slot !== slot), p]));
    if (deg !== undefined) onDeg(slot, deg);
  };
  const onShot = (slot: string) => (s: ArShot) => { void add(slot, s.dataUrl, s.deg, s.takenAt); };
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try { await add(pickSlot.current, await fileToDataUrl(f)); } catch (x) { setErr((x as Error).message); }
  };
  const analyze = async () => {
    setErr(''); setBusy(t('正在上传照片…'));
    try {
      const list = photos.slice(0, 8);
      const ids: string[] = [];
      for (const p of list) ids.push((await api.post('/api/assets', { purpose: 'grave', dataUrl: p.dataUrl })).id);
      setBusy(t('正在识别 {n} 张照片…', { n: list.length }));
      const v = await api.post('/api/yinzhai/vision', { facingDeg: facing, photos: list.map((p, i) => ({ assetId: ids[i], slot: p.slot, deg: p.deg })) });
      const next = photos.map((p) => { const i = list.indexOf(p); return i >= 0 ? { ...p, observations: v.photos?.[i]?.observations || [] } : p; });
      setPhotos(() => next);
      onVision({ forms: v.forms || {}, sha: v.sha || [], notes: v.notes || '', model: v.model }, next);
    } catch (x) { setErr((x as Error).message); }
    setBusy('');
  };
  const open = async (slot: string) => { await prepareSensors(); setAr(slot); };
  const arSlot = YIN_PHOTO_SLOTS.find((x) => x.key === ar);
  return (
    <div>
      {arSlot && <ArCompass slot={arSlot} facingRef={facing} initial={(facing + (arSlot.rel ?? 0)) % 360} onCapture={onShot(arSlot.key)} onClose={() => setAr(null)} />}
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      <div className="yin-photos">
        {YIN_PHOTO_SLOTS.map((sl) => {
          const mine = photos.filter((p) => p.slot === sl.key);
          return (
            <div key={sl.key} className={`yin-photo ${mine.length ? 'has' : ''}`}>
              <div className="yin-photo-h"><b>{t(sl.label)}</b></div>
              {mine.map((p) => {
                const rel = p.deg !== undefined ? relativeRole(p.deg, facing) : undefined;
                const off = sl.rel !== null && p.deg !== undefined ? Math.abs(((p.deg - (facing + sl.rel)) % 360 + 540) % 360 - 180) : 0;
                return (
                  <figure key={p.id}>
                    <img src={p.thumb} alt={t(sl.label)} />
                    <figcaption className="small">
                      {p.deg !== undefined ? <>{mName(p.deg)} {p.deg.toFixed(1)}° · {t(rel!.role)}</> : (
                        <select aria-label={t('拍摄方位')} value="" onChange={(e) => { const d = MOUNTAINS.indexOf(e.target.value) * 15; setPhotos((l) => l.map((x) => (x.id === p.id ? { ...x, deg: d } : x))); onDeg(sl.key, d); }}>
                          <option value="">{t('方位不详，可选')}</option>
                          {MOUNTAINS.map((m) => <option key={m} value={m}>{m}</option>)}
                        </select>
                      )}
                      {off > 45 && <span className="error"> · {t('与坐向推算的方位相差 {d}°', { d: Math.round(off) })}</span>}
                      {p.observations?.map((o, i) => <span key={i} className="yin-obs">{o}</span>)}
                    </figcaption>
                    <button type="button" className="quiet small" onClick={() => setPhotos((l) => l.filter((x) => x.id !== p.id))}>{t('删除')}</button>
                  </figure>
                );
              })}
              {(!mine.length || sl.key === 'other') && <p className="small muted">{t(sl.tip)}</p>}
              <div className="row">
                <button type="button" onClick={() => open(sl.key)}>{mine.length && sl.key !== 'other' ? t('重拍') : t('实景拍摄')}</button>
                <button type="button" className="quiet" onClick={() => { pickSlot.current = sl.key; fileRef.current?.click(); }}>{t('从相册选')}</button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="row" style={{ marginTop: '.75rem' }}>
        <button type="button" className="primary" disabled={!photos.length || !!busy} onClick={analyze}>{busy || (photos.length ? t('识别这 {n} 张照片', { n: Math.min(8, photos.length) }) : t('识别照片'))}</button>
        <span className="small muted">{t('用实景罗盘拍，照片会自动记下方位；识别时才上传，一次最多 8 张。')}</span>
      </div>
      <ErrorText msg={err} />
    </div>
  );
}

/** 结果页：照片墙 */
export function YinPhotoWall({ photos }: { photos: any[] }) {
  const { t } = useApp();
  const [big, setBig] = useState<any>(null);
  if (!photos?.length) return null;
  return (
    <section className="panel">
      <h3 style={{ marginTop: 0 }}>{t('实景照片')}</h3>
      <div className="yin-photos">
        {photos.map((p, i) => {
          const sl = YIN_PHOTO_SLOTS.find((x) => x.key === p.slot);
          return (
            <figure key={i} className="yin-photo has">
              <div className="yin-photo-h"><b>{t(sl?.label || p.slot)}</b></div>
              {p.thumb && <button type="button" className="img-btn" onClick={() => setBig(p)} aria-label={t('放大查看')}><img src={p.thumb} alt={t(sl?.label || '')} /></button>}
              <figcaption className="small">
                {p.deg !== undefined && <>{p.mountain} {Number(p.deg).toFixed(1)}°{p.role ? ` · ${t(p.role)}` : ''}</>}
                {(p.observations || []).map((o: string, k: number) => <span key={k} className="yin-obs">{o}</span>)}
              </figcaption>
            </figure>
          );
        })}
      </div>
      {big && (
        <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setBig(null)}>
          <img src={big.thumb} alt="" />
        </div>
      )}
    </section>
  );
}
