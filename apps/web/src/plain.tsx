// 大白话：提问面板顶部的解释卡、页面开头的一句话说明、学堂里的词典。内容全在本机，不需要登录或 AI。
import React, { useEffect, useMemo, useState } from 'react';
import { PAGE_PLAIN, PLAIN_LIST, plainFor, plainResult, plainResultText, plainShareText, plainTerm, type Anchor, type PlainEntry } from '@yijing/client';
import { useApp, useTx } from './lib';

/** 分享纯文字：优先系统分享面板，不支持时复制到剪贴板 */
async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
  }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { /* 非安全环境没有剪贴板接口，改用旧办法 */ }
  const el = document.createElement('textarea');
  el.value = text; el.style.position = 'fixed'; el.style.opacity = '0';
  document.body.appendChild(el); el.select();
  const ok = document.execCommand('copy');
  el.remove();
  return ok ? 'copied' : 'failed';
}

export function PlainBody({ e, label, value }: { e: PlainEntry; label?: string; value?: string }) {
  const { t } = useApp();
  const x = useTx();
  const [withValue, setWithValue] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => { setNote(''); setWithValue(false); }, [e, value]);
  const share = async () => {
    const own = withValue && value;
    const lines = plainShareText({ ...e, what: x(e.what), mean: x(e.mean), todo: x(e.todo) }, own ? { label, value } : {});
    const r = await shareText(e.term, lines);
    setNote(r === 'copied' ? t('已复制，可以直接粘贴给别人') : r === 'failed' ? t('复制失败，请手动选中文字复制') : '');
  };
  return (
    <>
      <dl className="plain-dl">
        <dt>{t('这是什么')}</dt><dd>{x(e.what)}</dd>
        <dt>{t('好坏怎么看')}</dt><dd>{x(e.mean)}</dd>
        <dt>{t('该怎么做')}</dt><dd>{x(e.todo)}</dd>
      </dl>
      <div className="plain-share">
        <button className="small" onClick={share}>{t('分享这段解释')}</button>
        {value && <label className="small muted"><input type="checkbox" checked={withValue} onChange={(ev) => setWithValue(ev.target.checked)} /> {t('连同我的结果一起分享')}</label>}
        <span className="small muted" role="status">{note}</span>
      </div>
    </>
  );
}

/** 提问面板顶部：先用大白话讲清楚这一项 */
export function PlainCard({ anchor }: { anchor: Anchor }) {
  const { t } = useApp();
  const p = useMemo(() => plainFor(anchor), [anchor]);
  const [cur, setCur] = useState<string | null>(null);
  useEffect(() => setCur(null), [anchor]);
  if (!p) return null;
  const e = (cur && plainTerm(cur)) || p.main;
  const chips = [p.main.term, ...p.related].filter((k) => k !== e.term);
  return (
    <section className="plain-card" aria-label={t('大白话')}>
      <h3><span className="plain-tag">{t('大白话')}</span>{t(e.term)}</h3>
      <PlainBody e={e} label={e === p.main ? anchor.label : undefined} value={e === p.main ? anchor.value : undefined} />
      {!!chips.length && <div className="plain-chips"><span className="small muted">{t('这里还提到')}</span>{chips.map((k) => <button key={k} className="small" onClick={() => setCur(k)}>{t(k)}</button>)}</div>}
    </section>
  );
}

/** 生词：点一下，就在原地展开解释 */
function PlainTerms({ terms }: { terms: string[] }) {
  const { t } = useApp();
  const [open, setOpen] = useState('');
  const list = terms.filter((k) => plainTerm(k));
  const e = open ? plainTerm(open) : undefined;
  if (!list.length) return null;
  return (
    <div className="plain-terms no-print">
      <div className="plain-chips"><span className="small muted">{t('看不懂的词，点一下就有解释：')}</span>{list.map((k) => <button key={k} className="small" aria-expanded={open === k} onClick={() => setOpen(open === k ? '' : k)}>{t(k.replace('（占卜）', ''))}</button>)}</div>
      {e && <div className="plain-card"><h3>{t(e.term.replace('（占卜）', ''))}</h3><PlainBody e={e} /></div>}
    </div>
  );
}

