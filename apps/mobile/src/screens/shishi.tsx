// 手机端：奇门遁甲 · 大六壬（默认以当前时刻起局，也可以指定时间）
import React, { useState } from 'react';
import { View } from 'react-native';
import { parseClock, validYmd } from '@yijing/client';
import { Btn, Choice, Err, Field, P, Screen, Seg, api, useApp, useLoad } from '../core';
import { ShishiBody } from '../results';


export function ShishiScreen() {
  const { t } = useApp();
  const [kind, setKind] = useState<'qimen' | 'liuren'>('qimen');
  const topics = useLoad(() => api.get('/api/qimen/topics'), []);
  const [topic, setTopic] = useState('事业');
  const [q, setQ] = useState('');
  const [rec, setRec] = useState<any>(null);
  const [err, setErr] = useState('');
  const [custom, setCustom] = useState(false);
  const [d, setD] = useState('');
  const [tm, setTm] = useState('');
  const pickCustom = (v: boolean) => {
    const n = new Date(), p = (x: number) => String(x).padStart(2, '0');
    if (v && !d) { setD(`${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`); setTm(`${p(n.getHours())}:${p(n.getMinutes())}`); }
    setCustom(v);
  };
  const run = async () => {
    setErr('');
    let at = new Date();
    if (custom) {
      const [y, m, day] = d.split(/\D+/).filter(Boolean).map(Number), hm = parseClock(tm);
      if (!validYmd(y, m, day) || y < 1901 || y > 2099) { setErr(t('日期写法不对，例如 2026-08-01')); return; }
      if (!hm) { setErr(t('时间写法不对，例如 08:00')); return; }
      at = new Date(y, m - 1, day, hm[0], hm[1]);
    }
    try { setRec({ kind, ...(await api.post(kind === 'qimen' ? '/api/qimen' : '/api/liuren', { question: q, topic, timeMs: at.getTime(), tzOffset: -at.getTimezoneOffset() })) }); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <Screen title="三式" sub="奇门遁甲 · 大六壬">
      <Seg value={kind} options={[['qimen', '奇门遁甲'], ['liuren', '大六壬']]} onChange={(v) => { setKind(v); setRec(null); }} />
      <Field label="所问之事" value={q} onChangeText={setQ} multiline />
      {kind === 'qimen' && <Choice label="事项类别" value={topic} options={(topics.data || []).map((x: any) => ({ v: x.key, l: t(x.key) }))} onChange={setTopic} />}
      <Seg value={custom ? '1' : '0'} options={[['0', '用现在的时间'], ['1', '指定时间']]} onChange={(v) => pickCustom(v === '1')} />
      {custom && <View style={{ flexDirection: 'row' }}>
        <View style={{ flex: 3, marginRight: 8 }}><Field label="日期" value={d} onChangeText={setD} placeholder="2026-08-01" keyboardType="numbers-and-punctuation" /></View>
        <View style={{ flex: 2 }}><Field label="起局时间" value={tm} onChangeText={setTm} placeholder="08:00" keyboardType="numbers-and-punctuation" /></View>
      </View>}
      {custom && <P small soft style={{ marginBottom: 8 }}>{t('一般以想到这件事、开口问的那一刻起局；也可以填约定见面或出发的时间。')}</P>}
      <Btn primary title={kind === 'qimen' ? '起奇门局' : '起六壬课'} onPress={run} />
      <Err msg={err} />
      {rec && <ShishiBody rec={rec} kind={rec.kind} />}
    </Screen>
  );
}
