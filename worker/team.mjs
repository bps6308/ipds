const deny = (status = 403) => {
  throw new Response(null, { status });
};
const reply = (data) => Response.json(data);
const valid = (s, n) => typeof s === 'string' && s.trim() && s.length <= n;
export async function googleLogin(env, transport, sql, body, makeSession) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) deny(503);
  if (!valid(body?.code, 2048) || !/^[a-f0-9]{64}$/.test(body.verifier)) deny(400);
  const response = await transport('https://oauth2.googleapis.com/token', {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      code: body.code,
      code_verifier: body.verifier,
      redirect_uri: env.SITE,
      grant_type: 'authorization_code',
    }).toString(),
  });
  if (!response.ok) deny(401);
  const { access_token } = await response.json();
  if (!access_token) deny(401);
  const info = await transport('https://openidconnect.googleapis.com/v1/userinfo', {
    redirect: 'manual',
    headers: { Authorization: 'Bearer ' + access_token },
  });
  if (!info.ok) deny(401);
  const user = await info.json();
  if (user.email_verified !== true || !valid(user.email, 254) || !valid(user.sub, 255)) deny();
  const email = user.email.toLowerCase();
  // Only bind email invitations when Google is authoritative for that address.
  if (!email.endsWith('@gmail.com') && !user.hd) deny();
  const member = await sql(
    'UPDATE members SET subject=? WHERE email=? AND (subject IS NULL OR subject=?) RETURNING role,generation',
    user.sub,
    email,
    user.sub,
  ).first();
  if (!member) deny();
  const { session, id } = await makeSession();
  const expires = Date.now() + 3600000;
  await sql(
    'INSERT INTO team_sessions VALUES(?,?,?,?)',
    id,
    user.sub,
    member.generation,
    expires,
  ).run();
  return reply({ session, expires, login: email, provider: 'google', role: member.role });
}
export async function teamRoute(path, method, sql, json, actor) {
  const admin = actor.role === 'admin';
  if (path === '/team' && method === 'GET') {
    const drafts = await sql(
      'SELECT * FROM team_drafts ' +
        (actor.role === 'reader' ? 'WHERE shared=1 ' : '') +
        'ORDER BY updated DESC',
    ).all();
    const members = admin
      ? (
          await sql(
            'SELECT email,role,subject IS NOT NULL AS active FROM members ORDER BY email',
          ).all()
        ).results
      : [];
    return reply({ role: actor.role, members, drafts: drafts.results });
  }
  if (method !== 'POST') deny(405);
  if (path === '/team/member') {
    if (!admin) deny();
    const { email, role } = await json();
    if (
      !valid(email, 254) ||
      !/^\S+@[^@\s]+\.\S+$/.test(email) ||
      email !== email.trim().toLowerCase() ||
      email === actor.email
    )
      deny(400);
    if (role === 'remove') await sql('DELETE FROM members WHERE email=?', email).run();
    else {
      if (!['reader', 'editor', 'admin'].includes(role)) deny(400);
      await sql(
        'INSERT INTO members(email,role,generation) VALUES(?,?,?) ON CONFLICT(email) DO UPDATE SET role=excluded.role,generation=excluded.generation',
        email,
        role,
        crypto.randomUUID(),
      ).run();
    }
    return reply({ ok: true });
  }
  if (path !== '/team/draft' || actor.role === 'reader') deny();
  const d = await json();
  if (!Number.isSafeInteger(d.version) || d.version < 0 || !valid(d.id, 64)) deny(400);
  if (d.remove) {
    if (!admin) deny();
    if (
      !(await sql(
        'DELETE FROM team_drafts WHERE id=? AND version=? RETURNING id',
        d.id,
        d.version,
      ).first())
    )
      deny(409);
    return reply({ ok: true });
  }
  if (
    !['app', 'doc'].includes(d.kind) ||
    !valid(d.title, 100) ||
    !valid(d.category, 60) ||
    !valid(d.body, d.kind === 'app' ? 240 : 60000)
  )
    deny(400);
  if (
    d.kind === 'app' &&
    (!valid(d.url, 2048) || !URL.canParse(d.url) || new URL(d.url).protocol !== 'https:')
  )
    deny(400);
  const fields = [
    d.kind,
    d.title,
    d.body,
    d.category,
    d.kind === 'app' ? d.url : '',
    actor.email,
    Number(admin && d.kind === 'doc' && d.shared === true),
    Date.now(),
    d.id,
  ];
  const saved =
    d.version === 0
      ? await sql(
          'INSERT INTO team_drafts(kind,title,body,category,url,author,shared,updated,id,version) VALUES(?,?,?,?,?,?,?,?,?,1) ON CONFLICT DO NOTHING RETURNING id',
          ...fields,
        ).first()
      : await sql(
          'UPDATE team_drafts SET kind=?,title=?,body=?,category=?,url=?,author=?,shared=?,updated=?,version=version+1 WHERE id=? AND version=? AND (shared=0 OR ?=1) RETURNING id',
          ...fields,
          d.version,
          Number(admin),
        ).first();
  if (!saved) deny(409);
  return reply({ ok: true });
}
