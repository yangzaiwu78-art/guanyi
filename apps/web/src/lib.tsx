import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { SHICHEN_OPTIONS } from '@yijing/engine';
import { BookPanel } from './books';
import { PageIntro, PlainCard } from './plain';
import { CLICKABLE_RE, ICONS, PLACES, PLAIN_ASK, TIMEZONE_OPTIONS, findPlace, searchPlaces, buildIcs, createClient, makeT, onTx, setTxPoster, suggestQuestions, tx, txState, type Anchor, type Lang, type StreamEvent, type T } from '@yijing/client';

/** 以档案为对象的解读类型（其余以记录为对象） */
export const PROFILE_KINDS = ['bazi', 'liunian', 'daily', 'career', 'wealth', 'health', 'love', 'ziwei'];

// ---------- 客户端与全局状态 ----------
const ls = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* 隐私模式 */ } },
};
let currentLang: Lang = (ls.get('lang') as Lang) || (navigator.language.startsWith('zh-TW') || navigator.language.startsWith('zh-HK') ? 'zh-Hant' : navigator.language.startsWith('zh') ? 'zh-Hans' : 'en');
export const api = createClient({
  baseUrl: (window as any).__API_BASE__ || '',
  getToken: () => ls.get('token'),
  setToken: (t) => ls.set('token', t),
  getLang: () => currentLang,
});
setTxPoster((p, b) => api.post(p, b));

export interface Profile { id: string; name: string; relation: string; gender: 'male' | 'female'; birth: any }
export interface AppState {
  lang: Lang; setLang: (l: Lang) => void; t: T;
  theme: 'light' | 'dark'; setTheme: (t: 'light' | 'dark') => void;
  user: any; refreshUser: () => Promise<void>;
  config: any; refreshConfig: () => Promise<void>;
  profiles: Profile[]; refreshProfiles: () => Promise<void>;
  ask: (a: Anchor) => void;
}
const Ctx = createContext<AppState>(null as any);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangS] = useState<Lang>(currentLang);
  const [theme, setThemeS] = useState<'light' | 'dark'>((ls.get('theme') as any) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const [user, setUser] = useState<any>(null);
  const [config, setConfig] = useState<any>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const t = useMemo(() => makeT(lang), [lang]);
  const refreshUser = useCallback(async () => { setUser(await api.get('/api/me')); }, []);
  const refreshConfig = useCallback(async () => { setConfig(await api.get('/api/public/config')); }, []);
  const refreshProfiles = useCallback(async () => { setProfiles(await api.get('/api/profiles')); }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; ls.set('theme', theme); }, [theme]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { refreshConfig().catch(() => {}); refreshUser().then(refreshProfiles).catch(() => {}); }, [refreshConfig, refreshUser, refreshProfiles]);
  useEffect(() => {
    const c = config?.branding?.primaryColor;
    if (c && c.toUpperCase() !== '#B23A2E') document.documentElement.style.setProperty('--zhusha', c); else document.documentElement.style.removeProperty('--zhusha');
    if (config?.branding?.appName) document.title = config.branding.appName;
  }, [config]);
  const setLang = (l: Lang) => {
    currentLang = l; ls.set('lang', l); setLangS(l);
    api.put('/api/me', { lang: l }).catch(() => {});
    refreshConfig().catch(() => {}); refreshProfiles().catch(() => {});
  };
  const value: AppState = { lang, setLang, t, theme, setTheme: setThemeS, user, refreshUser, config, refreshConfig, profiles, refreshProfiles, ask: setAnchor };
  return <Ctx.Provider value={value}>{children}{anchor && <ChatDrawer anchor={anchor} onClose={() => setAnchor(null)} onAsk={setAnchor} />}</Ctx.Provider>;
}

