export type Credential = { id: string; name: string; user: string; password: string };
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
