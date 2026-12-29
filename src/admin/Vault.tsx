import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { unlock, loginUrl, accountPage, type Credential } from '@/lib/vault';
import {
  Star,
  ExternalLink,
  Copy,
  UserRound,
  Eye,
  EyeOff,
  Pencil,
  Trash2,
  Plus,
  LockKeyhole,
  Search,
  Download,
} from 'lucide-react';
type OpenBox = Awaited<ReturnType<typeof unlock>>;
import { vaultRequest, type Session, type CloudVault } from '@/lib/auth';
export function Vault({ session }: { session: Session }) {
  const proposing = session.role === 'editor';
  const [legacy] = useState(() =>
    session.provider ? null : localStorage.getItem('ipds-vault-v1-' + session.id),
  );
  const [remote, setRemote] = useState<CloudVault | null>(null);
  const [backup, setBackup] = useState('');
  const stored = remote?.ciphertext;
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState(''),
    [page, setPage] = useState(1),
    [shown, setShown] = useState('');
  const [box, setBox] = useState<OpenBox | null>(null);
  const items = box?.items ?? [];
  const { rows, total, current, pages, reused } = accountPage(items, query, filter, page);
  const categories = Array.from(
    new Set(['Kedinasan', 'Pribadi', ...items.map((i) => i.category || 'Umum')]),
  );
  function resetList() {
    setQuery('');
    setFilter('');
    setPage(1);
    setShown('');
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage('Tersalin. Bersihkan papan klip setelah digunakan.');
    } catch {
      setMessage('Tidak dapat menyalin.');
    }
  }
  const [editing, setEditing] = useState<Credential | null>(null),
    [visible, setVisible] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    vaultRequest(session)
      .then((v) => {
        if (active) setRemote(v);
      })
      .catch(() => {
        if (active) setMessage('Gagal memuat D1. Periksa sesi dan koneksi lalu coba lagi.');
      });
    return () => {
      active = false;
    };
  }, [session, retry]);
  const lockCount = useRef(0);
  function lock() {
    resetList();
    lockCount.current++;
    setBox(null);
    setEditing(null);
    setVisible(false);
    setMessage('');
  }
  useEffect(() => {
    if (!box) return;
    let timer: number;
    const reset = () => {
      clearTimeout(timer);
      timer = window.setTimeout(lock, 180000);
    };
    const hide = () => {
      if (document.hidden) lock();
    };
    reset();
    window.addEventListener('keydown', reset);
    window.addEventListener('pointerdown', reset);
    document.addEventListener('visibilitychange', hide);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', reset);
      window.removeEventListener('pointerdown', reset);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [box]);
  function reload() {
    lock();
    setRemote(null);
    setRetry((n) => n + 1);
  }
  async function persist(data: string, revision: number) {
    const saved = await vaultRequest(session, { revision, ciphertext: data });
    setRemote(saved);
  }
  async function update(items: Credential[]) {
    if (!box || !remote) return;
    const initialLock = lockCount.current;
    setBusy(true);
    try {
      const ciphertext = await box.seal(items);
      if (proposing) {
        await vaultRequest(session, { revision: remote.revision, ciphertext });
        setEditing(null);
        setShown('');
        setVisible(false);
        setMessage(
          'Draf terenkripsi dikirim. Tunggu persetujuan sebelum mengajukan perubahan lain.',
        );
        return;
      }
      await persist(ciphertext, remote.revision);
      setShown('');
      if (editing) resetList();
      if (!document.hidden && lockCount.current === initialLock) setBox({ ...box, items });
      setEditing(null);
      setVisible(false);
      setMessage('Tersinkron ke Cloudflare D1.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Gagal menyimpan.');
    } finally {
      setBusy(false);
    }
  }
  function download(content = stored) {
    if (!content) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    a.download = 'ipds-brankas-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <section className={box ? 'secure-panel vault-open' : 'secure-panel'}>
      <div className="vault-bar">
        <h2>
          {box
            ? editing
              ? 'Detail akun'
              : items.length + ' akun'
            : stored
              ? 'Buka brankas'
              : 'Brankas kata sandi'}
        </h2>
        {box && (
          <div className="secure-actions">
            <Button variant="outline" disabled={busy} onClick={() => download()}>
              <Download /> Cadangan
            </Button>
            <Button variant="outline" onClick={reload}>
              <LockKeyhole /> Kunci
            </Button>
            {!editing && (
              <Button
                disabled={busy}
                onClick={() => {
                  setShown('');
                  setEditing({ id: crypto.randomUUID(), name: '', user: '', password: '' });
                }}
              >
                <Plus /> Tambah akun
              </Button>
            )}
          </div>
        )}
      </div>
      <p>
        {proposing ? 'Brankas bersama · Perubahan perlu persetujuan admin' : '@' + session.login} ·
        Enkripsi di perangkat ini · Terkunci saat tab disembunyikan atau setelah 3 menit tanpa
        aktivitas.
      </p>
      <details className="vault-info">
        <summary>Sinkronisasi dan keamanan</summary>
        <p>
          Akun @{session.login} ·{' '}
          {proposing
            ? 'Draf terenkripsi menunggu persetujuan admin di D1.'
            : 'Tersinkron melalui Cloudflare D1 saat menyimpan.'}{' '}
          Buka ulang untuk mengambil perubahan perangkat lain. Enkripsi dan dekripsi dilakukan di
          perangkat ini. Terkunci saat tab disembunyikan atau setelah 3 menit tanpa aktivitas. Unduh
          cadangan setelah perubahan. Kehilangan kata sandi utama berarti isi brankas tidak bisa
          dipulihkan.
        </p>
        <p>
          Gunakan perangkat pribadi. Untuk akun penting, gunakan pengelola kata sandi yang telah
          diaudit.
        </p>
      </details>
      {message && <p role="status">{message}</p>}
      {!remote ? (
        <Button disabled={busy} onClick={reload}>
          {message ? 'Coba lagi' : 'Memuat brankas…'}
        </Button>
      ) : session.provider && !stored ? (
        <p>Brankas admin belum tersedia.</p>
      ) : !box ? (
        <>
          {legacy && (
            <div>
              <p>
                Brankas lokal lama tetap tersimpan di browser ini.{' '}
                {stored
                  ? 'Brankas D1 sudah ada. Salinan lokal tidak digabung otomatis.'
                  : 'Buka dan sinkronkan untuk mengirim salinan terenkripsi ke D1.'}
              </p>
              <Button variant="outline" onClick={() => download(legacy)}>
                Unduh cadangan lokal lama
              </Button>
            </div>
          )}
          <form
            autoComplete="off"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const data = new FormData(form);
              const master = String(data.get('master'));
              form.reset();
              if (!stored && !legacy && !backup && master !== data.get('repeat')) {
                setMessage('Konfirmasi tidak cocok.');
                return;
              }
              setBusy(true);
              try {
                const latest = await vaultRequest(session);
                if (latest.revision !== remote.revision) {
                  setRemote(latest);
                  setMessage('Versi baru dimuat. Masukkan kembali kata sandi utama.');
                  return;
                }
                const unlocked = await unlock(
                  master,
                  latest.ciphertext || legacy || backup || undefined,
                ).catch(() => {
                  throw Error('Kata sandi utama salah atau data tidak dapat dibuka.');
                });
                if (!latest.ciphertext) await persist(await unlocked.seal(unlocked.items), 0);
                else setRemote(latest);
                setBackup('');
                if (!document.hidden) setBox(unlocked);
                setMessage('');
              } catch (e) {
                setMessage(e instanceof Error ? e.message : 'Gagal membuka brankas.');
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Kata sandi utama
              <Input
                name="master"
                type="password"
                minLength={14}
                required
                autoComplete="new-password"
                placeholder="Minimal 14 karakter"
              />
            </label>
            {!stored && !legacy && !backup && (
              <label>
                Ulangi kata sandi utama
                <Input type="password" name="repeat" required autoComplete="new-password" />
              </label>
            )}
            <Button disabled={busy} type="submit">
              {busy
                ? 'Memproses…'
                : stored
                  ? 'Buka brankas'
                  : legacy
                    ? 'Buka dan sinkronkan ke D1'
                    : backup
                      ? 'Pulihkan cadangan'
                      : 'Buat brankas terenkripsi di D1'}
            </Button>
            {!stored && !legacy && (
              <label>
                Atau pulihkan cadangan terenkripsi
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file && file.size > 5000000) {
                      setMessage('Maksimal 5 MB.');
                      return;
                    }
                    setBackup(file ? await file.text() : '');
                  }}
                />
              </label>
            )}
          </form>
          <Button variant="ghost" disabled={busy} onClick={reload}>
            Muat ulang dari D1
          </Button>
        </>
      ) : (
        <fieldset disabled={busy}>
          {editing ? (
            <form
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault();
                if (editing.url && !loginUrl(editing.url)) {
                  setMessage('Masukkan URL http atau https tanpa nama pengguna dan kata sandi.');
                  return;
                }
                void update([
                  ...box.items.filter((i) => i.id !== editing.id),
                  {
                    ...editing,
                    url: loginUrl(editing.url),
                    category: editing.category?.trim() || 'Umum',
                  },
                ]);
              }}
            >
              <label>
                Layanan
                <Input
                  required
                  maxLength={100}
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                />
              </label>
              <label>
                URL login
                <Input
                  type="url"
                  placeholder="https://contoh.go.id/login"
                  autoComplete="off"
                  maxLength={2048}
                  value={editing.url ?? ''}
                  onChange={(e) => setEditing({ ...editing, url: e.target.value })}
                />
              </label>
              <label>
                Nama pengguna atau email
                <Input
                  autoComplete="off"
                  maxLength={250}
                  value={editing.user}
                  onChange={(e) => setEditing({ ...editing, user: e.target.value })}
                />
              </label>
              <label>
                Kata sandi
                <Input
                  required
                  maxLength={1024}
                  autoComplete="new-password"
                  type={visible ? 'text' : 'password'}
                  value={editing.password}
                  onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                />
              </label>
              <div className="secure-actions">
                <Button variant="outline" type="button" onClick={() => setVisible(!visible)}>
                  {visible ? 'Sembunyikan' : 'Lihat'}
                </Button>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      password: Array.from(
                        crypto.getRandomValues(new Uint8Array(24)),
                        (n) =>
                          'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[
                            n % 64
                          ],
                      ).join(''),
                    })
                  }
                >
                  Buat acak
                </Button>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(editing.password)
                      .then(() => setMessage('Tersalin. Bersihkan clipboard setelah digunakan.'))
                      .catch(() => setMessage('Tidak dapat menyalin.'))
                  }
                >
                  Salin
                </Button>
              </div>
              <label>
                Kategori
                <Input
                  list="vault-categories"
                  placeholder="Umum"
                  maxLength={60}
                  value={editing.category ?? ''}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                />
                <datalist id="vault-categories">
                  {categories.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </label>
              <label>
                Catatan
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={editing.notes ?? ''}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                />
              </label>
              <label style={{ display: 'flex' }}>
                <input
                  type="checkbox"
                  checked={!!editing.favorite}
                  onChange={(e) => setEditing({ ...editing, favorite: e.target.checked })}
                />{' '}
                Favorit
              </label>
              <div className="secure-actions">
                <Button type="submit">{proposing ? 'Ajukan ke admin' : 'Simpan'}</Button>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setVisible(false);
                  }}
                >
                  Batal
                </Button>
              </div>
            </form>
          ) : (
            <>
              <div className="vault-search">
                <Search size={17} />
                <Input
                  type="search"
                  autoComplete="off"
                  aria-label="Cari akun"
                  placeholder="Cari situs, URL, atau nama pengguna"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                    setShown('');
                  }}
                />
              </div>
              <div className="secure-actions">
                {[
                  ['', 'Semua'],
                  ['star', 'Favorit'],
                  ['reuse', 'Sandi berulang'],
                  ...categories.map((c) => ['cat:' + c, c]),
                ].map(([key, title]) => (
                  <Button
                    key={key}
                    size="sm"
                    variant={filter === key ? 'default' : 'outline'}
                    aria-pressed={filter === key}
                    onClick={() => {
                      setFilter(key);
                      setPage(1);
                      setShown('');
                    }}
                  >
                    {title}
                  </Button>
                ))}
              </div>
              <div>
                {!rows.length && (
                  <p className="vault-empty">
                    {items.length ? 'Tidak ada akun yang cocok.' : 'Tambahkan akun pertama Anda.'}
                  </p>
                )}
                {rows.map((item) => {
                  const url = loginUrl(item.url);
                  const reveal = shown === item.id;
                  const action = (
                    label: string,
                    icon: React.ReactNode,
                    run: () => void,
                    pressed?: boolean,
                  ) => (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={label + ' · ' + item.name}
                      title={label}
                      aria-pressed={pressed}
                      onClick={run}
                    >
                      {icon}
                    </Button>
                  );
                  return (
                    <article key={item.id} className="vault-row">
                      <div className="vault-name">
                        <span aria-hidden="true">{Array.from(item.name)[0]?.toUpperCase()}</span>
                        <div>
                          <strong>{item.name}</strong>
                          <small>
                            {url ? new URL(url).host : 'Tanpa tautan'} · {item.category || 'Umum'}
                          </small>
                        </div>
                      </div>
                      <div>
                        {item.user || '—'}
                        {reused(item) && <small className="vault-warning">Sandi berulang</small>}
                        {reveal && <code>{item.password}</code>}
                      </div>
                      <div className="vault-actions">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={'Favorit · ' + item.name}
                          title="Favorit"
                          aria-pressed={!!item.favorite}
                          onClick={() =>
                            void update(
                              items.map((i) =>
                                i.id === item.id ? { ...i, favorite: !i.favorite } : i,
                              ),
                            )
                          }
                        >
                          <Star fill={item.favorite ? 'currentColor' : 'none'} />
                        </Button>
                        {item.user &&
                          action('Salin username', <UserRound />, () => void copy(item.user))}
                        {action('Salin kata sandi', <Copy />, () => void copy(item.password))}
                        {action(
                          reveal ? 'Sembunyikan' : 'Lihat sandi',
                          reveal ? <EyeOff /> : <Eye />,
                          () => setShown(reveal ? '' : item.id),
                        )}
                        {url && (
                          <a
                            href={url}
                            target="_blank"
                            referrerPolicy="no-referrer"
                            rel="noopener noreferrer"
                            title={url}
                            aria-label={'Buka ' + new URL(url).host}
                          >
                            <ExternalLink size={16} />
                          </a>
                        )}
                        {action('Edit', <Pencil />, () => {
                          setShown('');
                          setEditing(item);
                        })}
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={'Hapus · ' + item.name}
                          title={proposing ? 'Ajukan penghapusan' : 'Hapus'}
                          onClick={() => {
                            if (
                              confirm(
                                (proposing ? 'Ajukan penghapusan ' : 'Hapus ') +
                                  item.name +
                                  ' (' +
                                  item.user +
                                  ') dari brankas?',
                              )
                            )
                              void update(items.filter((i) => i.id !== item.id));
                          }}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
              <div className="vault-bar">
                <small>
                  {total} akun · Halaman {current} dari {pages}
                </small>
                <div className="secure-actions">
                  <Button
                    variant="outline"
                    disabled={current === 1}
                    onClick={() => {
                      setPage(current - 1);
                      setShown('');
                    }}
                  >
                    Sebelumnya
                  </Button>
                  <Button
                    variant="outline"
                    disabled={current === pages}
                    onClick={() => {
                      setPage(current + 1);
                      setShown('');
                    }}
                  >
                    Berikutnya
                  </Button>
                </div>
              </div>{' '}
            </>
          )}
        </fieldset>
      )}
    </section>
  );
}
