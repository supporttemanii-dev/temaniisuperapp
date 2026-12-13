// Teman AI — asisten kesehatan keluarga.
// Dengan server: pertanyaan + ringkasan PHR (bila diizinkan) dikirim ke Apps Script,
// yang meneruskannya ke model AI (Gemini) dengan instruksi keamanan klinis.
// Tanpa server: mode lokal berbasis aturan (deteksi tanda bahaya + jawaban dasar).
import { db } from './db.js';
import { call, hasServer, isOnline } from './api.js';
import { RECORD_TYPES, summarize } from './content.js';
import { ageLabel } from './util.js';
const R = window.TemaniiRules;

const RED = [
  [/(pendarahan|perdarahan|darah (banyak|segar|terus))/i, 'perdarahan'],
  [/kejang|step\b/i, 'kejang'],
  [/(sesak|susah napas|sulit bernapas|napas cepat)/i, 'sesak napas'],
  [/(pingsan|tidak sadar|tak sadarkan)/i, 'penurunan kesadaran'],
  [/ketuban (pecah|rembes|keluar)/i, 'ketuban pecah'],
  [/(gerak(an)? janin|bayi dalam perut|dedek).{0,25}(berkurang|tidak (bergerak|terasa)|diam)/i, 'gerakan janin berkurang'],
  [/(bunuh diri|ingin mati|mengakhiri hidup|menyakiti diri|melukai diri)/i, 'pikiran menyakiti diri'],
  [/(nyeri dada|dada (sakit|tertekan))/i, 'nyeri dada'],
  [/(wajah (mencong|miring)|bicara pelo|lumpuh sebelah|tangan lemah sebelah)/i, 'tanda stroke'],
  [/(tidak mau (menyusu|minum)).{0,20}(bayi|anak)?|bayi.{0,20}tidak mau (menyusu|minum)/i, 'bayi tidak mau menyusu'],
  [/(sakit kepala (hebat|berat)).{0,30}(pandangan|kabur|hamil)?|pandangan kabur/i, 'sakit kepala hebat/pandangan kabur'],
  [/keracunan|tertelan (obat|racun|cairan)/i, 'keracunan'],
];

export function detectRedFlag(text) { for (const [re, label] of RED) if (re.test(text)) return label; return null; }

export function urgentReply(label) {
  if (label === 'pikiran menyakiti diri') {
    return 'Terima kasih sudah bercerita. Perasaan seberat ini perlu ditemani, dan Anda tidak sendiri.\n\nSaat ini juga, mohon hubungi layanan 119 ekstensi 8 (SEJIWA) atau datang ke IGD/puskesmas terdekat. Bila bisa, minta orang yang Anda percaya untuk menemani sekarang.\n\nSaya tetap di sini bila Anda ingin bercerita.';
  }
  return `Yang Anda sampaikan (${label}) bisa menjadi tanda bahaya.\n\nSegera ke fasilitas kesehatan terdekat atau hubungi 119. Jangan menunggu gejala memburuk. Bila memungkinkan, minta keluarga mengantar dan bawa Buku KIA/catatan Temanii.`;
}

// Ringkasan konteks anggota (dikirim ke AI hanya bila pengguna mengizinkan)
export function memberContext(m) {
  if (!m) return null;
  const st = R.stageOf(m);
  const recs = db.records(m.id);
  const latest = {};
  ['berat', 'tinggi', 'td', 'gula', 'hb', 'lila', 'suhu', 'gerakjanin', 'mood'].forEach((t) => {
    const r = recs.find((x) => x.type === t); if (r) latest[RECORD_TYPES[t].label] = `${summarize(t, r.values)} (${r.date})`;
  });
  const p = st === 'hamil' ? R.pregnancy(m.hpht) : null;
  return {
    nama_panggilan: m.name?.split(' ')[0], fase: R.stage(st).long, jenis_kelamin: m.sex === 'P' ? 'perempuan' : 'laki-laki', usia: m.dob ? ageLabel(m.dob) : 'tidak diisi',
    kehamilan: p ? `minggu ke-${p.week}, trimester ${p.trimester}, HPL ${p.edd}` : undefined,
    kondisi: m.conditions || undefined, alergi: m.allergies || undefined,
    pengukuran_terakhir: latest,
    peringatan: R.flagsFor(m, recs, db.screenings(m.id)).map((f) => f.reason),
  };
}

