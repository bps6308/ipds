import { useState, useEffect, useEffectEvent } from 'react';
import { Button } from '@/components/ui/button';
import { unlock } from '@/lib/vault';
import { vaultRequest, teamRequest, type Session } from '@/lib/auth';
import { changedEntries, validateContent, type AdminDraft } from '@/lib/content';
import { MarkdownContent } from '@/components/MarkdownContent';
const labels = { pending: 'Menunggu persetujuan', approved: 'Disetujui', rejected: 'Ditolak' };
type Row = {
  id: string;
  author: string;
  title: string;
  kind: 'public' | 'private' | 'vault';
  status: keyof typeof labels;
  reviewer: string;
  created: number;
};
type Private = {
  id: string;
  title: string;
  category: string;
  subcategory: string;
  body: string;
  images: Record<string, string>;
  remove: boolean;
  version: number;
};
type View =
  | { row: Row; vault: { revision: number; ciphertext: string } }
  | { row: Row; draft: AdminDraft }
  | { row: Row; doc: Private };
function Preview({ view }: { view: View }) {
  if ('vault' in view) return <p>Brankas terenkripsi · revisi {view.vault.revision}</p>;
  if ('doc' in view) {
    const d = view.doc;
    return (
      <article className="article-content">
        <h3>
          {d.remove ? 'Hapus' : d.version ? 'Edit' : 'Tambah'} · {d.title}
        </h3>
        <p>
          {d.category} / {d.subcategory} · {d.id}
        </p>
        {!d.remove && (
          <MarkdownContent privateOnly media={d.images}>
            {d.body}
          </MarkdownContent>
        )}
      </article>
    );
  }
  const { baseline, content, images } = view.draft;
  const media = Object.fromEntries(
    images.map((i) => [i.path, 'data:' + i.mime + ';base64,' + i.base64]),
  );
  return (
    <>
      {changedEntries(baseline, content).map((c) => {
        const source = c.action === 'Hapus' ? baseline : content;
        const item =
          c.kind === 'Aplikasi'
            ? source.applications.find((a) => a.id === c.id)
            : source.documents.find((d) => d.id === c.id);
        return (
          <article className="article-content" key={c.kind + c.id}>
            <h3>
              {c.action} {c.kind} · {c.title}
            </h3>
            <p>
              {item?.category} · {item?.description}
            </p>
            {item && 'url' in item ? (
              <p>{item.url}</p>
            ) : (
              <MarkdownContent media={media}>{source.articles[c.id]}</MarkdownContent>
            )}
          </article>
        );
      })}
    </>
  );
}
export function Proposals({
  session,
  admin,
  load,
}: {
  session: Session;
  admin: boolean;
  load: (draft: AdminDraft) => Promise<void>;
}) {
  const [rows, setRows] = useState<Row[]>([]),
    [view, setView] = useState<View>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [revision, refresh] = useState(0);
  useEffect(() => {
    let active = true;
    teamRequest(session, '/proposals')
      .then((r) => {
        if (active) setRows(r);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [session, revision]);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat pengajuan.');
    } finally {
      setBusy(false);
    }
  }
  function reload() {
    setView(undefined);
    setError('');
    refresh((n) => n + 1);
  }
  function open(row: Row) {
    void run(async () => {
      setView(undefined);
      const data = await teamRequest(session, '/proposals', { action: 'view', id: row.id });
      if (row.kind === 'vault') {
        setView({ row, vault: data });
        return;
      }
      if (row.kind === 'private') {
        setView({ row, doc: data });
        return;
      }
      validateContent(data.content);
      validateContent(data.baseline);
      if (
        !Array.isArray(data.images) ||
        data.images.some(
          (i: Record<string, string>) =>
            !i ||
            typeof i.path !== 'string' ||
            !/^image\/(png|jpeg|gif|webp)$/.test(i.mime) ||
            typeof i.base64 !== 'string',
        ) ||
        !changedEntries(data.baseline, data.content).length
      )
        throw Error('Draf tidak valid.');
      setView({ row, draft: data });
    });
  }
  async function reviewVault(
    row: Row,
    proposal: { revision: number; ciphertext: string },
    master: string,
  ) {
    const current = await vaultRequest(session);
    if (!current.ciphertext || proposal.revision !== current.revision)
      throw Error('Brankas sudah berubah. Tolak draf lama dan minta pengajuan baru.');
    const before = (await unlock(master, current.ciphertext)).items;
    const after = (await unlock(master, proposal.ciphertext)).items;
    const changes = [
      ...before.filter((x) => !after.some((y) => y.id === x.id)).map((x) => 'Hapus · ' + x.name),
      ...after.flatMap((x) => {
        const old = before.find((y) => y.id === x.id);
        if (!old) return ['Tambah · ' + x.name + ' ' + (x.url || '')];
        const fields = (Object.keys({ ...old, ...x }) as (keyof typeof x)[]).filter(
          (k) => old[k] !== x[k],
        );
        return fields.length
          ? [
              'Edit · ' +
                old.name +
                ' · ' +
                fields.join(', ') +
                (fields.includes('url') ? ' → ' + (x.url || '') : ''),
            ]
          : [];
      }),
    ];
    if (!changes.length || changes.length > 10)
      throw Error('Ajukan 1–10 perubahan per draf brankas.');
    if (!document.hidden && confirm(changes.join('\n') + '\nSetujui perubahan brankas ini?')) {
      await teamRequest(session, '/proposals', { id: row.id, action: 'approve' });
      reload();
    }
  }
  const selected = new URLSearchParams(window.location.hash.split('?')[1]).get('pilih');
  const focusRow = rows.find((r) => r.id === selected);
  const autoOpen = useEffectEvent((row: Row) => open(row));
  useEffect(() => {
    if (!focusRow) return;
    const t = setTimeout(() => autoOpen(focusRow), 0);
    return () => clearTimeout(t);
  }, [focusRow]);
  function decide(row: Row, action: 'approve' | 'reject') {
    if (
      !confirm(
        action === 'reject'
          ? 'Tolak pengajuan ini?'
          : row.kind === 'private'
            ? 'Setujui dan terapkan perubahan privat ini sekarang?'
            : 'Setujui draf untuk diterbitkan melalui GitHub?',
      )
    )
      return;
    void run(async () => {
      await teamRequest(session, '/proposals', { id: row.id, action });
      reload();
    });
  }
  return (
    <section className="secure-panel">
      <div className="vault-bar">
        <h2>{admin ? 'Tinjau pengajuan' : 'Pengajuan saya'}</h2>
        <Button variant="outline" disabled={busy} onClick={reload}>
          Muat ulang
        </Button>
      </div>
      <p>
        Persetujuan langsung menerapkan perubahan dokumen privat dan brankas. Konten publik yang
        disetujui masih perlu diterbitkan melalui GitHub.
      </p>
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy}>
        {!rows.length && !error && <p>Belum ada pengajuan.</p>}
        {(focusRow ? [focusRow, ...rows.filter((r) => r.id !== selected)] : rows).map((r) => (
          <div className="team-entry" key={r.id}>
            <div className="vault-bar">
              <strong>
                {r.kind === 'public' ? 'Publik' : r.kind === 'vault' ? 'Sandi' : 'Privat'} ·{' '}
                {r.title}
              </strong>
              {(r.kind !== 'vault' || r.status === 'pending') && (
                <Button
                  variant="outline"
                  onClick={() => (view?.row.id === r.id ? setView(undefined) : open(r))}
                >
                  {view?.row.id === r.id ? 'Tutup' : 'Periksa'}
                </Button>
              )}
            </div>
            <p>
              {r.author} · {new Date(r.created).toLocaleString('id-ID')} · {labels[r.status]}{' '}
              {r.reviewer}
            </p>
            {view?.row.id === r.id && (
              <>
                <Preview view={view} />
                {admin && r.status === 'pending' && (
                  <div className="secure-actions">
                    {'vault' in view ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const master = String(new FormData(e.currentTarget).get('master'));
                          e.currentTarget.reset();
                          void run(() => reviewVault(r, view.vault, master));
                        }}
                      >
                        <label>
                          Kata sandi utama
                          <input type="password" autoComplete="off" required name="master" />
                        </label>
                        <Button type="submit">Periksa perubahan</Button>
                      </form>
                    ) : (
                      <Button onClick={() => decide(r, 'approve')}>Setujui</Button>
                    )}
                    <Button variant="outline" onClick={() => decide(r, 'reject')}>
                      Tolak
                    </Button>
                  </div>
                )}
                {admin && !session.provider && r.status === 'approved' && 'draft' in view && (
                  <Button onClick={() => run(() => load(view.draft))}>Buka di editor publik</Button>
                )}
              </>
            )}
          </div>
        ))}
      </fieldset>
    </section>
  );
}
