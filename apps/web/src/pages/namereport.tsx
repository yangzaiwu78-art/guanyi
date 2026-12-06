// 姓名测评报告：字、五格与 81 数理、三才、八字补益、音律、字形字义、改进建议
import React, { useEffect, useState } from 'react';
import { Ask, El, api, useApp } from '../lib';

const PART_LABEL: Record<string, string> = { bazi: '八字补益', shuli: '五格数理', sancai: '三才配置', yinlv: '音律', xingyi: '字形字义' };
const GE: [string, string, string][] = [
  ['tian', '天格', '姓氏所定，祖上传承，只作参考'], ['ren', '人格', '主运：性格与一生运势的核心'], ['di', '地格', '前运：少年、家庭与根基'],
  ['wai', '外格', '副运：人际与外援'], ['zong', '总格', '后运：中年以后的整体走势'],
];
const Luck = ({ l }: { l: string }) => <span className={`chip ${l === '吉' || l === '优' || l === '良' ? 'good' : l === '凶' || l === '差' ? 'bad' : ''}`}>{l}</span>;
const NoteList = ({ notes }: { notes: { tone: string; text: string }[] }) => (
  <ul className="name-notes">{notes.map((n, i) => <li key={i} className={n.tone}>{n.text}</li>)}</ul>
);

