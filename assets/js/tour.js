// Tour/petunjuk per halaman. Muncul otomatis sekali, bisa diulang dari tombol "?".
import { db } from './db.js';
import { esc } from './util.js';

// key halaman -> langkah [{ sel, title, text }]
export const TOURS = {
  home: [
    { sel: '#statusTrack', title: 'Kartu kesehatan keluarga', text: 'Geser ke kiri atau kanan untuk berpindah antar anggota keluarga. Kartu ini menampilkan kondisi terbaru dan jadwal terdekat.' },
    { sel: '.menu', title: 'Menu utama', text: 'Semua fitur ada di sini: catat kesehatan, skrining, modul belajar, info kesehatan, dan lainnya.' },
    { sel: '#daily', title: 'Kebiasaan harian', text: 'Centang kebiasaan sehat setiap hari. Lakukan beberapa hari berturut-turut untuk mengumpulkan lencana.' },
    { sel: '[data-tour="ai"]', title: 'Teman AI', text: 'Punya pertanyaan kesehatan? Tanyakan di sini kapan saja.' },
    { sel: '[data-tour="help"]', title: 'Butuh petunjuk lagi?', text: 'Ketuk tanda tanya di setiap halaman untuk melihat petunjuk ini kembali.' },
  ],
  catat: [
    { sel: '#famList', title: 'Rekam kesehatan per anggota', text: 'Setiap anggota keluarga punya catatan sendiri. Ketuk nama untuk melihat grafik dan riwayat.' },
    { sel: '#newRec', title: 'Catat baru', text: 'Pilih anggota lalu jenis catatan: berat badan, tensi, imunisasi, dan lainnya.' },
  ],
  anggota: [
    { sel: '[role="tablist"]', title: 'Bagian rekam kesehatan', text: 'Ringkasan, semua catatan, jadwal imunisasi atau periksa, dan riwayat skrining.' },
    { sel: '#add', title: 'Tambah catatan', text: 'Hasil yang perlu diwaspadai akan langsung diberi peringatan.' },
  ],
  belajar: [
    { sel: '.chips', title: 'Pilih fase hidup', text: 'Modul disusun per fase: promil, hamil, nifas, bayi, balita, sampai lansia.' },
    { sel: '.course', title: 'Kelas belajar', text: 'Setiap kelas berisi beberapa modul interaktif dengan kuis dan kartu belajar.' },
  ],
  modul: [
    { sel: '.segbar', title: 'Kemajuan modul', text: 'Setiap garis adalah satu layar. Progres tersimpan otomatis.' },
    { sel: '#pListen', title: 'Dengarkan', text: 'Ketuk untuk membacakan isi layar dengan suara.' },
    { sel: '.player footer', title: 'Pindah layar', text: 'Gunakan tombol ini, atau geser layar ke kiri dan kanan.' },
  ],
  ai: [
    { sel: '#aiCtx', title: 'Jawaban sesuai kondisi', text: 'Teman AI menyesuaikan jawaban dengan fase dan catatan anggota keluarga yang dipilih.' },
    { sel: '.composer', title: 'Tulis pertanyaan', text: 'Bila Anda menyebut tanda bahaya, Teman AI akan langsung mengarahkan ke fasilitas kesehatan.' },
  ],
  skrining: [
    { sel: '.list', title: 'Pilih skrining', text: 'Tanda bahaya berwarna merah. Hasil skrining tersimpan di rekam kesehatan dan bisa dilihat petugas bila Anda izinkan.' },
  ],
  info: [
    { sel: '.chips', title: 'Topik', text: 'Saring artikel dan video sesuai fase hidup.' },
  ],
  profil: [
    { sel: '#a11yLink', title: 'Tampilan & aksesibilitas', text: 'Perbesar teks, aktifkan kontras tinggi, mode gelap, mode sederhana untuk lansia, atau suara.' },
  ],
  nakes: [
    { sel: '.grid3', title: 'Ringkasan wilayah', text: 'Jumlah keluarga, warga berisiko tinggi, dan kelompok sasaran.' },
    { sel: '#fchips', title: 'Saring prioritas', text: 'Tampilkan warga berisiko tinggi atau yang jadwalnya terlambat lebih dulu.' },
  ],
  admin: [
    { sel: '#admTabs', title: 'Kelola konten', text: 'Banner beranda, artikel & video, modul belajar, dan verifikasi petugas.' },
  ],
};

let active = null;
export function startTour(key, { force = false, tries = 0 } = {}) {
  // jangan tumpuk di atas dialog yang sedang terbuka: tunggu dulu
  if (!force && document.querySelector('.scrim')) {
    const h = location.hash;
    if (tries < 20) setTimeout(() => { if (location.hash === h) startTour(key, { tries: tries + 1 }); }, 800);
    return false;
  }
  const steps = (TOURS[key] || []).filter((s) => document.querySelector(s.sel));
  if (!steps.length) return false;
  if (!force && db.get().tourSeen[key]) return false;
  endTour();
  let i = 0;
  const scrim = document.createElement('div'); scrim.className = 'tour-scrim';
  const hole = document.createElement('div'); hole.className = 'tour-hole';
  const tip = document.createElement('div'); tip.className = 'tour-tip'; tip.setAttribute('role', 'dialog'); tip.setAttribute('aria-live', 'polite');
  document.body.append(scrim, hole, tip);
  active = { scrim, hole, tip, key };
  const mark = () => db.patch('tourSeen', (t) => ({ ...t, [key]: true }));
  const show = () => {
    const s = steps[i]; const el = document.querySelector(s.sel);
    if (!el) { i++; return i < steps.length ? show() : finish(); }
    el.scrollIntoView({ block: 'center', behavior: document.documentElement.dataset.motion ? 'auto' : 'smooth' });
    setTimeout(() => {
      const r = el.getBoundingClientRect(); const pad = 6;
      Object.assign(hole.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
      tip.innerHTML = `<div class="tk">Petunjuk ${i + 1} dari ${steps.length}</div><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p>
        <div class="row between"><button class="btn sm line" data-t="skip">${i === steps.length - 1 ? 'Tutup' : 'Lewati'}</button>
        <div class="row">${i > 0 ? '<button class="btn sm ghost" data-t="prev">Sebelumnya</button>' : ''}<button class="btn sm" data-t="next">${i === steps.length - 1 ? 'Selesai' : 'Berikutnya'}</button></div></div>`;
      const below = r.bottom + 220 < innerHeight;
      tip.style.top = below ? Math.min(innerHeight - 220, r.bottom + 14) + 'px' : '';
      tip.style.bottom = below ? '' : Math.max(16, innerHeight - r.top + 14) + 'px';
      tip.querySelector('[data-t="next"]').focus();
    }, 260);
  };
  const finish = () => { mark(); endTour(); };
  tip.addEventListener('click', (e) => {
    const t = e.target.closest('[data-t]')?.dataset.t; if (!t) return;
    if (t === 'skip') return finish();
    if (t === 'prev') { i = Math.max(0, i - 1); return show(); }
    i++; if (i >= steps.length) finish(); else show();
  });
  scrim.addEventListener('click', finish);
  document.addEventListener('keydown', escKey);
  show();
  return true;
}
function escKey(e) { if (e.key === 'Escape') { if (active) db.patch('tourSeen', (t) => ({ ...t, [active.key]: true })); endTour(); } }
export function endTour() {
  if (!active) return;
  active.scrim.remove(); active.hole.remove(); active.tip.remove(); active = null;
  document.removeEventListener('keydown', escKey);
}
window.addEventListener('hashchange', endTour);
