// Definisi konten: jenis catatan PHR, skrining, panduan singkat per fase.
// Semua teks klinis bersifat edukatif dan perlu ditinjau tim klinis mitra.
const R = window.TemaniiRules;

const C = 'https://res.cloudinary.com/dy88aqfgy/image/upload/';
export const STAGE_IMG = {
  promil: C + 'v1778733548/ChatGPT_Image_May_14_2026_12_38_06_PM_1_l3qgea.png',
  hamil: C + 'v1778733787/ChatGPT_Image_May_14_2026_12_42_38_PM_1_mshv4l.png',
  bayi: C + 'v1778733979/ChatGPT_Image_May_14_2026_12_45_43_PM_1_jdrlpl.png',
  balita: C + 'v1778734136/ChatGPT_Image_May_14_2026_12_48_21_PM_1_oecd0a.png',
};

// ---------------- Jenis catatan kesehatan ----------------
const ALL = ['promil', 'hamil', 'nifas', 'bayi', 'balita', 'anak', 'remaja', 'dewasa', 'lansia'];
const KUNJ = [
  ...R.ANC.map((x) => [x.code, x.name]), ...R.KF.map((x) => [x.code, x.name]), ...R.KN.map((x) => [x.code, x.name]),
  ['POSYANDU', 'Posyandu'], ['POSBINDU', 'Posbindu / skrining PTM'], ['LANSIA', 'Posyandu lansia'], ['PUSKESMAS', 'Puskesmas / klinik'], ['RS', 'Rumah sakit'], ['RUMAH', 'Kunjungan rumah kader/bidan'], ['LAIN', 'Lainnya'],
];
export const RECORD_TYPES = {
  berat: { label: 'Berat badan', icon: 'scale', unit: 'kg', stages: ALL, chart: true, fields: [{ k: 'value', label: 'Berat', type: 'number', unit: 'kg', step: 0.01, min: 0.3, max: 300 }] },
  tinggi: { label: 'Tinggi / panjang badan', icon: 'ruler', unit: 'cm', stages: ALL, chart: true, fields: [{ k: 'value', label: 'Tinggi', type: 'number', unit: 'cm', step: 0.1, min: 20, max: 230 }] },
  lk: { label: 'Lingkar kepala', icon: 'baby', unit: 'cm', stages: ['bayi', 'balita'], chart: true, fields: [{ k: 'value', label: 'Lingkar kepala', type: 'number', unit: 'cm', step: 0.1, min: 20, max: 60 }] },
  lila: { label: 'Lingkar lengan atas (LiLA)', icon: 'ruler', unit: 'cm', stages: ['promil', 'hamil', 'nifas', 'remaja', 'dewasa', 'balita'], chart: true, fields: [{ k: 'value', label: 'LiLA', type: 'number', unit: 'cm', step: 0.1, min: 8, max: 60 }] },
  td: { label: 'Tekanan darah', icon: 'heart-pulse', unit: 'mmHg', stages: ['promil', 'hamil', 'nifas', 'remaja', 'dewasa', 'lansia'], chart: true, fields: [{ k: 'sys', label: 'Sistolik (atas)', type: 'number', unit: 'mmHg', min: 50, max: 260 }, { k: 'dia', label: 'Diastolik (bawah)', type: 'number', unit: 'mmHg', min: 30, max: 160 }, { k: 'pulse', label: 'Nadi (opsional)', type: 'number', unit: '/mnt', min: 30, max: 220, optional: true }] },
  gula: { label: 'Gula darah', icon: 'droplet', unit: 'mg/dL', stages: ['hamil', 'dewasa', 'lansia', 'remaja'], chart: true, fields: [{ k: 'value', label: 'Kadar gula', type: 'number', unit: 'mg/dL', min: 20, max: 700 }, { k: 'kind', label: 'Jenis', type: 'seg', options: [['sewaktu', 'Sewaktu'], ['puasa', 'Puasa'], ['2jpp', '2 jam setelah makan']] }] },
  hb: { label: 'Hemoglobin (Hb)', icon: 'droplets', unit: 'g/dL', stages: ['promil', 'hamil', 'nifas', 'remaja', 'dewasa', 'lansia', 'balita'], chart: true, fields: [{ k: 'value', label: 'Hb', type: 'number', unit: 'g/dL', step: 0.1, min: 2, max: 22 }] },
  suhu: { label: 'Suhu tubuh', icon: 'thermometer', unit: '°C', stages: ALL, chart: true, fields: [{ k: 'value', label: 'Suhu', type: 'number', unit: '°C', step: 0.1, min: 32, max: 43 }] },
  gerakjanin: { label: 'Gerakan janin (12 jam)', icon: 'footprints', unit: 'gerakan', stages: ['hamil'], chart: true, fields: [{ k: 'count', label: 'Jumlah gerakan dalam 12 jam', type: 'number', unit: 'kali', min: 0, max: 200 }] },
  menyusui: { label: 'Menyusu & popok', icon: 'milk', unit: 'kali', stages: ['bayi', 'nifas'], chart: true, fields: [{ k: 'value', label: 'Menyusu dalam 24 jam', type: 'number', unit: 'kali', min: 0, max: 30 }, { k: 'wet', label: 'Popok basah', type: 'number', unit: 'kali', min: 0, max: 30, optional: true }] },
  haid: { label: 'Haid', icon: 'flower-2', unit: '', stages: ['promil', 'remaja', 'dewasa'], fields: [{ k: 'days', label: 'Lama haid', type: 'number', unit: 'hari', min: 1, max: 15, optional: true }, { k: 'flow', label: 'Banyaknya', type: 'seg', options: [['sedikit', 'Sedikit'], ['sedang', 'Sedang'], ['banyak', 'Banyak']] }], hint: 'Tanggal = hari pertama haid.' },
  mood: { label: 'Suasana hati', icon: 'smile', unit: '/5', stages: ALL.filter((s) => !['bayi', 'balita'].includes(s)), chart: true, fields: [{ k: 'score', label: 'Bagaimana perasaan hari ini?', type: 'scale', options: [[1, 'Sangat buruk'], [2, 'Buruk'], [3, 'Biasa'], [4, 'Baik'], [5, 'Sangat baik']] }, { k: 'note', label: 'Catatan (opsional)', type: 'text', optional: true }] },
  imunisasi: { label: 'Imunisasi', icon: 'syringe', unit: '', stages: ['bayi', 'balita', 'anak', 'remaja', 'hamil', 'dewasa', 'lansia'], fields: [{ k: 'code', label: 'Jenis imunisasi', type: 'select', options: [...R.IMUNISASI.map((x) => [x.code, x.name]), ['TD', 'Td (dewasa/ibu hamil)'], ['HPV', 'HPV'], ['LAIN', 'Lainnya']] }, { k: 'place', label: 'Tempat', type: 'text', optional: true }] },
  kunjungan: { label: 'Kunjungan kesehatan', icon: 'hospital', unit: '', stages: ALL, fields: [{ k: 'code', label: 'Jenis kunjungan', type: 'select', options: KUNJ }, { k: 'place', label: 'Tempat / petugas', type: 'text', optional: true }, { k: 'note', label: 'Hasil / pesan petugas', type: 'textarea', optional: true }] },
  obat: { label: 'Obat & suplemen', icon: 'pill', unit: '', stages: ALL, fields: [{ k: 'name', label: 'Nama', type: 'select', options: [['TTD', 'Tablet tambah darah'], ['FOLAT', 'Asam folat'], ['KALSIUM', 'Kalsium'], ['VITA', 'Vitamin A'], ['OBATCACING', 'Obat cacing'], ['RUTIN', 'Obat rutin (hipertensi/diabetes)'], ['LAIN', 'Lainnya']] }, { k: 'detail', label: 'Keterangan / dosis', type: 'text', optional: true }] },
  keluhan: { label: 'Keluhan / catatan', icon: 'notebook-pen', unit: '', stages: ALL, fields: [{ k: 'text', label: 'Tuliskan keluhan atau catatan', type: 'textarea' }] },
};
export function summarize(type, v = {}) {
  const t = RECORD_TYPES[type]; if (!t) return '';
  const opt = (k) => (t.fields.find((f) => f.k === k)?.options || []).find((o) => String(o[0]) === String(v[k]))?.[1] || v[k] || '';
  switch (type) {
    case 'td': return `${v.sys}/${v.dia} mmHg${v.pulse ? ` · nadi ${v.pulse}` : ''}`;
    case 'gula': return `${v.value} mg/dL (${opt('kind') || 'sewaktu'})`;
    case 'gerakjanin': return `${v.count} gerakan / 12 jam`;
    case 'menyusui': return `${v.value}x menyusu${v.wet ? `, ${v.wet} popok basah` : ''}`;
    case 'haid': return `Hari pertama haid${v.days ? ` · ${v.days} hari` : ''}${v.flow ? ` · ${opt('flow')}` : ''}`;
    case 'mood': return `${opt('score')}${v.note ? ` — ${v.note}` : ''}`;
    case 'imunisasi': case 'kunjungan': return `${opt('code')}${v.place ? ` · ${v.place}` : ''}`;
    case 'obat': return `${opt('name')}${v.detail ? ` · ${v.detail}` : ''}`;
    case 'keluhan': return v.text || '';
    default: return `${v.value} ${t.unit}`;
  }
}
export function chartValue(type, v) {
  if (type === 'td') return [+v.sys, +v.dia];
  if (type === 'gerakjanin') return [+v.count];
  if (type === 'mood') return [+v.score];
  return [+v.value];
}

