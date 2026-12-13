// Konten: bawaan aplikasi + konten yang dikelola admin (banner, artikel/video,
// kelas & modul belajar). Konten admin menimpa bawaan berdasarkan id.
import { db } from './db.js';
import { call, hasServer, isOnline } from './api.js';
import { COURSES as BASE_COURSES } from './courses.js';
import { esc } from './util.js';

const C = 'https://res.cloudinary.com/dy88aqfgy/image/upload/';
export const STAGE_ART = {
  promil: C + 'v1778733548/ChatGPT_Image_May_14_2026_12_38_06_PM_1_l3qgea.png',
  hamil: C + 'v1778733787/ChatGPT_Image_May_14_2026_12_42_38_PM_1_mshv4l.png',
  bayi: C + 'v1778733979/ChatGPT_Image_May_14_2026_12_45_43_PM_1_jdrlpl.png',
  balita: C + 'v1778734136/ChatGPT_Image_May_14_2026_12_48_21_PM_1_oecd0a.png',
};

const DEFAULT_BANNERS = [
  { id: 'b-imun', kind: 'banner', status: 'published', order: 1, kicker: 'Gratis di posyandu & puskesmas', title: 'Imunisasi lengkap, anak terlindungi', text: 'Cek jadwal imunisasi si kecil di rekam kesehatannya.', color: '#3557D6', image: STAGE_ART.bayi, link: '#/info/imunisasi-bayi' },
  { id: 'b-bahaya', kind: 'banner', status: 'published', order: 2, kicker: 'Untuk ibu hamil', title: 'Kenali tanda bahaya kehamilan', text: 'Skrining 1 menit. Hasilnya bisa dilihat bidan desa.', color: '#C23FCC', image: STAGE_ART.hamil, link: '#/skrining/bahaya-hamil' },
  { id: 'b-tensi', kind: 'banner', status: 'published', order: 3, kicker: 'Lansia & dewasa', title: 'Cek tekanan darah setiap bulan', text: 'Datang ke posyandu lansia atau Posbindu terdekat.', color: '#D9620F', image: '', link: '#/info/hipertensi-lansia' },
];