export async function ask(member, question) {
  const red = detectRedFlag(question);
  const s = db.get();
  if (hasServer() && s.session?.mode === 'server') {
    if (!isOnline()) {
      if (red) return { text: urgentReply(red), urgent: true, source: 'lokal' };
      return { text: localAnswer(member, question, '\n\n(Anda sedang offline. Jawaban lengkap Teman AI tersedia saat tersambung internet.)'), urgent: false, source: 'lokal' };
    }
    const history = db.chat(member?.id).filter((m) => m.source !== 'error').slice(-8).map((m) => ({ role: m.role, text: m.text }));
    // ringkasan catatan hanya dikirim bila diizinkan dan anggota tidak sedang terkunci
    const ctx = s.settings.consentAI && member && db.canSee(member.id) ? memberContext(member) : (member ? { fase: R.stage(R.stageOf(member)).long } : null);
    const res = await call('ai.chat', { question, history, context: ctx, memberId: member?.id, redFlag: red }, { timeout: 60000, quiet: true });
    return { text: res.text, urgent: !!(res.urgent || red), source: 'ai' };
  }
  if (red) return { text: urgentReply(red), urgent: true, source: 'lokal' };
  return { text: localAnswer(member, question), urgent: false, source: 'lokal' };
}

const KB = [
  [/imunisasi|vaksin/i, 'Jadwal imunisasi anak Anda bisa dilihat di halaman anggota keluarga → Jadwal. Imunisasi rutin tersedia gratis di posyandu dan puskesmas.\n\nDemam ringan setelah imunisasi itu wajar. Kompres hangat dan susui lebih sering. Ke faskes bila demam tinggi atau bayi kejang.'],
  [/demam|panas/i, 'Untuk demam: cukupi cairan (ASI/air), pakaikan baju tipis, dan kompres air hangat. Ukur suhu dan catat di Temanii.\n\nSegera ke faskes bila: bayi < 2 bulan dengan suhu ≥ 37,5°C, demam > 2 hari, demam ≥ 39°C, anak tampak sangat lemas, kejang, atau muncul bintik merah.'],
  [/mual|muntah|morning sickness/i, 'Mual di awal kehamilan umum terjadi. Coba makan porsi kecil tapi sering, hindari perut kosong, dan minum sedikit-sedikit. Jahe hangat dan biskuit kering di pagi hari bisa membantu.\n\nPeriksakan bila muntah terus-menerus hingga tidak bisa makan/minum, atau air seni sangat sedikit.\n\nModul terkait: Trimester 1 → "Mual, Muntah & Keluhan Trimester Pertama".'],
  [/subur|ovulasi|cepat hamil|promil/i, 'Masa subur biasanya 5 hari sebelum hingga 1 hari setelah ovulasi, dan ovulasi terjadi sekitar 14 hari sebelum haid berikutnya. Catat haid Anda di Temanii, lalu buka Alat → Masa subur untuk perkiraannya.\n\nKonsultasikan ke dokter bila sudah mencoba > 12 bulan (atau > 6 bulan bila usia ≥ 35 tahun).'],
  [/mpasi|makan bayi|6 bulan/i, 'MPASI dimulai saat bayi berusia 6 bulan, sambil tetap menyusu. Utamakan makanan kaya zat besi seperti hati ayam, daging, telur, dan ikan, dengan tekstur yang naik bertahap.\n\nIkuti sinyal lapar dan kenyang bayi, dan jangan memaksa. Modul terkait: Bayi 6–12 bulan & MPASI.'],
  [/\basi\b|menyusu|payudara|puting/i, 'Tanda ASI cukup: bayi menyusu 8–12 kali sehari, popok basah ≥ 6 kali sehari setelah hari ke-5, dan berat badan naik sesuai jadwal timbang.\n\nPelekatan yang baik (mulut terbuka lebar, dagu menempel payudara) mencegah puting lecet. Modul terkait: Menyusui & ASI eksklusif.'],
  [/tensi|tekanan darah|hipertensi|darah tinggi/i, 'Tekanan darah normal di bawah 130/85 mmHg. Angka ≥ 140/90 termasuk tinggi. Pada ibu hamil, angka itu perlu segera diperiksakan ke bidan/dokter.\n\nKurangi garam, aktif bergerak, minum obat teratur bila sudah diresepkan, dan catat hasil tensi di Temanii agar tren terlihat.'],
  [/gula|diabetes|kencing manis/i, 'Gula darah sewaktu ≥ 200 mg/dL atau puasa ≥ 126 mg/dL perlu diperiksakan lebih lanjut. Batasi minuman manis dan nasi berlebih, perbanyak sayur, dan bergerak 30 menit sehari.'],
  [/anemia|kurang darah|\bhb\b|tablet tambah darah|\bttd\b/i, 'Anemia membuat mudah lelah dan pucat. Ibu hamil dianjurkan minum tablet tambah darah setiap hari selama kehamilan (minimal 90 tablet), dan remaja putri 1 tablet setiap minggu.\n\nMinum TTD bersama buah berisi vitamin C, jangan bersama teh atau kopi.'],
  [/tantrum|marah|rewel/i, 'Tantrum wajar di usia 1–3 tahun karena anak belum bisa mengungkapkan emosi dengan kata-kata. Tetap tenang, pastikan anak aman, beri nama perasaannya ("Kamu kesal ya"), lalu peluk setelah reda.\n\nModul terkait: Anak 1–3 tahun → "Perilaku Toddler".'],
  [/stunting|pendek|tinggi badan/i, 'Stunting dicegah sejak 1000 hari pertama kehidupan: gizi ibu hamil, ASI eksklusif 6 bulan, MPASI kaya protein hewani, imunisasi lengkap, dan sanitasi bersih.\n\nTimbang dan ukur anak setiap bulan di posyandu, lalu catat di Temanii agar petugas bisa memantau.'],
  [/jatuh|lansia|lupa|pikun/i, 'Untuk lansia: tetap aktif bergerak, latihan keseimbangan, pastikan rumah terang dan lantai tidak licin, serta periksa tekanan darah setiap bulan di posyandu lansia.\n\nCoba skrining "Risiko jatuh lansia" di menu Skrining.'],
];
function localAnswer(m, q, suffix = '\n\n— Jawaban dasar Temanii (mode uji tanpa server).') {
  for (const [re, a] of KB) if (re.test(q)) return a + suffix;
  const st = m ? R.stage(R.stageOf(m)).long.toLowerCase() : 'keluarga';
  return `Saya belum bisa menjawab pertanyaan itu dalam mode lokal. Untuk fase ${st}, Anda bisa mencoba:\n• Menu Belajar untuk modul sesuai fase\n• Menu Skrining untuk cek tanda bahaya\n• Konsultasi langsung ke bidan atau puskesmas terdekat${suffix}`;
}

