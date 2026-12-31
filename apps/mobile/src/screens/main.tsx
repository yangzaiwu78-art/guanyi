import { ALL_HEXAGRAMS } from '@yijing/engine';
// 今日、命盘、占卜、黄历
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, Vibration, View } from 'react-native';
import { Accelerometer } from 'expo-sensors';
import { useIsFocused } from '@react-navigation/native';
import { Ask, Btn, Card, Choice, Err, Field, H, Hexagram, Loading, P, PdfBar, PlainSummary, Reading, SERIF, Scores, Screen, Seg, api, elColor, styles, todayStr, useApp, useCurrentProfile, useLoad, useToday, useTx } from '../core';
import { CalendarTools, LifeCurve, MonthGrid } from '../calendar';
import { remindOn } from '../reminders';
import { plainDaily } from '@yijing/client';
import { InsightCards } from '../insight';
import { BirthCheckCard, RemedyCard } from '../precision';

export function HomeScreen({ navigation }: any) {
  const { c, t } = useApp();
  const x = useTx();
  const { pid, stamp } = useCurrentProfile();
  const date = useToday();
  const al = useLoad(() => api.get(`/api/almanac?date=${date}`), [date]);
  const rep = useLoad(() => (pid ? api.get(`/api/profiles/${pid}/bazi?date=${date}`) : Promise.resolve(null)), [pid, date, stamp]);
  const a = al.data, d = rep.data?.daily;
  const entries: [string, string][] = [['Hehun', '八字合婚'], ['Naming', '起名改名'], ['Shishi', '奇门 · 六壬'], ['Compass', '风水罗盘'], ['Fengshui', '风水看图'], ['Xiang', '手相面相'], ['Profiles', '命主档案'], ['Records', '我的记录']];
  return (
    <Screen title="今日" sub={a?.lunar}>
      <Card>
        {al.loading && <Loading />}
        {a && <>
          <H>{a.date} {t(a.weekday)}</H>
          <P soft small>{[`${a.yearGz} ${a.monthGz} ${a.dayGz}`, a.solarTerm, ...a.festivals].filter(Boolean).join(' · ')}</P>
          <P><Text style={{ fontWeight: '700' }}>{t('宜')} </Text>{a.yi.join('、')}</P>
          <P><Text style={{ fontWeight: '700' }}>{t('忌')} </Text>{a.ji.join('、')}</P>
          <P soft small>{a.jianchu} · {a.huangdao.god}{a.huangdao.good ? t('黄道') : t('黑道')} · {a.chong} {a.sha}</P>
          {a.level === '不宜大事' && <P small style={{ color: c.red }}>{t('今日不宜大事')}：{a.xiongsha.join('、')}</P>}
        </>}
      </Card>
      <Card>
        <H>{t('今日运势')}</H>
        {!pid && <><P soft>{t('录入出生信息后，这里会按你的八字给出每天的运势。')}</P><Btn primary title="创建档案" onPress={() => navigation.navigate('Profiles', { create: true })} /></>}
        {d && <>
          <P soft small>{d.ganzhi}{d.tags?.length ? ` · ${d.tags.join(' ')}` : ''}</P>
          <P>{x(plainDaily(d))}</P>
          <Scores s={d} />
          <View style={styles.row}><P small>{t('幸运色')} {d.lucky.colors.join('、')} · {t('吉方位')} {d.lucky.direction} · {t('幸运数字')} {d.lucky.numbers.join('、')}</P><Ask anchor={{ kind: 'daily', refId: pid, itemKey: 'daily', label: t('今日运势'), value: (d.notes || []).join('；') }} /></View>
          {d.hours?.good?.length > 0 && <P small>{t('你的吉时')}：{d.hours.good.map((h: any) => `${t(`${h.branch}时`)} ${h.range}`).join('、')}{d.hours.avoid?.length ? `；${t('宜避')}：${d.hours.avoid.map((h: any) => `${t(`${h.branch}时`)} ${h.range}`).join('、')}` : ''}</P>}
          {d.notes?.slice(1, 4).map((n: string) => <P key={n} small soft>· {n}</P>)}
        </>}
      </Card>
      {d && <Reading kind="daily" refId={pid} extra={{ date }} label="今日解读" />}
      <View style={styles.row}>{entries.map(([r, l]) => <Btn key={r} title={l} onPress={() => navigation.navigate(r)} />)}</View>
    </Screen>
  );
}

