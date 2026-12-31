import { useState, useId, useRef, useEffect, type ReactNode } from 'react';
import { ChevronDown, Menu, Search, X } from 'lucide-react';
import {
  choices,
  topicOptions,
  groups,
  norm,
  topicName,
  matchesGuide,
  type Guide,
  type Topic,
} from '@/lib/topics';
import './Guides.css';
import { Highlight, ReadingTools } from './ReadingTools';

export function TopicFields({
  value,
  items,
  change,
}: {
  value: Topic;
  items: Topic[];
  change: (next: Topic) => void;
}) {
  const id = useId();
  return (
    <>
      <label>
        Kategori
        <input
          className="topic-input"
          required
          maxLength={80}
          list={id + 'cat'}
          placeholder="Pilih atau ketik kategori"
          value={value.category}
          onChange={(e) =>
            change({
              category: e.target.value,
              subcategory: norm(value.category) === norm(e.target.value) ? value.subcategory : '',
            })
          }
        />
      </label>
      <datalist id={id + 'cat'}>
        {topicOptions(items).map((v) => (
          <option key={v} value={v} />
        ))}
      </datalist>
      <label>
        Subkategori (opsional)
        <input
          className="topic-input"
          maxLength={80}
          list={id + 'sub'}
          placeholder="Pilih atau ketik subkategori"
          value={value.subcategory || ''}
          onChange={(e) => change({ ...value, subcategory: e.target.value })}
        />
      </label>
      <datalist id={id + 'sub'}>
        {topicOptions(items, value.category).map((v) => (
          <option key={v} value={v} />
        ))}
      </datalist>
    </>
  );
}

