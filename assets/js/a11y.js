// Aksesibilitas: ukuran teks, kontras, tema gelap, kurangi animasi,
// mode sederhana (lansia), getar, dan "bacakan layar" (Web Speech API).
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

// ---------- Bacakan layar ----------
export const ttsSupported = () => 'speechSynthesis' in window;
let speaking = null;
export function speak(text, { onEnd } = {}) {
  if (!ttsSupported()) return false;
  stopSpeak();
  const clean = String(text).replace(/\s+/g, ' ').trim(); if (!clean) return false;
  // pecah per kalimat agar tidak terpotong di beberapa peramban
  const parts = clean.match(/[^.!?]+[.!?]*/g) || [clean];
  const voices = speechSynthesis.getVoices();
  const voice = voices.find((v) => /^id(-|_)/i.test(v.lang)) || voices.find((v) => /indones/i.test(v.name));
  let i = 0;
  const next = () => {
    if (i >= parts.length) { speaking = null; onEnd?.(); return; }
    const u = new SpeechSynthesisUtterance(parts[i++]);
    u.lang = 'id-ID'; if (voice) u.voice = voice; u.rate = db.get().prefs.ttsRate || 1;
    u.onend = next; u.onerror = () => { speaking = null; onEnd?.(); };
    speaking = u; speechSynthesis.speak(u);
  };
  next();
  return true;
}
export function stopSpeak() { if (ttsSupported()) speechSynthesis.cancel(); speaking = null; }
export const isSpeaking = () => !!speaking;
export function readableText(el) {
  if (!el) return '';
  const c = el.cloneNode(true);
  c.querySelectorAll('button,svg,.no-read,[aria-hidden="true"],input,select,textarea,.chips,.menu').forEach((x) => x.remove());
  return c.innerText;
}
// Tombol "Dengarkan" generik: membacakan elemen target, ketuk lagi untuk berhenti
export function bindListen(btn, getText) {
  if (!btn) return;
  if (!ttsSupported()) { btn.hidden = true; return; }
  btn.addEventListener('click', () => {
    if (isSpeaking()) { stopSpeak(); btn.classList.remove('on'); btn.setAttribute('aria-pressed', 'false'); return; }
    btn.classList.add('on'); btn.setAttribute('aria-pressed', 'true');
    speak(getText(), { onEnd: () => { btn.classList.remove('on'); btn.setAttribute('aria-pressed', 'false'); } });
  });
}
window.addEventListener('hashchange', stopSpeak);
