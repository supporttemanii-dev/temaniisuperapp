// =========================================================
// Konfigurasi Temanii
//
// SERVER_URL: tempel URL Web App Apps Script Anda (berakhiran /exec).
//   Contoh: 'https://script.google.com/macros/s/AKfycb.../exec'
//   Alamat ini TIDAK pernah ditampilkan di layar aplikasi.
//
// SERVER_KEY (opsional): bentuk tersandi dari URL yang sama
//   (dibuat dengan tools/encode-url.html) bila Anda tidak ingin URL
//   terbaca langsung di berkas ini. Isi SALAH SATU saja.
//
// Kosongkan keduanya untuk mode uji/demo lokal (data hanya di perangkat).
// Keamanan data dijaga oleh token, PIN, dan aturan akses di Apps Script.
// =========================================================
export const CONFIG = {
  APP_NAME: 'Temanii',
  VERSION: '4.0.0',
  SERVER_URL: 'https://script.google.com/macros/s/AKfycbypCBOkqRuJgmQI11Pl8x6eN2b3yL1MqempkUlAa44FQy2zsfROl5HSo9vCLL0jnwDo/exec',
  SERVER_KEY: '==gCMYBBCpAMecABRFSK38BUBITJQhhJ7ggEXcVD48iWVxAJYwjAewACUkDWlchUPclOM8lFZFQNFhFI/wgCvEwOYUgLvYCBQsQDYsgL1YkGBJhAXcBCEEEDCYgWMUQCOIgAa1RGHMhDWslRT1REZEBH',
  LOCK_AFTER_MIN: 5, // kunci aplikasi (minta PIN) setelah tidak aktif sekian menit
  MEMBER_UNLOCK_MIN: 10, // rekam kesehatan anggota yang dikunci tetap terbuka sekian menit
  HERO_IMG: 'https://res.cloudinary.com/dy88aqfgy/image/upload/v1778733157/ChatGPT_Image_May_14_2026_12_31_47_PM_1_zcfzmf.png',
  SYNC_INTERVAL_MS: 5 * 60 * 1000,
  EMERGENCY: [
    { label: 'Ambulans / gawat darurat', number: '119' },
    { label: 'Layanan kesehatan jiwa (SEJIWA)', number: '119', note: 'tekan ekstensi 8' },
    { label: 'Polisi', number: '110' },
  ],
};

const SALT = 'temanii';
const okUrl = (u) => /^https:\/\/script\.google(usercontent)?\.com\/.+/.test(u) || /^http:\/\/localhost(:\d+)?\//.test(u);
export function serverUrl() {
  const plain = String(CONFIG.SERVER_URL || '').trim();
  if (plain) return okUrl(plain) ? plain : '';
  const k = CONFIG.SERVER_KEY;
  if (!k) return '';
  try {
    const raw = atob(k.split('').reverse().join(''));
    let out = '';
    for (let i = 0; i < raw.length; i++) out += String.fromCharCode(raw.charCodeAt(i) ^ SALT.charCodeAt(i % SALT.length));
    return okUrl(out) ? out : '';
  } catch (e) { return ''; }
}
export function serverConfigError() {
  const plain = String(CONFIG.SERVER_URL || '').trim();
  if (plain && !okUrl(plain)) return 'Alamat SERVER_URL di config.js tidak valid. Gunakan URL Web App yang berakhiran /exec dari script.google.com.';
  if (plain && /\/dev\/?$/.test(plain)) return 'SERVER_URL memakai alamat /dev (hanya untuk pemilik skrip). Gunakan URL /exec dari Terapkan → Kelola deployment.';
  return '';
}
