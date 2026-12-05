import React, { useEffect, useState } from 'react';
import { ErrorText, Page, Spinner, api, fileToDataUrl, useApp, useLoad, useRoute } from '../lib';

const TABS = ['模型供应商', '任务分配', '提示词', '品牌', '设置', '数据统计', '知识库', '字库', '典籍', '用户', '安全日志'] as const;

export function AdminPage() {
  const { t, user } = useApp();
  const { query } = useRoute();
  const [tab, setTab] = useState<(typeof TABS)[number]>(query.get('tab') === 'books' ? '典籍' : '模型供应商');
  if (!user) return <Page title="后台"><Spinner /></Page>;
  if (user.role !== 'admin') return <Page title="后台"><p>{t('需要管理员权限。第一个注册的正式账号自动成为管理员。')}</p></Page>;
  return (
    <Page title="后台" sub="管理">
      <div className="seg" style={{ marginBottom: '1rem', flexWrap: 'wrap' }} role="tablist">
        {TABS.map((x) => <button key={x} role="tab" aria-selected={tab === x} aria-pressed={tab === x} onClick={() => setTab(x)}>{t(x)}</button>)}
      </div>
      {tab === '模型供应商' && <Providers />}
      {tab === '任务分配' && <Routes />}
      {tab === '提示词' && <Prompts />}
      {tab === '品牌' && <Branding />}
      {tab === '设置' && <Settings />}
      {tab === '数据统计' && <Stats />}
      {tab === '知识库' && <Knowledge />}
      {tab === '字库' && <CharDict />}
      {tab === '典籍' && <BooksAdmin />}
      {tab === '用户' && <Users />}
      {tab === '安全日志' && <Moderation />}
    </Page>
  );
}

