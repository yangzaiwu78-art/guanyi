// 公司 / 店铺起名、英文名推荐
import { CHAR_DICT, type CharInfo } from './chardict';
import { generates, generatedBy, controls, type Element } from './constants';
import { shuliLuck } from './naming';

/** 行业 → 五行（常见归类，仅供参考） */
export const INDUSTRY_ELEMENT: Record<string, Element> = {
  教育培训: '木', 文化出版: '木', 设计创意: '木', 医药健康: '木', 服装纺织: '木', 园艺花卉: '木',
  餐饮: '火', 传媒广告: '火', 电子科技: '火', 美容美发: '火', 能源: '火', 娱乐演艺: '火',
  房地产: '土', 建筑装修: '土', 农业: '土', 管理咨询: '土', 保险: '土', 仓储: '土',
  金融投资: '金', 机械制造: '金', 汽车: '金', 法律服务: '金', 五金: '金', 珠宝: '金',
  贸易: '水', 物流运输: '水', 旅游酒店: '水', 互联网: '水', 饮品水产: '水', 清洁服务: '水',
};
export interface BrandInput { industry: string; suffix?: string; ownerFav?: Element[]; ownerJi?: Element[]; preferChars?: string; avoidChars?: string; count?: number; city?: string }
export interface BrandCandidate { name: string; full: string; chars: CharInfo[]; strokes: number; shuli: string; score: number; reasons: string[]; meaning: string }

/** 字号两字：按行业五行相生、负责人喜用、总笔画数理、声调起伏打分 */
export function generateBrandNames(inp: BrandInput): BrandCandidate[] {
  const ie = INDUSTRY_ELEMENT[inp.industry] || '土';
  const fav = inp.ownerFav || [], ji = inp.ownerJi || [];
  const avoid = new Set([...(inp.avoidChars || '')]);
  const prefer = new Set([...(inp.preferChars || '')]);
  const okEl = (e: Element) => e === ie || generates(e) === ie || generatedBy(ie) === e || fav.includes(e);
  const pool = CHAR_DICT.filter((c) => !avoid.has(c.char) && !ji.includes(c.element) && c.gender !== 'f' && (okEl(c.element) || prefer.has(c.char)));
  const out: BrandCandidate[] = [];
  for (const a of pool) for (const b of pool) {
    if (a.char === b.char) continue;
    const reasons: string[] = [];
    let score = 50;
    const strokes = a.strokes + b.strokes;
    const sl = shuliLuck(strokes);
    if (sl === '吉') { score += 20; reasons.push(`字号总笔画 ${strokes}，数理吉`); } else if (sl === '半吉') score += 8; else { score -= 20; continue; }
    for (const c of [a, b]) {
      if (c.element === ie) { score += 6; reasons.push(`${c.char}属${c.element}，与行业（${ie}）同气`); }
      else if (generates(c.element) === ie) { score += 8; reasons.push(`${c.char}属${c.element}，生行业之${ie}`); }
      if (fav.includes(c.element)) { score += 6; reasons.push(`${c.char}属${c.element}，为负责人喜用`); }
      if (controls(c.element) === ie) score -= 10;
      if (prefer.has(c.char)) score += 10;
    }
    if (generates(a.element) === b.element || generates(b.element) === a.element) { score += 8; reasons.push(`${a.char}${b.char}五行相生（${a.element}${b.element}）`); }
    else if (a.element === b.element) score -= 6;
    if (a.tone !== b.tone) score += 4; else score -= 4;
    if (a.tone === 3 && b.tone === 3) score -= 6;
    if (a.pinyin === b.pinyin) continue;
    out.push({ name: a.char + b.char, full: `${inp.city || ''}${a.char}${b.char}${inp.suffix || ''}`, chars: [a, b], strokes, shuli: sl, score, reasons: [...new Set(reasons)], meaning: `${a.meaning.split('，')[0]}；${b.meaning.split('，')[0]}` });
  }
  // 去重：同一对字只留一个顺序，每个字最多出现两次，保证结果多样
  const pairs = new Set<string>(), uses = new Map<string, number>();
  return out.sort((x, y) => y.score - x.score).filter((c) => {
    const k = [...c.name].sort().join('');
    if (pairs.has(k) || c.chars.some((ch) => (uses.get(ch.char) || 0) >= 2)) return false;
    pairs.add(k); c.chars.forEach((ch) => uses.set(ch.char, (uses.get(ch.char) || 0) + 1));
    return true;
  }).slice(0, inp.count || 20);
}

