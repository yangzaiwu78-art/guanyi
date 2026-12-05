// 出生地：常用城市的经度与时区（用于真太阳时校正）。不在表里的地方可直接输入地名并填写经度。
// 经度取城市中心，精确到 0.01°（1° 约差 4 分钟真太阳时）。
import { toSimplified, toTraditional } from '@yijing/engine';

export interface Place { name: string; lon: number; tz: string; region: string; en?: string }

const CN = 'Asia/Shanghai';
// 名称|经度（东经为正）
const RAW: [string, string, string][] = [
  ['华北', CN, '北京|116.40 天津|117.20 石家庄|114.51 唐山|118.18 保定|115.46 邯郸|114.54 秦皇岛|119.60 张家口|114.89 承德|117.96 廊坊|116.68 沧州|116.84 衡水|115.67 邢台|114.50 太原|112.55 大同|113.30 运城|111.01 长治|113.12 晋中|112.75 临汾|111.52 呼和浩特|111.75 包头|109.84 鄂尔多斯|109.78 赤峰|118.89 通辽|122.24'],
  ['东北', CN, '沈阳|123.43 大连|121.61 鞍山|122.99 抚顺|123.96 丹东|124.35 锦州|121.13 营口|122.24 长春|125.32 吉林|126.55 延吉|129.51 四平|124.35 哈尔滨|126.63 齐齐哈尔|123.92 大庆|125.10 牡丹江|129.63 佳木斯|130.32'],
  ['华东', CN, '上海|121.47 南京|118.80 苏州|120.58 无锡|120.31 常州|119.97 南通|120.89 扬州|119.41 镇江|119.43 徐州|117.28 盐城|120.16 淮安|119.02 连云港|119.22 泰州|119.92 宿迁|118.28 杭州|120.16 宁波|121.55 温州|120.70 绍兴|120.58 嘉兴|120.76 湖州|120.09 金华|119.65 义乌|120.07 台州|121.42 衢州|118.87 丽水|119.92 舟山|122.21 合肥|117.23 芜湖|118.43 蚌埠|117.39 安庆|117.05 马鞍山|118.51 黄山|118.34 阜阳|115.81 福州|119.30 厦门|118.09 泉州|118.68 漳州|117.65 莆田|119.01 三明|117.64 南平|118.18 龙岩|117.02 宁德|119.55 南昌|115.86 九江|116.00 赣州|114.93 上饶|117.94 景德镇|117.18 宜春|114.42 吉安|114.99 济南|117.12 青岛|120.38 烟台|121.45 威海|122.12 潍坊|119.16 淄博|118.05 临沂|118.36 济宁|116.59 泰安|117.09 德州|116.36 聊城|115.99 菏泽|115.48 日照|119.53 枣庄|117.32 东营|118.67 滨州|117.97'],
  ['华中', CN, '郑州|113.63 洛阳|112.45 开封|114.31 南阳|112.53 新乡|113.93 安阳|114.39 商丘|115.66 信阳|114.09 许昌|113.85 周口|114.70 驻马店|114.02 焦作|113.24 平顶山|113.19 武汉|114.30 宜昌|111.29 襄阳|112.12 荆州|112.24 黄石|115.04 十堰|110.80 孝感|113.92 黄冈|114.87 恩施|109.49 长沙|112.94 株洲|113.13 湘潭|112.94 衡阳|112.57 岳阳|113.13 常德|111.70 邵阳|111.47 郴州|113.01 怀化|110.00 张家界|110.48 益阳|112.36 永州|111.61 娄底|112.00'],
  ['华南', CN, '广州|113.26 深圳|114.06 珠海|113.58 佛山|113.12 东莞|113.75 中山|113.39 江门|113.08 惠州|114.42 汕头|116.68 潮州|116.62 揭阳|116.37 梅州|116.12 湛江|110.36 茂名|110.93 肇庆|112.47 清远|113.06 韶关|113.60 阳江|111.98 河源|114.70 汕尾|115.38 云浮|112.04 台山|112.79 开平|112.70 南宁|108.37 桂林|110.29 柳州|109.41 梧州|111.28 北海|109.12 玉林|110.16 钦州|108.65 百色|106.62 海口|110.20 三亚|109.51 儋州|109.58 琼海|110.47 文昌|110.80'],
  ['西南', CN, '成都|104.07 绵阳|104.68 德阳|104.40 乐山|103.77 宜宾|104.64 泸州|105.44 南充|106.11 自贡|104.78 达州|107.47 攀枝花|101.72 西昌|102.26 重庆|106.55 万州|108.41 贵阳|106.63 遵义|106.93 六盘水|104.83 安顺|105.95 毕节|105.29 凯里|107.98 昆明|102.83 大理|100.27 丽江|100.23 曲靖|103.80 玉溪|102.55 红河|103.38 西双版纳|100.80 保山|99.16 拉萨|91.13 日喀则|88.88 林芝|94.36'],
  ['西北', CN, '西安|108.94 宝鸡|107.24 咸阳|108.71 渭南|109.51 汉中|107.02 延安|109.49 榆林|109.73 兰州|103.83 天水|105.72 酒泉|98.49 张掖|100.45 武威|102.64 敦煌|94.66 西宁|101.78 格尔木|94.90 银川|106.23 石嘴山|106.38 乌鲁木齐|87.62 喀什|75.99 伊宁|81.32 克拉玛依|84.89 库尔勒|86.15 阿克苏|80.26 哈密|93.51 吐鲁番|89.19 石河子|86.04'],
  ['港澳', 'Asia/Hong_Kong', '香港|114.17 九龙|114.18 新界|114.11 沙田|114.19 荃湾|114.12 元朗|114.03'],
  ['港澳', 'Asia/Macau', '澳门|113.54 氹仔|113.56'],
  ['台湾', 'Asia/Taipei', '台北|121.56 新北|121.47 桃园|121.30 新竹|120.97 台中|120.68 彰化|120.54 嘉义|120.45 台南|120.21 高雄|120.30 屏东|120.49 宜兰|121.75 花莲|121.60 台东|121.14 基隆|121.74 澎湖|119.58 金门|118.32'],
];
const OVERSEAS: [string, string, number, string][] = [
  // 东南亚
  ['新加坡', 'Singapore', 103.82, 'Asia/Singapore'], ['吉隆坡', 'Kuala Lumpur', 101.69, 'Asia/Kuala_Lumpur'], ['槟城', 'Penang', 100.33, 'Asia/Kuala_Lumpur'], ['怡保', 'Ipoh', 101.08, 'Asia/Kuala_Lumpur'],
  ['新山', 'Johor Bahru', 103.76, 'Asia/Kuala_Lumpur'], ['马六甲', 'Malacca', 102.25, 'Asia/Kuala_Lumpur'], ['古晋', 'Kuching', 110.34, 'Asia/Kuching'], ['诗巫', 'Sibu', 111.83, 'Asia/Kuching'], ['亚庇', 'Kota Kinabalu', 116.07, 'Asia/Kuching'],
  ['曼谷', 'Bangkok', 100.50, 'Asia/Bangkok'], ['清迈', 'Chiang Mai', 98.99, 'Asia/Bangkok'], ['普吉', 'Phuket', 98.39, 'Asia/Bangkok'], ['合艾', 'Hat Yai', 100.47, 'Asia/Bangkok'],
  ['雅加达', 'Jakarta', 106.85, 'Asia/Jakarta'], ['泗水', 'Surabaya', 112.75, 'Asia/Jakarta'], ['棉兰', 'Medan', 98.67, 'Asia/Jakarta'], ['坤甸', 'Pontianak', 109.34, 'Asia/Pontianak'], ['巴厘岛', 'Bali', 115.22, 'Asia/Makassar'],
  ['马尼拉', 'Manila', 120.98, 'Asia/Manila'], ['宿务', 'Cebu', 123.89, 'Asia/Manila'], ['胡志明市', 'Ho Chi Minh City', 106.63, 'Asia/Ho_Chi_Minh'], ['河内', 'Hanoi', 105.85, 'Asia/Ho_Chi_Minh'],
  ['金边', 'Phnom Penh', 104.92, 'Asia/Phnom_Penh'], ['万象', 'Vientiane', 102.63, 'Asia/Vientiane'], ['仰光', 'Yangon', 96.16, 'Asia/Yangon'], ['曼德勒', 'Mandalay', 96.08, 'Asia/Yangon'], ['斯里巴加湾', 'Bandar Seri Begawan', 114.94, 'Asia/Brunei'],
  // 东亚
  ['东京', 'Tokyo', 139.69, 'Asia/Tokyo'], ['大阪', 'Osaka', 135.50, 'Asia/Tokyo'], ['首尔', 'Seoul', 126.98, 'Asia/Seoul'], ['釜山', 'Busan', 129.08, 'Asia/Seoul'], ['乌兰巴托', 'Ulaanbaatar', 106.92, 'Asia/Ulaanbaatar'],
  // 南亚、中东
  ['新德里', 'New Delhi', 77.21, 'Asia/Kolkata'], ['迪拜', 'Dubai', 55.27, 'Asia/Dubai'],
  // 大洋洲
  ['悉尼', 'Sydney', 151.21, 'Australia/Sydney'], ['墨尔本', 'Melbourne', 144.96, 'Australia/Melbourne'], ['布里斯班', 'Brisbane', 153.03, 'Australia/Brisbane'], ['珀斯', 'Perth', 115.86, 'Australia/Perth'],
  ['阿德莱德', 'Adelaide', 138.60, 'Australia/Adelaide'], ['奥克兰', 'Auckland', 174.76, 'Pacific/Auckland'],
  // 北美
  ['温哥华', 'Vancouver', -123.12, 'America/Vancouver'], ['多伦多', 'Toronto', -79.38, 'America/Toronto'], ['蒙特利尔', 'Montreal', -73.57, 'America/Toronto'], ['卡尔加里', 'Calgary', -114.07, 'America/Edmonton'],
  ['纽约', 'New York', -74.01, 'America/New_York'], ['波士顿', 'Boston', -71.06, 'America/New_York'], ['华盛顿', 'Washington', -77.04, 'America/New_York'], ['费城', 'Philadelphia', -75.17, 'America/New_York'], ['迈阿密', 'Miami', -80.19, 'America/New_York'],
  ['亚特兰大', 'Atlanta', -84.39, 'America/New_York'], ['芝加哥', 'Chicago', -87.63, 'America/Chicago'], ['休斯顿', 'Houston', -95.37, 'America/Chicago'], ['达拉斯', 'Dallas', -96.80, 'America/Chicago'], ['丹佛', 'Denver', -104.99, 'America/Denver'],
  ['凤凰城', 'Phoenix', -112.07, 'America/Phoenix'], ['洛杉矶', 'Los Angeles', -118.24, 'America/Los_Angeles'], ['旧金山', 'San Francisco', -122.42, 'America/Los_Angeles'], ['圣何塞', 'San Jose', -121.89, 'America/Los_Angeles'],
  ['西雅图', 'Seattle', -122.33, 'America/Los_Angeles'], ['拉斯维加斯', 'Las Vegas', -115.14, 'America/Los_Angeles'], ['檀香山', 'Honolulu', -157.86, 'Pacific/Honolulu'],
  // 欧洲
  ['伦敦', 'London', -0.13, 'Europe/London'], ['曼彻斯特', 'Manchester', -2.24, 'Europe/London'], ['巴黎', 'Paris', 2.35, 'Europe/Paris'], ['柏林', 'Berlin', 13.40, 'Europe/Berlin'], ['法兰克福', 'Frankfurt', 8.68, 'Europe/Berlin'],
  ['阿姆斯特丹', 'Amsterdam', 4.90, 'Europe/Amsterdam'], ['罗马', 'Rome', 12.50, 'Europe/Rome'], ['米兰', 'Milan', 9.19, 'Europe/Rome'], ['马德里', 'Madrid', -3.70, 'Europe/Madrid'], ['巴塞罗那', 'Barcelona', 2.17, 'Europe/Madrid'],
  ['苏黎世', 'Zurich', 8.54, 'Europe/Zurich'], ['维也纳', 'Vienna', 16.37, 'Europe/Vienna'], ['莫斯科', 'Moscow', 37.62, 'Europe/Moscow'],
  // 其他
  ['圣保罗', 'São Paulo', -46.63, 'America/Sao_Paulo'], ['约翰内斯堡', 'Johannesburg', 28.05, 'Africa/Johannesburg'],
];

