import { useState } from 'react';
import { Check, Copy, Download, Play, RotateCcw, ShieldCheck, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cleanText, formatJson, inspectCsv } from '@/lib/tools';
import type { ToolId } from '@/data/catalog';

const samples = {
  json: '{"wilayah":"Hulu Sungai Utara","tahun":2026,"indikator":["penduduk","pendidikan"]}',
  csv: 'kode,nama,nilai\n6308,Hulu Sungai Utara,100\n6309,Tabalong,\n6308,Hulu Sungai Utara,100',
  text: '  Data   mencerdaskan    bangsa.  \n\n\n  Mulai   dari   data yang rapi.  ',
};

export function ToolWorkbench({ id }: { id: ToolId }) {
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [csv, setCsv] = useState<ReturnType<typeof inspectCsv> | null>(null);
  const [delimiter, setDelimiter] = useState(',');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const resetResults = () => {
    setError('');
    setOutput('');
    setCsv(null);
    setMessage('');
  };
  function run() {
    resetResults();
    try {
      if (input.length > 2_000_000)
        throw new Error('Batas masukan adalah 2 juta karakter. Gunakan berkas yang lebih kecil.');
      if (id === 'json') setOutput(formatJson(input));
      else if (id === 'csv') setCsv(inspectCsv(input, delimiter));
      else {
        if (!input.trim()) throw new Error('Masukkan teks terlebih dahulu.');
        setOutput(cleanText(input));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Masukan tidak dapat diproses.');
    }
  }
  async function upload(file?: File) {
    resetResults();
    if (!file) return;
    if (file.size > 2_000_000) {
      setError('Ukuran maksimum berkas adalah 2 MB.');
      return;
    }
    try {
      setInput(await file.text());
    } catch {
      setError('Berkas tidak dapat dibaca.');
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(output);
      setMessage('Hasil berhasil disalin.');
    } catch {
      setMessage('Salin otomatis tidak tersedia. Pilih dan salin teks hasil secara manual.');
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([output], {
        type: id === 'json' ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8',
      }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `ipds-hasil.${id === 'json' ? 'json' : 'txt'}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="workbench">
      <div className="tool-notice">
        <ShieldCheck size={16} /> Diproses di browser Anda. Masukan tidak diunggah ke server.
      </div>
      <div className="input-toolbar">
        <label htmlFor="tool-input">
          {id === 'csv' ? 'Data CSV' : id === 'json' ? 'JSON masukan' : 'Teks masukan'}
        </label>
        <div className="row gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setInput(samples[id]);
              resetResults();
            }}
          >
            Gunakan contoh
          </Button>
          {id === 'csv' && (
            <label className="upload-button">
              <Upload size={14} /> Unggah CSV
              <input
                aria-label="Unggah CSV"
                type="file"
                accept=".csv,text/csv,text/plain"
                onChange={(e) => {
                  void upload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </div>
      </div>
      <textarea
        id="tool-input"
        value={input}
        onChange={(e) => {
          setInput(e.target.value);
          resetResults();
        }}
        placeholder={
          id === 'json'
            ? '{ "tempel": "JSON Anda di sini" }'
            : id === 'csv'
              ? 'kode,nama,nilai\n6308,Hulu Sungai Utara,100'
              : 'Tempel teks yang ingin dirapikan…'
        }
        spellCheck={false}
      />
      <div className="tool-actions">
        {id === 'csv' && (
          <label className="delimiter">
            Pemisah{' '}
            <select
              aria-label="Pemisah CSV"
              value={delimiter}
              onChange={(e) => {
                setDelimiter(e.target.value);
                resetResults();
              }}
            >
              <option value=",">Koma (,)</option>
              <option value=";">Titik koma (;)</option>
              <option value={'\t'}>Tab</option>
            </select>
          </label>
        )}
        <Button className="primary-button" onClick={run}>
          <Play size={14} />
          {id === 'csv' ? 'Periksa CSV' : id === 'json' ? 'Rapikan JSON' : 'Bersihkan teks'}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setInput('');
            resetResults();
          }}
        >
          <RotateCcw size={14} /> Reset
        </Button>
      </div>
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {output && (
        <div className="output-panel">
          <div className="input-toolbar">
            <strong>
              <Check size={14} /> Hasil siap
            </strong>
            <div className="row gap-2">
              <Button variant="ghost" size="sm" onClick={() => void copy()}>
                <Copy size={14} /> Salin
              </Button>
              <Button variant="ghost" size="sm" onClick={download}>
                <Download size={14} /> Unduh
              </Button>
            </div>
          </div>
          <pre tabIndex={0}>{output}</pre>
        </div>
      )}
      {csv && (
        <div className="csv-result" aria-live="polite">
          <div className="result-metrics">
            {[
              [csv.count, 'Baris data'],
              [csv.columns, 'Kolom'],
              [csv.emptyCells, 'Sel kosong'],
              [csv.duplicates, 'Baris duplikat'],
            ].map(([value, label]) => (
              <div key={label}>
                <strong>{value}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
          <p className={csv.mismatches.length ? 'error-message' : 'success-message'}>
            {csv.mismatches.length
              ? `Jumlah kolom tidak sesuai header pada baris: ${csv.mismatches.slice(0, 20).join(', ')}${csv.mismatches.length > 20 ? '…' : ''}.`
              : 'Jumlah kolom seluruh baris sesuai dengan header.'}
          </p>
          <p className="small muted">
            Pratinjau 5 baris pertama · duplikasi dihitung dari seluruh isi baris.
          </p>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {csv.headers.map((h, i) => (
                    <th key={i}>{h || '(tanpa nama)'}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {csv.preview.map((r, i) => (
                  <tr key={i}>
                    {csv.headers.map((_, j) => (
                      <td key={j}>{r[j] || '—'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="small muted" role="status">
        {message}
      </p>
    </div>
  );
}