export function BaziScreen({ navigation }: any) {
  const { c, t, profiles, ask } = useApp();
  const { pid, setPid, stamp } = useCurrentProfile();
  const [year, setYear] = useState(new Date().getFullYear());
  const [pro, setPro] = useState<'pro' | 'simple'>('pro');
  const { data, error, loading } = useLoad(() => (pid ? api.get(`/api/profiles/${pid}/bazi?year=${year}`) : Promise.resolve(null)), [pid, year, stamp]);
  if (!profiles.length) return <Screen title="命盘"><P soft>{t('还没有档案。先录入一次出生信息，命盘、流年、合婚、起名都会用到它。')}</P><Btn primary title="新建档案" onPress={() => navigation.navigate('Profiles', { create: true })} /></Screen>;
  const A = (k: string, label: string, value?: string, basis?: string, y?: number) => ({ kind: y ? 'liunian' : 'bazi', refId: pid, itemKey: k, label, value, basis, year: y });
  return (
    <Screen title="命盘" sub="八字四柱">
      <Choice label="选择档案" value={pid} options={profiles.map((p) => ({ v: p.id, l: p.name }))} onChange={setPid} />
      <Seg value={pro} options={[['pro', '专业盘'], ['simple', '通俗版']]} onChange={setPro} />
      {loading && <Loading />}
      <Err msg={error} />
      {data && (() => {
        const ch = data.chart, an = data.analysis, ln = data.liunian;
        return <>
          <P soft small>{t('公历')} {ch.solar.text}{ch.trueSolar ? ` · ${t('真太阳时')} ${ch.trueSolar.text}` : ''}{'\n'}{t('农历')} {ch.lunar.text} · {ch.gender === 'male' ? t('乾造') : t('坤造')}</P>
          <PlainSummary kind="bazi" result={data} insight={data.insight} year={year} title="八字命盘" />
          <Btn primary title="就这张命盘自由提问" onPress={() => ask(A('free', '整张命盘', `${ch.pillars.map((p: any) => p.name).join(' ')}，日主${ch.dayMaster.name}${ch.dayMaster.element}，${an.strength.level}`, an.yongshen.summary, year))} />
          <PdfBar refId={pid} kinds={['bazi', 'liunian', 'career', 'wealth', 'love', 'health']} report={{ kind: 'bazi', result: data, insight: data.insight, year, who: profiles.find((p) => p.id === pid)?.name }} />
          <Card style={{ paddingHorizontal: 4 }}>
            <View style={{ flexDirection: 'row' }}>
              {ch.pillars.map((p: any) => (
                <View key={p.key} style={{ flex: 1, alignItems: 'center' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ color: c.soft, fontSize: 12 }}>{t(p.label)}</Text><Ask mini anchor={A(`pillar:${p.key}`, p.label, `${p.name}，${p.stemTenGod}，${p.nayin}`)} /></View>
                  <Text style={{ fontSize: 13, color: p.key === 'day' ? c.red : c.ink, marginTop: 4 }}>{p.stemTenGod}</Text>
                  <Text style={{ fontFamily: SERIF, fontSize: 34, fontWeight: '700', color: elColor(c, p.stemElement) }}>{p.stemName}</Text>
                  <Text style={{ fontFamily: SERIF, fontSize: 34, fontWeight: '700', color: elColor(c, p.branchElement) }}>{p.branchName}</Text>
                  {pro === 'pro' && p.hidden.map((h: any) => <Text key={h.name} style={{ fontSize: 12, color: c.soft }}><Text style={{ color: elColor(c, h.element) }}>{h.name}</Text>{h.tenGod}</Text>)}
                  <Text style={{ fontSize: 12, color: c.soft, marginTop: 4 }}>{p.nayin}</Text>
                  {pro === 'pro' && <Text style={{ fontSize: 12, color: c.soft }}>{p.stage}</Text>}
                  {pro === 'pro' && p.shensha.map((s: string) => <Text key={s} style={{ fontSize: 12, lineHeight: 20, color: c.blue }} accessibilityRole="button" onPress={() => ask(A(`shensha:${p.key}:${s}`, s, `${p.label}${p.name}`))}>{s}</Text>)}
                </View>
              ))}
            </View>
          </Card>
          <Card>
            <View style={styles.row}><H style={{ marginBottom: 0 }}>{t('日主旺衰')}：{an.strength.level}</H><Ask anchor={A('strength', `日主旺衰：${an.strength.level}`, an.strength.level, an.strength.basis.join('；'))} /></View>
            {pro === 'pro' && an.strength.basis.map((b: string) => <P key={b} small soft>· {b}</P>)}
            <View style={[styles.row, { marginTop: 8 }]}><H style={{ marginBottom: 0 }}>{t('格局')}：{an.geju.name}</H><Ask anchor={A('geju', an.geju.name, an.geju.name, an.geju.basis)} /></View>
            <View style={[styles.row, { marginTop: 8 }]}><H style={{ marginBottom: 0 }}>{t('喜用神')}</H><Ask anchor={A('yongshen', '喜用神', an.yongshen.summary, an.yongshen.methods.map((m: any) => `${m.method}：${m.basis}`).join('；'))} /></View>
            <P>{an.yongshen.summary}</P>
            {an.yongshen.methods.map((m: any) => <View key={m.method} style={[styles.row, { marginTop: 4 }]}><P small style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{t(m.method)} </Text>{m.basis}</P><Ask anchor={A(`yongshen:${m.method}`, `${m.method}法取用神`, '', m.basis)} /></View>)}
            <P small soft style={{ marginTop: 8 }}>{an.elements.map((e: any) => `${e.element}${e.percent}%`).join(' · ')}</P>
          </Card>
          <Card>
            <View style={styles.row}><H style={{ marginBottom: 0 }}>{t('性格')}</H><Ask anchor={A('personality', '性格', an.personality.text)} /></View>
            <P small soft>{an.personality.keywords.join(' · ')}</P>
            {an.personality.strengths && <P small><Text style={{ fontWeight: '700' }}>{t('长处')}　</Text>{an.personality.strengths.join('；')}</P>}
            {an.personality.cautions && <P small><Text style={{ fontWeight: '700' }}>{t('需留意')}　</Text>{an.personality.cautions.join('；')}</P>}
            {(an.personality.items || []).map((it: any) => (
              <View key={it.key} style={{ marginTop: 8 }}>
                <View style={styles.row}><Text style={{ fontFamily: SERIF, fontWeight: '700', color: c.ink, flex: 1 }}>{t(it.title)}</Text><Ask anchor={A(`personality:${it.key}`, `性格·${it.title}`, it.text, it.basis)} /></View>
                <P small>{it.text}</P>
              </View>
            ))}
          </Card>
          {an.liuqin && (
            <Card>
              <View style={styles.row}><H style={{ marginBottom: 0, flex: 1 }}>{t('六亲')}</H><Ask anchor={A('liuqin', '六亲关系', an.liuqin.map((x: any) => `${x.title}：${x.star}`).join('；'))} /></View>
              {an.liuqin.map((q: any) => (
                <View key={q.key} style={{ marginTop: 8 }}>
                  <View style={styles.row}><Text style={{ fontFamily: SERIF, fontWeight: '700', color: c.ink, flex: 1 }}>{t(q.title)} · {q.star}</Text><Ask anchor={A(`liuqin:${q.key}`, `六亲·${q.title}`, q.text, q.basis)} /></View>
                  <P small>{q.text}</P>
                </View>
              ))}
            </Card>
          )}
          {an.health && (
            <Card>
              <View style={styles.row}><H style={{ marginBottom: 0, flex: 1 }}>{t('五行与健康')}</H><Ask anchor={A('health', '五行与健康', an.health.summary)} /></View>
              <P small>{an.health.summary}{an.health.seasons}</P>
              {an.health.focus.map((h: any) => <View key={h.element} style={{ marginTop: 6 }}><P small>{h.text}</P><P small soft>{t('养护')}：{h.care}</P></View>)}
              <P small soft style={{ marginTop: 6 }}>{t(an.health.disclaimer)}</P>
            </Card>
          )}
          <H>{t('大运')}</H>
          <P small soft>{ch.qiyun.text}</P>
          <View style={styles.row}>{ch.dayun.map((d: any, i: number) => <Pressable key={d.startYear} onPress={() => setYear(d.startYear)} style={{ borderWidth: 1, borderColor: c.line, padding: 6, marginRight: 6, marginBottom: 6, alignItems: 'center', backgroundColor: year >= d.startYear && year <= d.endYear ? c.bg : c.paper }}><Text style={{ fontSize: 11, color: c.soft }}>{d.startAge}{t('岁')}</Text><Text style={{ fontFamily: SERIF, fontSize: 18, color: c.ink }}>{d.name}</Text>{an.dayunScores?.[i] && <Text style={{ fontSize: 10, color: an.dayunScores[i].phase === '谨慎期' ? c.red : c.soft }}>{t(an.dayunScores[i].phase)}</Text>}</Pressable>)}</View>
          <Card>
            <View style={styles.row}>
              <Btn small title="‹" onPress={() => setYear(year - 1)} />
              <H style={{ marginBottom: 0 }}>{ln.year} {ln.ganzhi}（{ln.age}{t('岁')}）</H>
              <Btn small title="›" onPress={() => setYear(year + 1)} />
              <Ask anchor={A(`liunian:${ln.year}`, `${ln.year}年运势`, `${ln.ganzhi}，综合${ln.overall}`, ln.notes.join('；'), ln.year)} />
            </View>
            <Scores s={ln} />
            {ln.notes.map((n: string) => <P key={n} small>· {n}</P>)}
          </Card>
          {data.curve?.length > 1 && <Card><H>{t('人生运势曲线')}</H><LifeCurve curve={data.curve} year={year} onPick={setYear} /></Card>}
          {data.liuyue?.length > 0 && (
            <Card>
              <H>{t('流月')}</H>
              {data.liuyue.map((m: any) => (
                <View key={m.month} style={[styles.row, { borderTopWidth: 0.5, borderColor: c.line, paddingVertical: 4 }]}>
                  <Text style={{ width: 44, fontFamily: SERIF, color: c.ink }}>{m.ganzhi}</Text>
                  <Text style={{ width: 62, fontSize: 12, color: c.soft }}>{m.startDate.slice(5)} {t('起')}</Text>
                  <Text style={{ width: 32, color: m.overall < 58 ? c.red : c.ink }}>{m.overall}</Text>
                  <Text style={{ flex: 1, fontSize: 12, color: c.soft }}>{m.tags.map((s: string) => t(s)).join(' ')}</Text>
                  <Ask mini anchor={A(`liuyue:${ln.year}:${m.month}`, `${ln.year}年${m.label}（${m.ganzhi}）`, `综合${m.overall}，事业${m.career}，财运${m.wealth}，感情${m.love}，健康${m.health}`, m.notes.join('；'), ln.year)} />
                </View>
              ))}
            </Card>
          )}
          <InsightCards insight={data.insight} mk={(k, label, value, basis) => A(k, label, value, basis, year)} title={`${year}年吉凶一览`} />
          <RemedyCard r={data.remedy} pid={pid} />
          <BirthCheckCard pid={pid} />
          <Reading kind="bazi" refId={pid} label="综合命书" />
          <Reading kind="liunian" refId={pid} extra={{ year }} label={`${year}年运势详批`} />
          <TopicReports pid={pid} />
        </>;
      })()}
    </Screen>
  );
}

