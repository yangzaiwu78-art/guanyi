import React, { useState } from 'react';
import { LANG_LABEL, type Lang } from '@yijing/client';
import { ErrorText, Page, Spinner, api, useApp, useLoad } from '../lib';

export function MePage() {
  const { t, lang, setLang, theme, setTheme, user, refreshUser, refreshProfiles } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [f, setF] = useState({ email: '', password: '', displayName: '' });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setOk('');
    try {
      if (mode === 'login') await api.login(f.email, f.password);
      else await api.register(f.email, f.password, f.displayName || undefined);
      await refreshUser(); await refreshProfiles();
      setOk(mode === 'login' ? t('已登录') : t('注册成功，游客期间的档案和记录已保留'));
    } catch (e2) { setErr((e2 as Error).message); }
  };
  const [pw, setPw] = useState({ old: '', next: '' });
  const changePw = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setOk('');
    try { await api.post('/api/me/password', { oldPassword: pw.old, newPassword: pw.next }); setPw({ old: '', next: '' }); setOk(t('密码已修改，其他设备需要重新登录')); } catch (e2) { setErr((e2 as Error).message); }
  };
  const logout = async () => { await api.logout(); await refreshUser(); await refreshProfiles(); };
  const exportData = async () => {
    const d = await api.get('/api/me/export');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }));
    a.download = 'my-data.json'; a.click();
  };
  const remove = async () => {
    if (!confirm(t('注销账号会永久删除全部档案、记录、对话和图片，且无法恢复。确定注销？'))) return;
    await api.del('/api/me');
    await api.logout().catch(() => {});
    await refreshUser(); await refreshProfiles();
    setOk(t('账号已注销，所有数据已删除'));
  };
  return (
    <Page title="我的" sub="账户 · 设置">
      <section className="panel">
        <h2 style={{ marginTop: 0 }}>{t('设置')}</h2>
        <div className="row">
          <div className="field"><span>{t('语言')}</span><div className="seg">{(Object.keys(LANG_LABEL) as Lang[]).map((l) => <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{LANG_LABEL[l]}</button>)}</div></div>
          <div className="field"><span>{t('外观')}</span><div className="seg"><button aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>{t('浅色')}</button><button aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>{t('深色')}</button></div></div>
        </div>
      </section>
      <section className="panel">
        <h2 style={{ marginTop: 0 }}>{t('账户')}</h2>
        {user && !user.isGuest ? (
          <>
            <p>{user.displayName || user.email}<span className="muted small"> · {user.email}{user.role === 'admin' ? ` · ${t('管理员')}` : ''}</span></p>
            <div className="row">
              {user.role === 'admin' && <a className="btn" href="#/admin">{t('进入管理后台')}</a>}
              <button onClick={logout}>{t('退出登录')}</button>
            </div>
            <form className="row" style={{ marginTop: '1rem' }} onSubmit={changePw}>
              <label className="field">{t('原密码')}<input type="password" required autoComplete="current-password" value={pw.old} onChange={(e) => setPw({ ...pw, old: e.target.value })} /></label>
              <label className="field">{t('新密码')}<input type="password" required minLength={8} autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></label>
              <button>{t('修改密码')}</button>
            </form>
          </>
        ) : (
          <>
            <p className="small muted">{t('当前为游客身份，数据只保存在这台设备对应的游客账号里。注册后可在手机和网页间同步，AI 次数也更多。')}</p>
            <div className="seg" style={{ marginBottom: '.75rem' }}><button aria-pressed={mode === 'register'} onClick={() => setMode('register')}>{t('注册')}</button><button aria-pressed={mode === 'login'} onClick={() => setMode('login')}>{t('登录')}</button></div>
            <form onSubmit={submit} className="row">
              <label className="field">{t('邮箱')}<input type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
              <label className="field">{t('密码')}<input type="password" required minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
              {mode === 'register' && <label className="field">{t('昵称（可选）')}<input value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></label>}
              <button className="primary">{mode === 'login' ? t('登录') : t('注册')}</button>
            </form>
            <ForgotPassword />
            <p className="small muted">{t('手机号、Apple、Google、微信登录将在正式上架时开通。')}</p>
          </>
        )}
        <ErrorText msg={err} />
        {ok && <p className="notice">{ok}</p>}
      </section>
      <ModelSettings />
      <section className="panel">
        <h2 style={{ marginTop: 0 }}>{t('隐私与数据')}</h2>
        <p className="small">{t('出生信息加密保存；手相面相照片分析后立即删除；其他图片默认保留 30 天后自动删除。')}</p>
        <div className="row"><button onClick={exportData}>{t('导出我的数据')}</button><button onClick={remove}>{t('注销账号并删除全部数据')}</button></div>
      </section>
    </Page>
  );
}

