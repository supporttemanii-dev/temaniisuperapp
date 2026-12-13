# Panduan backend: Google Spreadsheet + Apps Script

Waktu pemasangan ±20 menit. Tidak perlu server sendiri.

## 1. Buat database

1. Buka sheets.new, beri nama **Temanii DB**. Gunakan akun Google organisasi (bukan akun pribadi) agar kepemilikan data jelas.
2. Menu **Ekstensi → Apps Script**.
3. Hapus isi `Code.gs`, tempel isi `backend/Code.gs`.
4. Klik **+ → Skrip**, beri nama `Rules`, tempel isi `backend/Rules.gs`.
5. **Setelan proyek (ikon gir) → centang "Tampilkan file manifes appsscript.json"**, lalu tempel isi `backend/appsscript.json`.
6. Pilih fungsi `setup` di toolbar → **Jalankan** → izinkan akses. Sheet `Users, Sessions, Members, Records, Screenings, AILog, Audit, Content` akan terbentuk. (Pengguna v2: jalankan `setup` sekali lagi untuk menambah sheet `Content`.)

## 2. Aktifkan AI

1. Buat kunci di aistudio.google.com → *Get API key*.
2. Kembali ke Spreadsheet, muat ulang, menu **Temanii → 2. Atur kunci AI Gemini**, tempel kunci.
3. (Opsional) **Setelan proyek → Properti skrip**, tambahkan `GEMINI_MODEL` (bawaan `gemini-2.5-flash`). Cek nama model terbaru di dokumentasi Google bila model lama dihentikan.

> **Penting untuk data kesehatan:** pada tier gratis Gemini API, Google dapat memakai konten untuk meningkatkan layanannya. Untuk uji coba dengan data warga sungguhan, aktifkan **penagihan (paid tier)** atau gunakan **Vertex AI** agar data tidak dipakai untuk pelatihan. Aplikasi sudah tidak mengirim nama lengkap dan nomor HP ke AI.

## 3. Deploy sebagai Web App

1. **Terapkan → Deployment baru → jenis: Aplikasi web**.
2. *Jalankan sebagai*: **Saya**. *Siapa yang memiliki akses*: **Siapa saja**.
3. Salin URL yang berakhiran `/exec`.
4. Buka `tools/encode-url.html` di peramban komputer Anda, tempel URL, salin hasilnya ke `SERVER_KEY` di `assets/js/config.js`, lalu unggah ulang aplikasi. Alamat server tidak muncul di layar aplikasi.
5. Setiap mengubah kode: **Terapkan → Kelola deployment → Edit → Versi baru** (URL tetap sama).

## 4. Akun admin & verifikasi petugas

1. Daftar dari aplikasi sebagai Tenaga kesehatan.
2. Di sheet `Users`, pilih baris akun Anda → menu **Temanii → Jadikan admin**.
3. Kader/bidan baru berstatus `menunggu`. Setujui dari aplikasi (Profil → Kelola konten → Petugas), atau di Spreadsheet: pilih barisnya → **Temanii → Verifikasi akun**.
4. Admin mengelola banner, artikel & video, kelas, modul, dan kuis dari menu **Kelola konten**. Konten tersimpan di sheet `Content` (kolom `data_json`) dan tayang untuk semua pengguna setelah berstatus *Tayang*.

Wilayah kerja ditentukan dari kolom akun:
- **kader**: keluarga di desa + kecamatan + kabupaten yang sama
- **nakes**: keluarga dengan puskesmas yang sama, atau kecamatan yang sama
- **admin**: seluruh kabupaten (kosongkan kabupaten = semua)

Hanya keluarga yang mengaktifkan "Bagikan ke petugas kesehatan" yang terlihat.

## Skema data

| Sheet | Isi |
|---|---|
| Users | akun keluarga/kader/nakes/admin, wilayah, persetujuan, hash PIN (kolom disembunyikan) |
| Sessions | token login (berlaku 60 hari) |
| Members | anggota keluarga: tgl lahir, jenis kelamin, HPHT, tgl melahirkan, kondisi, alergi |
| Records | catatan PHR: `type`, `date`, `values_json`, `source` (mandiri/nakes) |
| Screenings | hasil skrining: level merah/kuning/hijau, jawaban |
| AILog | pertanyaan & jawaban AI (untuk audit keamanan klinis) |
| Audit | siapa membuka/menambah data warga atau mengubah konten, kapan |
| Content | banner, artikel/video, kelas, modul & kuis dari panel admin (JSON per baris, maks ±45.000 karakter per item) |

Semua kolom diformat teks agar tanggal dan nomor HP tidak berubah otomatis.

## API (POST JSON, `Content-Type: text/plain`)

`{ action, token, data }` → `{ ok, data | error, code }`

`ping`, `auth.register`, `auth.login`, `user.consent`, `sync`, `content.list`, `nakes.dashboard`, `nakes.addRecord`, `nakes.audit`, `ai.chat`, `ai.summary`, `admin.content.save`, `admin.users.list`, `admin.users.set`

## Batasan yang perlu diketahui

| Hal | Batas praktis | Kapan pindah |
|---|---|---|
| Ukuran Sheets | 10 juta sel per file. Kinerja mulai turun di puluhan ribu baris karena setiap request membaca sheet | > ±2.000 keluarga aktif atau > 50.000 catatan |
| Kuota Apps Script | waktu eksekusi 6 menit/request; ±30 eksekusi bersamaan; kuota UrlFetch harian | Banyak pengguna serentak |
| Notifikasi | Pengingat lokal muncul saat aplikasi dibuka. Push terjadwal butuh layanan push (mis. Firebase Cloud Messaging) | Saat butuh pengingat walau app tertutup |
| Integrasi resmi | Belum terhubung SATUSEHAT/ASIK | Fase skala daerah |

Pola data (`id`, `updated_at`, `deleted`, sinkron "last write wins") sengaja dibuat agar migrasi ke Firestore/Supabase/PostgreSQL cukup mengganti `api.js` dan backend, tanpa mengubah tampilan.
