import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { unlock, type Credential } from '@/lib/vault';
type OpenBox = Awaited<ReturnType<typeof unlock>>;
export function Vault({ account }: { account: number }) {
  const key = 'ipds-vault-v1-' + account;
  const [stored, setStored] = useState(() => localStorage.getItem(key)),
    [backup, setBackup] = useState('');
  const [box, setBox] = useState<OpenBox | null>(null),
    [editing, setEditing] = useState<Credential | null>(null),
    [visible, setVisible] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  function lock() {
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
  function persist(data: string) {
    if (localStorage.getItem(key) !== stored) throw Error('Data berubah di tab lain.');
    localStorage.setItem(key, data);
    setStored(data);
  }
  async function update(items: Credential[]) {
    if (!box) return;
    setBusy(true);
    try {
      persist(await box.seal(items));
      if (!document.hidden) setBox({ ...box, items });
      setEditing(null);
      setVisible(false);
      setMessage('Tersimpan di browser ini.');
    } catch {
      setMessage('Gagal menyimpan. Periksa ruang browser atau perubahan di tab lain.');
    } finally {
      setBusy(false);
    }
  }
  function download() {
    if (!stored) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([stored], { type: 'application/json' }));
    a.download = 'ipds-brankas-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <section className="secure-panel">
      <h2>Brankas kata sandi</h2>
      <p>
        Khusus akun dan browser ini. Terkunci saat tab disembunyikan atau setelah 3 menit tanpa
        aktivitas. Unduh cadangan setelah perubahan. Kehilangan kata sandi utama berarti isi brankas
        tidak bisa dipulihkan.
      </p>
      <p>
        Gunakan perangkat pribadi. Untuk akun penting, gunakan pengelola kata sandi yang telah
        diaudit.
      </p>
      {message && <p role="status">{message}</p>}
      {!box ? (
        <form
          autoComplete="off"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = new FormData(form);
            const master = String(data.get('master'));
            form.reset();
            if (!stored && !backup && master !== data.get('repeat')) {
              setMessage('Konfirmasi tidak cocok.');
              return;
            }
            setBusy(true);
            try {
              const unlocked = await unlock(master, stored || backup || undefined);
              if (!stored) persist(await unlocked.seal(unlocked.items));
              setBackup('');
              if (!document.hidden) setBox(unlocked);
              setMessage('');
            } catch {
              setMessage(
                'Tidak dapat membuka brankas. Periksa kata sandi, cadangan dan penyimpanan browser.',
              );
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
          {!stored && !backup && (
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
                : backup
                  ? 'Pulihkan cadangan'
                  : 'Buat brankas'}
          </Button>
          {!stored && (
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
      ) : (
        <fieldset disabled={busy}>
          <div className="secure-actions">
            <Button variant="outline" onClick={lock}>
              Kunci
            </Button>
            <Button variant="outline" onClick={download}>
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
