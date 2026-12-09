// 书房：分章分段、术语索引、推演结果查原文、全文搜索、《周易》内置
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Library, findTerms, makeBook, splitBook, CATALOG, bookIdOf, type BookChapter, type BookPack, type BookStore } from '../src/index';

const sample = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../apps/server/test/fixtures/sample.txt'), 'utf8');
const memStore = (): BookStore & { packs: Map<string, BookPack>; texts: Map<string, BookChapter[]> } => {
  const packs = new Map<string, BookPack>(), texts = new Map<string, BookChapter[]>();
  return {
    packs, texts,
    listPacks: async () => [...packs.values()],
    loadChapters: async (id) => texts.get(id)!,
    save: async (b) => { const { pack, chapters } = splitBook(b); packs.set(pack.meta.id, pack); texts.set(pack.meta.id, chapters); },
    remove: async (id) => { packs.delete(id); texts.delete(id); },
  };
};

test('TXT 整理成书：识别卷、篇标题，缩进分段，繁体术语也能建索引', () => {
  const b = makeBook({ id: 'bk_t', title: '测试命书', author: '', dynasty: '', category: '命理', modules: ['八字'], summary: '' }, { text: sample });
  assert.deepEqual(b.toc.map((t) => t.title), ['卷首', '論天乙貴人', '論正官', '論用神']);
  assert.equal(b.toc[1].volume, '卷一');
  assert.equal(b.toc[3].volume, '卷二');
  assert.equal(b.chapters[1].paras.length, 2);
  assert.ok(b.index['天乙贵人'][0].c === 2, '天乙贵人应指向「論天乙貴人」');
  assert.ok(b.index['伤官见官']);
  assert.ok(b.index['用神'].some((r) => r.c === 4));
});

test('推演结果 → 书中原文：按门类优先、标题命中优先，简繁通搜', async () => {
  const store = memStore();
  const lib = new Library(store);
  await lib.save(makeBook({ id: 'bk_t', title: '测试命书', author: '', dynasty: '', category: '命理', modules: ['八字'], summary: '' }, { text: sample }));
  const list = await lib.list();
  assert.equal(list[0].id, 'zhouyi');
  assert.ok(list.some((b) => b.id === 'bk_t' && b.status === 'full'));
  assert.ok(list.some((b) => b.title === '地理五诀' && b.status === 'catalog'));
  const hits = await lib.lookup({ text: '年支见天乙贵人，逢凶化吉；但伤官见官需防口舌', kind: 'bazi' });
  assert.equal(hits[0].bookId, 'bk_t');
  assert.equal(hits[0].chapterTitle, '論天乙貴人');
  assert.ok(hits.some((h) => h.term === '伤官见官'));
  const ch = await lib.chapter('bk_t', hits[0].chapter);
  assert.ok(ch.chapter.paras[hits[0].para].t.includes('天乙貴人'));
  assert.equal(ch.next?.title, '論正官');
  // 六爻：本卦直接跳到《周易》
  const zy = await lib.lookup({ terms: ['卦:屯', '爻:屯:1'], kind: 'liuyao' });
  assert.equal(zy[0].bookId, 'zhouyi');
  const zc = await lib.chapter('zhouyi', zy[0].chapter);
  assert.match(zc.chapter.paras[0].t, /^屯：元亨/);
  assert.equal(zc.chapter.paras[1].t, '初九：磐桓，利居贞，利建侯。');
  const qian = await lib.chapter('zhouyi', 1);
  assert.equal(qian.chapter.paras.length, 8); // 卦辞 + 六爻 + 用九
  assert.equal(qian.chapter.paras[7].t, '用九：见群龙无首，吉。');
  assert.equal((await lib.chapter('zhouyi', 2)).chapter.paras[2].t, '六二：直方大，不习无不利。');
  // 全文搜索：输入简体也能搜到繁体原文
  const s = await lib.search('伤官见官');
  assert.equal(s[0].bookId, 'bk_t');
  assert.ok((await lib.search('飞龙在天'))[0].chapter === 1);
  // 书目与导入书名一致时，不再重复显示待导入条目
  await lib.save(makeBook({ id: bookIdOf('三命通會'), title: '三命通會', author: '万民英', dynasty: '明', category: '命理', modules: ['八字'], summary: '' }, { text: sample }));
  assert.equal((await lib.list()).filter((b) => b.title.startsWith('三命')).length, 1);
  assert.ok(CATALOG.find((c) => c.title === '三命通会')!.id === bookIdOf('三命通會'), '简繁书名得到同一个 id');
  await lib.remove('bk_t');
  await assert.rejects(lib.chapter('bk_t', 1), /没有这本书/);
  await assert.rejects(lib.remove('zhouyi'), /内置/);
});

test('从文字中找术语：长词优先，不重复计短词', () => {
  assert.deepEqual(findTerms('伤官见官，又见天乙贵人'), ['伤官见官', '天乙贵人']);
  assert.ok(findTerms('旺山旺向，双星到向').includes('旺山旺向'));
});
