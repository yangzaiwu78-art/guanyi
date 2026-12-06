// 手机端姓名测评报告与逐字信息
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Ask, Card, H, P, SERIF, api, styles, useApp } from './core';

const PART_LABEL: Record<string, string> = { bazi: '八字补益', shuli: '五格数理', sancai: '三才配置', yinlv: '音律', xingyi: '字形字义' };
const GE: [string, string, string][] = [['tian', '天格', '祖运，参考'], ['ren', '人格', '主运'], ['di', '地格', '前运'], ['wai', '外格', '副运'], ['zong', '总格', '后运']];

export function NameReportM({ r, refId }: { r: any; refId: string }) {
  const { c, t } = useApp();
  const name = `${r.surname}${r.given}`;
  const all = [...(r.surnameChars || []), ...(r.chars || [])];
  const luckColor = (l: string) => (l === '吉' || l === '优' || l === '良' ? c.gold : l === '凶' || l === '差' ? c.red : c.soft);
  const Notes = ({ list }: { list: { tone: string; text: string }[] }) => <>{list.map((n, i) => <P key={i} small style={{ color: n.tone === 'bad' ? c.red : c.ink }}>{n.tone === 'good' ? '✓ ' : n.tone === 'bad' ? '✗ ' : '· '}{n.text}</P>)}</>;
  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row' }}>
            {all.map((ch: any, i: number) => (
              <View key={i} style={{ alignItems: 'center', marginRight: 6 }}>
                <Text style={{ color: c.soft, fontSize: 12 }}>{ch.mark}</Text>
                <Text style={{ fontFamily: SERIF, fontSize: 32, fontWeight: '700', color: c.ink }}>{ch.char}</Text>
              </View>
            ))}
          </View>
          <View style={styles.row}>
            <Text style={{ fontFamily: SERIF, fontSize: 28, color: c.ink }}>{r.score}</Text>
            <Text style={{ color: luckColor(r.grade), marginLeft: 6, fontWeight: '700' }}>{r.grade}</Text>
            <Ask anchor={{ kind: 'naming', refId, itemKey: `eval:${name}`, label: `「${name}」姓名测评`, value: `${r.score}分（${r.grade}）` }} />
          </View>
        </View>
        <P small soft>{t('姓')}：{r.surname}{r.compound ? `（${t('复姓')}）` : ''}　{t('名')}：{r.given}　{t('平仄')}：{r.tones}</P>
        {Object.entries(r.parts).map(([k, v]: any) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
            <Text style={{ width: 72, color: c.ink, fontSize: 13 }}>{t(PART_LABEL[k])}</Text>
            {v === null ? <Text style={{ color: c.soft, fontSize: 12 }}>{t('选择档案后评估')}</Text> : (
              <>
                <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: c.bg, overflow: 'hidden' }}><View style={{ width: `${(v / r.max[k]) * 100}%`, height: 8, backgroundColor: c.red }} /></View>
                <Text style={{ width: 48, textAlign: 'right', color: c.ink, fontSize: 12 }}>{v}/{r.max[k]}</Text>
              </>
            )}
          </View>
        ))}
      </Card>
      <Card>
        <H>{t('逐字信息')}</H>
        {all.map((ch: any, i: number) => (
          <P key={i} small>
            <Text style={{ fontFamily: SERIF, fontWeight: '700' }}>{ch.char}</Text>{ch.trad !== ch.char ? `（${ch.trad}）` : ''} {ch.mark} · {ch.kangxi}{t('画')} · {ch.element}（{t(ch.elementMethod)}）
            {i < (r.surnameChars || []).length ? ` · ${t('姓')}` : ''}{!ch.common ? ` · ${t('生僻')}` : ''}{ch.polyphonic ? ` · ${t('多音')}` : ''}{ch.meaning ? `\n  ${ch.meaning}` : ''}
          </P>
        ))}
        <P small soft>{t('康熙笔画按繁体字形、部首还原计算（如氵算 4 画、艹算 6 画），一至十按数值计。五行优先按字义，其次按部首，最后按字音。')}</P>
      </Card>
      <Card>
        <H>{t('五格与 81 数理')}</H>
        {GE.map(([k, label, desc]) => (
          <View key={k} style={[styles.row, { paddingVertical: 3 }]}>
            <Text style={{ width: 44, color: c.ink }}>{t(label)}</Text>
            <Text style={{ width: 30, color: c.ink }}>{r.wuge[k]}</Text>
            <Text style={{ flex: 1, color: c.ink }}>{r.wuge.info[k].title} <Text style={{ color: luckColor(r.wuge.luck[k]), fontWeight: '700' }}>{r.wuge.luck[k]}</Text></Text>
            <Text style={{ color: c.soft, fontSize: 12 }}>{t(desc)}</Text>
          </View>
        ))}
        <P small style={{ marginTop: 6 }}>{t('三才')} {r.wuge.sancai.text}（<Text style={{ color: luckColor(r.wuge.sancai.luck) }}>{r.wuge.sancai.luck}</Text>）</P>
        <P small soft>{r.wuge.sancai.chenggong}{'\n'}{r.wuge.sancai.jichu}{'\n'}{r.wuge.sancai.shejiao}</P>
      </Card>
      <Card>
        {r.notes.bazi.length > 0 && <><H>{t('八字补益')}</H><Notes list={r.notes.bazi} /></>}
        <H>{t('音律')}</H><Notes list={r.notes.yinlv} />
        <H>{t('字形与字义')}</H><Notes list={r.notes.xingyi} />
        <H>{t('建议')}</H>{r.suggestions.map((s: string, i: number) => <P key={i} small>· {s}</P>)}
        {r.strokeCombos?.length > 0 && <P small soft>{t('此姓的吉祥笔画组合（名字各字康熙笔画）')}：{r.strokeCombos.map((x: any) => x.strokes.join('+')).join('、')}</P>}
        <P small soft>{t('五格、81 数理与五行取法出自民国以来的姓名学，各派说法不一；名字好坏还要看寓意、读写与家人的喜好，仅供参考。')}</P>
      </Card>
    </>
  );
}

export function CharPeekM({ text, surname }: { text: string; surname?: string }) {
  const { c, t } = useApp();
  const [list, setList] = useState<any[]>([]);
  useEffect(() => {
    if (!text) { setList([]); return; }
    const h = setTimeout(() => { api.post<any[]>('/api/naming/chars', { text, surname }).then(setList).catch(() => setList([])); }, 300);
    return () => clearTimeout(h);
  }, [text, surname]);
  if (!list.length) return null;
  return <P small soft>{list.map((x) => (x.missing ? `${x.char}：${t('未收录，请手填笔画')}` : `${x.char}${x.trad !== x.char ? `（${x.trad}）` : ''} ${x.kangxi}${t('画')} ${x.mark} ${x.element}${!x.common ? ` ${t('生僻')}` : ''}`)).join('　')}</P>;
}