function Providers() {
  const { t } = useApp();
  const presets = useLoad(() => api.get('/api/admin/presets'), []);
  const list = useLoad(() => api.get('/api/admin/providers'), []);
  const [f, setF] = useState({ preset: 'openai', name: '', baseUrl: '', apiKey: '', monthlyTokenLimit: '' });
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const preset = (presets.data || []).find((p: any) => p.key === f.preset);
  const add = async () => {
    setErr('');
    try {
      const p = await api.post('/api/admin/providers', { ...f, monthlyTokenLimit: f.monthlyTokenLimit ? Number(f.monthlyTokenLimit) : undefined });
      setF({ ...f, apiKey: '', name: '', baseUrl: '' });
      await list.reload();
      fetchModels(p.id);
    } catch (e) { setErr((e as Error).message); }
  };
  const fetchModels = async (id: string) => {
    setBusy(id); setMsg((m) => ({ ...m, [id]: '' }));
    try { const ms = await api.post(`/api/admin/providers/${id}/models`); setMsg((m) => ({ ...m, [id]: t('获取到 {n} 个模型，勾选要启用的', { n: ms.length }) })); await list.reload(); } catch (e) { setMsg((m) => ({ ...m, [id]: (e as Error).message })); }
    setBusy('');
  };
  const toggleModel = async (p: any, mid: string, on: boolean) => {
    await api.put(`/api/admin/providers/${p.id}`, { models: p.models.map((m: any) => (m.id === mid ? { ...m, enabled: on } : m)) });
    list.reload();
  };
  const test = async (p: any, model: string) => {
    setBusy(p.id + model);
    const r = await api.post(`/api/admin/providers/${p.id}/test`, { model });
    setMsg((m) => ({ ...m, [p.id]: r.ok ? `${model}：${t('连通')}（${r.latencyMs}ms）「${r.sample}」` : `${model}：${r.error}` }));
    setBusy('');
  };
  return (
    <>
      <section className="panel">
        <h2 style={{ marginTop: 0 }}>{t('添加模型供应商')}</h2>
        <div className="row">
          <label className="field">{t('供应商')}<select value={f.preset} onChange={(e) => setF({ ...f, preset: e.target.value })}>{(presets.data || []).map((p: any) => <option key={p.key} value={p.key}>{p.name}</option>)}</select></label>
          <label className="field">{t('显示名称（可选）')}<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={preset?.name} /></label>
          {preset?.kind !== 'mock' && <label className="field" style={{ flex: 1, minWidth: 240 }}>{t('接口地址')}<input value={f.baseUrl} onChange={(e) => setF({ ...f, baseUrl: e.target.value })} placeholder={preset?.baseUrl || 'https://…/v1'} /></label>}
        </div>
        {preset?.kind !== 'mock' && (
          <div className="row" style={{ marginTop: '.75rem' }}>
            <label className="field" style={{ flex: 1, minWidth: 240 }}>API Key<input type="password" autoComplete="off" value={f.apiKey} onChange={(e) => setF({ ...f, apiKey: e.target.value })} /></label>
            <label className="field">{t('每月 Token 上限（可选）')}<input type="number" value={f.monthlyTokenLimit} onChange={(e) => setF({ ...f, monthlyTokenLimit: e.target.value })} style={{ width: 160 }} /></label>
          </div>
        )}
        <button className="primary" style={{ marginTop: '1rem' }} onClick={add}>{t('保存并获取模型列表')}</button>
        <ErrorText msg={err} />
        <p className="small muted">{t('Key 加密保存，页面只显示后 4 位。接口地址留空则使用预设地址。')}</p>
      </section>
      {list.loading && <Spinner />}
      {(list.data || []).map((p: any) => (
        <section className="panel" key={p.id}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <div><h3 style={{ margin: 0 }}>{p.name}</h3><p className="small muted" style={{ margin: 0 }}>{p.kind} · {p.baseUrl || t('预设地址')} · {p.keyMasked}{p.monthlyTokenLimit ? ` · ${t('月上限')} ${p.monthlyTokenLimit}` : ''}{p.cnAllowed ? ` · ${t('可用于大陆版')}` : ''}</p></div>
            <div className="row">
              <label className="check"><input type="checkbox" checked={p.enabled} onChange={async (e) => { await api.put(`/api/admin/providers/${p.id}`, { enabled: e.target.checked }); list.reload(); }} />{t('启用')}</label>
              <button onClick={() => fetchModels(p.id)} disabled={busy === p.id}>{t('获取模型列表')}</button>
              {p.id !== 'prov_mock' && <button onClick={async () => { if (confirm(t('删除这个供应商？'))) { await api.del(`/api/admin/providers/${p.id}`); list.reload(); } }}>{t('删除')}</button>}
            </div>
          </div>
          {msg[p.id] && <p className="small notice">{msg[p.id]}</p>}
          {p.models.length > 0 && (
            <div className="scroll-x" style={{ maxHeight: 260, overflowY: 'auto', marginTop: '.5rem' }}>
              <table className="plain small"><tbody>{p.models.map((m: any) => (
                <tr key={m.id}><td><label className="check"><input type="checkbox" checked={!!m.enabled} onChange={(e) => toggleModel(p, m.id, e.target.checked)} />{m.id}</label></td><td className="muted">{m.label}</td><td>{m.vision ? t('可看图') : ''}</td><td><button className="quiet" onClick={() => test(p, m.id)} disabled={busy === p.id + m.id}>{t('测试')}</button></td></tr>
              ))}</tbody></table>
            </div>
          )}
        </section>
      ))}
    </>
  );
}

