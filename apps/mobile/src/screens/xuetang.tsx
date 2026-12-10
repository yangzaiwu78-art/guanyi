// 手机端：易学学堂（六十四卦与八卦），对应网页版 apps/web/src/pages/xuetang.tsx
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ask, Btn, Card, Err, Field, H, Hexagram, Loading, P, SERIF, Screen, api, styles, useApp, useLoad } from '../core';

export function XuetangScreen({ navigation, route }: any) {
  const { c, t } = useApp();
  const num = Number(route?.params?.num) || 0;
  const hx = useLoad(() => api.get('/api/xuetang/hexagrams'), []);
  const tg = useLoad(() => api.get('/api/xuetang/trigrams'), []);
  const [q, setQ] = useState('');
  const list = useMemo(() => (hx.data || []).filter((h: any) => !q || h.name.includes(q) || h.fullName.includes(q) || String(h.number) === q.trim()), [hx.data, q]);
  const cur = (hx.data || []).find((h: any) => h.number === num);
  const open = (n: number) => navigation.push('Xuetang', { num: n });

  if (num) return (
    <Screen title="学堂" sub="六十四卦 · 八卦">
      {hx.loading && <Loading />}
      <Err msg={hx.error} />
      {cur && (
        <Card>
          <View style={{ alignItems: 'center', marginBottom: 10 }}><Hexagram lines={cur.lines} size={110} /></View>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <H>{t('第{n}卦', { n: cur.number })} · {cur.fullName}</H>
            <Ask anchor={{ kind: 'xuetang', refId: String(cur.number), itemKey: `hex:${cur.number}`, label: `${cur.name}卦（${cur.fullName}）`, value: cur.judgment, basis: `上${cur.upper}下${cur.lower}，${cur.palace}${cur.palaceOrder}` }} />
          </View>
          <Text style={{ fontFamily: SERIF, fontSize: 18, color: c.ink, marginVertical: 8 }}>{cur.name}：{cur.judgment}</Text>
          <P small soft>{t('上卦')} {cur.upper} · {t('下卦')} {cur.lower} · {cur.palace}{cur.palaceOrder} · {t('世')}{cur.shi} {t('应')}{cur.ying}</P>
          <View style={[styles.row, { marginTop: 10 }]}>
            {cur.number > 1 && <Btn small title={`‹ ${t('上一卦')}`} onPress={() => navigation.replace('Xuetang', { num: cur.number - 1 })} />}
            {cur.number < 64 && <Btn small title={`${t('下一卦')} ›`} onPress={() => navigation.replace('Xuetang', { num: cur.number + 1 })} />}
          </View>
        </Card>
      )}
    </Screen>
  );

  return (
    <Screen title="学堂" sub="六十四卦 · 八卦">
      <P small soft>{t('按文王卦序浏览六十四卦：卦辞、上下卦、八宫世应。点「问」可以请 AI 讲解卦义与现代理解。')}</P>
      {(hx.loading || tg.loading) && <Loading />}
      <Err msg={hx.error || tg.error} />
      {tg.data && (
        <Card>
          <H>{t('八卦')}</H>
          {tg.data.map((g: any) => (
            <View key={g.name} style={[styles.row, { justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6, borderTopWidth: 1, borderTopColor: c.line }]}>
              <Text style={{ fontFamily: SERIF, fontSize: 20, color: c.ink, width: 34 }}>{g.name}</Text>
              <View style={{ flex: 1 }}>
                <P small>{t('象')} {g.image} · {t('性')} {g.nature} · {t('五行')} {g.element} · {t('方位')} {g.direction}</P>
                <P small soft>{t('家人')} {g.family} · {t('身体')} {g.body} · {t('先天数')} {g.xiantian}</P>
              </View>
              <Ask anchor={{ kind: 'xuetang', refId: g.name, itemKey: `trigram:${g.name}`, label: `${g.name}卦`, value: `象${g.image}，性${g.nature}，五行${g.element}，${g.direction}，${g.family}` }} />
            </View>
          ))}
        </Card>
      )}
      {hx.data && (
        <Card>
          <H>{t('六十四卦')}</H>
          <Field label="搜索卦名或序号" value={q} onChangeText={setQ} autoCapitalize="none" />
          <View style={[styles.row, { flexWrap: 'wrap', justifyContent: 'flex-start', marginTop: 6 }]}>
            {list.map((h: any) => (
              <Pressable key={h.number} onPress={() => open(h.number)} accessibilityRole="button" accessibilityLabel={`${h.number} ${h.name}`}
                style={({ pressed }) => ({ width: '25%', alignItems: 'center', paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}>
                <Hexagram lines={h.lines} size={44} />
                <Text style={{ fontSize: 11, color: c.soft, marginTop: 4 }}>{h.number}</Text>
                <Text style={{ fontFamily: SERIF, fontSize: 14, color: c.ink }}>{h.name}</Text>
              </Pressable>
            ))}
          </View>
        </Card>
      )}
    </Screen>
  );
}
