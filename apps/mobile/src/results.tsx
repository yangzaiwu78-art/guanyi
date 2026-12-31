// 手机端：各类测算的结果区。功能页与「我的记录」共用，保证历史记录里也能看到完整结果。
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ask, Card, H, P, PdfBar, PlainSummary, Reading, SERIF, TxNote, styles, useApp, useTx } from './core';
import { InsightCards } from './insight';
import { NameReportM } from './namereport';
import { YinPhotoWallM } from './yinphotos';
import { FangweiTabs } from './fangwei';

type Rec = { id: string; result: any; insight?: any; input?: any };
const Pdf = ({ kind, rec, year }: { kind: string; rec: Rec; year?: number }) => <PdfBar refId={rec.id} report={{ kind, result: rec.result, insight: rec.insight, input: rec.input, year }} />;

/** 结果页最上面的大白话总结 */
const Plain = ({ kind, rec, title, year }: { kind: string; rec: Rec; title: string; year?: number }) => <PlainSummary kind={kind} result={rec.result} insight={rec.insight} year={year} title={title} anchor={{ kind, refId: rec.id, itemKey: 'free', label: title } as any} />;

export function HehunBody({ rec }: { rec: Rec }) {
  const { c, t } = useApp();
  const r = rec.result;
  return (
    <>
      <Plain kind="hehun" rec={rec} title="合婚" />
      <Pdf kind="hehun" rec={rec} />
      <Card>
        <View style={styles.row}><Text style={{ fontFamily: SERIF, fontSize: 28 }}>{r.total}</Text><P soft> / 100 · {r.level}</P><Ask anchor={{ kind: 'hehun', refId: rec.id, itemKey: 'total', label: '合婚总评', value: `${r.total}分，${r.level}` }} /></View>
        {r.items.map((i: any) => <View key={i.key} style={[styles.row, { marginTop: 6 }]}><P small style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{i.title} {i.score}/{i.max}　</Text>{i.detail}{i.basis ? <Text style={{ color: c.soft }}>{`\n${t('依据')}：${i.basis}`}</Text> : null}</P><Ask anchor={{ kind: 'hehun', refId: rec.id, itemKey: i.key, label: i.title, value: i.detail, basis: i.basis }} /></View>)}
        {r.advice.map((x: string) => <P key={x} small soft>· {x}</P>)}
      </Card>
      {r.years && (r.years.good.length > 0 || r.years.avoid.length > 0) && (
        <Card>
          <H>{r.mode === 'partner' ? t('宜启动合作的年份') : t('宜成婚的年份')}</H>
          {r.years.good.map((y: any) => <P key={y.year} small><Text style={{ color: c.gold, fontWeight: '700' }}>{y.year} {y.ganzhi} {t('宜')}　</Text>{y.reasons.filter((x: string) => !/冲/.test(x)).join('；')}</P>)}
          {r.years.avoid.map((y: any) => <P key={y.year} small><Text style={{ color: c.red, fontWeight: '700' }}>{y.year} {y.ganzhi} {t('避')}　</Text>{y.reasons.filter((x: string) => /冲/.test(x)).join('；')}</P>)}
          <P small soft>{t('以流年红鸾天喜星动、合夫妻宫、配偶星透出为宜，冲夫妻宫、冲太岁为忌。确定年份后，可到黄历「择日」按两人八字挑选具体日子。')}</P>
        </Card>
      )}
      <InsightCards insight={rec.insight} mk={(itemKey, label, value, basis) => ({ kind: 'hehun', refId: rec.id, itemKey, label, value, basis })} title="相处吉凶" />
      <Reading kind="hehun" refId={rec.id} label="合婚报告" />
    </>
  );
}