export function GuideList<T extends Guide>({
  items,
  children,
}: {
  items: T[];
  children: (rows: T[], key: string, query: string) => ReactNode;
}) {
  const [query, q] = useState(''),
    [category, c] = useState(''),
    [sub, s] = useState('');
  const visible = items.filter((d) => matchesGuide(d, query, category, sub));
  const subs = choices(
    items.filter((d) => !category || norm(d.category) === norm(category)).map((d) => d.subcategory),
  );
  return (
    <>
      <div className="guide-controls">
        <label>
          <Search size={15} />
          <input
            aria-label="Cari panduan"
            placeholder="Cari panduan…"
            value={query}
            onChange={(e) => q(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter kategori"
          value={category}
          onChange={(e) => {
            c(e.target.value);
            s('');
          }}
        >
          <option value="">Semua kategori</option>
          {choices(items.map((d) => d.category)).map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select
          aria-label="Filter subkategori"
          disabled={!subs.length && !sub}
          value={sub}
          onChange={(e) => s(e.target.value)}
        >
          <option value="">Semua subkategori</option>
          {subs.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      {(query || category || sub) && (
        <div className="guide-summary">
          <span aria-live="polite">{visible.length} panduan ditemukan</span>
          <button
            type="button"
            onClick={() => {
              q('');
              c('');
              s('');
            }}
          >
            Hapus filter
          </button>
        </div>
      )}
      {children(visible, JSON.stringify([query, category, sub]), query)}
    </>
  );
}

function Branch({
  name,
  count,
  expanded,
  children,
}: {
  name: string;
  count: number;
  expanded: boolean;
  children: ReactNode;
}) {
  const [open, set] = useState(expanded);
  return (
    <div className="guide-branch">
      <button aria-expanded={open} onClick={() => set(!open)}>
        <ChevronDown size={14} />
        <span>{name}</span>
        <small>{count}</small>
      </button>
      {open && <div>{children}</div>}
    </div>
  );
}
export function GuideReader<T extends Guide>({
  items,
  current,
  bookmark,
  anchor,
  headingRef,
  minutes,
  children,
  go,
  back,
}: {
  items: T[];
  current: T;
  anchor?: string | null;
  bookmark?: ReactNode;
  headingRef?: React.Ref<HTMLHeadingElement>;
  minutes?: number;
  children: ReactNode;
  go?: (d: T) => void;
  back?: () => void;
}) {
  const [query, set] = useState('');
  const drawer = useRef<HTMLDialogElement>(null),
    article = useRef<HTMLDivElement>(null);
  const [heads, setHeads] = useState<HTMLElement[]>([]);
  const [size, resize] = useState(() => {
    try {
      const n = Number(localStorage.getItem('ipds.read.size'));
      return Number.isInteger(n) && n >= -2 && n <= 6 ? n : 0;
    } catch {
      return 0;
    }
  });
  const progress = useRef<HTMLProgressElement>(null);
  useEffect(() => {
    if (!anchor) return;
    const frame = requestAnimationFrame(() => {
      const h = document.getElementById(anchor);
      if (h && article.current?.contains(h)) h.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [anchor, current.id]);
  const [active, highlight] = useState(0);
  const [estimate, setEstimate] = useState(1);
  const pane = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = pane.current;
    if (!el) return;
    const sync = () => {
      const top = el.getBoundingClientRect().top;
      const position = window.innerWidth > 820 ? top + 110 : 155;
      const desktop = window.innerWidth > 820;
      const distance = desktop
        ? el.scrollHeight - el.clientHeight
        : el.offsetHeight - window.innerHeight + 64;
      const offset = desktop ? el.scrollTop : 64 - top;
      if (progress.current)
        progress.current.value =
          distance <= 0 ? 100 : Math.min(100, Math.max(0, (offset / distance) * 100));
      let selected = 0;
      heads.forEach((h, i) => {
        if (h.getBoundingClientRect().top <= position) selected = i;
      });
      highlight(selected);
    };
    sync();
    const observer = new ResizeObserver(sync);
    if (article.current) observer.observe(article.current);
    window.addEventListener('resize', sync);
    el.addEventListener('scroll', sync);
    window.addEventListener('scroll', sync);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', sync);
      el.removeEventListener('scroll', sync);
      window.removeEventListener('scroll', sync);
    };
  }, [heads]);

  useEffect(() => {
    const nodes = Array.from(
      article.current?.querySelectorAll<HTMLElement>('h2,h3,h4,h5,h6') ?? [],
    );
    setHeads(nodes);
    setEstimate(
      Math.max(1, Math.ceil((article.current?.innerText.split(/\s+/).length || 0) / 200)),
    );
  }, [current.id]);
  const results = items.filter((d) => matchesGuide(d, query));
  const siblings = items.filter((d) => norm(d.category) === norm(current.category));
  const related = items
    .filter((d) => d.id !== current.id)
    .sort((a, b) => {
      const rank = (d: T) =>
        Number(norm(d.category) === norm(current.category)) * 4 +
        Number(!!current.subcategory && norm(current.subcategory) === norm(d.subcategory)) * 2 +
        Number(
          d.title.split(/\s+/).some((t) => t.length > 4 && norm(current.title).includes(norm(t))),
        );
      return rank(b) - rank(a);
    })
    .slice(0, 3);
  const index = siblings.findIndex((d) => d.id === current.id);
  function target(d: T, label: ReactNode) {
    if (typeof label === 'string') label = <Highlight text={label} query={query} />;
    const active = d.id === current.id ? 'page' : undefined;
    const close = () => drawer.current?.close();
    return go ? (
      <button
        key={d.id}
        aria-current={active}
        onClick={() => {
          close();
          go(d);
        }}
      >
        {label}
      </button>
    ) : (
      <a key={d.id} aria-current={active} href={'#dokumentasi/' + d.id} onClick={close}>
        {label}
      </a>
    );
  }
  const tree = (
    <>
      {!!heads.length && (
        <details open className="guide-toc">
          <summary>Daftar isi · {heads.length} bagian</summary>
          {heads.map((h, i) => (
            <button
              className={h.tagName === 'H3' ? 'indent' : ''}
              key={i}
              aria-current={active === i ? 'location' : undefined}
              onClick={() => {
                drawer.current?.close();
                h.tabIndex = -1;
                h.focus({ preventScroll: true });
                h.scrollIntoView({ block: 'start' });
              }}
            >
              {Array.from(h.childNodes)
                .filter((n) => n.nodeName !== 'BUTTON')
                .map((n) => n.textContent)
                .join('')}
            </button>
          ))}
        </details>
      )}

      <label className="guide-search">
        <Search size={15} />
        <input
          type="search"
          aria-label="Cari di daftar panduan"
          placeholder="Cari panduan…"
          value={query}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <nav aria-label="Daftar panduan" key={query}>
        {!results.length && <p>Tidak ada panduan yang cocok.</p>}
        {groups(results).map((group) => (
          <Branch
            key={group.name}
            name={group.name}
            count={group.items.length}
            expanded={!!query || norm(group.name) === norm(current.category)}
          >
            {group.items.filter((d) => !d.subcategory?.trim()).map((d) => target(d, d.title))}
            {[...group.children.values()].map((sub) => (
              <Branch
                key={'sub' + sub.name}
                name={sub.name}
                count={sub.items.length}
                expanded={!!query || sub.items.some((d) => d.id === current.id)}
              >
                {sub.items.map((d) => target(d, d.title))}
              </Branch>
            ))}
          </Branch>
        ))}
      </nav>
    </>
  );
  return (
    <section className="guide-reader">
      <aside>
        {back ? (
          <button className="text-link" onClick={back}>
            ← Dokumen privat
          </button>
        ) : (
          <a className="text-link" href="#dokumentasi">
            ← Semua panduan
          </a>
        )}
        {tree}
      </aside>
      <dialog
        ref={drawer}
        aria-label="Jelajahi panduan"
        onClick={(e) => {
          if (e.target === drawer.current) drawer.current.close();
        }}
      >
        <div>
          <button className="guide-close" onClick={() => drawer.current?.close()}>
            <X size={16} /> Tutup
          </button>
          {tree}
        </div>
      </dialog>
      <article ref={pane} tabIndex={0} aria-label={current.title} className="article-content">
        <progress ref={progress} max={100} aria-label="Progres membaca" className="read-progress" />
        <button className="guide-open" onClick={() => drawer.current?.showModal()}>
          <Menu size={16} /> Daftar panduan
        </button>
        <nav className="guide-crumb" aria-label="Lokasi panduan">
          {back ? (
            <button onClick={back}>Dokumen privat</button>
          ) : (
            <a href="#dokumentasi">Dokumentasi</a>
          )}{' '}
          › {topicName(current)}
        </nav>
        <h1 className="reading-title" tabIndex={-1} ref={headingRef}>
          {current.title}
        </h1>
        <ReadingTools
          minutes={minutes || estimate}
          bookmark={bookmark}
          updated={current.updated}
          size={size}
          resize={(n) => {
            resize(n);
            try {
              localStorage.setItem('ipds.read.size', String(n));
            } catch {
              /* Preferensi hanya untuk halaman ini. */
            }
          }}
        />
        <div className="read-body" style={{ fontSize: 'calc(1em + ' + size + 'px)' }} ref={article}>
          {children}
        </div>
        {!!related.length && (
          <nav className="read-related" aria-label="Artikel terkait">
            <strong>Artikel terkait</strong>
            {related.map((d) => target(d, d.title))}
          </nav>
        )}
        <nav className="guide-pair" aria-label="Panduan dalam kategori yang sama">
          {[siblings[index - 1], siblings[index + 1]].map(
            (d, i) =>
              d &&
              target(
                d,
                <>
                  <small>{i ? 'Berikutnya →' : '← Sebelumnya'}</small>
                  {d.title}
                </>,
              ),
          )}
        </nav>
      </article>
    </section>
  );
}
