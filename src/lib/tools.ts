export function formatJson(input: string): string {
  if (!input.trim()) throw new Error('Masukkan JSON terlebih dahulu.');
  return JSON.stringify(
    JSON.parse(input, (_key, value: unknown) => {
      if (
        typeof value === 'number' &&
        (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value)))
      ) {
        throw new Error(
          'Angka melampaui batas aman JavaScript. Simpan kode atau angka sangat besar sebagai string agar nilainya tetap utuh.',
        );
      }
      return value;
    }),
    null,
    2,
  );
}

export function cleanText(input: string): string {
  return input
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[\t\u00a0 ]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Parses quoted CSV, including escaped quotes and multiline cells. */
export function inspectCsv(input: string, delimiter = ',') {
  const source = input.replace(/^\uFEFF/, '');
  if (!source.trim()) throw new Error('Masukkan atau unggah CSV terlebih dahulu.');
  const rows: string[][] = [];
  let row: string[] = [],
    cell = '',
    quoted = false,
    closed = false;
  function finishCell() {
    row.push(cell);
    cell = '';
    closed = false;
  }
  function finishRow() {
    finishCell();
    rows.push(row);
    row = [];
  }
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
        closed = true;
      } else cell += c;
    } else if (c === delimiter) finishCell();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && source[i + 1] === '\n') i++;
      finishRow();
    } else if (c === '"' && cell === '' && !closed) quoted = true;
    else {
      if (closed || c === '"')
        throw new Error('Format CSV tidak valid: periksa tanda kutip dan pemisah kolom.');
      cell += c;
    }
  }
  if (quoted) throw new Error('Tanda kutip CSV belum ditutup.');
  if (cell !== '' || row.length || closed) finishRow();
  const [headers, ...data] = rows;
  const mismatches = data.flatMap((r, i) => (r.length !== headers.length ? [i + 2] : []));
  const emptyCells = data.reduce((sum, r) => sum + r.filter((v) => !v.trim()).length, 0);
  const duplicates = data.length - new Set(data.map((r) => JSON.stringify(r))).size;
  return {
    headers,
    count: data.length,
    columns: headers.length,
    emptyCells,
    duplicates,
    mismatches,
    preview: data.slice(0, 5),
  };
}