// ---------- 路由（hash） ----------
export function useRoute() {
  const parse = () => {
    const h = location.hash.replace(/^#/, '') || '/';
    const [path, qs] = h.split('?');
    return { path, query: new URLSearchParams(qs || '') };
  };
  const [r, setR] = useState(parse);
  useEffect(() => { const f = () => { setR(parse()); window.scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}
export const go = (p: string) => { location.hash = p; };

// ---------- 通用 hooks ----------
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const reload = useCallback(() => {
    setLoading(true); setError('');
    return fn().then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, loading, reload, setData };
}

// ---------- 版式 ----------
export function Page({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  const { t } = useApp();
  return (
    <div className="page">
      <h1 className="page-title">{t(title)}{sub && <small>{t(sub)}</small>}</h1>
      <div className="page-body"><PageIntro title={title} />{children}</div>
    </div>
  );
}
/** 功能图标（与手机端同一套） */
export function Icon({ name, size = 20, className }: { name: string; size?: number; className?: string }) {
  const d = ICONS[name];
  if (!d) return null;
  return <svg className={`icon ${className || ''}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}
export const Spinner = () => <span className="spinner" role="status" aria-label="加载中" />;
export function ErrorText({ msg }: { msg?: string }) { return msg ? <p className="error" role="alert">{msg}</p> : null; }

export function Ask({ anchor, title }: { anchor: Anchor; title?: string }) {
  const { ask, t } = useApp();
  return <button type="button" className="ask" title={title || t('追问：{x}', { x: anchor.label })} aria-label={t('追问：{x}', { x: anchor.label })} onClick={() => ask(anchor)}>{t('问')}</button>;
}
export const El = ({ e }: { e: string }) => <span className={`el-${e}`}>{e}</span>;
export function Scores({ s }: { s: { overall: number; career: number; wealth: number; love: number; health: number } }) {
  const { t } = useApp();
  const rows: [string, number][] = [['综合', s.overall], ['事业', s.career], ['财运', s.wealth], ['感情', s.love], ['健康', s.health]];
  return (
    <div style={{ display: 'grid', gap: '.35rem' }}>
      {rows.map(([k, v]) => (
        <div className="score-row" key={k}><span>{t(k)}</span><div className="bar" aria-hidden><span style={{ width: `${v}%` }} /></div><span>{v}</span></div>
      ))}
    </div>
  );
}

// ---------- Markdown（只支持解读所需的子集） ----------
function inline(text: string, onTerm?: (t: string) => void): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  const pushText = (s: string) => {
    if (!onTerm || !s) { parts.push(s); return; }
    const termRe = new RegExp(CLICKABLE_RE.source, 'g'); // 复用预编译的模式，只新建游标
    let l = 0, mm: RegExpExecArray | null;
    const seen = new Set<string>();
    while ((mm = termRe.exec(s))) {
      if (seen.has(mm[1])) continue;
      seen.add(mm[1]);
      parts.push(s.slice(l, mm.index));
      const term = mm[1];
      parts.push(<button type="button" className="term" key={`t${i++}`} onClick={() => onTerm(term)}>{term}</button>);
      l = mm.index + term.length;
    }
    parts.push(s.slice(l));
  };
  while ((m = re.exec(text))) { pushText(text.slice(last, m.index)); parts.push(<strong key={`b${i++}`}>{m[1]}</strong>); last = m.index + m[0].length; }
  pushText(text.slice(last));
  return parts;
}
export function Markdown({ text, onTerm, sectionAsk }: { text: string; onTerm?: (t: string) => void; sectionAsk?: (title: string, body: string) => Anchor }) {
  const blocks = text.split(/\n{2,}/);
  const out: React.ReactNode[] = [];
  const lines = text.split('\n');
  let list: string[] = [];
  const flush = (k: number) => { if (list.length) { out.push(<ul key={`l${k}`}>{list.map((x, i) => <li key={i}>{inline(x, onTerm)}</li>)}</ul>); list = []; } };
  lines.forEach((ln, k) => {
    const s = ln.trim();
    if (/^[-*] /.test(s)) { list.push(s.slice(2)); return; }
    flush(k);
    if (!s) return;
    if (s.startsWith('### ')) out.push(<h3 key={k}>{inline(s.slice(4), onTerm)}</h3>);
    else if (s.startsWith('## ')) {
      const title = s.slice(3);
      let body = '';
      for (let j = k + 1; j < lines.length && !lines[j].startsWith('## '); j++) body += lines[j] + '\n';
      out.push(<h2 key={k}>{title}{sectionAsk && <Ask anchor={sectionAsk(title, body.trim())} />}</h2>);
    } else if (s.startsWith('# ')) out.push(<h2 key={k}>{s.slice(2)}</h2>);
    else if (s.startsWith('> ')) out.push(<blockquote key={k}>{inline(s.slice(2), onTerm)}</blockquote>);
    else out.push(<p key={k}>{inline(s, onTerm)}</p>);
  });
  flush(lines.length);
  void blocks;
  return <>{out}</>;
}

// ---------- AI 解读面板 ----------
export function Reading({ kind, refId, extra, label }: { kind: string; refId: string; extra?: Record<string, unknown>; label?: string }) {
  const { t, ask, lang } = useApp();
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [err, setErr] = useState('');
  const [meta, setMeta] = useState<any>(null);
  const [rated, setRated] = useState(0);
  const abort = useRef<{ abort?: () => void }>({});
  useEffect(() => { setText(''); setState('idle'); setMeta(null); return () => abort.current.abort?.(); }, [kind, refId, JSON.stringify(extra), lang]);
  const run = async (force = false) => {
    setText(''); setErr(''); setState('loading'); setRated(0);
    const body = { kind, ...(PROFILE_KINDS.includes(kind) ? { profileId: refId } : { recordId: refId }), ...extra, force };
    try {
      await api.stream('/api/ai/reading', body, (e: StreamEvent) => {
        if (e.type === 'delta') setText((x) => x + (e.text || ''));
        if (e.type === 'done') { setMeta(e); setState('done'); }
        if (e.type === 'error') { setErr(e.message || t('解读失败')); setState('error'); }
      }, abort.current);
    } catch (e) { setErr((e as Error).message); setState('error'); }
  };
  const mk = (title: string, body: string): Anchor => ({ kind, refId, itemKey: `section:${title}`, label: title, value: body.slice(0, 1200), year: extra?.year as number | undefined });
  return (
    <section className="panel" aria-live="polite">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>{t(label || 'AI 解读')}</h2>
        <div className="row">
          {state === 'idle' && <button className="primary" onClick={() => run()}>{t('生成解读')}</button>}
          {state === 'done' && <button onClick={() => run(true)}>{t('重新生成')}</button>}
          {state === 'done' && <button className="no-print" onClick={() => window.print()}>{t('打印 / 存为 PDF')}</button>}
          {state === 'loading' && <Spinner />}
        </div>
      </div>
      {state === 'idle' && <p className="muted small">{t('解读基于上面的排盘结果生成，每段都可以点「问」继续追问。')}</p>}
      <ErrorText msg={err} />
      {text && (
        <div className="reading">
          <Markdown text={text} sectionAsk={state === 'done' ? mk : undefined} onTerm={state === 'done' ? (term) => ask({ kind, refId, itemKey: `term:${term}`, label: term, year: extra?.year as number | undefined }) : undefined} />
          {state === 'loading' && <span className="caret" />}
        </div>
      )}
      {state === 'done' && meta?.model === 'template-v1' && (
        <p className="notice small no-print">{t('这是离线模板生成的解读，内容较简略。在「我的 → 模型设置」填写你自己的 API Key（或请管理员在后台配置模型）后，点「重新生成」即可得到完整的 AI 解读。')} <a href="#/me?model">{t('去设置模型')}</a></p>
      )}
      {state === 'done' && meta && (
        <div className="row small muted" style={{ marginTop: '1rem', alignItems: 'center' }}>
          <span>{t('AI 生成')} · {meta.model}{meta.cached ? ` · ${t('已缓存')}` : ''}</span>
          {meta.readingId && (
            <span>{t('这份解读有帮助吗？')}{[1, 2, 3, 4, 5].map((n) => (
              <button key={n} className="quiet" aria-label={`${n}`} onClick={() => { setRated(n); api.post(`/api/readings/${meta.readingId}/rate`, { rating: n }); }}>{n <= rated ? '★' : '☆'}</button>
            ))}</span>
          )}
        </div>
      )}
    </section>
  );
}

// ---------- 追问抽屉 ----------
function ChatDrawer({ anchor, onClose, onAsk }: { anchor: Anchor; onClose: () => void; onAsk: (a: Anchor) => void }) {
  const { t } = useApp();
  const [msgs, setMsgs] = useState<{ id?: string; role: 'user' | 'assistant'; content: string; saved?: boolean }[]>([]);
  const [conv, setConv] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const ab = useRef<{ abort?: () => void }>({});
  useEffect(() => { setMsgs([]); setConv(null); setErr(''); }, [anchor]);
  useEffect(() => { if (msgs.length) endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => { removeEventListener('keydown', k); ab.current.abort?.(); }; }, [onClose]);
  const send = async (q: string) => {
    if (!q.trim() || busy) return;
    setInput(''); setErr(''); setBusy(true);
    setMsgs((m) => [...m, { role: 'user', content: q }, { role: 'assistant', content: '' }]);
    try {
      await api.stream('/api/ai/chat', conv ? { conversationId: conv, message: q } : { anchor, message: q }, (e) => {
        if (e.type === 'start') setConv(e.conversationId as string);
        if (e.type === 'delta') setMsgs((m) => { const c = m.slice(); c[c.length - 1] = { ...c[c.length - 1], content: c[c.length - 1].content + e.text }; return c; });
        if (e.type === 'done') setMsgs((m) => { const c = m.slice(); c[c.length - 1] = { ...c[c.length - 1], id: e.messageId as string }; return c; });
        if (e.type === 'error') setErr(e.message || '');
      }, ab.current);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const save = async (i: number) => {
    const m = msgs[i];
    if (!m.id) return;
    await api.post(`/api/messages/${m.id}/note`, { saved: !m.saved });
    setMsgs((x) => x.map((y, j) => (j === i ? { ...y, saved: !y.saved } : y)));
  };
  return (
    <>
      <div className="drawer-mask" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <header>
          <div className="seal" aria-hidden>{t('问')}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id="drawer-title">{anchor.label}</h2>
            {anchor.value && <p className="small muted" style={{ margin: 0, maxHeight: '4.8em', overflow: 'hidden' }}>{anchor.value}</p>}
          </div>
          <button className="quiet" onClick={onClose} aria-label={t('关闭')}>✕</button>
        </header>
        <div className="msgs">
          <PlainCard anchor={anchor} />
          {anchor.kind === 'book' ? <p className="small muted">{t('AI 会先把这段原文翻成白话，再讲术语和用法；从排盘结果跳来时，还会结合那张盘来说。')}</p>
            : <BookPanel kind={anchor.kind} text={[anchor.label, anchor.value, anchor.basis].filter(Boolean).join('。')} terms={anchor.itemKey?.startsWith('term:') ? [anchor.label] : undefined} from={{ kind: anchor.kind, ref: anchor.refId }} />}
          {!msgs.length && (
            <div className="suggest">
              <p className="muted small">{t('可以直接选一个问题，或在下方输入你想问的：')}</p>
              {anchor.kind !== 'book' && <button onClick={() => send(t(PLAIN_ASK))}>{t('用大白话讲讲我这个结果')}</button>}
              {suggestQuestions(anchor).map((q) => <button key={q} onClick={() => send(t(q))}>{t(q)}</button>)}
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              {m.role === 'user' ? <div>{m.content}</div> : (
                <div className="reading">
                  <Markdown text={m.content} onTerm={!busy ? (term) => onAsk({ ...anchor, itemKey: `term:${term}`, label: term, value: undefined, basis: undefined }) : undefined} />
                  {busy && i === msgs.length - 1 && <span className="caret" />}
                  {m.id && <button className="quiet small" onClick={() => save(i)}>{m.saved ? t('已收藏为批注') : t('收藏为批注')}</button>}
                </div>
              )}
            </div>
          ))}
          <ErrorText msg={err} />
          <div ref={endRef} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t('继续追问…')} aria-label={t('继续追问…')} maxLength={1000} />
          <button className="primary" disabled={busy || !input.trim()}>{t('发送')}</button>
        </form>
      </aside>
    </>
  );
}

// ---------- 档案 ----------
export const TIMEZONES = [
  ['Asia/Shanghai', '中国大陆（UTC+8）'], ['Asia/Hong_Kong', '香港（UTC+8）'], ['Asia/Macau', '澳门（UTC+8）'], ['Asia/Taipei', '台湾（UTC+8）'],
  ['Asia/Singapore', '新加坡（UTC+8）'], ['Asia/Kuala_Lumpur', '马来西亚（UTC+8）'], ['Asia/Bangkok', '泰国（UTC+7）'], ['Asia/Jakarta', '印尼雅加达（UTC+7）'],
  ['Asia/Ho_Chi_Minh', '越南（UTC+7）'], ['Asia/Manila', '菲律宾（UTC+8）'], ['Asia/Tokyo', '日本（UTC+9）'], ['Europe/London', '英国'],
  ['America/New_York', '美国东部'], ['America/Los_Angeles', '美国西部'], ['America/Vancouver', '加拿大温哥华'], ['Australia/Sydney', '澳洲悉尼'],
];
export const CITIES: [string, number, string][] = [
  ['北京', 116.4, 'Asia/Shanghai'], ['上海', 121.47, 'Asia/Shanghai'], ['广州', 113.26, 'Asia/Shanghai'], ['深圳', 114.06, 'Asia/Shanghai'], ['成都', 104.07, 'Asia/Shanghai'],
  ['重庆', 106.55, 'Asia/Shanghai'], ['武汉', 114.3, 'Asia/Shanghai'], ['西安', 108.94, 'Asia/Shanghai'], ['杭州', 120.16, 'Asia/Shanghai'], ['南京', 118.8, 'Asia/Shanghai'],
  ['乌鲁木齐', 87.62, 'Asia/Shanghai'], ['哈尔滨', 126.63, 'Asia/Shanghai'], ['昆明', 102.83, 'Asia/Shanghai'], ['香港', 114.17, 'Asia/Hong_Kong'], ['澳门', 113.54, 'Asia/Macau'],
  ['台北', 121.56, 'Asia/Taipei'], ['新加坡', 103.82, 'Asia/Singapore'], ['吉隆坡', 101.69, 'Asia/Kuala_Lumpur'], ['曼谷', 100.5, 'Asia/Bangkok'], ['雅加达', 106.85, 'Asia/Jakarta'],
  ['胡志明市', 106.63, 'Asia/Ho_Chi_Minh'], ['马尼拉', 120.98, 'Asia/Manila'], ['东京', 139.69, 'Asia/Tokyo'], ['伦敦', -0.13, 'Europe/London'], ['纽约', -74.0, 'America/New_York'],
  ['洛杉矶', -118.24, 'America/Los_Angeles'], ['温哥华', -123.12, 'America/Vancouver'], ['悉尼', 151.21, 'Australia/Sydney'],
];

export function ProfileForm({ initial, onSaved, onCancel }: { initial?: any; onSaved: (p: any) => void; onCancel?: () => void }) {
  const { t, refreshProfiles } = useApp();
  const b = initial?.birth || {};
  const [f, setF] = useState({
    name: initial?.name || '', relation: initial?.relation || '本人', gender: initial?.gender || 'male', calendar: b.calendar || 'solar',
    date: b.year ? `${b.year}-${String(b.month).padStart(2, '0')}-${String(b.day).padStart(2, '0')}` : '', lunarY: b.year || '', lunarM: b.month || '', lunarD: b.day || '', leap: !!b.leap,
    time: b.hourUnknown || b.hour === undefined ? '' : `${String(b.hour).padStart(2, '0')}:${String(b.minute || 0).padStart(2, '0')}`, hourUnknown: !!b.hourUnknown,
    timeMode: (typeof b.shichen === 'number' ? 'shichen' : b.hourUnknown ? 'unknown' : 'exact') as 'exact' | 'shichen' | 'unknown', shichen: typeof b.shichen === 'number' ? String(b.shichen) : '',
    city: b.placeName || '', timezone: b.timezone || 'Asia/Shanghai', longitude: b.longitude ?? '', ziRule: b.ziRule || 'next_day', consent: !!initial,
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));
  const pickCity = (name: string) => {
    const c = findPlace(name);
    setF((x) => ({ ...x, city: name, ...(c ? { longitude: c.lon, timezone: c.tz } : {}) }));
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    if (f.relation !== '本人' && !f.consent) { setErr(t('为他人建档前，请确认已获得对方同意')); return; }
    let y, m, d;
    if (f.calendar === 'solar') { [y, m, d] = f.date.split('-').map(Number); } else { y = Number(f.lunarY); m = Number(f.lunarM); d = Number(f.lunarD); }
    if (f.timeMode === 'exact' && !f.time) { setErr(t('请填写出生时间，或改选「选择时段」「时辰不详」')); return; }
    if (f.timeMode === 'shichen' && f.shichen === '') { setErr(t('请选择出生时段')); return; }
    const [hh, mm] = f.timeMode === 'exact' && f.time ? f.time.split(':').map(Number) : [undefined, undefined];
    const body = {
      name: f.name, relation: f.relation, gender: f.gender,
      birth: {
        calendar: f.calendar, year: y, month: m, day: d, leap: f.leap, hour: hh, minute: mm, hourUnknown: f.timeMode === 'unknown',
        shichen: f.timeMode === 'shichen' ? Number(f.shichen) : undefined,
        timezone: f.timezone, longitude: f.longitude === '' ? undefined : Number(f.longitude), placeName: f.city || undefined, ziRule: f.ziRule,
      },
    };
    setBusy(true);
    try {
      const p = initial?.id ? await api.put(`/api/profiles/${initial.id}`, body) : await api.post('/api/profiles', body);
      await refreshProfiles();
      onSaved(p);
    } catch (e2) { setErr((e2 as Error).message); }
    setBusy(false);
  };
  return (
    <form className="panel" onSubmit={submit}>
      <div className="row">
        <label className="field">{t('称呼')}<input required value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={30} /></label>
        <label className="field">{t('关系')}<select value={f.relation} onChange={(e) => set('relation', e.target.value)}>{['本人', '伴侣', '子女', '父母', '亲友', '客户'].map((r) => <option key={r} value={r}>{t(r)}</option>)}</select></label>
        <div className="field"><span>{t('性别')}</span><div className="seg" role="group">{[['male', '男'], ['female', '女']].map(([v, l]) => <button type="button" key={v} aria-pressed={f.gender === v} onClick={() => set('gender', v)}>{t(l)}</button>)}</div></div>
      </div>
      <div className="row" style={{ marginTop: '.75rem' }}>
        <div className="field"><span>{t('历法')}</span><div className="seg" role="group">{[['solar', '公历'], ['lunar', '农历']].map(([v, l]) => <button type="button" key={v} aria-pressed={f.calendar === v} onClick={() => set('calendar', v)}>{t(l)}</button>)}</div></div>
        {f.calendar === 'solar' ? (
          <label className="field">{t('出生日期')}<input type="date" required min="1901-01-01" max="2099-12-31" value={f.date} onChange={(e) => set('date', e.target.value)} /></label>
        ) : (
          <>
            <label className="field">{t('农历年')}<input type="number" required min={1901} max={2099} value={f.lunarY} onChange={(e) => set('lunarY', e.target.value)} style={{ width: 100 }} /></label>
            <label className="field">{t('农历月')}<input type="number" required min={1} max={12} value={f.lunarM} onChange={(e) => set('lunarM', e.target.value)} style={{ width: 70 }} /></label>
            <label className="field">{t('农历日')}<input type="number" required min={1} max={30} value={f.lunarD} onChange={(e) => set('lunarD', e.target.value)} style={{ width: 70 }} /></label>
            <label className="check"><input type="checkbox" checked={f.leap} onChange={(e) => set('leap', e.target.checked)} />{t('闰月')}</label>
          </>
        )}
      </div>
      <div className="row" style={{ marginTop: '.75rem' }}>
        <div className="field"><span>{t('出生时间')}</span><div className="seg" role="group">
          {([['exact', '精确时间'], ['shichen', '选择时段'], ['unknown', '时辰不详']] as const).map(([v, l]) => <button type="button" key={v} aria-pressed={f.timeMode === v} onClick={() => set('timeMode', v)}>{t(l)}</button>)}
        </div></div>
        {f.timeMode === 'exact' && <label className="field">{t('时刻')}<input type="time" value={f.time} onChange={(e) => set('time', e.target.value)} /></label>}
        {f.timeMode === 'shichen' && (
          <label className="field">{t('时段')}<select value={f.shichen} onChange={(e) => set('shichen', e.target.value)}>
            <option value="">{t('请选择')}</option>
            {SHICHEN_OPTIONS.map((o, i) => <option key={i} value={i}>{t(o)}</option>)}
          </select></label>
        )}
        {f.timeMode !== 'exact' && <p className="small muted" style={{ flexBasis: '100%', margin: 0 }}>{f.timeMode === 'shichen' ? t('只记得大概时间时选时段：按所选时辰排时柱，不做真太阳时换算。') : t('时辰不详时只排年、月、日三柱，紫微斗数需要时辰。')}</p>}
      </div>
      <div className="row" style={{ marginTop: '.75rem' }}>
        <label className="field">{t('出生地')}<input list="cities" value={f.city} onChange={(e) => pickCity(e.target.value)} placeholder={t('输入城市或地名')} maxLength={60} /></label>
        <datalist id="cities">{(f.city ? searchPlaces(f.city, 12) : PLACES.slice(0, 40)).map((c) => <option key={c.name} value={c.name}>{c.en || ''}</option>)}</datalist>
        <label className="field">{t('时区')}<select value={f.timezone} onChange={(e) => set('timezone', e.target.value)}>{(TIMEZONE_OPTIONS.some(([v]) => v === f.timezone) ? TIMEZONE_OPTIONS : [[f.timezone, f.timezone] as [string, string], ...TIMEZONE_OPTIONS]).map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</select></label>
        <label className="field">{t('经度（真太阳时）')}<input type="number" step="0.01" min={-180} max={180} value={f.longitude} onChange={(e) => set('longitude', e.target.value)} placeholder={t('东经为正')} style={{ width: 130 }} /></label>
        <p className="small muted" style={{ flexBasis: '100%', margin: 0 }}>{t('经度用于真太阳时校正（每差 1° 约差 4 分钟）。列表里没有的地方，直接输入地名并填写经度即可；不填经度则按时区标准时间排盘。')}</p>
        <label className="field">{t('子时规则')}<select value={f.ziRule} onChange={(e) => set('ziRule', e.target.value)}><option value="next_day">{t('23 点换日')}</option><option value="split">{t('区分早晚子时')}</option></select></label>
      </div>
      {f.relation !== '本人' && <label className="check" style={{ marginTop: '.75rem' }}><input type="checkbox" checked={f.consent} onChange={(e) => set('consent', e.target.checked)} />{t('我已获得对方同意保存其出生信息')}</label>}
      <ErrorText msg={err} />
      <div className="row" style={{ marginTop: '1rem' }}>
        <button className="primary" disabled={busy}>{initial?.id ? t('保存档案') : t('创建档案')}</button>
        {onCancel && <button type="button" onClick={onCancel}>{t('取消')}</button>}
      </div>
      <p className="small muted">{t('出生信息加密保存，只用于排盘。填写经度后按真太阳时排盘。')}</p>
    </form>
  );
}

export function ProfilePicker({ value, onChange, label = '选择档案', filter }: { value: string; onChange: (id: string) => void; label?: string; filter?: (p: Profile) => boolean }) {
  const { t, profiles } = useApp();
  const list = filter ? profiles.filter(filter) : profiles;
  return (
    <label className="field">{t(label)}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('请选择')}</option>
        {list.map((p) => <option key={p.id} value={p.id}>{p.name}（{t(p.relation)}）</option>)}
      </select>
    </label>
  );
}
export function NeedProfile() {
  const { t } = useApp();
  return <div className="empty"><p>{t('还没有档案。先录入一次出生信息，命盘、流年、合婚、起名都会用到它。')}</p><a className="btn" href="#/profiles?new=1">{t('创建档案')}</a></div>;
}

export function todayStr() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export function fileToDataUrl(file: File, maxSide = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('无法读取这张图片，请换一张 JPG 或 PNG')); };
    img.src = url;
  });
}

/** 生成分享图（不含出生日期时间等隐私信息） */
export async function shareCard(opts: { title: string; subtitle?: string; lines: string[]; brand: string }) {
  const W = 1080, H = 1350, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const serif = '"Noto Serif SC","Songti SC","STSong",serif';
  g.fillStyle = '#eef1f0'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fbfbf8'; g.fillRect(60, 60, W - 120, H - 120);
  g.strokeStyle = '#d3dadb'; g.lineWidth = 2; g.strokeRect(60, 60, W - 120, H - 120);
  // 印章
  g.fillStyle = '#b5302a'; g.fillRect(W - 220, 110, 110, 110);
  g.fillStyle = '#fbfbf8'; g.font = `700 44px ${serif}`; g.textAlign = 'center';
  const seal = opts.brand.slice(0, 2);
  g.fillText(seal[0] || '', W - 165, 160); g.fillText(seal[1] || '', W - 165, 208);
  g.textAlign = 'left'; g.fillStyle = '#2b3440';
  g.font = `700 72px ${serif}`; g.fillText(opts.title, 120, 200);
  if (opts.subtitle) { g.font = `36px ${serif}`; g.fillStyle = '#5d6873'; g.fillText(opts.subtitle, 120, 260); }
  g.fillStyle = '#2b3440'; g.font = `40px ${serif}`;
  let y = 360;
  const wrap = (text: string) => {
    let line = '';
    for (const ch of text) {
      if (g.measureText(line + ch).width > W - 240) { g.fillText(line, 120, y); y += 64; line = ''; }
      line += ch;
    }
    if (line) { g.fillText(line, 120, y); y += 64; }
    y += 16;
  };
  for (const l of opts.lines) { if (y > H - 220) break; wrap(l); }
  g.strokeStyle = '#d3dadb'; g.beginPath(); g.moveTo(120, H - 190); g.lineTo(W - 120, H - 190); g.stroke();
  g.fillStyle = '#5d6873'; g.font = `30px ${serif}`;
  g.fillText(`${opts.brand} · 仅供传统文化参考`, 120, H - 130);
  const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
  const file = new File([blob], 'share.png', { type: 'image/png' });
  const nav: any = navigator;
  // 手机走系统分享；电脑直接下载，免得弹出系统分享窗口
  if (matchMedia('(pointer: coarse)').matches && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: opts.title }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'share.png'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** 正文翻译：繁体本机转换，英文由模型翻译并缓存 */
export function useTx() {
  const { lang } = useApp();
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => onTx(bump), []);
  return useCallback((s?: string | null) => tx(lang, s), [lang]);
}
/** 英文模式下，若没有可用模型翻译正文，给出说明 */
export function TxNote() {
  const { lang, t } = useApp();
  useTx();
  if (lang !== 'en' || !txState.unavailable) return null;
  return <p className="notice small no-print">{t('Detailed text stays in Chinese until an AI model is connected (Me → Model settings, or ask the admin). Interface labels are already in English.')}</p>;
}

/** 下载 .ics 日历文件 */
export function downloadIcs(events: { date: string; title: string; description?: string; remindDaysBefore?: number }[], filename: string, calName?: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buildIcs(events, calName)], { type: 'text/calendar;charset=utf-8' }));
  a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