export function NamingBody({ rec }: { rec: Rec }) {
  const { c, t } = useApp();
  const r = rec.result;
  return (
    <>
      <Plain kind="naming" rec={rec} title="起名" />
      <Pdf kind="naming" rec={rec} />
      <P small soft>{r.yongshen.summary}</P>
      {r.current && <><H>{t('现名测评')}</H><NameReportM r={r.current} refId={rec.id} /></>}
      {r.combos?.length > 0 && <P small soft>{t('此姓的吉祥笔画组合')}：{r.combos.map((x: any) => x.strokes.join('+')).join('、')}</P>}
      {r.names.map((n: any) => (
        <Card key={n.name}>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <Text style={{ fontFamily: SERIF, fontSize: 24, fontWeight: '700', color: c.ink }}>{n.name}</Text>
            <View style={styles.row}>
              <P>{n.score}{n.report?.grade ? ` ${n.report.grade}` : ''}</P>
              {r.current && <Text style={{ color: n.score > r.current.score ? c.gold : c.soft, marginLeft: 6 }}>{n.score > r.current.score ? '+' : ''}{n.score - r.current.score}</Text>}
              <Ask anchor={{ kind: 'naming', refId: rec.id, itemKey: `name:${n.name}`, label: n.name, value: `${n.score}分`, basis: n.reasons.join('；') }} />
            </View>
          </View>
          <P small soft>{n.chars.map((ch: any) => `${ch.char}（${ch.mark || `${ch.pinyin}${ch.tone}`}·${ch.element}·${ch.strokes}${t('画')}）${ch.meaning || ''}`).join('\n')}</P>
          <P small>{t('人格')}{n.wuge.ren}{n.wuge.info ? `·${n.wuge.info.ren.title}` : ''}{n.wuge.luck.ren} · {t('总格')}{n.wuge.zong}{n.wuge.luck.zong} · {t('三才')}{n.wuge.sancai.luck}</P>
          {n.report?.notes?.yinlv?.filter((x: any) => x.tone === 'bad').map((x: any, i: number) => <P key={i} small style={{ color: c.red }}>{x.text}</P>)}
        </Card>
      ))}
      <Reading kind="naming" refId={rec.id} label="名字点评" />
    </>
  );
}

export function FengshuiBody({ rec }: { rec: Rec }) {
  const { c, t } = useApp();
  const r = rec.result;
  return (
    <>
      <Plain kind="fengshui" rec={rec} title="阳宅风水" year={Number(rec.input?.year) || undefined} />
      <Pdf kind="fengshui" rec={rec} year={rec.input?.year} />
      <Card>
        <H>{r.bazhai.houseGua} · {r.flyingStars.periodName} · {r.flyingStars.pattern}</H>
        {r.flyingStars.patterns?.map((p: any) => <P key={p.name} small style={{ color: p.tone === 'good' ? c.gold : c.red }}>{p.name}：{p.text}</P>)}
        {r.bazhai.match && <P small>{r.bazhai.match}</P>}
        {r.bazhai.directions.map((d: any) => <View key={d.palace} style={styles.row}><P small style={{ flex: 1, color: d.luck.includes('吉') ? c.gold : c.ink }}>{t(d.direction)} {d.star}（{d.luck}）{d.personalStar ? ` / ${d.personalStar}` : ''}</P><Ask anchor={{ kind: 'fengshui', refId: rec.id, itemKey: `bazhai:${d.palace}`, label: `${d.direction}${d.star}`, value: d.desc }} /></View>)}
        {r.flyingStars.annualAlerts?.length > 0 && <View style={{ marginVertical: 6 }}><Text style={{ fontWeight: '700', color: c.red }}>{t('今年需留意')}</Text>{r.flyingStars.annualAlerts.map((x: string) => <P key={x} small>· {x}</P>)}</View>}
        {r.flyingStars.chart.map((p: any) => (
          <View key={p.palace} style={{ marginTop: 6 }}>
            <P small><Text style={{ fontWeight: '700', color: p.advice?.level === '注意' ? c.red : c.ink }}>{t(p.direction)}{p.advice ? ` · ${t(p.advice.level)}` : ''}</Text>　{t('运星')}{p.yun} {t('山星')}{p.shan} {t('向星')}{p.xiang}{p.annual ? ` ${t('年星')}${p.annual}` : ''}</P>
            {p.advice?.tips.map((x: string) => <P key={x} small soft>· {x}</P>)}
          </View>
        ))}
      </Card>
      <InsightCards insight={rec.insight} mk={(itemKey, label, value, basis) => ({ kind: 'fengshui', refId: rec.id, itemKey, label, value, basis })} />
      <Reading kind="fengshui" refId={rec.id} label="风水分析与布局建议" />
    </>
  );
}

