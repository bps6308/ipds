import { GuideList, GuideReader, TopicFields } from '@/components/Guides';
import { topicName, type Topic } from '@/lib/topics';
import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Pages } from '@/components/Pages';
import { MarkdownContent } from '@/components/MarkdownContent';
import { privateRequest, type Session } from '@/lib/auth';
import { prepareImage } from '@/lib/content';
type Summary = Topic & { id: string; title: string; version: number };
type Doc = Summary & { body: string; images: Record<string, string> };
export function PrivateDocs({
  session,
  editorial = false,
}: {
  session: Session;
  editorial?: boolean;
}) {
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
              {(subset, key) => (
                <Pages key={key} items={subset}>
                  {(items) =>
                    items.map((d) => (
                      <div className="secure-row" key={d.id}>
                        <strong>
                          {d.title}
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
                back={() => open(null)}
                go={(d) =>
                  run(async () => {
                    open(await privateRequest<Doc>(session, d.id, undefined, editorial), true);
                    window.scrollTo({ top: 0 });
                  })
                }
              >
                <MarkdownContent media={doc.images} privateOnly>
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
                <label>
                  Isi dokumentasi (Markdown)
                  <textarea
                    rows={10}
                    maxLength={80000}
                    value={doc.body}
                    onChange={(e) => setDoc({ ...doc, body: e.target.value })}
                  />
                </label>
                <label>
                  Tambahkan gambar privat · total maksimal 1 MB
                  <input
                    type="file"
                    accept="image/png,image/gif,image/jpeg,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      void run(async () => {
                        const image = await prepareImage(file);
                        const images = {
                          ...doc.images,
                          [image.path]: 'data:' + image.mime + ';base64,' + image.base64,
                        };
                        if (JSON.stringify(images).length > 1335000)
                          throw Error('Total gambar maksimal 1 MB.');
                        setDoc({
                          ...doc,
                          images,
                          body: doc.body + '\n\n![Gambar](' + image.path + ')',
                        });
                      });
                    }}
                  />
                </label>
              </>
            )}
            <div className="secure-actions">
              <Button
                variant="outline"
                onClick={() => {
                  setReading(false);
                  setPreview(!preview);
                }}
              >
                {preview ? 'Edit' : 'Preview'}
              </Button>
              {preview && !reading && (
                <Button
                  disabled={!doc.category.trim() || !doc.title.trim() || !doc.body.trim()}
                  onClick={() =>
                    save({
                      ...doc,
                      images: Object.fromEntries(
                        Object.entries(doc.images).filter(([key]) => doc.body.includes(key)),
                      ),
                    })
                  }
                >
                  {proposing ? 'Ajukan ke admin' : 'Simpan privat'}
                </Button>
              )}
              <Button variant="ghost" onClick={() => open(null)}>
                Kembali tanpa menyimpan
              </Button>
            </div>
          </>
        )}
      </fieldset>
    </section>
  );
}