// ---------- 英文名 ----------
// [名字, 性别, 词源与含义, 五行意象（可空）]：只收常见、词源公认的名字
const EN_NAMES: [string, 'm' | 'f' | 'n', string, Element | ''][] = [
  ['Adam', 'm', 'Hebrew, "earth / man"', '土'], ['Aiden', 'm', 'Irish, "little fire"', '火'], ['Alan', 'm', 'Celtic, possibly "little rock"', '土'], ['Albert', 'm', 'Germanic, "noble and bright"', '火'],
  ['Alexander', 'm', 'Greek, "defender of people"', '金'], ['Andrew', 'm', 'Greek, "manly, brave"', '金'], ['Anthony', 'm', 'Roman family name, "priceless"', ''], ['Arthur', 'm', 'Celtic, possibly "bear"', ''],
  ['Benjamin', 'm', 'Hebrew, "son of the right hand"', ''], ['Brian', 'm', 'Celtic, "high, noble"', ''], ['Caleb', 'm', 'Hebrew, "devoted, whole-hearted"', ''], ['Charles', 'm', 'Germanic, "free man"', ''],
  ['Daniel', 'm', 'Hebrew, "God is my judge"', ''], ['David', 'm', 'Hebrew, "beloved"', ''], ['Dylan', 'm', 'Welsh, "son of the sea"', '水'], ['Edward', 'm', 'Old English, "rich guardian"', '金'],
  ['Eric', 'm', 'Old Norse, "ever ruler"', ''], ['Ethan', 'm', 'Hebrew, "strong, firm"', '土'], ['Felix', 'm', 'Latin, "lucky, happy"', ''], ['George', 'm', 'Greek, "farmer, earth-worker"', '土'],
  ['Gordon', 'm', 'Scottish place name, "great hill"', '土'], ['Henry', 'm', 'Germanic, "ruler of the home"', ''], ['Hugo', 'm', 'Germanic, "mind, intellect"', ''], ['Ian', 'm', 'Scottish form of John, "God is gracious"', ''],
  ['Isaac', 'm', 'Hebrew, "he will laugh"', ''], ['Jack', 'm', 'English, from John, "God is gracious"', ''], ['James', 'm', 'Hebrew via Latin, "supplanter"', ''], ['Jason', 'm', 'Greek, "healer"', '木'],
  ['Jayden', 'm', 'modern American name', ''], ['Jonathan', 'm', 'Hebrew, "God has given"', ''], ['Kai', 'n', 'Hawaiian, "sea"', '水'], ['Kevin', 'm', 'Irish, "gentle, handsome"', ''],
  ['Leo', 'm', 'Latin, "lion"', '火'], ['Leon', 'm', 'Greek, "lion"', '火'], ['Liam', 'm', 'Irish, from William, "resolute protector"', '金'], ['Lucas', 'm', 'Latin, "from Lucania" / "light"', '火'],
  ['Marcus', 'm', 'Latin, from Mars', '金'], ['Martin', 'm', 'Latin, from Mars, "warlike"', '金'], ['Matthew', 'm', 'Hebrew, "gift of God"', ''], ['Max', 'm', 'Latin, "greatest"', ''],
  ['Michael', 'm', 'Hebrew, "who is like God?"', ''], ['Nathan', 'm', 'Hebrew, "he gave"', ''], ['Noah', 'm', 'Hebrew, "rest, comfort"', '水'], ['Oliver', 'm', 'Latin, "olive tree"', '木'],
  ['Oscar', 'm', 'Irish, "deer lover"', ''], ['Owen', 'm', 'Welsh, "well-born"', ''], ['Patrick', 'm', 'Latin, "noble"', ''], ['Peter', 'm', 'Greek, "rock"', '土'],
  ['Philip', 'm', 'Greek, "lover of horses"', '火'], ['Raymond', 'm', 'Germanic, "wise protector"', ''], ['Richard', 'm', 'Germanic, "strong ruler"', '金'], ['River', 'n', 'English word name', '水'],
  ['Ryan', 'm', 'Irish, "little king"', ''], ['Samuel', 'm', 'Hebrew, "God has heard"', ''], ['Sean', 'm', 'Irish form of John', ''], ['Simon', 'm', 'Hebrew, "he has heard"', ''],
  ['Stephen', 'm', 'Greek, "crown"', '金'], ['Steven', 'm', 'Greek, "crown"', '金'], ['Terry', 'm', 'from Theodoric, "ruler of the people"', ''], ['Thomas', 'm', 'Aramaic, "twin"', ''],
  ['Timothy', 'm', 'Greek, "honouring God"', ''], ['Victor', 'm', 'Latin, "conqueror"', '金'], ['Vincent', 'm', 'Latin, "conquering"', '金'], ['William', 'm', 'Germanic, "resolute protector"', '金'],
  ['Wesley', 'm', 'Old English, "western meadow"', '木'], ['Zachary', 'm', 'Hebrew, "God has remembered"', ''], ['Alice', 'f', 'Germanic, "noble"', ''], ['Amanda', 'f', 'Latin, "worthy of love"', ''],
  ['Amber', 'f', 'English word, the gemstone', '火'], ['Amy', 'f', 'French, "beloved"', ''], ['Angela', 'f', 'Greek, "messenger"', ''], ['Anna', 'f', 'Hebrew, "grace"', ''],
  ['Audrey', 'f', 'Old English, "noble strength"', ''], ['Bella', 'f', 'Italian, "beautiful"', ''], ['Bonnie', 'f', 'Scottish, "pretty"', ''], ['Cara', 'f', 'Italian, "dear"', ''],
  ['Catherine', 'f', 'Greek, often read as "pure"', ''], ['Chloe', 'f', 'Greek, "young green shoot"', '木'], ['Claire', 'f', 'Latin, "clear, bright"', '火'], ['Coral', 'f', 'English word, sea coral', '水'],
  ['Daisy', 'f', 'English flower name', '木'], ['Diana', 'f', 'Latin, "divine"', ''], ['Eden', 'n', 'Hebrew, "delight"', '木'], ['Elena', 'f', 'Greek, "light, torch"', '火'],
  ['Eliza', 'f', 'Hebrew, "God is my oath"', ''], ['Ella', 'f', 'Germanic, "all, other"', ''], ['Emily', 'f', 'Latin, "rival, eager"', ''], ['Emma', 'f', 'Germanic, "whole, universal"', ''],
  ['Fiona', 'f', 'Gaelic, "white, fair"', '金'], ['Flora', 'f', 'Latin, "flower"', '木'], ['Grace', 'f', 'Latin, "grace"', ''], ['Hannah', 'f', 'Hebrew, "grace"', ''],
  ['Hazel', 'f', 'English, the hazel tree', '木'], ['Helen', 'f', 'Greek, "torch, light"', '火'], ['Iris', 'f', 'Greek, "rainbow"', '水'], ['Ivy', 'f', 'English plant name', '木'],
  ['Jasmine', 'f', 'Persian, the jasmine flower', '木'], ['Jenny', 'f', 'from Jennifer, "fair one"', ''], ['Jessica', 'f', 'Hebrew, "to behold"', ''], ['Joy', 'f', 'English word, "joy"', '火'],
  ['Julia', 'f', 'Latin, "youthful"', ''], ['Kelly', 'f', 'Irish, "bright-headed"', ''], ['Laura', 'f', 'Latin, "laurel"', '木'], ['Lily', 'f', 'English flower name', '木'],
  ['Linda', 'f', 'Spanish, "pretty"', ''], ['Lucy', 'f', 'Latin, "light"', '火'], ['Luna', 'f', 'Latin, "moon"', '水'], ['Mandy', 'f', 'from Amanda, "worthy of love"', ''],
  ['Marina', 'f', 'Latin, "of the sea"', '水'], ['Maya', 'f', 'various origins; Sanskrit "illusion"', ''], ['Mia', 'f', 'Scandinavian / Italian, "mine"', ''], ['Natalie', 'f', 'Latin, "born on Christmas"', ''],
  ['Nina', 'f', 'Spanish, "little girl"', ''], ['Olivia', 'f', 'Latin, "olive tree"', '木'], ['Pearl', 'f', 'English, the gem', '金'], ['Rachel', 'f', 'Hebrew, "ewe"', ''],
  ['Rose', 'f', 'Latin, the rose', '木'], ['Ruby', 'f', 'Latin, "red" (the gem)', '火'], ['Sandy', 'n', 'from Alexander / Alexandra', ''], ['Sarah', 'f', 'Hebrew, "princess"', ''],
  ['Selina', 'f', 'Greek, "moon"', '水'], ['Sophia', 'f', 'Greek, "wisdom"', ''], ['Stella', 'f', 'Latin, "star"', '火'], ['Summer', 'f', 'English word name', '火'],
  ['Sylvia', 'f', 'Latin, "of the forest"', '木'], ['Tina', 'f', 'short for names ending in -tina', ''], ['Vanessa', 'f', 'literary name coined by Jonathan Swift', ''], ['Vera', 'f', 'Russian, "faith"', ''],
  ['Vivian', 'f', 'Latin, "alive"', '木'], ['Wendy', 'f', 'popularised by Peter Pan', ''], ['Yvonne', 'f', 'French, "yew tree"', '木'], ['Zoe', 'f', 'Greek, "life"', '木'],
  ['Jade', 'f', 'English, the gemstone', '金'], ['Crystal', 'f', 'English word, crystal', '金'], ['Sterling', 'm', 'English, "of high quality" (silver)', '金'], ['Brooke', 'f', 'English, "small stream"', '水'],
];
export interface EnglishNameCandidate { name: string; gender: string; origin: string; score: number; reasons: string[] }
const initialOf = (py: string) => (/^(zh|ch|sh)/.test(py) ? py.slice(0, 2) : py[0]);
/** 按中文名拼音的发音、性别与喜用五行推荐英文名 */
export function suggestEnglishNames(opts: { pinyin: string[]; gender: 'male' | 'female'; fav?: Element[]; count?: number }): EnglishNameCandidate[] {
  const g = opts.gender === 'female' ? 'f' : 'm';
  const syl = opts.pinyin.map((p) => p.toLowerCase().replace(/[^a-zü]/g, '')).filter(Boolean);
  const res: EnglishNameCandidate[] = [];
  for (const [name, gender, origin, el] of EN_NAMES) {
    if (gender !== 'n' && gender !== g) continue;
    const n = name.toLowerCase();
    let score = 10;
    const reasons: string[] = [];
    syl.forEach((s, i) => {
      const ini = initialOf(s);
      const map: Record<string, string[]> = { zh: ['j', 'z'], ch: ['ch', 'c'], sh: ['sh', 's'], x: ['s', 'sh'], q: ['ch', 'c'], j: ['j', 'g'], z: ['z', 'j'], c: ['c', 's'], r: ['r', 'l'], w: ['w', 'v'], y: ['y', 'e', 'i'] };
      const alts = map[ini] || [ini];
      if (alts.some((a) => n.startsWith(a))) { score += i === 0 ? 12 : 8; reasons.push(`首音近「${s}」`); }
      if (s.length >= 2 && n.includes(s.slice(0, 3))) { score += 6; reasons.push(`含「${s}」音`); }
    });
    if (el && opts.fav?.includes(el)) { score += 6; reasons.push(`意象属${el}，合喜用`); }
    if (n.length <= 5) score += 2;
    res.push({ name, gender, origin, score, reasons });
  }
  return res.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, opts.count || 12);
}
