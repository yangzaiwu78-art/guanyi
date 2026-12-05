// 典籍：推演结果旁的「书上怎么说」、追问抽屉里的原文、书房页与阅读页
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toTraditional as toTrad } from '@yijing/engine';
import { api, ErrorText, Page, Spinner, go, useApp, useLoad, useRoute } from './lib';

export interface BookHit { bookId: string; title: string; chapter: number; chapterTitle: string; para: number; snippet: string; term: string; score: number; ocr?: boolean }

/** 跳到原文的链接地址；from 记下来源结果，在原文上问 AI 时会一并参考那张盘 */
export const bookHref = (h: Pick<BookHit, 'bookId' | 'chapter' | 'para' | 'term'>, from?: { kind: string; ref?: string }) =>
  `#/books/${h.bookId}/${h.chapter}?p=${h.para}${h.term && !h.term.includes(':') ? `&t=${encodeURIComponent(h.term)}` : ''}${from?.ref ? `&from=${from.kind}:${from.ref}` : ''}`;

// 同一批条目只请求一次
const refsCache = new Map<string, Promise<BookHit[][]>>();
export function useBookRefs(kind: string, items: string[]): BookHit[][] | null {
  const key = kind + '\u0001' + items.join('\u0002');
  const [data, setData] = useState<BookHit[][] | null>(null);
  useEffect(() => {
    if (!items.length) { setData([]); return; }
    let live = true;
    let p = refsCache.get(key);
    if (!p) {
      p = api.post<BookHit[][]>('/api/books/refs', { kind, items }).catch(() => items.map(() => []));
      refsCache.set(key, p);
      if (refsCache.size > 60) refsCache.delete(refsCache.keys().next().value!);
    }
    p.then((d) => live && setData(d));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return data;
}

/** 条目后面的小书签：《三命通会》论天乙贵人 */
export function BookRefs({ hits, from }: { hits?: BookHit[]; from?: { kind: string; ref?: string } }) {
  const { t } = useApp();
  if (!hits?.length) return null;
  return (
    <span className="book-refs">
      {hits.map((h) => (
        <a key={`${h.bookId}:${h.chapter}:${h.para}`} className="book-ref" href={bookHref(h, from)} title={t('书上怎么说：{x}', { x: h.snippet })}>
          《{h.title}》{h.ocr ? t('扫描本') : h.chapterTitle.length > 10 ? h.chapterTitle.slice(0, 10) + '…' : h.chapterTitle}
        </a>
      ))}
    </span>
  );
}

/** 追问抽屉里：与这一项相关的原文摘录 */
export function BookPanel({ kind, text, terms, from }: { kind: string; text: string; terms?: string[]; from?: { kind: string; ref?: string } }) {
  const { t } = useApp();
  const [hits, setHits] = useState<BookHit[] | null>(null);
  useEffect(() => {
    let live = true;
    const qs = new URLSearchParams({ kind, text: text.slice(0, 800), limit: '5' });
    if (terms?.length) qs.set('terms', terms.join(','));
    api.get<BookHit[]>(`/api/books/lookup?${qs}`).then((h) => live && setHits(h)).catch(() => live && setHits([]));
    return () => { live = false; };
  }, [kind, text, terms?.join(',')]);
  if (!hits?.length) return null;
  return (
    <details className="book-panel">
      <summary>{t('书上怎么说')}（{hits.length}）</summary>
      <ul>
        {hits.map((h) => (
          <li key={`${h.bookId}:${h.chapter}:${h.para}`}>
            <a href={bookHref(h, from)}>《{h.title}》{h.ocr ? t('（扫描本 OCR）') : h.chapterTitle}</a>
            <div className="small book-snippet">{h.snippet}</div>
          </li>
        ))}
      </ul>
    </details>
  );
}

// ---------------- 书房 ----------------
const CATS = ['易学', '命理', '卜筮', '风水', '择日', '相学'];
export function BooksPage() {
  const { path } = useRoute();
  const seg = path.split('/').filter(Boolean); // books / id / n
  if (seg[2]) return <ReaderPage id={seg[1]} n={Number(seg[2])} />;
  if (seg[1]) return <BookPage id={seg[1]} />;
  return <ShelfPage />;
}

function ShelfPage() {
  const { t } = useApp();
  const { query } = useRoute();
  const { data, error, loading } = useLoad(() => api.get<any[]>('/api/books'), []);
  const [q, setQ] = useState(query.get('q') || '');
  const [hits, setHits] = useState<BookHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const search = async (s: string) => {
    if (!s.trim()) { setHits(null); return; }
    setBusy(true); setErr('');
    try { setHits(await api.get(`/api/books/search?q=${encodeURIComponent(s.trim())}`)); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  useEffect(() => { if (query.get('q')) search(query.get('q')!); /* eslint-disable-next-line */ }, []);
  const groups = useMemo(() => CATS.map((c) => [c, (data || []).filter((b) => b.category === c)] as const).filter(([, l]) => l.length), [data]);
  return (
    <Page title="典籍书房" sub="原文 · 检索 · 问 AI">
      <form className="book-search" role="search" onSubmit={(e) => { e.preventDefault(); search(q); go(`/books?q=${encodeURIComponent(q.trim())}`); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('搜索原文，如：天乙贵人、用神、旺山旺向')} aria-label={t('搜索原文')} maxLength={40} />
        <button className="primary" disabled={busy}>{t('搜索')}</button>
      </form>
      <ErrorText msg={err || error} />
      {busy && <Spinner />}
      {hits && (
        <section className="panel">
          <h2 style={{ marginTop: 0 }}>{t('搜索结果')}（{hits.length}{hits.length >= 60 ? '+' : ''}）</h2>
          {!hits.length && <p className="muted">{t('没有找到。可以换成简体或繁体再试，或只搜两三个字。')}</p>}
          <ul className="hit-list">
            {hits.map((h) => <li key={`${h.bookId}:${h.chapter}:${h.para}`}><a href={bookHref({ ...h, term: q })}>《{h.title}》{h.chapterTitle}</a><div className="small book-snippet">{h.snippet}</div></li>)}
          </ul>
        </section>
      )}
      {loading && <Spinner />}
      {groups.map(([cat, list]) => (
        <section key={cat}>
          <h2>{t(cat)}</h2>
          <div className="shelf">
            {list.map((b) => (
              <a key={b.id} href={`#/books/${b.id}`} className={`spine ${b.status === 'full' ? '' : 'pending'}`}>
                <span className="spine-title">{b.title}</span>
                <span className="spine-meta">{[b.dynasty, b.author].filter(Boolean).join(' · ')}</span>
                <span className="spine-state">{b.status === 'full' ? `${b.chapters} ${t('章')}${b.ocr ? ' · OCR' : ''}` : t('待导入')}</span>
              </a>
            ))}
          </div>
        </section>
      ))}
      <p className="small muted">{t('书房收录的是古籍原文，供对照学习。原文多为繁体，搜索时简繁通用。扫描版古籍为 OCR 识别，可能有错字，可对照原书页。')}</p>
    </Page>
  );
}

function BookPage({ id }: { id: string }) {
  const { t, user } = useApp();
  const { data, error, loading } = useLoad(() => api.get<any>(`/api/books/${id}`), [id]);
  if (loading) return <Page title="典籍书房"><Spinner /></Page>;
  if (error || !data) return <Page title="典籍书房"><ErrorText msg={error} /></Page>;
  const { meta, toc } = data;
  const vols: [string, any[]][] = [];
  for (const c of toc) { const v = c.volume || ''; if (!vols.length || vols[vols.length - 1][0] !== v) vols.push([v, []]); vols[vols.length - 1][1].push(c); }
  return (
    <Page title={meta.title} sub={[meta.dynasty, meta.author].filter(Boolean).join(' · ')}>
      <p><a href="#/books">← {t('典籍书房')}</a></p>
      <section className="panel">
        <p style={{ marginTop: 0 }}>{meta.summary}</p>
        {meta.edition && <p className="small muted">{t('底本')}：{meta.edition}</p>}
        {meta.ocr && <p className="notice small">{t('本书由扫描件 OCR 识别而来，难免有错字和断句问题；阅读时可点段落旁的「原书」对照扫描页。')}</p>}
        {meta.status === 'catalog' && (
          <p className="notice small">{t('这本书还没有导入全文。')}{user?.role === 'admin' ? <> <a href="#/admin?tab=books">{t('去导入')}</a></> : t('请管理员在后台「典籍」中上传 PDF 或 TXT。')}</p>
        )}
      </section>
      {vols.map(([v, list]) => (
        <section key={v || 'main'}>
          {v && <h2>{v}</h2>}
          <ol className="toc">{list.map((c) => <li key={c.n}><a href={`#/books/${id}/${c.n}`}>{c.title}</a></li>)}</ol>
        </section>
      ))}
    </Page>
  );
}

function ReaderPage({ id, n }: { id: string; n: number }) {
  const { t } = useApp();
  const { query } = useRoute();
  const target = query.get('p') !== null ? Number(query.get('p')) : -1;
  const term = query.get('t') || '';
  const [fromKind, fromRef] = (query.get('from') || '').split(':');
  const { data, error, loading } = useLoad(() => api.get<any>(`/api/books/${id}/chapters/${n}`), [id, n]);
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (data && ref.current) ref.current.scrollIntoView({ block: 'center' }); }, [data]);
  if (loading) return <Page title="典籍书房"><Spinner /></Page>;
  if (error || !data) return <Page title="典籍书房"><ErrorText msg={error} /></Page>;
  const { meta, chapter, prev, next } = data;
  const keep = query.get('from') ? `?from=${query.get('from')}` : '';
  return (
    <Page title={meta.title} sub={chapter.title}>
      <nav className="reader-nav small">
        <a href={`#/books/${id}`}>{t('目录')}</a>
        {prev && <a href={`#/books/${id}/${prev.n}${keep}`}>← {prev.title}</a>}
        {next && <a href={`#/books/${id}/${next.n}${keep}`}>{next.title} →</a>}
        {fromKind && <a href="#" onClick={(e) => { e.preventDefault(); history.back(); }}>{t('返回推演结果')}</a>}
      </nav>
      {meta.ocr && <p className="notice small">{t('OCR 识别文本，可能有错字，请以原书页为准。')}</p>}
      <article className="reader">
        <h2>{chapter.title}{chapter.volume && <small> · {chapter.volume}</small>}</h2>
        {chapter.note && <p className="small muted">{chapter.note}</p>}
        {chapter.paras.map((p: any, i: number) => (
          <p key={i} id={`p${i}`} ref={i === target ? ref : undefined} className={i === target ? 'hit' : undefined}>
            <Highlight text={p.t} term={i === target ? term : ''} />
            <span className="para-tools">
              {p.t.length >= 8 && <ParaAsk meta={meta} chapter={chapter} i={i} text={p.t} from={fromKind ? { kind: fromKind, ref: fromRef } : undefined} />}
              {meta.hasPdf && p.pg && <a className="pg" href={`/api/books/${id}/pdf#page=${p.pg}`} target="_blank" rel="noreferrer" title={t('查看原书第 {n} 页', { n: p.pg })}>{t('原书')} {p.pg}</a>}
            </span>
          </p>
        ))}
      </article>
      <nav className="reader-nav">
        {prev && <a href={`#/books/${id}/${prev.n}${keep}`}>← {prev.title}</a>}
        {next && <a href={`#/books/${id}/${next.n}${keep}`}>{next.title} →</a>}
      </nav>
      {meta.edition && <p className="small muted">{t('底本')}：{meta.edition}</p>}
    </Page>
  );
}

function ParaAsk({ meta, chapter, i, text, from }: { meta: any; chapter: any; i: number; text: string; from?: { kind: string; ref?: string } }) {
  const { ask, t } = useApp();
  return (
    <button type="button" className="ask" aria-label={t('就这段原文问 AI')} title={t('就这段原文问 AI')}
      onClick={() => ask({ kind: 'book', refId: meta.id, itemKey: `para:${chapter.n}:${i}`, label: `《${meta.title}》${chapter.title}`, value: text.slice(0, 1500), ...(from?.ref ? { fromKind: from.kind, fromRef: from.ref } : {}) })}>{t('问')}</button>
  );
}

/** 高亮跳转来的术语（简繁都认） */
function Highlight({ text, term }: { text: string; term: string }) {
  if (!term) return <>{text}</>;
  const variants = [...new Set([term, toTrad(term)])].filter(Boolean);
  const re = new RegExp(`(${variants.map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');
  const parts = text.split(re);
  return <>{parts.map((s, i) => (variants.includes(s) ? <mark key={i}>{s}</mark> : s))}</>;
}
