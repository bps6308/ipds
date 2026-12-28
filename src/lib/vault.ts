export type Credential = {
  id: string;
  name: string;
  user: string;
  password: string;
  url?: string;
  category?: string;
  notes?: string;
  favorite?: boolean;
};
export function loginUrl(input?: string) {
  if (!input || !/^https?:\/\//i.test(input.trim())) return '';
  try {
    const url = new URL(input);
    return url.username || url.password ? '' : url.href;
  } catch {
    return '';
  }
}
export function accountPage(items: Credential[], query: string, filter: string, page: number) {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.password, (counts.get(item.password) ?? 0) + 1);
  const reused = (item: Credential) => (counts.get(item.password) ?? 0) > 1;
  const term = query.trim().toLowerCase();
  const matches = items
    .filter(
      (item) =>
        (!filter ||
          (filter === 'star'
            ? item.favorite
            : filter === 'reuse'
              ? reused(item)
              : filter === 'cat:' + (item.category || 'Umum'))) &&
        [item.name, item.user, item.url].some((value) => value?.toLowerCase().includes(term)),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true }));
  const pages = Math.max(1, Math.ceil(matches.length / 10));
  const current = Math.min(page, pages);
  return {
    reused,
    current,
    pages,
    total: matches.length,
    rows: matches.slice((current - 1) * 10, current * 10),
  };
}
const random = (size: number) => crypto.getRandomValues(new Uint8Array(size));
const b64 = (data: Uint8Array) => {
  let result = '';
  for (const byte of data) result += String.fromCharCode(byte);
  return btoa(result);
};
const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const utf = new TextEncoder();
export async function unlock(master: string, saved?: string) {
  const box = saved ? JSON.parse(saved) : null;
  if (saved && box?.version !== 1) throw Error('Cadangan tidak didukung.');
  const salt = box ? decode(box.salt) : random(16);
  const material = await crypto.subtle.importKey('raw', utf.encode(master), 'PBKDF2', false, [
    'deriveKey',
  ]);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  const items: Credential[] = box
    ? JSON.parse(
        new TextDecoder().decode(
          await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: decode(box.iv) },
            key,
            decode(box.data),
          ),
        ),
      )
    : [];
  if (
    !Array.isArray(items) ||
    items.some(
      (item) =>
        ['url', 'category', 'notes'].some(
          (k) => k in item && typeof item[k as keyof Credential] !== 'string',
        ) ||
        (item.favorite !== undefined && typeof item.favorite !== 'boolean') ||
        !['id', 'name', 'user', 'password'].every(
          (k) => typeof (item as unknown as Record<string, unknown>)[k] === 'string',
        ),
    )
  )
    throw Error('Format salah.');
  return {
    items,
    async seal(next: Credential[]) {
      const iv = random(12);
      const ciphertext = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        utf.encode(JSON.stringify(next)),
      );
      return JSON.stringify({
        version: 1,
        salt: b64(salt),
        iv: b64(iv),
        data: b64(new Uint8Array(ciphertext)),
      });
    },
  };
}
