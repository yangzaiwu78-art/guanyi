// 模型供应商适配器：OpenAI 兼容协议、Anthropic、Google Gemini、离线模板（mock）
// 服务器与手机「本机模式」共用；手机上直接从手机连到模型服务商。
import { mockChat, mockModels } from './mock';

export type ProviderKind = 'openai' | 'anthropic' | 'gemini' | 'mock';
export interface ProviderCfg { id: string; name: string; kind: ProviderKind; baseUrl: string; apiKey: string }
export interface ChatImage { mime: string; data: string /* base64 */ }
export interface ChatMessage { role: 'user' | 'assistant'; content: string; images?: ChatImage[] }
export interface ChatRequest { model: string; system: string; messages: ChatMessage[]; temperature: number; maxTokens: number; signal?: AbortSignal }
export interface ChatUsage { tokensIn: number; tokensOut: number }
export interface ModelInfo { id: string; label?: string; vision?: boolean }

/** 预设供应商（接口地址），后台也可选择「自定义 OpenAI 兼容」 */
export const PROVIDER_PRESETS: { key: string; name: string; kind: ProviderKind; baseUrl: string; cnAllowed: boolean; note?: string }[] = [
  { key: 'openai', name: 'OpenAI', kind: 'openai', baseUrl: 'https://api.openai.com/v1', cnAllowed: false },
  { key: 'anthropic', name: 'Anthropic（Claude）', kind: 'anthropic', baseUrl: 'https://api.anthropic.com', cnAllowed: false },
  { key: 'gemini', name: 'Google Gemini', kind: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com', cnAllowed: false },
  { key: 'deepseek', name: 'DeepSeek', kind: 'openai', baseUrl: 'https://api.deepseek.com/v1', cnAllowed: true },
  { key: 'qwen', name: '阿里百炼（通义千问）', kind: 'openai', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', cnAllowed: true },
  { key: 'qwen-intl', name: '阿里云国际（Qwen）', kind: 'openai', baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', cnAllowed: false },
  { key: 'doubao', name: '火山方舟（豆包）', kind: 'openai', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', cnAllowed: true },
  { key: 'moonshot', name: '月之暗面（Kimi）', kind: 'openai', baseUrl: 'https://api.moonshot.cn/v1', cnAllowed: true },
  { key: 'zhipu', name: '智谱（GLM）', kind: 'openai', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', cnAllowed: true },
  { key: 'openrouter', name: 'OpenRouter', kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', cnAllowed: false },
  { key: 'meta-muse', name: 'Meta Muse（Model API）', kind: 'openai', baseUrl: 'https://api.meta.ai/v1', cnAllowed: false, note: '填 dev.meta.ai 申请的 Model API Key；模型可选 muse-spark-1.3 / muse-wonder-1.0' },
  { key: 'custom', name: '自定义 OpenAI 兼容', kind: 'openai', baseUrl: '', cnAllowed: false, note: '填写兼容 /chat/completions 的接口地址' },
  { key: 'mock', name: '离线模板（无需 Key，用于测试）', kind: 'mock', baseUrl: '', cnAllowed: true },
];

const trimSlash = (s: string) => s.replace(/\/+$/, '');
const estimateTokens = (s: string) => Math.ceil(s.length / 1.6);

// ---------- 网络层（可替换）：Node / 网页用 fetch 流式读取；React Native 用 XMLHttpRequest 增量读取 ----------
export interface HttpResponseLike { ok: boolean; status: number; text(): Promise<string>; chunks(): AsyncIterable<string> }
export type HttpTransport = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<HttpResponseLike>;

export const fetchTransport: HttpTransport = async (url, init) => {
  const res = await fetch(url, init);
  return {
    ok: res.ok, status: res.status,
    text: () => res.text(),
    async *chunks() {
      if (!res.body) { yield await res.text(); return; }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) { const { done, value } = await reader.read(); if (done) break; yield dec.decode(value, { stream: true }); }
    },
  };
};
let transport: HttpTransport = fetchTransport;
/** 替换网络层（手机端传入基于 XMLHttpRequest 的实现） */
export function setHttpTransport(t: HttpTransport) { transport = t; }

/** 读取 SSE 流，逐条返回 data 内容 */
async function* sseData(res: HttpResponseLike): AsyncGenerator<string> {
  let buf = '';
  for await (const chunk of res.chunks()) {
    buf += chunk;
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).replace(/\r$/, '');
      buf = buf.slice(idx + 1);
      if (line.startsWith('data:')) yield line.slice(5).trim();
    }
  }
  if (buf.startsWith('data:')) yield buf.slice(5).trim();
}

async function failIfBad(res: HttpResponseLike, who: string) {
  if (res.ok) return;
  let detail = '';
  try { detail = (await res.text()).slice(0, 300); } catch { /* ignore */ }
  throw new Error(`${who} 返回 ${res.status}：${detail}`);
}
const getJson = async (url: string, headers: Record<string, string>, who: string) => {
  const res = await transport(url, { method: 'GET', headers });
  await failIfBad(res, who);
  return JSON.parse(await res.text());
};

export async function* streamChat(p: ProviderCfg, r: ChatRequest): AsyncGenerator<string, ChatUsage> {
  const inText = r.system + r.messages.map((m) => m.content).join('\n');
  let out = '';
  let usage: ChatUsage | undefined;
  if (p.kind === 'mock') {
    for await (const t of mockChat(r)) { out += t; yield t; }
  } else if (p.kind === 'openai') {
    const messages = [
      { role: 'system', content: r.system },
      ...r.messages.map((m) => (m.images?.length
        ? { role: m.role, content: [{ type: 'text', text: m.content }, ...m.images.map((im) => ({ type: 'image_url', image_url: { url: `data:${im.mime};base64,${im.data}` } }))] }
        : { role: m.role, content: m.content })),
    ];
    const res = await transport(`${trimSlash(p.baseUrl)}/chat/completions`, {
      method: 'POST', signal: r.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.apiKey}` },
      body: JSON.stringify({ model: r.model, messages, temperature: r.temperature, max_tokens: r.maxTokens, stream: true, stream_options: { include_usage: true } }),
    });
    await failIfBad(res, p.name);
    for await (const d of sseData(res)) {
      if (d === '[DONE]') break;
      let j: any; try { j = JSON.parse(d); } catch { continue; }
      const t = j.choices?.[0]?.delta?.content;
      if (t) { out += t; yield t; }
      if (j.usage) usage = { tokensIn: j.usage.prompt_tokens ?? 0, tokensOut: j.usage.completion_tokens ?? 0 };
    }
  } else if (p.kind === 'anthropic') {
    const messages = r.messages.map((m) => ({
      role: m.role,
      content: m.images?.length
        ? [...m.images.map((im) => ({ type: 'image', source: { type: 'base64', media_type: im.mime, data: im.data } })), { type: 'text', text: m.content }]
        : m.content,
    }));
    const res = await transport(`${trimSlash(p.baseUrl || 'https://api.anthropic.com')}/v1/messages`, {
      method: 'POST', signal: r.signal,
      headers: { 'Content-Type': 'application/json', 'x-api-key': p.apiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: r.model, system: r.system, messages, max_tokens: r.maxTokens, temperature: r.temperature, stream: true }),
    });
    await failIfBad(res, p.name);
    let tin = 0, tout = 0;
    for await (const d of sseData(res)) {
      let j: any; try { j = JSON.parse(d); } catch { continue; }
      if (j.type === 'content_block_delta' && j.delta?.type === 'text_delta') { out += j.delta.text; yield j.delta.text; }
      if (j.type === 'message_start') tin = j.message?.usage?.input_tokens ?? 0;
      if (j.type === 'message_delta') tout = j.usage?.output_tokens ?? tout;
      if (j.type === 'error') throw new Error(`${p.name}：${j.error?.message || 'error'}`);
    }
    usage = { tokensIn: tin, tokensOut: tout };
  } else if (p.kind === 'gemini') {
    const contents = r.messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [...(m.images || []).map((im) => ({ inline_data: { mime_type: im.mime, data: im.data } })), { text: m.content }],
    }));
    const model = r.model.replace(/^models\//, '');
    const res = await transport(`${trimSlash(p.baseUrl || 'https://generativelanguage.googleapis.com')}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
      method: 'POST', signal: r.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': p.apiKey },
      body: JSON.stringify({ contents, systemInstruction: { parts: [{ text: r.system }] }, generationConfig: { temperature: r.temperature, maxOutputTokens: r.maxTokens } }),
    });
    await failIfBad(res, p.name);
    for await (const d of sseData(res)) {
      let j: any; try { j = JSON.parse(d); } catch { continue; }
      const parts = j.candidates?.[0]?.content?.parts || [];
      for (const part of parts) if (part.text) { out += part.text; yield part.text; }
      if (j.usageMetadata) usage = { tokensIn: j.usageMetadata.promptTokenCount ?? 0, tokensOut: j.usageMetadata.candidatesTokenCount ?? 0 };
    }
  } else {
    throw new Error('未知供应商类型');
  }
  return usage && (usage.tokensIn || usage.tokensOut) ? usage : { tokensIn: estimateTokens(inText), tokensOut: estimateTokens(out) };
}

/** 拉取模型列表 */
export async function listModels(p: ProviderCfg): Promise<ModelInfo[]> {
  const visionGuess = (id: string) => /(vision|vl|4o|gpt-4\.1|gpt-5|gpt-6|claude|gemini|muse|omni|qwen-vl|doubao.*vision|glm-4v|kimi.*vision)/i.test(id);
  if (p.kind === 'mock') return mockModels();
  if (p.kind === 'openai') {
    const j: any = await getJson(`${trimSlash(p.baseUrl)}/models`, { Authorization: `Bearer ${p.apiKey}` }, p.name);
    return (j.data || []).map((m: any) => ({ id: m.id, vision: visionGuess(m.id) })).sort((a: ModelInfo, b: ModelInfo) => a.id.localeCompare(b.id));
  }
  if (p.kind === 'anthropic') {
    const j: any = await getJson(`${trimSlash(p.baseUrl || 'https://api.anthropic.com')}/v1/models?limit=100`, { 'x-api-key': p.apiKey, 'anthropic-version': '2023-06-01' }, p.name);
    return (j.data || []).map((m: any) => ({ id: m.id, label: m.display_name, vision: true }));
  }
  if (p.kind === 'gemini') {
    const j: any = await getJson(`${trimSlash(p.baseUrl || 'https://generativelanguage.googleapis.com')}/v1beta/models?pageSize=200`, { 'x-goog-api-key': p.apiKey }, p.name);
    return (j.models || [])
      .filter((m: any) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
      .map((m: any) => ({ id: String(m.name).replace(/^models\//, ''), label: m.displayName, vision: true }));
  }
  return [];
}
