import { GuideList, TopicFields } from '@/components/Guides';
import { topicName } from '@/lib/topics';
import { Pages } from '@/components/Pages';
import { PrivateDocs } from './PrivateDocs';
import { Vault } from './Vault';
import { Proposals } from './Proposals';
import { Team } from './Team';
import { removedMedia } from '@/lib/content';
import { useEffectEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  CloudUpload,
  Download,
  Eye,
  FileText,
  GitBranch as Github,
  ImagePlus,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Unplug,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { MarkdownContent } from '@/components/MarkdownContent';
import { initialContent } from '@/data/catalog';
import {
  APP_ICONS,
  COLORS,
  DOC_ICONS,
  MEDIA_PATTERN,
  changedEntries,
  cloneContent,
  syncPlan,
  prepareImage,
  referencedImages,
  slugify,
  validateContent,
} from '@/lib/content';
import type {
  AdminDraft,
  Application,
  ContentSnapshot,
  DocumentEntry,
  RemoteSnapshot,
  UploadedImage,
} from '@/lib/content';
import { loadDraft, saveDraft } from '@/lib/draft-storage';
import { GitHubContentClient } from '@/lib/github-content';
import './admin.css';

type Editor =
  | { kind: 'app'; originalId?: string; item: Application }
  | { kind: 'doc'; originalId?: string; item: DocumentEntry; body: string };
type ConfirmAction = {
  title: string;
  description: string;
  action: () => void | Promise<void>;
  destructive?: boolean;
};
const emptyDraft = (): AdminDraft => ({
  version: 1,
  baseline: cloneContent(initialContent),
  content: cloneContent(initialContent),
  images: [],
});
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Proses tidak dapat diselesaikan.';
function downloadJson(value: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'ipds-draf-konten.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

import {
  configured,
  googleConfigured,
  teamRequest,
  githubTransport,
  repository,
  signIn,
  signOut,
  forgetSession,
  takeLogin,
  hasLogin,
  type Session,
} from '@/lib/auth';
const authError = (e: unknown) =>
  e instanceof TypeError
    ? 'Layanan login tidak dapat dijangkau. Periksa koneksi dan alamat Worker.'
    : errorText(e);
export default function Admin({ sectionId }: { sectionId: string | null }) {
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(hasLogin);
  const [googleReady, setGoogleReady] = useState(false);
  useEffect(() => {
    if (configured && !session && !busy)
      void googleConfigured()
        .then(setGoogleReady)
        .catch(() => setGoogleReady(false));
  }, [session, busy]);
  const [error, setError] = useState('');
  useEffect(() => {
    const login = takeLogin();
    if (login) {
      void login
        .then(setSession)
        .catch((e) => setError(authError(e)))
        .finally(() => setBusy(false));
    }
  }, []);
  useEffect(() => {
    if (!session) return;
    const expire = () => {
      if (Date.now() < session.expires) return;
      forgetSession();
      setSession(null);
      setError('Sesi berakhir. Masuk lagi untuk membuka draf yang telah diterapkan.');
    };
    const timer = setTimeout(expire, Math.max(0, session.expires - Date.now() + 100));
    window.addEventListener('focus', expire);
    window.addEventListener('pageshow', expire);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', expire);
      window.removeEventListener('pageshow', expire);
    };
  }, [session]);
  if (session?.provider === 'google' && !['editor', 'admin'].includes(session.role || ''))
    return (
      <section className="admin-page">
        <Team
          session={session}
          logout={() => {
            signOut(session);
            setSession(null);
          }}
        />
      </section>
    );
  if (session)
    return (
      <Workspace
        sectionId={sectionId}
        session={session}
        logout={() => {
          signOut(session);
          setSession(null);
        }}
      />
    );
  return (
    <section className="admin-login">
      <a className="breadcrumb" href="#beranda">
        <ArrowLeft size={14} /> Kembali ke portal
      </a>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError('');
          try {
            const google =
              (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'google';
            await signIn(google);
          } catch (e) {
            setError(authError(e));
            setBusy(false);
          }
        }}
      >
        <div className="eyebrow">
          <ShieldCheck size={18} /> RUANG PENGELOLA
        </div>
        <h1>
          Masuk admin<span className="title-dot">.</span>
        </h1>
        <p>
          {googleReady && 'Anggota undangan masuk dengan Google. '}Pengelola publikasi menggunakan
          GitHub.
        </p>
        {googleReady && (
          <Button type="submit" value="google" variant="outline" disabled={!configured || busy}>
            Masuk dengan Google
          </Button>
        )}
        <Button type="submit" disabled={!configured || busy}>
          <Github size={16} />
          {busy ? 'Memeriksa akses…' : 'Masuk dengan GitHub'}
        </Button>
        {error && <p role="alert">{error}</p>}
        <p>
          {configured
            ? 'Sesi berlaku satu jam. Terapkan perubahan ke draf sebelum meninggalkan halaman.'
            : 'Login belum aktif. Pengelola perlu mengatur alamat Cloudflare Worker sesuai panduan OAuth.'}
        </p>
      </form>
    </section>
  );
}
function Workspace({
  session,
  logout,
  sectionId,
}: {
  session: Session;
  logout: () => void;
  sectionId: string | null;
}) {
  const google = session.provider === 'google',
    admin = google ? session.role === 'admin' : session.login === 'bps6308';
  const account = google ? session.login : session.id;

  const [draft, setDraft] = useState<AdminDraft>(emptyDraft);
  const [loaded, setLoaded] = useState(false);
  const space =
    sectionId === 'pengajuan' && (google || admin)
      ? 'Pengajuan'
      : sectionId === 'tim' && admin
        ? 'Tim'
        : sectionId === 'brankas'
          ? 'Kata sandi'
          : sectionId === 'privat'
            ? 'Dokumen privat'
            : 'Konten publik';
  const [section, setSection] = useState<'app' | 'doc'>('app');
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [editorOriginal, setEditorOriginal] = useState('');
  const [editorPreview, setEditorPreview] = useState(false);
  const [idTouched, setIdTouched] = useState(false);
  const [imageAlt, setImageAlt] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [connected, setConnected] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [commitMessage, setCommitMessage] = useState('Perbarui aplikasi dan dokumentasi IPDS');
  const [successSha, setSuccessSha] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmAction | null>(null);
  const clientRef = useRef<GitHubContentClient | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const initialized = useRef(false);
  const editorDirty = editor !== null && JSON.stringify(editor) !== editorOriginal;
  const changes = changedEntries(draft.baseline, draft.content);
  const images = referencedImages(draft.content, draft.images);
  const dirty = changes.length > 0 || images.length > 0;
  const media = {
    ...draft.remote?.media,
    ...Object.fromEntries(draft.images.map((i) => [i.path, `data:${i.mime};base64,${i.base64}`])),
  };

  const startSync = useEffectEvent((saved?: AdminDraft) => {
    const current = saved ?? emptyDraft();
    if (google) {
      if (!changedEntries(current.baseline, current.content).length && !current.images.length) {
        current.baseline = cloneContent(initialContent);
        current.content = cloneContent(initialContent);
      }
      setMessage('Edit konten, periksa preview, lalu ajukan untuk persetujuan admin.');
    }
    initialized.current = true;
    setDraft(current);
    setLoaded(true);
    if (!google) void connect(current);
  });
  useEffect(() => {
    let active = true;
    loadDraft(account)
      .then((value) => {
        if (active) startSync(value);
      })
      .catch((e) => {
        if (active) {
          initialized.current = true;
          setLoaded(true);
          setError('Draf lokal gagal dibaca. Sinkronisasi otomatis ditunda. ' + errorText(e));
        }
      });
    return () => {
      active = false;
      initialized.current = false;
      clientRef.current?.disconnect();
      clientRef.current = null;
    };
  }, [account]);
  useEffect(() => {
    if (!dirty && !editorDirty && !draft.pendingCommit) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, editorDirty, draft.pendingCommit]);

  async function persist(next: AdminDraft) {
    if (!initialized.current) return;
    await saveDraft(account, next);
    setDraft(next);
    setSuccessSha('');
  }
  function notifyError(e: unknown) {
    setError(errorText(e));
    setMessage('');
  }
  function ask(action: ConfirmAction) {
    setConfirmation(action);
  }
  function openEditor(next: Editor) {
    const apply = () => {
      setEditor(next);
      setEditorOriginal(JSON.stringify(next));
      setEditorPreview(false);
      setIdTouched(false);
      setImageAlt('');
      setError('');
    };
    if (editorDirty)
      ask({
        title: 'Ganti formulir yang sedang diedit?',
        description:
          'Perubahan formulir ini belum diterapkan ke draf. Kembali dan terapkan draf bila ingin menyimpannya.',
        action: apply,
      });
    else apply();
  }
  function closeEditor() {
    if (editorDirty)
      ask({
        title: 'Tutup perubahan formulir?',
        description: 'Perubahan yang belum diterapkan ke draf akan dilepas.',
        action: () => setEditor(null),
      });
    else setEditor(null);
  }
  function create() {
    if (section === 'app')
      openEditor({
        kind: 'app',
        item: {
          id: '',
          name: '',
          description: '',
          category: 'Diseminasi',
          url: '',
          icon: 'globe',
          color: 'blue',
          tag: 'Aplikasi',
        },
      });
    else
      openEditor({
        kind: 'doc',
        item: { id: '', title: '', description: '', category: '', minutes: 3, icon: 'book' },
        body: '',
      });
  }
  function updateField(field: string, value: string | number) {
    if (!editor) return;
    const item = { ...editor.item, [field]: value };
    if ((field === 'name' || field === 'title') && !editor.originalId && !idTouched)
      item.id = slugify(String(value));
    if (editor.kind === 'app') setEditor({ ...editor, item: item as Application });
    else setEditor({ ...editor, item: item as DocumentEntry });
  }
  async function applyEditor() {
    if (!editor) return;
    setError('');
    const content = cloneContent(draft.content);
    const item = structuredClone(editor.item);
    for (const [key, value] of Object.entries(item))
      if (typeof value === 'string') Object.assign(item, { [key]: value.trim() });
    if (editor.kind === 'app') {
      if (!editor.originalId && content.applications.some((a) => a.id === item.id)) {
        notifyError(new Error('ID aplikasi sudah digunakan.'));
        return;
      }
      const i = content.applications.findIndex((a) => a.id === editor.originalId);
      if (i < 0) content.applications.push(item as Application);
      else content.applications[i] = item as Application;
    } else {
      if (!editor.originalId && content.documents.some((d) => d.id === item.id)) {
        notifyError(new Error('ID dokumen sudah digunakan.'));
        return;
      }
      const i = content.documents.findIndex((d) => d.id === editor.originalId);
      if (i < 0) content.documents.push(item as DocumentEntry);
      else content.documents[i] = item as DocumentEntry;
      content.articles[item.id] = editor.body;
    }
    try {
      validateContent(content);
      await persist({ ...draft, content });
      setEditor(null);
      setMessage('Perubahan diterapkan ke draf browser. Belum dikirim ke GitHub.');
    } catch (e) {
      notifyError(e);
    }
  }
  function remove(kind: 'app' | 'doc', id: string, name: string) {
    ask({
      title: `Hapus “${name}”?`,
      description:
        'Konten akan dihapus dari draf. Perubahan pada situs baru terjadi setelah disetujui dan diterbitkan.',
      destructive: true,
      action: async () => {
        const content = cloneContent(draft.content);
        if (kind === 'app') content.applications = content.applications.filter((a) => a.id !== id);
        else {
          content.documents = content.documents.filter((d) => d.id !== id);
          delete content.articles[id];
        }
        await persist({ ...draft, content });
        if (editor?.originalId === id) setEditor(null);
        setMessage('Penghapusan dicatat dalam draf.');
      },
    });
  }
  async function insertImage(file?: File) {
    if (!file || editor?.kind !== 'doc') return;
    setBusy('Menyiapkan gambar…');
    setError('');
    try {
      const image = await prepareImage(file);
      if (draft.images.reduce((n, i) => n + i.base64.length * 0.75, 0) + file.size > 12_000_000)
        throw new Error(
          'Total gambar draf maksimal 12 MB. Hapus gambar draf yang tidak digunakan.',
        );
      const name =
        imageAlt.trim() || file.name.replace(/\.[^.]+$/, '').replace(/[\u005b\]\r\n]/g, ' ');
      const alt = name.replace(/[\u005b\]\\\r\n]/g, ' ');
      const input = textareaRef.current;
      const position = input?.selectionStart ?? editor.body.length;
      const end = input?.selectionEnd ?? position;
      const insertion = `\n\n![${alt}](${image.path})\n\n`;
      await persist({ ...draft, images: [...draft.images, image] });
      setEditor((current) =>
        current?.kind === 'doc'
          ? {
              ...current,
              body: current.body.slice(0, position) + insertion + current.body.slice(end),
            }
          : current,
      );
      setMessage('Gambar disisipkan ke formulir. Terapkan ke draf setelah selesai menulis.');
      setImageAlt('');
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy('');
    }
  }
  async function finishRemote(remote: RemoteSnapshot, sha = '') {
    const next: AdminDraft = {
      version: 1,
      baseline: cloneContent(remote.content),
      content: cloneContent(remote.content),
      images: [],
      remote,
    };
    setDraft(next);
    setSuccessSha(sha);
    setEditor(null);
    setError('');
    setConnected(true);
    try {
      await saveDraft(account, next);
    } catch {
      setError('Versi GitHub sudah dimuat, tetapi salinan draf browser gagal disimpan.');
    }
  }
  async function connect(current = draft) {
    setBusy('Memuat konten terbaru dari GitHub…');
    setMessage('');
    clientRef.current?.disconnect();
    clientRef.current = null;
    setConnected(false);
    setError('');
    let client: GitHubContentClient | null = null;
    try {
      if (
        current.pendingCommit &&
        current.remote &&
        JSON.stringify(repository) !== JSON.stringify(current.remote.repository)
      )
        throw new Error(
          'Periksa proses simpan sebelumnya pada repositori asal sebelum mengganti tujuan GitHub.',
        );
      client = new GitHubContentClient(repository, session.session, githubTransport);
      const remote = await client.load();
      if (!initialized.current) {
        client.disconnect();
        return;
      }
      const plan = syncPlan(current, remote.content);
      clientRef.current = client;
      setConnected(true);
      if (plan === 'recover') {
        setMessage('Terhubung kembali. Periksa status simpan sebelumnya sebelum mengedit.');
        return;
      }
      if (plan === 'confirm') {
        setConnected(false);
        clientRef.current = null;
        client.disconnect();
        setMessage(
          'Draf lokal dipertahankan. Ekspor draf sebelum memuat versi GitHub yang berbeda.',
        );
        ask({
          title: 'Konten GitHub berbeda dengan dasar draf Anda',
          description:
            'Ekspor draf Anda terlebih dahulu bila masih diperlukan. Memuat versi GitHub akan mengganti seluruh draf aplikasi, dokumentasi, dan gambar yang belum diterbitkan.',
          destructive: true,
          action: async () => {
            clientRef.current = new GitHubContentClient(
              repository,
              session.session,
              githubTransport,
            );
            await finishRemote(remote);
            setMessage('Versi GitHub dimuat. Anda tetap terhubung.');
          },
        });
        return;
      }
      if (plan === 'keep') {
        await persist({ ...current, remote });
        setMessage('GitHub terhubung. Draf lokal tetap dipertahankan.');
      } else {
        await finishRemote(remote);
        setMessage('Konten terbaru dari GitHub berhasil dimuat.');
      }
    } catch (e) {
      client?.disconnect();
      clientRef.current = null;
      setConnected(false);
      notifyError(e);
    } finally {
      setBusy('');
    }
  }
  async function propose() {
    if (!acknowledged || !dirty || busy) return;
    setBusy('Mengirim draf…');
    setError('');
    try {
      await teamRequest(session, '/proposals', {
        action: 'submit',
        title: commitMessage.trim(),
        payload: { version: 1, baseline: draft.baseline, content: draft.content, images },
      });
      setReviewOpen(false);
      setAcknowledged(false);
      setMessage('Draf dikirim. Lihat status di Pengajuan.');
      await persist(emptyDraft());
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy('');
    }
  }
  async function publish() {
    if (!acknowledged || !clientRef.current || !draft.remote || draft.pendingCommit || editorDirty)
      return;
    setBusy('Menyimpan konten dan gambar ke GitHub…');
    setError('');
    try {
      const result = await clientRef.current.publish(
        draft.remote,
        draft.content,
        draft.images,
        commitMessage,
        async (sha) => {
          const pending = { ...draft, pendingCommit: sha };
          await saveDraft(account, pending);
          setDraft(pending);
        },
      );
      await finishRemote(result.remote, result.sha);
      setReviewOpen(false);
      setAcknowledged(false);
      setMessage(
        'Konten berhasil disimpan ke GitHub. Situs akan diperbarui setelah deployment selesai.',
      );
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy('');
    }
  }
  async function recover() {
    if (!clientRef.current || !draft.pendingCommit || !draft.remote) {
      await connect();
      return;
    }
    setBusy('Memeriksa status commit…');
    setError('');
    try {
      const status = await clientRef.current.commitStatus(draft.pendingCommit, draft.remote.head);
      if (status === 'saved') {
        const sha = draft.pendingCommit;
        await finishRemote(await clientRef.current.load(), sha);
        setReviewOpen(false);
        setMessage('Commit sebelumnya sudah tersimpan. Konten GitHub terbaru dimuat.');
      } else {
        await persist({ ...draft, pendingCommit: undefined });
        setReviewOpen(false);
        setMessage(
          status === 'not-saved'
            ? 'Commit sebelumnya belum diterbitkan. Draf aman dan dapat dipreview kembali.'
            : 'Branch GitHub berubah dan commit draf tidak ada pada branch. Ekspor draf, lalu muat versi GitHub terbaru.',
        );
      }
    } catch (e) {
      notifyError(e);
    } finally {
      setBusy('');
    }
  }
  function exportDraft() {
    downloadJson({ version: 1, content: draft.content, images: draft.images });
    setMessage('Draf diekspor tanpa token GitHub.');
  }
  async function importDraft(file?: File) {
    if (!file) return;
    try {
      if (file.size > 20_000_000) throw new Error('Berkas draf maksimal 20 MB.');
      const value = JSON.parse(await file.text()) as {
        version: number;
        content: ContentSnapshot;
        images: UploadedImage[];
      };
      validateContent(value.content);
      if (value.version !== 1 || !Array.isArray(value.images) || value.images.length > 100)
        throw new Error('Format draf tidak didukung.');
      const cleanImages: UploadedImage[] = [];
      for (const image of value.images) {
        if (cleanImages.some((existing) => existing.path === image.path))
          throw new Error('Nama gambar dalam draf tidak boleh berulang.');
        if (
          !MEDIA_PATTERN.test(image.path) ||
          typeof image.base64 !== 'string' ||
          typeof image.name !== 'string' ||
          !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(image.mime)
        )
          throw new Error('Format gambar dalam draf tidak valid.');
        const bytes = Uint8Array.from(atob(image.base64), (c) => c.charCodeAt(0));
        const checked = await prepareImage(new File([bytes], image.name));
        if (checked.mime !== image.mime) throw new Error('Jenis gambar dalam draf tidak cocok.');
        cleanImages.push({ ...checked, path: image.path });
      }
      if (cleanImages.reduce((n, i) => n + i.base64.length * 0.75, 0) > 12_000_000)
        throw new Error('Total gambar maksimal 12 MB.');
      ask({
        title: 'Impor dan ganti draf saat ini?',
        description:
          'Draf aplikasi, dokumentasi, dan gambar akan diganti dengan berkas impor. Konten situs belum berubah hingga disimpan ke GitHub.',
        action: async () => {
          await persist({ ...draft, content: value.content, images: cleanImages });
          setEditor(null);
          setMessage('Draf diimpor. Periksa preview sebelum menyimpan.');
        },
      });
    } catch (e) {
      notifyError(e);
    }
  }

  if (!loaded)
    return (
      <div className="admin-loading">
        <LoaderCircle className="spin" size={20} /> Memuat draf admin…
      </div>
    );
  const cleanup = draft.remote
    ? removedMedia(draft.remote.content, draft.content, draft.remote.files)
    : [];
  const rows =
    section === 'app'
      ? draft.content.applications.map((a) => ({
          id: a.id,
          title: a.name,
          category: a.category,
          description: a.description,
        }))
      : draft.content.documents.map((d) => ({
          id: d.id,
          title: d.title,
          category: d.category,
          subcategory: d.subcategory,
          description: d.description,
        }));
  const matching = rows.filter((row) =>
    `${row.title} ${row.category}`.toLowerCase().includes(query.toLowerCase()),
  );
  function renderRows(items: typeof rows, key: string) {
    return (
      <Pages key={key} items={items}>
        {(subset) =>
          subset.map((row) => {
            const change = changes.find(
              (c) => c.id === row.id && c.kind === (section === 'app' ? 'Aplikasi' : 'Dokumentasi'),
            );
            return (
              <div className="admin-list-row" key={row.id}>
                <span className="icon-tile orange">
                  {section === 'app' ? <FileText size={18} /> : <BookOpen size={18} />}
                </span>
                <div className="admin-row-copy">
                  <div>
                    <strong>{row.title}</strong>
                    {change && <span className="change-label">{change.action}</span>}
                  </div>
                  <small>
                    {topicName(row)} · {row.id}
                  </small>
                  <p>{row.description}</p>
                </div>
                <div className="admin-row-actions">
                  <Button
                    aria-label={`Edit ${row.title}`}
                    variant="outline"
                    size="icon"
                    disabled={!!busy || !!draft.pendingCommit}
                    onClick={() =>
                      section === 'app'
                        ? openEditor({
                            kind: 'app',
                            originalId: row.id,
                            item: structuredClone(
                              draft.content.applications.find((a) => a.id === row.id)!,
                            ),
                          })
                        : openEditor({
                            kind: 'doc',
                            originalId: row.id,
                            item: structuredClone(
                              draft.content.documents.find((d) => d.id === row.id)!,
                            ),
                            body: draft.content.articles[row.id],
                          })
                    }
                  >
                    <Pencil size={14} />
                  </Button>
                  <Button
                    aria-label={`Hapus ${row.title}`}
                    variant="ghost"
                    size="icon"
                    disabled={!!busy || !!draft.pendingCommit}
                    onClick={() => remove(section, row.id, row.title)}
                  >
                    <Trash2 size={15} />
                  </Button>
                </div>
              </div>
            );
          })
        }
      </Pages>
    );
  }
  return (
    <section className="admin-page">
      <div className="admin-heading">
        <div>
          <a className="breadcrumb" href="#beranda">
            <ArrowLeft size={13} /> Kembali ke portal
          </a>
          {space === 'Kata sandi' ? (
            <>
              <div className="eyebrow">RUANG PRIBADI</div>
              <h1>
                Brankas<span className="title-dot">.</span>
              </h1>
            </>
          ) : (
            <>
              <div className="eyebrow">RUANG PENGELOLA</div>
              <h1>
                Rawat konten.
                <br />
                Bagikan manfaat<span className="title-dot">.</span>
              </h1>
              <p>
                {google
                  ? 'Siapkan draf dan ajukan untuk ditinjau admin.'
                  : 'Tambah, edit, dan preview. Terbitkan saat semuanya siap.'}
              </p>
            </>
          )}
        </div>
        <div className="admin-connection">
          {google ? (
            <span className="connection-label online">
              <span className="status-dot" />
              {admin ? 'Admin' : 'Editor'} · Google
            </span>
          ) : (
            <>
              <span className={connected ? 'connection-label online' : 'connection-label'}>
                <span className="status-dot" />
                {connected
                  ? 'Terhubung ke GitHub'
                  : busy.startsWith('Memuat konten')
                    ? 'Menghubungkan GitHub…'
                    : 'Mode draf lokal'}
              </span>
              {connected && draft.remote && (
                <small>
                  {draft.remote.repository.owner}/{draft.remote.repository.repo} ·{' '}
                  {draft.remote.repository.branch}
                </small>
              )}
              <Button
                variant="outline"
                onClick={() => void connect()}
                disabled={!!busy || editorDirty}
              >
                <Github size={15} />
                {connected ? 'Muat ulang GitHub' : 'Coba hubungkan kembali'}
              </Button>
            </>
          )}
          <Button variant="ghost" size="sm" onClick={logout} disabled={!!busy}>
            <Unplug size={14} /> Keluar · @{session.login}
          </Button>
        </div>
      </div>
      <nav className="space-tabs" aria-label="Ruang admin">
        {[
          'Konten publik',
          'Dokumen privat',
          'Kata sandi',
          ...(google || admin ? ['Pengajuan'] : []),
          ...(admin ? ['Tim'] : []),
        ].map((name) => (
          <button
            key={name}
            disabled={!!busy}
            aria-pressed={space === name}
            onClick={() => {
              window.location.hash =
                name === 'Pengajuan'
                  ? 'admin/pengajuan'
                  : name === 'Tim'
                    ? 'admin/tim'
                    : name === 'Kata sandi'
                      ? 'admin/brankas'
                      : name === 'Dokumen privat'
                        ? 'admin/privat'
                        : 'admin';
            }}
          >
            {name === 'Dokumen privat'
              ? 'Dokumentasi privat'
              : name === 'Kata sandi'
                ? 'Penyimpanan sandi'
                : name}
          </button>
        ))}
      </nav>
      {space === 'Pengajuan' ? (
        <Proposals
          session={session}
          admin={admin}
          load={async (value) => {
            if (dirty || editorDirty || draft.pendingCommit || draft.images.length)
              throw Error('Selesaikan draf lokal dahulu.');
            if (!connected || !draft.remote) throw Error('Hubungkan GitHub dahulu.');
            validateContent(value.baseline);
            if (changedEntries(draft.baseline, value.baseline).length)
              throw Error('Konten GitHub telah berubah. Minta pengajuan baru.');
            await importDraft(new File([JSON.stringify(value)], 'pengajuan.json'));
            window.location.hash = 'admin';
          }}
        />
      ) : space === 'Tim' ? (
        <Team
          session={session}
          publish={(d) => {
            const id = slugify(d.title);
            window.location.hash = 'admin';
            setSection(d.kind);
            if (d.kind === 'app')
              openEditor({
                kind: 'app',
                item: {
                  id,
                  name: d.title,
                  category: d.category,
                  description: d.body,
                  url: d.url,
                  icon: 'globe',
                  color: 'blue',
                  tag: 'Aplikasi',
                },
              });
            else
              openEditor({
                kind: 'doc',
                item: {
                  id,
                  title: d.title,
                  category: d.category,
                  description: '',
                  icon: 'book',
                  minutes: 3,
                },
                body: d.body,
              });
          }}
        />
      ) : space === 'Dokumen privat' ? (
        <>
          <PrivateDocs session={session} editorial={google} />
        </>
      ) : space === 'Kata sandi' ? (
        <Vault session={session} />
      ) : (
        <>
          <div className="admin-flow">
            <span>
              <Pencil size={15} />
              1. Edit draf
            </span>
            <span>
              <Eye size={15} />
              2. Preview perubahan
            </span>
            <span>
              <CloudUpload size={15} />
              3. {google ? 'Ajukan ke admin' : 'Simpan ke GitHub'}
            </span>
          </div>
          {error && (
            <p className="error-message admin-feedback" role="alert">
              {error}
            </p>
          )}
          {(message || busy) && (
            <p className="admin-feedback admin-message" role="status">
              {busy ? <LoaderCircle size={15} className="spin" /> : <Check size={15} />}
              {busy || message}
            </p>
          )}
          {successSha && draft.remote && (
            <a
              className="text-link commit-link"
              target="_blank"
              rel="noopener noreferrer"
              href={`https://github.com/${draft.remote.repository.owner}/${draft.remote.repository.repo}/commit/${successSha}`}
            >
              Lihat commit {successSha.slice(0, 7)}
              <ArrowUpRight size={14} />
            </a>
          )}
          {draft.pendingCommit && (
            <div className="pending-notice">
              <strong>Ada proses simpan yang perlu diperiksa.</strong>
              <p>Draf dikunci agar commit yang sama tidak diterbitkan berulang.</p>
              <Button onClick={() => void recover()} disabled={!!busy}>
                Periksa status simpan
              </Button>
            </div>
          )}
          <div className="admin-layout">
            <div className="admin-main">
              <div className="admin-toolbar">
                <div className="filter-tabs" role="group" aria-label="Jenis konten admin">
                  <button
                    className={section === 'app' ? 'selected' : ''}
                    aria-pressed={section === 'app'}
                    onClick={() => {
                      setSection('app');
                      setQuery('');
                    }}
                  >
                    Aplikasi <span>{draft.content.applications.length}</span>
                  </button>
                  <button
                    className={section === 'doc' ? 'selected' : ''}
                    aria-pressed={section === 'doc'}
                    onClick={() => {
                      setSection('doc');
                      setQuery('');
                    }}
                  >
                    Dokumentasi <span>{draft.content.documents.length}</span>
                  </button>
                </div>
                <Button
                  className="primary-button"
                  onClick={create}
                  disabled={!!busy || !!draft.pendingCommit}
                >
                  <Plus size={15} />
                  Tambah {section === 'app' ? 'aplikasi' : 'dokumen'}
                </Button>
              </div>
              {section === 'app' && (
                <>
                  {' '}
                  <div className="admin-filter">
                    <Search size={16} />
                    <Input
                      aria-label="Cari konten admin"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Cari nama atau kategori…"
                    />
                  </div>
                </>
              )}
              <div className="admin-list">
                {section === 'doc' ? (
                  <GuideList items={rows}>{renderRows}</GuideList>
                ) : (
                  renderRows(matching, section + query)
                )}
                {!matching.length && (
                  <div className="empty-state">
                    <FileText size={25} />
                    <h2>{query ? 'Tidak ada konten yang cocok.' : 'Mulai konten pertama Anda.'}</h2>
                    <p>
                      {query ? 'Coba kata kunci lain.' : 'Klik Tambah untuk membuat konten baru.'}
                    </p>
                  </div>
                )}
              </div>
              <p className="admin-local-note">
                <ShieldCheck size={14} /> Draf browser dan konten situs terpisah. Edit formulir
                perlu diterapkan ke draf terlebih dahulu.
              </p>
            </div>
            <aside className="admin-summary">
              <div className="eyebrow">SEBELUM DITERBITKAN</div>
              <h2>{changes.length} perubahan</h2>
              <p>
                {dirty
                  ? 'Periksa setiap perubahan sebelum melanjutkan.'
                  : 'Belum ada perubahan dari versi dasar draf.'}
              </p>
              <div className="change-list">
                {changes.map((c) => (
                  <div key={`${c.kind}-${c.id}`}>
                    <span className={`change-label ${c.action === 'Hapus' ? 'removed' : ''}`}>
                      {c.action}
                    </span>
                    <span>
                      {c.title}
                      <small>{c.kind}</small>
                    </span>
                  </div>
                ))}
              </div>
              {images.length > 0 && (
                <p className="small muted">{images.length} gambar baru akan disertakan.</p>
              )}
              <Button
                className="primary-button"
                onClick={() => {
                  setAcknowledged(false);
                  setReviewOpen(true);
                }}
                disabled={!dirty || !!busy || !!draft.pendingCommit || editorDirty}
              >
                <Eye size={15} />
                Preview perubahan
              </Button>
              <Button variant="outline" onClick={exportDraft} disabled={!!busy}>
                <Download size={14} />
                Ekspor draf
              </Button>
              <label className={`admin-import ${busy || draft.pendingCommit ? 'disabled' : ''}`}>
                Impor draf
                <input
                  aria-label="Impor draf JSON"
                  type="file"
                  accept=".json,application/json"
                  disabled={!!busy || !!draft.pendingCommit}
                  onChange={(e) => {
                    void importDraft(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
              <Button
                variant="ghost"
                size="sm"
                disabled={(!dirty && !draft.images.length) || !!busy || !!draft.pendingCommit}
                onClick={() =>
                  ask({
                    title: 'Batalkan seluruh perubahan draf?',
                    description:
                      'Draf akan dikembalikan ke versi dasar terakhir. Semua perubahan konten dan gambar baru pada draf akan dilepas.',
                    destructive: true,
                    action: async () => {
                      await persist({
                        ...draft,
                        content: cloneContent(draft.baseline),
                        images: [],
                      });
                      setEditor(null);
                      setMessage('Draf dikembalikan ke versi dasar.');
                    },
                  })
                }
              >
                Batalkan perubahan draf
              </Button>
              <small className="summary-hint">
                {google
                  ? 'Draf lokal belum dikirim. Gunakan preview untuk mengajukan perubahan.'
                  : connected
                    ? 'Target simpan mengikuti repositori dan branch yang terhubung.'
                    : 'Coba hubungkan kembali untuk menyimpan. Preview dan draf dapat digunakan tanpa koneksi.'}
              </small>
            </aside>
          </div>
        </>
      )}
      <Dialog
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open && !busy) closeEditor();
        }}
      >
        <DialogContent className="admin-editor-dialog" showCloseButton={false}>
          <DialogHeader>
            <div className="editor-header">
              <div>
                <div className="eyebrow">{editor?.originalId ? 'EDIT KONTEN' : 'KONTEN BARU'}</div>
                <DialogTitle>{editor?.kind === 'app' ? 'Aplikasi' : 'Dokumentasi'}</DialogTitle>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Tutup editor"
                onClick={closeEditor}
                disabled={!!busy}
              >
                <X size={18} />
              </Button>
            </div>
            <DialogDescription>
              Perubahan disimpan ke draf terlebih dahulu, lalu dipreview sebelum diajukan atau
              diterbitkan.
            </DialogDescription>
          </DialogHeader>
          {editor && (
            <>
              <div className="editor-tabs">
                <Button
                  variant={!editorPreview ? 'secondary' : 'ghost'}
                  onClick={() => setEditorPreview(false)}
                >
                  <Pencil size={14} />
                  Tulis
                </Button>
                <Button
                  variant={editorPreview ? 'secondary' : 'ghost'}
                  onClick={() => setEditorPreview(true)}
                >
                  <Eye size={14} />
                  Preview konten
                </Button>
                <span>{editorDirty ? 'Belum diterapkan ke draf' : 'Sesuai draf'}</span>
              </div>
              {editorPreview ? (
                <div className="editor-live-preview">
                  {editor.kind === 'app' ? (
                    <div className="app-card preview-app">
                      <span className={`icon-tile ${editor.item.color}`}>
                        <FileText size={22} />
                      </span>
                      <h3>
                        {editor.item.name || 'Nama aplikasi'}
                        <ArrowUpRight size={17} />
                      </h3>
                      <p>{editor.item.description || 'Deskripsi aplikasi akan tampil di sini.'}</p>
                      <span className="card-tag">{editor.item.tag}</span>
                      <p className="preview-url">{editor.item.url || 'https://…'}</p>
                    </div>
                  ) : (
                    <>
                      <div className="eyebrow">
                        {topicName(editor.item)} · {editor.item.minutes} menit baca
                      </div>
                      <h2>{editor.item.title || 'Judul dokumentasi'}</h2>
                      <p className="muted">{editor.item.description}</p>
                      <article className="article-content">
                        <MarkdownContent media={media}>
                          {editor.body || 'Tulis isi dokumentasi untuk melihat preview.'}
                        </MarkdownContent>
                      </article>
                    </>
                  )}
                </div>
              ) : (
                <div className="editor-form">
                  <div className="form-grid">
                    <label>
                      {editor.kind === 'app' ? 'Nama aplikasi' : 'Judul dokumen'}
                      <Input
                        maxLength={editor.kind === 'app' ? 120 : 160}
                        value={editor.kind === 'app' ? editor.item.name : editor.item.title}
                        onChange={(e) =>
                          updateField(editor.kind === 'app' ? 'name' : 'title', e.target.value)
                        }
                      />
                    </label>
                    <label>
                      ID / slug
                      <Input
                        maxLength={80}
                        disabled={!!editor.originalId}
                        value={editor.item.id}
                        onChange={(e) => {
                          setIdTouched(true);
                          updateField('id', e.target.value);
                        }}
                      />
                      <small>
                        {editor.originalId
                          ? 'ID tetap agar tautan lama tetap berfungsi.'
                          : 'Huruf kecil, angka, dan tanda hubung. Contoh: panduan-jaringan'}
                      </small>
                    </label>
                    <label className="full-width">
                      Deskripsi singkat
                      <textarea
                        maxLength={500}
                        value={editor.item.description}
                        onChange={(e) => updateField('description', e.target.value)}
                      />
                    </label>
                    {editor.kind === 'doc' ? (
                      <TopicFields
                        items={draft.content.documents}
                        value={editor.item}
                        change={(fields) =>
                          setEditor({ ...editor, item: { ...editor.item, ...fields } })
                        }
                      />
                    ) : (
                      <label>
                        Kategori
                        <Input
                          list="app-categories"
                          maxLength={80}
                          value={editor.item.category}
                          onChange={(e) => updateField('category', e.target.value)}
                        />
                        <datalist id="app-categories">
                          {[...new Set(draft.content.applications.map((a) => a.category))].map(
                            (v) => (
                              <option key={v} value={v} />
                            ),
                          )}
                        </datalist>
                      </label>
                    )}
                    <label>
                      Ikon
                      <select
                        value={editor.item.icon}
                        onChange={(e) => updateField('icon', e.target.value)}
                      >
                        {(editor.kind === 'app' ? APP_ICONS : DOC_ICONS).map((icon) => (
                          <option value={icon} key={icon}>
                            {icon}
                          </option>
                        ))}
                      </select>
                    </label>
                    {editor.kind === 'app' ? (
                      <>
                        <label className="full-width">
                          URL aplikasi (HTTPS)
                          <Input
                            type="url"
                            maxLength={2048}
                            value={editor.item.url}
                            placeholder="https://…"
                            onChange={(e) => updateField('url', e.target.value)}
                          />
                        </label>
                        <label>
                          Label kartu
                          <Input
                            maxLength={80}
                            value={editor.item.tag}
                            onChange={(e) => updateField('tag', e.target.value)}
                          />
                        </label>
                        <label>
                          Warna
                          <select
                            value={editor.item.color}
                            onChange={(e) => updateField('color', e.target.value)}
                          >
                            {COLORS.map((color) => (
                              <option key={color} value={color}>
                                {color}
                              </option>
                            ))}
                          </select>
                        </label>
                      </>
                    ) : (
                      <label>
                        Waktu baca (menit)
                        <Input
                          type="number"
                          min={1}
                          max={120}
                          value={editor.item.minutes}
                          onChange={(e) => updateField('minutes', Number(e.target.value))}
                        />
                      </label>
                    )}
                  </div>
                  {editor.kind === 'doc' && (
                    <div className="markdown-editor">
                      <div className="markdown-toolbar">
                        <label htmlFor="document-body">Isi dokumentasi (Markdown)</label>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setEditor({
                              ...editor,
                              body:
                                editor.body ||
                                `# ${editor.item.title || 'Judul dokumentasi'}\n\nPengantar singkat.\n\n## Langkah-langkah\n\n1. Langkah pertama.\n2. Langkah berikutnya.\n\n## Catatan\n\nTambahkan informasi pendukung di sini.\n`,
                            })
                          }
                          disabled={!!editor.body.trim()}
                        >
                          Gunakan template
                        </Button>
                      </div>
                      <div className="image-toolbar">
                        <label>
                          Deskripsi gambar
                          <Input
                            value={imageAlt}
                            placeholder="Contoh: Tampilan menu pengolahan"
                            maxLength={180}
                            onChange={(e) => setImageAlt(e.target.value)}
                          />
                        </label>
                        <label className="upload-button">
                          <ImagePlus size={15} />
                          Sisipkan gambar
                          <input
                            type="file"
                            aria-label="Sisipkan gambar dokumentasi"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            disabled={!!busy}
                            onChange={(e) => {
                              void insertImage(e.target.files?.[0]);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                      <p className="small muted">
                        PNG, JPEG, WebP, GIF · maks. 2 MB/gambar. Gambar disisipkan pada posisi
                        kursor. Isi deskripsi untuk pembaca layar.
                      </p>
                      <textarea
                        ref={textareaRef}
                        id="document-body"
                        className="markdown-source"
                        spellCheck={false}
                        value={editor.body}
                        placeholder={'# Judul dokumentasi\n\nTulis panduan Anda…'}
                        onChange={(e) => setEditor({ ...editor, body: e.target.value })}
                      />
                      <div className="markdown-help">
                        <code>## Judul bagian</code>
                        <code>**teks tebal**</code>
                        <code>- Daftar</code>
                        <code>[Tautan](https://…)</code>
                      </div>
                      {draft.images.length > 0 && (
                        <details className="image-library">
                          <summary>Gambar draf ({draft.images.length})</summary>
                          <div>
                            {draft.images.map((image) => (
                              <div className="image-library-item" key={image.path}>
                                <img src={media[image.path]} alt={image.name} />
                                <span>
                                  {image.name}
                                  <small>{image.path}</small>
                                </span>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={
                                    editor.body.includes(image.path) ||
                                    draft.content.documents.some((d) =>
                                      draft.content.articles[d.id].includes(image.path),
                                    )
                                  }
                                  onClick={() => {
                                    void persist({
                                      ...draft,
                                      images: draft.images.filter((i) => i.path !== image.path),
                                    }).catch(notifyError);
                                  }}
                                >
                                  Hapus
                                </Button>
                              </div>
                            ))}
                          </div>
                          <p className="small muted">
                            Hapus referensi gambar dari isi dan terapkan draf sebelum melepas gambar
                            yang tidak digunakan.
                          </p>
                        </details>
                      )}
                    </div>
                  )}
                </div>
              )}
              {error && (
                <p className="error-message" role="alert">
                  {error}
                </p>
              )}
              {busy && (
                <p className="small muted" role="status">
                  {busy}
                </p>
              )}
              <div className="editor-footer">
                <span>
                  {editorDirty
                    ? 'Formulir belum tersimpan ke draf.'
                    : 'Perubahan selanjutnya akan disimpan sebagai draf.'}
                </span>
                <Button variant="outline" onClick={closeEditor} disabled={!!busy}>
                  Batal
                </Button>
                <Button
                  className="primary-button"
                  disabled={!!busy}
                  onClick={() => void applyEditor()}
                >
                  <Check size={15} />
                  Terapkan ke draf
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={reviewOpen}
        onOpenChange={(open) => {
          if (!busy) {
            setReviewOpen(open);
            setAcknowledged(false);
          }
        }}
      >
        <DialogContent className="admin-review-dialog" showCloseButton={!busy}>
          <DialogHeader>
            <div className="eyebrow">TINJAU SEBELUM DITERBITKAN</div>
            <DialogTitle>Preview perubahan</DialogTitle>
            <DialogDescription>
              {changes.length} perubahan konten
              {images.length ? ` dan ${images.length} gambar baru` : ''}. Belum ada yang dikirim ke
              GitHub.
            </DialogDescription>
          </DialogHeader>
          <div className="review-content">
            {!!cleanup.length && (
              <p className="deleted-preview">
                Gambar yang ikut dihapus ({cleanup.length}): {cleanup.join(', ')}
              </p>
            )}
            {changes.map((change) => (
              <section className="review-change" key={`${change.kind}-${change.id}`}>
                <div className="review-change-header">
                  <span className={`change-label ${change.action === 'Hapus' ? 'removed' : ''}`}>
                    {change.action}
                  </span>
                  <span>
                    {change.kind} · {change.title}
                  </span>
                </div>
                {change.action === 'Hapus' ? (
                  <p className="deleted-preview">
                    Konten ini akan dihapus dari portal. Gambar yang masih digunakan artikel lain
                    tetap disimpan.
                  </p>
                ) : change.kind === 'Aplikasi' ? (
                  (() => {
                    const app = draft.content.applications.find((a) => a.id === change.id)!;
                    return (
                      <div className="app-card preview-app">
                        <span className={`icon-tile ${app.color}`}>
                          <FileText size={22} />
                        </span>
                        <h3>
                          {app.name}
                          <ArrowUpRight size={17} />
                        </h3>
                        <p>{app.description}</p>
                        <span className="card-tag">
                          {app.category} · {app.tag}
                        </span>
                        <p className="preview-url">{app.url}</p>
                      </div>
                    );
                  })()
                ) : (
                  (() => {
                    const doc = draft.content.documents.find((d) => d.id === change.id)!;
                    return (
                      <details className="review-document" open>
                        <summary>{doc.title}</summary>
                        <div className="small muted">
                          {topicName(doc)} · {doc.minutes} menit
                        </div>
                        <article className="article-content">
                          <MarkdownContent media={media}>
                            {draft.content.articles[doc.id]}
                          </MarkdownContent>
                        </article>
                      </details>
                    );
                  })()
                )}
              </section>
            ))}
          </div>
          <div className="publish-panel">
            <label>
              {google ? 'Ringkasan pengajuan' : 'Pesan commit'}
              <Input
                value={commitMessage}
                maxLength={200}
                onChange={(e) => setCommitMessage(e.target.value)}
              />
            </label>
            <label className="review-acknowledgement">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
                disabled={!!busy}
              />
              <span>
                Saya sudah memeriksa konten, tautan, gambar, dan penghapusan pada preview ini.
              </span>
            </label>
            <p className="small muted">
              {google
                ? 'Pengajuan disimpan di D1. Hanya pengelola GitHub dapat menerbitkan setelah persetujuan.'
                : connected && draft.remote
                  ? `Tujuan: ${draft.remote.repository.owner}/${draft.remote.repository.repo} · branch ${draft.remote.repository.branch}. Perubahan akan tampil setelah deployment berhasil.`
                  : 'Draf dapat dipreview sekarang. Coba hubungkan kembali dari halaman admin untuk menerbitkan.'}
            </p>
            {error && (
              <p className="error-message" role="alert">
                {error}
              </p>
            )}
            {busy && (
              <p role="status" className="small muted">
                {busy}
              </p>
            )}
            <div className="review-actions">
              <Button
                variant="outline"
                disabled={!!busy}
                onClick={() => {
                  setReviewOpen(false);
                  setAcknowledged(false);
                }}
              >
                Kembali mengedit
              </Button>
              {draft.pendingCommit ? (
                <Button onClick={() => void recover()} disabled={!!busy}>
                  Periksa status simpan
                </Button>
              ) : (
                <Button
                  className="primary-button"
                  onClick={() => void (google ? propose() : publish())}
                  disabled={
                    (!google && (!connected || !draft.remote)) ||
                    !acknowledged ||
                    !commitMessage.trim() ||
                    !!busy ||
                    editorDirty
                  }
                >
                  <CloudUpload size={15} />
                  {google ? 'Ajukan ke admin' : 'Simpan ke GitHub'}
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={confirmation !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmation(null);
        }}
      >
        <DialogContent className="confirm-dialog">
          <DialogHeader>
            <DialogTitle>{confirmation?.title}</DialogTitle>
            <DialogDescription>{confirmation?.description}</DialogDescription>
          </DialogHeader>
          <div className="confirm-actions">
            <Button variant="outline" onClick={() => setConfirmation(null)}>
              Kembali
            </Button>
            <Button
              variant={confirmation?.destructive ? 'destructive' : 'default'}
              onClick={() => {
                const action = confirmation?.action;
                setConfirmation(null);
                Promise.resolve()
                  .then(() => action?.())
                  .catch(notifyError);
              }}
            >
              Ya, lanjutkan
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
