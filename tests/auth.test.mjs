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
            return { first: () => statement.get(...args), run: () => statement.run(...args) };
          },
        };
      },
    },
  };
  const state = { allowed: true, writes: [] };
  const worker = createWorker(async (url, init) => {
    const path = new URL(url).pathname;
    const body = init.body && JSON.parse(init.body);
    if (path === '/login/oauth/access_token') {
      assert.equal(body.code_verifier, auth.verifier);
      assert.equal(body.redirect_uri, env.SITE);
      assert.equal(body.client_secret, 'private');
      return Response.json({ access_token: 'github-private-token' });
    }
    assert.equal(init.headers.Authorization, 'Bearer github-private-token');
    if (path === '/user') return Response.json({ login: 'editor', id: 9 });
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
