import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createWorker } from '../worker/index.mjs';
import { GitHubContentClient } from '../src/lib/github-content.ts';
const origin = 'https://bps6308.github.io';
const root = '/repos/bps6308/ipds';
const auth = { code: 'sample', verifier: 'a'.repeat(64) };
const head = '1'.repeat(40),
  base = '2'.repeat(40),
  tree = '3'.repeat(40),
  commit = '4'.repeat(40);
function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8'));
  const env = {
    SITE: origin + '/ipds/',
    CLIENT_ID: 'sample',
    CLIENT_SECRET: 'private',
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql);
        return {
          bind(...args) {
            return {
              all: () => ({ results: statement.all(...args) }),
              first: () => statement.get(...args),
              run: () => statement.run(...args),
            };
          },
        };
      },
    },
  };
  const state = { allowed: true, writes: [] };
  const worker = createWorker(async (url, init) => {
    const path = new URL(url).pathname;
    if (path === '/token') {
      assert.equal(init.redirect, 'manual');
      assert.equal(new URLSearchParams(init.body).get('code_verifier'), auth.verifier);
      return Response.json({ access_token: 'google-test' });
    }
    if (path === '/v1/userinfo') return Response.json(state.google);
    const body = init.body && JSON.parse(init.body);
    if (path === '/login/oauth/access_token') {
      assert.equal(body.code_verifier, auth.verifier);
      assert.equal(body.redirect_uri, env.SITE);
      assert.equal(body.client_secret, 'private');
      return Response.json({ access_token: 'github-private-token' });
    }
    assert.equal(init.headers.Authorization, 'Bearer github-private-token');
    if (path === '/user')
      return Response.json({ login: state.owner ? 'bps6308' : 'editor', id: state.account ?? 9 });
    if (path === root)
      return Response.json({ private: false, permissions: { push: state.allowed } });
    if (path === root + '/git/ref/heads/main') return Response.json({ object: { sha: head } });
    if (path === root + '/git/commits/' + head) return Response.json({ tree: { sha: base } });
    state.writes.push({ path, body });
    if (path === root + '/git/trees') return Response.json({ sha: tree });
    if (path === root + '/git/commits') return Response.json({ sha: commit });
    if (path === root + '/git/refs/heads/main') return Response.json({});
    throw Error(path);
  });
  const dispatch = (path, init) =>
    worker.fetch(new Request('https://example.workers.dev' + path, init), env);
  function call(path, body, session, method = 'POST', site = origin) {
    return dispatch(path, {
      method,
      headers: {
        Origin: site,
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + session,
      },
      body: JSON.stringify(body),
    });
  }
  const login = async () => (await (await call('/exchange', auth)).json()).session;
  return { state, db, call, login, dispatch, env, worker };
}
test('OAuth blocks unknown origin, bad verifier, read-only account and unauthenticated access', async (t) => {
  const { state, call } = setup(t);
  assert.equal((await call('/config', undefined, null, 'GET', 'https://example.org')).status, 403);
  assert.equal((await call('/exchange', { code: 'x' })).status, 400);
  assert.equal(
    (await call('/api' + root + '/git/ref/heads/main', undefined, null, 'GET')).status,
    401,
  );
  state.allowed = false;
  assert.equal((await call('/exchange', auth)).status, 403);
});
test('session is opaque, encrypted at rest and invalid after logout or expiry', async (t) => {
  const { db, call, login, env, worker } = setup(t);
  const session = await login();
  const stored = JSON.stringify(db.prepare('SELECT * FROM sessions').get());
  assert.ok(!stored.includes(session) && !stored.includes('github-private-token'));
  const read = (s) => call('/api' + root + '/git/ref/heads/main', undefined, s, 'GET');
  assert.equal((await read(session)).status, 200);
  assert.equal((await call('/logout', undefined, session)).status, 204);
  assert.equal((await read(session)).status, 401);
  const next = await login();
  db.exec('UPDATE sessions SET expires=1');
  assert.equal((await read(next)).status, 401);
  await worker.scheduled(null, env);
  assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n, 0);
});
test('worker denies arbitrary paths, unprepared commits and revoked access', async (t) => {
  const { state, call, login } = setup(t);
  const session = await login();
  const api = '/api' + root + '/git/';
  assert.equal(
    (
      await call(
        api + 'trees',
        {
          base_tree: base,
          tree: [{ path: 'src/main.tsx', mode: '100644', type: 'blob', content: 'x' }],
        },
        session,
      )
    ).status,
    400,
  );
  assert.equal(
    (await call(api + 'refs/heads/main', { sha: commit, force: false }, session, 'PATCH')).status,
    409,
  );
  state.allowed = false;
  assert.equal(
    (await call(api + 'blobs', { encoding: 'base64', content: 'eA==' }, session)).status,
    403,
  );
  assert.deepEqual(state.writes, []);
});
test('admin client publishes a reviewed edit through the worker', async (t) => {
  const { dispatch, state, login } = setup(t);
  const session = await login();
  const repository = { owner: 'bps6308', repo: 'ipds', branch: 'main' };
  const client = new GitHubContentClient(repository, session, (url, init) =>
    dispatch('/api' + new URL(url).pathname, {
      ...init,
      headers: { ...init.headers, Origin: origin },
    }),
  );
  const content = {
    applications: JSON.parse(
      readFileSync(new URL('../src/data/applications.json', import.meta.url), 'utf8'),
    ),
    documents: [],
    articles: {},
  };
  const edit = structuredClone(content);
  edit.applications[0].name = 'Uji OAuth';
  const result = await client.publish(
    { repository, content, head, tree: base, files: {}, media: {} },
    edit,
    [],
    'Uji',
    async (sha) => assert.equal(sha, commit),
  );
  assert.equal(result.sha, commit);
  assert.equal(state.writes.length, 3);
  assert.deepEqual(state.writes[2].body, { sha: commit, force: false });
});
import { unlock } from '../src/lib/vault.ts';
import { removedMedia } from '../src/lib/content.ts';
test('private documents and embedded media require current write access and never enter Git', async (t) => {
  const { state, login, call } = setup(t);
  const session = await login(),
    path = '/private/' + crypto.randomUUID();
  const doc = {
    version: 0,
    title: 'internal',
    category: 'Infrastruktur TI',
    subcategory: 'Printer',
    body: '![test](media/test.png)',
    images: {
      'media/test.png':
        'data:image/png;base64,' +
        readFileSync(new URL('./fixtures/pixel.png', import.meta.url), 'base64'),
    },
  };
  assert.equal((await call(path, doc)).status, 401);
  assert.equal((await call(path, doc, session)).status, 200);
  assert.equal((await call(path, doc, session)).status, 409);
  const saved = await (await call(path, undefined, session, 'GET')).json();
  assert.deepEqual(saved.images, doc.images);
  assert.equal(saved.category, doc.category);
  assert.equal(saved.subcategory, doc.subcategory);
  assert.equal((await call(path, { ...doc, version: 1, category: '  ' }, session)).status, 400);
  assert.equal(
    (await call(path, { ...doc, version: 1, subcategory: 'a'.repeat(81) }, session)).status,
    400,
  );
  assert.equal(
    (await (await call('/private', undefined, session, 'GET')).json())[0].title,
    doc.title,
  );
  state.allowed = false;
  assert.equal((await call(path, undefined, session, 'GET')).status, 403);
  assert.equal((await call(path, { remove: true, version: 1 }, session)).status, 403);
  state.allowed = true;
  assert.equal(
    (await call(path, { ...doc, title: 'new', subcategory: 'Jaringan', version: 1 }, session))
      .status,
    200,
  );
  assert.equal(
    (await (await call('/private', undefined, session, 'GET')).json())[0].subcategory,
    'Jaringan',
  );
  assert.equal((await call(path, { remove: true, version: 1 }, session)).status, 409);
  assert.equal((await call(path, { remove: true, version: 2 }, session)).status, 200);
  assert.equal((await call(path, undefined, session, 'GET')).status, 404);
  assert.deepEqual(state.writes, []);
});
test('deleting docs preserves shared and unrelated media and only removes the last reference', () => {
  const before = {
    documents: [{ id: 'a' }, { id: 'b' }],
    articles: { a: '![a](media/one.png) ![b](media/shared.jpg)', b: '![b](media/shared.jpg)' },
  };
  const files = {
    'public/media/one.png': '1',
    'public/media/shared.jpg': '2',
    'public/media/other.gif': '3',
  };
  assert.deepEqual(removedMedia(before, { ...before, documents: [{ id: 'b' }] }, files), [
    'public/media/one.png',
  ]);
  assert.deepEqual(
    removedMedia(before, { documents: [], articles: {} }, files),
    Object.keys(files).slice(0, 2),
  );
  assert.deepEqual(removedMedia(before, before, files), []);
});
test('worker permits atomic removal of Markdown and its orphaned image', async (t) => {
  const { call, login, state } = setup(t);
  const entries = ['src/content/test.md', 'public/media/test.png'].map((path) => ({
    path,
    mode: '100644',
    type: 'blob',
    sha: null,
  }));
  const response = await call(
    '/api' + root + '/git/trees',
    { base_tree: base, tree: entries },
    await login(),
  );
  assert.equal(response.status, 200);
  assert.deepEqual(state.writes[0].body.tree, entries);
});
test('local vault encrypts all fields and rejects wrong master or modified data', async () => {
  const key = 'example test passphrase',
    entries = [
      { id: '1', name: 'service-name', user: 'example-user', password: 'hidden-password' },
    ];
  const vault = await unlock(key),
    data = await vault.seal(entries);
  for (const value of [key, entries[0].name, entries[0].user, entries[0].password])
    assert.ok(!data.includes(value));
  assert.notEqual(data, await vault.seal(entries));
  assert.deepEqual((await unlock(key, data)).items, entries);
  await assert.rejects(unlock('different passphrase', data));
  const changed = JSON.parse(data);
  changed.data = (changed.data[0] === 'a' ? 'b' : 'a') + changed.data.slice(1);
  await assert.rejects(unlock(key, JSON.stringify(changed)));
});
test('vault sync isolates accounts, supports two sessions and rejects stale or plaintext writes', async (t) => {
  const { login, call, state, db } = setup(t);
  const a = await login(),
    b = await login();
  const read = async (token) => (await call('/vault', undefined, token, 'GET')).json();
  const write = (token, revision, ciphertext) => call('/vault', { revision, ciphertext }, token);
  assert.equal((await call('/vault', undefined, null, 'GET')).status, 401);
  assert.deepEqual(await read(a), { revision: 0, ciphertext: null });
  const secret = 'test master not sent',
    vault = await unlock(secret);
  const items = [{ id: '1', name: 'IPDS', user: 'example-user', password: 'test-only-password' }];
  const encrypted = await vault.seal(items);
  assert.equal((await write(a, 0, JSON.stringify(items))).status, 400);
  assert.equal(
    (await call('/vault', { revision: 0, ciphertext: encrypted, github_id: 22 }, a)).status,
    400,
  );
  assert.equal((await write(a, 0, encrypted)).status, 200);
  assert.equal((await write(b, 0, encrypted)).status, 409);
  const first = await read(b);
  assert.deepEqual((await unlock(secret, first.ciphertext)).items, items);
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM vaults').get()).includes(items[0].password));
  state.account = 22;
  assert.equal((await read(b)).revision, 0);
  assert.equal((await write(b, 1, encrypted)).status, 409);
  state.account = 9;
  const changed = await vault.seal([]);
  assert.equal((await write(b, 1, changed)).status, 200);
  assert.equal((await write(a, 1, encrypted)).status, 409);
  assert.deepEqual(await read(a), { revision: 2, ciphertext: changed });
  state.allowed = false;
  assert.equal((await call('/vault', undefined, b, 'GET')).status, 403);
  assert.equal((await write(a, 2, encrypted)).status, 403);
  assert.deepEqual(state.writes, []);
});
test('Google invitations, isolated sessions, role checks and revocation', async (t) => {
  const { state, call, login, env } = setup(t);
  Object.assign(env, { GOOGLE_CLIENT_ID: 'test', GOOGLE_CLIENT_SECRET: 'test' });
  const email = 'member@gmail.com';
  state.google = { email, email_verified: true, sub: 'member-id' };
  const google = () => call('/google', auth);
  const owner = await login();
  const invite = (role) => call('/team/member', { email, role }, owner);
  const read = (token) => call('/team', undefined, token, 'GET');
  assert.equal((await google()).status, 403);
  assert.equal((await invite('reader')).status, 403);
  state.owner = true;
  assert.equal((await invite('reader')).status, 200);
  state.google.email_verified = false;
  assert.equal((await google()).status, 403);
  state.google.email_verified = true;
  const reader = (await (await google()).json()).session;
  assert.ok(reader);
  state.google.sub = 'other';
  assert.equal((await google()).status, 403);
  state.google.sub = 'member-id';
  const draft = {
    id: 'a',
    title: 'Contoh',
    body: 'Isi',
    kind: 'doc',
    category: 'Umum',
    version: 0,
    shared: true,
  };
  const save = (token, value) => call('/team/draft', value, token);
  assert.equal((await save(reader, draft)).status, 403);
  await invite('editor');
  assert.equal((await read(reader)).status, 401);
  const editor = (await (await google()).json()).session;
  assert.equal((await save(editor, draft)).status, 200);
  assert.equal((await save(editor, draft)).status, 409);
  assert.equal(
    (await call('/team/member', { email: 'test@gmail.com', role: 'admin' }, editor)).status,
    403,
  );
  assert.equal((await (await read(editor)).json()).drafts[0].shared, 0);
  await invite('admin');
  const admin = (await (await google()).json()).session;
  for (const path of ['/vault', '/private', '/api' + root + '/git/ref/heads/main'])
    assert.equal((await call(path, undefined, admin, 'GET')).status, 401);
  assert.equal((await save(admin, { ...draft, version: 1 })).status, 200);
  assert.equal(
    (await save(admin, { ...draft, kind: 'app', url: 'https://example.org', id: 'b' })).status,
    200,
  );
  await invite('reader');
  const next = (await (await google()).json()).session;
  const view = await (await read(next)).json();
  assert.deepEqual(view.members, []);
  assert.deepEqual(
    view.drafts.map((d) => d.id),
    ['a'],
  );
  await invite('remove');
  assert.equal((await read(next)).status, 401);
  assert.equal((await google()).status, 403);
});