export function XiangBody({ rec }: { rec: Rec }) {
  const { t } = useApp();
  const r = rec.result;
  return (
    <>
      <Plain kind="xiangxue" rec={rec} title="相学" />
      <Pdf kind="xiangxue" rec={rec} />
      <Card>{r.items.map((i: any) => <View key={i.key} style={[styles.row, { marginBottom: 6 }]}><P small style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{i.label}（{i.value}）</Text>{i.reading}</P><Ask anchor={{ kind: 'xiangxue', refId: rec.id, itemKey: i.key, label: `${i.label}：${i.value}`, value: i.reading }} /></View>)}<P small soft>{r.disclaimer}</P></Card>
      <InsightCards insight={rec.insight} mk={(itemKey, label, value, basis) => ({ kind: 'xiangxue', refId: rec.id, itemKey, label, value, basis })} title="优势与需留意" />
      <Reading kind="xiangxue" refId={rec.id} label={r.kind === 'palm' ? '手相解读' : '面相解读'} />
    </>
  );
}

const GRID = [4, 9, 2, 3, 5, 7, 8, 1, 6];
export function ShishiBody({ rec, kind }: { rec: Rec; kind: string }) {
  const { c, t } = useApp();
  const x = useTx();
  const r = rec.result;
  const mk = (itemKey: string, label: string, value?: string, basis?: string) => ({ kind, refId: rec.id, itemKey, label, value, basis });
  return (
    <>
      <Plain kind={kind} rec={rec} title={kind === 'qimen' ? '奇门遁甲' : '大六壬'} />
      <Pdf kind={kind} rec={rec} />
      {kind === 'qimen' && (
        <Card>
          <TxNote />
          <P small soft>{r.time} · {r.ganzhi.day}{t('日')} {r.ganzhi.hour}{t('时')} · {x(r.juName)} · {t('值符')}{r.zhiFu} · {t('值使')}{r.zhiShi}</P>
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
      {kind === 'liuren' && (
        <Card>
          <TxNote />
          <P small soft>{r.time} · {r.dayGz}{t('日')} {r.hourGz}{t('时')} · {t('月将')}{r.yueJiang.branch} · {t(r.method)}</P>
          <View style={[styles.row, { justifyContent: 'space-around', marginVertical: 6 }]}>
            {[...r.ke].reverse().map((k: any) => <View key={k.index} style={{ alignItems: 'center' }}><Text style={{ fontFamily: SERIF, fontSize: 18, color: c.ink }}>{k.upperName}</Text><Text style={{ fontFamily: SERIF, fontSize: 18, color: c.soft }}>{k.lowerLabel}</Text></View>)}
          </View>
          {r.sanchuan.map((s: any) => <View key={s.pos} style={styles.row}><P style={{ flex: 1 }}>{t(s.pos)} <Text style={{ fontFamily: SERIF }}>{s.branch}</Text> · {t(s.liuqin)} · {t(s.jiang)}{s.kong ? ` · ${t('空')}` : ''}</P><Ask anchor={mk(`chuan:${s.pos}`, `${s.pos}${s.branch}`, `${s.liuqin}，乘${s.jiang}`)} /></View>)}
          <P small soft>{x(r.methodNote)}</P>
        </Card>
      )}
      <InsightCards insight={rec.insight} mk={mk} />
      <Reading kind={kind} refId={rec.id} label={kind === 'qimen' ? '奇门解读' : '六壬解读'} />
    </>
  );
}

export function HaomaBody({ rec }: { rec: Rec }) {
  const { c, t } = useApp();
  const r = rec.result;
  return (
    <>
      <Plain kind="haoma" rec={rec} title="号码吉凶" />
      <Pdf kind="haoma" rec={rec} />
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
  );
}

export function YinzhaiBody({ rec, navigation }: { rec: Rec; navigation: any }) {
  const { c, t } = useApp();
  const r = rec.result;
  return (
    <>
      <Plain kind="yinzhai" rec={rec} title="阴宅风水" />
      <Pdf kind="yinzhai" rec={rec} />
      <Card>
        <H>{t('坐')}{r.sitting.name}{t('向')}{r.facing.name} · {r.ju ? `${t(r.ju)}${t('局')}` : t('未定局')} · {r.flyingStars.periodName} {t(r.flyingStars.pattern)}</H>
        {r.ring && (
          <View style={[styles.row, { marginTop: 4 }]}>
            {r.mountains.map((m: string) => (
              <View key={m} style={{ width: '16.66%', padding: 2 }}>
                <View style={{ borderWidth: m === r.facing.name || m === r.waterExit ? 2 : 1, borderColor: m === r.facing.name ? c.red : m === r.waterExit ? c.blue : c.line, borderRadius: 3, alignItems: 'center', paddingVertical: 3 }}>
                  <Text style={{ fontFamily: SERIF, fontWeight: '700', color: c.ink }}>{m}</Text>
                  <Text style={{ fontSize: 11, color: ['长生', '临官', '帝旺', '冠带'].includes(r.ring[m]) ? c.gold : c.soft }}>{t(r.ring[m])}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
        {r.ring && <P small soft>{t('红框为向，蓝框为水口。来水宜自长生、冠带、临官、帝旺方，去水宜出衰、病、死、墓、绝方。')}</P>}
        <Pressable onPress={() => navigation.navigate('Almanac')}><Text style={{ color: c.blue, marginTop: 6 }}>{t('选安葬吉日')} →</Text></Pressable>
      </Card>
      <Card>
        <H>{t('山水水口 · 当年方位 · 地理五诀 · 分金择日')}</H>
        <FangweiTabs facingDeg={r.facingDeg} year={r.year} A={(k: string, label: string, value?: string, basis?: string) => ({ kind: 'yinzhai', refId: rec.id, itemKey: k, label, value, basis })} exitM={r.waterExit || ''} fromM={r.waterFrom || ''} yin={{ deceased: r.deceasedBirthYear, descendants: r.descendantYears || [] }} />
      </Card>
      {r.photos?.length > 0 && <Card><H>{t('实景照片')}</H><YinPhotoWallM photos={r.photos} /></Card>}
      <InsightCards insight={rec.insight} mk={(k, label, value, basis) => ({ kind: 'yinzhai', refId: rec.id, itemKey: k, label, value, basis })} />
      <Reading kind="yinzhai" refId={rec.id} label="阴宅解读" />
    </>
  );
}

/** 按类别显示一条历史记录的完整结果 */
export function RecordBody({ kind, rec, navigation }: { kind: string; rec: Rec; navigation: any }) {
  switch (kind) {
    case 'hehun': return <HehunBody rec={rec} />;
    case 'naming': return <NamingBody rec={rec} />;
    case 'fengshui': return <FengshuiBody rec={rec} />;
    case 'xiangxue': return <XiangBody rec={rec} />;
    case 'haoma': return <HaomaBody rec={rec} />;
    case 'yinzhai': return <YinzhaiBody rec={rec} navigation={navigation} />;
    case 'qimen': case 'liuren': return <ShishiBody rec={rec} kind={kind} />;
    default: return (
      <>
        <Pdf kind={kind} rec={rec} />
        {rec.insight && <InsightCards insight={rec.insight} mk={(itemKey, label, value, basis) => ({ kind, refId: rec.id, itemKey, label, value, basis })} />}
        <Reading kind={kind} refId={rec.id} label="AI 解读" />
      </>
    );
  }
}
