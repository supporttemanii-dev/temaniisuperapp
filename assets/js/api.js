// Penghubung ke backend Google Apps Script.
// Request dikirim sebagai POST text/plain (JSON di body) agar tidak memicu
// CORS preflight — pola yang didukung Web App Apps Script.
import { CONFIG } from './config.js';
import { db } from './db.js';

export const apiUrl = () => (db.get().settings.apiUrl || CONFIG.API_URL || '').trim();
export const hasServer = () => !!apiUrl();
export const isOnline = () => navigator.onLine !== false;

export async function call(action, data = {}, { timeout = 30000 } = {}) {
  const url = apiUrl();
  if (!url) throw new Error('Server belum diatur. Aplikasi berjalan dalam mode lokal.');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      method: 'POST', redirect: 'follow', signal: ctrl.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token: db.get().session?.token || '', data, client: CONFIG.VERSION }),
    });
    const json = await res.json();
    if (!json.ok) {
      const err = new Error(json.error || 'Permintaan gagal'); err.code = json.code;
      if (json.code === 'AUTH' && action !== 'auth.login') {
        // sesi habis: data lokal tetap disimpan, pengguna diminta masuk ulang
        db.set({ session: null });
        setTimeout(() => { location.hash = '#/mulai?masuk=1'; location.reload(); }, 50);
      }
      throw err;
    }
    return json.data;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Server tidak merespons. Coba lagi sebentar.');
    throw e;
  } finally { clearTimeout(t); }
}

let syncing = null;
export function sync() {
  if (syncing) return syncing;
  const s = db.get();
  if (!hasServer() || !isOnline() || s.session?.mode !== 'server') return Promise.resolve({ skipped: true });
  syncing = (async () => {
    const out = db.takeOutbox();
    const res = await call('sync', {
      since: s.lastSync,
      changes: out.map((o) => ({ kind: o.kind, payload: o.payload })),
    });
    db.ackOutbox(out.map((o) => o.qid));
    db.mergeFromServer(res);
    db.set({ lastSync: res.serverTime });
    return res;
  })().finally(() => { syncing = null; });
  return syncing;
}
