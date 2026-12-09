// 离线模板解读：不调用任何外部模型，按排盘结构化数据生成规则化文字。
// 用途：①没有配置任何模型 Key 时 App 仍可用；②自动化测试；③所有模型都失败时的兜底。
import type { ChatRequest, ModelInfo } from './providers';
import { toTraditional } from '@yijing/engine';

export const mockModels = (): ModelInfo[] => [
  { id: 'template-v1', label: '离线模板解读', vision: true },
];

/** 取最后一个 <name>…</name>（系统规则正文里也会提到这些标签名） */
const tag = (s: string, name: string) => {
  const start = s.lastIndexOf(`<${name}>`);
  if (start < 0) return '';
  const end = s.indexOf(`</${name}>`, start);
  return end < 0 ? '' : s.slice(start + name.length + 2, end).trim();
};

export async function* mockChat(r: ChatRequest): AsyncGenerator<string> {
  const task = tag(r.system, 'task');
  const lang = tag(r.system, 'lang') || 'zh-Hans';
  let ctx: any = {};
  try { ctx = JSON.parse(tag(r.system, 'context') || '{}'); } catch { /* ignore */ }
  const last = r.messages[r.messages.length - 1]?.content || '';
  let text = withInsight(task, build(task, ctx, last), ctx.insight, ctx.remedy);
  if (lang === 'zh-Hant') text = toTraditional(text);
  if (lang === 'en' && !task.startsWith('vision')) text = `*(Offline template reading — configure an AI model in the admin panel for full English readings.)*\n\n` + text;
  // 模拟流式输出
  for (let i = 0; i < text.length; i += 24) {
    yield text.slice(i, i + 24);
    await new Promise((res) => setTimeout(res, 2));
  }
}

