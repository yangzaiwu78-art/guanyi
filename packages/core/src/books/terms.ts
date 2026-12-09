// 典籍检索用的术语表：推演结果里出现这些词时，可以跳到书中讲它的段落
import {
  ALL_HEXAGRAMS, BAZHAI_STARS, JIANG_NAMES, LIUQIN, MAIN_STARS, NAYIN, PALACE_NAMES, QM_GATES, QM_GODS, QM_STARS, SHENSHA_DESC, TEN_GODS, TIANJIANG, TWELVE_STAGES, ZIWEI_PATTERN_NAMES, toSimplified,
} from '@yijing/engine';

const EXTRA = [
  // 八字
  '用神', '喜神', '忌神', '日主', '日元', '月令', '得令', '失令', '通根', '透干', '调候', '通关', '扶抑', '身强', '身弱', '身旺', '身衰', '从格', '从财', '从杀', '从儿', '化气',
  '建禄格', '月刃格', '羊刃格', '正官格', '七杀格', '正财格', '偏财格', '食神格', '伤官格', '正印格', '偏印格', '杀印相生', '食神制杀', '伤官配印', '伤官见官', '财多身弱', '财官双美', '官杀混杂', '枭神夺食',
  '大运', '流年', '小运', '太岁', '冲太岁', '岁运并临', '空亡', '旬空', '天罗地网', '三合', '六合', '三会', '六冲', '三刑', '六害', '相刑', '相冲', '相合', '天干合', '地支合', '胎元', '命宫', '身宫', '纳音', '十二长生',
  // 六爻、梅花
  '世爻', '应爻', '动爻', '静爻', '变爻', '变卦', '互卦', '本卦', '伏神', '飞神', '月破', '日破', '暗动', '日辰', '月建', '回头生', '回头克', '化进神', '化退神', '反吟', '伏吟', '六神', '青龙', '朱雀', '勾陈', '螣蛇', '白虎', '玄武',
  '体卦', '用卦', '体用', '体克用', '用克体', '体生用', '用生体', '比和', '应期',
  // 紫微
  '四化', '化禄', '化权', '化科', '化忌', '大限', '小限', '流年命宫', '左辅', '右弼', '文昌', '文曲', '天魁', '天钺', '擎羊', '陀罗', '火星', '铃星', '地空', '地劫', '禄存', '天马', '庙', '旺', '陷',
  // 奇门、六壬
  '值符', '值使', '九星', '八门', '八神', '三奇', '六仪', '天盘', '地盘', '人盘', '阳遁', '阴遁', '击刑', '入墓', '门迫', '五不遇时', '九遁', '青龙返首', '飞鸟跌穴',
  '四课', '三传', '初传', '中传', '末传', '贵人', '天将', '元首', '重审', '知一', '涉害', '遥克', '昴星', '别责', '八专', '伏吟课', '返吟课', '课体',
  // 风水
  '二十四山', '八宅', '东四命', '西四命', '东四宅', '西四宅', '命卦', '宅卦', '游年', '玄空', '飞星', '山星', '向星', '运盘', '年星', '旺山旺向', '上山下水', '双星到向', '双星到坐', '令星', '替卦', '城门诀', '零神', '正神',
  '来龙', '龙脉', '入首', '束气', '水口', '黄泉', '长生水', '墓库', '分金', '青龙', '白虎', '明堂', '案山', '过峡', '结穴', '穴场', '明堂', '水口', '青龙砂', '白虎砂', '朝山', '案山', '靠山', '罗城', '砂法', '水法', '立向', '消砂', '纳水', '三合', '长生水法', '黄泉', '坐山', '朝向', '五鬼运财',
  // 择日、相学
  '建除', '黄道', '黑道', '天德', '月德', '天赦', '岁破', '月破日', '三煞', '五黄', '太岁方', '冲煞', '宜忌', '二十八宿', '彭祖百忌',
  '十二宫', '三停', '五岳', '四渎', '印堂', '山根', '准头', '人中', '法令', '天庭', '地阁', '生命线', '智慧线', '感情线', '事业线', '婚姻线', '太阳线',
];

/** 全部术语（简体），长词在前 */
export const BOOK_TERMS: string[] = [...new Set([
  ...TEN_GODS, ...Object.keys(SHENSHA_DESC), ...TWELVE_STAGES.filter((s) => s.length > 1), ...NAYIN, ...LIUQIN, ...MAIN_STARS, ...PALACE_NAMES.filter((s) => s.length > 1),
  ...QM_STARS.filter(Boolean), ...QM_GATES.filter(Boolean), ...QM_GODS, ...TIANJIANG.filter((s) => s.length > 1), ...JIANG_NAMES, ...BAZHAI_STARS, ...ZIWEI_PATTERN_NAMES, ...EXTRA,
  ...ALL_HEXAGRAMS().map((h) => h.fullName),
])].filter((t) => t.length >= 2).sort((a, b) => b.length - a.length);

/** 结果类型对应的典籍门类 */
export const KIND_MODULE: Record<string, string> = {
  bazi: '八字', liunian: '八字', wealth: '八字', daily: '八字', career: '八字', health: '八字', love: '八字', naming: '八字', hehun: '八字',
  ziwei: '紫微', liuyao: '六爻', meihua: '梅花', qimen: '奇门', liuren: '六壬', fengshui: '风水', yinzhai: '风水', compass: '风水', haoma: '', xiangxue: '相学', zeri: '择日', almanac: '择日', xuetang: '易学', book: '',
};

/** 从一段文字里找出出现的术语（长词优先，不重复计入被长词覆盖的短词） */
export function findTerms(text: string, limit = 12): string[] {
  const s = toSimplified(text || '');
  const found: [string, number][] = [];
  const used: [number, number][] = [];
  for (const t of BOOK_TERMS) {
    let i = s.indexOf(t);
    while (i >= 0) {
      const j = i + t.length;
      if (!used.some(([a, b]) => i < b && j > a)) { found.push([t, i]); used.push([i, j]); break; }
      i = s.indexOf(t, i + 1);
    }
  }
  // 按在文中出现的先后
  return found.sort((a, b) => a[1] - b[1]).slice(0, limit).map(([t]) => t);
}
