// 手机端实景罗盘：全屏摄像头 + 二十四山刻度带 + 盘面准星，摄像头所对即为「向」。
// 可锁定读数、校准偏差、拍照（照片附带方位），给阴宅/阳宅按方位拍照用。
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, Image, Modal, Pressable, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Sharing from 'expo-sharing';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MOUNTAINS, deepTraditional, luopanReading, relativeRole, toTraditional, wrap360 } from '@yijing/engine';
import { SERIF, useApp } from './core';
import { useDeviceHeading } from './heading';

export interface MShot { uri: string; dataUrl: string; thumb: string; deg: number; mountain: string; role?: string; takenAt: number }
export interface MSlot { key: string; label: string; tip?: string; rel?: number | null }

const W = Dimensions.get('window').width;
const RED = '#ff6b5e', BLUE = '#9fd3e0', AMBER = '#ffd166';

export function ArCompassModal({ visible, onClose, onUse, onCapture, slot, facingRef, initial = 180, useLabel = '用作向首' }: {
  visible: boolean; onClose: () => void; onUse?: (d: number) => void; onCapture?: (s: MShot) => void;
  slot?: MSlot; facingRef?: number; initial?: number; useLabel?: string;
}) {
  const { t, lang } = useApp();
  const ins = useSafeAreaInsets();
  const [perm, requestPerm] = useCameraPermissions();
  const cam = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [offset, setOffset] = useState(0);
  const [locked, setLocked] = useState<number | null>(null);
  const [manual, setManual] = useState(initial);
  const [calib, setCalib] = useState(false);
  const [shot, setShot] = useState<MShot | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const h = useDeviceHeading(visible, offset);
  useEffect(() => { if (visible && perm && !perm.granted && perm.canAskAgain !== false) requestPerm(); }, [visible, perm, requestPerm]);
  const loaded = useRef(false);
  useEffect(() => { AsyncStorage.getItem('arcOffset').then((v) => { setOffset(Number(v) || 0); loaded.current = true; }).catch(() => { loaded.current = true; }); }, []);
  useEffect(() => { if (loaded.current) AsyncStorage.setItem('arcOffset', String(offset)).catch(() => undefined); }, [offset]);
  useEffect(() => { if (!visible) { setShot(null); setLocked(null); setReady(false); setMsg(''); } }, [visible]);

  const live = h.heading !== null;
  const deg = wrap360(locked ?? (live ? h.heading! : manual));
  const r0 = luopanReading(deg);
  const r = lang === 'zh-Hant' ? deepTraditional(r0) : r0;
  const names = useMemo(() => MOUNTAINS.map((m) => (lang === 'zh-Hant' ? toTraditional(m) : m)), [lang]);
  const rel = facingRef !== undefined ? relativeRole(deg, facingRef) : undefined;
  const slotOff = slot?.rel !== undefined && slot.rel !== null && facingRef !== undefined ? Math.abs(((deg - (facingRef + slot.rel)) % 360 + 540) % 360 - 180) : 0;

  const status: string[] = [];
  if (h.error) status.push(t(h.error));
  else if (!live) status.push(t('正在读取罗盘…没有方向传感器时可用下方按钮手动对准'));
  else if (!h.upright) status.push(t('请把手机竖起来，摄像头对准要测的方向'));
  else if (Math.abs(h.roll) > 8) status.push(t('手机左右倾斜 {d}°，扶正后读数更准', { d: Math.round(Math.abs(h.roll)) }));
  if (h.interference) status.push(t('附近磁场异常（金属、磁铁或电器），读数可能偏差，请换个位置'));
  else if (h.accuracy !== null && h.accuracy < 2) status.push(t('方向精度偏低：远离金属和电器，把手机在空中画 8 字校准'));
  if (slot && slotOff > 45) status.push(t('当前方向与「{s}」相差 {d}°，请确认对准的方位', { s: t(slot.label), d: Math.round(slotOff) }));

  const capture = async () => {
    if (!cam.current || busy) return;
    setBusy(true); setMsg('');
    try {
      const d = deg, m = r0.facing.name, role = rel?.role;
      const pic = await cam.current.takePictureAsync({ quality: 0.85 });
      const big = await ImageManipulator.manipulateAsync(pic.uri, [{ resize: { width: 1200 } }], { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      const small = await ImageManipulator.manipulateAsync(pic.uri, [{ resize: { width: 480 } }], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      setShot({ uri: big.uri, dataUrl: `data:image/jpeg;base64,${big.base64}`, thumb: `data:image/jpeg;base64,${small.base64}`, deg: d, mountain: m, role, takenAt: Date.now() });
    } catch (e) { setMsg((e as Error).message || t('拍照失败')); }
    setBusy(false);
  };
  const step = (s: number) => { if (locked !== null) setLocked(wrap360(locked + s)); else setManual(wrap360(manual + s)); };
  const btn = (title: string, onPress: () => void, on = false, primary = false) => (
    <Pressable key={title} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ flex: 1, minHeight: 42, marginHorizontal: 4, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: primary ? '#b5302a' : on ? AMBER : 'rgba(255,255,255,.3)', backgroundColor: primary ? '#b5302a' : on ? 'rgba(255,209,102,.25)' : 'rgba(255,255,255,.12)' }}>
      <Text style={{ color: '#fff', fontSize: 14 }}>{t(title)}</Text>
    </Pressable>
  );
  const size = Math.min(W * 0.86, 360);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent presentationStyle="fullScreen">
      <View style={{ flex: 1, backgroundColor: '#0b0f13' }}>
        {perm?.granted ? <CameraView ref={cam} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} facing="back" onCameraReady={() => setReady(true)} />
          : <Text style={{ color: '#ddd', textAlign: 'center', marginTop: '45%', paddingHorizontal: 24 }}>{t('无法打开摄像头：请在系统设置里允许本应用使用相机。')}</Text>}
        <View style={{ position: 'absolute', top: ins.top, left: 0, right: 0 }} pointerEvents="none">
          <Tape deg={deg} names={names} />
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', top: ins.top + 64, bottom: 260, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={size} height={size} viewBox="-200 -200 400 400">
            <G rotation={-deg}>
              <Circle r={170} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth={1.2} />
              <Circle r={138} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth={1} />
              {names.map((m, i) => {
                const a = i * 15, rad = ((a - 90) * Math.PI) / 180, x = Math.cos(rad) * 154, y = Math.sin(rad) * 154;
                const on = m === r.facing.name, back = m === r.sitting.name;
                return <SvgText key={a} x={x} y={y + 6} fontSize={on || back ? 19 : 15} fontWeight={on || back ? '700' : '500'} textAnchor="middle" fill={on ? RED : back ? BLUE : '#fff'} stroke="rgba(0,0,0,.5)" strokeWidth={0.6} rotation={a} origin={`${x}, ${y}`}>{m}</SvgText>;
              })}
              {Array.from({ length: 24 }, (_, i) => { const a = i * 15 + 7.5, rad = ((a - 90) * Math.PI) / 180; return <Line key={i} x1={Math.cos(rad) * 138} y1={Math.sin(rad) * 138} x2={Math.cos(rad) * 170} y2={Math.sin(rad) * 170} stroke="rgba(255,255,255,.45)" />; })}
            </G>
            <G rotation={-h.roll}>
              <Line x1={-120} x2={-40} y1={0} y2={0} stroke={Math.abs(h.roll) < 3 ? '#7be08f' : AMBER} strokeWidth={2.5} />
              <Line x1={40} x2={120} y1={0} y2={0} stroke={Math.abs(h.roll) < 3 ? '#7be08f' : AMBER} strokeWidth={2.5} />
            </G>
            <Line x1={0} x2={0} y1={-200} y2={200} stroke="rgba(230,60,50,.85)" strokeWidth={1.6} />
            <Circle r={14} fill="none" stroke="rgba(230,60,50,.9)" strokeWidth={2} />
          </Svg>
        </View>

        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12 + ins.bottom, backgroundColor: 'rgba(8,11,14,.78)' }}>
          {slot && <Text style={{ color: '#e9e3d0', fontSize: 13, marginBottom: 2 }}>{t('正在拍')}：<Text style={{ fontWeight: '700' }}>{t(slot.label)}</Text>{slot.tip ? `　${t(slot.tip)}` : ''}</Text>}
          <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' }}>
            <Text style={{ color: '#b9c2c8', fontSize: 13 }}>{t('向')} </Text>
            <Text style={{ fontFamily: SERIF, fontSize: 38, color: RED, fontWeight: '700' }}>{r.facing.name}</Text>
            <Text style={{ color: '#fff', fontSize: 24, marginLeft: 8, fontVariant: ['tabular-nums'] }}>{deg.toFixed(1)}°</Text>
            <Text style={{ color: '#b9c2c8', fontSize: 13, marginLeft: 16 }}>{t('坐')} </Text>
            <Text style={{ fontFamily: SERIF, fontSize: 26, color: BLUE, fontWeight: '700' }}>{r.sitting.name}</Text>
          </View>
          <Text style={{ color: '#c9d1d6', fontSize: 12 }}>{t(r.facing.direction)} · {r.facing.palace}{t('宫')} · {r.facing.yuan}{t('龙')}{rel ? ` · ${t(rel.role)}` : ''}{locked !== null ? ` · ${t('已锁定')}` : ''}
            {locked === null && live && h.spread !== null ? <Text style={{ color: h.spread <= 1 ? '#7be08f' : AMBER }}>{'  '}{h.spread <= 1 ? t('读数稳定 ±{d}°', { d: h.spread }) : t('晃动 ±{d}°，稳住再锁定', { d: Math.round(h.spread) })}</Text> : null}</Text>
          {!!r.warning && <Text style={{ color: r.kongwang ? RED : AMBER, fontSize: 12, marginTop: 2 }}>{t(r.warning)}</Text>}
          {[...status, msg].filter(Boolean).map((s) => <Text key={s} style={{ color: AMBER, fontSize: 12, marginTop: 2 }}>{s}</Text>)}
          {(!live || locked !== null) && (
            <View style={{ flexDirection: 'row', marginTop: 8 }}>
              {[-15, -1, -0.1, 0.1, 1, 15].map((s) => btn(`${s > 0 ? '+' : ''}${s}°`, () => step(s)))}
            </View>
          )}
          {calib && (
            <View style={{ marginTop: 8 }}>
              <Text style={{ color: '#fff', fontSize: 12 }}>{t('校准偏差')} {offset > 0 ? '+' : ''}{offset}° · {t('与实体罗盘或地图上已知的道路走向对比，读数偏多少就反向调多少。')}</Text>
              <View style={{ flexDirection: 'row', marginTop: 6 }}>
                {[-1, -0.1, 0.1, 1].map((s) => btn(`${s > 0 ? '+' : ''}${s}`, () => setOffset((o) => Math.round((o + s) * 10) / 10)))}
                {btn('归零', () => setOffset(0))}
              </View>
            </View>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
            {btn(locked !== null ? '解锁' : '锁定', () => setLocked(locked !== null ? null : live && h.mean !== null ? h.mean : deg), locked !== null)}
            {btn('校准', () => setCalib(!calib), calib)}
            <Pressable onPress={capture} disabled={!ready || busy} accessibilityRole="button" accessibilityLabel={t('拍照')}
              style={{ width: 68, height: 68, borderRadius: 34, borderWidth: 4, borderColor: '#fff', padding: 4, marginHorizontal: 6, opacity: ready && !busy ? 1 : 0.4 }}>
              <View style={{ flex: 1, borderRadius: 30, backgroundColor: '#fff' }} />
            </Pressable>
            {onUse ? btn(useLabel, () => { onUse(deg); onClose(); }, false, true) : <View style={{ flex: 1 }} />}
            {btn('关闭', onClose)}
          </View>
        </View>

        {shot && (
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#0b0f13', paddingTop: ins.top + 12, paddingBottom: ins.bottom + 12, paddingHorizontal: 12 }}>
            <View style={{ flex: 1 }}>
              <Image source={{ uri: shot.uri }} style={{ flex: 1, borderRadius: 6 }} resizeMode="contain" />
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 10, backgroundColor: 'rgba(10,14,18,.62)' }}>
                <Text style={{ color: '#fff', fontFamily: SERIF, fontSize: 20, fontWeight: '700' }}>{t('向')}{shot.mountain} {shot.deg.toFixed(1)}°　{t('坐')}{luopanReading(shot.deg).sitting.name}</Text>
                <Text style={{ color: '#ddd', fontSize: 12 }}>{[slot ? t(slot.label) : '', shot.role ? t(shot.role) : '', new Date(shot.takenAt).toLocaleString()].filter(Boolean).join('　')}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', marginTop: 12 }}>
              {btn('重拍', () => setShot(null))}
              {btn('分享或保存', async () => { if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(shot.uri, { mimeType: 'image/jpeg', dialogTitle: t('保存图片') }); })}
              {onCapture ? btn('使用这张', () => { onCapture(shot); onClose(); }, false, true) : null}
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

function Tape({ deg, names }: { deg: number; names: string[] }) {
  const px = W / 80, x = (a: number) => W / 2 + (((a - deg + 540) % 360) - 180) * px;
  const items: React.ReactNode[] = [];
  for (let a = Math.ceil(deg - 40); a <= deg + 40; a++) {
    const n = wrap360(a), X = x(a), major = n % 5 === 0;
    items.push(<Line key={`t${a}`} x1={X} x2={X} y1={64} y2={major ? 50 : 56} stroke="rgba(255,255,255,.8)" strokeWidth={major ? 1.2 : 0.6} />);
    if (n % 15 === 0) items.push(<SvgText key={`m${a}`} x={X} y={28} textAnchor="middle" fontSize={18} fontWeight="700" fill="#fff">{names[n / 15]}</SvgText>);
    if (n % 10 === 0) items.push(<SvgText key={`d${a}`} x={X} y={46} textAnchor="middle" fontSize={9} fill="rgba(255,255,255,.8)">{String(n)}</SvgText>);
  }
  for (let b = Math.ceil((deg - 47.5) / 15) * 15 + 7.5; b <= deg + 40; b += 15) items.push(<Line key={`b${b}`} x1={x(b)} x2={x(b)} y1={6} y2={64} stroke="rgba(255,209,102,.6)" strokeWidth={0.9} />);
  return (
    <Svg width={W} height={64}>
      <Rect x={0} y={0} width={W} height={64} fill="rgba(10,14,18,.45)" />
      {items}
      <Polygon points={`${W / 2 - 6},0 ${W / 2 + 6},0 ${W / 2},9`} fill="#ff5a4e" />
      <Line x1={W / 2} x2={W / 2} y1={0} y2={64} stroke="#ff5a4e" strokeWidth={1.8} />
    </Svg>
  );
}
