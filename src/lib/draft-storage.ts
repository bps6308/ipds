import { MEDIA_PATTERN, validateContent } from './content';
import type { AdminDraft } from './content';
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('ipds-admin', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Penyimpanan draf tidak tersedia di browser ini.'));
  });
}
export async function loadDraft(account: number | string): Promise<AdminDraft | undefined> {
  const db = await database();
  try {
    const value: AdminDraft | undefined = await new Promise((resolve, reject) => {
      const request = db
        .transaction('drafts')
        .objectStore('drafts')
        .get(typeof account === 'string' ? 'google:' + account : 'github:' + account);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (!value) return;
    if (value.version !== 1 || !Array.isArray(value.images))
      throw new Error('Versi draf tidak didukung.');
    validateContent(value.content);
    validateContent(value.baseline);
    if (
      value.images.some(
        (i) =>
          !MEDIA_PATTERN.test(i.path) ||
          !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(i.mime) ||
          typeof i.base64 !== 'string',
      )
    )
      throw new Error('Gambar draf tidak valid.');
    return value;
  } finally {
    db.close();
  }
}
export async function saveDraft(account: number | string, value: AdminDraft): Promise<void> {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('drafts', 'readwrite');
      transaction
        .objectStore('drafts')
        .put(value, typeof account === 'string' ? 'google:' + account : 'github:' + account);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(new Error('Draf gagal disimpan. Periksa ruang penyimpanan browser.'));
      transaction.onabort = () => reject(new Error('Penyimpanan draf dibatalkan.'));
    });
  } finally {
    db.close();
  }
}