function Routes() {
  const { t } = useApp();
  const routes = useLoad(() => api.get('/api/admin/routes'), []);
  const provs = useLoad(() => api.get('/api/admin/providers'), []);
  const [saved, setSaved] = useState('');
  const options = (provs.data || []).flatMap((p: any) => p.models.filter((m: any) => m.enabled).map((m: any) => ({ v: `${p.id}|${m.id}`, l: `${p.name} / ${m.id}`, vision: m.vision })));
  const [edit, setEdit] = useState<Record<string, any>>({});
  const save = async (tier: string, r: any) => {
    const e = edit[tier] || {};
    const chain = (e.chain || r.chain.map((c: any) => `${c.providerId}|${c.model}`)).filter(Boolean).map((s: string) => { const [providerId, model] = s.split('|'); return { providerId, model }; });
    await api.put(`/api/admin/routes/${tier}`, { chain, temperature: Number(e.temperature ?? r.temperature), maxTokens: Number(e.maxTokens ?? r.maxTokens) });
    setSaved(tier); routes.reload();
  };
  if (routes.loading || provs.loading) return <Spinner />;
  return (
    <>
      <p className="lead">{t('为每类任务选择主模型和备用模型（按顺序尝试，前一个失败或超出预算时自动切换）。所有模型都失败时可回落到离线模板。')}</p>
      {(routes.data || []).map((r: any) => {
        const e = edit[r.tier] || {};
        const chain: string[] = e.chain || r.chain.map((c: any) => `${c.providerId}|${c.model}`);
        const setChain = (c: string[]) => setEdit((x) => ({ ...x, [r.tier]: { ...e, chain: c } }));
        return (
          <section className="panel" key={r.tier}>
            <h3 style={{ marginTop: 0 }}>{t(r.label)}</h3>
            {[0, 1, 2].map((i) => (
              <label key={i} className="field" style={{ marginBottom: '.5rem' }}>{i === 0 ? t('主模型') : t('备用 {n}', { n: i })}
                <select value={chain[i] || ''} onChange={(ev) => { const c = chain.slice(); c[i] = ev.target.value; setChain(c); }}>
                  <option value="">{i === 0 ? t('请选择') : t('不使用')}</option>
                  {options.filter((o: any) => r.tier !== 'vision' || o.vision).map((o: any) => <option key={o.v} value={o.v}>{o.l}</option>)}
                </select>
              </label>
            ))}
            <div className="row">
              <label className="field">{t('温度')}<input type="number" step="0.1" min={0} max={2} defaultValue={r.temperature} onChange={(ev) => setEdit((x) => ({ ...x, [r.tier]: { ...e, chain, temperature: ev.target.value } }))} style={{ width: 90 }} /></label>
              <label className="field">{t('最大输出 Token')}<input type="number" defaultValue={r.maxTokens} onChange={(ev) => setEdit((x) => ({ ...x, [r.tier]: { ...e, chain, maxTokens: ev.target.value } }))} style={{ width: 120 }} /></label>
              <button className="primary" onClick={() => save(r.tier, r)}>{t('保存')}</button>
              {saved === r.tier && <span className="small muted">{t('已保存')}</span>}
            </div>
          </section>
        );
      })}
      {!options.length && <p className="notice">{t('还没有启用的模型：先在「模型供应商」里添加 Key、获取模型列表并勾选。')}</p>}
    </>
  );
}

function Prompts() {
  const { t } = useApp();
  const list = useLoad(() => api.get('/api/admin/prompts'), []);
  const [sel, setSel] = useState('');
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const cur = (list.data || []).find((p: any) => p.task === sel);
  const pick = (task: string) => { const p = list.data.find((x: any) => x.task === task); setSel(task); setText(p.active.content); setNote(''); };
  const save = async () => { await api.post(`/api/admin/prompts/${sel}`, { content: text, note }); await list.reload(); };
  const activate = async (v: number) => { await api.post(`/api/admin/prompts/${sel}/activate`, { version: v }); const r = await list.reload(); void r; const p = (await api.get('/api/admin/prompts')).find((x: any) => x.task === sel); setText(p.active.content); };
  return (
    <div className="grid2">
      <section className="panel">
        {(list.data || []).map((p: any) => <div key={p.task}><button className="quiet" onClick={() => pick(p.task)} aria-pressed={sel === p.task}>{p.task}</button><span className="small muted"> v{p.active.version}</span></div>)}
      </section>
      {cur && (
        <section className="panel">
          <h3 style={{ marginTop: 0 }}>{cur.task}</h3>
          <textarea value={text} onChange={(e) => setText(e.target.value)} style={{ width: '100%', minHeight: 200 }} />
          <label className="field">{t('版本说明')}<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <div className="row" style={{ marginTop: '.5rem' }}>
            <button className="primary" onClick={save}>{t('保存为新版本并启用')}</button>
            <button onClick={() => activate(0)}>{t('恢复默认')}</button>
          </div>
          <h3>{t('历史版本')}</h3>
          {cur.versions.map((v: any) => <div key={v.version} className="small">v{v.version} {v.active ? `（${t('当前')}）` : <button className="quiet" onClick={() => activate(v.version)}>{t('启用')}</button>} {v.note} <span className="muted">{new Date(v.created_at).toLocaleString()}</span></div>)}
          <p className="small muted">{t('系统规则（不编造干支、不恐吓、危机干预等）对所有任务固定生效，这里只编辑任务说明。')}</p>
        </section>
      )}
    </div>
  );
}

