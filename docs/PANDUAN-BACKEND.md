# Panduan backend v4: Google Spreadsheet + Apps Script

Backend Temanii berjalan di Google Apps Script yang menempel pada satu Google Spreadsheet. Spreadsheet adalah database, Apps Script adalah API, Gmail (MailApp) mengirim kode verifikasi, dan Gemini menjalankan Teman AI.

> **Penting saat upgrade dari v3:** ganti ketiga file (`Code.gs`, `Rules.gs`, `appsscript.json`), jalankan menu **Siapkan / perbarui sheet**, lalu **Deploy → Kelola deployment → Edit → Versi: Versi baru → Deploy**. Tanpa "Versi baru", server tetap menjalankan kode lama walaupun file sudah diganti.

## 1. Pasang kode

1. Buat Google Spreadsheet baru (mis. "Temanii DB"). Buka **Ekstensi → Apps Script**.
2. Hapus isi `Code.gs`, tempel isi `backend/Code.gs`.
3. Tambah file skrip bernama `Rules` dan tempel isi `backend/Rules.gs`.
4. **Setelan proyek (ikon roda gigi) → centang "Tampilkan file manifes appsscript.json"**, lalu ganti isi `appsscript.json` dengan `backend/appsscript.json`. File ini meminta izin Spreadsheet, akses internet (untuk Gemini) dan kirim email.
5. Simpan, kembali ke spreadsheet, muat ulang halaman. Menu **Temanii** muncul di bilah atas.
6. **Temanii → Siapkan / perbarui sheet.** Setujui izin Google (pilih akun → Lanjutan → Buka proyek → Izinkan). Sheet yang dibuat: Users, Devices, Members, Records, Screenings, Shares, Content, AILog, Audit. Menjalankan ulang aman: kolom baru ditambahkan di ujung, data tidak dihapus.

## 2. Aktifkan Teman AI (Gemini)

1. **Temanii → Atur kunci AI (Gemini)**, tempel kunci dari Google AI Studio.
2. **Temanii → Tes AI.** Jika berhasil, muncul nama model dan contoh jawaban. Server mencoba berurutan `gemini-flash-latest`, `gemini-3.5-flash`, `gemini-2.5-flash`, `gemini-flash-lite-latest`, lalu mencari model yang tersedia untuk kunci Anda dan mengingat model yang berhasil. Jadi Anda tidak perlu mengganti nama model saat Google memperbaruinya.
3. Pesan galat yang mungkin muncul: *kunci AI tidak valid* (salin ulang kunci), *kuota AI habis* (tunggu atau naikkan paket di AI Studio).

## 3. Aktifkan email kode verifikasi

**Temanii → Tes kirim email** mengirim contoh kode ke akun Google Anda. Email dikirim atas nama akun pemilik skrip. Kuota harian akun Gmail biasa sekitar 100 email/hari, Google Workspace sekitar 1.500. Untuk pilot besar, pakai akun Workspace.

## 4. Deploy sebagai Web App

1. **Deploy → Deployment baru → Jenis: Aplikasi web.**
2. Jalankan sebagai: **Saya**. Yang memiliki akses: **Siapa saja** (bukan "Siapa saja yang memiliki akun Google").
3. Salin URL yang berakhiran **`/exec`** (bukan `/dev`).
4. Tempel di `assets/js/config.js`:
   ```js
   SERVER_URL: 'https://script.google.com/macros/s/AKfy.../exec',
   ```
5. Unggah ulang aplikasi. Layar masuk tidak lagi menampilkan "Mode uji".

Cek cepat: buka URL `/exec` di peramban. Hasilnya JSON `{"ok":true,...,"ready":true}`. Jika yang muncul halaman login Google, akses deployment belum "Siapa saja".

**Penyebab "mode uji" di v3:** v3 hanya membaca `SERVER_KEY` (URL tersandi). URL biasa yang ditempel di `SERVER_KEY` dianggap tidak valid sehingga aplikasi jatuh ke mode uji. v4 membaca `SERVER_URL` apa adanya; `SERVER_KEY` tetap didukung untuk yang ingin menyamarkan URL (`tools/encode-url.html`).

URL server tidak ditampilkan di layar mana pun, termasuk untuk admin. Orang yang membuka *developer tools* peramban tetap bisa melihat alamat permintaan jaringan. Itu sifat semua aplikasi web, jadi keamanan data dijaga di server (token sesi, PIN, hak akses), bukan dengan menyembunyikan URL.

