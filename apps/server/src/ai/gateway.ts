// AI 网关：按任务档位选择模型链、失败自动切换、预算与限流、用量记录
import { config } from '../config';
import { getSetting, q } from '../db';
import { HttpError, decrypt, now, type User } from '../util';
import { PROVIDER_PRESETS, streamChat, type ChatImage, type ChatMessage, type ProviderCfg } from './providers';
import { buildSystem } from './prompts';
import { retrieve } from './safety';

export const TIERS = {
  long: { label: '长篇深度解读（命书、年度、专题、紫微、合婚、风水）', tasks: ['reading.bazi', 'reading.liunian', 'reading.hehun', 'reading.fengshui', 'reading.career', 'reading.health', 'reading.love', 'reading.ziwei'], temperature: 0.7, maxTokens: 3000 },
  medium: { label: '卦象解读与逐项追问', tasks: ['reading.liuyao', 'reading.meihua', 'reading.naming', 'reading.xiangxue', 'reading.qimen', 'reading.liuren', 'chat.followup'], temperature: 0.7, maxTokens: 1800 },
  light: { label: '每日运势等批量短文、正文英文翻译', tasks: ['reading.daily', 'util.translate'], temperature: 0.8, maxTokens: 500 },
  vision: { label: '看图识别（户型、实景、手相、面相）', tasks: ['vision.palm', 'vision.face', 'vision.floorplan', 'vision.site'], temperature: 0.2, maxTokens: 1200 },
} as const;
export type Tier = keyof typeof TIERS;
export const tierOf = (task: string): Tier => (Object.keys(TIERS) as Tier[]).find((t) => (TIERS[t].tasks as readonly string[]).includes(task)) || 'medium';

export interface ChainItem { providerId: string; model: string }

export function getRoute(tier: Tier) {
  const r = q.get('SELECT * FROM task_routes WHERE task = ?', tier);
  const def = TIERS[tier];
  return { tier, chain: (r ? JSON.parse(r.chain_json) : [{ providerId: 'prov_mock', model: 'template-v1' }]) as ChainItem[], temperature: r?.temperature ?? def.temperature, maxTokens: r?.max_tokens ?? def.maxTokens };
}

function loadProvider(id: string): (ProviderCfg & { monthlyLimit?: number; cnAllowed: boolean }) | undefined {
  const r = q.get('SELECT * FROM providers WHERE id = ? AND enabled = 1', id);
  if (!r) return undefined;
  return { id: r.id, name: r.name, kind: r.kind, baseUrl: r.base_url || '', apiKey: r.api_key_enc ? decrypt(r.api_key_enc) : '', monthlyLimit: r.monthly_token_limit ?? undefined, cnAllowed: !!r.cn_allowed };
}

function monthTokens(providerId: string) {
  const d = new Date();
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  return q.get('SELECT COALESCE(SUM(tokens_in + tokens_out), 0) AS t FROM usage_logs WHERE provider = ? AND created_at >= ? AND ok = 1', providerId, start)?.t || 0;
}

export interface Limits { userPerDay: number; guestPerDay: number; ipPerDay: number }
export const DEFAULT_LIMITS: Limits = { userPerDay: 60, guestPerDay: 15, ipPerDay: 300 };

/** 用户自己的模型（只在后台允许时生效） */
export function userModel(user?: User): (ProviderCfg & { model: string; visionModel?: string; cnAllowed: boolean }) | undefined {
  if (!user || user.is_guest || !getSetting('allowUserModels', true)) return undefined;
  const r = q.get('SELECT * FROM user_models WHERE user_id = ? AND enabled = 1', user.id);
  if (!r || !r.model) return undefined;
  if (config.region === 'cn' && !PROVIDER_PRESETS.find((x) => x.key === r.preset)?.cnAllowed) return undefined; // 大陆版只用已备案模型
  return { id: `user:${user.id}`, name: `我的模型（${r.name}）`, kind: r.kind, baseUrl: r.base_url || '', apiKey: r.api_key_enc ? decrypt(r.api_key_enc) : '', model: r.model, visionModel: r.vision_model || undefined, cnAllowed: !!PROVIDER_PRESETS.find((x) => x.key === r.preset)?.cnAllowed };
}

