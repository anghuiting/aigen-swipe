// Decrypt artist_tags.enc (made by the private Python encrypter) with the user's password.
// AES-256-GCM, key from PBKDF2-SHA256. The password itself is never stored.

const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function decryptTags(enc, password) {
  if (enc?.v !== 1 || enc.kdf !== 'PBKDF2-SHA256') throw new Error('风格文件格式不对');
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(enc.salt), iterations: enc.iter },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(enc.iv) }, key, fromB64(enc.ct));
  } catch {
    const e = new Error('密码不对');
    e.name = 'WrongPassword';
    throw e;
  }
  return JSON.parse(new TextDecoder().decode(plain));
}
