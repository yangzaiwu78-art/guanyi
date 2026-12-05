// 手机端：奇门遁甲 · 大六壬（以当前时刻起局）
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Ask, Btn, Card, Choice, Err, Field, H, P, Reading, SERIF, Screen, Seg, TxNote, api, styles, useApp, useLoad, useTx } from '../core';
import { InsightCards } from '../insight';

const GRID = [4, 9, 2, 3, 5, 7, 8, 1, 6];

export function ShishiScreen() {
  const { c, t } = useApp();
  const x = useTx();
  const [kind, setKind] = useState<'qimen' | 'liuren'>('qimen');
  const topics = useLoad(() => api.get('/api/qimen/topics'), []);
  const [topic, setTopic] = useState('事业');
  const [q, setQ] = useState('');
  const [rec, setRec] = useState<any>(null);
  const [err, setErr] = useState('');
  const run = async () => { setErr(''); try { setRec({ kind, ...(await api.post(kind === 'qimen' ? '/api/qimen' : '/api/liuren', { question: q, topic, tzOffset: -new Date().getTimezoneOffset() })) }); } catch (e) { setErr((e as Error).message); } };
  const r = rec?.result;
  const mk = (itemKey: string, label: string, value?: string, basis?: string) => ({ kind: rec.kind, refId: rec.id, itemKey, label, value, basis });
  return (
    <Screen title="三式" sub="奇门遁甲 · 大六壬">
      <Seg value={kind} options={[['qimen', '奇门遁甲'], ['liuren', '大六壬']]} onChange={(v) => { setKind(v); setRec(null); }} />
      <Field label="所问之事" value={q} onChangeText={setQ} multiline />
      {kind === 'qimen' && <Choice label="事项类别" value={topic} options={(topics.data || []).map((x: any) => ({ v: x.key, l: t(x.key) }))} onChange={setTopic} />}
      <Btn primary title={kind === 'qimen' ? '起奇门局' : '起六壬课'} onPress={run} />
      <Err msg={err} />
      {r && rec.kind === 'qimen' && (
        <Card>
          <TxNote />
          <P small soft>{r.ganzhi.day}{t('日')} {r.ganzhi.hour}{t('时')} · {x(r.juName)} · {t('值符')}{r.zhiFu} · {t('值使')}{r.zhiShi}</P>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderColor: c.line }}>
            {GRID.map((pn) => {
              const p = r.palaces.find((z: any) => z.palace === pn);
              const col = p.luck === '吉' ? c.gold : p.luck === '凶' ? c.red : c.ink;
              return (
                <View key={pn} style={{ width: '33.33%', padding: 4, borderWidth: 0.5, borderColor: c.line, minHeight: 96 }}>
                  {pn === 5 ? <Text style={{ fontFamily: SERIF, color: c.ink, textAlign: 'center', marginTop: 24 }}>{p.earth}</Text> : <>
                    <Text style={{ fontSize: 11, color: c.soft }}>{t(p.god)}</Text>
                    <Text style={{ fontFamily: SERIF, color: col }}>{t(p.star)} <Text style={{ color: c.red }}>{p.heaven}</Text></Text>
                    <Text style={{ fontFamily: SERIF, color: col }}>{t(p.gate)} <Text style={{ color: c.ink }}>{p.earth}</Text></Text>
                    <Text style={{ fontSize: 10, color: c.soft }}>{t(p.direction)}{p.kong ? ` ${t('空')}` : ''}{p.horse ? ` ${t('马')}` : ''}</Text>
                  </>}
                </View>
              );
            })}
          </View>
          {r.advice && <P small style={{ marginTop: 6 }}>{x(r.advice.note)} · {t('吉方')}：{r.advice.goodDirections.join('、') || '—'}</P>}
        </Card>
      )}
      {r && rec.kind === 'liuren' && (
        <Card>
          <TxNote />
          <P small soft>{r.dayGz}{t('日')} {r.hourGz}{t('时')} · {t('月将')}{r.yueJiang.branch} · {t(r.method)}</P>
          <View style={[styles.row, { justifyContent: 'space-around', marginVertical: 6 }]}>
            {[...r.ke].reverse().map((k: any) => <View key={k.index} style={{ alignItems: 'center' }}><Text style={{ fontFamily: SERIF, fontSize: 18, color: c.ink }}>{k.upperName}</Text><Text style={{ fontFamily: SERIF, fontSize: 18, color: c.soft }}>{k.lowerLabel}</Text></View>)}
          </View>
          {r.sanchuan.map((s: any) => <View key={s.pos} style={styles.row}><P style={{ flex: 1 }}>{t(s.pos)} <Text style={{ fontFamily: SERIF }}>{s.branch}</Text> · {t(s.liuqin)} · {t(s.jiang)}{s.kong ? ` · ${t('空')}` : ''}</P><Ask anchor={mk(`chuan:${s.pos}`, `${s.pos}${s.branch}`, `${s.liuqin}，乘${s.jiang}`)} /></View>)}
          <P small soft>{x(r.methodNote)}</P>
        </Card>
      )}
      {rec && <InsightCards insight={rec.insight} mk={mk} />}
      {rec && <Reading kind={rec.kind} refId={rec.id} label={rec.kind === 'qimen' ? '奇门解读' : '六壬解读'} />}
    </Screen>
  );
}
