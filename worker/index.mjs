import { googleLogin, teamRoute } from './team.mjs';
const root = '/repos/bps6308/ipds';
const api = 'https://api.github.com';
const sha = /^[0-9a-f]{40}$/;
const readPath =
  /^\/(git\/(ref\/heads\/main|blobs\/[a-f0-9]{40}|commits\/[a-f0-9]{40}|trees\/[a-f0-9]{40}\?recursive=1)|compare\/[a-f0-9]{40}\.\.\.[a-f0-9]{40})$/;
const doc = /^src\/content\/[a-z0-9-]+\.md$/;
const media = /^public\/media\/[a-z0-9-]+\.(png|jpg|webp|gif)$/;
const encode = (s) => new TextEncoder().encode(s);
const base64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b)));
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const fail = (status) => {
  throw new Response(null, { status });
};
async function keys(raw) {
  const data = bytes(raw);
  return {
    id: base64(await crypto.subtle.digest('SHA-256', data)),
    key: await crypto.subtle.importKey('raw', data, 'AES-GCM', false, ['encrypt', 'decrypt']),
  };
}
function entry(e) {
  if (e?.type !== 'blob' || e.mode !== '100644' || typeof e.path !== 'string') fail(400);
  const { path } = e;
  const target = { path, type: 'blob', mode: '100644' };
  if (media.test(path) && typeof e.sha === 'string' && sha.test(e.sha))
    return { ...target, sha: e.sha };
  if ((doc.test(path) || media.test(path)) && e.sha === null) return { ...target, sha: null };
  if (
    (doc.test(path) || ['src/data/applications.json', 'src/data/documents.json'].includes(path)) &&
    typeof e.content === 'string' &&
    e.content.length <= 2000000
  )
    return { ...target, content: e.content };
  fail(400);
}
async function handle(req, env, transport) {
  const { pathname, search } = new URL(req.url);
  const method = req.method;
  const sql = (q, ...args) => env.DB.prepare(q).bind(...args);
  if (method === 'OPTIONS') return new Response(null, { status: 204 });
  if (!env.CLIENT_ID || !env.CLIENT_SECRET) fail(503);
  if (pathname === '/config' && method === 'GET')
    return Response.json({
      client: env.CLIENT_ID,
      site: env.SITE,
      google: env.GOOGLE_CLIENT_SECRET ? env.GOOGLE_CLIENT_ID : undefined,
    });
  const json = async () => {
    if (req.headers.get('Content-Type') !== 'application/json') fail(400);
    return req.json().catch(() => fail(400));
  };
  if (pathname === '/google' && method === 'POST')
    return googleLogin(env, transport, sql, await json(), async () => {
      const session = base64(crypto.getRandomValues(new Uint8Array(32)));
      return { session, id: (await keys(session)).id };
    });
  let token;
  async function github(path, body, verb = 'GET') {
    const response = await transport(api + path, {
      method: verb,
      redirect: 'manual',
      headers: {
        'User-Agent': 'ipds-admin',
        Authorization: 'Bearer ' + token,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) fail(response.status < 400 ? 502 : response.status);
    return response;
  }
  async function access() {
    const repo = await (await github(root)).json();
    if (repo.permissions?.push !== true || repo.private !== false) fail(403);
  }
  if (pathname === '/exchange' && method === 'POST') {
    const { code, verifier } = await json();
    if (
      typeof code !== 'string' ||
      !code ||
      code.length > 256 ||
      typeof verifier !== 'string' ||
      !/^[a-f0-9]{64}$/.test(verifier)
    )
      fail(400);
    const response = await transport('https://github.com/login/oauth/access_token', {
      method: 'POST',
      redirect: 'manual',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'ipds-admin',
      },
      body: JSON.stringify({
        client_id: env.CLIENT_ID,
        client_secret: env.CLIENT_SECRET,
        redirect_uri: env.SITE,
        code,
        code_verifier: verifier,
      }),
    });
    const grant = await response.json();
    if (!response.ok || !grant.access_token) fail(401);
    token = grant.access_token;
    const user = await (await github('/user')).json();
    if (!Number.isSafeInteger(user.id) || !user.login) fail(403);
    await access();
    const session = base64(crypto.getRandomValues(new Uint8Array(32)));
    const { id, key } = await keys(session);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const secret =
      base64(iv) + base64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encode(token)));
    const expires = Date.now() + 3600000;
    await sql('INSERT INTO sessions(id,secret,expires) VALUES(?,?,?)', id, secret, expires).run();
    return Response.json({ id: user.id, login: user.login, session, expires });
  }
  const bearer = req.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9+/]{43}=)$/)?.[1];
  if (!bearer) fail(401);
  const { id, key } = await keys(bearer);
  if (pathname === '/team/logout' && method === 'POST') {
    await sql('DELETE FROM team_sessions WHERE id=?', id).run();
    return Response.json({ ok: true });
  }
  const route = async (actor) => {
    const path = pathname.slice(5);
    if (
      path === '/proposals' ||
      path === '/private' ||
      path.startsWith('/private/') ||
      path === '/vault'
    ) {
      if (!['admin', 'editor'].includes(actor.role)) fail(403);
      if (path === '/vault' && !actor.subject) fail(403);
      const owner = Number(env.SHARED_VAULT_GITHUB_ID);
      if (path === '/vault' && (!Number.isSafeInteger(owner) || owner <= 0)) fail(503);
      if (path !== '/proposals') return storage(path, method, search, sql, json, owner, actor);
      const admin = actor.role === 'admin';
      if (method === 'GET')
        return Response.json(
          (
            await sql(
              'SELECT id,author,kind,title,status,created,reviewer FROM proposals ' +
                (admin ? '' : 'WHERE author=? ') +
                'ORDER BY created DESC',
              ...(admin ? [] : [actor.email]),
            ).all()
          ).results,
        );
      if (method !== 'POST') fail(405);
      const { action, id, title, payload } = await json();
      if (action === 'submit') return submit(sql, actor, 'public', title, payload);
      if (typeof id !== 'string') fail(400);
      const row = await sql('SELECT * FROM proposals WHERE id=?', id).first();
      if (!row || (!admin && row.author !== actor.email)) fail(403);
      if (action === 'view') return Response.json(JSON.parse(row.payload));
      if (!admin || !['approve', 'reject'].includes(action)) fail(403);
      if (row.status !== 'pending') fail(409);
      if (action === 'approve' && row.kind === 'vault' && JSON.parse(row.payload).owner !== owner)
        fail(409);
      let updated;
      try {
        updated = await sql(
          "UPDATE proposals SET status=?,reviewer=? WHERE id=? AND status='pending' RETURNING id",
          action === 'approve' ? 'approved' : 'rejected',
          actor.email,
          id,
        ).first();
      } catch (e) {
        if (String(e).includes('stale_review')) fail(409);
        throw e;
      }
      if (!updated) fail(409);
      return Response.json({ ok: true });
    }
    return teamRoute(pathname, method, sql, json, actor);
  };
  const team = pathname === '/team' || pathname.startsWith('/team/');
  if (team) {
    const actor = await sql(
      'SELECT m.email,m.role,m.subject FROM members m JOIN team_sessions s ON m.subject=s.subject AND m.generation=s.generation WHERE s.id=? AND s.expires>?',
      id,
      Date.now(),
    ).first();
    if (actor) return route(actor);
  }
  if (pathname === '/logout' && method === 'POST') {
    await sql('DELETE FROM sessions WHERE id=?', id).run();
    return new Response(null, { status: 204 });
  }
  const row = await sql('SELECT * FROM sessions WHERE id=? AND expires>?', id, Date.now()).first();
  if (!row) fail(401);
  token = new TextDecoder().decode(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes(row.secret.slice(0, 16)) },
      key,
      bytes(row.secret.slice(16)),
    ),
  );
  if (team) {
    await access();
    const user = await (await github('/user')).json();
    if (user.login !== 'bps6308') fail(403);
    return route({ role: 'admin', email: '@bps6308' });
  }
  if (pathname === '/vault' || pathname === '/private' || pathname.startsWith('/private/')) {
    await access();
    const owner = pathname === '/vault' ? (await (await github('/user')).json()).id : 1;
    if (!Number.isSafeInteger(owner) || owner <= 0) fail(403);
    return storage(pathname, method, search, sql, json, owner);
  }
  if (!pathname.startsWith('/api' + root + '/')) fail(404);
  const path = pathname.slice(4 + root.length) + search;
  if (method === 'GET' && readPath.test(path)) {
    if (path === '/git/ref/heads/main') await access();
    return github(root + path);
  }
  if (!['POST', 'PATCH'].includes(method)) fail(405);
  const body = await json();
  await access();
  const write = async (data) => (await github(root + path, data, method)).json();
  if (
    method === 'POST' &&
    path === '/git/blobs' &&
    typeof body.content === 'string' &&
    body.content.length <= 2700000 &&
    body.encoding === 'base64'
  ) {
    return Response.json({ sha: (await write({ content: body.content, encoding: 'base64' })).sha });
  }
  // Bind every published commit to a server-checked base tree and managed paths.
  if (method === 'POST' && path === '/git/trees' && Array.isArray(body.tree) && body.tree.length) {
    const tree = body.tree.map(entry);
    const head = (await (await github(root + '/git/ref/heads/main')).json()).object.sha;
    const base = (await (await github(root + '/git/commits/' + head)).json()).tree.sha;
    if (base !== body.base_tree) fail(409);
    const result = await write({ base_tree: base, tree });
    await sql(
      'UPDATE sessions SET head=?,tree=?,prepared=NULL WHERE id=?',
      head,
      result.sha,
      id,
    ).run();
    return Response.json({ sha: result.sha });
  }
  if (method === 'POST' && path === '/git/commits') {
    if (
      !row.tree ||
      body.tree !== row.tree ||
      body.parents?.[0] !== row.head ||
      typeof body.message !== 'string'
    )
      fail(409);
    const result = await write({ tree: row.tree, parents: [row.head], message: body.message });
    await sql(
      'UPDATE sessions SET prepared=? WHERE id=? AND tree=? AND head=?',
      result.sha,
      id,
      row.tree,
      row.head,
    ).run();
    return Response.json({ sha: result.sha });
  }
  if (method === 'PATCH' && path === '/git/refs/heads/main') {
    if (!row.prepared || body.sha !== row.prepared || body.force !== false) fail(409);
    return Response.json(await write({ sha: row.prepared, force: false }));
  }
  fail(403);
}
export function createWorker(transport = fetch) {
  return {
    async scheduled(_, env) {
      await env.DB.prepare('DELETE FROM sessions WHERE expires<=?').bind(Date.now()).run();
      await env.DB.prepare('DELETE FROM team_sessions WHERE expires<=?').bind(Date.now()).run();
    },
    async fetch(req, env) {
      const origin = new URL(env.SITE).origin;
      if (req.headers.get('Origin') !== origin) return new Response(null, { status: 403 });
      let result;
      try {
        result = await handle(req, env, transport);
      } catch (e) {
        result = e instanceof Response ? e : new Response(null, { status: 502 });
      }
      return new Response(result.body, {
        status: result.status,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-GitHub-Api-Version',
          'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
          Vary: 'Origin',
        },
      });
    },
  };
}
export default createWorker();

