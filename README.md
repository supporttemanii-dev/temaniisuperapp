# Temanii v4 — Pendamping kesehatan keluarga sepanjang hayat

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
| 73 modul belajar dibangun ulang di dalam aplikasi: kartu geser, kartu balik, kelompokkan, mitos/fakta, panduan keputusan, kuis | Verifikasi akun oleh admin puskesmas/Dinkes |
| Alat: HPL, masa subur, IMT, usia anak | |
| Kartu kesehatan siap cetak/PDF, unduh & pulihkan data | |
| Offline-first: tetap jalan tanpa sinyal, sinkron otomatis | |
| Beranda gaya mobile banking: kartu status per anggota (geser), menu utama, banner, kebiasaan harian | **Admin**: kelola banner, artikel & video YouTube, kelas & modul & kuis, verifikasi petugas |
| Aksesibilitas: 3 ukuran teks, kontras tinggi, mode gelap, kurangi animasi, mode sederhana lansia, penanda risiko berupa ikon + teks | Petunjuk (tour) di setiap halaman, otomatis sekali + tombol "?" |
| Gamifikasi: poin, rangkaian hari aktif, 8 lencana | Pop-up pengumuman dari admin (sekali tampil, bisa ditarget) |
| Akun gaya m-banking: daftar (HP, email, username, kata sandi) + kode email, masuk cepat dengan PIN 6 angka, kunci otomatis | |
| PIN rekam kesehatan per anggota, data tersandi di HP dan server | |
| Pendamping: akun lain (mis. anak untuk orang tua lansia) dengan izin lihat atau lihat & catat | |
| Menu beranda sesuai fase hidup + halaman "Semua fitur"; 11 skrining (tambahan: TBC, perkembangan anak, kesiapan persalinan P4K) dan alat hitung gerakan janin | |

## Struktur

```
index.html              kerangka aplikasi (SPA)
manifest.webmanifest    metadata PWA (ikon, warna, shortcut)
sw.js                   service worker: cache offline
assets/css/app.css      desain (Plus Jakarta Sans, token warna fase hidup)
assets/js/
  config.js             ← ISI SERVER_URL (URL /exec Apps Script) setelah backend di-deploy
  auth.js               daftar, masuk, PIN aplikasi, lupa kata sandi, layar kunci
  crypto.js, privacy.js PIN rekam kesehatan per anggota (AES-GCM) & pendamping
  popup.js              pop-up pengumuman
  rules.js              aturan klinis bersama (juga dipakai backend)
  content.js            jenis catatan, skrining, panduan singkat
  courses.js            katalog kelas bawaan
  store.js              konten bawaan + konten admin (banner, artikel, modul)
  player.js             pemutar modul belajar
  admin.js              panel admin konten
  a11y.js, views-a11y.js  aksesibilitas
  tour.js               petunjuk per halaman
  gamify.js             poin, lencana, kebiasaan harian
  db.js / api.js        penyimpanan lokal + sinkronisasi
  core.js, views-*.js   tampilan
  nakes.js              mode kader/nakes
  ai.js                 Teman AI (server + fallback lokal)
content/modules/        73 modul belajar dalam format data (JSON), hasil konversi dari modul HTML lama
tools/                  encode-url.js / encode-url.html untuk menyandikan URL server
backend/                Code.gs, Rules.gs, appsscript.json (Google Apps Script)
docs/                   panduan backend & catatan untuk pilot
```

## Menjalankan

**Mode uji (tanpa backend)**: jalan bila `SERVER_URL` kosong. Akun dan data hanya di perangkat, kode verifikasi tidak dikirim, dashboard nakes memakai data contoh fiktif.

```bash
cd temanii && python3 -m http.server 8080   # buka http://localhost:8080
```

**Deploy frontend**: unggah seluruh folder ke hosting statis HTTPS (GitHub Pages dengan file `CNAME` = temanii.com, Netlify, Cloudflare Pages, Firebase Hosting). Service worker butuh HTTPS.

**Sambungkan backend**: ikuti `docs/PANDUAN-BACKEND.md`, lalu tempel URL Web App (berakhiran `/exec`) ke `SERVER_URL` di `assets/js/config.js`. Alamat server tidak ditampilkan di mana pun dalam aplikasi. Bila ingin URL tidak terbaca sebagai teks biasa di file, sandikan dengan `tools/encode-url.html` dan tempel ke `SERVER_KEY` (kosongkan `SERVER_URL`).

> Penyandian hanya menyembunyikan alamat dari tampilan dan pencarian teks biasa. Orang yang membuka alat pengembang peramban tetap bisa melihat permintaan jaringan. Itu sebabnya keamanan data dijaga di server: token sesi, pembatasan wilayah, peran admin, dan log audit.

## Mengubah konten

- Aturan klinis & jadwal: `assets/js/rules.js` → salin ulang ke `backend/Rules.gs`.
- Skrining, jenis catatan, panduan: `assets/js/content.js`.
- Banner, artikel/video, kelas, modul, dan kuis: lewat menu **Kelola konten** (akun admin). Tanpa server, peran "Admin konten (uji coba)" bisa dipilih saat mendaftar untuk mencoba.
- Konten bawaan modul: `content/modules/*.json` (skema per layar: hook, goals, cards, explore, text, flip, sort, myth, stories, decision, quiz, reflect, summary).
- Setelah menambah file aset, perbarui daftar `SHELL` dan naikkan `VERSION` di `sw.js`.
