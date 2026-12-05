// 手机端：号码吉凶（手机号、车牌号）与按八字选号
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Btn, Card, Err, Field, H, Loading, P, ProfileSelect, Reading, SERIF, Screen, Seg, api, styles, useApp } from '../core';
import { InsightCards } from '../insight';

export function HaomaScreen() {
  const { c, t, profiles } = useApp();
  const [tab, setTab] = useState<'phone' | 'plate' | 'pick'>('phone');
  const [kind, setKind] = useState<'phone' | 'plate'>('phone');
  const [pid, setPid] = useState('');
  const [number, setNumber] = useState('');
  const [cands, setCands] = useState('');
  const [prefix, setPrefix] = useState('');
  const [len, setLen] = useState<'2' | '3' | '4' | '5'>('4');
  const [rec, setRec] = useState<any>(null);
  const [pick, setPick] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (!pid && profiles.length) setPid((profiles.find((p) => p.relation === '本人') || profiles[0]).id); }, [profiles, pid]);
  const analyze = async () => {
    setBusy(true); setErr(''); setRec(null);
    try { setRec(await api.post('/api/haoma', { kind: tab, number, profileId: pid || undefined })); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const doPick = async () => {
    setBusy(true); setErr('');
    try { setPick(await api.post('/api/haoma/pick', { kind, profileId: pid || undefined, candidates: cands, prefix, tailLength: Number(len), avoid4: true })); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const r = rec?.result;
  return (
    <Screen title="号码吉凶" sub="手机号 · 车牌号 · 选号">
      <Seg value={tab} options={[['phone', '手机号'], ['plate', '车牌号'], ['pick', '按八字选号']]} onChange={(v) => { setTab(v); setRec(null); if (v !== 'pick') setKind(v); }} />
      <Card>
        <ProfileSelect label="命主（结合八字喜用神）" value={pid} onChange={setPid} />
        {tab !== 'pick' ? (
          <>
            <Field label={tab === 'phone' ? '手机号码' : '车牌号'} value={number} onChangeText={setNumber} maxLength={30} keyboardType={tab === 'phone' ? 'phone-pad' : 'default'} autoCapitalize="characters"
              placeholder={tab === 'phone' ? t('如：138 1368 6831') : t('如：粤B·3H819')} onSubmitEditing={analyze} />
            <Btn primary title={busy ? '测算中…' : '测算'} onPress={analyze} disabled={busy || !number.trim()} />
            <P small soft>{t('看三方面：数字磁场（尾部最重）、数字五行与命主喜用神是否相合、尾四位 81 数理。')}</P>
          </>
        ) : (
          <>
            <Seg value={kind} options={[['phone', '手机号'], ['plate', '车牌号']]} onChange={setKind} />
            <Field label="已确定的前几位（可选）" value={prefix} onChangeText={setPrefix} maxLength={20} placeholder={kind === 'phone' ? t('如号段 1381234') : t('如 粤B')} />
            <Seg value={len} options={[['2', '尾 2 位'], ['3', '尾 3 位'], ['4', '尾 4 位'], ['5', '尾 5 位']]} onChange={setLen} />
            <Field label="候选号码（可选，空格或逗号分隔）" value={cands} onChangeText={setCands} multiline style={{ minHeight: 70, textAlignVertical: 'top' }} />
            <Btn primary title={busy ? '计算中…' : '比较并推荐'} onPress={doPick} disabled={busy} />
          </>
        )}
        <Err msg={err} />
      </Card>
      {busy && <Loading />}
      {tab !== 'pick' && r && (
        <>
          <Card>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <View><P small soft>{t(r.kind === 'phone' ? '手机号码' : '车牌号')}</P><Text style={{ fontFamily: SERIF, fontSize: 20, fontWeight: '700', color: c.ink }}>{r.raw}</Text></View>
              <View style={{ alignItems: 'flex-end' }}><Text style={{ fontFamily: SERIF, fontSize: 34, fontWeight: '700', color: r.score >= 65 ? c.gold : r.score < 50 ? c.red : c.ink }}>{r.score}</Text><P small soft>{t(r.level)}</P></View>
            </View>
            <H style={{ marginTop: 8 }}>{t('数字磁场')}</H>
            <View style={styles.row}>{r.pairs.map((p: any, i: number) => (
              <View key={i} style={{ borderWidth: 1, borderColor: p.luck === '吉' ? c.gold : c.line, borderRadius: 3, paddingHorizontal: 6, paddingVertical: 3, marginRight: 6, marginBottom: 6 }}>
                <Text style={{ color: p.luck === '吉' ? c.ink : c.soft }}>{p.pair} <Text style={{ fontFamily: SERIF, fontWeight: '700' }}>{t(p.star)}</Text></Text>
              </View>
            ))}</View>
            <P small>{t(r.tail.text)}</P>
            {r.owner && <P small soft>{t('喜用数字')} {r.owner.lucky.join(' ')} · {t('忌')} {r.owner.unlucky.join(' ') || t('无')}</P>}
            <P small soft>{t('尾四位数理')}：{t('余')} {r.shuli.value}，{t(r.shuli.luck)}</P>
          </Card>
          <InsightCards insight={rec.insight} mk={(k, label, value, basis) => ({ kind: 'haoma', refId: rec.id, itemKey: k, label, value, basis })} />
          <Reading kind="haoma" refId={rec.id} label="号码解读" />
        </>
      )}
      {tab === 'pick' && pick && (
        <>
          {pick.owner && <P small soft>{pick.owner.name}：{t('喜用数字')} {pick.owner.lucky.join(' ')}，{t('尾数宜避开')} {pick.owner.unlucky.join(' ') || t('无')}</P>}
          {pick.ranked.length > 0 && (
            <Card>
              <H>{t('候选号码排名')}</H>
              {pick.ranked.map((x: any, i: number) => <P key={i} small>{i + 1}. {x.number}　{x.error ? x.error : `${x.score} ${t('分')} · ${t(x.level)} · ${t('尾')}${t(x.tail || '—')}`}</P>)}
            </Card>
          )}
          <Card>
            <H>{t('推荐尾号')}</H>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              {pick.tails.map((x: any) => (
                <View key={x.tail} style={{ width: '48%', borderWidth: 1, borderColor: c.line, borderRadius: 4, padding: 8, marginBottom: 8 }}>
                  <Text style={{ fontSize: 20, fontWeight: '700', letterSpacing: 2, color: c.ink }}>{x.tail}</Text>
                  <Text style={{ fontSize: 12, color: c.soft }}>{x.stars.map((s: string) => t(s)).join('·')}</Text>
                </View>
              ))}
            </View>
          </Card>
        </>
      )}
      <P small soft>{t('号码吉凶为民间与现代「数字能量学」说法，仅供参考，命运更多取决于自身的选择与行动。')}</P>
    </Screen>
  );
}
