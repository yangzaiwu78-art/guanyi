// 相学：手相、面相的结构化特征定义与断语规则（中性表述，不作健康诊断，不作贬损评判）
export interface FeatureOption { value: string; label: string; reading: string }
export interface FeatureDef { key: string; label: string; options: FeatureOption[] }

export const PALM_FEATURES: FeatureDef[] = [
  { key: 'handShape', label: '手型', options: [
    { value: 'metal', label: '金形手（方正）', reading: '做事有条理、重规则，执行力强，适合管理与技术岗位。' },
    { value: 'wood', label: '木形手（修长骨感）', reading: '思维敏锐、重理想，适合研究、教育与文化类工作。' },
    { value: 'water', label: '水形手（圆润柔软）', reading: '感受力强、善沟通，适应力好，适合服务与创意工作。' },
    { value: 'fire', label: '火形手（掌长指短）', reading: '热情有冲劲、行动快，适合开拓、销售与创业。' },
    { value: 'earth', label: '土形手（厚实）', reading: '踏实可靠、耐力好，适合需要长期投入的事业。' },
  ] },
  { key: 'lifeLine', label: '生命线', options: [
    { value: 'long_deep', label: '长而深、弧度大', reading: '精力充沛、体质底子好，恢复力较强。' },
    { value: 'short', label: '较短', reading: '传统上不直接代表寿命，多表示做事需注意节奏、量力而行。' },
    { value: 'shallow', label: '浅淡', reading: '体力储备一般，宜规律作息、适度运动。' },
    { value: 'broken', label: '有断续', reading: '人生阶段转换较明显，转折期宜稳健安排。' },
  ] },
  { key: 'headLine', label: '智慧线', options: [
    { value: 'straight', label: '平直', reading: '理性务实、逻辑清晰，适合分析、财务、工程类工作。' },
    { value: 'sloping', label: '下垂', reading: '想象力丰富、感性细腻，适合艺术、写作与创意工作。' },
    { value: 'long', label: '很长', reading: '思虑周全、规划能力强，但有时想得太多。' },
    { value: 'fork', label: '末端分叉', reading: '兼具理性与感性，多才多艺，能从多角度看问题。' },
  ] },
  { key: 'heartLine', label: '感情线', options: [
    { value: 'to_index', label: '延伸到食指下', reading: '感情专一、理想主义，重视伴侣的品格。' },
    { value: 'between', label: '止于食指与中指之间', reading: '感情平衡、务实，懂得经营关系。' },
    { value: 'to_middle', label: '止于中指下', reading: '感情表达较直接，重视自身感受，宜多体察对方。' },
    { value: 'chained', label: '呈锁链状', reading: '情感细腻敏感，情绪起伏较多，宜培养稳定的沟通习惯。' },
  ] },
  { key: 'fateLine', label: '事业线（玉柱纹）', options: [
    { value: 'clear', label: '清晰直上', reading: '目标明确，事业方向稳定，容易在某一领域深耕。' },
    { value: 'faint', label: '浅淡或断续', reading: '事业方向较灵活，可能多次转换跑道，宜早定长期目标。' },
    { value: 'none', label: '不明显', reading: '不受固定路径束缚，更适合自由、多元的发展方式。' },
  ] },
  { key: 'marriageLine', label: '婚姻线', options: [
    { value: 'one_clear', label: '一条清晰', reading: '感情观稳定，重视长久承诺。' },
    { value: 'multiple', label: '多条', reading: '感情经历较丰富，或对感情有较多思考。' },
    { value: 'faint', label: '浅淡', reading: '对婚恋态度随缘，宜主动经营。' },
  ] },
  { key: 'sunLine', label: '太阳线', options: [
    { value: 'clear', label: '清晰', reading: '有表现力与知名度潜质，易得认可。' },
    { value: 'none', label: '不明显', reading: '成就多靠稳扎稳打的积累。' },
  ] },
];

