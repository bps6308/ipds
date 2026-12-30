import { lazy, Suspense, useState } from 'react';
import type { UploadedImage } from '@/lib/content';
import './GuideEditor.css';

const Visual = lazy(() => import('./VisualEditor'));
export type GuideProps = {
  value: string;
  change: (markdown: string) => void;
  media: Record<string, string>;
  privateOnly?: boolean;
  upload: (file: File) => Promise<UploadedImage>;
};
export function GuideEditor(props: GuideProps) {
  const [source, setSource] = useState(false);
  const [error, setError] = useState('');
  return (
    <div className="guide-compose">
      <div className="compose-bar">
        <strong>Isi panduan</strong>
        {['Visual', 'Markdown'].map((label, i) => (
          <button
            type="button"
            key={label}
            aria-pressed={source === !!i}
            onClick={() => {
              setError('');
              setSource(!!i);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {source ? (
        <textarea
          aria-label="Sumber Markdown"
          spellCheck={false}
          rows={15}
          value={props.value}
          onChange={(e) => props.change(e.target.value)}
        />
      ) : (
        <Suspense fallback={<p role="status">Memuat editor…</p>}>
          <Visual
            {...props}
            fallback={() => {
              setSource(true);
              setError('Format ini belum dapat ditampilkan secara visual. Lanjutkan di Markdown.');
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
