// Titik masuk aplikasi Temanii
import { db } from './db.js';
import { CONFIG } from './config.js';
import { dispatch, appLock } from './core.js';
import { sync } from './api.js';
import { toast } from './ui.js';
import { daysBetween, todayStr } from './util.js';
import { applyPrefs } from './a11y.js';
import { refreshContent, courses } from './store.js';
import { setCoursesRef, checkBadges } from './gamify.js';
import { hasDevicePin, ensurePin } from './auth.js';
import { maybePopup } from './popup.js';
import './views-home.js';
import './views-a11y.js';
import './views-health.js';
import './views-learn.js';
import './player.js';
import './admin.js';
import './nakes.js';
const R = window.TemaniiRules;

applyPrefs();
setCoursesRef(courses());
window.addEventListener('hashchange', () => { dispatch(); maybePopup(); });
window.addEventListener('online', () => { toast('Kembali online'); sync().then(() => { if (['', '#/'].includes(location.hash)) dispatch(); }).catch(() => {}); });
window.addEventListener('offline', () => { toast('Anda offline. Catatan tetap tersimpan di perangkat.'); });

// ---------- mulai: layar pembuka → kunci PIN → aplikasi ----------
const t0 = Date.now();
const s0 = db.get();
if (s0.session) {
  if (hasDevicePin()) { appLock.locked = true; appLock.next = (location.hash || '#/').replace(/^#/, ''); }
}
if (s0.session && !hasDevicePin()) ensurePin(); else dispatch();
if (s0.session) checkBadges();
setTimeout(() => { const sp = document.getElementById('splash'); if (sp) { sp.classList.add('hide'); setTimeout(() => sp.remove(), 500); } maybePopup(); }, Math.max(0, 900 - (Date.now() - t0)));

// sinkronisasi berkala + konten admin
if (db.get().session?.mode === 'server') { refreshContent().then(() => maybePopup()); }
setInterval(() => { if (document.visibilityState === 'visible') sync().catch(() => {}); }, CONFIG.SYNC_INTERVAL_MS);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync().catch(() => {}); });

// Service worker (PWA)
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('Versi baru tersedia. Tutup dan buka ulang aplikasi.', 5000); });
    });
    dailyReminder(reg);
  }).catch((e) => console.warn('SW gagal', e));
}

// Pengingat harian lokal (saat aplikasi dibuka). Push terjadwal butuh server push — lihat docs.
function dailyReminder(reg) {
  const s = db.get();
  if (!s.settings.remindersOn || !('Notification' in window) || Notification.permission !== 'granted') return;
  const key = 'temanii:lastReminder';
  if (localStorage.getItem(key) === todayStr()) return;
  const items = db.members().flatMap((m) => R.dueItems(m, db.records(m.id)).filter((d) => d.late || daysBetween(new Date(), d.date) <= 1).map((d) => `${m.name.split(' ')[0]}: ${d.title}`));
  if (!items.length) return;
  localStorage.setItem(key, todayStr());
  reg.showNotification('Pengingat Temanii', { body: items.slice(0, 3).join('\n'), icon: 'assets/icons/icon-192.png', badge: 'assets/icons/favicon-32.png', tag: 'temanii-daily', data: { url: './#/notif' } });
}

// prompt instal PWA
let deferred;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); deferred = e;
  if (localStorage.getItem('temanii:installAsked')) return;
  setTimeout(() => {
    if (!deferred || !db.get().session) return;
    const b = document.createElement('div');
    b.className = 'toast'; b.style.cssText += 'display:flex;gap:10px;align-items:center;pointer-events:auto';
    b.innerHTML = '<span>Pasang Temanii di layar utama?</span><button class="btn sm" style="height:32px">Pasang</button><button class="btn sm line" style="height:32px">Nanti</button>';
    document.body.appendChild(b);
    const [ok, no] = b.querySelectorAll('button');
    ok.onclick = async () => { b.remove(); deferred.prompt(); await deferred.userChoice; deferred = null; localStorage.setItem('temanii:installAsked', '1'); };
    no.onclick = () => { b.remove(); localStorage.setItem('temanii:installAsked', '1'); };
  }, 20000);
});
