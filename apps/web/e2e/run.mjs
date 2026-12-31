// 端到端测试：用无头 Chrome 走一遍主要流程，收集控制台错误并截图
// 用法：先启动服务（默认 http://localhost:8790），再运行 node apps/web/e2e/run.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://localhost:8790';
const OUT = process.env.SHOTS || '/tmp/yj-shots';
fs.mkdirSync(OUT, { recursive: true });
const errors = [];
const fails = [];
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

async function newPage(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'zh-CN', permissions: ['camera'] });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console ${m.text()}`); });
  page.on('dialog', (d) => d.accept());
  return page;
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
async function step(name, fn) {
  try { await fn(); console.log('✓', name); } catch (e) { fails.push(`${name}: ${e.message.split('\n')[0]}`); console.log('✗', name, e.message.split('\n')[0]); }
}

const page = await newPage(1280, 860);
await page.goto(BASE + '/#/');
await page.waitForSelector('text=全部功能');

await step('注册管理员', async () => {
  await page.goto(BASE + '/#/me');
  await page.fill('input[type=email]', 'admin@example.com');
  await page.fill('input[type=password]', 'password123');
  await page.click('form button.primary');
  await page.waitForSelector('text=进入管理后台');
});

await step('创建档案', async () => {
  await page.goto(BASE + '/#/profiles?new=1');
  await page.fill('form input[maxlength="30"]', '张明');
  await page.fill('input[type=date]', '1990-01-01');
  await page.fill('input[type=time]', '12:00');
  await page.fill('input[list=cities]', '香港');
  await page.click('text=创建档案 >> nth=-1');
  await page.waitForSelector('.chart', { timeout: 10000 });
  await shot(page, '01-bazi');
});

await step('命盘内容与追问', async () => {
  const txt = await page.textContent('.chart');
  if (!txt.includes('己') || !txt.includes('甲')) throw new Error('命盘干支缺失');
  for (const sel of ['.persona-item', '.liuqin .panel', '.health-cell', '.dy-phase']) await page.waitForSelector(sel);
  if ((await page.locator('.liuqin .panel').count()) !== 4) throw new Error('六亲应为 4 项');
  for (const sel of ['.insight .good-list li', '.insight .bad-list li', '.insight .derive li', '.insight .plan']) await page.waitForSelector(sel);
  await page.locator('.insight .plan .ask').first().click();
  await page.waitForSelector('.drawer .suggest button:has-text("这个方案具体怎么一步步执行")');
  await page.click('.drawer .suggest button >> nth=0');
  await page.waitForSelector('.drawer .msg.assistant:has-text("可以按下面的步骤执行")', { timeout: 15000 });
  await shot(page, '02b-plan-ask');
  await page.keyboard.press('Escape');
  await page.click('h3:has-text("喜用神") .ask');
  await page.waitForSelector('.drawer');
  await page.click('.drawer .suggest button >> nth=0');
  await page.waitForSelector('.drawer .msg.assistant button:has-text("收藏为批注")', { timeout: 15000 });
  await shot(page, '02-ask');
  await page.click('.drawer .msg.assistant button:has-text("收藏为批注")');
  await page.waitForSelector('text=已收藏为批注');
  await page.keyboard.press('Escape');
});

await step('生成命书', async () => {
  await page.click('section:has(h2:has-text("综合命书")) button.primary');
  await page.waitForSelector('section:has(h2:has-text("综合命书")) .reading h2', { timeout: 15000 });
  await page.waitForSelector('section:has(h2:has-text("综合命书")) >> text=这份解读有帮助吗', { timeout: 15000 });
});

await step('趋吉避凶要点、出生时间校验、过往事件推定时辰', async () => {
  await page.waitForSelector('section.remedy h3:has-text("较顺的月份")');
  const rt = await page.textContent('section.remedy');
  if (!/贵人生肖/.test(rt) || !/～/.test(rt)) throw new Error('趋吉避凶要点缺少日期或贵人');
  await page.waitForSelector('section:has(h2:has-text("出生时间校验"))');
  const bc = await page.textContent('section:has(h2:has-text("出生时间校验"))');
  if (!bc.includes('真太阳时')) throw new Error('未说明真太阳时换算');
  await page.click('button:has-text("用过往事件校验出生时辰")');
  const sec = page.locator('section:has(h2:has-text("出生时间校验"))');
  const years = sec.locator('input[type=number]');
  await years.nth(0).fill('2015'); await years.nth(1).fill('2012'); await years.nth(2).fill('2019');
  await sec.locator('button:has-text("开始校验")').click();
  await sec.locator('table tbody tr').first().waitFor({ timeout: 10000 });
  if ((await sec.locator('table tbody tr').count()) < 5) throw new Error('候选时辰过少');
  await shot(page, '02c-precision');
});

await step('第二份档案（女）', async () => {
  await page.goto(BASE + '/#/profiles?new=1');
  await page.fill('form input[maxlength="30"]', '李华');
  await page.selectOption('form select >> nth=0', '伴侣');
  await page.click('form .seg button:has-text("女")');
  await page.click('form .seg button:has-text("农历")');
  await page.fill('form input[type=number] >> nth=0', '1992');
  await page.fill('form input[type=number] >> nth=1', '5');
  await page.fill('form input[type=number] >> nth=2', '20');
  await page.fill('input[type=time]', '08:30');
  await page.check('text=我已获得对方同意保存其出生信息');
  await page.click('text=创建档案 >> nth=-1');
  await page.waitForSelector('.chart');
});

await step('第三份档案（出生时间选时段）', async () => {
  await page.goto(BASE + '/#/profiles?new=1');
  await page.fill('form input[maxlength="30"]', '陈亮');
  await page.selectOption('form select >> nth=0', '亲友');
  await page.fill('input[type=date]', '1995-07-15');
  await page.click('form .seg button:has-text("选择时段")');
  await page.selectOption('form select:has(option:has-text("午时"))', { label: '午时（11:00–13:00，中午）' });
  await page.check('text=我已获得对方同意保存其出生信息');
  await page.click('text=创建档案 >> nth=-1');
  await page.waitForSelector('.chart');
  await page.waitForSelector('text=按时段排盘');
  const hour = await page.locator('.chart [role=cell].bigcell').nth(7).textContent();
  if (!hour.includes('午')) throw new Error('时支不是午：' + hour);
});

await step('六爻摇卦', async () => {
  await page.goto(BASE + '/#/divine');
  await page.fill('textarea', '明年换工作是否顺利');
  await page.selectOption('select', '事业');
  for (let i = 0; i < 6; i++) { await page.click('button.primary:has-text("摇卦")'); await page.waitForTimeout(700); }
  await page.click('button:has-text("排卦")');
  await page.waitForSelector('.yao-table', { timeout: 10000 });
  await page.waitForSelector('.judge-list li');
  await page.waitForSelector('text=应期参考');
  const jt = await page.textContent('body');
  if (!jt.includes('最近对应日期') && !jt.includes('难以确定')) throw new Error('应期未落到具体日期');
  await page.waitForSelector('.insight .plan');
  await page.click('button:has-text("生成解读")');
  await page.waitForSelector('.reading h2', { timeout: 15000 });
  await shot(page, '03-liuyao');
});

await step('梅花易数', async () => {
  await page.goto(BASE + '/#/divine');
  await page.click('button[role=tab]:has-text("梅花易数")');
  await page.click('button:has-text("数字起卦")');
  await page.fill('input[type=number] >> nth=0', '3');
  await page.fill('input[type=number] >> nth=1', '5');
  await page.click('button.primary:has-text("起卦")');
  await page.waitForSelector('text=体用');
  await page.waitForSelector('text=万物类象');
  await page.waitForSelector('.insight .derive li');
});

await step('黄历与择日', async () => {
  await page.goto(BASE + '/#/almanac');
  await page.waitForSelector('.cal button');
  await page.waitForSelector('text=值日星宿');
  await page.waitForSelector('text=吉神方位');
  await page.click('button:has-text("查找未来 90 天吉日")');
  await page.waitForSelector('text=理由', { timeout: 10000 });
  await shot(page, '04-almanac');
});

await step('合婚', async () => {
  await page.goto(BASE + '/#/hehun');
  await page.selectOption('select >> nth=0', { index: 1 });
  await page.selectOption('select >> nth=1', { index: 1 });
  await page.click('button:has-text("开始配对")');
  await page.waitForSelector('text=婚恋神煞', { timeout: 10000 });
  await page.waitForSelector('text=相处吉凶');
  for (const k of ['年命纳音', '命卦相配', '大运同步', '依据']) await page.waitForSelector(`text=${k}`);
});

await step('合作配对（不限性别）', async () => {
  await page.goto(BASE + '/#/hehun');
  await page.click('button:has-text("合作配对")');
  await page.selectOption('select >> nth=0', { index: 1 });
  await page.selectOption('select >> nth=1', { index: 1 });
  await page.click('button:has-text("开始配对")');
  await page.waitForSelector('text=贵人互助', { timeout: 10000 });
});

await step('紫微斗数', async () => {
  await page.goto(BASE + '/#/ziwei');
  await page.waitForSelector('.zw-board', { timeout: 10000 });
  const n = await page.locator('.zw-cell').count();
  if (n !== 12) throw new Error(`宫数 ${n}`);
  const mains = await page.locator('.zw-main span:not(.muted)').count();
  if (mains !== 14) throw new Error(`主星数 ${mains}`);
  await page.waitForSelector('.zw-detail');
  await page.locator('.zw-cell').nth(3).click({ position: { x: 8, y: 30 } });
  if ((await page.locator('.zw-cell.sf').count()) !== 4) throw new Error('三方四正应为 4 宫');
  await page.waitForSelector('text=大限四化');
  await page.waitForSelector('.insight .plan');
  await page.click('.zw-cell.ming .ask');
  await page.waitForSelector('.drawer');
  await page.keyboard.press('Escape');
  await page.click('button:has-text("生成解读")');
  await page.waitForSelector('.reading h2', { timeout: 15000 });
  await shot(page, '13-ziwei');
});

await step('大白话：提问面板先给解释，词典可搜索', async () => {
  await page.goto(BASE + '/#/bazi');
  await page.waitForSelector('.chart .ask');
  await page.click('.chart .ask >> nth=0');
  await page.waitForSelector('.drawer .plain-card:has-text("年柱") >> text=该怎么做');
  await page.keyboard.press('Escape');
  await page.goto(BASE + '/#/xuetang/plain');
  await page.fill('.page-body input', '黄泉');
  await page.click('.plain-chips button >> text=/^黄泉$/');
  await page.waitForSelector('.plain-card >> text=好坏怎么看');
});

await step('专题报告与分享图', async () => {
  await page.goto(BASE + '/#/bazi');
  await page.waitForSelector('.chart');
  await page.click('.seg button:has-text("健康养生")');
  await page.click('section:has(h2:has-text("健康养生专题")) button.primary');
  await page.waitForSelector('section:has(h2:has-text("健康养生专题")) >> text=未来十年', { timeout: 15000 });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.click('button:has-text("生成分享图")')]);
  const f = await dl.path();
  if (!f || fs.statSync(f).size < 5000) throw new Error('分享图为空');
  fs.copyFileSync(f, `${OUT}/14-share.png`);
});

await step('易学学堂', async () => {
  await page.goto(BASE + '/#/xuetang');
  await page.waitForSelector('.hex-tile');
  if ((await page.locator('.hex-tile').count()) !== 64) throw new Error('不足 64 卦');
  await page.click('.hex-tile >> nth=0');
  await page.waitForSelector('text=元亨利贞');
  await page.click('button:has-text("下一卦")');
  await page.waitForSelector('text=坤为地');
});

await step('历法工具：农历转公历、节气表', async () => {
  await page.goto(BASE + '/#/almanac');
  await page.click('button:has-text("农历转公历")');
  const sec = page.locator('section:has(h3:has-text("公历农历转换"))');
  await sec.locator('input[type=number] >> nth=0').fill('2024');
  await sec.locator('input[type=number] >> nth=1').fill('8');
  await sec.locator('input[type=number] >> nth=2').fill('15');
  await sec.locator('button:has-text("转换")').click();
  await sec.locator('text=2024-09-17').waitFor();
  await page.waitForSelector('text=立春');
});

await step('修改密码', async () => {
  await page.goto(BASE + '/#/me');
  await page.fill('input[autocomplete="current-password"]', 'password123');
  await page.fill('input[autocomplete="new-password"]', 'password456');
  await page.click('button:has-text("修改密码")');
  await page.waitForSelector('text=密码已修改');
});

await step('起名', async () => {
  await page.goto(BASE + '/#/naming');
  await page.fill('input[maxlength="4"]', '张');
  await page.waitForSelector('.char-peek:has-text("11画")'); // 姓的康熙笔画：張 11
  await page.selectOption('select >> nth=0', { index: 1 });
  await page.click('button:has-text("生成名字")');
  await page.waitForSelector('text=加入对比', { timeout: 15000 });
  await page.check('text=加入对比 >> nth=0');
  await page.check('text=加入对比 >> nth=1');
  await page.waitForSelector('text=并排对比');
  await shot(page, '05-naming');
});

await step('姓名测评与改名：姓名分开、复姓、81 数理、谐音提醒', async () => {
  await page.goto(BASE + '/#/naming');
  await page.click('button:has-text("姓名测评")');
  await page.fill('input[placeholder="如：张、欧阳"]', '欧阳子涵'); // 只填姓栏时自动拆分复姓
  if ((await page.inputValue('input[placeholder="如：子涵"]')) !== '子涵') throw new Error('复姓未自动拆分');
  await page.click('button.primary:has-text("测评")');
  await page.waitForSelector('.name-report');
  const tx = await page.textContent('.name-report');
  for (const k of ['复姓', '天格', '32', '宝马金鞍', '人格', '三才', '康熙笔画', '歐']) if (!tx.includes(k)) throw new Error('测评缺少：' + k);
  await shot(page, '05b-name-eval');
  await page.fill('input[placeholder="如：张、欧阳"]', '杨');
  await page.fill('input[placeholder="如：子涵"]', '伟');
  await page.click('button.primary:has-text("测评")');
  await page.waitForSelector('.name-notes li.bad:has-text("阳痿")');
  await page.click('button:has-text("改名")');
  await page.fill('label:has-text("现在的名字") input', '张伟');
  await page.selectOption('select >> nth=0', { index: 1 });
  await page.click('button:has-text("测评现名并推荐新名")');
  await page.waitForSelector('h3:has-text("现名测评")', { timeout: 15000 });
  await page.waitForSelector('.grid2 .chip');
});

await step('罗盘：读数、空亡、拖动、向在上、放大', async () => {
  await page.goto(BASE + '/#/fengshui');
  await page.waitForSelector('.lp-dial');
  await page.fill('.lp-side input[type=number]', '201');
  await page.waitForSelector('.lp-warn:has-text("大空亡")');
  await page.fill('.lp-side input[type=number]', '185');
  await page.waitForSelector('.lp-text:has-text("子山午向兼癸丁")');
  const box = await page.locator('.lp-dial').boundingBox();
  await page.mouse.click(box.x + box.width * 0.85, box.y + box.height / 2 + 18);
  await page.waitForSelector('.lp-text:has-text("酉山卯向")');
  await page.click('.lp-fine button:has-text("+0.1°")');
  await page.click('button:has-text("向在上")');
  await page.click('button:has-text("放大盘面")');
  await page.click('button:has-text("缩小盘面")');
  await page.click('button:has-text("北在上")');
  await shot(page, '15-luopan');
});

await step('风水罗盘页：二十四山、八宅、玄空飞星、八卦', async () => {
  await page.goto(BASE + '/#/luopan');
  await page.waitForSelector('.compass-sum');
  await page.fill('.lp-side input[type=number]', '180');
  await page.waitForSelector('.cs-title:has-text("子山午向")');
  await page.waitForSelector('text=坎宅');
  if ((await page.locator('.cmp-grid > div').count()) !== 9) throw new Error('八宅九宫');
  await page.click('button[role=tab]:has-text("玄空飞星")');
  await page.waitForSelector('.cmp-grid .stars');
  await page.locator('.cmp-grid > div').nth(1).click();
  await page.click('button[role=tab]:has-text("二十四山")');
  if ((await page.locator('.shan-table tbody tr').count()) !== 24) throw new Error('应有二十四山');
  await page.click('.shan-table tbody tr:has-text("卯")');
  await page.waitForSelector('.cs-title:has-text("酉山卯向")');
  await page.click('button[role=tab]:has-text("八卦")');
  await page.waitForSelector('text=宫内三山');
  await page.selectOption('.field:has-text("宅主") select', { index: 1 });
  await page.waitForSelector('.compass-sum .chip:has-text("命")');
  await shot(page, '16-compass');
  // 实景罗盘：全屏摄像头 + 刻度带；桌面没有方向传感器，进入手动对准
  await page.click('.lp-ar-btn');
  await page.waitForFunction(() => { const v = document.querySelector('.arc video'); return v && v.readyState >= 2; }, null, { timeout: 8000 });
  await page.waitForSelector('.arc-status:has-text("手动对准")', { timeout: 5000 });
  await page.click('.arc-fine button:has-text("+15°")');
  await page.waitForSelector('.arc-big:has-text("乙")');
  await page.click('.arc-fine button:has-text("-15°")');
  await shot(page, '16b-ar-compass');
  await page.click('.arc button:has-text("用作向首")');
  await page.waitForSelector('.arc', { state: 'detached' });
  await page.click('button:has-text("用此坐向做完整风水分析")');
  await page.waitForSelector('.lp-text:has-text("酉山卯向")');
});

await step('前台模型设置与整盘提问', async () => {
  await page.goto(BASE + '/#/me?model');
  await page.waitForSelector('#model');
  await page.waitForSelector('#model select');
  await page.goto(BASE + '/#/bazi');
  await page.click('button:has-text("就这张命盘自由提问")');
  await page.waitForSelector('.drawer .suggest button:has-text("我今年最需要注意什么")');
  await page.click('.drawer .suggest button >> nth=0');
  await page.waitForSelector('.drawer .msg.assistant:has-text("最需要优先处理的")', { timeout: 15000 });
  await page.keyboard.press('Escape');
});

await step('奇门遁甲与大六壬', async () => {
  await page.goto(BASE + '/#/shishi');
  await page.fill('textarea', '这周和客户谈合作');
  await page.selectOption('select', '谈判');
  await page.click('button:has-text("起奇门局")');
  await page.waitForSelector('.qm-grid', { timeout: 10000 });
  if ((await page.locator('.qm-cell').count()) !== 9) throw new Error('奇门九宫');
  await page.waitForSelector('.insight .derive li');
  await shot(page, '17-qimen');
  await page.goto(BASE + '/#/shishi');
  await page.click('button[role=tab]:has-text("大六壬")');
  await page.click('button:has-text("起六壬课")');
  await page.waitForSelector('.lr-ke', { timeout: 10000 });
  if ((await page.locator('.lr-k').count()) !== 4) throw new Error('四课');
  await page.waitForSelector('text=三传');
  await shot(page, '18-liuren');
});

await step('起名：公司店铺、英文名', async () => {
  await page.goto(BASE + '/#/naming');
  await page.click('button:has-text("公司 / 店铺起名")');
  await page.selectOption('select >> nth=0', '餐饮');
  await page.click('button:has-text("生成字号")');
  await page.waitForSelector('td:has-text("有限公司")', { timeout: 10000 });
  await page.click('button:has-text("英文名")');
  await page.fill('input[placeholder="xin yi"]', 'xin yi');
  await page.click('button:has-text("推荐英文名")');
  await page.waitForSelector('text=词源与含义');
});

await step('替卦、紫微庙旺、日历导出', async () => {
  await page.goto(BASE + '/#/luopan');
  await page.fill('.lp-side input[type=number]', '186');
  await page.click('button[role=tab]:has-text("玄空飞星")');
  await page.waitForSelector('.chip:has-text("替卦盘")');
  await page.click('.seg button:has-text("下卦")');
  await page.waitForSelector('.chip:has-text("下卦盘")');
  await page.goto(BASE + '/#/ziwei');
  await page.waitForSelector('.zw-main .bright');
  await page.waitForSelector('.zw-flow');
  await page.goto(BASE + '/#/almanac');
  await page.waitForSelector('.cal button');
  const dl = page.waitForEvent('download', { timeout: 10000 });
  await page.click('button:has-text("导出到日历")');
  const f = await dl;
  if (!f.suggestedFilename().endsWith('.ics')) throw new Error('未导出 ics');
});

await step('未登录也能设置模型', async () => {
  const g = await newPage(1200, 900);
  await g.goto(BASE + '/#/me?model');
  await g.waitForSelector('#model select');
  await g.waitForSelector('#model >> text=未登录也可以设置');
  await g.selectOption('#model select >> nth=0', 'custom');
  await g.fill('#model input[placeholder*="https"]', 'http://127.0.0.1:9/v1');
  await g.fill('#model input[type=password]', 'sk-test-guest');
  await g.click('#model button:has-text("保存")');
  await g.waitForSelector('#model >> text=已保存');
  await g.waitForSelector('#model input[type=password][placeholder*="****"]');
  await g.close();
});

await step('风水', async () => {
  await page.goto(BASE + '/#/fengshui');
  await page.fill('.lp-side input[type=number]', '180');
  await page.click('button:has-text("添加房间")');
  await page.fill('input[aria-label="房间名"]', '主卧');
  await page.selectOption('select[aria-label="方位"]', '坎');
  await page.selectOption('select >> nth=-1', { index: 1 });
  await page.click('button:has-text("开始分析")');
  await page.waitForSelector('.luoshu', { timeout: 10000 });
  if ((await page.locator('.fs-cell').count()) !== 9) throw new Error('方位建议应为 9 宫');
  await page.waitForSelector('.insight .derive li');
  await shot(page, '06-fengshui');
});

await step('手相（拍照识别 + 核对）', async () => {
  await page.goto(BASE + '/#/xiang');
  await page.check('text=我同意上传');
  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000010000000100806000000', 'hex');
  const img = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  void png;
  await page.setInputFiles('input[type=file]', { name: 'palm.png', mimeType: 'image/png', buffer: img });
  await page.waitForSelector('text=识别把握', { timeout: 15000 });
  await page.click('button.primary:has-text("生成解读")');
  await page.waitForSelector('text=手相分析');
  await shot(page, '07-xiang');
});

await step('记录与批注', async () => {
  await page.goto(BASE + '/#/records');
  await page.waitForSelector('table.plain a');
  await page.click('button:has-text("我的批注")');
  await page.waitForSelector('.reading');
});

await step('后台：品牌与模型供应商', async () => {
  await page.goto(BASE + '/#/admin');
  await page.waitForSelector('text=添加模型供应商');
  await page.click('button[role=tab]:has-text("品牌")');
  await page.fill('input[maxlength="20"]', '易道');
  await page.click('button.primary:has-text("保存")');
  await page.waitForSelector('text=已保存');
  await page.waitForSelector('.brand-name:has-text("易道")');
  await page.click('button[role=tab]:has-text("任务分配")');
  await page.waitForSelector('text=主模型');
  await page.click('button[role=tab]:has-text("数据统计")');
  await page.waitForSelector('text=近 30 天 AI 调用');
  await page.click('button[role=tab]:has-text("用户")');
  await page.waitForSelector('button:has-text("重置密码")');
  await page.click('button[role=tab]:has-text("安全日志")');
  await page.waitForSelector('text=危机信号');
  await shot(page, '08-admin');
});

await step('典籍书房：结果跳原文、阅读、搜索、原文问 AI', async () => {
  // 八字结果里的「典」书签 → 阅读页高亮段落
  await page.goto(BASE + '/#/bazi');
  await page.waitForSelector('.insight');
  await page.waitForSelector('.insight .book-ref', { timeout: 15000 });
  await shot(page, 'books-insight-refs');
  await page.click('.insight .book-ref >> nth=0');
  await page.waitForSelector('.reader p.hit');
  await shot(page, 'books-reader-hit');
  // 段落上问 AI
  await page.click('.reader p.hit .ask');
  await page.waitForSelector('.drawer');
  await page.click('.drawer .suggest button >> nth=0');
  await page.waitForFunction(() => document.querySelectorAll('.drawer .msg.assistant .reading p').length > 0, null, { timeout: 15000 });
  await shot(page, 'books-ask');
  await page.keyboard.press('Escape');
  // 书房、搜索、目录
  await page.goto(BASE + '/#/books');
  await page.waitForSelector('.spine');
  await page.fill('.book-search input', '天乙贵人');
  await page.click('.book-search button');
  await page.waitForSelector('.hit-list li');
  await shot(page, 'books-shelf-search');
  await page.click('.spine >> text=周易');
  await page.waitForSelector('.toc li');
  // 六爻结果 → 《周易》本卦原文
  await page.goto(BASE + '/#/books/zhouyi/1?p=1&t=' + encodeURIComponent('潜龙'));
  await page.waitForSelector('.reader p.hit mark');
});

await step('号码吉凶：手机号、车牌、按八字选号', async () => {
  await page.goto(BASE + '/#/haoma');
  await page.waitForSelector('input[inputmode=tel]');
  await page.fill('input[inputmode=tel]', '138 1368 6831');
  await page.click('button.primary:has-text("测算")');
  await page.waitForSelector('.num-pair');
  await page.waitForSelector('.insight');
  await shot(page, 'haoma-result');
  await page.goto(BASE + '/#/haoma');
  await page.click('button:has-text("按八字选号")');
  await page.fill('textarea', '13800138000 13912345678 15013686831');
  await page.click('button:has-text("比较并推荐")');
  await page.waitForSelector('.tail-item');
  await shot(page, 'haoma-pick');
});

await step('阴宅风水：坐向、水口、形峦 → 推演与方案', async () => {
  await page.goto(BASE + '/#/yinzhai');
  await page.waitForSelector('.yin-form-row');
  await page.selectOption('label:has-text("水口") select', '乙');
  await page.selectOption('label:has-text("来水方") select', '戌');
  await page.click('.yin-form-row >> nth=2 >> button:has-text("是")');
  await page.click('.yin-form-row >> nth=7 >> button:has-text("否")');
  await page.click('button.primary:has-text("开始分析")');
  await page.waitForSelector('.ring-grid');
  await page.waitForSelector('.insight');
  await shot(page, 'yinzhai-result');
  await page.goto(BASE + '/#/fengshui');
  await page.waitForSelector('text=阳宅风水');
});

await step('阴宅实景照片：实景罗盘按方位拍、识别、结果照片墙', async () => {
  await page.goto(BASE + '/#/yinzhai');
  await page.waitForSelector('.yin-photo');
  await page.locator('.yin-photo').first().locator('button:has-text("实景拍摄")').click();
  await page.waitForFunction(() => { const v = document.querySelector('.arc video'); return v && v.readyState >= 2; }, null, { timeout: 8000 });
  await page.click('.arc-shutter');
  await page.waitForSelector('.arc-review img');
  await page.click('.arc-review button:has-text("使用这张")');
  await page.waitForSelector('.yin-photo.has figcaption:has-text("前方（向首）")');
  await page.locator('.yin-photo').nth(5).locator('button:has-text("实景拍摄")').click(); // 水口
  await page.waitForFunction(() => { const v = document.querySelector('.arc video'); return v && v.readyState >= 2; }, null, { timeout: 8000 });
  for (let i = 0; i < 5; i++) await page.click('.arc-fine button:has-text("-15°")');
  await page.click('.arc-shutter');
  await page.click('.arc-review button:has-text("使用这张")');
  await page.click('button:has-text("识别这 2 张照片")');
  await page.waitForSelector('.yin-vision', { timeout: 15000 });
  await page.click('button:has-text("开始分析")');
  await page.waitForSelector('.ring-grid', { timeout: 10000 }); // 已进入结果页（水口照片定了局）
  await page.waitForSelector('h3:text-is("实景照片")');
  if ((await page.locator('.yin-photo.has img').count()) !== 2) throw new Error('结果页应有 2 张照片');
  const rt = await page.textContent('body');
  if (!rt.includes('水局')) throw new Error('水口照片（乙方）应定为水局');
  await shot(page, '22-yinzhai-photos');
});

await step('大白话总结：每种结果都直接显示，手机宽度不溢出', async () => {
  // 历史记录：从「记录」页取每一类的第一条
  await page.goto(BASE + '/#/records');
  await page.waitForSelector('table.plain a');
  const rows = await page.$$eval('table.plain tr', (trs) => trs.map((tr) => [tr.querySelector('.chip').textContent, tr.querySelector('a').getAttribute('href').slice(1)]));
  const list = [['八字', '/bazi'], ['紫微', '/ziwei'], ['罗盘', '/luopan'], ...new Map(rows.reverse())];
  const kinds = new Set(rows.map((r) => r[0]));
  if (kinds.size < 10) throw new Error(`记录种类不全：${[...kinds].join('、')}`);
  for (const [kind, path] of list) {
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto(BASE + '/#/');
    await page.goto(BASE + '/#' + path);
    await page.waitForSelector('.plain-sum .plain-sum-head', { timeout: 10000 }).catch(() => { throw new Error(`${kind} 没有显示大白话总结`); });
    const n = await page.locator('.plain-sum').count();
    if (n !== 1) throw new Error(`${kind} 出现 ${n} 张总结`);
    const text = await page.locator('.plain-sum').innerText();
    if (/undefined|NaN|\[object|null|\{\w+\}/.test(text)) throw new Error(`${kind} 有空值：${text.slice(0, 80)}`);
    if (!text.includes('可以这样做')) throw new Error(`${kind} 缺少做法`);
    await page.locator('.plain-sum').screenshot({ path: `${OUT}/sum-${path.split('/')[1]}-${list.findIndex((l) => l[0] === kind)}.png` });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    const over = await page.evaluate(() => { const b = document.querySelector('.plain-sum').getBoundingClientRect(); const e = document.querySelector('.plain-sum'); return b.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 1; });
    if (over) throw new Error(`${kind} 手机宽度溢出`);
  }
  await page.setViewportSize({ width: 1280, height: 860 });
  // 生词原地展开、分享、继续追问
  await page.goto(BASE + '/#/bazi');
  await page.click('.plain-sum .plain-terms button >> nth=0');
  await page.waitForSelector('.plain-sum .plain-card >> text=好坏怎么看');
  await page.evaluate(() => { window.__shared = ''; navigator.share = async (d) => { window.__shared = d.text; }; });
  await page.click('.plain-sum button:has-text("分享给家人")');
  const shared = await page.evaluate(() => window.__shared);
  if (!shared.includes('可以这样做') || shared.includes('张明') || shared.includes('1990')) throw new Error('分享内容不对');
  await page.click('.plain-sum button:has-text("继续追问")');
  await page.waitForSelector('.drawer');
  await page.keyboard.press('Escape');
});

await step('繁体与英文', async () => {
  await page.goto(BASE + '/#/me');
  await page.click('button:has-text("繁體中文")');
  await page.goto(BASE + '/#/bazi');
  await page.waitForSelector('text=命局分析'.replace('分析', '分析'));
  const t = await page.textContent('body');
  if (!t.includes('喜用神') || !t.includes('專業盤')) throw new Error('繁体未生效');
  await shot(page, '09-hant');
  await page.goto(BASE + '/#/luopan');
  await page.waitForSelector('.compass-sum');
  const lp = await page.textContent('main');
  if (!lp.includes('離') || lp.includes('主平稳')) throw new Error('罗盘页繁体未生效');
  await page.goto(BASE + '/#/me');
  await page.click('button:has-text("English")');
  await page.goto(BASE + '/#/');
  await page.waitForTimeout(800);
  await shot(page, '10-en');
  await page.goto(BASE + '/#/luopan');
  await page.waitForSelector('text=Eight Mansions');
  const en = await page.locator('.plain-sum').innerText();
  if (/[\u4e00-\u9fff]/.test(en)) throw new Error(`英文总结里还有中文：${en.match(/.*[\u4e00-\u9fff].*/)[0].slice(0, 80)}`);
  await page.goto(BASE + '/#/me');
  await page.click('button:has-text("简体中文")');
});

// 手机尺寸
const m = await newPage(390, 844);
await step('手机：首页、命盘、深色模式', async () => {
  await m.goto(BASE + '/#/');
  await m.waitForSelector('.tabbar');
  await shot(m, '11-mobile-home');
  await m.goto(BASE + '/#/me');
  await m.click('button:has-text("深色")');
  await m.goto(BASE + '/#/almanac');
  await m.waitForSelector('.cal button');
  await shot(m, '12-mobile-dark-almanac');
});

await browser.close();
const uniq = [...new Set(errors)].filter((e) => !e.includes('favicon'));
console.log('\n控制台错误：', uniq.length ? '\n' + uniq.join('\n') : '无');
console.log('失败步骤：', fails.length ? '\n' + fails.join('\n') : '无');
process.exit(fails.length || uniq.length ? 1 : 0);