export function NameReportView({ r, anchorBase, compact }: { r: any; anchorBase: { kind: string; refId: string }; compact?: boolean }) {
  const { t } = useApp();
  const name = `${r.surname}${r.given}`;
  const A = (k: string, label: string, value?: string, basis?: string) => ({ ...anchorBase, itemKey: `eval:${name}:${k}`, label, value, basis });
  const all = [...(r.surnameChars || []), ...(r.chars || [])];
  return (
    <div className="name-report">
      <div className="name-head">
        <ruby className="name-big">
          {all.map((c: any, i: number) => <React.Fragment key={i}>{c.char}<rt>{c.mark}</rt></React.Fragment>)}
        </ruby>
        <div className="name-score"><b>{r.score}</b><span className="small muted">/100</span> <Luck l={r.grade} />
          <Ask anchor={A('all', `「${name}」姓名测评`, `${r.score}分（${r.grade}）`, Object.entries(r.parts).filter(([, v]) => v !== null).map(([k, v]) => `${PART_LABEL[k]}${v}/${r.max[k]}`).join('，'))} />
        </div>
      </div>
      <p className="small muted" style={{ marginTop: 0 }}>{t('姓')}：{r.surname}{r.compound ? `（${t('复姓')}）` : ''}　{t('名')}：{r.given}　{t('平仄')}：{r.tones}</p>
      <div className="name-bars">
        {Object.entries(r.parts).map(([k, v]: any) => v === null ? (
          <div key={k} className="name-bar off"><span>{t(PART_LABEL[k])}</span><span className="small muted">{t('选择档案后评估')}</span></div>
        ) : (
          <div key={k} className="name-bar"><span>{t(PART_LABEL[k])}</span><span className="bar"><i style={{ width: `${(v / r.max[k]) * 100}%` }} /></span><span className="small">{v}/{r.max[k]}</span></div>
        ))}
      </div>

      {!compact && (
        <>
          <h3>{t('逐字信息')}</h3>
          <div className="scroll-x">
            <table className="plain small">
              <thead><tr><th>{t('字')}</th><th>{t('繁体')}</th><th>{t('读音')}</th><th>{t('康熙笔画')}</th><th>{t('五行')}</th><th>{t('说明')}</th></tr></thead>
              <tbody>{all.map((c: any, i: number) => (
                <tr key={i}>
                  <td style={{ fontFamily: 'var(--serif)', fontSize: '1.2rem' }}>{c.char}{i < (r.surnameChars || []).length && <span className="small muted">（{t('姓')}）</span>}</td>
                  <td>{c.trad}</td><td>{c.mark}</td>
                  <td>{c.kangxi}<span className="muted">{c.strokeSource === '手填' ? `（${t('手填')}）` : ''}</span></td>
                  <td><El e={c.element} /><span className="muted small">（{t(c.elementMethod)}）</span></td>
                  <td className="small">{[!c.common && t('生僻'), c.polyphonic && t('多音'), c.meaning].filter(Boolean).join('；')}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <p className="small muted">{t('康熙笔画按繁体字形、部首还原计算（如氵算 4 画、艹算 6 画），一至十按数值计。五行优先按字义，其次按部首，最后按字音。')}</p>
        </>
      )}

      <h3>{t('五格与 81 数理')}</h3>
      <div className="scroll-x">
        <table className="plain small">
          <thead><tr><th>{t('格')}</th><th>{t('数')}</th><th>{t('数理')}</th><th>{t('吉凶')}</th>{!compact && <th>{t('主管')}</th>}<th /></tr></thead>
          <tbody>{GE.map(([k, label, desc]) => (
            <tr key={k}><td>{t(label)}</td><td>{r.wuge[k]}</td><td>{r.wuge.info[k].title}</td><td><Luck l={r.wuge.luck[k]} /></td>{!compact && <td className="muted">{t(desc)}</td>}
              <td><Ask anchor={A(k, `${label} ${r.wuge[k]}`, `${r.wuge.info[k].title}（${r.wuge.luck[k]}）`, desc)} /></td></tr>
          ))}</tbody>
        </table>
      </div>
      <p className="small"><b>{t('三才')}</b> {r.wuge.sancai.text} <Luck l={r.wuge.sancai.luck} /><br />
        <span className="muted">{r.wuge.sancai.chenggong}<br />{r.wuge.sancai.jichu}<br />{r.wuge.sancai.shejiao}</span></p>

      {r.notes.bazi.length > 0 && <><h3>{t('八字补益')}</h3>{r.yongshen?.summary && <p className="small muted">{r.yongshen.summary}</p>}<NoteList notes={r.notes.bazi} /></>}
      <h3>{t('音律')}</h3><NoteList notes={r.notes.yinlv} />
      <h3>{t('字形与字义')}</h3><NoteList notes={r.notes.xingyi} />
      <h3>{t('建议')}</h3>
      <ul className="name-notes">{r.suggestions.map((s: string, i: number) => <li key={i}>{s}</li>)}</ul>
      {r.strokeCombos?.length > 0 && (
        <p className="small">{t('此姓的吉祥笔画组合（名字各字康熙笔画）')}：{r.strokeCombos.map((c: any) => <span key={c.strokes.join('+')} className="chip" title={c.sancai}>{c.strokes.join(' + ')}</span>)}</p>
      )}
      <p className="small muted">{t('五格、81 数理与五行取法出自民国以来的姓名学，各派说法不一；名字好坏还要看寓意、读写与家人的喜好，仅供参考。')}</p>
    </div>
  );
}

/** 姓 / 名输入框下方的逐字信息：康熙笔画、读音、五行 */
export function CharPeek({ text, surname }: { text: string; surname?: string }) {
  const { t } = useApp();
  const [list, setList] = useState<any[]>([]);
  useEffect(() => {
    if (!text) { setList([]); return; }
    const h = setTimeout(() => { api.post('/api/naming/chars', { text, surname }).then(setList).catch(() => setList([])); }, 250);
    return () => clearTimeout(h);
  }, [text, surname]);
  if (!list.length) return null;
  return (
    <span className="char-peek small">
      {list.map((c, i) => c.missing ? <span key={i} className="error">{c.char}：{t('未收录，请手填笔画')}</span>
        : <span key={i}>{c.char}{c.trad !== c.char ? `（${c.trad}）` : ''} {c.kangxi}{t('画')} {c.mark} <El e={c.element} />{!c.common && <span className="error"> {t('生僻')}</span>}</span>)}
    </span>
  );
}
