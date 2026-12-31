import type { MDXEditorMethods } from '@mdxeditor/editor';
import { lazy, Suspense, useState, useRef } from 'react';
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
  const visual = useRef<MDXEditorMethods>(null);
  const raw = useRef<HTMLTextAreaElement>(null);
  function addNote(kind: string) {
    const block = '\n\n> **' + kind + '** — Tulis pesan di sini.\n\n';
    const area = raw.current;
    if (area) {
      const end = area.selectionEnd;
      props.change(props.value.slice(0, end) + block + props.value.slice(end));
      requestAnimationFrame(() => {
        area.focus();
        area.setSelectionRange(end + block.indexOf('Tulis'), end + block.length - 2);
      });
    } else visual.current?.insertMarkdown(block);
  }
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
      <div className="note-actions">
        Sisipkan{' '}
        {['Catatan', 'Tips', 'Peringatan'].map((kind) => (
          <button
            key={kind}
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => addNote(kind)}
          >
            {kind}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {source ? (
        <textarea
          ref={raw}
          aria-label="Sumber Markdown"
          spellCheck={false}
          rows={15}
          value={props.value}
          onChange={(e) => props.change(e.target.value)}
        />
      ) : (
        <Suspense fallback={<p role="status">Memuat editor…</p>}>
          <Visual
            editorRef={visual}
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