/** 结果页最上面：把这次的结果用大白话说清楚（与手机端同一套内容）。全在本机算，不联网、不用 AI */
export function PlainSummary({ kind, result, insight, year, title, anchor }: { kind: string; result: any; insight?: any; year?: number; title: string; anchor?: Anchor }) {
  const { t, ask } = useApp();
  const x = useTx();
  const [note, setNote] = useState('');
  const p0 = useMemo(() => plainResult(kind, result, t, { insight, year }), [kind, result, insight, year, t]);
  useEffect(() => setNote(''), [p0]);
  if (!p0) return null;
  // 固定句子已由 t 翻好；方案里的原文再按语言转一次
  const tr = (l: string[]) => l.map((s) => x(s));
  const p = { ...p0, head: x(p0.head), good: tr(p0.good), care: tr(p0.care), todo: tr(p0.todo) };
  const secs: [string, string[], string][] = [['好的地方', p.good, 'good'], ['要留意', p.care, 'care'], ['可以这样做', p.todo, 'todo']];
  const share = async () => {
    const r = await shareText(t(title), plainResultText(t(title), p, t));
    setNote(r === 'copied' ? t('已复制，可以直接粘贴给别人') : r === 'failed' ? t('复制失败，请手动选中文字复制') : '');
  };
  return (
    <section className="panel plain-sum" aria-label={t('大白话')}>
      <p className="small muted plain-sum-top"><span className="plain-tag">{t('大白话')}</span>{t('这次的结果，说白了')}</p>
      <p className="plain-sum-head">{p.head}</p>
      <div className="plain-sum-cols">
        {secs.filter(([, l]) => l.length).map(([k, l, cls]) => <div key={k} className={`plain-sum-${cls}`}><h3>{t(k)}</h3><ul>{l.map((s) => <li key={s}>{s}</li>)}</ul></div>)}
      </div>
      <PlainTerms terms={p.terms} />
      <div className="plain-share no-print">
        <button onClick={share}>{t('分享给家人')}</button>
        {anchor && <button onClick={() => ask({ ...anchor, value: anchor.value || p.head })}>{t('继续追问')}</button>}
        <span className="small muted" role="status">{note}</span>
      </div>
      <p className="small muted plain-sum-foot">{t('传统文化说法，仅供参考')}</p>
    </section>
  );
}

/** 页面开头：这页是看什么的 */
export function PageIntro({ title }: { title: string }) {
  const { t } = useApp();
  const x = useTx();
  const p = PAGE_PLAIN[title];
  if (!p) return null;
  return (
    <details className="plain-intro">
      <summary>{t('第一次用？这页是看什么的')}</summary>
      <p>{x(p.what)}</p>
      <ol>{p.steps.map((s) => <li key={s}>{x(s)}</li>)}</ol>
    </details>
  );
}

/** 学堂：大白话词典 */
export function PlainDict() {
  const { t } = useApp();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const cats = useMemo(() => {
    const k = q.trim();
    const m = new Map<string, PlainEntry[]>();
    for (const e of PLAIN_LIST) if (!k || e.term.includes(k) || e.what.includes(k)) m.set(e.cat, [...(m.get(e.cat) || []), e]);
    return [...m];
  }, [q]);
  return (
    <>
      <p className="lead">{t('看不懂的词，点一下就有大白话解释，还能分享给家人朋友。')}</p>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('搜一个看不懂的词')} aria-label={t('搜一个看不懂的词')} />
      {!cats.length && <p className="muted">{t('没有找到这个词')}</p>}
      {cats.map(([cat, es]) => (
        <section key={cat}>
          <h2>{t(cat)}</h2>
          <div className="plain-chips">{es.map((e) => <button key={e.term} aria-expanded={open === e.term} className={open === e.term ? 'primary' : ''} onClick={() => setOpen(open === e.term ? null : e.term)}>{t(e.term)}</button>)}</div>
          {es.filter((e) => e.term === open).map((e) => <div key={e.term} className="plain-card"><h3><span className="plain-tag">{t('大白话')}</span>{t(e.term)}</h3><PlainBody e={e} /></div>)}
        </section>
      ))}
    </>
  );
}