// ---------------- Skrining ----------------
const YN = [{ label: 'Ya', score: 1 }, { label: 'Tidak', score: 0 }];
const F4 = [{ label: 'Tidak sama sekali', score: 0 }, { label: 'Beberapa hari', score: 1 }, { label: 'Lebih dari separuh hari', score: 2 }, { label: 'Hampir setiap hari', score: 3 }];
const danger = (title, items, okText, redText) => ({
  title, kind: 'tanda-bahaya',
  intro: 'Centang "Ya" bila mengalami tanda berikut saat ini.',
  questions: items.map((q) => ({ q, options: YN, red: true })),
  evaluate: (a) => (a.some((x) => x === 1)
    ? { level: 'merah', label: 'Ada tanda bahaya', advice: redText || 'Segera ke fasilitas kesehatan terdekat atau hubungi 119. Jangan menunggu.' }
    : { level: 'hijau', label: 'Tidak ada tanda bahaya', advice: okText || 'Tetap pantau. Ulangi skrining bila ada keluhan baru.' }),
});

export const SCREENINGS = {
  'bahaya-hamil': { stages: ['hamil'], icon: 'triangle-alert', ...danger('Tanda bahaya kehamilan', [
    'Perdarahan dari jalan lahir', 'Keluar air ketuban sebelum waktunya', 'Gerakan janin berkurang atau tidak terasa (usia ≥ 28 minggu)', 'Sakit kepala hebat, pandangan kabur, atau nyeri ulu hati',
    'Bengkak di wajah, tangan, atau kaki disertai sakit kepala', 'Kejang', 'Demam tinggi', 'Muntah terus-menerus dan tidak bisa makan/minum', 'Sesak napas atau jantung berdebar berlebihan', 'Nyeri perut hebat',
  ]) },
  'bahaya-nifas': { stages: ['nifas'], icon: 'triangle-alert', ...danger('Tanda bahaya masa nifas', [
    'Perdarahan banyak dari jalan lahir (ganti pembalut > 1 kali/jam)', 'Cairan dari jalan lahir berbau busuk', 'Demam lebih dari 2 hari', 'Payudara bengkak, merah, dan sangat nyeri',
    'Sakit kepala hebat, pandangan kabur, atau kejang', 'Bengkak di wajah, tangan, atau kaki', 'Merasa sangat sedih, putus asa, atau ingin menyakiti diri/bayi', 'Nyeri atau panas saat buang air kecil',
  ]) },
  'bahaya-bayi': { stages: ['bayi'], icon: 'triangle-alert', ...danger('Tanda bahaya bayi', [
    'Tidak mau menyusu atau memuntahkan semua', 'Kejang', 'Lemah, bergerak hanya jika dirangsang', 'Napas cepat (≥ 60 kali/menit) atau tarikan dinding dada ke dalam', 'Merintih',
    'Demam (≥ 37,5°C) atau teraba dingin', 'Kulit kuning sampai telapak tangan/kaki', 'Tali pusat kemerahan, bernanah, atau berbau', 'Diare atau muntah terus-menerus', 'Mata bernanah',
  ]) },
  'bahaya-balita': { stages: ['balita', 'anak'], icon: 'triangle-alert', ...danger('Tanda bahaya anak sakit', [
    'Tidak bisa minum atau menyusu', 'Memuntahkan semua makanan/minuman', 'Kejang', 'Tampak sangat lemas atau tidak sadar', 'Napas cepat atau sesak, tarikan dinding dada',
    'Diare disertai darah atau mata cekung', 'Demam lebih dari 2 hari atau demam tinggi', 'Bintik merah di kulit disertai demam',
  ]) },
  'jiwa': {
    stages: ['promil', 'hamil', 'nifas', 'remaja', 'dewasa', 'lansia'], icon: 'brain', title: 'Cek kesehatan jiwa singkat', kind: 'jiwa',
    intro: 'Dalam 2 minggu terakhir, seberapa sering Anda terganggu oleh hal berikut? (berdasarkan PHQ-2 & GAD-2)',
    questions: [
      { q: 'Kurang berminat atau bergairah dalam melakukan apa pun', options: F4 },
      { q: 'Merasa murung, sedih, atau putus asa', options: F4 },
      { q: 'Merasa gugup, cemas, atau tegang', options: F4 },
      { q: 'Tidak mampu menghentikan atau mengendalikan rasa khawatir', options: F4 },
      { q: 'Apakah terlintas pikiran lebih baik mati atau ingin menyakiti diri sendiri?', options: YN, red: true },
    ],
    evaluate: (a) => {
      if (a[4] === 1) return { level: 'merah', label: 'Perlu bantuan segera', advice: 'Anda tidak sendiri. Hubungi layanan 119 ekstensi 8 (SEJIWA), datangi puskesmas/IGD, atau minta orang terdekat menemani Anda sekarang.' };
      const dep = (a[0] || 0) + (a[1] || 0), anx = (a[2] || 0) + (a[3] || 0);
      if (dep >= 3 || anx >= 3) return { level: 'kuning', label: dep >= 3 && anx >= 3 ? 'Indikasi gejala depresi & cemas' : dep >= 3 ? 'Indikasi gejala depresi' : 'Indikasi gejala cemas', advice: 'Disarankan berbicara dengan tenaga kesehatan di puskesmas untuk pemeriksaan lebih lanjut. Ini bukan diagnosis.' };
      return { level: 'hijau', label: 'Tidak ada indikasi', advice: 'Terus jaga tidur, aktivitas, dan hubungan dengan orang terdekat.' };
    },
  },
  'promil': {
    stages: ['promil', 'dewasa'], icon: 'flower-2', title: 'Kesiapan program hamil', kind: 'kesiapan',
    intro: 'Jawab sesuai kondisi Anda dan pasangan.',
    questions: [
      { q: 'Usia ibu 35 tahun atau lebih?', options: YN, key: 'age35' },
      { q: 'Sudah mencoba hamil > 12 bulan (atau > 6 bulan bila usia ≥ 35)?', options: YN, key: 'long', red: true },
      { q: 'Siklus haid sangat tidak teratur (< 21 atau > 35 hari) atau tidak haid?', options: YN, key: 'irreg' },
      { q: 'Sudah rutin minum asam folat minimal 1 bulan?', options: [{ label: 'Ya', score: 0 }, { label: 'Belum', score: 1 }] },
      { q: 'Merokok, atau pasangan merokok?', options: YN },
      { q: 'Ada penyakit kronis (hipertensi, diabetes, tiroid, jantung)?', options: YN, key: 'chronic' },
      { q: 'Pernah keguguran 2 kali atau lebih?', options: YN, key: 'loss' },
      { q: 'Sudah periksa kesehatan pranikah/prakonsepsi (Hb, gula, HIV, sifilis, hepatitis B)?', options: [{ label: 'Ya', score: 0 }, { label: 'Belum', score: 1 }] },
    ],
    evaluate: (a) => {
      if (a[1] === 1 || a[6] === 1 || a[5] === 1) return { level: 'kuning', label: 'Sebaiknya konsultasi', advice: 'Jadwalkan konsultasi dengan dokter/bidan untuk evaluasi kesuburan atau penyakit penyerta sebelum melanjutkan program.' };
      const s = a.reduce((x, y) => x + (y || 0), 0);
      if (s >= 3) return { level: 'kuning', label: 'Ada yang perlu disiapkan', advice: 'Mulai asam folat, berhenti merokok, dan lakukan pemeriksaan prakonsepsi di puskesmas.' };
      return { level: 'hijau', label: 'Siap melangkah', advice: 'Pertahankan pola hidup sehat dan catat siklus haid Anda di Temanii.' };
    },
  },
  'ptm': {
    stages: ['remaja', 'dewasa', 'lansia'], icon: 'heart-pulse', title: 'Risiko penyakit tidak menular', kind: 'risiko',
    intro: 'Faktor risiko hipertensi, diabetes, dan penyakit jantung.',
    questions: [
      { q: 'Merokok atau terpapar asap rokok setiap hari?', options: YN },
      { q: 'Aktivitas fisik kurang dari 30 menit sehari?', options: YN },
      { q: 'Makan sayur dan buah kurang dari 5 porsi sehari?', options: YN },
      { q: 'Sering makan makanan asin, manis, atau berlemak?', options: YN },
      { q: 'Lingkar perut > 90 cm (pria) atau > 80 cm (wanita)?', options: YN },
      { q: 'Ada orang tua/saudara kandung dengan hipertensi, diabetes, atau stroke?', options: YN },
      { q: 'Pernah diberi tahu tekanan darah atau gula darah tinggi?', options: YN },
    ],
    evaluate: (a) => {
      const s = a.reduce((x, y) => x + (y || 0), 0);
      if (s >= 4) return { level: 'kuning', label: 'Risiko tinggi', advice: 'Periksa tekanan darah, gula darah, dan kolesterol di Posbindu/puskesmas. Mulai ubah satu kebiasaan minggu ini.' };
      if (s >= 2) return { level: 'kuning', label: 'Risiko sedang', advice: 'Cek tekanan darah & gula darah setidaknya setahun sekali.' };
      return { level: 'hijau', label: 'Risiko rendah', advice: 'Pertahankan! Tetap cek rutin setahun sekali.' };
    },
  },
  'jatuh': {
    stages: ['lansia'], icon: 'person-standing', title: 'Risiko jatuh lansia', kind: 'risiko',
    intro: 'Tiga pertanyaan kunci risiko jatuh (mengacu STEADI).',
    questions: [
      { q: 'Pernah jatuh dalam 1 tahun terakhir?', options: YN },
      { q: 'Merasa goyah saat berdiri atau berjalan?', options: YN },
      { q: 'Khawatir akan jatuh?', options: YN },
      { q: 'Minum 4 jenis obat atau lebih setiap hari?', options: YN },
    ],
    evaluate: (a) => (a.slice(0, 3).some((x) => x === 1)
      ? { level: 'kuning', label: 'Berisiko jatuh', advice: 'Konsultasikan ke puskesmas untuk pemeriksaan keseimbangan dan obat. Pasang pegangan di kamar mandi, terangi jalan malam hari.' }
      : { level: 'hijau', label: 'Risiko rendah', advice: 'Tetap aktif: jalan kaki dan latihan keseimbangan ringan setiap hari.' }),
  },
  'anemia-remaja': {
    stages: ['remaja'], icon: 'droplets', title: 'Risiko anemia remaja', kind: 'risiko',
    intro: 'Untuk remaja, terutama remaja putri.',
    questions: [
      { q: 'Sering lemas, letih, lesu, atau mudah mengantuk?', options: YN },
      { q: 'Wajah, bibir, atau kelopak mata tampak pucat?', options: YN },
      { q: 'Haid banyak atau lebih dari 7 hari? (remaja putri)', options: YN },
      { q: 'Jarang makan lauk hewani (daging, ikan, telur, hati)?', options: YN },
      { q: 'Tidak rutin minum tablet tambah darah mingguan di sekolah? (remaja putri)', options: YN },
    ],
    evaluate: (a) => {
      const s = a.reduce((x, y) => x + (y || 0), 0);
      if (s >= 3) return { level: 'kuning', label: 'Berisiko anemia', advice: 'Periksa kadar Hb di puskesmas/UKS. Minum TTD 1 tablet/minggu dan perbanyak lauk hewani.' };
      return { level: 'hijau', label: 'Risiko rendah', advice: 'Terus makan bergizi seimbang dan minum TTD sesuai program sekolah.' };
    },
  },
  'tbc': {
    stages: ['anak', 'remaja', 'dewasa', 'lansia', 'hamil', 'nifas', 'promil', 'balita'], icon: 'activity', title: 'Gejala TBC', kind: 'risiko',
    intro: 'Skrining gejala tuberkulosis (TBC). Pemeriksaan dan pengobatan TBC gratis di puskesmas.',
    questions: [
      { q: 'Batuk terus-menerus selama 2 minggu atau lebih?', options: YN, key: 'batuk' },
      { q: 'Batuk berdahak bercampur darah?', options: YN, key: 'darah' },
      { q: 'Demam tidak terlalu tinggi lebih dari 2 minggu?', options: YN },
      { q: 'Berkeringat malam tanpa beraktivitas?', options: YN },
      { q: 'Berat badan turun atau nafsu makan berkurang tanpa sebab jelas?', options: YN },
      { q: 'Tinggal serumah atau sering kontak dengan penderita TBC?', options: YN, key: 'kontak' },
    ],
    evaluate: (a) => {
      const n = a.reduce((x, y) => x + (y || 0), 0);
      if (a[1] === 1) return { level: 'merah', label: 'Batuk darah', advice: 'Segera periksa ke puskesmas atau rumah sakit hari ini. Gunakan masker dan tutup mulut saat batuk.' };
      if (a[0] === 1 || n >= 2 || a[5] === 1) return { level: 'kuning', label: 'Terduga TBC', advice: 'Periksakan dahak ke puskesmas (gratis). Gunakan masker, buka jendela rumah agar udara mengalir, dan ajak keluarga yang kontak untuk diperiksa juga.' };
      return { level: 'hijau', label: 'Tidak ada gejala TBC', advice: 'Tetap jaga ventilasi rumah dan periksa bila muncul batuk lebih dari 2 minggu.' };
    },
  },
  'perkembangan': {
    stages: ['bayi', 'balita'], icon: 'footprints', title: 'Tanda waspada tumbuh kembang', kind: 'tumbuh-kembang',
    intro: 'Pertanyaan menyesuaikan usia anak. Jawab sesuai kemampuan anak saat ini.',
    questions: [
      { q: 'Usia 2 bulan ke atas: belum tersenyum saat diajak bicara?', options: YN, when: (mo) => mo >= 2 },
      { q: 'Usia 4 bulan ke atas: belum bisa mengangkat kepala saat tengkurap?', options: YN, when: (mo) => mo >= 4 },
      { q: 'Usia 4 bulan ke atas: tidak menoleh ke arah suara?', options: YN, when: (mo) => mo >= 4 },
      { q: 'Usia 6 bulan ke atas: belum bisa berguling atau meraih mainan?', options: YN, when: (mo) => mo >= 6 },
      { q: 'Usia 9 bulan ke atas: belum bisa duduk sendiri atau belum mengoceh "ba-ba", "ma-ma"?', options: YN, when: (mo) => mo >= 9 },
      { q: 'Usia 12 bulan ke atas: belum bisa berdiri berpegangan, tidak menunjuk, atau tidak menoleh saat dipanggil namanya?', options: YN, when: (mo) => mo >= 12 },
      { q: 'Usia 18 bulan ke atas: belum bisa berjalan atau belum mengucapkan kata yang bermakna?', options: YN, when: (mo) => mo >= 18 },
      { q: 'Usia 24 bulan ke atas: belum bisa merangkai 2 kata (mis. "mau minum")?', options: YN, when: (mo) => mo >= 24 },
      { q: 'Usia 36 bulan ke atas: bicara sulit dipahami orang lain atau belum bisa bermain bersama anak lain?', options: YN, when: (mo) => mo >= 36 },
      { q: 'Anak kehilangan kemampuan yang sebelumnya sudah bisa (bicara, berjalan, bermain)?', options: YN, red: true },
    ],
    evaluate: (a, qs) => {
      const regress = qs && qs[qs.length - 1]?.red && a[a.length - 1] === 1;
      if (regress) return { level: 'merah', label: 'Kemunduran kemampuan', advice: 'Kehilangan kemampuan yang sudah dimiliki perlu diperiksa segera oleh dokter atau puskesmas.' };
      if (a.some((x) => x === 1)) return { level: 'kuning', label: 'Ada tanda waspada', advice: 'Bawa anak ke posyandu atau puskesmas untuk pemeriksaan perkembangan (KPSP/SDIDTK). Deteksi dan stimulasi sejak dini memberi hasil terbaik.' };
      return { level: 'hijau', label: 'Sesuai usia', advice: 'Terus ajak bicara, bermain, dan membaca bersama setiap hari. Ulangi cek setiap 3 bulan.' };
    },
  },
  'p4k': {
    stages: ['hamil'], icon: 'list-checks', title: 'Kesiapan persalinan (P4K)', kind: 'kesiapan',
    intro: 'Program Perencanaan Persalinan dan Pencegahan Komplikasi. Sebaiknya lengkap sebelum usia kehamilan 36 minggu.',
    questions: [
      { q: 'Sudah tahu perkiraan tanggal lahir (HPL)?', options: [{ label: 'Sudah', score: 0 }, { label: 'Belum', score: 1 }] },
      { q: 'Sudah memilih fasilitas kesehatan tempat bersalin?', options: [{ label: 'Sudah', score: 0 }, { label: 'Belum', score: 1 }] },
      { q: 'Sudah ada pendamping saat persalinan?', options: [{ label: 'Sudah', score: 0 }, { label: 'Belum', score: 1 }] },
      { q: 'Kendaraan untuk ke tempat bersalin sudah disiapkan?', options: [{ label: 'Sudah', score: 0 }, { label: 'Belum', score: 1 }] },
      { q: 'Sudah ada calon pendonor darah dari keluarga atau tetangga?', options: [{ label: 'Sudah', score: 0 }, { label: 'Belum', score: 1 }] },
      { q: 'Biaya persalinan atau kartu JKN/BPJS sudah siap?', options: [{ label: 'Sudah', score: 0 }, { label: 'Belum', score: 1 }] },
      { q: 'Tas persalinan (pakaian ibu & bayi, Buku KIA, KTP) sudah disiapkan?', options: [{ label: 'Sudah', score: 0 }, { label: 'Belum', score: 1 }] },
      { q: 'Sudah tahu tanda-tanda persalinan dan tanda bahaya?', options: [{ label: 'Sudah', score: 0 }, { label: 'Belum', score: 1 }] },
    ],
    evaluate: (a) => {
      const n = a.reduce((x, y) => x + (y || 0), 0);
      if (n === 0) return { level: 'hijau', label: 'Persiapan lengkap', advice: 'Hebat! Tempel stiker P4K di depan rumah dan simpan nomor bidan desa.' };
      return { level: 'kuning', label: `${n} hal belum siap`, advice: 'Diskusikan dengan suami, keluarga, dan bidan desa untuk melengkapinya sebelum usia kehamilan 36 minggu.' };
    },
  },
};