/** 我的模型：每位注册用户都可以填自己的 API Key 与模型，只供本人使用 */
function ModelSettings() {
  const { t, user, config } = useApp();
  React.useEffect(() => { if (location.hash.includes('model')) setTimeout(() => document.getElementById('model')?.scrollIntoView({ behavior: 'smooth' }), 300); }, []);
  const d = useLoad(() => api.get('/api/me/model'), [user?.id]);
  const [f, setF] = useState<{ preset: string; baseUrl: string; apiKey: string; model: string; visionModel: string; enabled: boolean } | null>(null);
  const [models, setModels] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  React.useEffect(() => {
    if (!d.data) return;
    const c = d.data.config;
    setF({ preset: c?.preset || d.data.presets[0]?.key || '', baseUrl: c?.baseUrl || '', apiKey: '', model: c?.model || '', visionModel: c?.visionModel || '', enabled: c ? c.enabled : true });
    setModels(c?.models || []);
  }, [d.data]);
  if (!d.data || !f) return <section className="panel" id="model"><h2 style={{ marginTop: 0 }}>{t('模型设置')}</h2><Spinner /></section>;
  const preset = d.data.presets.find((p: any) => p.key === f.preset);
  const c = d.data.config;
  const act = async (name: string, fn: () => Promise<void>) => { setErr(''); setMsg(''); setBusy(name); try { await fn(); } catch (e) { setErr((e as Error).message); } setBusy(''); };
  const save = (extra: Partial<typeof f> = {}) => act('save', async () => {
    const body = { ...f, ...extra };
    await api.put('/api/me/model', { preset: body.preset, baseUrl: body.baseUrl || undefined, apiKey: body.apiKey || undefined, model: body.model, visionModel: body.visionModel, enabled: body.enabled });
    setF({ ...body, apiKey: '' }); setMsg(t('已保存')); d.reload();
  });
  const fetchModels = () => act('models', async () => {
    if (f.apiKey || !c || c.preset !== f.preset) await api.put('/api/me/model', { preset: f.preset, baseUrl: f.baseUrl || undefined, apiKey: f.apiKey || undefined, model: f.model, visionModel: f.visionModel, enabled: f.enabled });
    const m = await api.post('/api/me/model/models', {});
    setModels(m); setF({ ...f, apiKey: '' }); setMsg(t('已获取 {n} 个模型，请选择要用的模型后保存').replace('{n}', String(m.length))); d.reload();
  });
  const test = () => act('test', async () => { const r = await api.post('/api/me/model/test', { model: f.model }); r.ok ? setMsg(`${t('连接成功')}（${r.latencyMs} ms）：${r.sample}`) : setErr(`${t('连接失败')}：${r.error}`); });
  const remove = () => act('del', async () => { if (!confirm(t('删除我的模型设置？之后将使用站点默认模型。'))) return; await api.del('/api/me/model'); setModels([]); setMsg(t('已删除')); d.reload(); });
  const active = c?.enabled && c?.model;
  return (
    <section className="panel" id="model">
      <h2 style={{ marginTop: 0 }}>{t('模型设置')}</h2>
      <p className="small">
        {active ? <span className="chip good">{t('正在使用我的模型')}：{c.name} / {c.model}</span> : config?.aiReady ? <span className="chip">{t('正在使用站点默认模型')}</span> : <span className="chip bad">{t('站点尚未配置模型，目前只有离线模板解读')}</span>}
      </p>
      <p className="small muted">{t('在这里填写你自己的 API Key 并选择模型，解读和追问会优先使用你的模型（只供你本人使用，不占用站点的每日次数）。Key 在服务器端加密保存，页面上只显示掩码。')}</p>
      {!d.data.allowed ? (
        <p className="notice small">{t('管理员已关闭个人模型设置。')}</p>
      ) : (
        <>
          {d.data.guest && <p className="small muted">{t('未登录也可以设置：Key 保存在这台设备的游客账号里（加密保存）。注册后会自动保留；如果清除浏览器数据或换设备，需要重新填写。')}</p>}
          <div className="row">
            <label className="field">{t('供应商')}<select value={f.preset} onChange={(e) => { setF({ ...f, preset: e.target.value, baseUrl: '', model: '', visionModel: '' }); setModels([]); }}>{d.data.presets.map((p: any) => <option key={p.key} value={p.key}>{p.name}</option>)}</select></label>
            {(preset?.key === 'custom' || preset?.kind === 'openai') && <label className="field" style={{ flex: 1, minWidth: 240 }}>{t('接口地址')}<input value={f.baseUrl} placeholder={preset?.baseUrl || 'https://…/v1'} onChange={(e) => setF({ ...f, baseUrl: e.target.value })} /></label>}
            <label className="field" style={{ flex: 1, minWidth: 220 }}>API Key<input type="password" autoComplete="off" value={f.apiKey} placeholder={c?.preset === f.preset && c?.keyMasked ? `${t('已保存')}：${c.keyMasked}` : ''} onChange={(e) => setF({ ...f, apiKey: e.target.value })} /></label>
          </div>
          <div className="row" style={{ marginTop: '.5rem' }}>
            <button onClick={fetchModels} disabled={!!busy || (!f.apiKey && !(c?.preset === f.preset && c?.keyMasked))}>{busy === 'models' ? t('获取中…') : t('获取模型列表')}</button>
          </div>
          {models.length > 0 && (
            <div className="row" style={{ marginTop: '.5rem' }}>
              <label className="field">{t('解读与追问用的模型')}<select value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })}><option value="">{t('请选择')}</option>{models.map((m: any) => <option key={m.id} value={m.id}>{m.label || m.id}</option>)}</select></label>
              <label className="field">{t('看图模型（可选，需支持图片）')}<select value={f.visionModel} onChange={(e) => setF({ ...f, visionModel: e.target.value })}><option value="">{t('不使用（用站点默认）')}</option>{models.filter((m: any) => m.vision !== false).map((m: any) => <option key={m.id} value={m.id}>{m.label || m.id}</option>)}</select></label>
            </div>
          )}
          {models.length === 0 && c?.model && <p className="small">{t('当前模型')}：{c.model}{c.visionModel ? ` · ${t('看图')}：${c.visionModel}` : ''}</p>}
          <label className="check" style={{ marginTop: '.5rem' }}><input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} />{t('启用我的模型（关闭后改用站点默认模型）')}</label>
          <div className="row" style={{ marginTop: '.75rem' }}>
            <button className="primary" onClick={() => save()} disabled={!!busy}>{t('保存')}</button>
            <button onClick={test} disabled={!!busy || !(f.model || c?.model)}>{busy === 'test' ? t('测试中…') : t('测试连接')}</button>
            {c && <button onClick={remove} disabled={!!busy}>{t('删除我的模型')}</button>}
          </div>
          {preset?.note && <p className="small muted">{preset.note}</p>}
        </>
      )}
      <ErrorText msg={err} />
      {msg && <p className="notice small">{msg}</p>}
      <details className="small" style={{ marginTop: '.75rem' }}>
        <summary>{t('站点默认模型')}</summary>
        <ul>{d.data.site.map((x: any) => <li key={x.tier}>{t(x.label)}：{x.models.join(' → ')}</li>)}</ul>
      </details>
    </section>
  );
}

