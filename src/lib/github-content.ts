import {
  contentFiles,
  decodeText,
  MEDIA_PATTERN,
  referencedImages,
  removedMedia,
  validRepository,
  validateContent,
} from './content.ts';
import type { ContentSnapshot, RemoteSnapshot, Repository, UploadedImage } from './content';
type GitEntry = { path: string; type: string; sha: string; size?: number; mode?: string };
export type GitFetch = typeof fetch;

export class GitHubContentClient {
  private token: string;
  private transport: GitFetch;
  readonly repository: Repository;
  constructor(repository: Repository, token: string, transport: GitFetch = fetch) {
    if (!validRepository(repository))
      throw new Error('Owner, repositori, atau branch tidak valid.');
    if (!token.trim()) throw new Error('Masukkan token GitHub terlebih dahulu.');
    this.repository = { ...repository };
    this.token = token.trim();
    this.transport = transport;
  }
  disconnect() {
    this.token = '';
  }
  private root() {
    return `/repos/${encodeURIComponent(this.repository.owner)}/${encodeURIComponent(this.repository.repo)}`;
  }
  private branchPath() {
    return this.repository.branch.split('/').map(encodeURIComponent).join('/');
  }
  private async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    if (!this.token) throw new Error('Sesi GitHub sudah diputus. Hubungkan kembali.');
    const response = await this.transport(`https://api.github.com${this.root()}${path}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${this.token}`,
        'X-GitHub-Api-Version': '2026-03-10',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
      cache: 'no-store',
      redirect: 'error',
    });
    if (!response.ok) {
      const messages: Record<number, string> = {
        401: 'Sesi berakhir. Silakan keluar dan masuk lagi.',
        403: 'Akses ditolak atau batas API tercapai. Periksa izin tulis, aturan branch, dan otorisasi organisasi.',
        404: 'Repositori, branch, atau berkas tidak ditemukan. Pastikan starter admin ini sudah diunggah dan akun memiliki akses.',
        409: 'Versi GitHub berubah. Muat ulang konten GitHub sebelum menyimpan.',
        422: 'GitHub menolak perubahan. Branch mungkin telah berubah atau dilindungi aturan repositori.',
      };
      throw new Error(
        messages[response.status] ||
          `GitHub tidak dapat menyelesaikan permintaan (HTTP ${response.status}).`,
      );
    }
    return response.json() as Promise<T>;
  }
  async head() {
    return (await this.request<{ object: { sha: string } }>(`/git/ref/heads/${this.branchPath()}`))
      .object.sha;
  }
  private async blob(sha: string) {
    return this.request<{ content: string; encoding: string }>(
      `/git/blobs/${encodeURIComponent(sha)}`,
    );
  }
  async load(): Promise<RemoteSnapshot> {
    const head = await this.head();
    const commit = await this.request<{ tree: { sha: string } }>(`/git/commits/${head}`);
    const tree = await this.request<{ tree: GitEntry[]; truncated: boolean }>(
      `/git/trees/${commit.tree.sha}?recursive=1`,
    );
    if (tree.truncated)
      throw new Error(
        'Daftar berkas repositori terlalu besar. Gunakan repositori khusus portal ini.',
      );
    const entries = Object.fromEntries(tree.tree.map((entry) => [entry.path, entry]));
    const read = async (path: string) => {
      const entry = entries[path];
      if (!entry || entry.type !== 'blob' || entry.mode === '120000')
        throw new Error(
          `Berkas ${path} tidak ditemukan atau bukan berkas biasa. Unggah starter admin ini terlebih dahulu.`,
        );
      if ((entry.size || 0) > 2_000_000) throw new Error(`Berkas ${path} melebihi batas 2 MB.`);
      return this.blob(entry.sha);
    };
    const [apps, docs] = await Promise.all([
      read('src/data/applications.json'),
      read('src/data/documents.json'),
    ]);
    const applications = JSON.parse(decodeText(apps.content));
    const documents = JSON.parse(decodeText(docs.content));
    if (!Array.isArray(documents) || documents.length > 500)
      throw new Error('Katalog dokumentasi tidak valid.');
    const articleEntries: [string, string][] = [];
    for (let i = 0; i < documents.length; i += 6) {
      const batch = await Promise.all(
        documents.slice(i, i + 6).map(async (doc: { id: string }) => {
          if (typeof doc?.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(doc.id))
            throw new Error('ID dokumen tidak valid.');
          return [doc.id, decodeText((await read(`src/content/${doc.id}.md`)).content)] as [
            string,
            string,
          ];
        }),
      );
      articleEntries.push(...batch);
    }
    const content = { applications, documents, articles: Object.fromEntries(articleEntries) };
    validateContent(content);
    const media: Record<string, string> = {};
    const paths = [
      ...new Set(
        articleEntries.flatMap(
          ([, text]) => text.match(/media\/[a-z0-9-]+\.(?:png|jpg|webp|gif)/g) || [],
        ),
      ),
    ];
    let total = 0;
    for (const path of paths) {
      const entry = entries[`public/${path}`];
      if (!entry) continue;
      total += entry.size || 0;
      if (total > 12_000_000)
        throw new Error('Gambar pada dokumentasi melebihi batas preview 12 MB.');
      const image = await read(`public/${path}`);
      const ext = path.split('.').pop();
      media[path] =
        `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${image.content.replace(/\s/g, '')}`;
    }
    return {
      repository: this.repository,
      head,
      tree: commit.tree.sha,
      files: Object.fromEntries(
        tree.tree.filter((e) => e.type === 'blob').map((e) => [e.path, e.sha]),
      ),
      content,
      media,
    };
  }
  async commitStatus(sha: string, base: string): Promise<'saved' | 'not-saved' | 'conflict'> {
    const head = await this.head();
    if (head === sha) return 'saved';
    if (head === base) return 'not-saved';
    const comparison = await this.request<{ status: string }>(`/compare/${sha}...${head}`);
    return ['ahead', 'identical'].includes(comparison.status) ? 'saved' : 'conflict';
  }
  async publish(
    remote: RemoteSnapshot,
    content: ContentSnapshot,
    images: UploadedImage[],
    message: string,
    prepared: (sha: string) => Promise<void>,
  ): Promise<{ sha: string; remote: RemoteSnapshot }> {
    validateContent(content);
    if (JSON.stringify(remote.repository) !== JSON.stringify(this.repository))
      throw new Error('Tujuan repositori berbeda. Hubungkan kembali.');
    if (!message.trim()) throw new Error('Isi pesan commit.');
    if ((await this.head()) !== remote.head)
      throw new Error(
        'Branch GitHub sudah berubah. Ekspor draf dan muat versi terbaru sebelum menyimpan.',
      );
    const before = contentFiles(remote.content),
      after = contentFiles(content);
    const treeEntries: {
      path: string;
      mode: '100644';
      type: 'blob';
      sha?: string | null;
      content?: string;
    }[] = [];
    for (const [path, value] of Object.entries(after))
      if (value !== before[path])
        treeEntries.push({ path, mode: '100644', type: 'blob', content: value });
    for (const path of Object.keys(before))
      if (!(path in after) && remote.files[path])
        treeEntries.push({ path, mode: '100644', type: 'blob', sha: null });
    const removed = removedMedia(remote.content, content, remote.files);
    for (const path of removed) treeEntries.push({ path, mode: '100644', type: 'blob', sha: null });
    const used = referencedImages(content, images);
    const references = content.documents.flatMap(
      (d) => content.articles[d.id].match(/media\/[a-z0-9-]+\.(?:png|jpg|webp|gif)/g) || [],
    );
    for (const path of references)
      if (!remote.files[`public/${path}`] && !used.some((image) => image.path === path))
        throw new Error(`Gambar ${path} tidak ditemukan. Unggah gambar sebelum menyimpan.`);
    if (used.reduce((n, image) => n + image.base64.length * 0.75, 0) > 12_000_000)
      throw new Error('Total gambar baru maksimal 12 MB.');
    if (!treeEntries.length && !used.length) throw new Error('Tidak ada perubahan untuk disimpan.');
    for (const image of used) {
      if (!MEDIA_PATTERN.test(image.path)) throw new Error('Lokasi gambar tidak valid.');
      if (remote.files[`public/${image.path}`])
        throw new Error('Nama gambar sudah ada di GitHub. Unggah ulang dengan nama baru.');
      const blob = await this.request<{ sha: string }>('/git/blobs', 'POST', {
        content: image.base64,
        encoding: 'base64',
      });
      treeEntries.push({
        path: `public/${image.path}`,
        mode: '100644',
        type: 'blob',
        sha: blob.sha,
      });
    }
    const tree = await this.request<{ sha: string }>('/git/trees', 'POST', {
      base_tree: remote.tree,
      tree: treeEntries,
    });
    const commit = await this.request<{ sha: string }>('/git/commits', 'POST', {
      message: message.trim(),
      tree: tree.sha,
      parents: [remote.head],
    });
    // Persist recovery state BEFORE the only operation that publishes the commit.
    await prepared(commit.sha);
    try {
      await this.request(`/git/refs/heads/${this.branchPath()}`, 'PATCH', {
        sha: commit.sha,
        force: false,
      });
    } catch {
      let status: string;
      try {
        status = await this.commitStatus(commit.sha, remote.head);
      } catch {
        throw new Error(
          'Hasil simpan belum diketahui. Gunakan Periksa status simpan sebelum mencoba kembali.',
        );
      }
      if (status !== 'saved')
        throw new Error(
          status === 'not-saved'
            ? 'Commit belum diterbitkan. Gunakan Periksa status simpan untuk memulihkan draf.'
            : 'Branch berubah saat menyimpan. Periksa status, ekspor draf, lalu muat versi GitHub terbaru.',
        );
    }
    const media = {
      ...remote.media,
      ...Object.fromEntries(used.map((i) => [i.path, `data:${i.mime};base64,${i.base64}`])),
    };
    for (const path of removed) delete media[path.slice(7)];
    const files = { ...remote.files };
    for (const entry of treeEntries) {
      if (entry.sha === null) delete files[entry.path];
      else files[entry.path] = entry.sha || commit.sha;
    }
    return {
      sha: commit.sha,
      remote: {
        repository: this.repository,
        head: commit.sha,
        tree: tree.sha,
        content: structuredClone(content),
        files,
        media,
      },
    };
  }
}