// ---------------- Panduan singkat (fase tanpa modul interaktif) ----------------
export const GUIDES = [
  { id: 'anak-gizi', stage: 'anak', title: 'Gizi & bekal anak sekolah', body: [
    ['Isi Piringku', 'Setengah piring sayur dan buah, setengah lagi makanan pokok dan lauk. Utamakan lauk hewani seperti telur dan ikan.'],
    ['Sarapan', 'Sarapan sebelum sekolah membantu konsentrasi. Bila sempit, bekali roti isi telur atau buah.'],
    ['Batasi jajanan', 'Kurangi minuman manis kemasan dan jajanan tinggi garam. Ajak anak membaca label gizi.'],
    ['Pantau pertumbuhan', 'Timbang dan ukur tinggi anak minimal 2 kali setahun lewat UKS atau puskesmas, lalu catat di Temanii.'],
  ] },
  { id: 'anak-bias', stage: 'anak', title: 'Imunisasi anak sekolah (BIAS)', body: [
    ['Jadwal umum', 'Kelas 1 SD: campak-rubela (MR) dan DT. Kelas 2 dan 5 SD: Td. Anak perempuan kelas 5–6 SD: HPV untuk mencegah kanker serviks.'],
    ['Catat setiap dosis', 'Simpan bukti imunisasi di Temanii agar tidak terlewat bila anak pindah sekolah.'],
  ] },
  { id: 'remaja-pubertas', stage: 'remaja', title: 'Pubertas & kesehatan reproduksi', body: [
    ['Perubahan wajar', 'Pertumbuhan cepat, jerawat, haid pertama, dan perubahan suara adalah bagian normal pubertas.'],
    ['Haid sehat', 'Catat haid untuk mengenali pola. Haid > 7 hari atau sangat banyak sebaiknya diperiksakan.'],
    ['Tablet tambah darah', 'Remaja putri dianjurkan minum 1 tablet tambah darah setiap minggu untuk mencegah anemia.'],
    ['Tempat bertanya', 'Puskesmas dengan layanan PKPR (Pelayanan Kesehatan Peduli Remaja) siap mendengar tanpa menghakimi.'],
  ] },
  { id: 'remaja-mental', stage: 'remaja', title: 'Jaga kesehatan mental remaja', body: [
    ['Kenali tanda', 'Sedih berkepanjangan, menarik diri, perubahan pola tidur dan makan perlu diperhatikan.'],
    ['Bicara', 'Ceritakan pada orang yang dipercaya: orang tua, guru BK, atau tenaga kesehatan.'],
    ['Butuh bantuan segera?', 'Hubungi 119 ekstensi 8 (SEJIWA) atau datang ke puskesmas/IGD.'],
  ] },
  { id: 'dewasa-cerdik', stage: 'dewasa', title: 'CERDIK: cegah penyakit tidak menular', body: [
    ['C — Cek kesehatan rutin', 'Tekanan darah, gula darah, dan kolesterol minimal setahun sekali mulai usia 15 tahun.'],
    ['E — Enyahkan asap rokok', 'Berhenti merokok menurunkan risiko jantung dan stroke sejak tahun pertama.'],
    ['R — Rajin aktivitas fisik', 'Minimal 150 menit per minggu, misalnya jalan cepat 30 menit, 5 hari seminggu.'],
    ['D — Diet seimbang', 'Batasi gula 4 sendok makan, garam 1 sendok teh, dan lemak 5 sendok makan per hari.'],
    ['I — Istirahat cukup', 'Tidur 7–8 jam per malam.'],
    ['K — Kelola stres', 'Luangkan waktu untuk hal yang menenangkan dan bicarakan beban dengan orang terdekat.'],
  ] },
  { id: 'lansia-ht', stage: 'lansia', title: 'Mengelola tekanan darah tinggi', body: [
    ['Cek rutin', 'Ukur tekanan darah minimal sebulan sekali di posyandu lansia, catat hasilnya di Temanii.'],
    ['Minum obat teratur', 'Jangan berhenti minum obat hipertensi meski merasa sehat, kecuali atas saran dokter.'],
    ['Kurangi garam', 'Hindari ikan asin, mi instan, dan makanan olahan. Gunakan bumbu rempah sebagai pengganti.'],
    ['Waspada', 'Segera ke faskes bila sakit kepala hebat, nyeri dada, wajah mencong, atau lengan lemah mendadak.'],
  ] },
  { id: 'lansia-gizi', stage: 'lansia', title: 'Gizi & aktivitas lansia', body: [
    ['Protein cukup', 'Lauk seperti ikan, telur, tahu, dan tempe membantu menjaga otot agar tidak mudah jatuh.'],
    ['Minum cukup', 'Lansia sering tidak merasa haus. Minum sedikit-sedikit tapi sering, sekitar 6–8 gelas per hari.'],
    ['Bergerak setiap hari', 'Jalan kaki, senam lansia, dan latihan keseimbangan seperti berdiri satu kaki sambil berpegangan.'],
    ['Otak tetap aktif', 'Membaca, mengaji, bermain dengan cucu, dan bersosialisasi membantu menjaga daya ingat.'],
  ] },
  { id: 'lansia-jatuh', stage: 'lansia', title: 'Rumah aman dari jatuh', body: [
    ['Penerangan', 'Pasang lampu di jalur kamar tidur ke kamar mandi.'],
    ['Lantai', 'Singkirkan keset licin dan kabel yang melintang. Pakai alas kaki anti-selip.'],
    ['Pegangan', 'Pasang pegangan di kamar mandi dan dekat kloset.'],
    ['Periksa mata', 'Periksakan penglihatan setahun sekali.'],
  ] },
];

