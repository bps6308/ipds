import { useMemo, useRef, useState } from 'react';
import remarkGfm from 'remark-gfm';
import ReactMarkdown from 'react-markdown';
import { defaultUrlTransform } from 'react-markdown';
import { MEDIA_PATTERN } from '@/lib/content';
import './MarkdownContent.css';
import { CopyButton } from './ReadingTools';
import type { Root, Element, Nodes } from 'hast';
import type { Components } from 'react-markdown';
function plain(n: Nodes): string {
  return n.type === 'text' ? n.value : 'children' in n ? n.children.map(plain).join('') : '';
}
function sections(options: { privateOnly: boolean }) {
  return (root: Root) => {
    const used = new Set<string>();
    function visit(el: Root | Element) {
      for (const child of el.children) {
        if (child.type !== 'element') continue;
        if (/^h[2-6]$/.test(child.tagName)) {
          const base = options.privateOnly
            ? String(used.size + 1)
            : plain(child)
                .toLowerCase()
                .replace(/[^\p{L}\p{N}]+/gu, '-')
                .replace(/^-|-$/g, '') || 'bagian';
          let slug = base,
            i = 1;
          while (used.has(slug)) slug = base + '-' + ++i;
          used.add(slug);
          child.properties.id = 'bagian-' + slug;
        }
        visit(child);
      }
    }
    visit(root);
  };
}
function readerComponents(route: string): Components {
  const result: Components = {};
  for (const Tag of ['h2', 'h3', 'h4', 'h5', 'h6'] as const) {
    result[Tag] = ({ id, children }) => (
      <Tag id={id}>
        {children}
        {route && id && (
          <CopyButton
            link
            value={
              location.href.split('#')[0] +
              route +
              (route.includes('?') ? '&' : '?') +
              'bagian=' +
              encodeURIComponent(id)
            }
          />
        )}
      </Tag>
    );
  }
  return result;
}
export function MarkdownContent({
  children,
  media = {},
  privateOnly = false,
  route = '',
}: {
  children: string;
  privateOnly?: boolean;
  route?: string;
  media?: Record<string, string>;
}) {
  const headings = useMemo(() => readerComponents(route), [route]);
  const viewer = useRef<HTMLDialogElement>(null);
  const [photo, setPhoto] = useState<{ src: string; alt: string }>();
  const [large, setLarge] = useState(false);
  return (
    <>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[sections, { privateOnly }]]}
        urlTransform={(url, key) => {
          if (key === 'src') {
            if (privateOnly) return MEDIA_PATTERN.test(url) ? media[url] || '' : '';
            if (MEDIA_PATTERN.test(url)) return media[url] || `${import.meta.env.BASE_URL}${url}`;
            return url.startsWith('https://') ? url : '';
          }
          return defaultUrlTransform(url);
        }}
        components={{
          ...headings,
          pre: ({ node, children }) => (
            <div className="read-code">
              <CopyButton value={node ? plain(node).replace(/\n$/, '') : ''} />
              <pre>{children}</pre>
            </div>
          ),
          blockquote: ({ node, children }) => {
            const kind =
              node &&
              /^\s*(catatan|tips|peringatan|perhatian)\b/i.exec(plain(node))?.[1].toLowerCase();
            return (
              <blockquote className={kind ? 'read-note ' + kind : undefined}>{children}</blockquote>
            );
          },
          img: ({ src, alt, title }) =>
            src ? (
              <button
                type="button"
                className="zoom-trigger"
                aria-label={'Perbesar gambar ' + (alt || 'panduan')}
                onClick={() => {
                  setPhoto({ src, alt: alt || '' });
                  viewer.current?.showModal();
                }}
              >
                <img
                  referrerPolicy="no-referrer"
                  src={src}
                  alt={alt || ''}
                  title={title}
                  loading={route ? 'eager' : 'lazy'}
                  decoding="async"
                />
              </button>
            ) : null,
          a: ({ href, children: text }) => (
            <a
              href={href}
              target={href?.startsWith('https://') ? '_blank' : undefined}
              rel="noopener noreferrer"
            >
              {text}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
      <dialog
        className="image-viewer"
        ref={viewer}
        aria-label="Pratinjau gambar"
        onClose={() => {
          setPhoto(undefined);
          setLarge(false);
        }}
        onClick={(e) => {
          if (e.target === viewer.current) viewer.current.close();
        }}
      >
        {photo && (
          <>
            <button type="button" onClick={() => viewer.current?.close()}>
              Tutup ×
            </button>
            <button
              type="button"
              className="photo-toggle"
              aria-label="Ukuran asli"
              aria-pressed={large}
              onClick={() => setLarge(!large)}
            >
              <img referrerPolicy="no-referrer" src={photo.src} alt={photo.alt} />
            </button>
          </>
        )}
      </dialog>
    </>
  );
}
