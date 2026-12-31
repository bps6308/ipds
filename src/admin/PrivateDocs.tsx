import { useRecovery } from './useRecovery';
import { payloadBytes, formatBytes, submissionLimit } from '@/lib/content';
import { GuideEditor } from './GuideEditor';
import { Highlight } from '@/components/ReadingTools';
import { GuideList, GuideReader, TopicFields } from '@/components/Guides';
import { topicName, type Topic } from '@/lib/topics';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pages } from '@/components/Pages';
import { MarkdownContent } from '@/components/MarkdownContent';
import { privateRequest, type Session } from '@/lib/auth';
import { prepareImage } from '@/lib/content';
type Summary = Topic & { id: string; title: string; updated?: number; version: number };
type Doc = Summary & { body: string; images: Record<string, string> };
export function PrivateDocs({
  session,
  editorial = false,
  route,
}: {
  session: Session;
  editorial?: boolean;
  route?: string | null;
}) {
  const params = new URLSearchParams(route?.split('?')[1]);
  const linked = params.get('doc');
  const proposing = editorial && session.role === 'editor';
  const [notice, setNotice] = useState('');
  const [reading, setReading] = useState(false);
  const [rows, setRows] = useState<Summary[]>([]),
    [doc, setDoc] = useState<Doc | null>(null),
    [preview, setPreview] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [refresh, reload] = useState(0);
  useEffect(() => {
    if (!linked || !rows.some((d) => d.id === linked)) return;
    let active = true;
    privateRequest<Doc>(session, linked, undefined, editorial)
      .then((data) => {
        if (active) {
          setReading(true);
          setDoc(data);
          setPreview(true);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [linked, session, editorial, rows]);
  const recovery = useRecovery(session, 'private', reading ? null : doc);
  const cleanDoc =
    doc && preview && !reading
      ? {
          ...doc,
          images: Object.fromEntries(
            Object.entries(doc.images).filter(([path]) => doc.body.includes(path)),
          ),
        }
      : null;
  const size = cleanDoc
    ? payloadBytes({
        id: cleanDoc.id,
        version: cleanDoc.version,
        remove: false,
        title: cleanDoc.title,
        body: cleanDoc.body,
        images: cleanDoc.images,
        category: cleanDoc.category,
        subcategory: cleanDoc.subcategory ?? '',
      })
    : 0;
  useEffect(() => {
    let active = true;
    privateRequest<Summary[]>(session, '', undefined, editorial)
      .then((items) => {
        if (active) setRows(items);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [session, refresh, editorial]);
  async function run(fn: () => Promise<void>) {
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Proses gagal');
    } finally {
      setBusy(false);
    }
  }
  function open(value: Doc | null, view = false) {
    if (value && !view && recovery.saved) {
      if (!confirm('Buang suntingan otomatis sebelumnya?')) return;
      recovery.discard();
    }
    setReading(view);
    setDoc(value);
    setPreview(view);
  }
  async function save(value: Doc | Summary, remove = false) {
    if (
      remove &&
      !confirm(
        (proposing ? 'Ajukan penghapusan ' : 'Hapus dokumen privat beserta gambarnya: ') +
          value.title +
          '?',
      )
    )
      return;
    await run(async () => {
      await privateRequest(
        session,
        value.id,
        remove ? { remove: true, version: value.version, title: value.title } : value,
        editorial,
      );
      setNotice(
        proposing ? 'Draf dikirim. Pantau persetujuan di menu Pengajuan.' : 'Perubahan tersimpan.',
      );
      if (!remove) recovery.discard();
      open(null);
      reload((n) => n + 1);
    });
  }
  return (
    <section className="secure-panel">
      <h2>Dokumentasi privat</h2>
      <p>
        Editor dan admin dapat membaca semua dokumen privat. Perubahan editor memerlukan persetujuan
        admin.
      </p>
      {!doc && recovery.saved && (
        <div className="secure-actions">
          <span>Ada suntingan privat di tab ini.</span>
          <Button
            onClick={() => {
              setDoc(recovery.saved);
              setReading(false);
              setPreview(false);
              recovery.discard();
            }}
          >
            Pulihkan suntingan privat
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              if (confirm('Buang suntingan privat?')) recovery.discard();
            }}
          >
            Buang
          </Button>
        </div>
      )}
      {doc && !reading && <p role="status">{recovery.status}</p>}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy}>
        {!doc ? (
          <>
            <div className="secure-actions">
              <Button
                onClick={() =>
                  open({
                    id: crypto.randomUUID(),
                    title: '',
                    category: '',
                    subcategory: '',
                    body: '',
                    images: {},
                    version: 0,
                  })
                }
              >
                Tambah dokumen privat
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setError('');
                  reload((n) => n + 1);
                }}
              >
                Muat ulang
              </Button>
            </div>
            {!rows.length && <p>Belum ada dokumen yang dimuat.</p>}
            <GuideList items={rows}>
              {(subset, key, keyword) => (
                <Pages key={key} items={subset}>
                  {(items) =>
                    items.map((d) => (
                      <div className="secure-row" key={d.id}>
                        <strong>
                          <Highlight text={d.title} query={keyword} />
                          <br />
                          <small>{topicName(d)}</small>
                        </strong>
                        <Button
                          variant="outline"
                          onClick={() =>
                            run(async () =>
                              open(
                                await privateRequest<Doc>(session, d.id, undefined, editorial),
                                true,
                              ),
                            )
                          }
                        >
                          Buka
                        </Button>
                        <Button variant="ghost" onClick={() => save(d, true)}>
                          {proposing ? 'Ajukan hapus' : 'Hapus'}
                        </Button>
                      </div>
                    ))
                  }
                </Pages>
              )}
            </GuideList>
          </>
        ) : (
          <>
            {reading && preview ? (
              <GuideReader
                items={rows}
                current={doc}
                key={doc.id}
                anchor={params.get('bagian')}
                back={() => {
                  open(null);
                  if (linked) window.location.hash = 'admin/privat';
                }}
                go={(d) =>
                  run(async () => {
                    if (linked)
                      window.location.hash = 'admin/privat?doc=' + encodeURIComponent(d.id);
                    else open(await privateRequest<Doc>(session, d.id, undefined, editorial), true);
                    window.scrollTo({ top: 0 });
                  })
                }
              >
                <MarkdownContent
                  route={'#admin/privat?doc=' + encodeURIComponent(doc.id)}
                  media={doc.images}
                  privateOnly
                >
                  {doc.body}
                </MarkdownContent>
              </GuideReader>
            ) : preview ? (
              <article className="article-content">
                <small>Privat · {topicName(doc)}</small>
                <h2>{doc.title}</h2>
                <MarkdownContent media={doc.images} privateOnly>
                  {doc.body}
                </MarkdownContent>
              </article>
            ) : (
              <>
                <label>
                  Judul privat
                  <Input
                    maxLength={150}
                    value={doc.title}
                    onChange={(e) => setDoc({ ...doc, title: e.target.value })}
                  />
                </label>
                <TopicFields
                  items={rows}
                  value={doc}
                  change={(fields) => setDoc({ ...doc, ...fields })}
                />
                <GuideEditor
                  value={doc.body}
                  media={doc.images}
                  privateOnly
                  change={(body) => setDoc((d) => (d ? { ...d, body } : null))}
                  upload={async (file) => {
                    const image = await prepareImage(file);
                    const images = {
                      ...doc.images,
                      [image.path]: 'data:' + image.mime + ';base64,' + image.base64,
                    };
                    if (JSON.stringify(images).length > 1335000)
                      throw Error('Total gambar maksimal 1 MB.');
                    setDoc((d) => (d ? { ...d, images } : null));
                    return image;
                  }}
                />
              </>
            )}
            <div className="secure-actions">
              <Button
                variant="outline"
                onClick={() => {
                  if (reading && recovery.saved) {
                    if (!confirm('Buang suntingan otomatis sebelumnya?')) return;
                    recovery.discard();
                  }
                  setReading(false);
                  setPreview(!preview);
                }}
              >
                {preview ? 'Edit' : 'Preview'}
              </Button>
              {cleanDoc && proposing && (
                <p role="status">
                  Ukuran pengajuan {formatBytes(size)} / {formatBytes(submissionLimit)}
                </p>
              )}
              {preview && !reading && (
                <Button
                  disabled={
                    (proposing && size > submissionLimit) ||
                    doc.body.length > 80000 ||
                    !doc.category.trim() ||
                    !doc.title.trim() ||
                    !doc.body.trim()
                  }
                  onClick={() => cleanDoc && save(cleanDoc)}
                >
                  {proposing ? 'Ajukan ke admin' : 'Simpan privat'}
                </Button>
              )}
              <Button
                variant="ghost"
                onClick={() => {
                  if (!reading) {
                    if (!confirm('Buang suntingan privat di tab ini?')) return;
                    recovery.discard();
                  }
                  open(null);
                }}
              >
                Kembali tanpa menyimpan
              </Button>
            </div>
          </>
        )}
      </fieldset>
    </section>
  );
}
