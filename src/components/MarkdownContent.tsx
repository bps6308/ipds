import { useRef, useState } from 'react';
import remarkGfm from 'remark-gfm';
import ReactMarkdown from 'react-markdown';
import { defaultUrlTransform } from 'react-markdown';
import { MEDIA_PATTERN } from '@/lib/content';
import './MarkdownContent.css';
export function MarkdownContent({
  children,
  media = {},
  privateOnly = false,
}: {
  children: string;
  privateOnly?: boolean;
  media?: Record<string, string>;
}) {
  const viewer = useRef<HTMLDialogElement>(null);
  const [photo, setPhoto] = useState<{ src: string; alt: string }>();
  const [large, setLarge] = useState(false);
  return (
    <>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={(url, key) => {
          if (key === 'src') {
            if (privateOnly) return MEDIA_PATTERN.test(url) ? media[url] || '' : '';
            if (MEDIA_PATTERN.test(url)) return media[url] || `${import.meta.env.BASE_URL}${url}`;
            return url.startsWith('https://') ? url : '';
          }
          return defaultUrlTransform(url);
        }}
        components={{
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
                  loading="lazy"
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
