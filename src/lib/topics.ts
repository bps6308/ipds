export type Topic = { category: string; subcategory?: string };
export type Guide = Topic & {
  id: string;
  title: string;
  description?: string;
  searchText?: string;
  updated?: number;
};
export const topicName = (d: Topic) => [d.category, d.subcategory].filter(Boolean).join(' › ');
export const norm = (s = '') => s.trim().toLocaleLowerCase('id');
export function matchesGuide(d: Guide, query: string, category = '', sub = '') {
  return (
    (!category || norm(d.category) === norm(category)) &&
    (!sub || norm(d.subcategory) === norm(sub)) &&
    norm([d.title, d.description, d.category, d.subcategory, d.searchText].join(' ')).includes(
      norm(query),
    )
  );
}
export function choices(values: (string | undefined)[]) {
  const out = new Map<string, string>();
  for (const v of values) if (v?.trim() && !out.has(norm(v))) out.set(norm(v), v.trim());
  return [...out.values()];
}
// Editor suggestions only. Catalog filters use published documents.
export const dailyTopics = [
  { category: 'Panduan kerja', subcategories: ['SOP', 'Pelaporan'] },
  {
    category: 'Data dan diseminasi',
    subcategories: ['Pengolahan data', 'Publikasi dan layanan data'],
  },
  { category: 'Aplikasi dan TI', subcategories: ['Aplikasi dan akun', 'Perangkat dan jaringan'] },
];
export function topicOptions(items: Topic[], category?: string) {
  if (category === undefined)
    return choices([...dailyTopics.map((t) => t.category), ...items.map((d) => d.category)]);
  const preset = dailyTopics.find((t) => norm(t.category) === norm(category));
  return choices([
    ...(preset?.subcategories ?? []),
    ...items.filter((d) => norm(d.category) === norm(category)).map((d) => d.subcategory),
  ]);
}
export function groups<T extends Guide>(docs: T[]) {
  const branches = new Map<
    string,
    { name: string; items: T[]; children: Map<string, { name: string; items: T[] }> }
  >();
  for (const d of docs) {
    const k = norm(d.category);
    if (!branches.has(k)) branches.set(k, { name: d.category, items: [], children: new Map() });
    const group = branches.get(k)!;
    group.items.push(d);
    if (d.subcategory?.trim()) {
      const key = norm(d.subcategory);
      if (!group.children.has(key)) group.children.set(key, { name: d.subcategory, items: [] });
      group.children.get(key)!.items.push(d);
    }
  }
  return [...branches.values()];
}

export function articleExcerpt(body: string, query: string) {
  const text = body
    .replace(/!?(\[[^\]]*\])\([^)]+\)/g, '$1')
    .replace(/[\x60*_#~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const i = norm(text).indexOf(norm(query));
  if (i < 0 || !norm(query)) return '';
  const start = Math.max(0, i - 45),
    end = i + query.trim().length + 65;
  return (start ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
}