export function checkQuota(user: User | undefined, ip: string) {
  // 使用自己 Key 的用户不占用站点次数
  if (userModel(user)) return;
  const lim = getSetting<Limits>('limits', DEFAULT_LIMITS);
  const dayStart = now() - 24 * 3600 * 1000;
  if (user) {
    // 只统计成功的调用：模型失败自动切换产生的失败记录不占用用户次数
    const n = q.get("SELECT COUNT(*) AS n FROM usage_logs WHERE user_id = ? AND created_at >= ? AND ok = 1 AND task != 'util.translate'", user.id, dayStart)?.n || 0;
    const cap = user.is_guest ? lim.guestPerDay : lim.userPerDay;
    if (user.role !== 'admin' && n >= cap) throw new HttpError(429, user.is_guest ? `游客每天可使用 AI ${cap} 次，注册账号可获得更多次数` : `今日 AI 使用次数已达上限（${cap} 次），明天再来吧`, 'quota');
  }
  const ni = q.get('SELECT COUNT(*) AS n FROM usage_logs WHERE ip = ? AND created_at >= ?', ip, dayStart)?.n || 0;
  if (ni >= lim.ipPerDay && user?.role !== 'admin') throw new HttpError(429, '当前网络请求过于频繁，请稍后再试', 'quota');
}

export interface RunOptions {
  task: string; lang: string; context: unknown; knowledgeTerms?: string[];
  messages: ChatMessage[]; images?: ChatImage[];
  user?: User; ip: string; onDelta?: (t: string) => void; signal?: AbortSignal;
}
export interface RunResult { text: string; provider: string; model: string; promptVersion: number; tokensIn: number; tokensOut: number }

export async function runAI(o: RunOptions): Promise<RunResult> {
  const tier = tierOf(o.task);
  const route = getRoute(tier);
  const knowledge = o.knowledgeTerms ? retrieve(o.knowledgeTerms) : [];
  const { system, version } = buildSystem(o.task, o.lang, o.context, knowledge);
  const messages = o.messages.map((m, i) => (i === o.messages.length - 1 && o.images?.length ? { ...m, images: o.images } : m));
  const chain = [...route.chain];
  if (getSetting('fallbackToTemplate', true) && !chain.some((c) => c.providerId === 'prov_mock')) chain.push({ providerId: 'prov_mock', model: 'template-v1' });
  const errors: string[] = [];
  // 个人模型排在最前；看图任务只在设置了看图模型时使用
  const mine = userModel(o.user);
  const personal = mine && (tier !== 'vision' ? mine.model : mine.visionModel);
  if (mine && personal) chain.unshift({ providerId: mine.id, model: personal });
  for (const item of chain) {
    const p = item.providerId === mine?.id ? { ...mine, monthlyLimit: undefined } : loadProvider(item.providerId);
    if (!p) { errors.push(`${item.providerId} 未启用`); continue; }
    if (config.region === 'cn' && !p.cnAllowed) { errors.push(`${p.name} 不可用于大陆版`); continue; }
    if (p.monthlyLimit && monthTokens(p.id) >= p.monthlyLimit) { errors.push(`${p.name} 已达本月预算`); continue; }
    const t0 = now();
    let text = '';
    let started = false;
    try {
      const gen = streamChat(p, { model: item.model, system, messages, temperature: route.temperature, maxTokens: route.maxTokens, signal: o.signal });
      let r = await gen.next();
      while (!r.done) {
        started = true;
        text += r.value;
        o.onDelta?.(r.value);
        r = await gen.next();
      }
      const usage = r.value;
      q.run('INSERT INTO usage_logs(user_id, ip, task, provider, model, tokens_in, tokens_out, ok, latency_ms, created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
        o.user?.id ?? null, o.ip, o.task, p.id, item.model, usage.tokensIn, usage.tokensOut, 1, now() - t0, now());
      return { text, provider: p.name, model: item.model, promptVersion: version, tokensIn: usage.tokensIn, tokensOut: usage.tokensOut };
    } catch (e) {
      const msg = (e as Error).message;
      q.run('INSERT INTO usage_logs(user_id, ip, task, provider, model, tokens_in, tokens_out, ok, error, latency_ms, created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
        o.user?.id ?? null, o.ip, o.task, p.id, item.model, 0, 0, 0, msg.slice(0, 300), now() - t0, now());
      if (o.signal?.aborted) throw e;
      if (started) throw new HttpError(502, '模型输出中断，请重试');
      errors.push(`${p.name}/${item.model}：${msg}`);
    }
  }
  throw new HttpError(503, `暂时无法连接 AI 模型（${errors.join('；')}）`);
}

/** 从模型输出中提取 JSON（用于看图识别） */
export function extractJson(text: string): any {
  const m = /\{[\s\S]*\}/.exec(text.replace(/```json|```/g, ''));
  if (!m) throw new HttpError(502, '模型未返回有效的识别结果');
  try { return JSON.parse(m[0]); } catch { throw new HttpError(502, '模型返回的识别结果格式有误'); }
}