export const PLACES: Place[] = [
  ...RAW.flatMap(([region, tz, list]) => list.split(' ').map((x) => { const [name, lon] = x.split('|'); return { name, lon: Number(lon), tz, region }; })),
  ...OVERSEAS.map(([name, en, lon, tz]) => ({ name, en, lon, tz, region: '海外' })),
];

/** 按输入找城市（简体、繁体、英文都可以；前缀优先） */
export function searchPlaces(q: string, limit = 8): Place[] {
  const s = toSimplified(q.trim()).replace(/[市县區区]$/, '');
  if (!s) return [];
  const low = s.toLowerCase();
  const score = (p: Place) => {
    const names = [p.name, toTraditional(p.name), (p.en || '').toLowerCase()];
    if (names.some((n) => n === s || n === low)) return 3;
    if (names.some((n) => n && n.startsWith(s || low))) return 2;
    if (names.some((n) => n && (n.includes(s) || n.includes(low)))) return 1;
    return 0;
  };
  return PLACES.map((p) => [p, score(p)] as const).filter(([, x]) => x > 0).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([p]) => p);
}
/** 精确匹配（保存时自动带出经度与时区） */
export const findPlace = (name: string) => { const n = toSimplified(name.trim()).replace(/[市县區区]$/, ''); return PLACES.find((p) => p.name === n || (p.en || '').toLowerCase() === name.trim().toLowerCase()); };