export const FACE_FEATURES: FeatureDef[] = [
  { key: 'faceShape', label: '脸型', options: [
    { value: 'round', label: '圆脸（水形）', reading: '亲和力强、人缘好，处事圆融。' },
    { value: 'square', label: '方脸（金形）', reading: '意志坚定、讲原则，有责任感。' },
    { value: 'long', label: '长脸（木形）', reading: '有理想、重学识，做事有长远规划。' },
    { value: 'oval', label: '瓜子脸', reading: '心思细腻、审美好，善于表达。' },
    { value: 'triangle', label: '上宽下窄（火形）', reading: '思维活跃、反应快，早年易显才华。' },
    { value: 'wide_jaw', label: '下颌宽厚（土形）', reading: '稳重踏实、晚运较厚，重视家庭。' },
  ] },
  { key: 'santing', label: '三停比例', options: [
    { value: 'balanced', label: '三停均等', reading: '早中晚运较均衡，一生起伏较小。' },
    { value: 'upper', label: '上停（额头）较长', reading: '早年运佳，聪明好学，易得长辈提携。' },
    { value: 'middle', label: '中停（眉至鼻）较长', reading: '中年运势较旺，事业多在中年发力。' },
    { value: 'lower', label: '下停（鼻至下巴）较长', reading: '晚运较厚，晚年生活安稳、家庭和睦。' },
  ] },
  { key: 'forehead', label: '额头', options: [
    { value: 'broad', label: '宽阔饱满', reading: '视野开阔、悟性好，利学业与贵人运。' },
    { value: 'narrow', label: '较窄', reading: '做事专注务实，成就多靠自身努力。' },
  ] },
  { key: 'eyebrows', label: '眉毛', options: [
    { value: 'long_smooth', label: '长而顺', reading: '重情义、人缘好，兄弟朋友助力多。' },
    { value: 'thick', label: '浓密', reading: '精力旺盛、行动力强，个性鲜明。' },
    { value: 'thin', label: '清淡', reading: '性情温和、心思细腻。' },
    { value: 'wide_gap', label: '两眉间距宽（印堂开阔）', reading: '心胸开阔、乐观豁达。' },
  ] },
  { key: 'eyes', label: '眼睛', options: [
    { value: 'bright', label: '明亮有神', reading: '精神充足、思路清晰，有决断力。' },
    { value: 'long', label: '细长', reading: '观察力强、思虑周密。' },
    { value: 'round', label: '大而圆', reading: '感情丰富、表达直接，富同理心。' },
  ] },
  { key: 'nose', label: '鼻子（财帛宫）', options: [
    { value: 'straight_high', label: '鼻梁挺直', reading: '自尊心强、有主见，事业心重。' },
    { value: 'full_tip', label: '准头丰隆、鼻翼饱满', reading: '理财能力好，善于积累财富。' },
    { value: 'small', label: '小巧', reading: '为人低调谨慎，花钱有计划。' },
  ] },
  { key: 'mouth', label: '嘴唇', options: [
    { value: 'upturned', label: '嘴角上扬', reading: '乐观开朗，人缘与口碑较好。' },
    { value: 'full', label: '唇厚', reading: '重感情、待人真诚。' },
    { value: 'thin', label: '唇薄', reading: '口才好、思维敏捷，表达精炼。' },
  ] },
  { key: 'ears', label: '耳朵', options: [
    { value: 'thick_lobe', label: '耳垂厚', reading: '性情敦厚，福气与耐心较好。' },
    { value: 'close', label: '贴脑', reading: '做事稳健，善于守成。' },
    { value: 'high', label: '耳位高于眉', reading: '聪明早慧、学习能力强。' },
  ] },
  { key: 'chin', label: '下巴（地阁）', options: [
    { value: 'round_full', label: '圆润饱满', reading: '晚运佳、家庭和睦、得人缘。' },
    { value: 'pointed', label: '较尖', reading: '思维灵活、创意多，宜注意积累与守成。' },
    { value: 'square', label: '方阔', reading: '意志坚定、有担当，适合承担领导责任。' },
  ] },
];

/** 面相流年部位（百岁流年图，节选 1–75 岁） */
const LIUNIAN_POS: [number, number, string][] = [
  [1, 7, '左耳'], [8, 14, '右耳'], [15, 15, '火星（额顶正中）'], [16, 16, '天中'], [17, 18, '日角、月角'], [19, 19, '天庭'], [20, 21, '左右辅角'],
  [22, 22, '司空'], [23, 24, '左右边城'], [25, 25, '中正'], [26, 26, '丘陵'], [27, 27, '冢墓'], [28, 28, '印堂'], [29, 30, '左右山林'],
  [31, 31, '凌云'], [32, 32, '紫气'], [33, 33, '繁霞'], [34, 34, '彩霞'], [35, 35, '太阳（左眼）'], [36, 36, '太阴（右眼）'], [37, 37, '中阳'],
  [38, 38, '中阴'], [39, 39, '少阳'], [40, 40, '少阴'], [41, 41, '山根'], [42, 42, '精舍'], [43, 43, '光殿'], [44, 44, '年上'], [45, 45, '寿上'],
  [46, 47, '左右颧骨'], [48, 48, '准头'], [49, 49, '兰台'], [50, 50, '廷尉'], [51, 51, '人中'], [52, 53, '左右仙库'], [54, 54, '食仓'],
  [55, 55, '禄仓'], [56, 57, '左右法令'], [58, 59, '左右虎耳'], [60, 60, '水星（口）'], [61, 61, '承浆'], [62, 63, '左右地库'], [64, 64, '陂池'],
  [65, 65, '鹅鸭'], [66, 67, '左右金缕'], [68, 69, '左右归来'], [70, 70, '颂堂'], [71, 71, '地阁'], [72, 73, '左右奴仆'], [74, 75, '左右腮骨'],
];
export const faceLiunianPosition = (age: number) => LIUNIAN_POS.find(([a, b]) => age >= a && age <= b)?.[2] ?? '地阁及下颌一带';

export function interpretFeatures(kind: 'palm' | 'face', features: Record<string, string | string[]>, age?: number) {
  const defs = kind === 'palm' ? PALM_FEATURES : FACE_FEATURES;
  const items = defs.flatMap((d) => {
    const v = features[d.key];
    const vals = Array.isArray(v) ? v : v ? [v] : [];
    return vals.map((val) => {
      const opt = d.options.find((o) => o.value === val);
      return opt ? { key: d.key, label: d.label, value: opt.label, reading: opt.reading } : null;
    }).filter(Boolean) as { key: string; label: string; value: string; reading: string }[];
  });
  return {
    kind, items,
    liunian: kind === 'face' && age ? { age, position: faceLiunianPosition(age), note: `按百岁流年图，${age}岁行运在「${faceLiunianPosition(age)}」部位` } : undefined,
    disclaimer: '相学内容基于传统文化，仅供参考；不评价颜值，不作健康诊断。',
  };
}
