import { GuideReader, GuideList } from '@/components/Guides';
import { topicName, matchesGuide, articleExcerpt } from '@/lib/topics';
import { Pages } from '@/components/Pages';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Braces,
  CheckCheck,
  ChevronRight,
  Compass,
  Database,
  ExternalLink,
  FileText,
  Files,
  Globe2,
  Layers3,
  Menu,
  MessagesSquare,
  Moon,
  Search,
  ShieldCheck,
  Star,
  Sun,
  Table2,
  TextCursorInput,
  Wrench,
  X,
} from 'lucide-react';
import { MarkdownContent } from '@/components/MarkdownContent';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  applications,
  documents as catalogDocs,
  documentSources,
  toolCatalog,
} from '@/data/catalog';
import { Highlight } from '@/components/ReadingTools';
declare const __GUIDE_DATES__: Record<string, number>;
const documents = catalogDocs.map((d) => ({
  ...d,
  updated: __GUIDE_DATES__[d.id],
  searchText: documentSources['../content/' + d.id + '.md'] || '',
}));
function readIds(key: string): string[] {
  const value = stored<unknown>(key, []);
  return Array.isArray(value) ? value.filter((id) => documents.some((d) => d.id === id)) : [];
}
function saveIds(key: string, ids: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    /* keep in memory */
  }
}

import type { ToolId } from '@/data/catalog';
import { ToolWorkbench } from '@/components/ToolWorkbench';
import './Hub.css';
const Admin = lazy(() => import('@/admin/Admin'));

const year = new Date().getFullYear();

type Page = 'beranda' | 'aplikasi' | 'tools' | 'dokumentasi' | 'favorit' | 'admin';
const pageNames: Record<Page, string> = {
  beranda: 'Beranda',
  aplikasi: 'Aplikasi',
  tools: 'Tools',
  dokumentasi: 'Dokumentasi',
  favorit: 'Favorit',
  admin: 'Admin',
};
const icons: Record<string, ComponentType<{ size?: number; className?: string }>> = {
  globe: Globe2,
  chart: BarChart3,
  database: Database,
  files: Files,
  messages: MessagesSquare,
  layers: Layers3,
  braces: Braces,
  table: Table2,
  text: TextCursorInput,
  compass: Compass,
  check: CheckCheck,
  wrench: Wrench,
  book: BookOpen,
};
function Icon({ name, size = 21 }: { name: string; size?: number }) {
  const Component = icons[name] || FileText;
  return <Component size={size} />;
}
function stored<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback;
  } catch {
    return fallback;
  }
}
function currentRoute() {
  const [route, id] = window.location.hash.slice(1).split('/');
  return {
    page: (route && Object.hasOwn(pageNames, route) ? route : 'beranda') as Page,
    id: (route === 'dokumentasi' ? id?.split('?')[0] : id) || null,
    anchor: new URLSearchParams(id?.split('?')[1]).get('bagian'),
  };
}

