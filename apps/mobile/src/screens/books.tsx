// 手机端典籍书房：书架、目录、阅读（高亮跳转段落、原文问 AI）、全文搜索、本机导入 TXT
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { toTraditional } from '@yijing/engine';
import { Btn, Card, Err, Field, H, Loading, MODE, P, SERIF, Screen, api, styles, useApp, useLoad } from '../core';

export interface BookHit { bookId: string; title: string; chapter: number; chapterTitle: string; para: number; snippet: string; term: string }
export const readerParams = (h: Pick<BookHit, 'bookId' | 'chapter' | 'para' | 'term'>, from?: { kind: string; ref?: string }) =>
  ({ id: h.bookId, n: h.chapter, p: h.para, t: h.term && !h.term.includes(':') ? h.term : '', fromKind: from?.kind, fromRef: from?.ref });

const CATS = ['易学', '命理', '卜筮', '风水', '择日', '相学'];

export function BooksScreen({ navigation }: any) {
  const { c, t } = useApp();
  const books = useLoad(() => api.get<any[]>('/api/books'), []);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<BookHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const search = async () => {
    if (!q.trim()) { setHits(null); return; }
    setBusy(true); setErr('');
    try { setHits(await api.get(`/api/books/search?q=${encodeURIComponent(q.trim())}`)); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const importTxt = async () => {
    setErr('');
    try {
      const pick = await DocumentPicker.getDocumentAsync({ type: ['text/plain', 'application/json', '*/*'], copyToCacheDirectory: true });
      if (pick.canceled || !pick.assets?.[0]) return;
      const a = pick.assets[0];
      setBusy(true);
      const text = await FileSystem.readAsStringAsync(a.uri);
      const body = /\.json$/i.test(a.name) ? { book: text } : { title: a.name.replace(/\.[^.]+$/, ''), text };
      const r = await api.post('/api/books/import', body);
      setErr(''); books.reload();
      navigation.navigate('Book', { id: r.id });
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <Screen title="典籍书房" sub="原文 · 检索 · 问 AI">
      <View style={[styles.row, { alignItems: 'flex-end' }]}>
        <View style={{ flex: 1 }}><Field label="搜索原文" value={q} onChangeText={setQ} onSubmitEditing={search} placeholder={t('如：天乙贵人、用神')} returnKeyType="search" /></View>
        <Btn primary small title="搜索" onPress={search} disabled={busy} />
      </View>
      <Err msg={err || books.error} />
      {busy && <Loading />}
      {hits && (
        <Card>
          <H>{t('搜索结果')}（{hits.length}）</H>
          {!hits.length && <P small soft>{t('没有找到。可以换成简体或繁体再试，或只搜两三个字。')}</P>}
          {hits.map((h) => (
            <Pressable key={`${h.bookId}:${h.chapter}:${h.para}`} onPress={() => navigation.navigate('Reader', readerParams({ ...h, term: q }))} style={{ paddingVertical: 6, borderBottomWidth: 1, borderColor: c.line }}>
              <Text style={{ color: c.blue, fontFamily: SERIF }}>《{h.title}》{h.chapterTitle}</Text>
              <P small soft>{h.snippet}</P>
            </Pressable>
          ))}
        </Card>
      )}
      {!books.data && !books.error && <Loading />}
      {CATS.map((cat) => {
        const list = (books.data || []).filter((b) => b.category === cat);
        if (!list.length) return null;
        return (
          <View key={cat}>
            <H>{t(cat)}</H>
            <View style={[styles.row, { gap: 8, marginBottom: 12 }]}>
              {list.map((b) => (
                <Pressable key={b.id} onPress={() => navigation.navigate('Book', { id: b.id })} accessibilityRole="button"
                  style={{ width: '47%', backgroundColor: c.paper, borderWidth: 1, borderColor: c.line, borderLeftWidth: 4, borderLeftColor: b.status === 'full' ? c.blue : c.line, padding: 10, borderRadius: 3 }}>
                  <Text style={{ fontFamily: SERIF, fontSize: 16, fontWeight: '600', color: b.status === 'full' ? c.ink : c.soft }}>{b.title}</Text>
                  <Text style={{ fontSize: 12, color: c.soft }}>{[b.dynasty, b.author].filter(Boolean).join(' · ')}</Text>
                  <Text style={{ fontSize: 12, color: c.soft }}>{b.status === 'full' ? `${b.chapters} ${t('章')}${b.ocr ? ' · OCR' : ''}` : t('待导入')}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        );
      })}
      {MODE === 'local' && (
        <Card>
          <H>{t('导入书籍')}</H>
          <P small soft>{t('可导入 TXT 全文（UTF-8，以「## 」开头的行作为篇章标题）或书房导出的书。扫描版 PDF 请在电脑上用导入工具转换后再打包进 App。')}</P>
          <Btn title="选择 TXT 文件导入" onPress={importTxt} disabled={busy} />
        </Card>
      )}
    </Screen>
  );
}

export function BookScreen({ route, navigation }: any) {
  const { c, t } = useApp();
  const ins = useSafeAreaInsets();
  const id = route.params.id;
  const { data, error } = useLoad(() => api.get<any>(`/api/books/${id}`), [id]);
  useEffect(() => { if (data) navigation.setOptions({ title: data.meta.title }); }, [data, navigation]);
  if (error) return <Screen title="典籍"><Err msg={error} /></Screen>;
  if (!data) return <Screen title="典籍"><Loading /></Screen>;
  const { meta, toc } = data;
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ padding: 16, paddingBottom: 48 + ins.bottom }}
      data={toc}
      keyExtractor={(x: any) => String(x.n)}
      initialNumToRender={30}
      ListHeaderComponent={
        <Card>
          <Text style={{ fontFamily: SERIF, fontSize: 20, fontWeight: '700', color: c.ink }}>{meta.title}</Text>
          <P small soft>{[meta.dynasty, meta.author].filter(Boolean).join(' · ')}</P>
          <P small>{meta.summary}</P>
          {!!meta.edition && <P small soft>{t('底本')}：{meta.edition}</P>}
          {meta.ocr && <P small style={{ color: c.gold }}>{t('本书由扫描件 OCR 识别而来，难免有错字。')}</P>}
          {meta.status === 'catalog' && <P small style={{ color: c.red }}>{t('这本书还没有导入全文。')}</P>}
        </Card>
      }
      renderItem={({ item, index }: any) => (
        <View>
          {!!item.volume && (index === 0 || toc[index - 1].volume !== item.volume) && <H style={{ marginTop: 8 }}>{item.volume}</H>}
          <Pressable onPress={() => navigation.navigate('Reader', { id, n: item.n })} style={{ paddingVertical: 9, borderBottomWidth: 1, borderColor: c.line }}>
            <Text style={{ fontFamily: SERIF, fontSize: 15, color: c.ink }}>{item.title}</Text>
          </Pressable>
        </View>
      )}
    />
  );
}

/** 阅读页：段落多时用列表虚拟化，跳转的段落居中并高亮 */
export function ReaderScreen({ route, navigation }: any) {
  const { c, t, ask } = useApp();
  const ins = useSafeAreaInsets();
  const { id, n, p: target = -1, t: term = '', fromKind, fromRef } = route.params;
  const { data, error } = useLoad(() => api.get<any>(`/api/books/${id}/chapters/${n}`), [id, n]);
  const list = useRef<FlatList>(null);
  useEffect(() => { if (data) navigation.setOptions({ title: data.chapter.title.slice(0, 14) }); }, [data, navigation]);
  const variants = useMemo(() => (term ? [...new Set([term, toTraditional(term)])] : []), [term]);
  const go = (to: any) => to && navigation.replace('Reader', { id, n: to.n, fromKind, fromRef });
  const renderItem = useCallback(({ item, index }: any) => {
    const hit = index === target;
    const parts = hit && variants.length ? item.t.split(new RegExp(`(${variants.map((v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g')) : [item.t];
    return (
      <View style={{ flexDirection: 'row', paddingVertical: 6, paddingHorizontal: 8, borderLeftWidth: 2, borderLeftColor: hit ? c.red : 'transparent', backgroundColor: hit ? c.paper : 'transparent' }}>
        <Text selectable style={{ flex: 1, fontFamily: SERIF, fontSize: 17, lineHeight: 30, color: c.ink }}>
          {parts.map((s: string, i: number) => (variants.includes(s) ? <Text key={i} style={{ backgroundColor: c.gold + '55' }}>{s}</Text> : s))}
          {item.pg ? <Text style={{ fontSize: 11, color: c.soft }}>{`  〔${t('原书')}${item.pg}〕`}</Text> : null}
        </Text>
        {item.t.length >= 8 && <Pressable accessibilityRole="button" accessibilityLabel={t('就这段原文问 AI')} hitSlop={8}
          onPress={() => ask({ kind: 'book', refId: id, itemKey: `para:${n}:${index}`, label: `《${data.meta.title}》${data.chapter.title}`, value: item.t.slice(0, 1500), ...(fromRef ? { fromKind, fromRef } : {}) } as any)}
          style={{ borderWidth: 1, borderColor: c.line, width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: 2, marginLeft: 6, marginTop: 4 }}>
          <Text style={{ fontFamily: SERIF, fontSize: 12, color: c.blue }}>问</Text>
        </Pressable>}
      </View>
    );
  }, [c, t, ask, data, target, variants, id, n, fromKind, fromRef]);
  if (error) return <Screen title="典籍"><Err msg={error} /></Screen>;
  if (!data) return <Screen title="典籍"><Loading /></Screen>;
  const { meta, chapter, prev, next } = data;
  return (
    <FlatList
      ref={list}
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ padding: 12, paddingBottom: 48 + ins.bottom }}
      data={chapter.paras}
      keyExtractor={(_: any, i: number) => String(i)}
      renderItem={renderItem}
      initialNumToRender={Math.max(20, target + 5)}
      windowSize={9}
      onLayout={() => { if (target > 0) setTimeout(() => list.current?.scrollToIndex({ index: Math.min(target, chapter.paras.length - 1), viewPosition: 0.3, animated: false }), 50); }}
      onScrollToIndexFailed={(e) => setTimeout(() => list.current?.scrollToOffset({ offset: e.averageItemLength * e.index, animated: false }), 50)}
      ListHeaderComponent={
        <View style={{ marginBottom: 8 }}>
          <Text style={{ fontFamily: SERIF, fontSize: 20, fontWeight: '700', color: c.ink }}>{chapter.title}</Text>
          <P small soft>《{meta.title}》{chapter.volume ? ` · ${chapter.volume}` : ''}</P>
          {meta.ocr && <P small style={{ color: c.gold }}>{t('OCR 识别文本，可能有错字。')}</P>}
        </View>
      }
      ListFooterComponent={
        <View style={[styles.row, { justifyContent: 'space-between', marginTop: 12 }]}>
          {prev ? <Btn small title={`← ${prev.title.slice(0, 8)}`} onPress={() => go(prev)} /> : <View />}
          {next ? <Btn small title={`${next.title.slice(0, 8)} →`} onPress={() => go(next)} /> : <View />}
        </View>
      }
    />
  );
}