export function suggestions(m) {
  const st = m ? R.stageOf(m) : 'dewasa';
  const S = {
    promil: ['Kapan masa subur saya?', 'Makanan apa yang baik untuk promil?', 'Kapan perlu periksa ke dokter kandungan?'],
    hamil: ['Apa saja tanda bahaya kehamilan?', 'Bagaimana mengatasi mual?', 'Berapa kali harus periksa hamil?'],
    nifas: ['Berapa lama darah nifas keluar?', 'Bagaimana tahu ASI saya cukup?', 'Saya sering sedih setelah melahirkan, normalkah?'],
    bayi: ['Kapan imunisasi berikutnya?', 'Bayi saya demam setelah imunisasi', 'Bagaimana memulai MPASI?'],
    balita: ['Anak saya susah makan', 'Cara menghadapi tantrum', 'Bagaimana mencegah stunting?'],
    anak: ['Bekal sehat untuk anak sekolah', 'Imunisasi apa saja di sekolah?', 'Anak sering batuk pilek'],
    remaja: ['Haid tidak teratur, normalkah?', 'Kenapa harus minum tablet tambah darah?', 'Sering merasa cemas'],
    dewasa: ['Berapa tekanan darah normal?', 'Cara menurunkan risiko diabetes', 'Tips tidur lebih nyenyak'],
    lansia: ['Cara mencegah jatuh di rumah', 'Makanan untuk darah tinggi', 'Sering lupa, perlu periksa?'],
  };
  return S[st] || S.dewasa;
}
