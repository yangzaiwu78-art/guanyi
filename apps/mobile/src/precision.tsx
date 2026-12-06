// 手机端：本年趋吉避凶要点、出生时间校验（临界提醒 + 过往事件推定时辰）
import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { Ask, Btn, Card, Choice, Err, Field, H, Loading, P, api, styles, useApp, useLoad } from './core';

export function RemedyCard({ r, pid }: { r: any; pid: string }) {
  const { c, t } = useApp();
  const [open, setOpen] = useState(true);
  if (!r) return null;
  return (
    <Card>
      <Pressable onPress={() => setOpen(!open)} style={styles.row}>
        <H style={{ flex: 1, marginBottom: 0 }}>{r.rolling ? t('未来 12 个月趋吉避凶要点') : `${r.year}${t('年趋吉避凶要点')}`} {open ? '▾' : '▸'}</H>
        <Ask anchor={{ kind: 'bazi', refId: pid, itemKey: 'remedy:all', label: `${r.year}年趋吉避凶要点`, value: `较顺月份：${r.goodMonths.map((m: any) => m.name).join('、')}；谨慎月份：${r.cautionMonths.map((m: any) => m.name).join('、')}`, year: r.year }} />
      </Pressable>
      {open && (
        <View>
          <P small soft>{r.range.from} ～ {r.range.to} · {t('宜用五行')}：{r.use.elements.join('、')}</P>
          {!!r.clash && <P small style={{ color: c.red }}>{r.clash}</P>}
          <Text style={{ fontWeight: '700', color: c.gold, marginTop: 6 }}>{t('较顺的月份')}</Text>
          {r.goodMonths.map((m: any) => <P key={m.from} small>· {m.name} {m.from.slice(2)}～{m.to.slice(5)}（{m.score}{t('分')}）</P>)}
          <Text style={{ fontWeight: '700', color: c.red, marginTop: 6 }}>{t('需谨慎的月份')}</Text>
          {r.cautionMonths.map((m: any) => <P key={m.from} small>· {m.name} {m.from.slice(2)}～{m.to.slice(5)}（{m.score}{t('分')}）{m.tags.length ? ` ${m.tags.join('、')}` : ''}</P>)}
          <P small style={{ marginTop: 6 }}>{t('近期签约吉日')}：{r.days.sign.join('、') || '—'}</P>
          <P small>{t('宜用方位')}：{r.use.directions.join('、')}；{t('颜色')}：{r.use.colors.join('、')}；{t('数字')}：{r.use.numbers.join('、')}</P>
          <P small>{t('贵人生肖')}：{r.guiren.join('、')}</P>
          <P small>{t('当年吉方')}：{r.fengshui.lucky.slice(0, 2).join('、')}；{t('凶方')}：{r.fengshui.bad.slice(0, 2).join('、')}</P>
          <P small soft>{t('有利行业')}：{r.use.industries.join('；')}</P>
        </View>
      )}
    </Card>
  );
}

export function BirthCheckCard({ pid }: { pid: string }) {
  const { c, t, profiles, refreshProfiles } = useApp();
  const s = useLoad(() => api.get<any>(`/api/profiles/${pid}/sensitivity`), [pid]);
  const types = useLoad(() => api.get<any[]>('/api/rectify/events'), []);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<{ year: string; type: string }[]>([{ year: '', type: 'marriage' }, { year: '', type: 'promotion' }, { year: '', type: 'move' }]);
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!s.data) return s.loading ? <Loading /> : null;
  const d = s.data;
  const run = async () => {
    setBusy(true); setErr('');
    try { setRes(await api.post(`/api/profiles/${pid}/rectify`, { events: rows.filter((r) => r.year).map((r) => ({ year: Number(r.year), type: r.type })) })); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const apply = (cand: any) => Alert.alert(t('改用此时辰'), t('改用「{x}」排盘？原来填写的具体时间会被替换为该时段。', { x: cand.label.split('（')[0] }), [
    { text: t('取消') },
    { text: t('确定'), onPress: async () => { const p: any = profiles.find((x) => x.id === pid); if (!p) return; await api.put(`/api/profiles/${pid}`, { birth: { ...p.birth, shichen: cand.shichen, hour: undefined, minute: undefined, hourUnknown: false } }); await refreshProfiles(); } },
  ]);
  return (
    <Card style={d.items.length || d.mode !== 'exact' ? { borderLeftWidth: 3, borderLeftColor: c.gold } : undefined}>
      <H>{t('出生时间校验')}</H>
      {d.items.map((x: any) => <P key={x.key} small style={{ color: x.level === '高' ? c.red : c.ink }}>⚠ {x.text}</P>)}
      {!d.items.length && d.mode === 'exact' && <P small>{t('出生时刻离各柱的交界都较远，四柱排定可靠。')}</P>}
      {d.notes.map((n: string, i: number) => <P key={i} small soft>{n}</P>)}
      <Btn small title={open ? '收起' : '用过往事件校验出生时辰'} onPress={() => setOpen(!open)} />
      {open && (
        <View>
          <P small soft>{t('填 2–12 件确实发生过的事（年份与类型），系统按每个时辰排盘，比较哪一种最能解释你的经历。')}</P>
          {rows.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
              <View style={{ width: 90, marginRight: 6 }}><Field label="年份" keyboardType="number-pad" value={r.year} onChangeText={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, year: v } : x)))} /></View>
              <View style={{ flex: 1 }}><Choice label="事件" value={r.type} options={(types.data || []).map((o) => ({ v: o.key, l: t(o.label) }))} onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, type: v } : x)))} /></View>
            </View>
          ))}
          <View style={styles.row}>
            {rows.length < 12 && <Btn small title="再加一件" onPress={() => setRows([...rows, { year: '', type: 'gain' }])} />}
            <Btn small primary title={busy ? '比较中…' : '开始校验'} onPress={run} disabled={busy} />
          </View>
          <Err msg={err} />
          {res && (
            <View>
              <P small style={{ marginTop: 6 }}>{res.conclusion}</P>
              {res.candidates.slice(0, 5).map((cand: any) => {
                const cur = cand.pillars.join() === res.current.pillars.join();
                return (
                  <View key={cand.shichen} style={[styles.row, { paddingVertical: 4, borderBottomWidth: 1, borderColor: c.line, backgroundColor: cur ? c.bg : undefined }]}>
                    <Text style={{ flex: 1, color: c.ink, fontSize: 13 }}>{t(cand.label.split('（')[0])}{cur ? `（${t('现有')}）` : ''} · {cand.pillars.join(' ')} · {cand.hit}/{res.events} · {cand.score}</Text>
                    {!cur && res.confident && <Btn small title="改用" onPress={() => apply(cand)} />}
                  </View>
                );
              })}
              <P small soft>{res.note}</P>
            </View>
          )}
        </View>
      )}
    </Card>
  );
}
