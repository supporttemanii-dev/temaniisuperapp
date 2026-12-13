// Penghubung ke backend Google Apps Script.
// POST text/plain (JSON di body) agar tidak memicu CORS preflight.
import { CONFIG, serverUrl } from './config.js';
import { db } from './db.js';

export const hasServer = () => !!serverUrl();
export const isOnline = () => navigator.onLine !== false;

// ID perangkat (untuk PIN & verifikasi perangkat baru). Bertahan walau keluar akun.
export function deviceId() {
  let id = localStorage.getItem('temanii:device');
  if (!id) { id = 'dev_' + crypto.getRandomValues(new Uint32Array(4)).join('').slice(0, 24); localStorage.setItem('temanii:device', id); }
  return id;
}
export function deviceName() {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Perangkat';
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : '';
  return `${os}${br ? ' · ' + br : ''}`;
}

// ---------- indikator memuat global ----------
let pending = 0, barTimer;
function busy(on) {
  pending = Math.max(0, pending + (on ? 1 : -1));
  let bar = document.getElementById('netbar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'netbar'; bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', 'Memproses'); document.body.appendChild(bar); }
  clearTimeout(barTimer);
  if (pending) bar.className = 'on'; else { bar.className = 'done'; barTimer = setTimeout(() => { bar.className = ''; }, 400); }
}

let onAuthLost = null;
export function setAuthLostHandler(fn) { onAuthLost = fn; }

export async function call(action, data = {}, { timeout = 30000, quiet = false } = {}) {
  const url = serverUrl();
  if (!url) throw new Error('Aplikasi sedang berjalan dalam mode uji lokal.');
  if (!isOnline()) throw Object.assign(new Error('Tidak ada koneksi internet. Periksa sinyal atau data seluler Anda.'), { code: 'OFFLINE' });
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  if (!quiet) busy(true);
  try {
    let res;
    try {
      res = await fetch(url, {
        method: 'POST', redirect: 'follow', signal: ctrl.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, token: db.get().session?.token || '', data, client: CONFIG.VERSION, device: deviceId() }),
      });
    } catch (e) {
      if (e.name === 'AbortError') throw Object.assign(new Error('Server terlalu lama merespons. Coba lagi sebentar.'), { code: 'TIMEOUT' });
      throw Object.assign(new Error('Tidak bisa terhubung ke server Temanii. Periksa koneksi internet, lalu coba lagi.'), { code: 'NETWORK' });
    }
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch (e) {
      const login = /accounts\.google\.com|ServiceLogin|<html/i.test(text);
      throw Object.assign(new Error(login ? 'Server belum dapat diakses publik. Admin perlu mengatur deployment Apps Script: Jalankan sebagai "Saya" dan akses "Siapa saja".' : 'Server mengirim jawaban yang tidak dikenali. Coba lagi sebentar.'), { code: 'BADRESPONSE' });
    }
    if (!json.ok) {
      const err = new Error(json.error || 'Permintaan gagal'); err.code = json.code;
      if (json.code === 'AUTH' && !action.startsWith('auth.')) onAuthLost?.();
      throw err;
    }
    return json.data;
  } finally { clearTimeout(t); if (!quiet) busy(false); }
}

let syncing = null;
export function sync({ quiet = true } = {}) {
  if (syncing) return syncing;
  const s = db.get();
  if (!hasServer() || !isOnline() || s.session?.mode !== 'server' || !s.session?.token) return Promise.resolve({ skipped: true });
  syncing = (async () => {
    const out = db.takeOutbox();
    const res = await call('sync', { since: s.lastSync, changes: out.map((o) => ({ kind: o.kind, payload: o.payload })) }, { quiet, timeout: 60000 });
    db.ackOutbox(out.map((o) => o.qid));
    db.mergeFromServer(res);
    db.set({ lastSync: res.serverTime });
    return res;
  })().finally(() => { syncing = null; });
  return syncing;
}
