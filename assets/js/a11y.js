// Aksesibilitas: ukuran teks, kontras, tema gelap, kurangi animasi,
// mode sederhana (lansia), dan getar.
import { db } from './db.js';

export function applyPrefs() {
  const p = db.get().prefs; const r = document.documentElement;
  r.dataset.fz = String(p.fz || 1);
  const dark = p.theme === 'dark' || (p.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  r.dataset.theme = dark ? 'dark' : 'light';
  if (p.contrast) r.dataset.contrast = 'high'; else delete r.dataset.contrast;
  if (p.motion) r.dataset.motion = 'reduce'; else delete r.dataset.motion;
  if (p.simple) r.dataset.simple = '1'; else delete r.dataset.simple;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#120E22' : '#5B2BE0');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyPrefs);

export function haptic(ms = 12) {
  if (db.get().prefs.haptics && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* abaikan */ } }
}

