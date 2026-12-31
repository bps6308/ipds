import { useEffect, useRef, useState } from 'react';
import {
  MDXEditor,
  insertImage$,
  usePublisher,
  type InsertImageParameters,
  headingsPlugin,
  listsPlugin,
  quotePlugin,
  linkPlugin,
  linkDialogPlugin,
  tablePlugin,
  imagePlugin,
  markdownShortcutPlugin,
  thematicBreakPlugin,
  toolbarPlugin,
  UndoRedo,
  BlockTypeSelect,
  BoldItalicUnderlineToggles,
  ListsToggle,
  CreateLink,
  InsertTable,
  CodeToggle,
  Separator,
  codeBlockPlugin,
  codeMirrorPlugin,
} from '@mdxeditor/editor';
import '@mdxeditor/editor/style.css';
import { ImagePlus } from 'lucide-react';
import { MEDIA_PATTERN, optimizeImage, formatBytes } from '@/lib/content';
import type { GuideProps } from './GuideEditor';
type Insert = (params: InsertImageParameters) => void;
function ImageBridge({ targetRef }: { targetRef: React.RefObject<Insert | null> }) {
  const insert = usePublisher(insertImage$);
  useEffect(() => {
    targetRef.current = insert;
    return () => {
      targetRef.current = null;
    };
  }, [targetRef, insert]);
  return null;
}
const tools = () => (
  <>
    <UndoRedo />
    <Separator />
    <BlockTypeSelect />
    <BoldItalicUnderlineToggles options={['Bold', 'Italic']} />
    <CodeToggle />
    <Separator />
    <ListsToggle options={['bullet', 'number']} />
    <CreateLink />
    <InsertTable />
  </>
);
export default function VisualEditor({
  value,
  change,
  upload,
  media,
  privateOnly,
  fallback,
  editorRef,
}: GuideProps & {
  fallback: () => void;
  editorRef: React.Ref<import('@mdxeditor/editor').MDXEditorMethods>;
}) {
  const insert = useRef<Insert | null>(null);
  const [size, setSize] = useState('');
  const [alt, setAlt] = useState(''),
    [warning, warn] = useState(''),
    [busy, working] = useState(false);
  const [previews] = useState(() => new Map<string, string>());
  async function add(file: File) {
    if (busy) return;
    working(true);
    warn('');
    try {
      const optimized = await optimizeImage(file);
      const image = await upload(optimized);
      setSize(
        file.size === optimized.size
          ? formatBytes(file.size)
          : formatBytes(file.size) + ' → ' + formatBytes(optimized.size),
      );
      previews.set(image.path, 'data:' + image.mime + ';base64,' + image.base64);
      const label = (alt.trim() || file.name.replace(/\.[^.]+$/, '')).replace(
        /[\u005b\]\\\r\n]/g,
        ' ',
      );
      insert.current?.({ src: image.path, altText: label, title: '' });
      setAlt('');
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Gagal menyisipkan gambar.');
    } finally {
      working(false);
    }
  }
  return (
    <div
      onPasteCapture={(e) => {
        const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'));
        if (file) {
          e.preventDefault();
          e.stopPropagation();
          void add(file);
        }
      }}
      onDropCapture={(e) => {
        if (e.dataTransfer.files.length) {
          e.preventDefault();
          e.stopPropagation();
          warn('Gunakan tombol Gambar atau tempel dengan Ctrl+V.');
        }
      }}
    >
      <MDXEditor
        ref={editorRef}
        markdown={value}
        trim={false}
        suppressHtmlProcessing
        onError={fallback}
        placeholder="Tulis panduan di sini…"
        contentEditableClassName="guide-writing"
        onChange={(text, initial) => {
          if (!initial) change(text);
        }}
        plugins={[
          headingsPlugin({ allowedHeadingLevels: [1, 2, 3, 4] }),
          listsPlugin(),
          quotePlugin(),
          thematicBreakPlugin(),
          linkPlugin(),
          linkDialogPlugin(),
          tablePlugin(),
          codeBlockPlugin(),
          codeMirrorPlugin({
            codeBlockLanguages: {
              '': 'Teks',
              js: 'JavaScript',
              json: 'JSON',
              sql: 'SQL',
              py: 'Python',
            },
          }),
          imagePlugin({
            disableImageResize: true,
            disableImageSettingsButton: true,
            imagePreviewHandler: async (src) =>
              MEDIA_PATTERN.test(src)
                ? previews.get(src) ||
                  media[src] ||
                  (!privateOnly ? import.meta.env.BASE_URL + src : '')
                : !privateOnly && src.startsWith('https://')
                  ? src
                  : '',
          }),
          markdownShortcutPlugin(),
          toolbarPlugin({
            toolbarContents: () => (
              <>
                <ImageBridge targetRef={insert} />
                {tools()}
              </>
            ),
          }),
        ]}
      />
      <div className="compose-media">
        <input
          aria-label="Deskripsi gambar"
          value={alt}
          onChange={(e) => setAlt(e.target.value)}
          maxLength={180}
          placeholder="Deskripsi gambar"
        />
        <label className="upload-button">
          <ImagePlus size={15} />
          {busy ? 'Memuat…' : 'Gambar'}
          <input
            type="file"
            disabled={busy}
            aria-label="Sisipkan gambar dokumentasi"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void add(file);
            }}
          />
        </label>
      </div>
      <small>
        Tempel gambar dengan Ctrl+V atau pilih berkas.{' '}
        {privateOnly ? 'Total maksimal 1 MB.' : 'Maksimal 2 MB per gambar.'}
      </small>
      {size && <p role="status">Ukuran gambar {size}</p>}
      {warning && <p role="alert">{warning}</p>}
    </div>
  );
}
