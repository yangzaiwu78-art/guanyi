// 手机端：奇门遁甲 · 大六壬（以当前时刻起局）
import React, { useState } from 'react';
import { Btn, Choice, Err, Field, Screen, Seg, api, useApp, useLoad } from '../core';
import { ShishiBody } from '../results';


export function ShishiScreen() {
  const { t } = useApp();
  const [kind, setKind] = useState<'qimen' | 'liuren'>('qimen');
  const topics = useLoad(() => api.get('/api/qimen/topics'), []);
  const [topic, setTopic] = useState('事业');
  const [q, setQ] = useState('');
  const [rec, setRec] = useState<any>(null);
  const [err, setErr] = useState('');
  const run = async () => { setErr(''); try { setRec({ kind, ...(await api.post(kind === 'qimen' ? '/api/qimen' : '/api/liuren', { question: q, topic, tzOffset: -new Date().getTimezoneOffset() })) }); } catch (e) { setErr((e as Error).message); } };
  return (
    <Screen title="三式" sub="奇门遁甲 · 大六壬">
      <Seg value={kind} options={[['qimen', '奇门遁甲'], ['liuren', '大六壬']]} onChange={(v) => { setKind(v); setRec(null); }} />
      <Field label="所问之事" value={q} onChangeText={setQ} multiline />
      {kind === 'qimen' && <Choice label="事项类别" value={topic} options={(topics.data || []).map((x: any) => ({ v: x.key, l: t(x.key) }))} onChange={setTopic} />}
      <Btn primary title={kind === 'qimen' ? '起奇门局' : '起六壬课'} onPress={run} />
      <Err msg={err} />
      {rec && <ShishiBody rec={rec} kind={rec.kind} />}
    </Screen>
  );
}