const DEFAULT_ARTICLES = [
  { id: 'tanda-bahaya-hamil', kind: 'article', status: 'published', stage: 'hamil', category: 'Kehamilan', minutes: 3, title: 'Tanda bahaya kehamilan yang tidak boleh ditunda', summary: 'Kenali kapan harus langsung ke fasilitas kesehatan, tanpa menunggu jadwal periksa.',
    body: `Sebagian besar kehamilan berjalan lancar. Namun beberapa keluhan adalah tanda bahaya yang perlu ditangani hari itu juga.

## Segera ke fasilitas kesehatan bila mengalami
- Perdarahan dari jalan lahir, sedikit atau banyak
- Keluar air ketuban sebelum waktunya
- Sakit kepala hebat, pandangan kabur, atau nyeri ulu hati
- Bengkak di wajah dan tangan disertai sakit kepala
- Kejang
- Demam tinggi
- Gerakan janin berkurang atau tidak terasa (usia kehamilan 28 minggu ke atas)
- Muntah terus-menerus hingga tidak bisa makan dan minum

## Siapkan sejak sekarang
- Simpan nomor bidan desa dan ambulans (119)
- Tentukan siapa yang mengantar dan kendaraan yang dipakai
- Siapkan calon pendonor darah dari keluarga

Bawa Buku KIA setiap periksa. Anda juga bisa menjalankan skrining tanda bahaya di Temanii kapan saja.` },
  { id: 'imunisasi-bayi', kind: 'article', status: 'published', stage: 'bayi', category: 'Imunisasi', minutes: 3, title: 'Jadwal imunisasi rutin bayi', summary: 'Imunisasi apa saja yang didapat bayi di tahun pertama, dan kapan waktunya.',
    body: `Imunisasi rutin diberikan gratis di posyandu, puskesmas, dan fasilitas kesehatan pemerintah. Jadwal berikut mengikuti ketentuan Kementerian Kesehatan.

## Tahun pertama
- **Baru lahir (kurang dari 24 jam):** Hepatitis B-0
- **Usia 1 bulan:** BCG dan polio tetes 1
- **Usia 2 bulan:** DPT-HB-Hib 1, polio tetes 2, PCV 1, rotavirus 1
- **Usia 3 bulan:** DPT-HB-Hib 2, polio tetes 3, PCV 2, rotavirus 2
- **Usia 4 bulan:** DPT-HB-Hib 3, polio tetes 4, polio suntik 1, rotavirus 3
- **Usia 9 bulan:** campak-rubela 1, polio suntik 2

## Lanjutan
- **Usia 12 bulan:** PCV 3
- **Usia 18 bulan:** DPT-HB-Hib lanjutan dan campak-rubela lanjutan

## Setelah imunisasi
Demam ringan dan kemerahan di bekas suntikan itu wajar. Susui lebih sering dan kompres hangat. Segera ke fasilitas kesehatan bila demam tinggi, bayi kejang, atau tampak sangat lemas.

Terlambat jadwal? Imunisasi tetap bisa dikejar. Tanyakan ke petugas posyandu.` },
  { id: 'asi-eksklusif', kind: 'article', status: 'published', stage: 'nifas', category: 'Menyusui', minutes: 2, title: 'ASI eksklusif 6 bulan: apa artinya?', summary: 'Hanya ASI, tanpa air putih atau makanan lain, sampai bayi berusia 6 bulan.',
    body: `ASI eksklusif berarti bayi hanya mendapat ASI selama 6 bulan pertama, tanpa tambahan air putih, madu, susu formula, atau makanan lain. Obat dan vitamin sesuai anjuran petugas tetap boleh diberikan.

## Tanda ASI cukup
- Bayi menyusu 8–12 kali dalam sehari
- Popok basah 6 kali atau lebih per hari setelah hari kelima
- Berat badan naik sesuai jadwal timbang di posyandu

## Bila menyusui terasa sulit
Puting lecet biasanya karena pelekatan kurang tepat: mulut bayi perlu terbuka lebar dengan dagu menempel payudara. Minta bantuan bidan atau konselor menyusui di puskesmas.

Mulai usia 6 bulan, bayi mendapat MPASI sambil tetap menyusu hingga 2 tahun atau lebih.` },
  { id: 'baby-blues', kind: 'article', status: 'published', stage: 'nifas', category: 'Kesehatan jiwa', minutes: 3, title: 'Baby blues atau depresi setelah melahirkan?', summary: 'Sedih setelah melahirkan itu umum. Kenali kapan perlu bantuan.',
    body: `Banyak ibu merasa mudah menangis, cemas, atau sedih di minggu pertama setelah melahirkan. Ini disebut baby blues dan biasanya membaik sendiri dalam dua minggu.

## Perlu bantuan tenaga kesehatan bila
- Sedih atau hampa berlangsung lebih dari dua minggu
- Tidak bisa tidur meski bayi sedang tidur
- Kehilangan minat merawat diri atau bayi
- Muncul pikiran menyakiti diri sendiri atau bayi

Pikiran menyakiti diri atau bayi adalah keadaan darurat. Hubungi 119 ekstensi 8 (SEJIWA) atau datang ke puskesmas hari ini.

## Peran keluarga
Bantu pekerjaan rumah, gantikan menjaga bayi agar ibu bisa tidur, dan dengarkan tanpa menghakimi. Skrining perasaan juga tersedia di menu Skrining.` },
  { id: 'cegah-stunting', kind: 'article', status: 'published', stage: 'balita', category: 'Gizi anak', minutes: 3, title: 'Cegah stunting sejak 1000 hari pertama', summary: 'Stunting dicegah sejak hamil hingga anak berusia 2 tahun.',
    body: `Stunting adalah kondisi anak lebih pendek dari standar usianya karena kurang gizi dalam waktu lama dan sakit berulang. Dampaknya bukan hanya tinggi badan, tetapi juga perkembangan otak.

## Lima langkah utama
- **Saat hamil:** periksa minimal 6 kali, minum tablet tambah darah, makan bergizi
- **0–6 bulan:** ASI eksklusif
- **6–24 bulan:** MPASI kaya protein hewani seperti telur, ikan, hati, dan daging, sambil tetap menyusu
- **Imunisasi lengkap** agar anak tidak mudah sakit
- **Air bersih dan cuci tangan pakai sabun**

## Pantau setiap bulan
Timbang dan ukur anak di posyandu setiap bulan, lalu catat di Temanii. Bila berat badan tidak naik dua kali berturut-turut, konsultasikan ke petugas.` },
  { id: 'ttd-remaja', kind: 'article', status: 'published', stage: 'remaja', category: 'Remaja', minutes: 2, title: 'Kenapa remaja putri minum tablet tambah darah?', summary: 'Satu tablet seminggu membantu mencegah anemia.',
    body: `Remaja putri kehilangan darah setiap bulan saat haid, sementara tubuh sedang tumbuh pesat. Akibatnya, anemia mudah terjadi dan membuat lemas, sulit konsentrasi, dan mudah sakit.

## Anjurannya
- Minum 1 tablet tambah darah setiap minggu, biasanya dibagikan di sekolah atau puskesmas
- Minum bersama buah atau air jeruk, jangan bersama teh atau kopi
- Perbanyak lauk hewani seperti hati, daging, dan ikan

Mual ringan atau tinja berwarna gelap setelah minum tablet adalah hal biasa. Minum setelah makan malam bisa mengurangi mual.` },
  { id: 'hipertensi-lansia', kind: 'article', status: 'published', stage: 'lansia', category: 'Lansia', minutes: 3, title: 'Tekanan darah tinggi pada lansia', summary: 'Sering tanpa gejala. Cek rutin adalah satu-satunya cara mengetahuinya.',
    body: `Tekanan darah tinggi atau hipertensi sering tidak terasa, tetapi dapat menyebabkan stroke, serangan jantung, dan gagal ginjal.

## Angka yang perlu diingat
- Normal: di bawah 130/85 mmHg
- Tinggi: 140/90 mmHg atau lebih

## Yang bisa dilakukan
- Cek tekanan darah setiap bulan di posyandu lansia, lalu catat di Temanii
- Minum obat secara teratur meski merasa sehat
- Kurangi garam, ikan asin, dan makanan olahan
- Jalan kaki atau senam lansia setiap hari

## Tanda stroke, segera ke rumah sakit
Wajah mencong, lengan atau kaki lemah sebelah, bicara pelo, atau tiba-tiba sulit melihat. Hubungi 119.` },
  { id: 'asam-folat', kind: 'article', status: 'published', stage: 'promil', category: 'Persiapan hamil', minutes: 2, title: 'Asam folat sebelum hamil', summary: 'Mulai setidaknya sebulan sebelum hamil untuk mencegah cacat tabung saraf.',
    body: `Tabung saraf bayi terbentuk sangat awal, sering sebelum ibu tahu dirinya hamil. Asam folat membantu mencegah cacat tabung saraf seperti spina bifida.

## Anjurannya
- Mulai minum asam folat setidaknya 1 bulan sebelum hamil dan lanjutkan di awal kehamilan
- Makan sayuran hijau, kacang-kacangan, dan hati
- Periksa kesehatan prakonsepsi di puskesmas: Hb, gula darah, dan skrining penyakit menular

Tanyakan dosis yang sesuai kepada bidan atau dokter, terutama bila punya riwayat kehamilan dengan cacat tabung saraf.` },
  { id: 'isi-piringku', kind: 'article', status: 'published', stage: 'dewasa', category: 'Gizi keluarga', minutes: 2, title: 'Isi Piringku untuk seluruh keluarga', summary: 'Cara mudah mengatur porsi makan sekali duduk.',
    body: `Isi Piringku adalah panduan porsi sekali makan dari Kementerian Kesehatan.

## Satu piring dibagi menjadi
- Setengah piring: sayur dan buah, dengan porsi sayur lebih banyak
- Setengah piring lagi: makanan pokok dan lauk pauk, dengan porsi makanan pokok sedikit lebih banyak

## Lengkapi dengan
- Minum air putih yang cukup
- Cuci tangan sebelum makan
- Aktivitas fisik setiap hari
- Batasi gula 4 sendok makan, garam 1 sendok teh, dan minyak 5 sendok makan per orang per hari` },
];

