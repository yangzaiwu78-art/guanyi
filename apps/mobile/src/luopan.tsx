// 手机端罗盘：与网页端共用引擎中的盘面数据（luopanRings）与读数（luopanReading）
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Text as SvgText } from 'react-native-svg';
import { deepTraditional, huangquanNote, luopanReading, luopanRings } from '@yijing/engine';
import { Btn, P, SERIF, Seg, elColor, styles, useApp } from './core';

const R = 290;
const rad = (a: number) => ((a - 90) * Math.PI) / 180;
const pt = (a: number, r: number) => [Math.cos(rad(a)) * r, Math.sin(rad(a)) * r];
const norm = (a: number) => ((a % 360) + 360) % 360;
/** 盘外一圈的东南西北（及四隅）：0° 为北，顺时针 */
const M = 44; // 盘外留白，放方位字
const DIRS: Record<string, string[]> = { zh: ['北', '东北', '东', '东南', '南', '西南', '西', '西北'], 'zh-Hant': ['北', '東北', '東', '東南', '南', '西南', '西', '西北'], en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] };
export const dirLabels = (lang: string) => DIRS[lang] || DIRS.zh;
function wedge(a0: number, a1: number, r0: number, r1: number) {
  const [x0, y0] = pt(a0, r1), [x1, y1] = pt(a1, r1), [x2, y2] = pt(a1, r0), [x3, y3] = pt(a0, r0);
  return `M${x0} ${y0}A${r1} ${r1} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 0 0 ${x3} ${y3}Z`;
}

/**
 * 盘面的几百个刻度和文字只在语言或配色变化时重绘；读数变化（手机罗盘每秒多次）只更新指针和高亮，
 * 避免整盘重新渲染造成卡顿。
 */
const Rings = React.memo(function Rings({ rings, c }: { rings: ReturnType<typeof luopanRings>; c: ReturnType<typeof useApp>['c'] }) {
  return (
    <>
      {rings.map((ring) => {
        const r0 = ring.inner * R, r1 = ring.outer * R, rm = (r0 + r1) / 2;
        const base = ring.key === 'di' ? 19 : ring.key === 'xiantian' ? 20 : ring.key === 'jieqi' ? 11 : ring.key === 'yuan' ? 10 : ring.key === 'long72' ? 9 : ring.key === 'huangquan' ? 11 : ring.key === 'shuangshan' || ring.key === 'basha' ? 12 : 14;
        const fs = Math.min(base, (r1 - r0) * 0.72); // 完整盘各层较窄，字号随层宽收小
        const k = Math.min(1, (r1 - r0) / 35);
        return (
          <G key={ring.key}>
            <Circle r={r1} fill="none" stroke={c.line} strokeWidth={ring.key === 'di' ? 1.4 : 0.8} />
            {ring.divisions.map((a) => { const [x0, y0] = pt(a, r0), [x1, y1] = pt(a, r1); return <Line key={a} x1={x0} y1={y0} x2={x1} y2={y1} stroke={c.line} strokeWidth={0.8} />; })}
            {ring.key === 'deg'
              ? Array.from({ length: 72 }, (_, i) => { const a = i * 5; const [x0, y0] = pt(a, r0), [x1, y1] = pt(a, r0 + (a % 10 === 0 ? 12 : 7) * k); return <Line key={a} x1={x0} y1={y0} x2={x1} y2={y1} stroke={a % 90 === 0 ? c.red : c.soft} strokeWidth={0.8} />; })
              : null}
            {ring.labels.map((l, i) => {
              const [x, y] = pt(l.angle, ring.key === 'deg' ? r1 - 9 : rm);
              return (
                <SvgText key={i} x={x} y={y + fs / 3} fontSize={ring.key === 'deg' ? 9.5 : fs} fontWeight={l.strong ? '700' : '400'} textAnchor="middle"
                  fill={l.element ? elColor(c, l.element) : ring.key === 'basha' || ring.key === 'huangquan' ? c.red : ring.key === 'long72' ? (l.strong ? c.red : c.soft) : ring.key === 'jieqi' || ring.key === 'deg' ? c.soft : c.ink} rotation={l.angle} origin={`${x}, ${y}`}>
                  {ring.key === 'houtian' ? `${l.text}${l.sub}` : l.text}
                </SvgText>
              );
            })}
          </G>
        );
      })}
    </>
  );
});

/** 手机罗盘读数节流：变化小于 0.3° 或间隔不到 80ms 的读数不刷新界面 */
export function headingThrottle(set: (d: number) => void) {
  let last = 0, lastDeg = -999;
  return (h: { magHeading: number }) => {
    const d = Math.round(h.magHeading * 10) / 10;
    const now = Date.now();
    const diff = Math.abs(((d - lastDeg + 540) % 360) - 180);
    if (now - last < 80 || diff < 0.3) return;
    last = now; lastDeg = d; set(d);
  };
}