function Branding() {
  const { t, refreshConfig } = useApp();
  const b = useLoad(() => api.get('/api/admin/branding'), []);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  if (!b.data) return <Spinner />;
  const set = (k: string, v: string) => b.setData({ ...b.data, [k]: v });
  const pickLogo = async (k: string, file?: File) => {
    if (!file) return;
    setErr('');
    if (file.type === 'image/svg+xml') { const r = new FileReader(); r.onload = () => set(k, String(r.result)); r.readAsDataURL(file); }
    else set(k, await fileToDataUrl(file, 512).then((d) => d));
  };
  const save = async () => {
    setErr(''); setMsg('');
    try { await api.put('/api/admin/branding', b.data); await refreshConfig(); setMsg(t('已保存，网页立即生效，App 下次启动生效')); } catch (e) { setErr((e as Error).message); }
  };
  return (
    <section className="panel">
      <div className="row">
        <label className="field">{t('产品名称')}<input value={b.data.appName} onChange={(e) => set('appName', e.target.value)} maxLength={20} /></label>
        <label className="field" style={{ flex: 1 }}>{t('标语')}<input value={b.data.slogan} onChange={(e) => set('slogan', e.target.value)} maxLength={40} /></label>
        <label className="field">{t('主题色')}<input type="color" value={b.data.primaryColor} onChange={(e) => set('primaryColor', e.target.value)} /></label>
      </div>
      <div className="row" style={{ marginTop: '1rem' }}>
        {[['logoLight', 'Logo（浅色背景）'], ['logoDark', 'Logo（深色背景）']].map(([k, l]) => (
          <div key={k} className="field">
            <span>{t(l)}</span>
            <div className="row" style={{ alignItems: 'center' }}>
              <span className="seal" style={{ width: 56, height: 56 }}>{b.data[k] ? <img src={b.data[k]} alt="" /> : '—'}</span>
              <label className="btn">{t('上传')}<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => pickLogo(k, e.target.files?.[0])} /></label>
              {b.data[k] && <button className="quiet" onClick={() => set(k, '')}>{t('移除')}</button>}
            </div>
          </div>
        ))}
      </div>
      <button className="primary" style={{ marginTop: '1rem' }} onClick={save}>{t('保存')}</button>
      <ErrorText msg={err} />
      {msg && <p className="notice small">{msg}</p>}
      <p className="small muted">{t('手机桌面上的 App 图标和应用商店名称不能远程更换，需要重新打包提交审核。')}</p>
    </section>
  );
}