// ---------------- konten admin ----------------
export function adminItems(kind) {
  return (db.get().content.items || []).filter((x) => !kind || x.kind === kind);
}
function merged(kind, defaults, { all = false } = {}) {
  const map = new Map(defaults.map((x) => [x.id, x]));
  adminItems(kind).forEach((x) => { if (x.deleted) map.delete(x.id); else map.set(x.id, { ...map.get(x.id), ...x }); });
  return [...map.values()].filter((x) => all || x.status === 'published').sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
}
export const banners = (o) => merged('banner', DEFAULT_BANNERS, o).filter((b) => o?.all || inWindow(b));
const inWindow = (b) => { const t = new Date().toISOString().slice(0, 10); return (!b.start || b.start <= t) && (!b.end || b.end >= t); };
export const popups = (o) => merged('popup', [], o).filter((b) => o?.all || inWindow(b));
export const articles = (o) => merged('article', DEFAULT_ARTICLES, o);
export const article = (id) => articles({ all: true }).find((a) => a.id === id);
export function courses(o) {
  const base = BASE_COURSES.map((c) => ({ ...c, kind: 'course', status: 'published', modules: c.modules.map((m) => ({ id: m.file, title: m.title })) }));
  const cs = merged('course', base, o);
  // modul tambahan dari admin
  adminItems('module').filter((m) => !m.deleted && (o?.all || m.status === 'published')).forEach((m) => {
    const c = cs.find((x) => x.id === m.course); if (!c) return;
    const i = c.modules.findIndex((x) => x.id === m.id);
    if (i >= 0) c.modules[i] = { ...c.modules[i], title: m.title }; else c.modules = [...c.modules, { id: m.id, title: m.title }];
  });
  return cs;
}

