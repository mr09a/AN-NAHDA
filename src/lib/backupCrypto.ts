/**
 * Password-locked backup files (AES-GCM + PBKDF2 via WebCrypto).
 * Envelope is plain JSON so restore can detect it; old plain backups
 * (no envelope) keep working unchanged.
 */
export const ENCRYPTED_BACKUP_FORMAT = 'annahda-encrypted-backup-v1';
const ITERATIONS = 210_000;

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin);
}
function fromBase64(text: string): Uint8Array {
  const bin = atob(text);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function isEncryptedBackupText(text: string): boolean {
  try {
    const obj = JSON.parse(text) as Record<string, unknown>;
    return obj?.format === ENCRYPTED_BACKUP_FORMAT;
  } catch {
    return false;
  }
}

export async function encryptBackupText(plainText: string, password: string): Promise<string> {
  if (!password || password.length < 6) {
    throw new Error('ব্যাকআপের পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের দিন।');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    new TextEncoder().encode(plainText)
  );
  return JSON.stringify({
    format: ENCRYPTED_BACKUP_FORMAT,
    exportedAt: new Date().toISOString(),
    kdf: 'PBKDF2-SHA256',
    iterations: ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    data: toBase64(new Uint8Array(cipher)),
  }, null, 2);
}

export async function decryptBackupText(envelopeText: string, password: string): Promise<string> {
  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(envelopeText) as Record<string, unknown>;
  } catch {
    throw new Error('ফাইলটি সঠিক ব্যাকআপ ফরম্যাটে নেই।');
  }
  if (obj?.format !== ENCRYPTED_BACKUP_FORMAT) return envelopeText;
  if (!password) throw new Error('এই ব্যাকআপে পাসওয়ার্ড তালা আছে — পাসওয়ার্ড দিন।');
  try {
    const key = await deriveKey(password, fromBase64(String(obj.salt || '')));
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(String(obj.iv || '')) as BufferSource },
      key,
      fromBase64(String(obj.data || '')) as BufferSource
    );
    return new TextDecoder().decode(plain);
  } catch {
    throw new Error('পাসওয়ার্ড ভুল, অথবা ফাইলটি নষ্ট। আবার চেষ্টা করুন।');
  }
}