function Settings() {
  const { t } = useApp();
  const s = useLoad(() => api.get('/api/admin/settings'), []);
  const [msg, setMsg] = useState('');
  if (!s.data) return <Spinner />;
  const set = (k: string, v: any) => s.setData({ ...s.data, [k]: v });
  const save = async () => { await api.put('/api/admin/settings', s.data); setMsg(t('已保存')); };
  return (
    <section className="panel">
      <p className="small muted">{t('部署区域')}：{s.data.region === 'cn' ? t('大陆版') : t('海外版')}</p>
      <h3>{t('每日 AI 次数上限')}</h3>
      <div className="row">
        {[['userPerDay', '注册用户'], ['guestPerDay', '游客'], ['ipPerDay', '同一 IP']].map(([k, l]) => (
          <label key={k} className="field">{t(l)}<input type="number" min={0} value={s.data.limits[k]} onChange={(e) => set('limits', { ...s.data.limits, [k]: Number(e.target.value) })} style={{ width: 110 }} /></label>
        ))}
        <label className="field">{t('图片保留天数')}<input type="number" min={1} max={365} value={s.data.imageRetentionDays} onChange={(e) => set('imageRetentionDays', Number(e.target.value))} style={{ width: 110 }} /></label>
      </div>
      <label className="check" style={{ marginTop: '.75rem' }}><input type="checkbox" checked={s.data.fallbackToTemplate} onChange={(e) => set('fallbackToTemplate', e.target.checked)} />{t('所有模型都失败时，回落到离线模板解读')}</label>
      <label className="check" style={{ marginTop: '.5rem' }}><input type="checkbox" checked={s.data.allowUserModels} onChange={(e) => set('allowUserModels', e.target.checked)} />{t('允许用户（包括未登录的游客）在「我的 → 模型设置」填写自己的 API Key 与模型（只供本人使用，不占用站点次数）')}</label>
      <label className="field" style={{ marginTop: '.75rem' }}>{t('免责声明（显示在每页底部）')}<textarea value={s.data.disclaimer} onChange={(e) => set('disclaimer', e.target.value)} /></label>
      <label className="field" style={{ marginTop: '.75rem' }}>{t('模型公示（大陆版须填写所用模型名称及备案号 / 登记编号）')}<input value={s.data.modelDisclosure} onChange={(e) => set('modelDisclosure', e.target.value)} placeholder={t('例：本服务使用 XXX 大模型，备案号 XXX')} /></label>
      <label className="field" style={{ marginTop: '.75rem' }}>{t('危机干预回复（用户流露轻生念头时显示，请核实各地热线号码）')}<textarea value={s.data.crisisMessage} onChange={(e) => set('crisisMessage', e.target.value)} style={{ minHeight: 180 }} /></label>
      <button className="primary" style={{ marginTop: '1rem' }} onClick={save}>{t('保存')}</button>
      {msg && <span className="small muted"> {msg}</span>}
    </section>
  );
}

function Stats() {
  const { t } = useApp();
  const s = useLoad(() => api.get('/api/admin/stats?days=30'), []);
  if (!s.data) return <Spinner />;
  const d = s.data;
  const maxCalls = Math.max(1, ...d.daily.map((x: any) => x.calls));
  return (
    <>
      <div className="grid3">
        <section className="panel"><p className="muted small">{t('用户')}</p><p style={{ fontSize: '1.6rem', margin: 0, fontFamily: 'var(--serif)' }}>{d.users.n}</p><p className="small muted">{t('其中游客')} {d.users.guests || 0}</p></section>
        <section className="panel"><p className="muted small">{t('档案')}</p><p style={{ fontSize: '1.6rem', margin: 0, fontFamily: 'var(--serif)' }}>{d.profiles}</p></section>
        <section className="panel"><p className="muted small">{t('记录')}</p><p className="small">{d.records.map((r: any) => `${r.kind} ${r.n}`).join(' · ') || '—'}</p></section>
      </div>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('近 30 天 AI 调用')}</h3>
        <svg viewBox={`0 0 ${Math.max(1, d.daily.length) * 20} 80`} style={{ width: '100%', height: 100 }} role="img" aria-label={t('每日调用次数')}>
          {d.daily.map((x: any, i: number) => <rect key={x.day} x={i * 20 + 3} width={14} y={80 - (x.calls / maxCalls) * 76} height={(x.calls / maxCalls) * 76} fill="var(--shiqing)"><title>{`${x.day}：${x.calls}`}</title></rect>)}
        </svg>
        <table className="plain small"><thead><tr><th>{t('供应商')}</th><th>{t('模型')}</th><th>{t('调用')}</th><th>{t('成功')}</th><th>Token</th><th>{t('平均耗时')}</th></tr></thead>
          <tbody>{d.usageByProvider.map((u: any, i: number) => <tr key={i}><td>{u.provider}</td><td>{u.model}</td><td>{u.calls}</td><td>{u.ok}</td><td>{(u.tokensIn || 0) + (u.tokensOut || 0)}</td><td>{Math.round(u.avgLatency || 0)}ms</td></tr>)}</tbody></table>
      </section>
      <div className="grid2">
        <section className="panel"><h3 style={{ marginTop: 0 }}>{t('解读评分')}</h3>{d.ratings.map((r: any) => <p key={r.task} className="small">{r.task}：{Number(r.avg).toFixed(1)}（{r.n}）</p>)}{!d.ratings.length && <p className="muted small">—</p>}</section>
        <section className="panel"><h3 style={{ marginTop: 0 }}>{t('最近错误')}</h3>{d.recentErrors.map((e: any, i: number) => <p key={i} className="small">{new Date(e.created_at).toLocaleString()} {e.provider}/{e.model}：{e.error}</p>)}{!d.recentErrors.length && <p className="muted small">—</p>}</section>
      </div>
    </>
  );
}

