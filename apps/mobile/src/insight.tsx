// 手机端：吉凶一览 · 推演过程 · 趋吉避凶方案
import React, { useEffect, useState } from 'react';
import { InteractionManager, Pressable, Text, View } from 'react-native';
import { Ask, Card, H, P, SERIF, TxNote, api, navRef, styles, useApp, useTx } from './core';

// 同一批条目只请求一次
const refsCache = new Map<string, Promise<any[][]>>();
function useBookRefs(kind: string, items: string[]) {
  const key = kind + '\u0001' + items.join('\u0002');
  const [data, setData] = useState<any[][] | null>(null);
  useEffect(() => {
    if (!items.length) return;
    let live = true;
    // 等页面动画和首屏渲染结束再查（第一次要读入书目索引，避免打开命盘时卡一下）
    const task = InteractionManager.runAfterInteractions(() => {
      let p = refsCache.get(key);
      if (!p) { p = api.post<any[][]>('/api/books/refs', { kind, items }).catch(() => items.map(() => [])); refsCache.set(key, p); if (refsCache.size > 40) refsCache.delete(refsCache.keys().next().value!); }
      p.then((d) => live && setData(d));
    });
    return () => { live = false; task.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return data;
}
/** 条目后的「典」：点开跳到书中原文 */
function BookRef({ hit, from }: { hit?: any; from: { kind: string; ref: string } }) {
  const { c } = useApp();
  if (!hit) return null;
  return (
    <Text onPress={() => navRef.isReady() && navRef.navigate('Reader', { id: hit.bookId, n: hit.chapter, p: hit.para, t: hit.term.includes(':') ? '' : hit.term, fromKind: from.kind, fromRef: from.ref })}
      style={{ color: c.blue, fontFamily: SERIF, fontSize: 12 }}>{`  〔典〕《${hit.title}》${hit.ocr ? '扫描本' : hit.chapterTitle.slice(0, 8)}`}</Text>
  );
}

type Mk = (itemKey: string, label: string, value?: string, basis?: string) => any;

export function InsightCards({ insight, mk, title }: { insight: any; mk: Mk; title?: string }) {
  const { c, t } = useApp();
  const [showDerive, setShowDerive] = useState(false);
  const x = useTx();
  const a0 = mk('_', '_');
  const from = { kind: a0.kind, ref: a0.refId };
  const ins = insight || { good: [], bad: [], derivation: [], plan: [] };
  const items = [...ins.good.map((g: any) => g.text), ...ins.bad.map((b: any) => b.text), ...ins.derivation.map((d: any) => `${d.step}：${d.result}。${d.basis || ''}`)];
  const refs = useBookRefs(a0.kind, items);
  if (!insight) return null;
  const { good, bad, derivation, plan, general, summary } = insight;
  const r = (i: number) => <BookRef hit={refs?.[i]?.[0]} from={from} />;
  return (
    <>
      <Card>
        <View style={styles.row}><H style={{ marginBottom: 0, flex: 1 }}>{t(title || '吉凶一览')}</H><Ask anchor={mk('insight:summary', '吉凶一览', summary)} /></View>
        <TxNote /><P small soft>{x(summary)}</P>
        <Text style={{ fontWeight: '700', color: c.gold, marginTop: 6 }}>{t('有利')}（{good.length}）</Text>
        {good.map((g: any, i: number) => <P key={`g${i}`} small>· <Text style={{ color: c.gold }}>{t(g.aspect)}</Text>　{x(g.text)}{r(i)}</P>)}
        <Text style={{ fontWeight: '700', color: c.red, marginTop: 8 }}>{t('不利')}（{bad.length}）</Text>
        {bad.length ? bad.map((b: any, i: number) => <P key={`b${i}`} small>· <Text style={{ color: c.red }}>{t(b.aspect)}</Text>　{x(b.text)}{r(good.length + i)}</P>) : <P small soft>{t('暂无明显不利因素。')}</P>}
      </Card>
      <Card>
        <Pressable onPress={() => setShowDerive(!showDerive)} accessibilityRole="button">
          <H style={{ marginBottom: 0 }}>{t('推演过程')} {showDerive ? '▾' : '▸'}</H>
        </Pressable>
        {showDerive && derivation.map((d: any, i: number) => (
          <View key={i} style={{ marginTop: 6 }}>
            <View style={styles.row}>
              <Text style={{ flex: 1, color: c.ink }}><Text style={{ fontWeight: '700' }}>{i + 1}. {t(d.step)}　</Text><Text style={{ fontFamily: SERIF }}>{x(d.result)}</Text></Text>
              <Ask anchor={mk(`derive:${d.step}`, `推演·${d.step}`, d.result, d.basis)} />
            </View>
            {!!d.basis && <P small soft>{x(d.basis)}{r(good.length + bad.length + i)}</P>}
          </View>
        ))}
      </Card>
      <H>{t('趋吉避凶方案')}</H>
      {plan.map((p: any) => (
        <Card key={p.key} style={{ borderLeftWidth: 3, borderLeftColor: p.severity === '高' ? c.red : p.severity === '中' ? c.gold : c.line }}>
          <View style={styles.row}>
            <Text style={{ flex: 1, fontFamily: SERIF, fontWeight: '700', color: c.ink }}>{x(p.risk)} <Text style={{ fontSize: 12, color: p.severity === '高' ? c.red : c.soft }}>（{t('风险')}{t(p.severity)}）</Text></Text>
            <Ask anchor={mk(`plan:${p.key}`, `规避方案：${p.risk}`, p.actions.join('；'), p.why)} />
          </View>
          <P small soft>{t('原因')}：{x(p.why)}</P>
          {p.actions.map((a: string, i: number) => <P key={i} small>{i + 1}. {x(a)}</P>)}
          {!!p.timing && <P small><Text style={{ fontWeight: '700' }}>{t('时间')}　</Text>{x(p.timing)}</P>}
          {p.avoid?.length > 0 && <P small><Text style={{ fontWeight: '700' }}>{t('避免')}　</Text>{x(p.avoid.join('；'))}</P>}
        </Card>
      ))}
      {general?.length > 0 && <Card><H>{t('日常调和')}</H>{general.map((g: string, i: number) => <P key={i} small>· {x(g)}</P>)}</Card>}
    </>
  );
}