function ForgotPassword() {
  const { t, config } = useApp();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  if (!config?.mailEnabled) return <p className="small muted">{t('忘记密码请联系管理员在后台重置。')}</p>;
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setMsg('');
    try { await api.post('/api/auth/forgot', { email, origin: location.origin + location.pathname.replace(/\/$/, '') }); setMsg(t('如果该邮箱已注册，重置链接已发送，请在 1 小时内查收（也请看看垃圾邮件）。')); } catch (e2) { setErr((e2 as Error).message); }
  };
  return (
    <div className="small" style={{ marginTop: '.5rem' }}>
      {!open ? <button className="quiet" onClick={() => setOpen(true)}>{t('忘记密码？')}</button> : (
        <form className="row" onSubmit={send}>
          <label className="field">{t('注册邮箱')}<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <button>{t('发送重置链接')}</button>
        </form>
      )}
      {msg && <p className="notice">{msg}</p>}
      <ErrorText msg={err} />
    </div>
  );
}

export function ResetPage() {
  const { t, refreshUser } = useApp();
  const token = new URLSearchParams(location.hash.split('?')[1] || '').get('token') || '';
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    try { await api.post('/api/auth/reset', { token, password: pw }); setMsg(t('密码已重置，请用新密码登录。')); await refreshUser(); } catch (e2) { setErr((e2 as Error).message); }
  };
  return (
    <Page title="我的" sub={t('重置密码')}>
      <section className="panel">
        {msg ? <p className="notice">{msg} <a href="#/me">{t('去登录')}</a></p> : (
          <form className="row" onSubmit={submit}>
            <label className="field">{t('新密码（至少 8 位）')}<input type="password" required minLength={8} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
            <button className="primary" disabled={!token}>{t('设置新密码')}</button>
          </form>
        )}
        {!token && <p className="small muted">{t('链接缺少参数，请从邮件中的链接打开。')}</p>}
        <ErrorText msg={err} />
      </section>
    </Page>
  );
}
