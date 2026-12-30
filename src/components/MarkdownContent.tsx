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
  return (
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
        img: ({ src, alt, title }) => (
          <img
            referrerPolicy="no-referrer"
            src={src}
            alt={alt || ''}
            title={title}
            loading="lazy"
            decoding="async"
          />
        ),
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
  );
}
