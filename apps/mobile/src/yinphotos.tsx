// 手机端：阴宅实景照片（按八个位置拍，实景罗盘自动记方位），一次交给看图模型识别
import React, { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { MOUNTAINS, YIN_PHOTO_SLOTS, relativeRole } from '@yijing/engine';
import { Btn, Choice, Err, P, SERIF, api, styles, useApp } from './core';
import { ArCompassModal, type MShot } from './arcompass';

export interface MPhoto { id: string; slot: string; dataUrl: string; thumb: string; uri: string; deg?: number; takenAt: number; observations?: string[] }
export interface MVision { forms: Record<string, boolean>; sha: { type: string; detail: string; photo?: number }[]; notes: string; model?: string; list: MPhoto[] }
const mName = (d?: number) => (d === undefined ? '' : MOUNTAINS[Math.round(d / 15) % 24]);

async function fromAlbum() {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('没有相册权限，请在系统设置中开启');
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
  if (r.canceled) return null;
  const uri = r.assets[0].uri;
  const big = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 1200 } }], { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG, base64: true });
  const small = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: 480 } }], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true });
  return { uri: big.uri, dataUrl: `data:image/jpeg;base64,${big.base64}`, thumb: `data:image/jpeg;base64,${small.base64}` };
}

export function YinPhotosM({ facing, photos, setPhotos, onVision, onDeg }: {
  facing: number; photos: MPhoto[]; setPhotos: (f: (p: MPhoto[]) => MPhoto[]) => void; onVision: (v: MVision) => void; onDeg: (slot: string, deg: number) => void;
}) {
  const { c, t } = useApp();
  const [ar, setAr] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const add = (slot: string, p: Omit<MPhoto, 'id' | 'slot'>) => {
    const item: MPhoto = { ...p, id: Math.random().toString(36).slice(2), slot };
    setPhotos((l) => (slot === 'other' ? [...l, item].slice(-12) : [...l.filter((x) => x.slot !== slot), item]));
    if (p.deg !== undefined) onDeg(slot, p.deg);
  };
  const onShot = (slot: string) => (s: MShot) => add(slot, { uri: s.uri, dataUrl: s.dataUrl, thumb: s.thumb, deg: s.deg, takenAt: s.takenAt });
  const album = async (slot: string) => { setErr(''); try { const r = await fromAlbum(); if (r) add(slot, { ...r, takenAt: Date.now() }); } catch (e) { setErr((e as Error).message); } };
  const analyze = async () => {
    setErr(''); setBusy(t('正在上传照片…'));
    try {
      const list = photos.slice(0, 8);
      const ids: string[] = [];
      for (const p of list) ids.push((await api.post<any>('/api/assets', { purpose: 'grave', dataUrl: p.dataUrl })).id);
      setBusy(t('正在识别 {n} 张照片…', { n: list.length }));
      const v = await api.post<any>('/api/yinzhai/vision', { facingDeg: facing, photos: list.map((p, i) => ({ assetId: ids[i], slot: p.slot, deg: p.deg })) });
      const next = photos.map((p) => { const i = list.indexOf(p); return i >= 0 ? { ...p, observations: v.photos?.[i]?.observations || [] } : p; });
      setPhotos(() => next);
      onVision({ forms: v.forms || {}, sha: v.sha || [], notes: v.notes || '', model: v.model, list: next.slice(0, 8) });
    } catch (e) { setErr((e as Error).message); }
    setBusy('');
  };
  const arSlot = YIN_PHOTO_SLOTS.find((x) => x.key === ar);
  return (
    <View>
      <ArCompassModal visible={!!arSlot} slot={arSlot} facingRef={facing} initial={arSlot ? (facing + (arSlot.rel ?? 0)) % 360 : facing} onCapture={arSlot ? onShot(arSlot.key) : undefined} onClose={() => setAr(null)} />
      {YIN_PHOTO_SLOTS.map((sl) => {
        const mine = photos.filter((p) => p.slot === sl.key);
        return (
          <View key={sl.key} style={{ borderTopWidth: 1, borderColor: c.line, paddingVertical: 8 }}>
            <Text style={{ color: c.ink, fontWeight: '700' }}>{t(sl.label)}</Text>
            {mine.map((p) => {
              const off = sl.rel !== null && p.deg !== undefined ? Math.abs(((p.deg - (facing + sl.rel)) % 360 + 540) % 360 - 180) : 0;
              return (
                <View key={p.id} style={{ flexDirection: 'row', marginTop: 6 }}>
                  <Image source={{ uri: p.thumb }} style={{ width: 96, height: 72, borderRadius: 4, backgroundColor: c.bg }} />
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    {p.deg !== undefined
                      ? <Text style={{ color: c.ink, fontSize: 13 }}><Text style={{ fontFamily: SERIF, fontWeight: '700' }}>{mName(p.deg)}</Text> {p.deg.toFixed(1)}° · {t(relativeRole(p.deg, facing).role)}</Text>
                      : <Choice label="拍摄方位（可选）" value="" options={[{ v: '', l: t('方位不详') }, ...MOUNTAINS.map((m) => ({ v: m, l: m }))]} onChange={(m) => { if (!m) return; const d = MOUNTAINS.indexOf(m) * 15; setPhotos((l) => l.map((x) => (x.id === p.id ? { ...x, deg: d } : x))); onDeg(sl.key, d); }} />}
                    {off > 45 && <Text style={{ color: c.red, fontSize: 12 }}>{t('与坐向推算的方位相差 {d}°', { d: Math.round(off) })}</Text>}
                    {p.observations?.map((o, i) => <Text key={i} style={{ color: c.soft, fontSize: 12 }}>{o}</Text>)}
                    <Pressable onPress={() => setPhotos((l) => l.filter((x) => x.id !== p.id))}><Text style={{ color: c.blue, fontSize: 12, marginTop: 2 }}>{t('删除')}</Text></Pressable>
                  </View>
                </View>
              );
            })}
            {(!mine.length || sl.key === 'other') && <P small soft>{t(sl.tip)}</P>}
            <View style={styles.row}>
              <Btn small title={mine.length && sl.key !== 'other' ? '重拍' : '实景拍摄'} onPress={() => setAr(sl.key)} />
              <Btn small title="从相册选" onPress={() => album(sl.key)} />
            </View>
          </View>
        );
      })}
      <Btn primary title={busy || (photos.length ? t('识别这 {n} 张照片', { n: Math.min(8, photos.length) }) : t('识别照片'))} disabled={!photos.length || !!busy} onPress={analyze} />
      <P small soft>{t('用实景罗盘拍，照片会自动记下方位；识别时才上传，一次最多 8 张。')}</P>
      <Err msg={err} />
    </View>
  );
}

/** 结果：照片墙 */
export function YinPhotoWallM({ photos }: { photos: any[] }) {
  const { c, t } = useApp();
  if (!photos?.length) return null;
  return (
    <View>
      {photos.map((p, i) => {
        const sl = YIN_PHOTO_SLOTS.find((x) => x.key === p.slot);
        return (
          <View key={i} style={{ flexDirection: 'row', paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
            {p.thumb ? <Image source={{ uri: p.thumb }} style={{ width: 96, height: 72, borderRadius: 4 }} /> : null}
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={{ color: c.ink, fontWeight: '700', fontSize: 13 }}>{t(sl?.label || p.slot)}</Text>
              {p.deg !== undefined && <Text style={{ color: c.ink, fontSize: 12 }}>{p.mountain} {Number(p.deg).toFixed(1)}°{p.role ? ` · ${t(p.role)}` : ''}</Text>}
              {(p.observations || []).map((o: string, k: number) => <Text key={k} style={{ color: c.soft, fontSize: 12 }}>{o}</Text>)}
            </View>
          </View>
        );
      })}
    </View>
  );
}
