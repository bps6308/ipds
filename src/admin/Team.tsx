import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MarkdownContent } from '@/components/MarkdownContent';
import { teamRequest, type Session } from '@/lib/auth';

const roles = { reader: 'Pembaca internal', editor: 'Editor', admin: 'Admin' };
type Role = keyof typeof roles;
type Draft = {
  id: string;
  kind: 'app' | 'doc';
  title: string;
  body: string;
  category: string;
  url: string;
  shared: boolean | number;
  version: number;
  author?: string;
};
type Overview = {
  role: Role;
  members: { email: string; role: Role; active: number }[];
  drafts: Draft[];
};
export function Team({
  session,
  logout,
  publish,
}: {
  session: Session;
  logout?: () => void;
  publish?: (draft: Draft) => void;
}) {
  const [data, setData] = useState<Overview>();
  const [revision, refresh] = useState(0);
  const [draft, edit] = useState<Draft>();
  const [message, notify] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    teamRequest(session)
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active) {
          setData(undefined);
          notify(e.message);
        }
      });
    return () => {
      active = false;
    };
  }, [session, revision]);
  async function save(path: string, value: unknown) {
    setBusy(true);
    try {
      await teamRequest(session, path, value);
      edit(undefined);
      notify('Perubahan tersimpan.');
      refresh((n) => n + 1);
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Gagal menyimpan.');
    } finally {
      setBusy(false);
    }
  }
  const admin = data?.role === 'admin';
  const canEdit = admin || data?.role === 'editor';
  const options = Object.entries(roles).map(([key, label]) => (
    <option key={key} value={key}>
      {label}
    </option>
  ));
  return (
    <section className="secure-panel">
      <div className="vault-bar">
        <h2>Ruang tim</h2>
        {logout && (
          <Button variant="outline" onClick={logout}>
            Keluar
          </Button>
        )}
      </div>
      <p>
        {session.login} · {data ? roles[data.role] : 'Memeriksa akses'}
      </p>
      {message && <p role="status">{message}</p>}
      {!data && message && <Button onClick={() => refresh((n) => n + 1)}>Coba lagi</Button>}
      {data && (
        <fieldset disabled={busy}>
          {admin && !draft && (
            <details className="team-members">
              <summary>Kelola anggota ({data.members.length})</summary>
              <p>
                Daftarkan email Google, lalu bagikan tautan halaman admin kepada anggota. Undangan
                tidak dikirim otomatis. Editor dan admin dapat membaca semua dokumen privat dan
                mengunduh brankas terenkripsi. Siapa pun yang mengetahui kata sandi utama dapat
                membaca seluruh isinya.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const fields = new FormData(e.currentTarget);
                  const email = String(fields.get('email')).trim().toLowerCase();
                  const role = String(fields.get('role'));
                  if (data.members.some((m) => m.email === email)) {
                    notify('Alamat sudah terdaftar. Ubah peran di daftar anggota.');
                    return;
                  }
                  if (
                    role !== 'reader' &&
                    !confirm(
                      'Beri ' +
                        email +
                        ' akses semua dokumen privat dan brankas terenkripsi' +
                        (role === 'admin'
                          ? ' serta izin mengelola anggota dan menyetujui perubahan'
                          : '') +
                        '?',
                    )
                  )
                    return;
                  void save('/member', { email, role });
                }}
              >
                <label>
                  Email undangan
                  <Input type="email" name="email" required />
                </label>
                <label>
                  Peran<select name="role">{options}</select>
                </label>
                <Button type="submit">Tambah anggota</Button>
              </form>
              {data.members.map((m) => (
                <div key={m.email} className="secure-row">
                  <strong>
                    {m.email} · {m.active ? 'Aktif' : 'Diundang'}
                  </strong>
                  {m.email === session.login ? (
                    roles[m.role]
                  ) : (
                    <select
                      aria-label={'Peran ' + m.email}
                      value={m.role}
                      onChange={(e) => {
                        const role = e.target.value;
                        if (
                          confirm(
                            'Ubah akses ' +
                              m.email +
                              ' menjadi ' +
                              e.target.selectedOptions[0].text +
                              '? Sesi lama akan berakhir.' +
                              (['editor', 'admin'].includes(role)
                                ? ' Peran ini dapat membaca semua dokumen privat dan mengunduh brankas terenkripsi.'
                                : ''),
                          )
                        )
                          void save('/member', { email: m.email, role });
                      }}
                    >
                      {options}
                      <option value="remove">Cabut akses</option>
                    </select>
                  )}
                </div>
              ))}
            </details>
          )}
          {draft && canEdit ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save('/draft', draft);
              }}
            >
              <label>
                Jenis
                <select
                  value={draft.kind}
                  onChange={(e) =>
                    edit({ ...draft, kind: e.target.value as Draft['kind'], shared: false })
                  }
                >
                  <option value="doc">Dokumentasi</option>
                  <option value="app">Aplikasi</option>
                </select>
              </label>
              <label>
                Judul
                <Input
                  required
                  maxLength={100}
                  value={draft.title}
                  onChange={(e) => edit({ ...draft, title: e.target.value })}
                />
              </label>
              <label>
                Kategori
                <Input
                  required
                  maxLength={60}
                  value={draft.category}
                  onChange={(e) => edit({ ...draft, category: e.target.value })}
                />
              </label>
              {draft.kind === 'app' && (
                <label>
                  URL aplikasi
                  <Input
                    required
                    type="url"
                    pattern="https://.+"
                    value={draft.url}
                    onChange={(e) => edit({ ...draft, url: e.target.value })}
                  />
                </label>
              )}
              <label>
                {draft.kind === 'app' ? 'Deskripsi' : 'Isi panduan (Markdown)'}
                <textarea
                  required
                  rows={10}
                  maxLength={draft.kind === 'app' ? 240 : 60000}
                  value={draft.body}
                  onChange={(e) => edit({ ...draft, body: e.target.value })}
                />
              </label>
              {draft.kind === 'doc' && admin && (
                <label>
                  <span>
                    <input
                      type="checkbox"
                      checked={!!draft.shared}
                      onChange={(e) => edit({ ...draft, shared: e.target.checked })}
                    />{' '}
                    Bagikan ke pembaca internal
                  </span>
                </label>
              )}
              <div className="secure-actions">
                <Button type="submit">Simpan ke tim</Button>
                <Button type="button" variant="outline" onClick={() => edit(undefined)}>
                  Batal
                </Button>
              </div>
            </form>
          ) : (
            <>
              <div className="vault-bar">
                <strong>{canEdit ? 'Draf dan panduan tim' : 'Panduan internal'}</strong>
                {canEdit && (
                  <Button
                    onClick={() =>
                      edit({
                        id: crypto.randomUUID(),
                        version: 0,
                        kind: 'doc',
                        title: '',
                        body: '',
                        category: 'Panduan kerja',
                        url: '',
                        shared: false,
                      })
                    }
                  >
                    Tambah draf
                  </Button>
                )}
                <Button variant="outline" onClick={() => refresh((n) => n + 1)}>
                  Muat ulang
                </Button>
              </div>
              {!data.drafts.length && <p>Belum ada konten.</p>}
              {data.drafts.map((d) => (
                <details key={d.id} className="team-entry">
                  <summary>
                    <strong>{d.title}</strong> · {d.category}
                    {canEdit && (d.shared ? ' · Internal' : ' · Draf')}
                  </summary>
                  {canEdit && <small>Terakhir diedit oleh {d.author}</small>}
                  {d.kind === 'app' ? (
                    <p>
                      {d.body} · {d.url}
                    </p>
                  ) : (
                    <div className="article-content">
                      <MarkdownContent privateOnly>{d.body}</MarkdownContent>
                    </div>
                  )}
                  <div className="secure-actions">
                    {canEdit && (admin || !d.shared) && (
                      <Button variant="outline" onClick={() => edit({ ...d, shared: !!d.shared })}>
                        Edit
                      </Button>
                    )}
                    {publish && (
                      <Button
                        onClick={() => {
                          if (
                            confirm(
                              'Salin sebagai konten publik baru untuk ditinjau? Periksa informasi internal sebelum menerbitkan.',
                            )
                          )
                            publish(d);
                        }}
                      >
                        Salin ke editor publik
                      </Button>
                    )}
                    {admin && (
                      <Button
                        variant="ghost"
                        onClick={() => {
                          if (confirm('Hapus ' + d.title + ' dari ruang tim?'))
                            void save('/draft', { id: d.id, version: d.version, remove: true });
                        }}
                      >
                        Hapus
                      </Button>
                    )}
                  </div>
                </details>
              ))}
            </>
          )}
        </fieldset>
      )}
    </section>
  );
}
