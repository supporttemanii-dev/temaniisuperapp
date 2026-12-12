// =========================================================
// Konfigurasi Temanii
// API_URL: isi dengan URL Web App Apps Script (…/exec) setelah deploy.
// Kosongkan untuk "mode lokal/demo" (semua data di perangkat).
// URL juga bisa diubah dari Profil → Pengaturan server tanpa mengedit kode.
// =========================================================
export const CONFIG = {
  APP_NAME: 'Temanii',
  VERSION: '2.0.0',
  API_URL: '', // contoh: 'https://script.google.com/macros/s/AKfy.../exec'
  LOGO: 'https://res.cloudinary.com/dy88aqfgy/image/upload/v1778732761/Logo_Tanpa_Tagline_transparan_up_rw20vg.png',
  HERO_IMG: 'https://res.cloudinary.com/dy88aqfgy/image/upload/v1778733157/ChatGPT_Image_May_14_2026_12_31_47_PM_1_zcfzmf.png',
  ACADEMY_URL: 'https://temanii.myr.id',
  SUPPORT_WA: '', // nomor WhatsApp admin, format 62812xxxx
  SYNC_INTERVAL_MS: 5 * 60 * 1000,
  EMERGENCY: [
    { label: 'Ambulans / Gawat darurat', number: '119' },
    { label: 'Layanan kesehatan jiwa (SEJIWA)', number: '119', note: 'tekan ekstensi 8' },
    { label: 'Polisi', number: '110' },
  ],
};