function Knowledge() {
  const { t } = useApp();
  const [q, setQ] = useState('');
  const list = useLoad(() => api.get(`/api/admin/knowledge${q ? `?q=${encodeURIComponent(q)}` : ''}`), [q]);
  const [f, setF] = useState({ source: '', title: '', content: '', tags: '' });
  const [bulk, setBulk] = useState('');
  const [msg, setMsg] = useState('');
  const add = async () => { await api.post('/api/admin/knowledge', f); setF({ source: '', title: '', content: '', tags: '' }); list.reload(); };
  const importBulk = async () => {
    try { const items = JSON.parse(bulk); const r = await api.post('/api/admin/knowledge', { items }); setMsg(t('已导入 {n} 条', { n: r.inserted })); list.reload(); } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <>
      <section className="panel">
        <h3 style={{ marginTop: 0 }}>{t('添加条目')}</h3>
        <div className="row">
          <label className="field">{t('出处')}<input value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} placeholder={t('如：滴天髓')} /></label>
          <label className="field">{t('标题')}<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <label className="field">{t('检索标签（空格分隔）')}<input value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} /></label>
        </div>
        <label className="field">{t('原文或断语')}<textarea value={f.content} onChange={(e) => setF({ ...f, content: e.target.value })} /></label>
        <button className="primary" onClick={add} disabled={!f.source || !f.title || !f.content}>{t('添加')}</button>
        <h3>{t('批量导入（JSON 数组）')}</h3>
        <textarea value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder='[{"source":"穷通宝鉴","title":"甲木正月","content":"…","tags":"甲 寅"}]' style={{ width: '100%' }} />
        <button onClick={importBulk}>{t('导入')}</button> {msg && <span className="small">{msg}</span>}
      </section>
      <input placeholder={t('搜索')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('搜索')} />
      <table className="plain small" style={{ marginTop: '.5rem' }}><tbody>{(list.data || []).map((k: any) => (
        <tr key={k.id}><td>{k.source}</td><td>{k.title}</td><td>{k.content.slice(0, 60)}</td><td><button className="quiet" onClick={async () => { await api.del(`/api/admin/knowledge/${k.id}`); list.reload(); }}>{t('删除')}</button></td></tr>
      ))}</tbody></table>
    </>
  );
}

function Users() {
  const { t } = useApp();
  const list = useLoad(() => api.get('/api/admin/users'), []);
  const [temp, setTemp] = useState<Record<string, string>>({});
  return (
    <table className="plain small"><thead><tr><th>{t('邮箱')}</th><th>{t('昵称')}</th><th>{t('角色')}</th><th>{t('注册时间')}</th><th /></tr></thead>
      <tbody>{(list.data || []).filter((u: any) => !u.is_guest).map((u: any) => (
        <tr key={u.id}><td>{u.email}</td><td>{u.display_name}</td><td>{u.role === 'admin' ? t('管理员') : t('用户')}</td><td>{new Date(u.created_at).toLocaleDateString()}</td>
          <td><button className="quiet" onClick={async () => { try { await api.put(`/api/admin/users/${u.id}`, { role: u.role === 'admin' ? 'user' : 'admin' }); list.reload(); } catch (e) { alert((e as Error).message); } }}>{u.role === 'admin' ? t('取消管理员') : t('设为管理员')}</button>
            <button className="quiet" onClick={async () => { if (!confirm(t('为 {x} 重置密码？对方所有设备将退出登录。', { x: u.email }))) return; const r = await api.post(`/api/admin/users/${u.id}/reset-password`); setTemp({ [u.id]: r.tempPassword }); }}>{t('重置密码')}</button>
            {temp[u.id] && <span className="small">{t('临时密码')}：<code>{temp[u.id]}</code></span>}</td></tr>
      ))}</tbody></table>
  );
}