## 5. Akun, masuk, dan PIN

| Langkah | Cara kerja |
|---|---|
| Daftar | Nama, nomor HP, email, username, kata sandi (min. 8, huruf + angka) → kode 6 angka dikirim ke email → buat PIN 6 angka untuk HP ini |
| Masuk pertama di HP baru | HP / email / username + kata sandi → kode verifikasi ke email → buat PIN |
| Masuk berikutnya | PIN 6 angka (aplikasi terkunci otomatis setelah 5 menit di latar belakang) |
| Lupa kata sandi | Kode ke email → kata sandi baru |
| Lupa PIN | Masuk ulang dengan kata sandi, lalu buat PIN baru |
| Pengamanan | 5× salah kata sandi → akun dikunci 15 menit. 5× salah PIN → PIN di HP itu dicabut, wajib masuk dengan kata sandi |

Kata sandi, PIN dan token disimpan sebagai hash SHA-256 bergaram 2.000 putaran. Setiap HP tercatat di sheet Devices dan bisa dicabut dengan mengisi `revoked`.

Akun lama (v2/v3) yang belum punya kata sandi bisa masuk memakai PIN lamanya sebagai kata sandi, lalu diminta membuat PIN baru.

## 6. Pendamping (companion)

Pemilik membuka rekam kesehatan anggota → **Privasi & pendamping → Undang pendamping** → pilih izin **Hanya melihat** atau **Melihat & mencatat** → kode 6 karakter (berlaku 48 jam) dikirim lewat WhatsApp. Pendamping memakai akun sendiri dan memasukkan kode di **Profil → Pendamping**. Pemilik bisa mencabut kapan saja, dan pendamping bisa berhenti sendiri. Semua tercatat di sheet Shares dan Audit.

## 7. PIN rekam kesehatan per anggota

Setiap anggota bisa diberi PIN tersendiri. Catatan dan skrining anggota itu disandikan di HP (AES-GCM 256, kunci diturunkan dari PIN dengan PBKDF2 150.000 putaran) sebelum dikirim. Server dan spreadsheet hanya menyimpan teks tersandi (`{"_enc":...}`).

Akibatnya:
- Anggota keluarga lain di akun yang sama tidak bisa melihatnya tanpa PIN.
- Dashboard petugas tidak menampilkan data yang dikunci.
- **Jika PIN lupa, data itu tidak bisa dipulihkan** oleh siapa pun, termasuk admin. Sampaikan ini saat sosialisasi.

## 8. Admin & petugas

1. Daftar lewat aplikasi sebagai petugas.
2. Di spreadsheet: **Temanii → Jadikan admin (nomor HP)**.
3. Admin membuka **Profil → Kelola konten**: banner, pop-up pengumuman (sekali tampil per pengguna, bisa ditarget keluarga/petugas dan diberi tanggal), artikel/video, modul/kuis, verifikasi petugas, dan tab **Server** (status sheet, kunci AI, sisa kuota email, tombol **Tes Teman AI**).
4. Petugas yang belum diverifikasi bisa memakai aplikasi tetapi belum bisa membuka dashboard wilayah.

## API (POST JSON, `Content-Type: text/plain`)

Body: `{ "action": "...", "token": "...", "device": "...", "data": {...} }`. Jawaban: `{ "ok": true, ... }` atau `{ "ok": false, "error": "...", "code": "..." }`.

Publik: `ping`, `auth.check`, `auth.otp.send`, `auth.register`, `auth.login`, `auth.pin.login`, `auth.reset.send`, `auth.reset`.
Dengan token: `auth.pin.set`, `auth.password`, `auth.logout`, `user.consent`, `user.update`, `sync`, `share.create|accept|list|revoke`, `content.list`, `nakes.dashboard|addRecord|audit`, `ai.chat`, `ai.summary`, `ai.test`, `admin.content.save`, `admin.users.list|set`.

## Batasan yang perlu diketahui

- Apps Script cocok untuk pilot (ratusan hingga beberapa ribu pengguna). Untuk skala kabupaten penuh, pindahkan API ke Cloud Run/Firebase dengan skema data yang sama.
- Setiap permintaan butuh 0,5–2 detik (waktu mulai Apps Script). Aplikasi tetap terasa cepat karena data disimpan lokal dan disinkronkan di latar belakang.
- Kuota email harian membatasi jumlah pendaftaran/masuk HP baru per hari.
