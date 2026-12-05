// 极简 SMTP 客户端（无第三方依赖）：支持 smtp://（可 STARTTLS）与 smtps://，AUTH LOGIN。
// 配置：SMTP_URL=smtps://用户名:密码@smtp.example.com:465   MAIL_FROM=观易 <no-reply@example.com>
import net from 'node:net';
import tls from 'node:tls';

export const mailConfigured = () => !!process.env.SMTP_URL;

const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64');
const encHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const addrOf = (s: string) => (/<([^>]+)>/.exec(s)?.[1] || s).trim();

export async function sendMail(to: string, subject: string, text: string): Promise<void> {
  const url = new URL(process.env.SMTP_URL || '');
  const secure = url.protocol === 'smtps:';
  const port = Number(url.port || (secure ? 465 : 587));
  const from = process.env.MAIL_FROM || `no-reply@${url.hostname}`;
  let sock: net.Socket | tls.TLSSocket = secure
    ? tls.connect({ host: url.hostname, port, servername: url.hostname })
    : net.connect({ host: url.hostname, port });
  sock.setTimeout(20000, () => sock.destroy(new Error('SMTP 超时')));
  let buf = '';
  let waiter: ((line: string) => void) | null = null;
  const onData = (d: Buffer) => {
    buf += d.toString('utf8');
    // 完整响应：最后一行为「三位数字 + 空格」
    const lines = buf.split('\r\n');
    for (let i = 0; i < lines.length - 1; i++) {
      if (/^\d{3} /.test(lines[i])) { const resp = lines.slice(0, i + 1).join('\n'); buf = lines.slice(i + 1).join('\r\n'); const w = waiter; waiter = null; w?.(resp); return; }
    }
  };
  const read = () => new Promise<string>((res, rej) => { waiter = res; sock.once('error', rej); if (buf) onData(Buffer.alloc(0)); });
  const cmd = async (line: string | null, expect: number) => {
    if (line !== null) sock.write(line + '\r\n');
    const r = await read();
    if (!r.startsWith(String(expect))) throw new Error(`SMTP 错误：${r.slice(0, 200)}`);
    return r;
  };
  sock.on('data', onData);
  await new Promise<void>((res, rej) => { sock.once(secure ? 'secureConnect' : 'connect', () => res()); sock.once('error', rej); });
  await cmd(null, 220);
  let ehlo = await cmd('EHLO guanyi.local', 250);
  if (!secure && /STARTTLS/i.test(ehlo) && process.env.SMTP_STARTTLS !== 'off') {
    await cmd('STARTTLS', 220);
    sock.removeListener('data', onData);
    sock = tls.connect({ socket: sock, servername: url.hostname });
    await new Promise<void>((res, rej) => { sock.once('secureConnect', () => res()); sock.once('error', rej); });
    sock.on('data', onData);
    ehlo = await cmd('EHLO guanyi.local', 250);
  }
  if (url.username) {
    await cmd('AUTH LOGIN', 334);
    await cmd(b64(decodeURIComponent(url.username)), 334);
    await cmd(b64(decodeURIComponent(url.password)), 235);
  }
  await cmd(`MAIL FROM:<${addrOf(from)}>`, 250);
  await cmd(`RCPT TO:<${addrOf(to)}>`, 250);
  await cmd('DATA', 354);
  const body = b64(text).replace(/(.{76})/g, '$1\r\n');
  const msg = [
    `From: ${from.includes('<') ? `${encHeader(from.split('<')[0].trim())} <${addrOf(from)}>` : from}`, `To: <${addrOf(to)}>`, `Subject: ${encHeader(subject)}`,
    `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', body, '.',
  ].join('\r\n');
  await cmd(msg, 250);
  sock.write('QUIT\r\n');
  sock.end();
}