function Moderation() {
  const { t } = useApp();
  const list = useLoad(() => api.get('/api/admin/moderation'), []);
  if (list.loading) return <Spinner />;
  return (
    <>
      <p className="lead">{t('用户流露轻生等危机信号时，系统会停止命理解读并给出求助热线，并在这里留下记录（只保存前 80 字）。')}</p>
      {!list.data?.length ? <div className="empty">{t('暂无记录')}</div> : (
        <table className="plain small"><thead><tr><th>{t('时间')}</th><th>{t('类型')}</th><th>{t('用户')}</th><th>{t('内容摘录')}</th></tr></thead>
          <tbody>{list.data.map((m: any) => <tr key={m.id}><td>{new Date(m.created_at).toLocaleString()}</td><td>{m.kind === 'crisis' ? t('危机干预') : m.kind}</td><td className="muted">{m.user_id}</td><td>{m.excerpt}</td></tr>)}</tbody></table>
      )}
    </>
  );
}

function CharDict() {
  const { t } = useApp();
  const d = useLoad(() => api.get('/api/admin/chardict'), []);
  const [text, setText] = useState<string | null>(null);
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState('');
  if (!d.data) return <Spinner />;
  const v = text ?? d.data.custom;
  const save = async () => { setErr(''); try { setRes(await api.put('/api/admin/chardict', { text: v })); d.reload(); } catch (e) { setErr((e as Error).message); } };
  return (
    <section className="panel">
      <p className="small">{t('当前字库共 {n} 字（含内置）。在下方粘贴要新增或覆盖的字，每行一个：', { n: d.data.total })}</p>
      <pre className="small" style={{ background: 'var(--yuebai)', padding: '.5rem' }}>字|繁体|康熙笔画|五行|拼音|声调|m/f/n|寓意{'\n'}珂|珂|10|木|ke|1|f|美玉，品德美好</pre>
      <textarea value={v} onChange={(e) => setText(e.target.value)} style={{ width: '100%', minHeight: 260, fontFamily: 'monospace' }} placeholder="# 以 # 开头的行是注释" />
      <div className="row" style={{ marginTop: '.5rem' }}><button className="primary" onClick={save}>{t('保存并应用')}</button></div>
      <ErrorText msg={err} />
      {res && <p className="notice small">{t('新增 {a} 字，覆盖 {u} 字，字库共 {n} 字。', { a: res.added, u: res.updated, n: res.total })}{res.errors.length > 0 && <><br />{res.errors.join('；')}</>}</p>}
      <p className="small muted">{t('五行与康熙笔画请以权威字典为准；导入的字会参与宝宝起名、公司起名与姓名测评。清空文本并保存即恢复内置字库。')}</p>
    </section>
  );
}