export function LuopanView({ deg, onChange, size = 340, background }: { deg: number; onChange: (d: number) => void; size?: number; background?: React.ReactNode }) {
  const { c, t, lang } = useApp();
  const [full, setFull] = useState(false);
  const rings = useMemo(() => (lang === 'zh-Hant' ? deepTraditional(luopanRings(full)) : luopanRings(full)), [lang, full]);
  const [rotate, setRotate] = useState<'north' | 'facing'>('north');
  const r = lang === 'zh-Hant' ? deepTraditional(luopanReading(deg)) : luopanReading(deg);
  const set = (v: number) => onChange(Math.round(norm(v) * 10) / 10);
  const fC = norm(deg - r.facing.offset);
  const rot = rotate === 'facing' || background ? -deg : 0; // 实景模式固定「向在上」
  const [fx, fy] = pt(deg, R + 4), [sx, sy] = pt(deg + 180, R + 4);
  const diRing = rings.find((x) => x.key === 'di');
  return (
    <View>
      <Seg value={rotate} options={[['north', '北在上'], ['facing', '向在上']]} onChange={setRotate} />
      <Seg value={full ? 'full' : 'std'} options={[['std', '标准盘'], ['full', '完整盘']]} onChange={(v) => setFull(v === 'full')} />
      <View style={{ alignItems: 'center' }}>
        {background && (() => { const d = (size * 2 * (R + 12)) / (2 * R + 2 * M); return <View style={{ position: 'absolute', top: (size - d) / 2, width: d, height: d, borderRadius: d / 2, overflow: 'hidden' }}>{background}</View>; })()}
        <Svg width={size} height={size} viewBox={`${-R - M} ${-R - M} ${2 * R + 2 * M} ${2 * R + 2 * M}`}>
          <Circle r={R + 12} fill={c.paper} fillOpacity={background ? 0.25 : 1} stroke={c.tu} strokeWidth={3} />
          <G rotation={rot}>
            <Rings rings={rings} c={c} />
            {diRing && <><Path d={wedge(fC - 7.5, fC + 7.5, diRing.inner * R, diRing.outer * R)} fill={c.red} fillOpacity={0.16} /><Path d={wedge(fC + 172.5, fC + 187.5, diRing.inner * R, diRing.outer * R)} fill={c.blue} fillOpacity={0.16} /></>}
            <Circle r={0.15 * R} fill={c.bg} stroke={c.line} />
            <Polygon points={`0,${-0.15 * R + 9} 5,0 0,${0.15 * R - 9} -5,0`} fill={c.soft} />
            <Polygon points={`0,${-0.15 * R + 9} 5,0 -5,0`} fill={c.red} />
            <Line x1={0} y1={0} x2={fx} y2={fy} stroke={c.red} strokeWidth={2.4} />
            <Line x1={0} y1={0} x2={sx} y2={sy} stroke={c.ink} strokeWidth={1.6} />
            {dirLabels(lang).map((txt, i) => {
              const main = i % 2 === 0;
              const [x, y] = pt(i * 45, R + 29);
              return <SvgText key={i} x={x} y={y + (main ? 8 : 5)} fontSize={main ? 24 : 14} fontWeight={main ? '700' : '400'} fontFamily={SERIF} textAnchor="middle" fill={i === 0 ? c.red : main ? c.ink : c.soft} rotation={-rot} origin={`${x}, ${y}`}>{txt}</SvgText>;
            })}
          </G>
        </Svg>
      </View>
      <Text style={{ fontFamily: SERIF, fontSize: 22, fontWeight: '700', color: c.ink, textAlign: 'center' }}>{r.text}</Text>
      <Text style={{ fontFamily: SERIF, fontSize: 30, color: c.red, textAlign: 'center' }}>{deg.toFixed(1)}°</Text>
      {!!r.warning && <P small style={{ color: r.kongwang ? c.red : c.soft, textAlign: 'center' }}>{t(r.warning)}</P>}
      <P small soft style={{ textAlign: 'center' }}>{t('人盘中针')}：{t('坐')}{r.renPan.sitting}{t('向')}{r.renPan.facing} · {t('天盘缝针')}：{t('坐')}{r.tianPan.sitting}{t('向')}{r.tianPan.facing}</P>
      <P small soft style={{ textAlign: 'center' }}>{r.facing.yuan}{t('龙')} · {r.facing.yang ? t('阳') : t('阴')} · {r.houseGua} · {t('向首节气')} {r.jieqi}</P>
      <P small style={{ textAlign: 'center' }}>{t('八煞')}：{t('坐')}{r.sitting.palace}{t('宫')}，{t('忌')}<Text style={{ color: c.red, fontWeight: '700' }}>{r.basha}</Text>{t('方来龙、来水、开门')}</P>
      <P small style={{ textAlign: 'center' }}>{t('黄泉')}：{r.huangquan ? <>{r.facing.name}{t('向')}，<Text style={{ color: c.red, fontWeight: '700' }}>{huangquanNote(r.facing.name) || `忌${r.huangquan}方来水、去水`}</Text></> : t('地支向不论四路黄泉')}</P>
      <P small style={{ textAlign: 'center' }}>{t('穿山七十二龙')}：{t('坐山')} {r.long72.empty ? <Text style={{ color: c.red }}>{t('空位（不宜）')}</Text> : <>{r.long72.text}{r.long72.zhubao ? `（${t('丙庚珠宝，传统取用')}）` : `（${t('非丙庚旬')}）`}</>}</P>
      {full && <P small soft style={{ textAlign: 'center' }}>{t('完整盘由内向外')}：{rings.map((x) => t(x.name)).join(' · ')}{t('。红字为八煞、黄泉与七十二龙中的丙庚珠宝线。')}</P>}
      <View style={[styles.row, { justifyContent: 'center', marginTop: 6 }]}>
        {[-15, -1, -0.1, 0.1, 1, 15].map((s) => <Btn key={s} small title={`${s > 0 ? '+' : ''}${s}°`} onPress={() => set(deg + s)} />)}
      </View>
    </View>
  );
}