const VALUE_LABEL: Record<number, string> = { 6: '老阴（动）', 7: '少阳', 8: '少阴', 9: '老阳（动）' };
export function DivineScreen({ navigation }: any) {
  const { c, t, config } = useApp();
  const [tab, setTab] = useState<'liuyao' | 'meihua'>('liuyao');
  const [question, setQuestion] = useState('');
  const [category, setCategory] = useState('其他');
  const [values, setValues] = useState<number[]>([]);
  const [nums, setNums] = useState({ a: '', b: '' });
  const [err, setErr] = useState('');
  const lastShake = useRef(0);
  const focused = useIsFocused();
  const [busy, setBusy] = useState(false);
  const toss = () => setValues((v) => (v.length >= 6 ? v : [...v, [0, 0, 0].reduce((s) => s + (Math.random() < 0.5 ? 3 : 2), 0)]));
  // 摇一摇起卦
  useEffect(() => {
    // 只在停留在本页时听摇动，去别的页面走动时不会误摇
    if (tab !== 'liuyao' || !focused) return;
    Accelerometer.setUpdateInterval(150);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      const g = Math.sqrt(x * x + y * y + z * z);
      if (g > 2.2 && Date.now() - lastShake.current > 900) { lastShake.current = Date.now(); Vibration.vibrate(40); toss(); }
    });
    return () => sub.remove();
  }, [tab, focused]);
  const submit = async () => {
    if (busy) return;
    setErr(''); setBusy(true);
    try {
      const tzOffset = -new Date().getTimezoneOffset();
      const r = tab === 'liuyao' ? await api.post('/api/liuyao', { question, category, values, tzOffset }) : await api.post('/api/meihua', { method: nums.a && nums.b ? 'numbers' : 'time', a: Number(nums.a), b: Number(nums.b), question, tzOffset });
      setValues([]); setNums({ a: '', b: '' });
      navigation.navigate('DivineResult', { id: r.id });
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <Screen title="占卜" sub="六爻 · 梅花易数">
      <Seg value={tab} options={[['liuyao', '六爻'], ['meihua', '梅花易数']]} onChange={setTab} />
      <Field label="所问之事" value={question} onChangeText={setQuestion} multiline maxLength={200} placeholder={t('例如：今年下半年换工作是否顺利？')} />
      {tab === 'liuyao' ? <>
        <Choice label="问事类别" value={category} options={(config?.questionCategories || ['其他']).map((x: string) => ({ v: x, l: t(x) }))} onChange={setCategory} />
        <Card style={{ alignItems: 'center' }}>
          <P soft small>{t('默念所问之事，点击摇卦，共六次，自下而上成卦。')}（{t('也可以摇一摇手机')}）</P>
          <Hexagram lines={values.map((v) => (v === 7 || v === 9 ? 1 : 0))} moving={values.map((v, i) => (v === 6 || v === 9 ? i + 1 : 0)).filter(Boolean)} size={110} />
          {values.map((v, i) => <P key={i} small>{t('第{n}爻', { n: i + 1 })}：{t(VALUE_LABEL[v])}</P>)}
          {values.length < 6 ? <Btn primary title={t('摇卦（第 {n} 次）', { n: values.length + 1 })} onPress={toss} /> : <View style={styles.row}><Btn primary title="排卦" disabled={busy} onPress={submit} /><Btn title="重新摇卦" onPress={() => setValues([])} /></View>}
        </Card>
      </> : <>
        <P soft small>{t('凭直觉想到的两个数即可，第一个数定上卦，第二个数定下卦。')} {t('不填则按时间起卦。')}</P>
        <View style={{ flexDirection: 'row' }}><View style={{ flex: 1, marginRight: 8 }}><Field label="第一个数" keyboardType="number-pad" value={nums.a} onChangeText={(a) => setNums({ ...nums, a })} /></View><View style={{ flex: 1 }}><Field label="第二个数" keyboardType="number-pad" value={nums.b} onChangeText={(b) => setNums({ ...nums, b })} /></View></View>
        <Btn primary title="起卦" disabled={busy} onPress={submit} />
      </>}
      <Err msg={err} />
    </Screen>
  );
}

