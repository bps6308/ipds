import test from 'node:test';
import assert from 'node:assert/strict';
import { unlock } from '../src/lib/vault.ts';
test('100 akun fiktif dapat disimpan dan dibuka kembali', async () => {
  const accounts = Array.from({ length: 100 }, (_, i) => ({
    id: String(i),
    name: 'Akun ' + i,
    user: 'user' + i,
    password: 'test-only-' + i,
  }));
  const box = await unlock('contoh lokal saja');
  const data = await box.seal(accounts);
  assert.ok(data.length < 1500000);
  assert.deepEqual((await unlock('contoh lokal saja', data)).items, accounts);
  await assert.rejects(unlock('kunci yang salah', data));
});
import { accountPage, loginUrl } from '../src/lib/vault.ts';
test('Tautan dan metadata aman dibaca bersama akun lama', async () => {
  const key = 'contoh untuk pengujian';
  const old = { id: '0', user: 'user', name: 'Portal', password: 'contoh' };
  const box = await unlock(key);
  const restored = await unlock(key, await box.seal([old]));
  const next = [
    ...restored.items,
    {
      ...old,
      id: '1',
      user: 'lain',
      favorite: true,
      category: 'Kantor',
      notes: 'catatan',
      url: 'https://example.org/login',
    },
  ];
  const sealed = await restored.seal(next);
  assert.ok(!sealed.includes('example.org'));
  const { items } = await unlock(key, sealed);
  assert.deepEqual(items, next);
  for (const filter of ['star', 'cat:Kantor'])
    assert.equal(accountPage(items, '', filter, 1).total, 1);
  assert.equal(accountPage(items, '', 'reuse', 1).total, 2);
  assert.equal(accountPage(items, 'EXAMPLE', '', 1).rows[0].id, '1');
  assert.equal(loginUrl(items[1].url), items[1].url);
  for (const bad of [
    undefined,
    'javascript:alert(1)',
    'https://user:secret@example.org',
    'data:text/html,x',
    '//example.org',
  ])
    assert.equal(loginUrl(bad), '');
  const many = Array.from({ length: 100 }, (_, i) => ({ ...old, id: String(i) }));
  assert.equal(accountPage(many, '', '', 10).rows[0].id, '90');
  assert.equal(accountPage(many, '', '', 10).rows.length, 10);
});
