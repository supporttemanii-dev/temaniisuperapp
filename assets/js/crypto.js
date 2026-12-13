// Kunci PIN per anggota keluarga: catatan kesehatan dienkripsi AES-GCM 256-bit
// dengan kunci yang diturunkan dari PIN (PBKDF2-SHA256). PIN tidak pernah
// disimpan atau dikirim ke server. Lupa PIN = catatan terkunci tidak bisa dibuka.
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const ITER = 150000;
const CHECK = 'temanii-kunci-ok';

async function derive(pin, saltB64, iter = ITER) {
  const base = await crypto.subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(saltB64), iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
  return { iv: b64(iv), ct: b64(ct) };
}
export async function open(key, box) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct));
  return JSON.parse(dec.decode(pt));
}
export async function createLock(pin) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const key = await derive(pin, salt);
  return { key, meta: { v: 1, salt, iter: ITER, check: await seal(key, CHECK) } };
}
export async function unlockWith(pin, meta) {
  const key = await derive(pin, meta.salt, meta.iter || ITER);
  try { if ((await open(key, meta.check)) !== CHECK) throw new Error(); } catch (e) { throw new Error('PIN rekam kesehatan salah.'); }
  return key;
}
