import applicationsData from './applications.json';
import documentsData from './documents.json';
import type { Application, DocumentEntry, ContentSnapshot } from '../lib/content';

export const applications: Application[] = applicationsData;

export const toolCatalog = [
  {
    id: 'json',
    name: 'JSON Formatter',
    description: 'Validasi struktur dan rapikan JSON agar lebih mudah dibaca.',
    icon: 'braces',
    color: 'orange',
    category: 'Pengolahan data',
  },
  {
    id: 'csv',
    name: 'CSV Inspector',
    description: 'Periksa kolom, sel kosong, dan baris duplikat pada berkas CSV.',
    icon: 'table',
    color: 'green',
    category: 'Validasi data',
  },
  {
    id: 'text',
    name: 'Text Cleaner',
    description: 'Bersihkan spasi berlebih dan rapikan teks dalam sekali klik.',
    icon: 'text',
    color: 'purple',
    category: 'Produktivitas',
  },
] as const;
export type ToolId = (typeof toolCatalog)[number]['id'];

export const documents: DocumentEntry[] = documentsData;

export const documentSources = import.meta.glob('../content/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export const initialContent: ContentSnapshot = {
  applications,
  documents,
  articles: Object.fromEntries(
    documents.map((d) => [d.id, documentSources[`../content/${d.id}.md`]]),
  ),
};
