// =========================================================
// Konfigurasi Temanii
// Alamat server (Web App Apps Script) TIDAK ditampilkan di aplikasi.
// Simpan dalam bentuk tersandi di SERVER_KEY:
//   node tools/encode-url.js "https://script.google.com/macros/s/AKfy.../exec"
// lalu tempel hasilnya ke SERVER_KEY di bawah.
// Catatan: penyandian ini menyembunyikan alamat dari tampilan & pencarian teks
// biasa, bukan enkripsi. Keamanan data tetap dijaga oleh token & aturan akses
// di Apps Script (lihat backend/Code.gs).
// Kosongkan SERVER_KEY untuk mode lokal/demo.
// =========================================================
export const CONFIG = {
  APP_NAME: 'Temanii',
  VERSION: '3.0.0',
  SERVER_KEY: 'https://script.google.com/macros/s/AKfycbypCBOkqRuJgmQI11Pl8x6eN2b3yL1MqempkUlAa44FQy2zsfROl5HSo9vCLL0jnwDo/exec',
  HERO_IMG: 'https://res.cloudinary.com/dy88aqfgy/image/upload/v1778733157/ChatGPT_Image_May_14_2026_12_31_47_PM_1_zcfzmf.png',
  SYNC_INTERVAL_MS: 5 * 60 * 1000,
  EMERGENCY: [
    { label: 'Ambulans / gawat darurat', number: '119' },
    { label: 'Layanan kesehatan jiwa (SEJIWA)', number: '119', note: 'tekan ekstensi 8' },
    { label: 'Polisi', number: '110' },
  ],
};

const SALT = 'temanii';
export function serverUrl() {
  const k = CONFIG.SERVER_KEY;
  if (!k) return '';
  try {
    const raw = atob(k.split('').reverse().join(''));
    let out = '';
    for (let i = 0; i < raw.length; i++) out += String.fromCharCode(raw.charCodeAt(i) ^ SALT.charCodeAt(i % SALT.length));
    return /^https:\/\//.test(out) ? out : '';
  } catch (e) { return ''; }
}