test('editor proposals, shared private records and encrypted vault require admin approval', async (t) => {
  const { state, call, login, env, db } = setup(t);
  Object.assign(env, {
    GOOGLE_CLIENT_ID: 'test',
    GOOGLE_CLIENT_SECRET: 'test',
    SHARED_VAULT_GITHUB_ID: '9',
  });
  state.owner = true;
  const owner = await login();
  async function member(role) {
    const email = role + '@gmail.com';
    await call('/team/member', { email, role }, owner);
    state.google = { email, email_verified: true, sub: role };
    return (await (await call('/google', auth)).json()).session;
  }
  const editor = await member('editor'),
    admin = await member('admin'),
    reader = await member('reader');
  const queue = '/team/proposals',
    path = '/team/private/' + crypto.randomUUID();
  const get = (path, token) => call(path, undefined, token, 'GET');
  for (const p of [queue, '/team/private', '/team/vault'])
    assert.equal((await get(p, reader)).status, 403);
  const latest = () => db.prepare('SELECT id FROM proposals ORDER BY rowid DESC').get().id;
  const decide = (id, token = admin, action = 'approve') => call(queue, { action, id }, token);
  const doc = { title: 'Contoh', body: 'lama', images: {}, version: 0 };
  assert.equal((await call(path.slice(5), doc, owner)).status, 200);
  assert.equal((await call(path, { ...doc, body: 'baru', version: 1 }, editor)).status, 200);
  const id = latest();
  assert.equal((await decide(id, editor)).status, 403);
  assert.equal((await (await get(path, editor)).json()).body, 'lama');
  assert.equal((await decide(id)).status, 200);
  assert.equal((await decide(id)).status, 409);
  assert.equal((await (await get(path, editor)).json()).body, 'baru');
  await call(path, { version: 2, remove: true }, editor);
  assert.equal((await decide(latest(), owner, 'reject')).status, 200);
  assert.equal((await get(path, editor)).status, 200);
  await call(path, { version: 2, remove: true }, editor);
  assert.equal((await decide(latest())).status, 200);
  assert.equal((await get(path, editor)).status, 404);
  assert.equal((await call(path, doc, editor)).status, 200);
  assert.equal((await get(path, editor)).status, 404);
  assert.equal((await decide(latest(), owner)).status, 200);
  assert.equal((await get(path, editor)).status, 200);
  const box = await unlock('only for testing locally');
  const original = await box.seal([]),
    next = await box.seal([
      { id: crypto.randomUUID(), name: 'Sample', user: 'demo', password: 'dummy' },
    ]);
  await call('/vault', { revision: 0, ciphertext: original }, owner);
  const vault = async () => (await get('/team/vault', editor)).json();
  assert.equal((await vault()).ciphertext, original);
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await call('/team/vault', { revision: 1, ciphertext: next }, editor)).status,
      200,
    );
  assert.equal((await vault()).ciphertext, original);
  assert.equal((await decide(latest(), editor)).status, 403);
  assert.equal((await decide(latest(), owner)).status, 200);
  assert.equal((await vault()).ciphertext, next);
  assert.equal(db.prepare('SELECT payload FROM proposals WHERE id=?').get(latest()).payload, '{}');
  assert.equal(
    (
      await decide(
        db.prepare("SELECT id FROM proposals WHERE kind='vault' AND status='pending'").get().id,
      )
    ).status,
    409,
  );
  assert.equal(
    (await call(queue, { action: 'submit', title: 'Publik', payload: { version: 1 } }, editor))
      .status,
    200,
  );
  assert.equal((await decide(latest(), editor)).status, 403);
  assert.equal((await decide(latest())).status, 200);
  assert.deepEqual(state.writes, []);
});
