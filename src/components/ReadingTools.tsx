import { useState, type ReactNode } from 'react';
import { Check, Copy, Link2, Printer } from 'lucide-react';
export function Highlight({ text, query }: { text: string; query: string }) {
  const term = query.trim();
  if (!term) return text;
  const parts = text.split(
    new RegExp('(' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'),
  );
  return parts.map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}
export function CopyButton({ value, link = false }: { value: string; link?: boolean }) {
  const [status, set] = useState('');
  const label = link ? 'Salin tautan bagian' : 'Salin kode';
  return (
    <button
      type="button"
      className="read-copy"
      aria-label={label}
      title={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          set('Disalin');
        } catch {
          set('Gagal menyalin');
        }
        setTimeout(() => set(''), 2200);
      }}
    >
      {status === 'Disalin' ? <Check size={15} /> : link ? <Link2 size={16} /> : <Copy size={15} />}
      <span aria-live="polite">{status || (!link ? 'Salin' : '')}</span>
    </button>
  );
}
export function ReadingTools({
  minutes,
  updated,
  bookmark,
  resize,
  size,
}: {
  minutes: number;
  updated?: number;
  bookmark?: ReactNode;
  resize: (n: number) => void;
  size: number;
}) {
  const date = updated ? new Date(updated) : null;
  return (
    <div className="reading-time">
      <span>{minutes} menit baca</span>
      {date && Number.isFinite(date.getTime()) && (
        <time dateTime={date.toISOString()}>
          Diperbarui{' '}
          {date.toLocaleDateString('id-ID', { dateStyle: 'long', timeZone: 'Asia/Makassar' })}
        </time>
      )}
      <div className="reading-actions">
        <div role="group" aria-label="Ukuran teks">
          {[
            [-1, 'A−', 'Perkecil teks'],
            [0, 'A', 'Ukuran standar'],
            [1, 'A+', 'Perbesar teks'],
          ].map(([n, name, label]) => (
            <button
              type="button"
              key={name}
              aria-label={String(label)}
              disabled={(n === -1 && size <= -2) || (n === 1 && size >= 6)}
              onClick={() => resize(n ? size + Number(n) : 0)}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          title="Pilih Simpan sebagai PDF di tujuan cetak"
        >
          <Printer size={15} />
          Cetak / Simpan PDF
        </button>
        {bookmark}
      </div>
    </div>
  );
}
