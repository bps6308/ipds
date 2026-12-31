import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

import { execFileSync } from 'node:child_process';
function guideDates() {
  const dates: Record<string, number> = {};
  try {
    const history = execFileSync(
      'git',
      ['log', '--format=@%ct', '--name-only', '--', 'src/content'],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
    );
    let date = 0;
    for (const line of history.split(/\r?\n/)) {
      if (line.startsWith('@')) date = Number(line.slice(1)) * 1000;
      const match = /^src\/content\/([\w-]+)\.md$/.exec(line);
      if (match) dates[match[1]] ??= date;
    }
  } catch {
    console.warn('Riwayat Git tidak tersedia. Tanggal panduan disembunyikan.');
  }
  return dates;
}
export default defineConfig({
  base: '/ipds/',
  define: { __GUIDE_DATES__: JSON.stringify(guideDates()) },
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
