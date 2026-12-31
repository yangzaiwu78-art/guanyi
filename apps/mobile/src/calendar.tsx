// 手机端：月历、公历农历转换、二十四节气、人生运势曲线
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { Btn, Card, Err, Field, H, P, SERIF, Seg, api, styles, useApp, useLoad } from './core';

const WD = ['日', '一', '二', '三', '四', '五', '六'];

/** 月历：黄色为吉日，红点为不宜大事；格子里显示节日、节气或农历 */
export function MonthGrid({ ym, days, date, today, onPick, onShift }: { ym: string; days: any[] | null; date: string; today: string; onPick: (d: string) => void; onShift: (n: number) => void }) {
  const { c, t, lang } = useApp();
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5));
  const list = days?.[0]?.date.startsWith(ym) ? days : null;
  const n = new Date(y, m, 0).getDate(), first = new Date(y, m - 1, 1).getDay();
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Btn small title="‹" onPress={() => onShift(-1)} />
        <H>{lang === 'en' ? ym : `${y}${t('年')}${m}${t('月')}`}</H>
        <Btn small title="›" onPress={() => onShift(1)} />
      </View>
      <View style={{ flexDirection: 'row' }}>{WD.map((w) => <Text key={w} style={{ width: '14.28%', textAlign: 'center', fontSize: 12, color: c.soft, marginBottom: 4 }}>{lang === 'en' ? t(`周${w}`).slice(0, 3) : w}</Text>)}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {Array.from({ length: first }, (_, i) => <View key={`e${i}`} style={{ width: '14.28%' }} />)}
        {Array.from({ length: n }, (_, i) => {
          const id = `${ym}-${String(i + 1).padStart(2, '0')}`, d = list?.[i], on = id === date;
          const good = d && ['大吉', '吉'].includes(d.level), bad = d?.level === '不宜大事';
          const label = d ? d.festivals[0] || d.solarTerm || (d.lunarDay.endsWith('初一') ? d.lunarDay.replace('初一', '') : d.lunarDay.replace(/^.+月/, '')) : ' ';
          return (
            <Pressable key={id} onPress={() => onPick(id)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${id} ${d?.lunarDay || ''} ${d?.level || ''}`}
              style={{ width: '14.28%', height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 4, borderWidth: id === today ? 1 : 0, borderColor: c.red, backgroundColor: on ? c.ink : 'transparent' }}>
              <Text style={{ fontFamily: SERIF, fontSize: 17, color: on ? c.paper : good ? c.gold : c.ink, fontWeight: good ? '700' : '400' }}>{i + 1}</Text>
              <Text numberOfLines={1} style={{ fontSize: 10, color: on ? c.paper : d && (d.festivals.length || d.solarTerm) ? c.red : c.soft }}>{t(label.slice(0, 4))}</Text>
              {bad && <View style={{ position: 'absolute', top: 5, right: 7, width: 4, height: 4, borderRadius: 2, backgroundColor: c.red }} />}
            </Pressable>
          );
        })}
      </View>
      <P small soft style={{ marginTop: 4 }}>{t('黄色为吉日，带红点的日子不宜办大事。点日期看当天宜忌。')}</P>
    </View>
  );
}

/** 历法工具：公历农历互转、全年节气 */
export function CalendarTools({ onPick }: { onPick: (d: string) => void }) {
  const { c, t } = useApp();
  const now = new Date();
  const [cal, setCal] = useState<'solar' | 'lunar'>('solar');
  const [f, setF] = useState({ y: String(now.getFullYear()), m: String(now.getMonth() + 1), d: String(now.getDate()), leap: false });
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState('');
  const [jy, setJy] = useState(now.getFullYear());
  const [open, setOpen] = useState(false);
  const jq = useLoad(() => (open ? api.get<any[]>(`/api/calendar/jieqi?year=${jy}`) : Promise.resolve(null)), [jy, open]);
  const convert = async () => {
    setErr(''); setRes(null);
    try { setRes(await api.get(`/api/calendar/convert?calendar=${cal}&year=${encodeURIComponent(f.y)}&month=${encodeURIComponent(f.m)}&day=${encodeURIComponent(f.d)}${cal === 'lunar' && f.leap ? '&leap=1' : ''}`)); } catch (e) { setErr((e as Error).message); }
  };
  const iso = res && `${res.solar.year}-${String(res.solar.month).padStart(2, '0')}-${String(res.solar.day).padStart(2, '0')}`;
  return (
    <View style={{ marginTop: 16 }}>
      <H>{t('历法工具')}</H>
      <Card>
        <H>{t('公历农历转换')}</H>
        <Seg value={cal} options={[['solar', '公历转农历'], ['lunar', '农历转公历']]} onChange={(v) => { setCal(v); setRes(null); setErr(''); }} />
        <View style={{ flexDirection: 'row' }}>
          {([['y', '年份'], ['m', '月份'], ['d', '日期']] as const).map(([k, l]) => <View key={k} style={{ flex: 1, marginRight: 6 }}><Field label={l} keyboardType="number-pad" value={f[k]} onChangeText={(v) => setF({ ...f, [k]: v })} /></View>)}
        </View>
        <View style={styles.row}>
          <Btn primary title="转换" onPress={convert} />
          {cal === 'lunar' && <Btn title={`${f.leap ? '☑' : '☐'} ${t('闰月')}`} onPress={() => setF({ ...f, leap: !f.leap })} />}
        </View>
        <Err msg={err} />
        {res && <>
          <P style={{ fontFamily: SERIF }}>{t('公历')} {iso}{'\n'}{t('农历')} {res.lunar.text}（{t('属')}{t(res.lunar.zodiac)}）</P>
          <View style={[styles.row, { marginTop: 6 }]}><Btn small title="看这天黄历" onPress={() => onPick(iso)} /></View>
        </>}
      </Card>
      <Card>
        <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }}><H style={{ marginBottom: 0 }}>{t('二十四节气')} {open ? '▾' : '▸'}</H></Pressable>
        {open && <>
          <View style={[styles.row, { marginTop: 10 }]}><Btn small title="‹" onPress={() => setJy(Math.max(1901, jy - 1))} /><H style={{ marginRight: 8 }}>{jy}</H><Btn small title="›" onPress={() => setJy(Math.min(2099, jy + 1))} /></View>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            {(jq.data || []).map((x) => <Pressable key={x.name} onPress={() => onPick(String(x.time).slice(0, 10))} style={{ width: '48.5%', paddingVertical: 6, borderBottomWidth: 0.5, borderColor: c.line }}><Text style={{ color: c.ink }}>{t(x.name)}　<Text style={{ fontSize: 12, color: c.soft }}>{String(x.time).slice(5)}</Text></Text></Pressable>)}
          </View>
        </>}
      </Card>
    </View>
  );
}

/** 每年综合运势曲线：点图上任意位置切换到那一年 */
export function LifeCurve({ curve, year, onPick }: { curve: any[]; year: number; onPick: (y: number) => void }) {
  const { c, t } = useApp();
  const [w, setW] = useState(300);
  const H0 = 150, L = 24, R = 8, B = 22, T = 8;
  const x = (i: number) => L + (i / (curve.length - 1)) * (w - L - R);
  const y = (v: number) => T + (1 - (Math.min(100, Math.max(20, v)) - 20) / 80) * (H0 - T - B);
  const cur = curve.findIndex((p) => p.year === year);
  return (
    <View>
      <Pressable accessibilityLabel={t('每年综合运势评分曲线')} onLayout={(e) => setW(Math.max(200, e.nativeEvent.layout.width))}
        onPress={(e) => { const i = Math.round(((e.nativeEvent.locationX - L) / (w - L - R)) * (curve.length - 1)); onPick(curve[Math.min(curve.length - 1, Math.max(0, i))].year); }}>
        <Svg width={w} height={H0} pointerEvents="none">
          {[40, 60, 80].map((v) => <Line key={v} x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke={c.line} strokeWidth={1} />)}
          {[40, 60, 80].map((v) => <SvgText key={v} x={2} y={y(v) + 4} fontSize={10} fill={c.soft}>{String(v)}</SvgText>)}
          <Polyline points={curve.map((p, i) => `${x(i)},${y(p.overall)}`).join(' ')} fill="none" stroke={c.blue} strokeWidth={1.5} />
          {cur >= 0 && <Line x1={x(cur)} x2={x(cur)} y1={T} y2={H0 - B} stroke={c.red} strokeWidth={1} strokeDasharray="3 3" />}
          {cur >= 0 && <Circle cx={x(cur)} cy={y(curve[cur].overall)} r={4} fill={c.red} />}
          {curve.map((p, i) => (i % 20 === 0 ? <SvgText key={p.year} x={x(i)} y={H0 - 6} fontSize={10} fill={c.soft}>{`${p.age}${t('岁')}`}</SvgText> : null))}
        </Svg>
      </Pressable>
      {cur >= 0 && <P small>{year} {curve[cur].ganzhi}（{curve[cur].age}{t('岁')}）　{t('综合')} {curve[cur].overall}</P>}
      <P small soft>{t('点击曲线可切换流年。评分为命理规则计算的相对倾向，不代表确定的结果。')}</P>
    </View>
  );
}
