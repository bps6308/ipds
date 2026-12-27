import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { unlock, type Credential } from '@/lib/vault';
type OpenBox = Awaited<ReturnType<typeof unlock>>;
import { vaultRequest, type Session, type CloudVault } from '@/lib/auth';
export function Vault({ session }: { session: Session }) {
  const [legacy] = useState(() => localStorage.getItem('ipds-vault-v1-' + session.id));
  const [remote, setRemote] = useState<CloudVault | null>(null);
  const [backup, setBackup] = useState('');
  const stored = remote?.ciphertext;
  const [retry, setRetry] = useState(0);
  const [box, setBox] = useState<OpenBox | null>(null),
    [editing, setEditing] = useState<Credential | null>(null),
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
      await persist(await box.seal(items), remote.revision);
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
    <section className="secure-panel">
      <h2>Brankas kata sandi</h2>
      <p>
        Akun @{session.login} · Tersinkron melalui Cloudflare D1 saat menyimpan. Buka ulang untuk
        mengambil perubahan perangkat lain. Enkripsi dan dekripsi dilakukan di perangkat ini.
        Terkunci saat tab disembunyikan atau setelah 3 menit tanpa aktivitas. Unduh cadangan setelah
        perubahan. Kehilangan kata sandi utama berarti isi brankas tidak bisa dipulihkan.
      </p>
      <p>
        Gunakan perangkat pribadi. Untuk akun penting, gunakan pengelola kata sandi yang telah
        diaudit.
      </p>
      {message && <p role="status">{message}</p>}
      {!remote ? (
        <Button disabled={busy} onClick={reload}>
          {message ? 'Coba lagi' : 'Memuat brankas…'}
        </Button>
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
          <div className="secure-actions">
            <Button variant="outline" onClick={reload}>
              Kunci dan muat ulang
            </Button>
            <Button variant="outline" onClick={() => download()}>
              Unduh cadangan terenkripsi
            </Button>
          </div>
          {editing ? (
            <form
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault();
                void update([...box.items.filter((i) => i.id !== editing.id), editing]);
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
                Nama pengguna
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
                <Button type="submit">Simpan</Button>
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
              <Button
                onClick={() =>
                  setEditing({ id: crypto.randomUUID(), name: '', user: '', password: '' })
                }
              >
                Tambah akun
              </Button>
              {box.items.map((item) => (
                <div className="secure-row" key={item.id}>
                  <strong>
                    {item.name} · {item.user}
                  </strong>
                  <Button variant="outline" onClick={() => setEditing(item)}>
                    Buka / edit
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      if (confirm('Hapus akun ' + item.name + ' dari brankas?'))
                        void update(box.items.filter((i) => i.id !== item.id));
                    }}
                  >
                    Hapus
                  </Button>
                </div>
              ))}
            </>
          )}
        </fieldset>
      )}
    </section>
  );
}