// Aksi cepat per fase untuk beranda
export const QUICK = {
  promil: [['haid', 'Catat haid', 'flower-2'], ['tool:subur', 'Masa subur', 'calendar'], ['scr:promil', 'Cek kesiapan', 'clipboard-check'], ['tool:imt', 'Cek IMT', 'gauge']],
  hamil: [['gerakjanin', 'Gerak janin', 'footprints'], ['td', 'Tensi', 'heart-pulse'], ['scr:bahaya-hamil', 'Tanda bahaya', 'triangle-alert'], ['berat', 'Berat', 'scale']],
  nifas: [['scr:bahaya-nifas', 'Tanda bahaya', 'triangle-alert'], ['td', 'Tensi', 'heart-pulse'], ['scr:jiwa', 'Cek perasaan', 'brain'], ['kunjungan', 'Kunjungan', 'hospital']],
  bayi: [['berat', 'Timbang', 'scale'], ['imunisasi', 'Imunisasi', 'syringe'], ['menyusui', 'Menyusu', 'milk'], ['scr:bahaya-bayi', 'Tanda bahaya', 'triangle-alert']],
  balita: [['berat', 'Timbang', 'scale'], ['tinggi', 'Tinggi', 'ruler'], ['imunisasi', 'Imunisasi', 'syringe'], ['scr:bahaya-balita', 'Anak sakit?', 'triangle-alert']],
  anak: [['berat', 'Berat', 'scale'], ['tinggi', 'Tinggi', 'ruler'], ['imunisasi', 'Imunisasi', 'syringe'], ['scr:bahaya-balita', 'Anak sakit?', 'triangle-alert']],
  remaja: [['haid', 'Catat haid', 'flower-2'], ['scr:anemia-remaja', 'Cek anemia', 'droplets'], ['scr:jiwa', 'Cek perasaan', 'brain'], ['tool:imt', 'Cek IMT', 'gauge']],
  dewasa: [['td', 'Tensi', 'heart-pulse'], ['gula', 'Gula darah', 'droplet'], ['scr:ptm', 'Risiko PTM', 'activity'], ['tool:imt', 'Cek IMT', 'gauge']],
  lansia: [['td', 'Tensi', 'heart-pulse'], ['gula', 'Gula darah', 'droplet'], ['scr:jatuh', 'Risiko jatuh', 'person-standing'], ['obat', 'Obat', 'pill']],
};
