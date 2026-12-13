// Gamifikasi ringan: poin, rangkaian hari aktif (streak), lencana, dan
// kebiasaan harian per fase hidup.
import { db } from './db.js';
import { todayStr, addDays, toDateStr, esc, icon } from './util.js';
import { haptic } from './a11y.js';
const R = window.TemaniiRules;

const POINTS = { record: 5, check: 2, screening: 5, module: 20, quizPerfect: 10 };

export const HABITS = {
  promil: [['folat', 'Minum asam folat'], ['sayur', 'Makan sayur dan buah'], ['gerak', 'Bergerak aktif 30 menit']],
  hamil: [['ttd', 'Minum tablet tambah darah'], ['hewani', 'Makan lauk hewani (telur, ikan, daging)'], ['air', 'Minum 8–10 gelas air'], ['janin', 'Hitung gerakan janin', (m) => (R.pregnancy(m.hpht)?.week || 0) >= 28]],
  nifas: [['ttd', 'Minum tablet tambah darah'], ['istirahat', 'Ikut tidur saat bayi tidur'], ['makan', 'Makan bergizi dan minum cukup']],
  bayi: [['asi', 'Menyusui 8–12 kali hari ini', (m) => R.months(m.dob, new Date()) < 6], ['mpasi', 'MPASI dengan lauk hewani', (m) => R.months(m.dob, new Date()) >= 6], ['ajakbicara', 'Ajak bicara dan bermain'], ['tummy', 'Tengkurap terawasi (tummy time)', (m) => R.months(m.dob, new Date()) < 6]],
  balita: [['hewani', 'Makan lauk hewani'], ['baca', 'Bermain atau membaca bersama'], ['ctps', 'Cuci tangan pakai sabun']],
  anak: [['sarapan', 'Sarapan sebelum sekolah'], ['gerak', 'Bergerak aktif 60 menit'], ['gigi', 'Sikat gigi pagi dan malam']],
  remaja: [['sarapan', 'Sarapan'], ['tidur', 'Tidur 8 jam'], ['ttd', 'Minum tablet tambah darah (sekali seminggu)', (m) => m.sex === 'P']],
  dewasa: [['jalan', 'Jalan cepat 30 menit'], ['ggl', 'Batasi gula, garam, lemak'], ['tidur', 'Tidur 7–8 jam']],
  lansia: [['obat', 'Minum obat rutin sesuai resep', (m) => !!m.conditions], ['jalan', 'Jalan kaki atau senam ringan'], ['air', 'Minum 6–8 gelas air']],
};
export function habitsFor(m) {
  if (!m) return [];
  return (HABITS[R.stageOf(m)] || []).filter((h) => !h[2] || h[2](m)).map(([id, label]) => ({ id, label }));
}
export function isChecked(mid, hid, date = todayStr()) { return !!db.get().checklist[date]?.[mid]?.[hid]; }
export function toggleHabit(mid, hid) {
  const date = todayStr(); const on = !isChecked(mid, hid, date);
  db.patch('checklist', (c) => {
    const day = { ...(c[date] || {}) }; day[mid] = { ...(day[mid] || {}), [hid]: on };
    // simpan maksimal 60 hari terakhir
    const keep = Object.fromEntries(Object.entries({ ...c, [date]: day }).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 60));
    return keep;
  });
  if (on) { haptic(); award('check'); }
  return on;
}

export const BADGES = [
  { id: 'pertama', name: 'Catatan pertama', icon: 'notebook-pen', c: '#5B2BE0', test: (s) => s.records.some((r) => !r.deleted) },
  { id: 'keluarga', name: 'Keluarga lengkap', icon: 'users', c: '#C23FCC', test: (s) => s.members.filter((m) => !m.deleted).length >= 3 },
  { id: 'rajin7', name: 'Rajin 7 hari', icon: 'flame', c: '#D9620F', test: () => streak() >= 7 },
  { id: 'rajin30', name: 'Rajin 30 hari', icon: 'trophy', c: '#B7791F', test: () => streak() >= 30 },
  { id: 'skrining', name: 'Waspada dini', icon: 'clipboard-check', c: '#0B8494', test: (s) => s.screenings.length > 0 },
  { id: 'belajar3', name: 'Pembelajar', icon: 'book-open', c: '#3557D6', test: (s) => Object.values(s.modules).filter((m) => m.done).length >= 3 },
  { id: 'kuis', name: 'Nilai sempurna', icon: 'award', c: '#2C8A47', test: (s) => Object.values(s.modules).some((m) => m.quiz === 100) },
  { id: 'kelas', name: 'Lulus satu kelas', icon: 'graduation-cap', c: '#EC4F8C', test: (s, courses) => (courses || []).some((c) => c.modules.length && c.modules.every((x) => s.modules[x.id]?.done)) },
];

let coursesRef = [];
export function setCoursesRef(c) { coursesRef = c; }

export function award(kind, mult = 1) {
  const today = todayStr();
  db.patch('activity', (a) => ({ ...a, points: (a.points || 0) + (POINTS[kind] || 0) * mult, days: { ...a.days, [today]: true } }));
  checkBadges();
}
export function checkBadges() {
  const s = db.get(); const got = s.activity.badges || {}; const fresh = [];
  BADGES.forEach((b) => { if (!got[b.id] && b.test(s, coursesRef)) fresh.push(b); });
  if (!fresh.length) return;
  db.patch('activity', (a) => ({ ...a, badges: { ...a.badges, ...Object.fromEntries(fresh.map((b) => [b.id, todayStr()])) } }));
  fresh.forEach((b, i) => setTimeout(() => rewardToast(`Lencana baru: ${b.name}`, b.icon), 600 + i * 2200));
}
export function streak() {
  const days = db.get().activity.days || {}; let n = 0; let d = new Date();
  if (!days[toDateStr(d)]) d = addDays(d, -1); // hari ini belum aktif: hitung dari kemarin
  while (days[toDateStr(d)]) { n++; d = addDays(d, -1); }
  return n;
}
export function rewardToast(text, ic = 'award') {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const el = document.createElement('div'); el.className = 'toast reward'; el.setAttribute('role', 'status');
  el.innerHTML = `${icon(ic)}<span>${esc(text)}</span>`;
  document.body.appendChild(el); haptic(30); setTimeout(() => el.remove(), 3200);
}
export function confetti(host) {
  if (document.documentElement.dataset.motion || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  const cols = ['#5B2BE0', '#FF5EA8', '#FFA24B', '#12806A', '#3557D6'];
  box.innerHTML = Array.from({ length: 26 }, (_, i) => `<i style="left:${4 + Math.random() * 92}%;background:${cols[i % 5]};animation-delay:${Math.random() * 0.5}s"></i>`).join('');
  host.appendChild(box); setTimeout(() => box.remove(), 2400);
}
