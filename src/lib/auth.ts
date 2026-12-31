export const repository = { owner: 'bps6308', repo: 'ipds', branch: 'main' } as const;
export type Session = {
  id: number;
  login: string;
  session: string;
  expires: number;
  provider?: 'google';
  role?: 'reader' | 'editor' | 'admin';
};
const worker = (import.meta.env.VITE_AUTH_WORKER_URL || '').trim().replace(/\/+$/, '');
const site = new URL(import.meta.env.BASE_URL, location.origin).href;
const storageKey = 'ipds.oauth';
const sessionKey = 'ipds.admin:' + site;
export function forgetSession() {
  sessionStorage.removeItem('ipds.recovery.private');
  sessionStorage.removeItem('ipds.recovery.public');
  sessionStorage.removeItem(sessionKey);
}
function savedSession(): Session | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
    if (!value) return null;
    if (
      (value.provider === 'google' || (Number.isSafeInteger(value.id) && value.id > 0)) &&
      typeof value.login === 'string' &&
      typeof value.session === 'string' &&
      /^[A-Za-z0-9+/]{43}=$/.test(value.session) &&
      Number.isSafeInteger(value.expires) &&
      value.expires > Date.now() &&
      value.expires <= Date.now() + 3600000
    )
      return value;
  } catch {
    /* Ignore corrupt tab data. */
  }
  forgetSession();
  return null;
}
async function restore(value: Session) {
  try {
    const response = await request(
      value.provider === 'google' ? '/team' : '/api/repos/bps6308/ipds/git/ref/heads/main',
      {
        headers: { Authorization: 'Bearer ' + value.session },
      },
    );
    if (value.provider === 'google') value.role = (await response.json()).role;
  } catch (error) {
    forgetSession();
    throw error;
  }
  if (savedSession()?.session !== value.session)
    throw Error('Sesi berakhir. Silakan masuk kembali.');
  return value;
}
const random = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
export const configured = !!worker;
async function request(path: string, init?: RequestInit) {
  if (!worker || !/^https:\/\/[^/]+$|^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(worker))
    throw new Error('Alamat Worker belum dikonfigurasi dengan benar.');
  const response = await fetch(worker + path, {
    ...init,
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  });
  if (path === '/google' && response.status === 403)
    throw Error('Gunakan akun Gmail atau Google Workspace yang sudah diundang.');
  if (response.status === 413) throw Error('Pengajuan maksimal 1,85 MB. Kurangi ukuran gambar.');
  if (path.startsWith('/team') && !response.ok)
    throw Error(
      response.status === 409
        ? 'Versi berubah. Salin suntingan Anda lalu muat ulang.'
        : response.status === 401 || response.status === 403
          ? 'Periksa sesi dan izin anggota. Masuk kembali untuk memperbarui akses.'
          : 'Periksa data dan konfigurasi tim.',
    );
  if (response.status === 403)
    throw new Error(
      'Akses ditolak. Pastikan akun memiliki izin tulis di bps6308/ipds dan aplikasi disetujui organisasi.',
    );
  if (response.status === 401) throw new Error('Kode login tidak berlaku. Silakan masuk kembali.');
  if (!response.ok) throw new Error('Layanan login belum siap. Periksa konfigurasi Worker.');
  return response;
}
export async function googleConfigured() {
  const config = await (await request('/config')).json();
  return config.site === site && Boolean(config.google);
}
export async function signIn(google = false) {
  const config = await (await request('/config')).json();
  if (google && !config.google) throw Error('Login Google belum dikonfigurasi.');
  if (config.site !== site)
    throw new Error('Alamat portal tidak sesuai dengan pengaturan SITE di Worker.');
  const state = random(),
    verifier = random();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
  sessionStorage.setItem(
    storageKey,
    JSON.stringify({ state, verifier, google, time: Date.now(), route: location.hash }),
  );
  const params = new URLSearchParams({
    client_id: google ? config.google : config.client,
    redirect_uri: site,
    scope: google ? 'openid email' : 'public_repo',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  if (google) {
    params.set('response_type', 'code');
    params.set('prompt', 'select_account');
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + params);
  } else location.assign('https://github.com/login/oauth/authorize?' + params);
}
let pending: Promise<Session> | undefined;
export function captureLogin() {
  const query = new URLSearchParams(location.search);
  if (!query.has('state') || (!query.has('code') && !query.has('error'))) return;
  history.replaceState(null, '', site + '#admin');
  pending = (async () => {
    const saved = sessionStorage.getItem(storageKey);
    sessionStorage.removeItem(storageKey);
    const flow = saved && JSON.parse(saved);
    if (!flow || flow.state !== query.get('state') || Date.now() - flow.time > 600000)
      throw new Error('Permintaan login tidak cocok atau kedaluwarsa. Silakan coba lagi.');
    if (!query.get('code')) throw new Error('Login dibatalkan.');
    if (flow.route === '#admin/brankas' || flow.route === '#admin/privat')
      history.replaceState(null, '', site + flow.route);
    const response = await request(flow.google ? '/google' : '/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: query.get('code'), verifier: flow.verifier }),
    });
    const value: Session = { id: 0, ...(await response.json()) };
    sessionStorage.setItem(sessionKey, JSON.stringify(value));
    return value;
  })();
  void pending.catch(() => {});
}
export function takeLogin() {
  const result = pending;
  pending = undefined;
  if (result) return result;
  const saved = savedSession();
  return saved ? restore(saved) : undefined;
}
export function signOut(session: Session) {
  forgetSession();
  void request(session.provider === 'google' ? '/team/logout' : '/logout', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + session.session },
    keepalive: true,
  }).catch(() => {});
}
export async function teamRequest(session: Session, path = '', body?: unknown) {
  const response = await request('/team' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + session.session, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return response.json();
}
export const githubTransport: typeof fetch = (url, init) => {
  const prefix = 'https://api.github.com/repos/bps6308/ipds/';
  if (typeof url !== 'string' || !url.startsWith(prefix))
    throw new Error('Tujuan GitHub tidak diizinkan.');
  return fetch(worker + '/api' + url.slice('https://api.github.com'.length), init);
};
export const hasLogin = () => !!pending || !!savedSession();
export async function privateRequest<T>(
  session: Session,
  id = '',
  payload?: unknown,
  editorial = false,
): Promise<T> {
  const response = await fetch(
    worker + (editorial ? '/team/private' : '/private') + (id ? '/' + id : ''),
    {
      method: payload ? 'POST' : 'GET',
      headers: {
        Authorization: 'Bearer ' + session.session,
        ...(payload ? { 'Content-Type': 'application/json' } : {}),
      },
      body: payload ? JSON.stringify(payload) : undefined,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    },
  );
  if (!response.ok)
    throw new Error(
      response.status === 409
        ? 'Versi berubah. Muat ulang dokumen sebelum melanjutkan.'
        : response.status === 413
          ? 'Ukuran gambar terlalu besar.'
          : 'Akses dokumen privat gagal. Periksa sesi dan izin akses.',
    );
  return response.json();
}
export type CloudVault = { revision: number; ciphertext: string | null };
export async function vaultRequest(
  session: Session,
  change?: { revision: number; ciphertext: string },
): Promise<CloudVault> {
  const response = await fetch(worker + (session.provider ? '/team/vault' : '/vault'), {
    method: change ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + session.session,
      ...(change ? { 'Content-Type': 'application/json' } : {}),
    },
    body: change ? JSON.stringify(change) : undefined,
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok)
    throw Error(
      response.status === 409
        ? 'Perangkat lain sudah menyimpan perubahan. Salin perubahan Anda, lalu kunci dan muat ulang sebelum mengedit kembali.'
        : response.status === 413
          ? 'Brankas melebihi batas 1,5 MB.'
          : 'Sinkronisasi gagal. Periksa koneksi dan sesi login.',
    );
  const data = await response.json();
  if (change && session.role === 'editor' && data.ok === true)
    return { revision: change.revision, ciphertext: null };
  if (
    !Number.isSafeInteger(data.revision) ||
    data.revision < 0 ||
    (!change &&
      (data.revision === 0 ? data.ciphertext !== null : typeof data.ciphertext !== 'string'))
  )
    throw Error('Respons brankas tidak valid.');
  return { revision: data.revision, ciphertext: change?.ciphertext ?? data.ciphertext };
}