export default function Hub() {
  const [route, setRoute] = useState(currentRoute);
  const page = route.page;
  const [menuOpen, setMenuOpen] = useState(false);
  const [dark, setDark] = useState(() => stored<boolean>('ipds-dark', false) === true);
  const [favorites, setFavorites] = useState<string[]>(() => {
    const value = stored<unknown>('ipds-favorites', []);
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  });
  const [category, setCategory] = useState('Semua');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const activeTool = toolCatalog.find((t) => t.id === route.id);
  const [marks, setMarks] = useState(() => readIds('ipds-bookmarks'));
  const [recent, setRecent] = useState(() => readIds('ipds-recent-docs'));
  const activeDoc = documents.find((d) => d.id === route.id);

  useEffect(() => {
    if (page !== 'dokumentasi' || !activeDoc) return;
    const timer = window.setTimeout(
      () =>
        setRecent((old) => [activeDoc.id, ...old.filter((id) => id !== activeDoc.id)].slice(0, 5)),
      120,
    );
    return () => window.clearTimeout(timer);
  }, [activeDoc, page]);
  useEffect(() => saveIds('ipds-recent-docs', recent), [recent]);
  useEffect(() => saveIds('ipds-bookmarks', marks), [marks]);
  useEffect(() => {
    const handler = () => {
      setRoute(currentRoute());
      setMenuOpen(false);
      setQuery('');
      setCategory('Semua');
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', handler);
    const keyboard = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', keyboard);
    return () => {
      window.removeEventListener('hashchange', handler);
      window.removeEventListener('keydown', keyboard);
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('ipds-dark', JSON.stringify(dark));
    } catch {
      /* Storage may be unavailable in private browsing. */
    }
  }, [dark]);
  useEffect(() => {
    document.title = `${activeDoc?.title || pageNames[page]} · IPDS Digital Hub`;
  }, [page, activeDoc]);

  // oxlint-disable-next-line react/immutability -- Hash navigation updates browser history.
  function navigate(next: Page, id?: string) {
    window.location.hash = `${next}${id ? `/${id}` : ''}`;
  }
  function toggleFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id];
    setFavorites(next);
    try {
      localStorage.setItem('ipds-favorites', JSON.stringify(next));
    } catch {
      /* Favorites remain available for this session. */
    }
  }
  function search() {
    setSearchQuery('');
    setSearchOpen(true);
  }
  const filteredApps = applications.filter(
    (app) =>
      (page !== 'favorit' || favorites.includes(app.id)) &&
      (category === 'Semua' || category === app.category) &&
      `${app.name} ${app.description} ${app.category}`.toLowerCase().includes(query.toLowerCase()),
  );
  const searchTerm = searchQuery.trim().toLowerCase();
  const searchApps = applications.filter((a) =>
    `${a.name} ${a.description} ${a.category}`.toLowerCase().includes(searchTerm),
  );
  const searchTools = toolCatalog.filter((t) =>
    `${t.name} ${t.description}`.toLowerCase().includes(searchTerm),
  );
  const searchDocs = documents.filter((d) => matchesGuide(d, searchTerm));

  function renderAppCard({ app }: { app: (typeof applications)[number] }) {
    return (
      <Card key={app.id} className="app-card">
        <div className="card-top">
          <span className={`icon-tile ${app.color}`}>
            <Icon name={app.icon} />
          </span>
          <Button
            variant="ghost"
            size="icon"
            className={`favorite-button ${favorites.includes(app.id) ? 'is-favorite' : ''}`}
            aria-label={`${favorites.includes(app.id) ? 'Hapus' : 'Simpan'} ${app.name} ${favorites.includes(app.id) ? 'dari' : 'ke'} favorit`}
            aria-pressed={favorites.includes(app.id)}
            onClick={() => toggleFavorite(app.id)}
          >
            <Star size={17} />
          </Button>
        </div>
        <h3>
          <a href={app.url} target="_blank" rel="noopener noreferrer">
            {app.name}
            <ArrowUpRight size={17} />
            <span className="sr-only"> (tab baru)</span>
          </a>
        </h3>
        <p>{app.description}</p>
        <span className="card-tag">
          <span className={`dot ${app.color}`} />
          {app.tag}
        </span>
      </Card>
    );
  }
  function renderToolCards() {
    return (
      <div className="tool-grid">
        {toolCatalog.map((tool, i) => (
          <button className="tool-card" key={tool.id} onClick={() => navigate('tools', tool.id)}>
            <span className="tool-index">0{i + 1}</span>
            <span className={`icon-tile ${tool.color}`}>
              <Icon name={tool.icon} />
            </span>
            <h3>{tool.name}</h3>
            <p>{tool.description}</p>
            <span className="tool-card-bottom">
              Buka tool
              <ArrowUpRight size={17} />
            </span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="site-shell">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          headingRef.current?.focus();
        }}
      >
        Lewati ke konten
      </a>
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="#beranda" aria-label="IPDS Digital Hub — Beranda">
            <span className="brand-mark" aria-hidden="true">
              <img src={import.meta.env.BASE_URL + '6308.png'} alt="" />
            </span>
            <span>
              IPDS<span className="brand-subtitle">Digital Hub</span>
            </span>
          </a>
          <nav aria-label="Navigasi utama" className={menuOpen ? 'main-nav open' : 'main-nav'}>
            {(['beranda', 'aplikasi', 'tools', 'dokumentasi'] as Page[]).map((p) => (
              <a
                key={p}
                href={`#${p}`}
                className={page === p ? 'active' : ''}
                aria-current={page === p ? 'page' : undefined}
              >
                {pageNames[p]}
              </a>
            ))}
          </nav>
          <div className="header-actions">
            <Button variant="ghost" size="icon" aria-label="Cari di portal" onClick={search}>
              <Search size={18} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={dark ? 'Gunakan tema terang' : 'Gunakan tema gelap'}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </Button>
            <a
              aria-label="Favorit"
              className={`header-favorite ${page === 'favorit' ? 'active' : ''}`}
              href="#favorit"
            >
              <Star size={15} />
              <span>Favorit</span>
              {favorites.length > 0 && <span className="favorite-count">{favorites.length}</span>}
            </a>
            <a
              href="#admin"
              aria-label="Admin"
              title="Admin"
              aria-current={page === 'admin' ? 'page' : undefined}
              className="header-favorite header-admin"
            >
              <ShieldCheck size={16} aria-hidden="true" />
              <span>Admin</span>
            </a>
            <Button
              className="mobile-menu"
              variant="ghost"
              size="icon"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Tutup menu' : 'Buka menu'}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              {menuOpen ? <X size={19} /> : <Menu size={19} />}
            </Button>
          </div>
        </div>
      </header>

      <main id="main-content" className="main-container">
        {page === 'admin' ? (
          <Suspense fallback={<p className="admin-loading">Memuat ruang pengelola…</p>}>
            <Admin sectionId={route.id} />
          </Suspense>
        ) : page === 'beranda' ? (
          <>
            <section className="hero">
              <div className="eyebrow">
                <span className="status-dot" /> BPS KABUPATEN HULU SUNGAI UTARA
              </div>
              <h1 tabIndex={-1} ref={headingRef}>
                Ruang kerja digital.
                <br />
                Lebih <span className="serif-emphasis">tertata</span>
                <span className="title-dot">.</span>
              </h1>
              <p>
                Aplikasi, tools, dan pengetahuan dalam satu tempat.
                <br className="desktop-break" /> Untuk pekerjaan sehari-hari yang lebih mudah.
              </p>
              <div className="hero-actions">
                <Button className="primary-button" onClick={() => navigate('aplikasi')}>
                  Jelajahi aplikasi <ArrowRight size={16} />
                </Button>
                <Button
                  variant="outline"
                  className="secondary-button"
                  onClick={() => navigate('dokumentasi', 'mulai')}
                >
                  <BookOpen size={16} /> Kenali portal
                </Button>
              </div>
              <div className="hero-caption">Integrasi Pengolahan dan Diseminasi Statistik</div>
            </section>

            {(marks.length > 0 || recent.length > 0) && (
              <section className="reading-shelf" aria-label="Panduan saya">
                {[marks, recent].map(
                  (ids, i) =>
                    ids.length > 0 && (
                      <div key={i}>
                        <h2>
                          {i ? 'Terakhir dibaca' : 'Panduan tersimpan'}
                          {i === 1 && <button onClick={() => setRecent([])}>Hapus riwayat</button>}
                        </h2>
                        {ids.map((id) => (
                          <a key={id} href={'#dokumentasi/' + id}>
                            <BookOpen size={15} />
                            {documents.find((d) => d.id === id)?.title}
                          </a>
                        ))}
                      </div>
                    ),
                )}
              </section>
            )}
            <section className="workspace-stage" aria-label="Akses cepat ruang kerja">
              <div className="workspace-window">
                <div className="window-chrome">
                  <div className="window-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </div>
                  <span>Ruang kerja Anda</span>
                  <span className="window-label">IPDS / 6308</span>
                </div>
                <div className="workspace-body">
                  <div className="workspace-copy">
                    <span className="eyebrow">SEDIKIT LEBIH RAPI, SETIAP HARI</span>
                    <h2>
                      Mulai dari
                      <br />
                      yang Anda butuhkan.
                    </h2>
                    <p>
                      Lebih sedikit mencari.
                      <br />
                      Lebih banyak menyelesaikan.
                    </p>
                    <button className="text-link" onClick={search}>
                      Cari di Digital Hub <Search size={15} />
                      <kbd>Ctrl K</kbd>
                    </button>
                  </div>
                  <div className="quick-stack">
                    {applications[0] && (
                      <a
                        className="quick-item"
                        href={applications[0].url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span className={`icon-tile ${applications[0].color}`}>
                          <Icon name={applications[0].icon} size={20} />
                        </span>
                        <span>
                          <strong>{applications[0].name}</strong>
                          <small>{applications[0].tag}</small>
                        </span>
                        <ArrowUpRight size={17} />
                        <span className="sr-only"> (tab baru)</span>
                      </a>
                    )}
                    <button className="quick-item" onClick={() => navigate('tools', 'csv')}>
                      <span className="icon-tile green">
                        <Table2 size={20} />
                      </span>
                      <span>
                        <strong>Periksa data CSV</strong>
                        <small>Kenali data sebelum diolah</small>
                      </span>
                      <ArrowUpRight size={17} />
                    </button>
                    <button className="quick-item" onClick={() => navigate('dokumentasi')}>
                      <span className="icon-tile orange">
                        <BookOpen size={20} />
                      </span>
                      <span>
                        <strong>Temukan panduan</strong>
                        <small>Satu solusi, bisa dipakai kembali</small>
                      </span>
                      <ArrowUpRight size={17} />
                    </button>
                  </div>
                </div>
                <div className="workspace-footer">
                  <span>
                    <span className="status-dot" /> Satu pintu untuk pekerjaan IPDS
                  </span>
                  <span>Data mencerdaskan bangsa.</span>
                </div>
              </div>
              <div className="stage-note">
                <ShieldCheck size={14} /> Praktis, terhubung, dan mudah digunakan.
              </div>
            </section>

            <section className="content-section" id="aplikasi">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">01 / APLIKASI</div>
                  <h2>
                    Terhubung ke yang penting<span className="title-dot">.</span>
                  </h2>
                  <p>Pintu masuk ke layanan dan ekosistem data BPS.</p>
                </div>
                <a className="text-link" href="#aplikasi">
                  Semua aplikasi <ArrowRight size={16} />
                </a>
              </div>
              <div className="app-grid">
                {applications.slice(0, 3).map((app) => renderAppCard({ app }))}
              </div>
            </section>
            <section className="content-section tools-section">
              <div className="section-heading">
                <div>
                  <div className="eyebrow">02 / TOOLS</div>
                  <h2>
                    Pekerjaan kecil. Lebih cepat selesai<span className="title-dot">.</span>
                  </h2>
                  <p>Utilitas sederhana, langsung di browser Anda.</p>
                </div>
                <span className="local-label">
                  <ShieldCheck size={14} /> Diproses secara lokal
                </span>
              </div>
              {renderToolCards()}
            </section>
            <section className="content-section docs-home">
              <div className="docs-intro">
                <div className="eyebrow">03 / DOKUMENTASI</div>
                <h2>
                  Pengetahuan yang
                  <br />
                  tidak berhenti di Anda<span className="title-dot">.</span>
                </h2>
                <p>
                  Catatan kecil hari ini bisa menjadi
                  <br />
                  jalan keluar untuk pekerjaan esok.
                </p>
                <a className="text-link" href="#dokumentasi">
                  Buka dokumentasi <ArrowRight size={16} />
                </a>
                <div className="book-art" aria-hidden="true">
                  <div />
                  <div />
                  <div />
                  <BookOpen size={36} strokeWidth={1} />
                </div>
              </div>
              <div className="doc-list">
                {documents.slice(0, 3).map((doc, i) => (
                  <a href={`#dokumentasi/${doc.id}`} className="doc-row" key={doc.id}>
                    <span className="doc-number">0{i + 1}</span>
                    <span>
                      <small>
                        {topicName(doc)} · {doc.minutes} menit baca
                      </small>
                      <h3>{doc.title}</h3>
                      <p>{doc.description}</p>
                    </span>
                    <ArrowUpRight size={18} />
                  </a>
                ))}
              </div>
            </section>
            <section className="closing-note">
              <span className="brand-mark" aria-hidden="true">
                <img src={import.meta.env.BASE_URL + '6308.png'} alt="" />
              </span>
              <h2>
                Satu tempat.
                <br />
                Banyak hal bisa diselesaikan<span className="title-dot">.</span>
              </h2>
              <p>Mulai dengan satu aplikasi, satu tool, atau satu catatan.</p>
              <a href="#aplikasi" className="text-link">
                Temukan yang Anda butuhkan <ArrowRight size={17} />
              </a>
            </section>
          </>
        ) : (
          <>
            {!(page === 'dokumentasi' && activeDoc) && (
              <div className="page-heading">
                <a className="breadcrumb" href="#beranda">
                  Digital Hub <ChevronRight size={13} /> {pageNames[page]}
                </a>
                <div className="eyebrow">
                  {page === 'aplikasi'
                    ? 'EKOSISTEM DIGITAL BPS'
                    : page === 'tools'
                      ? 'UTILITAS KERJA'
                      : page === 'favorit'
                        ? 'RUANG ANDA'
                        : 'CATATAN & PANDUAN'}
                </div>
                <h1 tabIndex={-1} ref={headingRef}>
                  {page === 'aplikasi'
                    ? 'Aplikasi'
                    : page === 'tools'
                      ? 'Tools untuk sehari-hari'
                      : page === 'favorit'
                        ? 'Yang sering Anda buka'
                        : 'Sedikit catatan, banyak manfaat'}
                  <span className="title-dot">.</span>
                </h1>
                <p>
                  {page === 'aplikasi'
                    ? 'Lebih mudah menemukan layanan yang Anda butuhkan.'
                    : page === 'tools'
                      ? 'Bereskan pekerjaan kecil dan lanjutkan hal yang lebih penting.'
                      : page === 'favorit'
                        ? 'Aplikasi pilihan Anda, tersimpan di browser ini.'
                        : 'Panduan praktis untuk memahami, mengerjakan, dan berbagi.'}
                </p>
              </div>
            )}

            {(page === 'aplikasi' || page === 'favorit') && (
              <section className="catalog-section">
                <div className="catalog-toolbar">
                  <div className="filter-tabs" role="group" aria-label="Kategori aplikasi">
                    {['Semua', ...new Set(applications.map((app) => app.category))].map((c) => (
                      <button
                        key={c}
                        className={category === c ? 'selected' : ''}
                        aria-pressed={category === c}
                        onClick={() => setCategory(c)}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <div className="filter-search">
                    <Search size={16} />
                    <Input
                      aria-label="Cari aplikasi"
                      placeholder="Cari aplikasi…"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>
                </div>
                <p className="result-count" aria-live="polite">
                  {filteredApps.length} aplikasi{category !== 'Semua' ? ` · ${category}` : ''}
                </p>
                <Pages key={JSON.stringify([page, category, query])} items={filteredApps}>
                  {(rows) => (
                    <div className="app-grid">{rows.map((app) => renderAppCard({ app }))}</div>
                  )}
                </Pages>
                {!filteredApps.length && (
                  <div className="empty-state">
                    <Star size={30} />
                    <h2>
                      {page === 'favorit' && !favorites.length
                        ? 'Simpan aplikasi pertama Anda.'
                        : 'Belum ada yang cocok.'}
                    </h2>
                    <p>
                      {page === 'favorit' && !favorites.length
                        ? 'Klik ikon bintang pada aplikasi agar mudah ditemukan kembali di sini.'
                        : 'Coba kata kunci lain atau pilih kategori Semua.'}
                    </p>
                    <Button
                      variant="outline"
                      onClick={() =>
                        page === 'favorit' && !favorites.length
                          ? navigate('aplikasi')
                          : (setQuery(''), setCategory('Semua'))
                      }
                    >
                      {page === 'favorit' && !favorites.length
                        ? 'Jelajahi aplikasi'
                        : 'Reset pencarian'}
                      <ArrowRight size={15} />
                    </Button>
                  </div>
                )}
              </section>
            )}
            {page === 'tools' && (
              <section className="catalog-section">
                <div className="tools-note">
                  <ShieldCheck size={17} />
                  <span>Tanpa unggah ke server. Seluruh tools berjalan di browser Anda.</span>
                </div>
                {renderToolCards()}
                <div className="section-footnote">
                  Pilih tool untuk membuka ruang kerja. Mendukung tempel teks dan unggah CSV hingga
                  2 MB.
                </div>
              </section>
            )}
            {page === 'dokumentasi' &&
              (activeDoc ? (
                <GuideReader
                  anchor={route.anchor}
                  bookmark={
                    <button
                      className="save-guide"
                      aria-pressed={marks.includes(activeDoc.id)}
                      onClick={() =>
                        setMarks((ids) =>
                          ids.includes(activeDoc.id)
                            ? ids.filter((id) => id !== activeDoc.id)
                            : [activeDoc.id, ...ids],
                        )
                      }
                    >
                      <Star
                        size={15}
                        fill={marks.includes(activeDoc.id) ? 'currentColor' : 'none'}
                      />
                      {marks.includes(activeDoc.id) ? 'Tersimpan' : 'Simpan panduan'}
                    </button>
                  }
                  headingRef={headingRef}
                  minutes={activeDoc.minutes}
                  items={documents}
                  current={activeDoc}
                  key={activeDoc.id}
                >
                  <MarkdownContent route={'#dokumentasi/' + activeDoc.id}>
                    {documentSources[`../content/${activeDoc.id}.md`]}
                  </MarkdownContent>
                </GuideReader>
              ) : (
                <section className="catalog-section">
                  <GuideList items={documents}>
                    {(items, key, keyword) => (
                      <Pages key={key} items={items}>
                        {(rows, start) => (
                          <div className="docs-grid">
                            {rows.map((doc, i) => (
                              <a
                                key={doc.id}
                                href={`#dokumentasi/${doc.id}`}
                                className="document-card"
                              >
                                <div className="card-top">
                                  <span className="icon-tile orange">
                                    <Icon name={doc.icon} />
                                  </span>
                                  <span className="doc-number">
                                    {String(start + i + 1).padStart(2, '0')}
                                  </span>
                                </div>
                                <span className="small muted">
                                  <Highlight text={topicName(doc)} query={keyword} /> ·{' '}
                                  {doc.minutes} menit
                                </span>
                                <h2>
                                  <Highlight text={doc.title} query={keyword} />
                                </h2>
                                <p>
                                  <Highlight
                                    text={
                                      articleExcerpt(doc.searchText, keyword) || doc.description
                                    }
                                    query={keyword}
                                  />
                                </p>
                                <span className="text-link">
                                  Baca panduan <ArrowRight size={16} />
                                </span>
                              </a>
                            ))}
                          </div>
                        )}
                      </Pages>
                    )}
                  </GuideList>
                </section>
              ))}
          </>
        )}
      </main>
      <footer className="site-footer">
        <div className="footer-main">
          <div>
            <a href="#beranda" className="brand footer-brand">
              <span className="brand-mark" aria-hidden="true">
                <img src={import.meta.env.BASE_URL + '6308.png'} alt="" />
              </span>
              IPDS Digital Hub
            </a>
            <p>
              Ruang digital untuk pekerjaan yang lebih tertata.
              <br />
              BPS Kabupaten Hulu Sungai Utara.
            </p>
          </div>
          <div className="footer-links">
            <div>
              <strong>Jelajahi</strong>
              <a href="#aplikasi">Aplikasi</a>
              <a href="#tools">Tools</a>
              <a href="#dokumentasi">Dokumentasi</a>
              <a href="./privasi.html">Kebijakan Privasi</a>
              <a href="./ketentuan.html">Syarat dan Ketentuan</a>
            </div>
            <div>
              <strong>Terhubung</strong>
              <a href="#admin">Kelola konten</a>
              <a
                href="https://hulusungaiutarakab.bps.go.id/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Website BPS HSU <ArrowUpRight size={13} />
                <span className="sr-only"> (tab baru)</span>
              </a>
              <a href="https://www.bps.go.id" target="_blank" rel="noopener noreferrer">
                Website BPS RI <ArrowUpRight size={13} />
                <span className="sr-only"> (tab baru)</span>
              </a>
              <a href="#dokumentasi/mulai">Tentang portal</a>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {year} IPDS · BPS Kabupaten Hulu Sungai Utara</span>
          <span>Data mencerdaskan bangsa.</span>
        </div>
      </footer>

      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent className="search-dialog">
          <DialogHeader>
            <DialogTitle>Temukan di Digital Hub</DialogTitle>
            <DialogDescription>
              Cari aplikasi, tools, atau panduan yang Anda butuhkan.
            </DialogDescription>
          </DialogHeader>
          <div className="global-search">
            <Search size={19} />
            <Input
              aria-label="Pencarian portal"
              placeholder="Ketik nama aplikasi, tool, atau panduan…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="search-results">
            {searchApps.length > 0 && (
              <div>
                <h3>Aplikasi</h3>
                {searchApps.map((a) => (
                  <a
                    href={a.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    key={a.id}
                    className="search-result"
                    onClick={() => setSearchOpen(false)}
                  >
                    <Icon name={a.icon} size={18} />
                    <span>
                      {a.name}
                      <small>{a.category}</small>
                    </span>
                    <ExternalLink size={14} />
                    <span className="sr-only"> (tab baru)</span>
                  </a>
                ))}
              </div>
            )}
            {searchTools.length > 0 && (
              <div>
                <h3>Tools</h3>
                {searchTools.map((t) => (
                  <button
                    className="search-result"
                    key={t.id}
                    onClick={() => {
                      setSearchOpen(false);
                      navigate('tools', t.id);
                    }}
                  >
                    <Icon name={t.icon} size={18} />
                    <span>
                      {t.name}
                      <small>{t.category}</small>
                    </span>
                    <ArrowRight size={14} />
                  </button>
                ))}
              </div>
            )}
            {searchDocs.length > 0 && (
              <div>
                <h3>Dokumentasi</h3>
                {searchDocs.map((d) => (
                  <button
                    className="search-result"
                    key={d.id}
                    onClick={() => {
                      setSearchOpen(false);
                      navigate('dokumentasi', d.id);
                    }}
                  >
                    <BookOpen size={18} />
                    <span>
                      <Highlight text={d.title} query={searchTerm} />
                      <small>
                        <Highlight
                          text={articleExcerpt(d.searchText, searchTerm) || d.category}
                          query={searchTerm}
                        />
                      </small>
                    </span>
                    <ArrowRight size={14} />
                  </button>
                ))}
              </div>
            )}
            {!searchApps.length && !searchTools.length && !searchDocs.length && (
              <p className="empty-search">
                Tidak ada hasil untuk “{searchQuery}”. Coba kata kunci lain.
              </p>
            )}
          </div>
          <div className="search-hint">
            Ctrl / ⌘ K untuk mencari <span>Esc untuk menutup</span>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={page === 'tools' && !!activeTool}
        onOpenChange={(open) => {
          if (!open) navigate('tools');
        }}
      >
        <DialogContent className="tool-dialog">
          <DialogHeader>
            <Badge className="tool-badge" variant="secondary">
              {activeTool?.category}
            </Badge>
            <DialogTitle className="tool-dialog-title">{activeTool?.name}</DialogTitle>
            <DialogDescription>{activeTool?.description}</DialogDescription>
          </DialogHeader>
          {activeTool && <ToolWorkbench key={activeTool.id} id={activeTool.id as ToolId} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
