// 手机端实景罗盘：全屏摄像头 + 二十四山刻度带 + 盘面准星，摄像头所对即为「向」。
// 可锁定读数、校准偏差、拍照（照片附带方位），给阴宅/阳宅按方位拍照用。
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, Image, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Sharing from 'expo-sharing';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MOUNTAINS, bazhaiArcs, deepTraditional, directionInfo, ganzhiYearAt, luopanReading, relativeRole, toTraditional, wrap360, yearArcs, type ArArc } from '@yijing/engine';
import { SERIF, useApp } from './core';
import { useDeviceHeading } from './heading';

export interface MShot { uri: string; dataUrl: string; thumb: string; deg: number; mountain: string; role?: string; takenAt: number }
export interface MSlot { key: string; label: string; tip?: string; rel?: number | null }

const W = Dimensions.get('window').width;
const RED = '#ff6b5e', BLUE = '#9fd3e0', AMBER = '#ffd166';
const TONE_FILL: Record<ArArc['tone'], string> = { bad: 'rgba(230,70,60,.45)', warn: 'rgba(255,190,60,.4)', good: 'rgba(110,210,140,.35)' };
const HOUTIAN: [string, string, number][] = [['坎', '☵', 0], ['艮', '☶', 45], ['震', '☳', 90], ['巽', '☴', 135], ['离', '☲', 180], ['坤', '☷', 225], ['兑', '☱', 270], ['乾', '☰', 315]];
const MARK_LABELS = ['大门', '水口', '来水', '路冲', '尖角', '电塔', '山峰', '窗'];
const arcSpan = (a: ArArc) => wrap360(a.to - a.from) || 360;
function ArcBand({ a, r1, r2, label }: { a: ArArc; r1: number; r2: number; label: string }) {
  const span = arcSpan(a), large = span > 180 ? 1 : 0;
  const p = (deg: number, r: number) => { const rad = ((deg - 90) * Math.PI) / 180; return `${Math.cos(rad) * r} ${Math.sin(rad) * r}`; };
  const d = `M ${p(a.from, r2)} A ${r2} ${r2} 0 ${large} 1 ${p(a.from + span, r2)} L ${p(a.from + span, r1)} A ${r1} ${r1} 0 ${large} 0 ${p(a.from, r1)} Z`;
  const mid = a.from + span / 2, rad = ((mid - 90) * Math.PI) / 180, x = Math.cos(rad) * ((r1 + r2) / 2), y = Math.sin(rad) * ((r1 + r2) / 2);
  return <G><Path d={d} fill={TONE_FILL[a.tone]} stroke="rgba(255,255,255,.25)" strokeWidth={0.6} /><SvgText x={x} y={y + 4} fontSize={12} textAnchor="middle" fill="#fff" rotation={mid} origin={`${x}, ${y}`}>{label}</SvgText></G>;
}

