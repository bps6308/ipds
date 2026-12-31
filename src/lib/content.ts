export interface Application {
  id: string;
  name: string;
  description: string;
  category: string;
  url: string;
  icon: string;
  color: string;
  tag: string;
}
export interface DocumentEntry {
  subcategory?: string;
  id: string;
  title: string;
  description: string;
  category: string;
  minutes: number;
  icon: string;
}
export interface ContentSnapshot {
  applications: Application[];
  documents: DocumentEntry[];
  articles: Record<string, string>;
}
export interface UploadedImage {
  path: string;
  name: string;
  mime: string;
  base64: string;
}
export interface Repository {
  owner: string;
  repo: string;
  branch: string;
}
export interface RemoteSnapshot {
  repository: Repository;
  head: string;
  tree: string;
  files: Record<string, string>;
  content: ContentSnapshot;
  media: Record<string, string>;
}
export interface AdminDraft {
  version: 1;
  baseline: ContentSnapshot;
  content: ContentSnapshot;
  images: UploadedImage[];
  remote?: RemoteSnapshot;
  pendingCommit?: string;
}
export const APP_ICONS = ['globe', 'chart', 'database', 'files', 'messages', 'layers'];
export const DOC_ICONS = ['book', 'compass', 'check', 'wrench', 'files', 'database'];
export const COLORS = ['blue', 'green', 'orange', 'purple'];
export const MEDIA_PATTERN = /^media\/[a-z0-9-]+\.(png|jpg|webp|gif)$/;
export const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export function slugify(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}
export function cloneContent(content: ContentSnapshot): ContentSnapshot {
  return structuredClone(content);
}
export function contentSignature(content: ContentSnapshot): string {
  return JSON.stringify({
    applications: content.applications,
    documents: content.documents,
    articles: Object.fromEntries(content.documents.map((d) => [d.id, content.articles[d.id]])),
  });
}
export function validateContent(value: unknown): asserts value is ContentSnapshot {
  if (!value || typeof value !== 'object') throw new Error('Format konten tidak valid.');
  const c = value as ContentSnapshot;
  if (
    !Array.isArray(c.applications) ||
    !Array.isArray(c.documents) ||
    !c.articles ||
    typeof c.articles !== 'object'
  )
    throw new Error('Aplikasi atau dokumentasi tidak valid.');
  if (c.applications.length > 500 || c.documents.length > 500)
    throw new Error('Maksimal 500 aplikasi dan 500 dokumen.');
  const checkText = (s: unknown, name: string, max = 500) => {
    if (typeof s !== 'string' || !s.trim() || s.length > max)
      throw new Error(`${name} wajib diisi (maks. ${max} karakter).`);
  };
  for (const [list, label] of [
    [c.applications, 'aplikasi'],
    [c.documents, 'dokumen'],
  ] as const) {
    const ids = new Set<string>();
    for (const item of list) {
      if (!item || typeof item !== 'object') throw new Error(`Format ${label} tidak valid.`);
      if (
        typeof item.id !== 'string' ||
        !ID_PATTERN.test(item.id) ||
        item.id.length > 80 ||
        ['__proto__', 'constructor', 'prototype'].includes(item.id)
      )
        throw new Error('ID hanya boleh huruf kecil, angka, dan tanda hubung.');
      if (ids.has(item.id)) throw new Error(`ID ${label} ${item.id} sudah digunakan.`);
      ids.add(item.id);
      checkText(item.category, 'Kategori', 80);
      checkText(item.description, 'Deskripsi');
    }
  }
  for (const app of c.applications) {
    checkText(app.name, 'Nama aplikasi', 120);
    checkText(app.tag, 'Label', 80);
    checkText(app.url, 'URL', 2048);
    let url: URL;
    try {
      url = new URL(app.url);
    } catch {
      throw new Error('URL aplikasi tidak valid.');
    }
    if (url.protocol !== 'https:' || url.username || url.password)
      throw new Error('Gunakan URL HTTPS tanpa kredensial.');
    if (!APP_ICONS.includes(app.icon) || !COLORS.includes(app.color))
      throw new Error('Ikon atau warna aplikasi tidak valid.');
  }
  for (const doc of c.documents) {
    if (doc.subcategory !== undefined && doc.subcategory !== '')
      checkText(doc.subcategory, 'Subkategori', 80);
    checkText(doc.title, 'Judul', 160);
    if (!DOC_ICONS.includes(doc.icon)) throw new Error('Ikon dokumentasi tidak valid.');
    if (!Number.isInteger(doc.minutes) || doc.minutes < 1 || doc.minutes > 120)
      throw new Error('Waktu baca harus 1–120 menit.');
    checkText(c.articles[doc.id], `Isi ${doc.title}`, 200_000);
  }
}
export function changedEntries(before: ContentSnapshot, after: ContentSnapshot) {
  const changes: {
    kind: 'Aplikasi' | 'Dokumentasi';
    id: string;
    title: string;
    action: 'Tambah' | 'Edit' | 'Hapus';
  }[] = [];
  for (const kind of ['Aplikasi', 'Dokumentasi'] as const) {
    const a = kind === 'Aplikasi' ? before.applications : before.documents;
    const b = kind === 'Aplikasi' ? after.applications : after.documents;
    for (const item of b) {
      const old = a.find((x) => x.id === item.id);
      if (
        !old ||
        JSON.stringify(old) !== JSON.stringify(item) ||
        (kind === 'Dokumentasi' && before.articles[item.id] !== after.articles[item.id])
      )
        changes.push({
          kind,
          id: item.id,
          title: 'name' in item ? item.name : item.title,
          action: old ? 'Edit' : 'Tambah',
        });
    }
    for (const item of a)
      if (!b.some((x) => x.id === item.id))
        changes.push({
          kind,
          id: item.id,
          title: 'name' in item ? item.name : item.title,
          action: 'Hapus',
        });
  }
  return changes;
}
export function referencedImages(content: ContentSnapshot, images: UploadedImage[]) {
  const markdown = content.documents.map((d) => content.articles[d.id]).join('\n');
  return images.filter((image) => markdown.includes(image.path));
}
export function contentFiles(content: ContentSnapshot): Record<string, string> {
  validateContent(content);
  return {
    'src/data/applications.json': JSON.stringify(content.applications, null, 2) + '\n',
    'src/data/documents.json': JSON.stringify(content.documents, null, 2) + '\n',
    ...Object.fromEntries(
      content.documents.map((d) => [`src/content/${d.id}.md`, content.articles[d.id]]),
    ),
  };
}
export function validRepository(repo: Repository) {
  return (
    /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/.test(repo.owner) &&
    /^[a-zA-Z0-9_.-]{1,100}$/.test(repo.repo) &&
    !['.', '..'].includes(repo.repo) &&
    !!repo.branch &&
    repo.branch.length <= 200 &&
    !/[\s~^:?*\u005b\\]/.test(repo.branch) &&
    !repo.branch.includes('..') &&
    !repo.branch.includes('@{') &&
    !repo.branch.endsWith('/') &&
    !repo.branch.endsWith('.') &&
    !repo.branch.endsWith('.lock') &&
    !repo.branch.startsWith('-')
  );
}
export function bytesBase64(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
export function decodeText(base64: string) {
  return new TextDecoder('utf-8', { fatal: true }).decode(
    Uint8Array.from(atob(base64.replace(/\s/g, '')), (c) => c.charCodeAt(0)),
  );
}
export async function prepareImage(file: File): Promise<UploadedImage> {
  if (file.size > 2_000_000) throw new Error('Gambar maksimal 2 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let extension = '',
    mime = '';
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n)) {
    extension = 'png';
    mime = 'image/png';
  } else if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) {
    extension = 'jpg';
    mime = 'image/jpeg';
  } else if (String.fromCharCode(...bytes.slice(0, 6)).match(/^GIF8[79]a$/)) {
    extension = 'gif';
    mime = 'image/gif';
  } else if (
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  ) {
    extension = 'webp';
    mime = 'image/webp';
  } else throw new Error('Gunakan gambar PNG, JPEG, WebP, atau GIF. SVG tidak didukung.');
  return {
    path: `media/${crypto.randomUUID()}.${extension}`,
    name: file.name,
    mime,
    base64: bytesBase64(bytes),
  };
}
export function removedMedia(
  before: ContentSnapshot,
  after: ContentSnapshot,
  files: Record<string, string>,
) {
  const remaining = after.documents.map((d) => after.articles[d.id]).join('\n');
  const deleted = before.documents
    .filter((d) => !after.documents.some((a) => a.id === d.id))
    .map((d) => before.articles[d.id])
    .join('\n');
  return Object.keys(files).filter(
    (path) =>
      path.startsWith('public/media/') &&
      MEDIA_PATTERN.test(path.slice(7)) &&
      deleted.includes(path.slice(7)) &&
      !remaining.includes(path.slice(7)),
  );
}
export function syncPlan(draft: AdminDraft, latest: ContentSnapshot) {
  if (draft.pendingCommit) return 'recover';
  const base = contentSignature(draft.baseline);
  if (!draft.images.length && base === contentSignature(draft.content)) return 'replace';
  return base === contentSignature(latest) ? 'keep' : 'confirm';
}

