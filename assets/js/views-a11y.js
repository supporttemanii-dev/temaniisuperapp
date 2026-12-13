// Halaman & lembar pengaturan tampilan dan aksesibilitas
import { db } from './db.js';
import { esc, icon } from './util.js';
import { sheet, toast } from './ui.js';
import { route, page, go } from './core.js';
import { applyPrefs, haptic } from './a11y.js';

function controls() {
  const p = db.get().prefs;
  const sw = (k, label, desc, ic) => `<label class="li" style="cursor:pointer"><div class="badge-ic">${icon(ic)}</div><div class="grow"><div class="t">${label}</div><div class="s">${desc}</div></div><span class="switch"><input type="checkbox" data-p="${k}" ${p[k] ? 'checked' : ''} aria-label="${esc(label)}"></span></label>`;
  return `
    <div class="card" style="margin-bottom:14px">
      <div class="lbl" style="margin-bottom:8px">Ukuran teks</div>
      <div class="seg" role="radiogroup" aria-label="Ukuran teks">${[[1, 'Normal'], [2, 'Besar'], [3, 'Sangat besar']].map(([v, l]) => `<button role="radio" aria-checked="${+p.fz === v}" data-fz="${v}" class="${+p.fz === v ? 'on' : ''}" style="font-size:${[15, 17, 19][v - 1]}px">${l}</button>`).join('')}</div>
      <p class="small muted" style="margin-top:10px">Contoh: Bawa Buku KIA setiap kali periksa ke posyandu.</p>
      <div class="lbl" style="margin:16px 0 8px">Tema</div>
      <div class="seg" role="radiogroup" aria-label="Tema">${[['auto', 'Ikuti perangkat'], ['light', 'Terang'], ['dark', 'Gelap']].map(([v, l]) => `<button role="radio" aria-checked="${p.theme === v}" data-theme="${v}" class="${p.theme === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    </div>
    <div class="list">
      ${sw('simple', 'Mode sederhana', 'Tombol besar dan menu lebih sedikit. Cocok untuk lansia.', 'glasses')}
      ${sw('contrast', 'Kontras tinggi', 'Teks dan garis lebih tegas, mudah dibaca di bawah sinar matahari.', 'contrast')}
      ${sw('motion', 'Kurangi animasi', 'Matikan gerakan dan transisi.', 'eye-off')}
      ${sw('haptics', 'Getar saat mengetuk', 'Umpan balik getar saat menyimpan atau mencentang.', 'activity')}
    </div>
    <div class="notice info" style="margin-top:14px">${icon('accessibility')}<div>Status kesehatan selalu ditandai dengan ikon dan tulisan, bukan warna saja, sehingga tetap jelas bagi pengguna buta warna.</div></div>`;
}
function bind(root, rerender) {
  root.querySelectorAll('[data-fz]').forEach((b) => b.onclick = () => { db.pref('fz', +b.dataset.fz); applyPrefs(); haptic(); rerender(); });
  root.querySelectorAll('[data-theme]').forEach((b) => b.onclick = () => { db.pref('theme', b.dataset.theme); applyPrefs(); rerender(); });
  root.querySelectorAll('[data-p]').forEach((c) => c.onchange = () => { db.pref(c.dataset.p, c.checked); applyPrefs(); haptic(); if (c.dataset.p === 'simple') toast(c.checked ? 'Mode sederhana aktif di beranda' : 'Tampilan lengkap aktif'); });
}
export function a11ySheet() {
  sheet(`<h2>Tampilan & aksesibilitas</h2><p class="small muted" style="margin-bottom:12px">Bisa diubah kapan saja dari menu Profil.</p><div id="a11yBox">${controls()}</div><button class="btn block" data-close style="margin-top:14px">Selesai</button>`, {
    label: 'Tampilan dan aksesibilitas',
    onMount: (el) => { const box = el.querySelector('#a11yBox'); const re = () => { box.innerHTML = controls(); bind(box, re); }; bind(box, re); },
    onClose: () => { if (location.hash.startsWith('#/') && db.get().session) go(location.hash); },
  });
}
route('/tampilan', () => {
  const v = page(`<div id="a11yBox">${controls()}</div>`, { title: 'Tampilan & aksesibilitas', back: 'history' });
  const box = v.querySelector('#a11yBox'); const re = () => { box.innerHTML = controls(); bind(box, re); }; bind(box, re);
});