const cache = new Map();
export async function loadModule(id) {
  const ov = adminItems('module').find((m) => m.id === id && !m.deleted && m.screens?.length);
  if (ov) return ov;
  if (cache.has(id)) return cache.get(id);
  const res = await fetch(`content/modules/${encodeURIComponent(id)}.json`);
  if (!res.ok) throw new Error('Modul tidak ditemukan atau belum tersimpan untuk offline.');
  const j = await res.json(); cache.set(id, j); return j;
}

export async function refreshContent() {
  if (!hasServer() || !isOnline() || db.get().session?.mode !== 'server') return;
  try {
    const r = await call('content.list', { since: null });
    db.set({ content: { items: r.items || [], at: r.serverTime } });
  } catch (e) { /* tetap pakai cache */ }
}

// Markdown sederhana untuk artikel: ## judul, - butir, **tebal**, paragraf
export function md(src = '') {
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  const out = []; let list = null;
  String(src).split(/\r?\n/).forEach((line) => {
    const l = line.trim();
    if (/^- /.test(l)) { if (!list) { list = []; } list.push(`<li>${inline(l.slice(2))}</li>`); return; }
    if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
    if (!l) return;
    if (/^## /.test(l)) out.push(`<h3>${inline(l.slice(3))}</h3>`); else out.push(`<p>${inline(l)}</p>`);
  });
  if (list) out.push(`<ul>${list.join('')}</ul>`);
  return out.join('');
}
export function youtubeId(url = '') {
  const m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/);
  return m ? m[1] : '';
}