export function ArCompassModal({ visible, onClose, onUse, onCapture, slot, facingRef, initial = 180, useLabel = '用作向首' }: {
  visible: boolean; onClose: () => void; onUse?: (d: number) => void; onCapture?: (s: MShot) => void;
  slot?: MSlot; facingRef?: number; initial?: number; useLabel?: string;
}) {
  const { t, lang } = useApp();
  const ins = useSafeAreaInsets();
  const [perm, requestPerm] = useCameraPermissions();
  const cam = useRef<any>(null);
  const [ready, setReady] = useState(false);
  // 摄像头只在弹窗完全打开后挂载、关闭前先卸载：反复开关时避免相机会话还没释放就又建一个（iOS 上会闪退）
  const [camOn, setCamOn] = useState(false);
  const closing = useRef(false);
  const close = (after?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    setCamOn(false); setReady(false);
    setTimeout(() => { after?.(); onClose(); }, 120);
  };
  const [offset, setOffset] = useState(0);
  const [locked, setLocked] = useState<number | null>(null);
  const [manual, setManual] = useState(initial);
  const [panel, setPanel] = useState<'' | 'calib' | 'layers' | 'mark' | 'info'>('');
  const calib = panel === 'calib';
  const [layers, setLayers] = useState({ gua: true, year: true, bazhai: true });
  const [house, setHouse] = useState<number | undefined>(facingRef);
  const [marks, setMarks] = useState<{ deg: number; label: string }[]>([]);
  const [shot, setShot] = useState<MShot | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const h = useDeviceHeading(visible, offset);
  useEffect(() => { if (visible && perm && !perm.granted && perm.canAskAgain !== false) requestPerm(); }, [visible, perm, requestPerm]);
  const loaded = useRef(false);
  useEffect(() => { AsyncStorage.getItem('arcOffset').then((v) => { setOffset(Number(v) || 0); loaded.current = true; }).catch(() => { loaded.current = true; }); }, []);
  useEffect(() => { if (loaded.current) AsyncStorage.setItem('arcOffset', String(offset)).catch(() => undefined); }, [offset]);
  useEffect(() => {
    if (!visible) { setShot(null); setLocked(null); setReady(false); setMsg(''); setCamOn(false); }
    else closing.current = false;
  }, [visible]);

  const live = h.heading !== null;
  const deg = wrap360(locked ?? (live ? h.heading! : manual));
  const r0 = luopanReading(deg);
  const r = lang === 'zh-Hant' ? deepTraditional(r0) : r0;
  const names = useMemo(() => MOUNTAINS.map((m) => (lang === 'zh-Hant' ? toTraditional(m) : m)), [lang]);
  const rel = facingRef !== undefined ? relativeRole(deg, facingRef) : house !== undefined && house !== deg ? relativeRole(deg, house) : undefined;
  const gy = useMemo(() => ganzhiYearAt().year, []);
  const yArcs = useMemo(() => yearArcs(gy), [gy]);
  const bArcs = useMemo(() => (house !== undefined ? bazhaiArcs(house) : []), [house]);
  const arcs = [...(layers.year ? yArcs : []), ...(layers.bazhai ? bArcs : [])];
  const info = directionInfo(deg, { year: gy, facingDeg: house });
  const tr = (x: string) => (lang === 'zh-Hant' ? toTraditional(x) : x);
  const sens = live ? [h.sensors.mag && t('罗盘'), h.sensors.gyro && t('陀螺仪'), h.sensors.accel && t('加速度计')].filter(Boolean).join(' + ') : '';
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
    if (!cam.current || busy || !camOn || closing.current) return;
    setBusy(true); setMsg('');
    try {
      const d = deg, m = r0.facing.name, role = rel?.role;
      const pic = await cam.current.takePictureAsync({ quality: 0.7 });
      const big = await ImageManipulator.manipulateAsync(pic.uri, [{ resize: { width: 1200 } }], { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      // 缩略图从已缩小的图再缩，不再解码整张原图，省内存
      const small = await ImageManipulator.manipulateAsync(big.uri, [{ resize: { width: 480 } }], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true });
      if (closing.current) return;
      setShot({ uri: big.uri, dataUrl: `data:image/jpeg;base64,${big.base64}`, thumb: `data:image/jpeg;base64,${small.base64}`, deg: d, mountain: m, role, takenAt: Date.now() });
    } catch (e) { if (!closing.current) setMsg((e as Error).message || t('拍照失败')); }
    finally { setBusy(false); }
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
    <Modal visible={visible} animationType="slide" onRequestClose={() => close()} onShow={() => { closing.current = false; setCamOn(true); }} statusBarTranslucent presentationStyle="fullScreen">
      <View style={{ flex: 1, backgroundColor: '#0b0f13' }}>
        {perm?.granted ? (camOn && !shot ? <CameraView ref={cam} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} facing="back" onCameraReady={() => setReady(true)} /> : null)
          : <Text style={{ color: '#ddd', textAlign: 'center', marginTop: '45%', paddingHorizontal: 24 }}>{t('无法打开摄像头：请在系统设置里允许本应用使用相机。')}</Text>}
        <View style={{ position: 'absolute', top: ins.top, left: 0, right: 0 }} pointerEvents="none">
          <Tape deg={deg} names={names} arcs={arcs} marks={marks.map((m) => ({ ...m, label: tr(m.label) }))} />
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', top: ins.top + 64, bottom: 260, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={size} height={size} viewBox="-228 -228 456 456">
            <G rotation={-deg}>
              {arcs.map((a, i) => <ArcBand key={i} a={a} r1={a.kind === 'bazhai' ? 172 : 189} r2={a.kind === 'bazhai' ? 187 : 204} label={tr(a.label.replace(/（.*）/, ''))} />)}
              {layers.gua && HOUTIAN.map(([n, sym, a]) => { const rad = ((a - 90) * Math.PI) / 180, x = Math.cos(rad) * 118, y = Math.sin(rad) * 118; return <SvgText key={n} x={x} y={y + 5} fontSize={13} textAnchor="middle" fill="rgba(255,236,190,.95)" rotation={a} origin={`${x}, ${y}`}>{`${sym}${tr(n)}`}</SvgText>; })}
              {layers.gua && <Circle r={100} fill="none" stroke="rgba(255,255,255,.25)" />}
              {marks.map((m, i) => { const rad = ((m.deg - 90) * Math.PI) / 180, x = Math.cos(rad) * 214, y = Math.sin(rad) * 214; return <G key={`k${i}`}><Circle cx={x} cy={y} r={5} fill="#5ec8ff" stroke="#fff" /><SvgText x={x} y={y - 8} fontSize={11} textAnchor="middle" fill="#fff" rotation={m.deg} origin={`${x}, ${y}`}>{tr(m.label)}</SvgText></G>; })}
              {house !== undefined && (() => { const rad = ((house - 90) * Math.PI) / 180; return <Line x1={0} y1={0} x2={Math.cos(rad) * 136} y2={Math.sin(rad) * 136} stroke={AMBER} strokeWidth={1.6} strokeDasharray="5 4" />; })()}
              <Circle r={170} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth={1.2} />
              <Circle r={138} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth={1} />
              {names.map((m, i) => {
                const a = i * 15, rad = ((a - 90) * Math.PI) / 180, x = Math.cos(rad) * 154, y = Math.sin(rad) * 154;
                const on = m === r.facing.name, back = m === r.sitting.name;
                return <SvgText key={a} x={x} y={y + 6} fontSize={on || back ? 19 : 15} fontWeight={on || back ? '700' : '500'} textAnchor="middle" fill={on ? RED : back ? BLUE : '#fff'} stroke="rgba(0,0,0,.5)" strokeWidth={0.6} rotation={a} origin={`${x}, ${y}`}>{m}</SvgText>;
              })}
              {Array.from({ length: 24 }, (_, i) => { const a = i * 15 + 7.5, rad = ((a - 90) * Math.PI) / 180; return <Line key={i} x1={Math.cos(rad) * 138} y1={Math.sin(rad) * 138} x2={Math.cos(rad) * 170} y2={Math.sin(rad) * 170} stroke="rgba(255,255,255,.45)" />; })}
            </G>
            <G rotation={-h.roll} y={Math.max(-60, Math.min(60, (h.elevation || 0) * 2))}>
              <Line x1={-120} x2={-40} y1={0} y2={0} stroke={Math.abs(h.roll) < 3 ? '#7be08f' : AMBER} strokeWidth={2.5} />
              <Line x1={40} x2={120} y1={0} y2={0} stroke={Math.abs(h.roll) < 3 ? '#7be08f' : AMBER} strokeWidth={2.5} />
            </G>
            <Line x1={0} x2={0} y1={-228} y2={228} stroke="rgba(230,60,50,.85)" strokeWidth={1.6} />
            <Circle r={14} fill="none" stroke="rgba(230,60,50,.9)" strokeWidth={2} />
          </Svg>
        </View>

        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12 + ins.bottom, backgroundColor: 'rgba(8,11,14,.78)' }}>
          <ScrollView style={{ maxHeight: Dimensions.get('window').height * 0.34 }} keyboardShouldPersistTaps="handled">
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
          <Text style={{ color: '#c9d1d6', fontSize: 12 }}>{live ? `${(h.elevation || 0) >= 0 ? t('仰') : t('俯')} ${Math.abs(Math.round(h.elevation || 0))}°` : ''}{live && h.spread !== null && locked === null ? `  ${h.spread <= 1 ? t('读数稳定 ±{d}°', { d: h.spread }) : t('晃动 ±{d}°，稳住再锁定', { d: Math.round(h.spread) })}` : ''}{sens ? `  ${sens}` : ''}</Text>
          {info.year.length > 0 && <Text style={{ color: '#ffb4a8', fontSize: 12, marginTop: 2 }}>{gy}{t('年')}：{info.year.map(tr).join('、')}。{t(info.advice)}</Text>}
          {!!info.bazhai && <Text style={{ color: info.bazhai.good ? '#7be08f' : '#ffb4a8', fontSize: 12, marginTop: 2 }}>{t('八宅')}：{t('此方为')}{tr(info.bazhai.star)}{info.bazhai.good ? t('（吉）') : t('（凶）')}</Text>}
          {!!r.warning && <Text style={{ color: r.kongwang ? RED : AMBER, fontSize: 12, marginTop: 2 }}>{t(r.warning)}</Text>}
          {panel === 'layers' && (
            <View style={{ marginTop: 8 }}>
              <View style={{ flexDirection: 'row' }}>
                {([['gua', '八卦'], ['year', `${gy}年吉凶方`], ['bazhai', '八宅吉凶方']] as const).map(([k, l]) => btn(`${(layers as any)[k] ? '☑' : '☐'} ${t(l)}`, () => setLayers({ ...layers, [k]: !(layers as any)[k] }), (layers as any)[k]))}
              </View>
              <View style={{ flexDirection: 'row', marginTop: 6 }}>{btn('以当前方向为宅向', () => setHouse(deg))}</View>
              <Text style={{ color: '#c9d1d6', fontSize: 12, marginTop: 4 }}>{house !== undefined ? `${t('宅向')}：${tr(luopanReading(house).text)}（${house.toFixed(1)}°），${tr(luopanReading(house).houseGua)}。${t('转动手机，彩色弧段即各方吉凶。')}` : t('先对准大门外（向首）点「以当前方向为宅向」，盘面会标出八宅吉凶方。')}</Text>
            </View>
          )}
          {panel === 'mark' && (
            <View style={{ marginTop: 8 }}>
              <Text style={{ color: '#c9d1d6', fontSize: 12 }}>{t('把准星对准目标，点名称即记下方位')}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
                {MARK_LABELS.map((l) => <Pressable key={l} onPress={() => setMarks((m) => [...m, { deg, label: l }].slice(-20))} style={{ paddingHorizontal: 10, paddingVertical: 6, margin: 3, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,.3)' }}><Text style={{ color: '#fff', fontSize: 13 }}>{t(l)}</Text></Pressable>)}
              </View>
              {marks.map((m, i) => (
                <Pressable key={i} onPress={() => setMarks(marks.filter((_, j) => j !== i))}>
                  <Text style={{ color: '#bfe9ff', fontSize: 12 }}>{t(m.label)}：{tr(luopanReading(m.deg).facing.name)} {m.deg.toFixed(1)}°{house !== undefined ? `（${t(relativeRole(m.deg, house).role)}）` : ''}　✕</Text>
                </Pressable>
              ))}
            </View>
          )}
          {panel === 'info' && (
            <View style={{ marginTop: 8 }}>
              <Text style={{ color: '#dfe6ea', fontSize: 12 }}>{tr(info.mountain)}{t('山')}：{t('五行')}{info.element}，{info.yang ? t('阳') : t('阴')}，{info.yuan}{t('元龙')}，{t('属')}{info.palace}{t('卦')}（{t(info.direction)}）</Text>
              <Text style={{ color: '#dfe6ea', fontSize: 12 }}>{t('三盘')}：{t('地盘正针')}{r.facing.name}，{t('人盘中针')}{r.renPan.facing}，{t('天盘缝针')}{r.tianPan.facing}；{t('节气')} {r.jieqi}</Text>
              <Text style={{ color: '#dfe6ea', fontSize: 12 }}>{t('偏离本山中线')} {r0.facing.offset > 0 ? '+' : ''}{r0.facing.offset.toFixed(1)}°{r.jian ? `（${t('兼向')}：${r.text}）` : ''}</Text>
              <Text style={{ color: '#dfe6ea', fontSize: 12 }}>{t('传感器')}：{sens || t('无')}{h.sensors.gyro ? `；${t('陀螺仪融合中，转动跟手、读数更稳')}` : ''}</Text>
            </View>
          )}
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
          </ScrollView>
          <View style={{ flexDirection: 'row', marginTop: 8 }}>
            {([['layers', '图层'], ['mark', marks.length ? `标记 ${marks.length}` : '标记'], ['info', '详情'], ['calib', '校准']] as const).map(([k, l]) => (
              <Pressable key={k} onPress={() => setPanel(panel === k ? '' : k)} accessibilityRole="button" accessibilityState={{ selected: panel === k }}
                style={{ paddingHorizontal: 12, paddingVertical: 6, marginRight: 6, borderRadius: 6, borderWidth: 1, borderColor: panel === k ? AMBER : 'rgba(255,255,255,.25)', backgroundColor: panel === k ? 'rgba(255,209,102,.22)' : 'transparent' }}>
                <Text style={{ color: '#fff', fontSize: 13 }}>{t(l)}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
            {btn(locked !== null ? '解锁' : '锁定', () => setLocked(locked !== null ? null : live && h.mean !== null ? h.mean : deg), locked !== null)}
            <Pressable onPress={capture} disabled={!ready || busy} accessibilityRole="button" accessibilityLabel={t('拍照')}
              style={{ width: 68, height: 68, borderRadius: 34, borderWidth: 4, borderColor: '#fff', padding: 4, marginHorizontal: 6, opacity: ready && !busy ? 1 : 0.4 }}>
              <View style={{ flex: 1, borderRadius: 30, backgroundColor: '#fff' }} />
            </Pressable>
            {onUse ? btn(useLabel, () => { const d = deg; close(() => onUse(d)); }, false, true) : <View style={{ flex: 1 }} />}
            {btn('关闭', () => close())}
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
              {btn('重拍', () => { setReady(false); setShot(null); })}
              {btn('分享或保存', async () => { if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(shot.uri, { mimeType: 'image/jpeg', dialogTitle: t('保存图片') }); })}
              {onCapture ? btn('使用这张', () => { const s = shot; close(() => onCapture(s)); }, false, true) : null}
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

function Tape({ deg, names, arcs, marks }: { deg: number; names: string[]; arcs: ArArc[]; marks: { deg: number; label: string }[] }) {
  const px = W / 80, x = (a: number) => W / 2 + (((a - deg + 540) % 360) - 180) * px;
  const items: React.ReactNode[] = [];
  arcs.forEach((a, i) => {
    for (const shift of [-360, 0, 360]) {
      const x0 = W / 2 + (a.from + shift - deg) * px, x1 = x0 + arcSpan(a) * px;
      if (x1 < 0 || x0 > W) continue;
      items.push(<Rect key={`a${i}${shift}`} x={x0} y={a.kind === 'year' ? 52 : 58} width={x1 - x0} height={6} fill={TONE_FILL[a.tone]} />);
    }
  });
  marks.forEach((m, i) => { const X = x(m.deg); if (X < 0 || X > W) return; items.push(<G key={`k${i}`}><Polygon points={`${X - 5},34 ${X + 5},34 ${X},42`} fill="#5ec8ff" /><SvgText x={X} y={33} fontSize={9} textAnchor="middle" fill="#bfe9ff">{m.label}</SvgText></G>); });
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
