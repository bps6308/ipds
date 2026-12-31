import { useEffect, useState } from 'react';
import { teamRequest, type Session } from '@/lib/auth';
import { Button } from '@/components/ui/button';
type Activity = {
  id: string;
  title: string;
  created: number;
  status: 'pending' | 'approved' | 'rejected';
  kind: string;
};
const status = { pending: 'Menunggu', approved: 'Disetujui', rejected: 'Ditolak' };
export function Dashboard({
  session,
  apps,
  docs,
  create,
}: {
  session: Session;
  apps: number;
  docs: number;
  create: (kind: 'app' | 'doc') => void;
}) {
  const [rows, setRows] = useState<Activity[]>(),
    [error, setError] = useState(''),
    [refresh, reload] = useState(0);
  const admin = session.role === 'admin' || (!session.provider && session.login === 'bps6308');
  useEffect(() => {
    let active = true;
    teamRequest(session, '/proposals')
      .then((items) => {
        if (active) {
          setRows(items);
          setError('');
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [session, refresh]);
  const pending = rows?.filter((r) => r.status === 'pending');
  return (
    <section className="work-overview" aria-label="Ringkasan pengelolaan">
      <div className="vault-bar">
        <h2>{admin ? 'Ringkasan admin' : 'Ringkasan saya'}</h2>
        <Button variant="ghost" onClick={() => reload((n) => n + 1)}>
          Muat ulang
        </Button>
      </div>
      <div className="work-counts">
        {[
          [apps, 'Aplikasi'],
          [docs, 'Panduan publik'],
          [pending?.length ?? '—', 'Menunggu persetujuan'],
        ].map(([n, label]) => (
          <div key={label}>
            <strong>{n}</strong>
            {label}
          </div>
        ))}
      </div>
      <div className="secure-actions">
        <Button onClick={() => create('app')}>Tambah aplikasi</Button>
        <Button variant="outline" onClick={() => create('doc')}>
          Tambah panduan
        </Button>
        <a className="text-link" href="#admin/privat">
          Dokumentasi privat
        </a>
      </div>
      {error && <p role="alert">{error}</p>}
      {rows && (
        <>
          <div className="vault-bar">
            <h3>Antrean pengajuan</h3>
            <a className="text-link" href="#admin/pengajuan">
              Semua pengajuan
            </a>
          </div>
          {!pending?.length && <p>Tidak ada pengajuan yang menunggu.</p>}
          {pending?.slice(0, 4).map((r) => (
            <a
              className="work-row"
              key={r.id}
              href={'#admin/pengajuan?pilih=' + encodeURIComponent(r.id)}
            >
              <span>{r.title}</span>
              <strong>{admin ? 'Tinjau' : 'Lihat'}</strong>
            </a>
          ))}
          <h3>Pengajuan terbaru</h3>
          {!rows.length && <p>Belum ada aktivitas pengajuan.</p>}
          {rows.slice(0, 5).map((r) => (
            <div className="work-row" key={r.id}>
              <span>
                {r.title}
                <small>{new Date(r.created).toLocaleString('id-ID')}</small>
              </span>
              <span>{status[r.status]}</span>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