async function submit(sql, actor, kind, title, payload) {
  if (
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 200 ||
    !payload ||
    typeof payload !== 'object'
  )
    fail(400);
  const data = JSON.stringify(payload);
  if (encode(data).length > 1850000) fail(413);
  await sql(
    'INSERT INTO proposals(id,author,kind,title,payload,created) VALUES(?,?,?,?,?,?)',
    crypto.randomUUID(),
    actor.email,
    kind,
    title,
    data,
    Date.now(),
  ).run();
  return Response.json({ ok: true });
}
async function storage(pathname, method, search, sql, json, owner, actor) {
  const editorial = !!actor;
  if (pathname === '/vault') {
    if (search) fail(400);

    if (method === 'GET') {
      const vault = await sql(
        'SELECT revision,ciphertext FROM vaults WHERE github_id=?',
        owner,
      ).first();
      return Response.json(vault ?? { revision: 0, ciphertext: null });
    }
    if (method !== 'POST') fail(405);
    const payload = await json();
    if (!payload || Object.keys(payload).length !== 2) fail(400);
    const { revision, ciphertext } = payload;
    if (!Number.isSafeInteger(revision) || revision < 0 || typeof ciphertext !== 'string')
      fail(400);
    if (ciphertext.length > 1500000) fail(413);
    let envelope;
    try {
      envelope = JSON.parse(ciphertext);
    } catch {
      fail(400);
    }
    const valid = (v) =>
      typeof v === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(v) && v.length % 4 === 0;
    if (
      envelope?.version !== 1 ||
      !valid(envelope.salt) ||
      envelope.salt.length !== 24 ||
      !envelope.salt.endsWith('==') ||
      !valid(envelope.iv) ||
      envelope.iv.length !== 16 ||
      envelope.iv.includes('=') ||
      !valid(envelope.data) ||
      envelope.data.length < 24
    )
      fail(400);
    const { version, salt, iv, data } = envelope;
    if (ciphertext !== JSON.stringify({ version, salt, iv, data })) fail(400);
    if (editorial) {
      const current = await sql(
        'SELECT revision,ciphertext FROM vaults WHERE github_id=?',
        owner,
      ).first();
      if (!current || current.revision !== revision || JSON.parse(current.ciphertext).salt !== salt)
        fail(409);
      if (actor.role === 'editor')
        return submit(sql, actor, 'vault', 'Perubahan brankas', { owner, revision, ciphertext });
    }
    const result =
      revision === 0
        ? await sql(
            'INSERT OR IGNORE INTO vaults(github_id,revision,ciphertext) VALUES(?,1,?)',
            owner,
            ciphertext,
          ).run()
        : await sql(
            'UPDATE vaults SET ciphertext=?,revision=revision+1 WHERE github_id=? AND revision=?',
            ciphertext,
            owner,
            revision,
          ).run();
    if (!(result.meta?.changes ?? result.changes)) fail(409);
    return Response.json({ revision: revision + 1 });
  }
  if (pathname === '/private' || pathname.startsWith('/private/')) {
    if (pathname === '/private' && method === 'GET') {
      const list = await sql(
        'SELECT id,title,category,subcategory,version,updated FROM private_docs ORDER BY updated DESC LIMIT ?',
        5000,
      ).all();
      return Response.json(list.results);
    }
    const id = pathname.slice(9);
    if (!/^[a-f0-9-]{36}$/.test(id)) fail(400);
    if (method === 'GET') {
      const doc = await sql('SELECT * FROM private_docs WHERE id=?', id).first();
      if (!doc) fail(404);
      return Response.json({ ...doc, images: JSON.parse(doc.images) });
    }
    if (method !== 'POST') fail(405);
    const {
      title,
      body,
      images,
      version,
      remove,
      category = 'Umum',
      subcategory = '',
    } = await json();
    if (
      typeof category !== 'string' ||
      !category.trim() ||
      category.length > 80 ||
      typeof subcategory !== 'string' ||
      subcategory.length > 80
    )
      fail(400);
    if (!Number.isSafeInteger(version) || version < 0) fail(400);
    let result;
    const suggest = () =>
      submit(sql, actor, 'private', title || id, {
        id,
        version,
        remove: remove === true,
        title,
        body,
        images,
        category,
        subcategory,
      });
    if (editorial && actor.role === 'editor' && remove === true) {
      const existing = await sql(
        'SELECT title FROM private_docs WHERE id=? AND version=?',
        id,
        version,
      ).first();
      if (!existing) fail(409);
      return submit(sql, actor, 'private', existing.title, {
        id,
        version,
        title: existing.title,
        remove: true,
      });
    }
    if (remove === true)
      result = await sql('DELETE FROM private_docs WHERE id=? AND version=?', id, version).run();
    else {
      if (
        typeof title !== 'string' ||
        !title.trim() ||
        title.length > 150 ||
        typeof body !== 'string' ||
        !body.trim() ||
        body.length > 80000 ||
        !images ||
        typeof images !== 'object' ||
        Array.isArray(images)
      )
        fail(400);
      const data = JSON.stringify(images);
      if (data.length > 1450000) fail(413);
      for (const [path, value] of Object.entries(images)) {
        if (
          !media.test('public/' + path) ||
          !body.includes(path) ||
          typeof value !== 'string' ||
          !/^data:image\/(jpeg|png|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
        )
          fail(400);
      }
      if (editorial && actor.role === 'editor') return suggest();
      result =
        version === 0
          ? await sql(
              'INSERT OR IGNORE INTO private_docs(id,title,body,images,version,category,subcategory,updated) VALUES(?,?,?,?,1,?,?,?)',
              id,
              title,
              body,
              data,
              category.trim(),
              subcategory.trim(),
              Date.now(),
            ).run()
          : await sql(
              'UPDATE private_docs SET title=?,body=?,images=?,version=version+1,category=?,subcategory=?,updated=? WHERE id=? AND version=?',
              title,
              body,
              data,
              category.trim(),
              subcategory.trim(),
              Date.now(),
              id,
              version,
            ).run();
    }
    if (!(result.meta?.changes ?? result.changes)) fail(409);
    return Response.json({ ok: true });
  }
}
