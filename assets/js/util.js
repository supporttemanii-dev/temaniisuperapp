// Utilitas umum
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const icon = (name, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="assets/icons/sprite.svg#i-${name}"/></svg>`;

export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const nowISO = () => new Date().toISOString();
export const todayStr = () => toDateStr(new Date());
export function toDateStr(d) {
  const x = new Date(d); if (isNaN(x)) return '';
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
export function parseDate(s) {
  if (!s) return null;
  if (s instanceof Date) return s;
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  const d = new Date(s); return isNaN(d) ? null : d;
}
export const addDays = (d, n) => { const x = new Date(parseDate(d)); x.setDate(x.getDate() + n); return x; };
export const daysBetween = (a, b) => Math.round((startOfDay(parseDate(b)) - startOfDay(parseDate(a))) / 864e5);
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN_P = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export function fmtDate(s, long = false) {
  const d = parseDate(s); if (!d) return '-';
  return `${d.getDate()} ${(long ? BULAN_P : BULAN)[d.getMonth()]} ${d.getFullYear()}`;
}
export function fmtShort(s) { const d = parseDate(s); return d ? `${d.getDate()} ${BULAN[d.getMonth()]}` : '-'; }
export function relDay(s) {
  const n = daysBetween(new Date(), s);
  if (n === 0) return 'hari ini'; if (n === 1) return 'besok'; if (n === -1) return 'kemarin';
  return n > 0 ? `${n} hari lagi` : `${-n} hari lalu`;
}

// usia
export function ageParts(dob, at = new Date()) {
  const b = parseDate(dob); if (!b) return null;
  let y = at.getFullYear() - b.getFullYear(), m = at.getMonth() - b.getMonth(), d = at.getDate() - b.getDate();
  if (d < 0) { m--; d += new Date(at.getFullYear(), at.getMonth(), 0).getDate(); }
  if (m < 0) { y--; m += 12; }
  return { y, m, d, months: y * 12 + m, days: daysBetween(b, at) };
}
export function ageLabel(dob) {
  const a = ageParts(dob); if (!a) return '';
  if (a.days < 31) return `${a.days} hari`;
  if (a.months < 24) return `${a.months} bulan${a.d ? ` ${a.d} hr` : ''}`;
  if (a.y < 6) return `${a.y} th ${a.m} bln`;
  return `${a.y} tahun`;
}

export const initials = (n = '') => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';
export const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
export const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };

export async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export function toCSV(rows) {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [keys.map(q).join(','), ...rows.map((r) => keys.map((k) => q(r[k])).join(','))].join('\n');
}
