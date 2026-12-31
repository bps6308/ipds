import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  changedEntries,
  contentFiles,
  contentSignature,
  decodeText,
  bytesBase64,
  prepareImage,
  validateContent,
  validRepository,
} from '../src/lib/content.ts';
import { GitHubContentClient } from '../src/lib/github-content.ts';

const baseline = {
  applications: JSON.parse(
    readFileSync(new URL('../src/data/applications.json', import.meta.url), 'utf8'),
  ),
  documents: JSON.parse(
    readFileSync(new URL('../src/data/documents.json', import.meta.url), 'utf8'),
  ),
  articles: {},
};
for (const doc of baseline.documents)
  baseline.articles[doc.id] = readFileSync(
    new URL(`../src/content/${doc.id}.md`, import.meta.url),
    'utf8',
  );
const repository = { owner: 'bps6308', repo: 'ipds', branch: 'main' };
const snapshot = () => ({
  repository,
  head: 'h1',
  tree: 't1',
  content: structuredClone(baseline),
  files: Object.fromEntries(Object.keys(contentFiles(baseline)).map((path, i) => [path, `b${i}`])),
  media: {},
});
const json = (value) =>
  new Response(JSON.stringify(value), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
function gitServer({ moved = false, loseResponse = false, unknown = false, denied = false } = {}) {
  const calls = [],
    events = [];
  let head = moved ? 'h-other' : 'h1';
  let published = false;
  const transport = async (url, options) => {
    const path = new URL(url).pathname.replace('/repos/bps6308/ipds', '');
    const body = options.body ? JSON.parse(options.body) : undefined;
    calls.push({ path, method: options.method, body });
    assert.equal(options.headers.Authorization, 'Bearer fake-test-token');
    assert.equal(options.redirect, 'error');
    if (path === '/git/ref/heads/main') {
      if (published && unknown) throw new Error('Connection lost');
      return json({ object: { sha: head } });
    }
    if (path === '/git/blobs' && options.method === 'POST') return json({ sha: 'image-blob' });
    if (path === '/git/trees' && options.method === 'POST') return json({ sha: 't2' });
    if (path === '/git/commits' && options.method === 'POST') return json({ sha: 'h2' });
    if (path === '/git/refs/heads/main' && options.method === 'PATCH') {
      events.push('patch');
      assert.equal(body.force, false);
      if (denied) return new Response('{}', { status: 403 });
      published = true;
      head = 'h2';
      if (loseResponse || unknown) throw new Error('Connection lost after update');
      return json({ object: { sha: head } });
    }
    throw new Error(`Unexpected request: ${options.method} ${path}`);
  };
  return {
    client: new GitHubContentClient(repository, 'fake-test-token', transport),
    calls,
    events,
  };
}

test('initial public content matches editable JSON and every Markdown article', () => {
  validateContent(baseline);
  assert.equal(Object.keys(contentFiles(baseline)).length, baseline.documents.length + 2);
});
test('content validation rejects duplicate IDs, unsafe URLs, traversal, invalid minutes, and missing article bodies', () => {
  const mutations = [
    (c) => c.applications.push({ ...c.applications[0] }),
    (c) => {
      c.applications[0].url = 'javascript:alert(1)';
    },
    (c) => {
      c.documents[0].id = '../../evil';
    },
    (c) => {
      c.documents[0].minutes = 0;
    },
    (c) => {
      delete c.articles[c.documents[0].id];
    },
  ];
  for (const mutate of mutations) {
    const c = structuredClone(baseline);
    mutate(c);
    assert.throws(() => validateContent(c));
  }
  assert.equal(validRepository({ ...repository, branch: '../main' }), false);
  assert.equal(validRepository({ ...repository, owner: 'a/b' }), false);
});
test('change review includes added, edited, and deleted content plus article-only edits', () => {
  const after = structuredClone(baseline);
  after.applications[0].name = 'Nama baru';
  after.applications.push({ ...after.applications[0], id: 'baru' });
  const removed = after.documents.pop();
  delete after.articles[removed.id];
  after.articles[after.documents[0].id] += '\nCatatan tambahan.';
  const changes = changedEntries(baseline, after);
  assert.equal(changes.length, 4);
  assert.deepEqual(
    changes.map((c) => c.action),
    ['Edit', 'Tambah', 'Edit', 'Hapus'],
  );
  assert.notEqual(contentSignature(after), contentSignature(baseline));
});
test('image staging validates bytes, size, and preserves original content', async () => {
  const bytes = Uint8Array.from(
    atob(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=',
    ),
    (c) => c.charCodeAt(0),
  );
  const image = await prepareImage(new File([bytes], 'contoh.png'));
  assert.equal(image.mime, 'image/png');
  assert.equal(image.base64, bytesBase64(bytes));
  assert.match(image.path, /^media\/[a-z0-9-]+\.png$/);
  await assert.rejects(prepareImage(new File(['<svg/>'], 'evil.png')), /Gunakan gambar/);
  await assert.rejects(prepareImage(new File([new Uint8Array(2_000_001)], 'besar.png')), /2 MB/);
  assert.equal(
    decodeText(bytesBase64(new TextEncoder().encode('Pengetahuan untuk semua — gambar & café'))),
    'Pengetahuan untuk semua — gambar & café',
  );
});
test('GitHub saves edits, deletions, and images in one commit and preserves unrelated files', async () => {
  const server = gitServer();
  const remote = snapshot();
  remote.files['unrelated.txt'] = 'keep';
  const content = structuredClone(baseline);
  content.applications[0].name = 'Updated';
  const removed = content.documents.pop();
  delete content.articles[removed.id];
  content.articles[content.documents[0].id] += '\n![Contoh](media/test.png)';
  const images = [
    { path: 'media/test.png', name: 'test.png', mime: 'image/png', base64: 'iVBORw0KGgo=' },
  ];
  const result = await server.client.publish(
    remote,
    content,
    images,
    'Update portal',
    async (sha) => {
      assert.equal(sha, 'h2');
      server.events.push('persist');
    },
  );
  assert.equal(result.sha, 'h2');
  assert.deepEqual(server.events, ['persist', 'patch']);
  assert.equal(server.calls.filter((c) => c.method === 'PATCH').length, 1);
  const tree = server.calls.find((c) => c.path === '/git/trees').body;
  assert.equal(tree.base_tree, 't1');
  assert.ok(tree.tree.some((e) => e.path === `src/content/${removed.id}.md` && e.sha === null));
  assert.ok(tree.tree.some((e) => e.path === 'public/media/test.png' && e.sha === 'image-blob'));
  assert.ok(tree.tree.every((e) => e.path !== 'unrelated.txt'));
  assert.deepEqual(server.calls.find((c) => c.path === '/git/commits').body.parents, ['h1']);
});
test('stale branch and unchanged draft cannot publish', async () => {
  const content = structuredClone(baseline);
  content.applications[0].name = 'Updated';
  const moved = gitServer({ moved: true });
  await assert.rejects(
    moved.client.publish(snapshot(), content, [], 'Edit', async () => {}),
    /sudah berubah/,
  );
  assert.ok(moved.calls.every((c) => c.method === 'GET'));
  const unchanged = gitServer();
  await assert.rejects(
    unchanged.client.publish(snapshot(), baseline, [], 'No change', async () => {}),
    /Tidak ada perubahan/,
  );
  assert.ok(unchanged.calls.every((c) => c.method === 'GET'));
});
test('unknown publication is reconciled, never automatically PATCHed twice', async () => {
  const content = structuredClone(baseline);
  content.applications[0].name = 'Updated';
  const lost = gitServer({ loseResponse: true });
  const saved = await lost.client.publish(snapshot(), content, [], 'Edit', async () => {});
  assert.equal(saved.sha, 'h2');
  assert.equal(lost.calls.filter((c) => c.method === 'PATCH').length, 1);
  const uncertain = gitServer({ unknown: true });
  let prepared = '';
  await assert.rejects(
    uncertain.client.publish(snapshot(), content, [], 'Edit', async (sha) => {
      prepared = sha;
    }),
    /Hasil simpan belum diketahui/,
  );
  assert.equal(prepared, 'h2');
  assert.equal(uncertain.calls.filter((c) => c.method === 'PATCH').length, 1);
});
test('failed local recovery persistence stops publication and missing images block writes', async () => {
  const content = structuredClone(baseline);
  content.applications[0].name = 'Updated';
  const server = gitServer();
  await assert.rejects(
    server.client.publish(snapshot(), content, [], 'Edit', async () => {
      throw new Error('Storage full');
    }),
    /Storage full/,
  );
  assert.ok(!server.calls.some((c) => c.method === 'PATCH'));
  const broken = gitServer();
  content.articles[content.documents[0].id] += '\n![Missing](media/missing.png)';
  await assert.rejects(
    broken.client.publish(snapshot(), content, [], 'Edit', async () => {}),
    /tidak ditemukan/,
  );
  assert.ok(broken.calls.every((c) => c.method === 'GET'));
});
test('loading GitHub reads a pinned snapshot and cannot write', async () => {
  const remote = snapshot();
  const raw = contentFiles(baseline);
  const paths = Object.keys(raw);
  const calls = [];
  const transport = async (url, options) => {
    const path = new URL(url).pathname.replace('/repos/bps6308/ipds', '');
    calls.push(options.method);
    if (path === '/git/ref/heads/main') return json({ object: { sha: 'h1' } });
    if (path === '/git/commits/h1') return json({ tree: { sha: 't1' } });
    if (path === '/git/trees/t1')
      return json({
        truncated: false,
        tree: paths.map((p) => ({
          path: p,
          sha: remote.files[p],
          type: 'blob',
          size: raw[p].length,
          mode: '100644',
        })),
      });
    if (path.startsWith('/git/blobs/')) {
      const p = paths.find((p) => remote.files[p] === path.split('/').pop());
      return json({ content: bytesBase64(new TextEncoder().encode(raw[p])), encoding: 'base64' });
    }
    throw new Error('Unexpected request');
  };
  const loaded = await new GitHubContentClient(repository, 'fake-test-token', transport).load();
  assert.equal(contentSignature(loaded.content), contentSignature(baseline));
  assert.ok(calls.every((c) => c === 'GET'));
});
import { syncPlan } from '../src/lib/content.ts';
test('login refreshes clean snapshots and protects edits, staged images and pending commits', () => {
  const saved = { baseline, content: structuredClone(baseline), images: [] };
  const latest = structuredClone(baseline);
  latest.applications[0].name = 'New version';
  assert.equal(syncPlan(saved, latest), 'replace');
  assert.equal(syncPlan({ ...saved, images: [{}] }, latest), 'confirm');
  saved.content.applications[0].name = 'Local edit';
  assert.equal(syncPlan(saved, baseline), 'keep');
  assert.equal(syncPlan(saved, latest), 'confirm');
  assert.equal(syncPlan({ ...saved, pendingCommit: 'pending' }, latest), 'recover');
});

import {
  mergeProposal,
  proposalPayload,
  payloadBytes,
  submissionLimit,
} from '../src/lib/content.ts';
import { articleExcerpt, matchesGuide } from '../src/lib/topics.ts';
test('pencarian isi menampilkan cuplikan pemisah', () => {
  const d = baseline.documents[0],
    searchText = baseline.articles[d.id];
  assert.equal(matchesGuide({ ...d, searchText }, 'PEMISAH'), true);
  assert.match(articleExcerpt(searchText, 'pemisah'), /pemisah/i);
  assert.equal(matchesGuide(d, 'pemisah'), false);
});
test('dua editor mengubah panduan berbeda, perubahan keduanya dipertahankan', () => {
  const [a, b] = baseline.documents;
  function edit(id, text) {
    const content = structuredClone(baseline);
    content.articles[id] += text;
    return proposalPayload({ baseline, content, images: [], version: 1 });
  }
  const p = edit(a.id, 'A'),
    q = edit(b.id, 'B');
  assert.equal(p.content.documents.length, 1);
  assert.equal(Object.keys(p.baseline.articles).length, 1);
  const one = mergeProposal(baseline, p),
    both = mergeProposal(one, q);
  assert.deepEqual(both, mergeProposal(mergeProposal(baseline, q), p));
  assert.equal(both.articles[a.id], baseline.articles[a.id] + 'A');
  assert.equal(both.articles[b.id], baseline.articles[b.id] + 'B');
  assert.throws(() => mergeProposal(one, edit(a.id, 'C')), /Konflik/);
});
test('pengajuan lama, tambah dan hapus tidak menimpa perubahan lain', () => {
  const content = structuredClone(baseline),
    a = content.applications.shift();
  content.applications.push({ ...a, id: 'tambahan' });
  const live = structuredClone(baseline);
  live.documents[0].minutes += 1;
  const next = mergeProposal(live, { version: 1, baseline, content, images: [] });
  assert.equal(next.documents[0].minutes, live.documents[0].minutes);
  assert.deepEqual(next.applications, content.applications);
  assert.throws(() => mergeProposal(next, { baseline, content }), /Konflik/);
});
test('ukuran menggunakan JSON UTF-8 dan hanya gambar terpakai', () => {
  const content = structuredClone(baseline),
    id = content.documents[1].id;
  const images = ['media/a.png', 'media/b.png'].map((path) => ({
    path,
    base64: 'a'.repeat(950000),
  }));
  content.articles[id] += '![💡](media/a.png)';
  const payload = proposalPayload({ content, baseline, images });
  assert.equal(payload.images.length, 1);
  assert.equal(payloadBytes(payload), Buffer.byteLength(JSON.stringify(payload)));
  assert.ok(payloadBytes(payload) < submissionLimit);
  content.articles[id] += '![B](media/b.png)';
  assert.ok(payloadBytes(proposalPayload({ content, baseline, images })) > submissionLimit);
});
