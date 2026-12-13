// SALINAN dari assets/js/rules.js — jangan edit di sini; edit di rules.js lalu salin ulang.
/* =========================================================
   TemaniiRules — aturan klinis bersama (frontend + backend)
   File ini SENGAJA ditulis sebagai JavaScript biasa (tanpa import/export)
   agar bisa disalin apa adanya ke Apps Script sebagai Rules.gs.
   Jika Anda mengubah aturan, salin ulang ke backend/Rules.gs.

   Acuan umum: Buku KIA Kemenkes, KMK HK.01.07/MENKES/1098/2024 (jadwal
   imunisasi), pedoman ANC 6x, KF/KN, klasifikasi IMT Kemenkes.
   Ambang batas WAJIB ditinjau ulang oleh tim klinis/Dinkes mitra sebelum uji coba.
   Hasil aplikasi bukan diagnosis.
   ========================================================= */
var TemaniiRules = (function () {
  var DAY = 864e5;
  function d0(x) { if (!x) return null; if (x instanceof Date) return new Date(x.getFullYear(), x.getMonth(), x.getDate()); var m = String(x).match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return new Date(+m[1], +m[2] - 1, +m[3]); var d = new Date(x); return isNaN(d) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function diffDays(a, b) { return Math.round((d0(b) - d0(a)) / DAY); }
  function add(d, n) { var x = d0(d); x.setDate(x.getDate() + n); return x; }
  function iso(d) { d = d0(d); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function months(dob, at) { var b = d0(dob), a = d0(at || new Date()); var m = (a.getFullYear() - b.getFullYear()) * 12 + a.getMonth() - b.getMonth(); if (a.getDate() < b.getDate()) m--; return m; }

  var STAGES = [
    { id: 'promil', label: 'Promil', long: 'Program hamil', color: '#EC4F8C' },
    { id: 'hamil', label: 'Hamil', long: 'Kehamilan', color: '#C23FCC' },
    { id: 'nifas', label: 'Nifas', long: 'Masa nifas (0–42 hari)', color: '#8A44E6' },
    { id: 'bayi', label: 'Bayi', long: 'Bayi 0–11 bulan', color: '#5B2BE0' },
    { id: 'balita', label: 'Balita', long: 'Anak 1–5 tahun', color: '#3557D6' },
    { id: 'anak', label: 'Anak', long: 'Anak 5–9 tahun', color: '#1677C9' },
    { id: 'remaja', label: 'Remaja', long: 'Remaja 10–18 tahun', color: '#0B8494' },
    { id: 'dewasa', label: 'Dewasa', long: 'Dewasa 19–59 tahun', color: '#2C8A47' },
    { id: 'lansia', label: 'Lansia', long: 'Lanjut usia 60+ tahun', color: '#D9620F' }
  ];
  function stage(id) { for (var i = 0; i < STAGES.length; i++) if (STAGES[i].id === id) return STAGES[i]; return STAGES[7]; }

  // Fase hidup seorang anggota keluarga
  function stageOf(m, today) {
    today = today || new Date();
    if (m.sex === 'P' && m.hpht && !m.delivered_at) {
      var gw = diffDays(m.hpht, today) / 7; if (gw >= 0 && gw < 44) return 'hamil';
    }
    if (m.sex === 'P' && m.delivered_at) { var pd = diffDays(m.delivered_at, today); if (pd >= 0 && pd <= 42) return 'nifas'; }
    if (m.promil) return 'promil';
    if (!m.dob) return 'dewasa';
    var mo = months(m.dob, today);
    if (mo < 12) return 'bayi';
    if (mo < 60) return 'balita';
    if (mo < 120) return 'anak';
    if (mo < 228) return 'remaja';
    if (mo < 720) return 'dewasa';
    return 'lansia';
  }

  function pregnancy(hpht, today) {
    if (!hpht) return null;
    var days = diffDays(hpht, today || new Date());
    var edd = add(hpht, 280);
    var week = Math.floor(days / 7);
    return { days: days, week: week, day: days % 7, trimester: week < 13 ? 1 : week < 28 ? 2 : 3, edd: iso(edd), daysLeft: diffDays(today || new Date(), edd), pct: Math.max(0, Math.min(100, Math.round(days / 280 * 100))) };
  }

  function fertile(lastPeriod, cycle) {
    cycle = cycle || 28;
    var ov = add(lastPeriod, cycle - 14);
    return { ovulation: iso(ov), start: iso(add(ov, -5)), end: iso(add(ov, 1)), nextPeriod: iso(add(lastPeriod, cycle)) };
  }

  // Jadwal imunisasi rutin bayi & baduta (KMK 1098/2024). age = hari sejak lahir.
  var IMUNISASI = [
    { code: 'HB0', name: 'Hepatitis B-0', age: 0, by: 1 },
    { code: 'BCG', name: 'BCG', age: 0, by: 30 },
    { code: 'OPV1', name: 'Polio tetes 1', age: 0, by: 30 },
    { code: 'DPT1', name: 'DPT-HB-Hib 1', age: 61 }, { code: 'OPV2', name: 'Polio tetes 2', age: 61 }, { code: 'PCV1', name: 'PCV 1', age: 61 }, { code: 'RV1', name: 'Rotavirus 1', age: 61 },
    { code: 'DPT2', name: 'DPT-HB-Hib 2', age: 91 }, { code: 'OPV3', name: 'Polio tetes 3', age: 91 }, { code: 'PCV2', name: 'PCV 2', age: 91 }, { code: 'RV2', name: 'Rotavirus 2', age: 91 },
    { code: 'DPT3', name: 'DPT-HB-Hib 3', age: 122 }, { code: 'OPV4', name: 'Polio tetes 4', age: 122 }, { code: 'IPV1', name: 'Polio suntik 1', age: 122 }, { code: 'RV3', name: 'Rotavirus 3', age: 122 },
    { code: 'MR1', name: 'Campak-Rubela 1', age: 274 }, { code: 'IPV2', name: 'Polio suntik 2', age: 274 },
    { code: 'JE', name: 'Japanese Encephalitis (daerah endemis)', age: 304, optional: true },
    { code: 'PCV3', name: 'PCV 3 (lanjutan)', age: 365 },
    { code: 'DPT4', name: 'DPT-HB-Hib lanjutan', age: 548 }, { code: 'MR2', name: 'Campak-Rubela lanjutan', age: 548 }
  ];
  // ANC minimal 6x: 2x T1, 1x T2, 3x T3 (minimal 2x diperiksa dokter: K1 & K5)
  var ANC = [
    { code: 'K1', name: 'Kunjungan hamil 1 (dokter)', from: 0, to: 12 * 7 },
    { code: 'K2', name: 'Kunjungan hamil 2', from: 4 * 7, to: 13 * 7 },
    { code: 'K3', name: 'Kunjungan hamil 3', from: 14 * 7, to: 27 * 7 + 6 },
    { code: 'K4', name: 'Kunjungan hamil 4', from: 28 * 7, to: 32 * 7 },
    { code: 'K5', name: 'Kunjungan hamil 5 (dokter)', from: 33 * 7, to: 36 * 7 },
    { code: 'K6', name: 'Kunjungan hamil 6', from: 37 * 7, to: 40 * 7 }
  ];
  var KF = [
    { code: 'KF1', name: 'Kunjungan nifas 1', from: 0, to: 2 }, { code: 'KF2', name: 'Kunjungan nifas 2', from: 3, to: 7 },
    { code: 'KF3', name: 'Kunjungan nifas 3', from: 8, to: 28 }, { code: 'KF4', name: 'Kunjungan nifas 4', from: 29, to: 42 }
  ];
  var KN = [
    { code: 'KN1', name: 'Kunjungan neonatal 1', from: 0, to: 2 }, { code: 'KN2', name: 'Kunjungan neonatal 2', from: 3, to: 7 },
    { code: 'KN3', name: 'Kunjungan neonatal 3', from: 8, to: 28 }
  ];

  function done(records, type, code) {
    for (var i = 0; i < records.length; i++) { var r = records[i]; if (!r.deleted && r.type === type && r.values && r.values.code === code) return r; }
    return null;
  }

  // Daftar jadwal yang jatuh tempo / akan datang untuk satu anggota
  function dueItems(m, records, today) {
    today = today || new Date(); records = records || [];
    var out = [], st = stageOf(m, today), i, it, due;
    if (st === 'hamil') {
      for (i = 0; i < ANC.length; i++) {
        it = ANC[i]; if (done(records, 'kunjungan', it.code)) continue;
        var s = add(m.hpht, it.from), e = add(m.hpht, it.to);
        if (diffDays(today, e) < -14) continue; // sudah lewat jauh: tetap tampil sebagai terlambat 2 minggu
        out.push({ kind: 'kunjungan', code: it.code, title: it.name, date: iso(diffDays(today, s) > 0 ? s : e), late: diffDays(today, e) < 0, window: [iso(s), iso(e)] });
      }
    }
    if (st === 'nifas') {
      for (i = 0; i < KF.length; i++) { it = KF[i]; if (done(records, 'kunjungan', it.code)) continue; due = add(m.delivered_at, it.to); if (diffDays(today, due) < -7) continue; out.push({ kind: 'kunjungan', code: it.code, title: it.name, date: iso(due), late: diffDays(today, due) < 0 }); }
    }
    if (m.dob && (st === 'bayi' || st === 'balita')) {
      var ageD = diffDays(m.dob, today);
      if (ageD <= 28) for (i = 0; i < KN.length; i++) { it = KN[i]; if (done(records, 'kunjungan', it.code)) continue; due = add(m.dob, it.to); out.push({ kind: 'kunjungan', code: it.code, title: it.name, date: iso(due), late: diffDays(today, due) < 0 }); }
      for (i = 0; i < IMUNISASI.length; i++) {
        it = IMUNISASI[i]; if (it.optional || done(records, 'imunisasi', it.code)) continue;
        due = add(m.dob, it.by != null ? it.by : it.age + 30);
        var start = add(m.dob, it.age);
        if (diffDays(today, start) > 45) continue; // tampilkan yang ≤ 45 hari lagi
        out.push({ kind: 'imunisasi', code: it.code, title: 'Imunisasi ' + it.name, date: iso(diffDays(today, start) > 0 ? start : due), late: diffDays(today, due) < 0 });
      }
      // penimbangan bulanan
      var lastW = latest(records, 'berat');
      var nextW = lastW ? add(lastW.date, 30) : today;
      out.push({ kind: 'timbang', title: 'Timbang & ukur di posyandu', date: iso(nextW), late: diffDays(today, nextW) < -7 });
    }
    if (st === 'lansia' || (st === 'dewasa' && m.dob && months(m.dob, today) >= 180)) {
      var lastT = latest(records, 'td');
      var gap = st === 'lansia' ? 30 : 365;
      var nx = lastT ? add(lastT.date, gap) : today;
      out.push({ kind: 'cek', title: st === 'lansia' ? 'Cek tekanan darah bulanan (posyandu lansia)' : 'Skrining PTM tahunan (Posbindu)', date: iso(nx), late: diffDays(today, nx) < -7 });
    }
    out.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return out;
  }

  function latest(records, type) {
    var best = null;
    for (var i = 0; i < records.length; i++) { var r = records[i]; if (r.deleted || r.type !== type) continue; if (!best || r.date > best.date) best = r; }
    return best;
  }

  // Klasifikasi satu pengukuran → {level:'hijau'|'kuning'|'merah', label, advice}
  function classify(type, v, m, today) {
    v = v || {}; m = m || {}; var st = stageOf(m, today), x;
    var ok = function (label) { return { level: 'hijau', label: label || 'Normal' }; };
    var Y = function (label, advice) { return { level: 'kuning', label: label, advice: advice }; };
    var R = function (label, advice) { return { level: 'merah', label: label, advice: advice }; };
    switch (type) {
      case 'td': {
        var s = +v.sys, d = +v.dia; if (!s || !d) return null;
        if (s >= 180 || d >= 120) return R('Sangat tinggi', 'Segera ke fasilitas kesehatan.');
        if (st === 'hamil' || st === 'nifas') { if (s >= 140 || d >= 90) return R('Tinggi saat hamil/nifas', 'Risiko preeklamsia. Hubungi bidan/dokter hari ini.'); }
        if (s >= 140 || d >= 90) return Y('Tinggi (hipertensi)', 'Periksa ulang dan konsultasikan ke puskesmas.');
        if (s >= 130 || d >= 85) return Y('Normal-tinggi', 'Kurangi garam, aktif bergerak, cek rutin.');
        if (s < 90 || d < 60) return Y('Rendah', 'Perhatikan pusing/lemas; konsultasikan bila sering.');
        return ok();
      }
      case 'gula': {
        x = +v.value; if (!x) return null; var puasa = v.kind === 'puasa';
        if (x < 54) return R('Sangat rendah', 'Segera konsumsi gula/teh manis dan cari pertolongan.');
        if (x < 70) return Y('Rendah', 'Konsumsi makanan manis, ulangi cek 15 menit.');
        if (puasa) { if (x >= 126) return Y('Tinggi (puasa)', 'Konsultasikan untuk pemeriksaan diabetes.'); if (x >= 100) return Y('Prediabetes (puasa)', 'Atur pola makan dan aktivitas.'); return ok(); }
        if (x >= 300) return R('Sangat tinggi', 'Segera ke fasilitas kesehatan.');
        if (x >= 200) return Y('Tinggi (sewaktu)', 'Konsultasikan untuk pemeriksaan diabetes.');
        return ok();
      }
      case 'hb': {
        x = +v.value; if (!x) return null;
        var cut = st === 'hamil' ? 11 : (st === 'bayi' || st === 'balita') ? 11 : m.sex === 'L' && (st === 'dewasa' || st === 'lansia') ? 13 : st === 'anak' ? 11.5 : 12;
        if (x < 7) return R('Anemia berat', 'Segera ke fasilitas kesehatan.');
        if (x < cut) return Y('Anemia', st === 'hamil' ? 'Minum tablet tambah darah sesuai anjuran dan konsultasikan.' : 'Konsultasikan; perbanyak sumber zat besi.');
        return ok();
      }
      case 'lila': {
        x = +v.value; if (!x) return null;
        if (m.sex === 'P' && (st === 'promil' || st === 'hamil' || st === 'remaja' || st === 'dewasa' || st === 'nifas') && x < 23.5) return Y('Risiko KEK', 'Lingkar lengan < 23,5 cm. Konsultasikan gizi ke puskesmas.');
        return ok();
      }
      case 'suhu': {
        x = +v.value; if (!x) return null;
        var young = m.dob && diffDays(m.dob, today || new Date()) < 60;
        if (young && x >= 37.5) return R('Demam pada bayi < 2 bulan', 'Segera bawa ke fasilitas kesehatan.');
        if (young && x < 35.5) return R('Suhu terlalu rendah', 'Hangatkan bayi (kontak kulit) dan segera ke faskes.');
        if (x >= 39) return R('Demam tinggi', 'Kompres, cukupi cairan, segera periksa bila tak turun.');
        if (x >= 37.5) return Y('Demam', 'Pantau, cukupi cairan, periksa bila > 2 hari.');
        return ok();
      }
      case 'imt': {
        x = +v.value; if (!x) return null;
        if (x < 17) return Y('Kurus berat', 'Konsultasikan gizi.'); if (x < 18.5) return Y('Kurus', 'Tingkatkan asupan gizi seimbang.');
        if (x <= 25) return ok('Normal'); if (x <= 27) return Y('Gemuk', 'Atur pola makan dan aktivitas.'); return Y('Obesitas', 'Konsultasikan untuk penurunan berat badan sehat.');
      }
      case 'gerakjanin': {
        x = +v.count; var p = pregnancy(m.hpht, today);
        if (p && p.week >= 28 && x < 10) return R('Gerakan janin berkurang', 'Kurang dari 10 gerakan dalam 12 jam. Segera ke bidan/faskes.');
        return ok('Aktif');
      }
      case 'mood': {
        x = +v.score; if (x && x <= 2) return Y('Suasana hati rendah', 'Ceritakan pada orang terdekat; pertimbangkan skrining kesehatan jiwa.');
        return ok('Baik');
      }
    }
    return null;
  }

  // Ringkasan bendera risiko untuk satu anggota (dipakai dashboard nakes)
  function flagsFor(m, records, screenings, today) {
    today = today || new Date(); records = records || []; screenings = screenings || [];
    var out = [], seen = {};
    var push = function (level, reason, date, src) { var k = reason; if (seen[k]) return; seen[k] = 1; out.push({ level: level, reason: reason, date: date, source: src }); };
    var types = ['td', 'gula', 'hb', 'lila', 'suhu', 'gerakjanin', 'mood'];
    for (var t = 0; t < types.length; t++) {
      var r = latest(records, types[t]); if (!r) continue;
      if (diffDays(r.date, today) > 60) continue;
      var c = classify(types[t], r.values, m, today);
      if (c && c.level !== 'hijau') push(c.level, c.label.toLowerCase().indexOf(labelOf(types[t]).toLowerCase()) === 0 ? c.label : labelOf(types[t]) + ': ' + c.label, r.date, 'catatan');
    }
    // berat anak tidak naik 2x berturut (aturan KMS "2T")
    if (m.dob && months(m.dob, today) < 60) {
      var ws = records.filter(function (r) { return !r.deleted && r.type === 'berat'; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      if (ws.length >= 3) {
        var a = +ws[ws.length - 3].values.value, b = +ws[ws.length - 2].values.value, c2 = +ws[ws.length - 1].values.value;
        if (b <= a && c2 <= b) push('kuning', 'Berat badan tidak naik 2x berturut-turut', ws[ws.length - 1].date, 'catatan');
      }
    }
    for (var i = 0; i < screenings.length; i++) {
      var s = screenings[i]; if (s.deleted || diffDays(s.created_at, today) > 30) continue;
      if (s.level === 'merah' || s.level === 'kuning') push(s.level, 'Skrining ' + (s.title || s.type) + ': ' + (s.label || s.level), String(s.created_at).slice(0, 10), 'skrining');
    }
    var late = dueItems(m, records, today).filter(function (d) { return d.late; });
    if (late.length === 1) push('kuning', 'Terlambat: ' + late[0].title, late[0].date, 'jadwal');
    else if (late.length > 1) push('kuning', late.length + ' jadwal terlambat, mis. ' + late[0].title, late[0].date, 'jadwal');
    out.sort(function (x, y) { return x.level === y.level ? 0 : x.level === 'merah' ? -1 : 1; });
    return out;
  }

  var LABELS = { berat: 'Berat badan', tinggi: 'Tinggi/panjang badan', lk: 'Lingkar kepala', lila: 'Lingkar lengan (LiLA)', td: 'Tekanan darah', gula: 'Gula darah', hb: 'Hemoglobin', suhu: 'Suhu', gerakjanin: 'Gerakan janin', mood: 'Suasana hati', imt: 'IMT' };
  function labelOf(t) { return LABELS[t] || t; }

  return { STAGES: STAGES, stage: stage, stageOf: stageOf, pregnancy: pregnancy, fertile: fertile, IMUNISASI: IMUNISASI, ANC: ANC, KF: KF, KN: KN, dueItems: dueItems, classify: classify, flagsFor: flagsFor, latest: latest, labelOf: labelOf, months: months, diffDays: diffDays, iso: iso };
})();
if (typeof window !== 'undefined') window.TemaniiRules = TemaniiRules;
