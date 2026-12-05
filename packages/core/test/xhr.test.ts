// 手机上用 XHR 接收流式输出：用一个基于 node:http 的 XMLHttpRequest 替身验证增量读取、错误和取消
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { xhrTransport, streamChat, setHttpTransport, fetchTransport } from '../src/index';

class FakeXHR {
  readyState = 0; status = 0; responseText = '';
  onreadystatechange: (() => void) | null = null; onprogress: (() => void) | null = null; onload: (() => void) | null = null;
  onerror: (() => void) | null = null; ontimeout: (() => void) | null = null;
  private method = 'GET'; private url = ''; private headers: Record<string, string> = {}; private req?: http.ClientRequest;
  private listeners: Record<string, (() => void)[]> = {};
  open(m: string, u: string) { this.method = m; this.url = u; this.readyState = 1; }
  setRequestHeader(k: string, v: string) { this.headers[k] = v; }
  addEventListener(e: string, f: () => void) { (this.listeners[e] ||= []).push(f); }
  private fire(e: string) { (this.listeners[e] || []).forEach((f) => f()); }
  abort() { this.req?.destroy(); }
  send(body: string | null) {
    this.req = http.request(this.url, { method: this.method, headers: this.headers }, (res) => {
      this.status = res.statusCode || 0; this.readyState = 2; this.onreadystatechange?.();
      res.setEncoding('utf8');
      res.on('data', (c: string) => { this.responseText += c; this.readyState = 3; this.onreadystatechange?.(); this.onprogress?.(); });
      res.on('end', () => { this.readyState = 4; this.onreadystatechange?.(); this.onload?.(); this.fire('loadend'); });
    });
    this.req.on('error', () => { this.readyState = 4; this.onerror?.(); this.fire('loadend'); });
    this.req.end(body ?? undefined);
  }
}

test('XHR 传输：逐段读取模型流式输出，错误状态和断网都能正确报告', async () => {
  (globalThis as any).XMLHttpRequest = FakeXHR;
  const srv = http.createServer((req, res) => {
    if (req.url === '/oa/chat/completions' && req.headers.authorization === 'Bearer k') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const parts = ['甲', '乙', '丙'];
      let i = 0;
      const tick = () => { if (i < parts.length) { res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: parts[i++] } }] })}\n\n`); setTimeout(tick, 15); } else res.end('data: [DONE]\n\n'); };
      tick();
    } else { res.writeHead(401); res.end('{"error":{"message":"bad key"}}'); }
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}/oa`;
  setHttpTransport(xhrTransport);
  try {
    const got: string[] = [];
    for await (const t of streamChat({ id: 'x', name: 'x', kind: 'openai', baseUrl: base, apiKey: 'k' }, { model: 'm', system: 's', messages: [{ role: 'user', content: 'hi' }], temperature: 0.5, maxTokens: 50 })) got.push(t);
    assert.deepEqual(got, ['甲', '乙', '丙']);
    await assert.rejects(async () => { for await (const _ of streamChat({ id: 'x', name: 'x', kind: 'openai', baseUrl: base, apiKey: 'bad' }, { model: 'm', system: 's', messages: [{ role: 'user', content: 'hi' }], temperature: 0.5, maxTokens: 50 })) { /* */ } }, /401|bad key/);
    await assert.rejects(async () => { for await (const _ of streamChat({ id: 'x', name: 'x', kind: 'openai', baseUrl: 'http://127.0.0.1:1/oa', apiKey: 'k' }, { model: 'm', system: 's', messages: [{ role: 'user', content: 'hi' }], temperature: 0.5, maxTokens: 50 })) { /* */ } }, /网络/);
  } finally {
    setHttpTransport(fetchTransport);
    srv.close();
    delete (globalThis as any).XMLHttpRequest;
  }
});
