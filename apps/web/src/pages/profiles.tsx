import React, { useState } from 'react';
import { SHICHEN_OPTIONS } from '@yijing/engine';
import { Page, ProfileForm, api, go, useApp, useRoute } from '../lib';

export function ProfilesPage() {
  const { t, profiles, refreshProfiles } = useApp();
  const { query } = useRoute();
  const [editing, setEditing] = useState<any>(query.get('new') ? {} : null);
  const del = async (id: string, name: string) => {
    if (!confirm(t('删除档案「{x}」？相关命盘会一并无法查看，此操作不能撤销。', { x: name }))) return;
    await api.del(`/api/profiles/${id}`);
    refreshProfiles();
  };
  const fmt = (b: any) => `${b.calendar === 'lunar' ? t('农历') : t('公历')} ${b.year}-${b.month}-${b.day}${b.leap ? t('（闰）') : ''} ${typeof b.shichen === 'number' ? t(SHICHEN_OPTIONS[b.shichen].replace(/，.*）/, '）')) : b.hourUnknown ? t('时辰不详') : `${String(b.hour).padStart(2, '0')}:${String(b.minute || 0).padStart(2, '0')}`}${b.placeName ? ` · ${b.placeName}` : ''}`;
  return (
    <Page title="档案" sub="命主信息">
      <p className="lead">{t('录入一次出生信息，命盘、流年、合婚、起名、风水命卦都会复用。可以为家人朋友各建一份。')}</p>
      {editing ? (
        <ProfileForm initial={editing.id ? editing : undefined} onSaved={(p) => { setEditing(null); if (!editing.id) go(`/bazi/${p.id}`); }} onCancel={() => setEditing(null)} />
      ) : (
        <button className="primary" onClick={() => setEditing({})}>{t('新建档案')}</button>
      )}
      <div style={{ marginTop: '1.25rem' }}>
        {!profiles.length && !editing && <div className="empty">{t('还没有档案。')}</div>}
        {profiles.map((p) => (
          <div key={p.id} className="panel row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0 }}>{p.name} <span className="muted small">{t(p.relation)} · {p.gender === 'male' ? t('男') : t('女')}</span></h3>
              <p className="small muted" style={{ margin: 0 }}>{fmt(p.birth)}</p>
            </div>
            <div className="row">
              <a className="btn" href={`#/bazi/${p.id}`}>{t('看命盘')}</a>
              <button onClick={() => setEditing(p)}>{t('编辑')}</button>
              <button onClick={() => del(p.id, p.name)}>{t('删除')}</button>
            </div>
          </div>
        ))}
      </div>
    </Page>
  );
}
