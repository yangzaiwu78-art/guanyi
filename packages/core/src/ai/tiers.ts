// AI 任务档位（服务器与本机模式共用）
export const TIERS = {
  long: { label: '长篇深度解读（命书、年度、专题、紫微、合婚、风水）', tasks: ['reading.bazi', 'reading.liunian', 'reading.wealth', 'reading.yinzhai', 'reading.hehun', 'reading.fengshui', 'reading.career', 'reading.health', 'reading.love', 'reading.ziwei'], temperature: 0.5, maxTokens: 3000 },
  medium: { label: '卦象解读与逐项追问', tasks: ['reading.liuyao', 'reading.meihua', 'reading.haoma', 'reading.naming', 'reading.xiangxue', 'reading.qimen', 'reading.liuren', 'chat.followup', 'chat.book'], temperature: 0.55, maxTokens: 1800 },
  light: { label: '每日运势等批量短文、正文英文翻译', tasks: ['reading.daily', 'util.translate'], temperature: 0.8, maxTokens: 500 },
  vision: { label: '看图识别（户型、实景、阴宅形峦、手相、面相）', tasks: ['vision.palm', 'vision.face', 'vision.floorplan', 'vision.site', 'vision.yinzhai'], temperature: 0.2, maxTokens: 1800 },
} as const;
export type Tier = keyof typeof TIERS;
export const tierOf = (task: string): Tier => (Object.keys(TIERS) as Tier[]).find((t) => (TIERS[t].tasks as readonly string[]).includes(task)) || 'medium';