export function DivineResultScreen({ route, navigation }: any) {
  const { c, t } = useApp();
  const id = route.params.id;
  const { data, error, loading, reload } = useLoad(() => api.get(`/api/records/${id}`), [id]);
  if (loading && !data) return <Screen title="卦象"><Loading /></Screen>;
  if (error) return <Screen title="卦象"><Err msg={error} /></Screen>;
  const r = data.result;
  const A = (k: string, label: string, value?: string, basis?: string) => ({ kind: data.kind, refId: id, itemKey: k, label, value, basis });
  return (
    <Screen title="卦象" sub={data.kind === 'liuyao' ? '六爻' : '梅花易数'}>
      {!!data.input?.question && <P soft>{t('所问')}：{data.input.question}</P>}
      <PlainSummary kind={data.kind} result={r} insight={data.insight} title={data.kind === 'liuyao' ? '六爻' : '梅花易数'} anchor={A('free', '整个卦')} />
      <PdfBar refId={id} report={{ kind: data.kind, result: r, insight: data.insight, input: data.input }} />
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
          <View style={{ alignItems: 'center' }}><Hexagram lines={r.main.lines} moving={data.kind === 'liuyao' ? r.movingPositions : [r.movingLine]} /><View style={styles.row}><Text style={{ fontFamily: SERIF, color: c.ink }}>{r.main.fullName}</Text><Ask anchor={A('main', `本卦${r.main.fullName}`, r.main.judgment)} /></View></View>
          {r.changed && <View style={{ alignItems: 'center' }}><Hexagram lines={r.changed.lines} /><Text style={{ fontFamily: SERIF, color: c.ink }}>{r.changed.fullName}</Text></View>}
        </View>
        <P style={{ marginTop: 8, fontFamily: SERIF }}>{r.main.name}：{r.main.judgment}</P>
        <View style={[styles.row, { marginTop: 4 }]}>
          {[r.main, r.changed].filter(Boolean).map((h: any) => {
            const n = h.number || ALL_HEXAGRAMS().find((x) => x.fullName === h.fullName)?.number;
            return n ? <Btn key={h.fullName} small title={`《周易》${h.fullName}`} onPress={() => navigation.navigate('Reader', { id: 'zhouyi', n, fromKind: data.kind, fromRef: id })} /> : null;
          })}
        </View>
      </Card>
      {data.kind === 'liuyao' ? (
        <Card>
          <P small soft>{r.time.yearGz} {r.time.monthGz} {r.time.dayGz} {r.time.hourGz} · {t('旬空')} {r.kongwang.join('')}</P>
          <P small>{t('用神')}：{r.yongshen.note}</P>
          {[...r.lines].reverse().map((l: any) => (
            <View key={l.position} style={[styles.row, { borderBottomWidth: 1, borderColor: c.line, paddingVertical: 6 }]}>
              <Text style={{ width: 40, color: c.soft, fontSize: 13 }}>{l.liushen}</Text>
              <Text style={{ width: 70, color: c.ink }}>{l.liuqin}{l.ganzhi}</Text>
              <Text style={{ width: 62, color: l.moving ? c.red : c.ink }}>{l.yang ? '▅▅▅' : '▅ ▅'}{l.moving ? (l.yang ? '○' : '×') : ''}</Text>
              <Text style={{ width: 24, color: c.ink }}>{l.shi ? t('世') : l.ying ? t('应') : ''}</Text>
              <Text style={{ flex: 1, color: c.soft, fontSize: 12 }}>{l.changed ? `→${l.changed.ganzhi}（${l.changed.relation}）` : ''}{l.kong ? ` ${t('空')}` : ''}</Text>
              <Ask mini anchor={A(`line:${l.position}`, `第${l.position}爻 ${l.liuqin}${l.ganzhi}`, `${l.liushen}${l.moving ? '，发动' : ''}`, `月建${l.monthRelation}，日辰${l.dayRelation}，${l.strength}`)} />
            </View>
          ))}
          {r.judgement && (
            <View style={{ marginTop: 10 }}>
              <View style={styles.row}><H style={{ marginBottom: 0, flex: 1 }}>{t('断卦要点')} · {t(r.judgement.verdict)}</H><Ask anchor={A('judgement', '断卦要点', `${r.judgement.verdict}：${r.judgement.summary}`, r.judgement.points.map((p: any) => `${p.title}：${p.text}`).join(''))} /></View>
              <P small>{r.judgement.summary}</P>
              {r.judgement.points.map((p: any) => <P key={p.title} small style={{ marginTop: 4 }}><Text style={{ fontWeight: '700', color: p.tone === 'bad' ? c.red : c.ink }}>{t(p.title)}　</Text>{p.text}</P>)}
              <P small style={{ marginTop: 4 }}><Text style={{ fontWeight: '700' }}>{t('应期参考')}　</Text>{r.judgement.yingqi}</P>
              {!!r.judgement.yingqiDates?.length && <P small soft>{t('最近对应日期')}：{r.judgement.yingqiDates.map((d: any) => `${d.label} ${d.date.slice(5)}`).join('、')}</P>}
            </View>
          )}
        </Card>
      ) : (
        <Card><View style={styles.row}><H style={{ marginBottom: 0 }}>{t('体用')}：{r.relation} · {r.verdict}</H><Ask anchor={A('tiyong', `体用：${r.relation}`, r.verdict, r.explanation)} /></View><P small>{r.explanation}</P>{r.stages.map((s: any) => <P key={s.stage} small soft>· {s.stage}：{s.hexagram}</P>)}{r.yingqi && <P small style={{ marginTop: 6 }}><Text style={{ fontWeight: '700' }}>{t('应期参考')}　</Text>{r.yingqi}</P>}{r.xiang && <P small soft style={{ marginTop: 6 }}>{t('体卦')}{r.xiang.ti.trigram}：{r.xiang.ti.people}；{r.xiang.ti.body} · {t('用卦')}{r.xiang.yong.trigram}：{r.xiang.yong.people}；{r.xiang.yong.things}</P>}</Card>
      )}
      <InsightCards insight={data.insight} mk={(itemKey, label, value, basis) => ({ kind: data.kind, refId: id, itemKey, label, value, basis })} />
      <Card>
        <H>{t('事后回看：这一卦')}</H>
        <View style={styles.row}>{['应验', '部分应验', '未应验'].map((v) => <Btn key={v} small primary={data.feedback === v} title={v} onPress={async () => { await api.post(`/api/records/${id}/feedback`, { feedback: data.feedback === v ? '' : v }); reload(); }} />)}</View>
        <P small soft>{t('记录应验情况，日后可回看自己的卦例。')}</P>
      </Card>
      <Reading kind={data.kind} refId={id} label="解卦" />
    </Screen>
  );
}