function build(task: string, c: any, question: string): string {
  switch (task) {
    case 'vision.palm':
      return JSON.stringify({ features: { handShape: 'water', lifeLine: 'long_deep', headLine: 'sloping', heartLine: 'between', fateLine: 'faint', marriageLine: 'one_clear', sunLine: 'none' }, confidence: 0.3, notes: '离线模板无法真正识别图片，以下为示例特征，请逐项确认修改。' });
    case 'vision.face':
      return JSON.stringify({ features: { faceShape: 'oval', santing: 'balanced', forehead: 'broad', eyebrows: 'long_smooth', eyes: 'bright', nose: 'straight_high', mouth: 'upturned', ears: 'thick_lobe', chin: 'round_full' }, confidence: 0.3, notes: '离线模板无法真正识别图片，以下为示例特征，请逐项确认修改。' });
    case 'vision.floorplan':
      return JSON.stringify({ rooms: [{ name: '客厅', palace: '中' }, { name: '主卧', palace: '坎' }, { name: '厨房', palace: '震' }, { name: '卫生间', palace: '坤' }], door: '离', notes: '离线模板无法真正识别户型图，请在下方手动标注各房间所在方位。' });
    case 'vision.yinzhai':
      return JSON.stringify({ photos: (c.photos || []).map((_: any, i: number) => ({ index: i + 1, observations: [] })), forms: {}, sha: [], notes: '离线模板无法识别照片内容。照片已按方位保存，请对照照片在下方逐项勾选形峦，或在「我的 → 模型设置」选择看图模型后再识别。' });
    case 'vision.site':
      return JSON.stringify({ observations: ['离线模板无法识别照片内容，请手动描述周边环境（来龙、靠山、水流、道路）。'], shaQi: [] });
    case 'util.translate': return '[]'; // 离线模板不能翻译
    case 'reading.bazi': return bazi(c);
    case 'reading.liunian': return liunianText(c);
    case 'reading.career': case 'reading.health': case 'reading.love': return topic(task.split('.')[1], c);
    case 'reading.wealth': return wealthText(c);
    case 'reading.ziwei': return ziwei(c);
    case 'reading.liuyao': return liuyao(c);
    case 'reading.meihua': return meihua(c);
    case 'reading.hehun': return hehunText(c);
    case 'reading.qimen': { const r = c.result || {}; return `## 局象\n${r.juName || ''}，旬首${r.xunShou || ''}，值符${r.zhiFu || ''}，值使${r.zhiShi || ''}。\n\n## 用神\n${r.advice?.note || ''}；${(r.advice?.usePalaces || []).map((p: any) => `${p.direction}（${p.name}宫）${p.god}·${p.star}·${p.gate}`).join('；') || '用神不显'}。\n\n## 方位\n吉方：${(r.advice?.goodDirections || []).join('、') || '无明显吉方'}；凶方：${(r.advice?.badDirections || []).join('、') || '无'}。\n\n> 依据：《奇门遁甲统宗》《烟波钓叟歌》。（离线模板解读）`; }
    case 'reading.liuren': { const r = c.result || {}; return `## 课象\n${r.dayGz || ''}日${r.hourGz || ''}时，月将${r.yueJiang?.branch || ''}（${r.yueJiang?.name || ''}），${r.method || ''}课：${r.methodNote || ''}\n\n## 三传\n${(r.sanchuan || []).map((s: any) => `- ${s.pos}${s.branch}：${s.liuqin}，乘${s.jiang}${s.kong ? '，空亡' : ''}`).join('\n')}\n\n> 依据：《大六壬指南》《六壬毕法赋》。（离线模板解读）`; }
    case 'reading.naming': return naming(c);
    case 'reading.fengshui': return fengshui(c);
    case 'reading.yinzhai': { const r = c.result || {}; return `## 坐向与格局\n坐${r.sitting?.name || ''}向${r.facing?.name || ''}${r.ju ? `，水出${r.waterExit}，${r.ju}局` : '（未填水口，暂不定局）'}。${r.flyingStars ? `玄空${r.flyingStars.periodName}，${r.flyingStars.pattern}。` : ''}\n\n## 吉处\n${(r.findings || []).filter((f: any) => f.tone === '吉').map((f: any) => `- **${f.aspect}**：${f.text}`).join('\n') || '- 暂无明显吉处'}\n\n## 需注意\n${(r.findings || []).filter((f: any) => f.tone !== '吉').map((f: any) => `- **${f.aspect}**：${f.text}`).join('\n') || '- 暂无'}\n\n> 依据：《地理五诀》《葬书》《撼龙经》。各派理气不同，重大决定请地师现场复核。（离线模板解读）`; }
    case 'reading.haoma': { const r = c.result || {}; return `## 总评\n${r.kind === 'plate' ? '车牌' : '手机号'} ${r.raw || ''}：${r.score} 分，${r.level}。\n\n## 数字磁场\n${(r.pairs || []).map((p: any) => `- ${p.pair}：${p.star}（${p.luck}）`).join('\n') || '- 无成对磁场'}\n\n${r.tail?.text || ''}\n\n## 五行与数理\n${r.fav?.text || '未选择命主档案，未结合八字喜用。'}\n尾四位数理：余 ${r.shuli?.value}，${r.shuli?.luck}。\n\n${r.owner ? `## 选号建议\n命主喜用数字：${(r.owner.lucky || []).join('、')}；尾数宜避开 ${(r.owner.unlucky || []).join('、') || '无'}。` : ''}\n\n> 号码吉凶为民间与现代数字能量学说法，仅供参考。（离线模板解读）`; }
    case 'reading.xiangxue': return xiangxue(c);
    case 'reading.daily': return daily(c);
    case 'chat.followup': return followup(c, question);
    case 'chat.book': return bookFollowup(c, question);
    default: return `## 解读\n\n${question ? `关于「${question}」：` : ''}已收到你的问题。当前为离线模板模式，配置大模型后可获得完整解读。`;
  }
}

/** 有 insight 时，补上推演过程、吉凶一览、趋吉避凶方案（插在「依据」行之前） */
function withInsight(task: string, text: string, ins: any, rk?: any) {
  if (!ins || !task.startsWith('reading.') || task === 'reading.daily') return text;
  const md = `## 推演过程
${(ins.derivation || []).map((d: any, i: number) => `${i + 1}. **${d.step}**：${d.result}${d.basis ? `（${d.basis}）` : ''}`).join('\n')}

## 吉凶一览
**有利**
${(ins.good || []).map((g: any) => `- ${g.aspect}：${g.text}`).join('\n') || '- 暂无明显有利因素'}

**不利**
${(ins.bad || []).map((b: any) => `- ${b.aspect}：${b.text}`).join('\n') || '- 暂无明显不利因素'}

## 趋吉避凶方案
${(ins.plan || []).map((p: any) => `### ${p.risk}（风险${p.severity}）\n原因：${p.why}\n${p.actions.map((a: string, i: number) => `${i + 1}. ${a}`).join('\n')}${p.timing ? `\n- 时间：${p.timing}` : ''}${p.avoid?.length ? `\n- 避免：${p.avoid.join('；')}` : ''}`).join('\n\n') || '没有需要特别规避的风险点。'}
${rk ? `
## ${rk.rolling ? `未来 12 个月（${rk.range.from}～${rk.range.to}）` : `${rk.year}年`}行事日历
- 较顺：${rk.goodMonths.map((m: any) => `${m.name}（${m.from}～${m.to}）`).join('、')}，重要的签约、求职、投资宜放在这些月份。
- 谨慎：${rk.cautionMonths.map((m: any) => `${m.name}（${m.from}～${m.to}）`).join('、')}，宜守不宜攻。
- 近期签约吉日：${rk.days.sign.join('、') || '—'}；出行吉日：${rk.days.travel.join('、') || '—'}。
- 宜用方位 ${rk.use.directions.join('、')}，颜色 ${rk.use.colors.join('、')}，数字 ${rk.use.numbers.join('、')}；贵人生肖 ${rk.guiren.join('、')}。
- 当年吉方 ${rk.fengshui.lucky.join('、')}，凶方 ${rk.fengshui.bad.join('、')}（凶方忌动土、长期久坐）。
` : ''}`;
  const i = text.lastIndexOf('\n> 依据');
  return i >= 0 ? `${text.slice(0, i)}\n\n${md}${text.slice(i)}` : `${text}\n\n${md}`;
}

const list = (a?: string[]) => (a && a.length ? a.join('、') : '无');

function bazi(c: any) {
  const an = c.analysis || {};
  const p = (c.chart?.pillars || []).map((x: any) => x.name).join(' ');
  return `## 命局概要
四柱：${p}。日主${c.chart?.dayMaster?.name || ''}${c.chart?.dayMaster?.element || ''}，${an.strength?.level || ''}（生扶占比约 ${Math.round((an.strength?.ratio || 0) * 100)}%）。

## 格局与喜用
${an.geju?.name || ''}：${an.geju?.basis || ''}。${an.yongshen?.summary || ''}。
- 扶抑：${an.yongshen?.methods?.[0]?.basis || ''}
- 调候：${an.yongshen?.methods?.[1]?.basis || ''}
- 通关：${an.yongshen?.methods?.[2]?.basis || ''}

## 性格
${an.personality?.items?.length ? an.personality.items.map((i: any) => `- **${i.title}**：${i.text}`).join('\n') : an.personality?.text || ''}${an.personality?.strengths ? `\n\n长处：${an.personality.strengths.join('；')}。需留意：${an.personality.cautions.join('；')}。` : ''}

## 事业
宜从事与用神${list(an.yongshen?.yong)}相关的行业方向；喜神${list(an.yongshen?.xi)}旺的年份是发力期。

## 财运
财星为日主所克之五行，身强者能担财，身弱者宜稳健理财、借力合作。

## 婚姻
${liuqinText(an, 'spouse') || '留意日支（夫妻宫）与流年的冲合，合则利感情，冲则多沟通。'}

## 健康
${an.health ? `${an.health.summary}${an.health.seasons}\n${an.health.focus.map((h: any) => `- ${h.text}养护：${h.care}。`).join('\n')}\n\n${an.health.disclaimer}` : '五行偏旺或偏弱的一方对应脏腑宜多关注（仅作传统文化参考，不构成医疗建议）。'}

## 六亲与子女
${['parents', 'siblings', 'children'].map((k) => liuqinText(an, k)).filter(Boolean).map((x) => '- ' + x).join('\n')}

## 大运概览
${(an.dayunScores || []).slice(0, 8).map((d: any) => `- ${d.name}（${d.startAge}–${d.endAge}岁）：${d.phase}，综合 ${d.overall}；天干${d.stemFavor}，地支${d.branchFavor}`).join('\n')}

> 依据：《子平真诠》以月令取格，《滴天髓》论旺衰喜忌。（离线模板解读）`;
}
function liuqinText(an: any, key: string) {
  const q = (an.liuqin || []).find((x: any) => x.key === key);
  return q ? `**${q.title}**（${q.star}，${q.palace}）：${q.text}` : '';
}
function wealthText(c: any) {
  const w = c.wealth || {};
  return `## 财运概要
${w.summary || ''}

${(w.items || []).map((i: any) => `## ${i.title}\n${i.text}\n\n> 依据：${i.basis}`).join('\n\n')}

## 大运财运
${(w.dayun || []).map((d: any) => `- ${d.name}（${d.ages}，${d.years}）：财运 ${d.wealth} 分，${d.phase}`).join('\n')}

## 未来十年
${(w.years || []).map((y: any) => `- ${y.year}年（${y.ganzhi}）：财运 ${y.wealth} 分${y.tags?.length ? '，' + y.tags.join('、') : ''}`).join('\n')}

## 建议
- 财运好的年份（${(w.best || []).map((y: any) => y.year).join('、')}）适合开源：争取加薪、拓展业务、把握合作机会；
- 需谨慎的年份（${(w.worst || []).map((y: any) => y.year).join('、')}）以守为主：控制负债，大额投资与担保先缓一缓；
- 长期：固定比例储蓄或定投「补财库」，重要支出提前规划。不构成任何投资建议。

> 依据：《子平真诠·论财》《滴天髓·何知章》《三命通会》。（离线模板解读）`;
}

function topic(kind: string, c: any) {
  const an = c.analysis || {};
  const title = { career: '事业', health: '健康与养生', love: '婚恋与感情' }[kind] || '专题';
  const key = { career: 'career', health: 'health', love: 'love' }[kind] as string;
  const years = (c.nextTenYears || []).map((y: any) => `- ${y.year}年（${y.ganzhi}）：${y[key]}分${y.tags?.length ? '，' + y.tags.join('、') : ''}`).join('\n');
  const body = kind === 'career'
    ? `喜用神为${list(an.yongshen?.yong)}，适合与之相应的行业方向；${an.geju?.name || ''}，${an.strength?.level || ''}者宜${an.strength?.level?.includes('强') ? '主动开拓、承担责任' : '借力合作、稳步积累'}。不提供具体投资建议。`
    : kind === 'health'
      ? (an.health ? `${an.health.summary}${an.health.seasons}\n\n${an.health.all.map((h: any) => `- ${h.element}（${h.organs}）：${h.level}${h.level !== '平衡' ? `。${h.text}养护：${h.care}` : ''}`).join('\n')}\n\n${an.health.disclaimer}` : `五行分布：${(an.elements || []).map((e: any) => e.element + e.percent + '%').join('、')}。偏弱或过旺的五行对应的脏腑宜多照顾，作息规律、饮食均衡。仅供传统文化参考，不构成医疗诊断，身体不适请就医。`)
      : `${liuqinText(an, 'spouse') || '日支为夫妻宫，留意与流年的冲合。'}红鸾、天喜、桃花所在年份感情机会较多。感情靠双方经营。`;
  return `## ${title}概要\n${body}\n\n## 未来十年节奏\n${years}\n\n> 依据：《子平真诠》《滴天髓》。（离线模板解读）`;
}
function ziwei(c: any) {
  const z = c.ziwei || {};
  const ming = (z.palaces || []).find((p: any) => p.name === '命宫') || {};
  const stars = (p: any) => (p.stars || []).filter((s: any) => s.type === '主星').map((s: any) => s.name + (s.hua || '')).join('、') || '空宫（借对宫主星）';
  const pick = ['夫妻', '财帛', '官禄', '迁移', '福德', '疾厄'].map((n) => { const p = (z.palaces || []).find((x: any) => x.name === n) || {}; return `- **${n}宫**（${p.ganzhi || ''}，${stars(p)}）：${p.reading || ''}`; }).join('\n');
  return `## 命宫\n命宫在${z.mingBranch}，主星：${stars(ming)}。${z.juName || ''}，命主${z.mingZhu || ''}，身主${z.shenZhu || ''}，身宫在${z.shenPalaceName || ''}。\n${z.mingSummary || ''}\n\n## 格局\n${(z.patterns || []).map((p: any) => `- **${p.name}**（${p.basis}）：${p.text}${p.minus.length ? `减力：${p.minus.join('、')}。` : ''}`).join('\n') || '未见所收古格，以各宫星曜与四化为主。'}\n\n## 重点宫位\n${pick}\n\n## 生年四化\n${(z.sihua || []).map((s: any) => s.star + s.hua).join('、')}\n\n## 当前大限\n${z.currentDaxian || ''}${z.daxianSihua ? `，大限四化：${z.daxianSihua.map((s: any) => s.star + s.hua).join('、')}` : ''}。\n\n## ${z.currentYear || ''}年流年\n流年命宫在${z.liunianBranch || ''}，小限在${z.xiaoxianBranch || ''}；流年四化：${(z.liunianSihua || []).map((s: any) => s.star + s.hua).join('、')}。化忌所落之宫当年宜多留意，化禄所落之宫有机会。\n\n> 依据：《紫微斗数全书》。（离线模板解读）`;
}
function liunianText(c: any) {
  const y = c.liunian || {};
  return `## ${y.year || ''}年（${y.ganzhi || ''}）运势
综合 ${y.overall}/100，事业 ${y.career}，财运 ${y.wealth}，感情 ${y.love}，健康 ${y.health}。
${(y.notes || []).map((n: string) => '- ' + n).join('\n')}
${y.tags?.length ? `\n特别提示：${y.tags.join('、')}。` : ''}

## 建议
顺用神${list(c.analysis?.yongshen?.yong)}之势行事，忌神${list(c.analysis?.yongshen?.ji)}旺的月份宜守成。`;
}
function liuyao(c: any) {
  const r = c.result || {};
  const moving = r.movingPositions?.length ? `动爻在第${r.movingPositions.join('、')}爻，变为${r.changed?.fullName}` : '六爻安静，以本卦论';
  return `## 卦象
得${r.main?.fullName}（${r.main?.palaceName}${r.main?.palaceOrder}），${moving}。卦辞：「${r.main?.judgment || ''}」

## 用神
${r.yongshen?.note || ''}

## 断语
${(r.lines || []).filter((l: any) => r.yongshen?.positions?.includes(l.position)).map((l: any) => `第${l.position}爻${l.liuqin}${l.ganzhi}，月建${l.monthRelation}，日辰${l.dayRelation}，${l.strength}${l.kong ? '，逢旬空' : ''}${l.moving ? `，发动${l.changed?.relation || ''}` : ''}。`).join('\n') || '用神不上卦，需看伏神出现之时。'}

## 结论
${r.judgement ? `${r.judgement.verdict}（${r.judgement.score} 分）：${r.judgement.summary}\n\n${(r.judgement.points || []).map((p: any) => `- **${p.title}**：${p.text}`).join('\n')}` : ''}

## 应期
${r.judgement?.yingqi || '—'}${r.judgement?.yingqiDates?.length ? `\n最近对应的日子：${r.judgement.yingqiDates.map((d: any) => `${d.label}（${d.date}）`).join('、')}。` : ''}

## 建议
用神旺相、得日月生扶者事易成；休囚逢空者宜等待时机。（离线模板解读，依据《增删卜易》《卜筮正宗》用神旺衰、旬空月破、入墓之法）`;
}
function meihua(c: any) {
  const r = c.result || {};
  return `## 卦象
本卦${r.main?.fullName}，互卦${r.hu?.fullName}，变卦${r.changed?.fullName}，动爻第${r.movingLine}爻。

## 体用
体卦${r.ti?.trigram}${r.ti?.element}，用卦${r.yong?.trigram}${r.yong?.element}，${r.relation}，判为「${r.verdict}」：${r.explanation}。${r.season?.tiState || ''}。

## 过程与结果
${(r.stages || []).map((s: any) => `- ${s.stage}：${s.hexagram}（${s.relation}）`).join('\n')}

> 依据：《梅花易数》体用生克。（离线模板解读）`;
}
function hehunText(c: any) {
  const r = c.result || {};
  return `## ${r.mode === 'partner' ? '合作配对' : r.mode === 'couple' ? '伴侣配对' : '合婚'}结论
综合 ${r.total}/100，${r.level}。

## 分项
${(r.items || []).map((i: any) => `- ${i.title}（${i.score}/${i.max}）：${i.detail}`).join('\n')}

## 相处建议
${(r.advice || []).map((a: string) => '- ' + a).join('\n')}`;
}
function naming(c: any) {
  const names = (c.names || []).slice(0, 5);
  return `## 推荐名字点评
${names.map((n: any) => `### ${n.name}（${n.score}分）\n${n.chars.map((ch: any) => `「${ch.char}」${ch.element}，${ch.meaning}`).join('；')}。人格${n.wuge?.ren}（${n.wuge?.luck?.ren}），总格${n.wuge?.zong}（${n.wuge?.luck?.zong}），三才${n.wuge?.sancai?.text}。`).join('\n\n')}

> 字义出自常用典雅用字；五格采用康熙笔画。（离线模板解读）`;
}
function fengshui(c: any) {
  const b = c.bazhai || {};
  const f = c.flyingStars || {};
  return `## 宅命
${b.sitting ? `坐${b.sitting.name}向${b.facing?.name}，${b.houseGua}（${b.houseGroup}）。` : ''}${b.match || ''}

## 八宅方位
${(b.directions || []).map((d: any) => `- ${d.direction}（${d.palace}）：${d.star}，${d.luck}。${d.desc}`).join('\n')}

## 玄空飞星
${f.periodName || ''}，格局：${f.pattern || ''}。${f.annualCenter ? `流年${f.annualCenter}入中。` : ''}

## 布局建议
大门、主卧、书房优先放在吉方；卫生间、储物间放在凶方以压制。（离线模板解读，依据《八宅明镜》《沈氏玄空学》）`;
}
function xiangxue(c: any) {
  const r = c.result || {};
  return `## ${r.kind === 'palm' ? '手相' : '面相'}解读
${(r.items || []).map((i: any) => `- **${i.label}（${i.value}）**：${i.reading}`).join('\n')}
${r.liunian ? `\n## 流年部位\n${r.liunian.note}。` : ''}

> ${r.disclaimer || ''}`;
}
function daily(c: any) {
  const d = c.daily || {};
  return `## 今日运势 ${d.date || ''}（${d.ganzhi || ''}）
综合 ${d.overall}，事业 ${d.career}，财运 ${d.wealth}，感情 ${d.love}，健康 ${d.health}。
幸运色：${list(d.lucky?.colors)}；吉方位：${d.lucky?.direction || ''}；幸运数字：${list((d.lucky?.numbers || []).map(String))}。
${(d.notes || []).map((n: string) => '- ' + n).join('\n')}`;
}
function bookFollowup(c: any, q: string) {
  const b = c.base || {};
  return `**《${b.book || '原书'}》${b.chapter ? '·' + b.chapter : ''}**

> ${b.passage || c.anchor?.value || ''}

${q ? `你问：「${q}」。` : ''}离线模板无法逐字翻译和讲解古籍原文。你可以先对照上下文${b.before ? '（前一段：' + String(b.before).slice(0, 40) + '…）' : ''}理解大意；在「我的 → 模型设置」填写大模型的 API Key 后，这里会给出白话翻译、术语解释，并结合你的排盘说明这段话的意思。`;
}

function followup(c: any, q: string) {
  const a = c.anchor || {};
  if (a.itemKey === 'free' && (c.base?.insight || c.insight)) {
    const ins = c.base?.insight || c.insight;
    return `关于「${q || '这张命盘'}」，先看整体：${ins.summary}

**有利**：${(ins.good || []).slice(0, 4).map((g: any) => g.text).join(' ')}

**不利**：${(ins.bad || []).slice(0, 4).map((b: any) => b.text).join(' ') || '暂无明显不利因素。'}

**最需要优先处理的**：
${(ins.plan || []).slice(0, 3).map((p: any, i: number) => `${i + 1}. ${p.risk}（风险${p.severity}）：${p.actions[0]}${p.timing ? `；时间：${p.timing}` : ''}`).join('\n')}

当前为离线模板，只能按规则汇总；配置大模型后，可以针对你的具体问题给出完整分析。`;
  }
  if (String(a.itemKey || '').startsWith('plan:') || String(a.label || '').startsWith('规避方案')) {
    const steps = String(a.value || '').split('；').filter(Boolean);
    return `关于「${String(a.label || '').replace('规避方案：', '')}」${q ? `（你问：${q}）` : ''}，可以按下面的步骤执行：

${steps.map((x, i) => `${i + 1}. ${x}`).join('\n')}

${a.basis ? `**为什么要这样做**：${a.basis}\n\n` : ''}**执行建议**：先从第 1 步开始，把它写进本周的日程；每个月回顾一次是否做到。如果某一步暂时做不到，优先保证「避免」中列出的事项不发生。当前为离线模板，配置大模型后可得到结合你具体情况的方案。`;
  }
  return `关于「${a.label || '这一项'}」${q ? `的问题「${q}」` : ''}：

${a.basis ? `排盘依据：${a.basis}\n\n` : ''}${a.value ? `结果：${typeof a.value === 'string' ? a.value : JSON.stringify(a.value)}\n\n` : ''}这一项需要结合整张盘来看：先看它与日主（或用神）的生克关系，再看所在宫位和流年大运是否引动。当前为离线模板模式，在后台配置大模型后，可以得到针对你这个问题的详细解答。`;
}