// Store only the entries touched by this proposal. The same merge also accepts legacy full snapshots.
export function proposalPayload(draft: AdminDraft) {
  const changes = changedEntries(draft.baseline, draft.content);
  const subset = (src: ContentSnapshot) => {
    const documents = src.documents.filter((d) =>
      changes.some((c) => c.kind === 'Dokumentasi' && c.id === d.id),
    );
    const applications = src.applications.filter((d) =>
      changes.some((c) => c.kind === 'Aplikasi' && c.id === d.id),
    );
    return {
      documents,
      applications,
      articles: Object.fromEntries(documents.map((d) => [d.id, src.articles[d.id]])),
    };
  };
  const content = subset(draft.content);
  return {
    version: 1 as const,
    baseline: subset(draft.baseline),
    content,
    images: referencedImages(content, draft.images),
  };
}
export function mergeProposal(current: ContentSnapshot, proposal: AdminDraft) {
  const { baseline, content } = proposal;
  validateContent(baseline);
  validateContent(content);
  const live = cloneContent(current);
  for (const c of changedEntries(baseline, content)) {
    const { id } = c;
    const doc = c.kind === 'Dokumentasi';
    const key = doc ? 'documents' : 'applications';
    const before = baseline[key].find((x) => x.id === id),
      now = live[key].find((x) => x.id === id);
    if (
      JSON.stringify(before) !== JSON.stringify(now) ||
      (doc && baseline.articles[id] !== current.articles[id])
    )
      throw Error('Konflik pada “' + c.title + '”. Periksa versi terbaru sebelum melanjutkan.');
    function apply<T extends { id: string }>(list: T[], after: T[]) {
      const next = after.find((x) => x.id === id),
        i = list.findIndex((x) => x.id === id);
      if (!next) list.splice(i, 1);
      else if (i < 0) list.push(next);
      else list[i] = next;
    }
    if (doc) {
      apply(live.documents, content.documents);
      if (c.action === 'Hapus') delete live.articles[id];
      else live.articles[id] = content.articles[id];
    } else apply(live.applications, content.applications);
  }
  validateContent(live);
  return live;
}
export const payloadBytes = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value)).length;
export const submissionLimit = 1850000;
export const formatBytes = (n: number) => n.toLocaleString('id-ID') + ' byte';
export async function optimizeImage(file: File) {
  if (file.size > 16000000) throw Error('Ukuran sumber maksimal 16 MB.');
  if (
    file.type === 'image/gif' ||
    file.size < 64000 ||
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
  )
    return file;
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    let best = file;
    for (const [edge, quality] of [
      [2200, 0.9],
      [1750, 0.83],
      [1400, 0.78],
    ]) {
      const ratio = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', quality),
      );
      if (blob && blob.size < best.size) best = new File([blob], file.name, { type: blob.type });
      if (best.size <= 750000) break;
    }
    return best;
  } finally {
    bitmap.close();
  }
}
