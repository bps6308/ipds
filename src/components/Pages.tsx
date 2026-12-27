import { useState, type ReactNode } from 'react';
export function Pages<T>({
  items,
  children,
}: {
  items: T[];
  children: (rows: T[], start: number) => ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const total = Math.ceil(items.length / 10),
    current = Math.max(0, Math.min(index, total - 1)),
    start = current * 10;
  return (
    <>
      {children(items.slice(start, start + 10), start)}
      {total > 1 && (
        <nav aria-label="Halaman katalog" className="ipds-pager">
          <button disabled={!current} onClick={() => setIndex(current - 1)}>
            ← Sebelumnya
          </button>
          <span aria-live="polite">
            {current + 1} / {total}
          </span>
          <button disabled={current + 1 >= total} onClick={() => setIndex(current + 1)}>
            Berikutnya →
          </button>
        </nav>
      )}
    </>
  );
}
