import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groups, matchesGuide, choices } from '../src/lib/topics.ts';
const docs = Array.from({ length: 100 }, (_, i) => ({
  id: String(i),
  title: 'Panduan ' + (i + 1),
  category: 'Kategori ' + Math.floor(i / 20),
  subcategory: i % 2 ? 'Printer' : 'Jaringan',
}));
test('100 guides grouped and filtered by category, optional subgroup and title', () => {
  const tree = groups(docs);
  assert.equal(tree.length, 5);
  assert.equal(tree[3].children.get('printer').items.length, 10);
  assert.equal(docs.filter((d) => matchesGuide(d, 'printer')).length, 50);
  assert.equal(docs.filter((d) => matchesGuide(d, '', 'kategori 1', 'Jaringan')).length, 10);
  assert.equal(docs.filter((d) => matchesGuide(d, 'panduan 100')).length, 1);
  assert.deepEqual(choices(['Printer', ' printer ', undefined, '']), ['Printer']);
  const plain = { ...docs[0], subcategory: undefined };
  assert.equal(groups([plain])[0].children.size, 0);
  assert.equal(matchesGuide(plain, '', 'Kategori 0'), true);
});
