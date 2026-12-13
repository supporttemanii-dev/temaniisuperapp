# Catatan untuk uji coba daerah & investor

## Yang berubah dari versi sebelumnya

- 212 halaman HTML terpisah menjadi **satu aplikasi PWA** yang bisa dipasang di layar utama dan berjalan offline.
- **73 modul belajar interaktif dipertahankan utuh** (Promil, Trimester 1–3, Nifas, Menyusui, Bayi 0–6 & 6–12 bulan, Anak 1–3 tahun). Progres belajar kini tercatat otomatis.
- Sekitar 105 halaman tracker/skrining/guidance yang terpisah digantikan oleh **satu sistem catatan kesehatan** yang menyimpan data per anggota keluarga, sehingga semua pengukuran membentuk PHR yang bisa dilihat tren dan dibagikan ke petugas.
- Fase hidup diperluas sampai **anak sekolah, remaja, dewasa, dan lansia** (skrining PTM, risiko jatuh, anemia remaja, panduan CERDIK, hipertensi lansia).
- Ditambahkan **mode kader/nakes**, **Teman AI**, dan **backend Google Sheets + Apps Script**.
- File yang bukan bagian Temanii tidak dibawa: `rca-tb-hiv-site.html`, `paparan-keberlanjutan-cbc-spiritia.html`, `swelter.html`, `metimpal.html`, `emtct.html`.
- Google Analytics dilepas dari modul. Untuk aplikasi kesehatan, pasang analitik hanya setelah ada persetujuan pengguna.

## Perubahan v3

- 73 modul HTML lama dikonversi otomatis menjadi data (`content/modules/*.json`) dan diputar dengan komponen Temanii. Teks modul tidak diubah, kecuali emoji dihapus dan petunjuk "seret" diganti "ketuk". Sekitar 2–3 layar per modul yang dulunya kalkulator/animasi khusus kini tampil sebagai bacaan atau daftar yang bisa diketuk.
- Folder `modules/` (HTML lama) tidak lagi dipakai.
- Semua tautan Mayar (temanii.myr.id) dihapus.
- Alamat server disandikan di `config.js` dan menu pengaturan server dihapus dari aplikasi.

## Daftar periksa sebelum uji coba dengan warga sungguhan

1. **Tinjauan klinis**: minta bidan/dokter/Dinkes mitra memeriksa ambang batas di `assets/js/rules.js`, butir skrining di `content.js`, dan **isi 73 modul** lewat panel admin. Contoh yang perlu dicek: modul imunisasi bayi memakai jadwal lama (OPV-0 saat lahir) yang berbeda dengan KMK 1098/2024 yang dipakai fitur jadwal aplikasi, dan beberapa modul menyebut dosis obat (mis. parasetamol per kgBB) yang sebaiknya diserahkan ke petugas.
2. **Pelindungan data pribadi (UU 27/2022)**: siapkan kebijakan privasi tertulis, penilaian dampak (DPIA) karena memproses data kesehatan dalam skala besar, dan tunjuk penanggung jawab data. Teks persetujuan di aplikasi perlu diselaraskan dengan dokumen ini.
3. **Kerja sama daerah**: MoU/PKS dengan Dinkes atau puskesmas yang mengatur siapa yang boleh melihat data warga dan untuk apa.
4. **AI**: gunakan Gemini paid tier atau Vertex AI agar data tidak dipakai untuk pelatihan model. Tinjau sampel `AILog` secara berkala.
5. **Registrasi**: cek kewajiban Penyelenggara Sistem Elektronik (PSE) Lingkup Privat di Komdigi, serta apakah fitur skrining termasuk kategori perangkat lunak kesehatan yang diatur Kemenkes.
6. **Akun Google**: gunakan akun organisasi (Google Workspace) sebagai pemilik Spreadsheet dan Apps Script, aktifkan verifikasi 2 langkah, dan batasi siapa yang punya akses edit ke Spreadsheet.

## Metrik yang bisa ditampilkan ke investor/Dinkes

Semua bisa dihitung dari sheet: keluarga terdaftar, anggota per fase, catatan per minggu, cakupan K1–K6, imunisasi tepat waktu, balita ditimbang per bulan, jumlah peringatan merah yang ditindaklanjuti petugas (dari `Audit`), retensi 30 hari, dan modul selesai.

## Peta jalan teknis yang disarankan

1. **Pilot 1–3 desa** (sekarang): Sheets + Apps Script, mode offline, verifikasi manual petugas.
2. **Skala kecamatan**: pindah database ke Firestore/Supabase, push notification (FCM), login OTP WhatsApp, grafik pertumbuhan anak dengan z-score WHO (butuh tabel LMS resmi).
3. **Skala kabupaten**: integrasi SATUSEHAT (FHIR), dashboard Dinkes, laporan otomatis PWS-KIA.