/** 典籍导入：上传 PDF（扫描版自动 OCR）、TXT，或书房导出的书 */
function BooksAdmin() {
  const { t } = useApp();
  const books = useLoad(() => api.get<any[]>('/api/books'), []);
  const [jobs, setJobs] = useState<any[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [f, setF] = useState({ title: '', author: '', dynasty: '', edition: '', ocr: 'auto', vertical: true });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const loadJobs = () => api.get<any[]>('/api/admin/books/jobs').then(setJobs).catch(() => {});
  useEffect(() => {
    loadJobs();
    const h = setInterval(() => { loadJobs(); }, 3000);
    return () => clearInterval(h);
  }, []);
  useEffect(() => { if (jobs.some((j) => j.status === 'done')) books.reload(); /* eslint-disable-next-line */ }, [jobs.filter((j) => j.status === 'done').length]);
  const upload = async () => {
    if (!file) { setErr(t('请选择文件')); return; }
    setErr(''); setBusy(true);
    try {
      const qs = new URLSearchParams({ filename: file.name, title: f.title || file.name.replace(/\.[^.]+$/, ''), author: f.author, dynasty: f.dynasty, edition: f.edition, ocr: f.ocr, vertical: f.vertical ? '1' : '0' });
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/admin/books/upload?${qs}`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: file });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || res.statusText);
      setFile(null); loadJobs();
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  const del = async (id: string, title: string) => { if (!confirm(t('删除《{x}》的全文？书目会保留，可以重新导入。', { x: title }))) return; try { await api.del(`/api/admin/books/${id}`); books.reload(); } catch (e) { alert((e as Error).message); } };
  return (
    <>
      <section className="panel">
        <h2 style={{ marginTop: 0 }}>{t('导入古籍')}</h2>
        <p className="small muted">{t('支持带文字的 PDF、扫描版 PDF（自动 OCR，需服务器安装 tesseract 中文语言包）、TXT（UTF-8、GBK、Big5 自动识别）。TXT 里以「## 」开头的行会作为篇章标题。书名与书目一致时，作者、朝代、适用模块自动补全。')}</p>
        <div className="grid2">
          <label>{t('文件')}<input type="file" accept=".pdf,.txt,.md,.json" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
          <label>{t('书名')}<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={t('如：地理五诀')} /></label>
          <label>{t('作者')}<input value={f.author} onChange={(e) => setF({ ...f, author: e.target.value })} /></label>
          <label>{t('朝代')}<input value={f.dynasty} onChange={(e) => setF({ ...f, dynasty: e.target.value })} /></label>
          <label>{t('底本说明')}<input value={f.edition} onChange={(e) => setF({ ...f, edition: e.target.value })} placeholder={t('如：清光绪刻本')} /></label>
          <label>{t('OCR')}<select value={f.ocr} onChange={(e) => setF({ ...f, ocr: e.target.value })}><option value="auto">{t('自动（只识别没有文字层的页）')}</option><option value="force">{t('全部重新识别')}</option><option value="off">{t('不识别')}</option></select></label>
        </div>
        <label className="row small" style={{ marginTop: '.5rem' }}><input type="checkbox" checked={f.vertical} onChange={(e) => setF({ ...f, vertical: e.target.checked })} />{t('竖排古籍（从右到左逐列识别）')}</label>
        <div className="row" style={{ marginTop: '.75rem' }}><button className="primary" onClick={upload} disabled={busy}>{busy ? t('上传中…') : t('上传并导入')}</button></div>
        <ErrorText msg={err} />
      </section>
      {jobs.length > 0 && (
        <section className="panel">
          <h2 style={{ marginTop: 0 }}>{t('导入任务')}</h2>
          <ul className="small">{jobs.map((j) => <li key={j.id}>《{j.title}》 {t({ queued: '排队中', running: '处理中', done: '完成', error: '失败' }[j.status as string] || j.status)}{j.progress && j.status === 'running' ? ` · ${j.progress.stage} ${j.progress.done}/${j.progress.total}` : ''}{j.message ? ` · ${j.message}` : ''}</li>)}</ul>
        </section>
      )}
      <section className="panel">
        <h2 style={{ marginTop: 0 }}>{t('书目')}</h2>
        {!books.data ? <Spinner /> : (
          <table className="small"><tbody>{books.data.map((b) => (
            <tr key={b.id}><td>《{b.title}》</td><td>{b.status === 'full' ? `${b.chapters} ${t('章')} · ${Math.round((b.chars || 0) / 1000)} ${t('千字')}${b.ocr ? ' · OCR' : ''}` : t('待导入')}</td>
              <td>{b.status === 'full' && !b.builtin && <button className="quiet" onClick={() => del(b.id, b.title)}>{t('删除全文')}</button>}</td></tr>
          ))}</tbody></table>
        )}
      </section>
    </>
  );
}