/** 时区选项 */
export const TIMEZONE_OPTIONS: [string, string][] = [
  ['Asia/Shanghai', '中国大陆（UTC+8）'], ['Asia/Hong_Kong', '香港（UTC+8）'], ['Asia/Macau', '澳门（UTC+8）'], ['Asia/Taipei', '台湾（UTC+8）'],
  ['Asia/Singapore', '新加坡（UTC+8）'], ['Asia/Kuala_Lumpur', '马来西亚（UTC+8）'], ['Asia/Bangkok', '泰国（UTC+7）'], ['Asia/Jakarta', '印尼雅加达（UTC+7）'],
  ['Asia/Ho_Chi_Minh', '越南（UTC+7）'], ['Asia/Manila', '菲律宾（UTC+8）'], ['Asia/Yangon', '缅甸（UTC+6:30）'], ['Asia/Tokyo', '日本（UTC+9）'], ['Asia/Seoul', '韩国（UTC+9）'],
  ['Europe/London', '英国'], ['Europe/Paris', '欧洲中部'], ['America/New_York', '美国东部'], ['America/Chicago', '美国中部'], ['America/Los_Angeles', '美国西部'],
  ['America/Toronto', '加拿大东部'], ['America/Vancouver', '加拿大温哥华'], ['Australia/Sydney', '澳洲悉尼'], ['Australia/Perth', '澳洲珀斯'], ['Pacific/Auckland', '新西兰'],
];