export function AlmanacScreen() {
  const { c, t, profiles, config } = useApp();
  const today = useToday();
  const [date, setDate] = useState(today);
  const day = useLoad(() => api.get(`/api/almanac?date=${date}`), [date]);
  const ym = date.slice(0, 7);
  const month = useLoad(() => api.get<any[]>(`/api/almanac/month?year=${Number(ym.slice(0, 4))}&month=${Number(ym.slice(5))}`), [ym]);
  const shift = (n: number) => { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + n); setDate(ymd(d)); };
  // 换月时停在同一天；小月没有 31 日就停在月底
  const shiftMonth = (n: number) => { const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5)) - 1 + n; const last = new Date(y, m + 1, 0).getDate(); setDate(ymd(new Date(y, m, Math.min(Number(date.slice(8)), last), 12))); };
  const [ev, setEv] = useState('嫁娶');
  const [who, setWho] = useState<string[]>([]);
  const [zr, setZr] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const zeri = async () => {
    setErr(''); setNote(''); setBusy(true);
    try { setZr(await api.post('/api/zeri', { event: ev, from: today, days: 90, profileIds: who.filter((id) => profiles.some((p) => p.id === id)) })); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const remind = async (d: any) => {
    setErr('');
    try { setNote(await remindOn(d.date, `${t('明天')}：${t(zr.event)}${t('吉日')}`, `${d.date} ${d.lunar} ${d.dayGz}。${t('吉时')}：${d.hours.slice(0, 3).join('、')}`, t)); } catch (e) { setNote(''); setErr((e as Error).message); }
  };
  const a = day.data;
  const better = (month.data || []).filter((d) => d.date > date && ['大吉', '吉'].includes(d.level)).slice(0, 4);
  return (
    <Screen title="黄历" sub="宜忌 · 择日">
      <Card style={{ padding: 8 }}>
        <MonthGrid ym={ym} days={month.data} date={date} today={today} onPick={setDate} onShift={shiftMonth} />
      </Card>
      <View style={styles.row}><Btn small title="‹" onPress={() => shift(-1)} /><H style={{ marginBottom: 8, marginRight: 8 }}>{date}</H><Btn small title="›" onPress={() => shift(1)} />{date !== today && <Btn small title="回到今天" onPress={() => setDate(today)} />}</View>
      <Err msg={day.error} />
      {a && <Card>
        <Text style={{ fontFamily: SERIF, fontSize: 20, color: c.ink }}>{a.lunar}{a.level ? <Text style={{ fontSize: 15, color: ['大吉', '吉'].includes(a.level) ? c.gold : a.level === '不宜大事' ? c.red : c.soft }}>　{t(a.level)}</Text> : null}</Text>
        <P soft small>{t(a.weekday)} · {a.yearGz} {a.monthGz} {a.dayGz} · {a.nayin}</P>
        {(!!a.solarTerm || a.festivals.length > 0) && <P small style={{ color: c.red }}>{[a.solarTerm, ...a.festivals].filter(Boolean).join(' ')}</P>}
        {a.level === '不宜大事' && (
          <View style={{ borderLeftWidth: 3, borderColor: c.red, paddingLeft: 10, marginVertical: 8 }}>
            <P small>{a.xiongsha.join('、')}。{t('结婚、搬家、开业、签约等大事建议改期，可选：')}</P>
            {better.length > 0
              ? <View style={[styles.row, { marginTop: 6 }]}>{better.map((d) => <Btn key={d.date} small title={`${d.date.slice(5)}（${t(d.level)}）`} onPress={() => setDate(d.date)} />)}</View>
              : <P small soft>{t('本月剩余日子可切换到下个月查看，或用下方「择日」查找。')}</P>}
          </View>
        )}
        <P><Text style={{ fontWeight: '700' }}>{t('宜')} </Text>{a.yi.join('、')}</P>
        <P><Text style={{ fontWeight: '700' }}>{t('忌')} </Text>{a.ji.join('、')}</P>
        <P small soft>{a.jianchu} · {a.huangdao.god}{a.huangdao.good ? t('黄道') : t('黑道')} · {a.chong} · {a.sha}</P>
        {a.xiu && <P small soft>{t('值日星宿')} {a.xiu.full}（{t(a.xiu.luck)}） · {t('喜神')} {a.directions.xishen} · {t('财神')} {a.directions.caishen} · {t('福神')} {a.directions.fushen}</P>}
        {a.directions?.yanggui && <P small soft>{t('阳贵神')} {a.directions.yanggui} · {t('阴贵神')} {a.directions.yingui}</P>}
        {a.jishen?.length > 0 && <P small soft>{t('吉神宜趋')}：{a.jishen.join('、')}</P>}
        {a.xiongsha?.length > 0 && <P small soft>{t('凶煞宜忌')}：{a.xiongsha.join('、')}</P>}
        <P small soft>{t('彭祖百忌')}：{a.pengzu.join('，')}</P>
        <H style={{ marginTop: 10 }}>{t('时辰吉凶')}</H>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          {a.hours.map((h: any) => (
            <View key={h.branch} style={{ width: '48.5%', borderWidth: 1, borderColor: h.good ? c.gold : c.line, borderRadius: 3, paddingVertical: 5, paddingHorizontal: 8, marginBottom: 6 }}>
              <P small style={{ color: h.good ? c.gold : c.ink }}>{h.ganzhi}{t('时')} {t(h.god)}{h.good ? t('（吉）') : ''}</P>
              <Text style={{ fontSize: 11, color: c.soft }}>{h.range} · {t('冲')}{h.chong}</Text>
            </View>
          ))}
        </View>
      </Card>}
      <H>{t('择日')}</H>
      <Choice label="事项" value={ev} options={(config?.zeriEvents || []).map((x: string) => ({ v: x, l: t(x) }))} onChange={setEv} />
      {profiles.length > 0 && (
        <View style={{ marginBottom: 10 }}>
          <P small soft style={{ marginBottom: 4 }}>{t('当事人（排除相冲的日子，并按其喜用神打分）')}</P>
          <View style={styles.row}>{profiles.map((p) => {
            const on = who.includes(p.id);
            return <Pressable key={p.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setWho(on ? who.filter((x) => x !== p.id) : [...who, p.id].slice(-4))} style={{ borderWidth: 1, borderColor: on ? c.blue : c.line, backgroundColor: on ? c.blue : c.paper, borderRadius: 3, paddingVertical: 6, paddingHorizontal: 10, marginRight: 6, marginBottom: 6 }}><Text style={{ color: on ? c.paper : c.ink, fontSize: 14 }}>{on ? '✓ ' : ''}{p.name}</Text></Pressable>;
          })}</View>
        </View>
      )}
      <Btn primary title={busy ? '查找中…' : '查找未来 90 天吉日'} disabled={busy} onPress={zeri} />
      <Err msg={err} />
      {!!note && <P small style={{ color: c.gold, marginBottom: 6 }}>{note}</P>}
      {zr && !zr.days.length && <P soft>{t('未来 90 天没有找到合适的日子，可以减少当事人或换一个事项。')}</P>}
      {zr?.days.length > 0 && <>
        {zr.persons.length > 0 && <P small soft style={{ marginBottom: 8 }}>{t('已结合当事人喜用神打分')}：{zr.persons.map((p: any) => `${p.name}（${t('喜')}${p.fav.join('')}，${t('忌')}${p.ji.join('')}）`).join('；')}</P>}
        <PdfBar report={{ kind: 'zeri', result: zr, input: { event: zr.event } }} />
      </>}
      {zr?.days.map((d: any) => (
        <View key={d.date} style={{ borderTopWidth: 1, borderColor: c.line, paddingVertical: 8 }}>
          <P style={{ fontWeight: '700' }}>{d.date}　<Text style={{ fontWeight: '400', color: c.soft, fontSize: 13 }}>{d.lunar} · {d.dayGz} · {d.score}{t('分')}</Text></P>
          <P small soft>{d.reasons.join('；')}</P>
          {d.hours?.length > 0 && <P small>{t('吉时')}：{d.hours.join('、')}</P>}
          <View style={[styles.row, { marginTop: 6 }]}><Btn small title="看这天黄历" onPress={() => setDate(d.date)} /><Btn small title="提前一天提醒我" onPress={() => remind(d)} /></View>
        </View>
      ))}
      <CalendarTools onPick={setDate} />
    </Screen>
  );
}
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** 专题报告：事业、财运、婚恋、健康 */
function TopicReports({ pid }: { pid: string }) {
  const { t } = useApp();
  const [k, setK] = useState<'career' | 'wealth' | 'love' | 'health'>('wealth');
  const label = { career: '事业专题', wealth: '财运专题', love: '婚恋感情专题', health: '健康养生专题' }[k];
  return (
    <View>
      <H style={{ marginTop: 8 }}>{t('专题报告')}</H>
      <Seg value={k} options={[['career', '事业'], ['wealth', '财运'], ['love', '婚恋'], ['health', '健康']]} onChange={setK} />
      <Reading key={k} kind={k} refId={pid} label={label} />
      {k === 'wealth' && <P small soft>{t('财运专题依传统命理推断财星强弱、求财方式与年份节奏，不构成任何投资建议。')}</P>}
      {k === 'health' && <P small soft>{t('健康专题基于传统五行理论，仅供参考，不构成医疗诊断，身体不适请就医。')}</P>}
    </View>
  );
}
