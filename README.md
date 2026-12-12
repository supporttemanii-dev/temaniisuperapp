# Temanii v2 — Pendamping kesehatan keluarga sepanjang hayat

PWA (Progressive Web App) mobile-first untuk keluarga Indonesia: **promil → hamil → nifas → bayi → balita → anak → remaja → dewasa → lansia**.
Setiap anggota keluarga punya **catatan kesehatan pribadi (PHR)**, dan kader/bidan di wilayahnya bisa memantau keluarga yang mengizinkan.

## Fitur utama

| Untuk keluarga | Untuk kader & tenaga kesehatan |
|---|---|
| Profil keluarga multi-anggota, fase hidup otomatis | Dashboard wilayah (desa / puskesmas / kabupaten) |
| Jalur hidup keluarga di beranda | KPI: keluarga, ibu hamil, bayi-balita, lansia, risiko |
| Catatan: berat, tinggi, LK, LiLA, tensi, gula, Hb, suhu, gerak janin, menyusu, haid, mood, imunisasi, kunjungan, obat | Daftar prioritas merah/kuning dan jadwal terlambat |
| Klasifikasi otomatis + peringatan (preeklamsia, anemia, KEK, BB tidak naik 2T, dll.) | Cakupan: balita ditimbang, ibu hamil periksa |
| Jadwal ANC 6x, KF, KN, imunisasi (KMK 1098/2024), timbang, Posbindu | Catat kunjungan/pengukuran langsung ke PHR warga |
| 8 skrining: tanda bahaya hamil/nifas/bayi/balita, PHQ-2/GAD-2, promil, PTM, risiko jatuh, anemia remaja | Ringkasan AI per warga untuk persiapan kunjungan |
| Teman AI (Gemini) dengan deteksi tanda bahaya | Ekspor CSV, log audit setiap akses data |
| 73 modul belajar interaktif (modul asli Anda) + progres | Verifikasi akun oleh admin puskesmas/Dinkes |
| Alat: HPL, masa subur, IMT, usia anak | |
| Kartu kesehatan siap cetak/PDF, unduh & pulihkan data | |
| Offline-first: tetap jalan tanpa sinyal, sinkron otomatis | |

## Struktur

```
index.html              kerangka aplikasi (SPA)
manifest.webmanifest    metadata PWA (ikon, warna, shortcut)
sw.js                   service worker: cache offline
assets/css/app.css      desain (Plus Jakarta Sans, token warna fase hidup)
assets/js/
  config.js             ← ISI API_URL setelah backend di-deploy
  rules.js              aturan klinis bersama (juga dipakai backend)
  content.js            jenis catatan, skrining, panduan singkat
  courses.js            katalog modul belajar
  db.js / api.js        penyimpanan lokal + sinkronisasi
  core.js, views-*.js   tampilan
  nakes.js              mode kader/nakes
  ai.js                 Teman AI (server + fallback lokal)
modules/                73 modul interaktif dari versi lama (+ jembatan progres)
backend/                Code.gs, Rules.gs, appsscript.json (Google Apps Script)
docs/                   panduan backend & catatan untuk pilot
```

## Menjalankan

**Mode lokal (tanpa backend)** — langsung jalan. Data hanya di perangkat; dashboard nakes memakai data contoh fiktif.

```bash
cd temanii && python3 -m http.server 8080   # buka http://localhost:8080
```

**Deploy frontend**: unggah seluruh folder ke hosting statis HTTPS (GitHub Pages dengan file `CNAME` = temanii.com, Netlify, Cloudflare Pages, Firebase Hosting). Service worker butuh HTTPS.

**Sambungkan backend**: ikuti `docs/PANDUAN-BACKEND.md`, lalu isi `API_URL` di `assets/js/config.js` (atau tempel URL di Profil → Server).

## Mengubah konten

- Aturan klinis & jadwal: `assets/js/rules.js` → salin ulang ke `backend/Rules.gs`.
- Skrining, jenis catatan, panduan: `assets/js/content.js`.
- Modul baru: taruh file HTML di `modules/`, daftarkan di `assets/js/courses.js`. Modul cukup punya elemen `#navStep` berisi "n / total" agar progres terlacak.
- Setelah menambah file aset, perbarui daftar `SHELL` dan naikkan `VERSION` di `sw.js`.
