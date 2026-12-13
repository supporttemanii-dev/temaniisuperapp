/**
 * =========================================================
 * TEMANII — Backend Google Apps Script
 * Database: Google Spreadsheet (satu file, beberapa sheet)
 * AI: Google Gemini API (kunci disimpan di Script Properties)
 *
 * Cara pasang: lihat docs/PANDUAN-BACKEND.md
 * File ini berpasangan dengan Rules.gs (salinan assets/js/rules.js).
 * =========================================================
 */

var APP = { name: 'Temanii API', version: '3.0.0' };

var SHEETS = {
  Users: ['id', 'phone', 'name', 'role', 'job', 'unit', 'status', 'provinsi', 'kabupaten', 'kecamatan', 'desa', 'faskes', 'pin_hash', 'salt', 'consent_share', 'consent_ai', 'consent_at', 'created_at', 'last_login'],
  Sessions: ['token', 'user_id', 'created_at', 'expires_at'],
  Members: ['id', 'user_id', 'name', 'relation', 'sex', 'dob', 'hpht', 'delivered_at', 'promil', 'cycle', 'blood', 'jkn', 'conditions', 'allergies', 'deleted', 'created_at', 'updated_at'],
  Records: ['id', 'user_id', 'member_id', 'type', 'date', 'values_json', 'source', 'created_by', 'deleted', 'created_at', 'updated_at'],
  Screenings: ['id', 'user_id', 'member_id', 'type', 'title', 'level', 'label', 'score', 'answers_json', 'deleted', 'created_at', 'updated_at'],
  AILog: ['ts', 'user_id', 'member_id', 'kind', 'question', 'answer', 'urgent', 'model'],
  Audit: ['ts', 'actor_id', 'actor_role', 'action', 'target_member', 'detail'],
  // Konten yang dikelola admin dari aplikasi: banner, article, course, module
  Content: ['id', 'kind', 'stage', 'title', 'status', 'order', 'data_json', 'deleted', 'updated_at', 'updated_by'],
};
var SESSION_DAYS = 60;
var STAFF = ['kader', 'nakes', 'admin'];

// ---------------------------------------------------------
// Entry points
// ---------------------------------------------------------
function doGet() {
  return json({ ok: true, data: { name: APP.name, version: APP.version, time: new Date().toISOString() } });
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (x) { return json({ ok: false, error: 'Format permintaan tidak valid.' }); }
  var action = req.action, data = req.data || {};
  try {
    var publicActions = { 'ping': 1, 'auth.register': 1, 'auth.login': 1 };
    var user = publicActions[action] ? null : requireUser(req.token);
    var out;
    switch (action) {
      case 'ping': out = { name: APP.name, version: APP.version }; break;
      case 'auth.register': out = register(data); break;
      case 'auth.login': out = login(data); break;
      case 'user.consent': out = setConsent(user, data); break;
      case 'sync': out = syncData(user, data); break;
      case 'nakes.dashboard': out = nakesDashboard(user); break;
      case 'nakes.addRecord': out = nakesAddRecord(user, data); break;
      case 'nakes.audit': audit(user, data.action || 'view', data.memberId, ''); out = { ok: true }; break;
      case 'ai.chat': out = aiChat(user, data); break;
      case 'ai.summary': out = aiSummary(user, data); break;
      case 'content.list': out = contentList(user); break;
      case 'admin.content.save': out = contentSave(user, data); break;
      case 'admin.users.list': out = adminUsers(user); break;
      case 'admin.users.set': out = adminUserSet(user, data); break;
      default: throw err('Aksi tidak dikenal: ' + action);
    }
    return json({ ok: true, data: out });
  } catch (x) {
    console.error(action, x && x.stack || x);
    return json({ ok: false, error: x.message || String(x), code: x.code || '' });
  }
}

function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function err(msg, code) { var e = new Error(msg); e.code = code || ''; return e; }

// ---------------------------------------------------------
// Penyimpanan (Spreadsheet)
// ---------------------------------------------------------
function ss() {
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}
function sheet(name) {
  var sh = ss().getSheetByName(name);
  if (!sh) throw err('Sheet "' + name + '" belum ada. Jalankan setup() terlebih dahulu.');
  return sh;
}
function readAll(name) {
  var sh = sheet(name), v = sh.getDataRange().getValues();
  if (v.length < 2) return [];
  var h = v[0], out = [];
  for (var i = 1; i < v.length; i++) {
    var o = {}; for (var j = 0; j < h.length; j++) o[h[j]] = v[i][j] instanceof Date ? v[i][j].toISOString() : v[i][j];
    o._row = i + 1; out.push(o);
  }
  return out;
}
function writeRow(name, obj, existingRow) {
  var sh = sheet(name), h = SHEETS[name];
  var row = h.map(function (k) { var x = obj[k]; return x === undefined || x === null ? '' : (typeof x === 'object' ? JSON.stringify(x) : x); });
  if (existingRow) sh.getRange(existingRow, 1, 1, h.length).setValues([row]);
  else sh.appendRow(row);
}
function withLock(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function bool(v) { return v === true || v === 'TRUE' || v === 'true' || v === 1; }
function now() { return new Date().toISOString(); }
function uid(p) { return p + '_' + Utilities.getUuid().replace(/-/g, '').slice(0, 16); }

// ---------------------------------------------------------
// Autentikasi
// ---------------------------------------------------------
function hashPin(pin, salt) {
  var h = salt + ':' + pin;
  for (var i = 0; i < 2000; i++) {
    h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + salt, Utilities.Charset.UTF_8));
  }
  return h;
}
function normPhone(p) { p = String(p || '').replace(/[^\d+]/g, '').replace(/^\+?62/, '0'); return p; }
function publicUser(u) {
  return { id: u.id, phone: u.phone, name: u.name, role: u.role, job: u.job, unit: u.unit, status: u.status, provinsi: u.provinsi, kabupaten: u.kabupaten, kecamatan: u.kecamatan, desa: u.desa, faskes: u.faskes, consent_share: bool(u.consent_share), consent_ai: bool(u.consent_ai) };
}
function newSession(userId) {
  var token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  var exp = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  writeRow('Sessions', { token: token, user_id: userId, created_at: now(), expires_at: exp });
  CacheService.getScriptCache().put('s:' + token, userId, 21600);
  return token;
}

function register(d) {
  var phone = normPhone(d.phone);
  if (!d.name || String(d.name).trim().length < 2) throw err('Nama wajib diisi.');
  if (!/^08\d{8,12}$/.test(phone)) throw err('Nomor HP tidak valid.');
  if (!/^\d{6}$/.test(String(d.pin || ''))) throw err('PIN harus 6 angka.');
  var role = ['keluarga', 'kader', 'nakes'].indexOf(d.role) >= 0 ? d.role : 'keluarga';
  return withLock(function () {
    var users = readAll('Users');
    if (users.some(function (u) { return String(u.phone) === phone; })) throw err('Nomor HP sudah terdaftar. Silakan masuk.');
    var salt = Utilities.getUuid();
    var u = {
      id: uid('u'), phone: phone, name: String(d.name).trim(), role: role, job: d.job || '', unit: d.unit || '',
      status: role === 'keluarga' ? 'aktif' : 'menunggu',
      provinsi: d.provinsi || '', kabupaten: d.kabupaten || '', kecamatan: d.kecamatan || '', desa: d.desa || '', faskes: d.faskes || '',
      pin_hash: hashPin(String(d.pin), salt), salt: salt, consent_share: !!d.consentShare, consent_ai: !!d.consentAI, consent_at: now(), created_at: now(), last_login: now(),
    };
    writeRow('Users', u);
    return { user: publicUser(u), token: newSession(u.id) };
  });
}

function login(d) {
  var phone = normPhone(d.phone);
  var cache = CacheService.getScriptCache(), k = 'fail:' + phone;
  var fails = +(cache.get(k) || 0);
  if (fails >= 5) throw err('Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
  var u = readAll('Users').filter(function (x) { return String(x.phone) === phone; })[0];
  if (!u || hashPin(String(d.pin || ''), u.salt) !== u.pin_hash) {
    cache.put(k, String(fails + 1), 900);
    throw err('Nomor HP atau PIN salah.');
  }
  if (u.status === 'nonaktif') throw err('Akun dinonaktifkan. Hubungi admin.');
  cache.remove(k);
  withLock(function () { u.last_login = now(); writeRow('Users', u, u._row); });
  return { user: publicUser(u), token: newSession(u.id) };
}

function requireUser(token) {
  if (!token) throw err('Sesi berakhir. Silakan masuk kembali.', 'AUTH');
  var cache = CacheService.getScriptCache();
  var userId = cache.get('s:' + token);
  if (!userId) {
    var s = readAll('Sessions').filter(function (x) { return x.token === token; })[0];
    if (!s || s.expires_at < now()) throw err('Sesi berakhir. Silakan masuk kembali.', 'AUTH');
    userId = s.user_id; cache.put('s:' + token, userId, 21600);
  }
  var u = readAll('Users').filter(function (x) { return x.id === userId; })[0];
  if (!u || u.status === 'nonaktif') throw err('Akun tidak aktif.', 'AUTH');
  return u;
}

function setConsent(user, d) {
  return withLock(function () {
    user.consent_share = !!d.share; user.consent_ai = !!d.ai; user.consent_at = now();
    writeRow('Users', user, user._row);
    audit(user, 'consent', '', 'share=' + user.consent_share + ' ai=' + user.consent_ai);
    return { ok: true };
  });
}

// ---------------------------------------------------------
// Sinkronisasi data keluarga (offline-first, "last write wins")
// ---------------------------------------------------------
var KIND = { member: 'Members', record: 'Records', screening: 'Screenings' };

function toRow(kind, p, user) {
  if (kind === 'member') return { id: p.id, user_id: user.id, name: p.name, relation: p.relation, sex: p.sex, dob: p.dob, hpht: p.hpht, delivered_at: p.delivered_at, promil: !!p.promil, cycle: p.cycle || '', blood: p.blood, jkn: p.jkn, conditions: p.conditions, allergies: p.allergies, deleted: !!p.deleted, created_at: p.created_at, updated_at: p.updated_at || now() };
  if (kind === 'record') return { id: p.id, user_id: user.id, member_id: p.member_id, type: p.type, date: p.date, values_json: JSON.stringify(p.values || {}), source: p.source || 'mandiri', created_by: p.created_by || user.id, deleted: !!p.deleted, created_at: p.created_at, updated_at: p.updated_at || now() };
  return { id: p.id, user_id: user.id, member_id: p.member_id, type: p.type, title: p.title, level: p.level, label: p.label, score: p.score, answers_json: JSON.stringify(p.answers || []), deleted: !!p.deleted, created_at: p.created_at, updated_at: p.updated_at || now() };
}
function fromRow(kind, r) {
  var o = {}; for (var k in r) if (k !== '_row') o[k] = r[k];
  if (kind === 'member') { o.promil = bool(o.promil); o.deleted = bool(o.deleted); }
  if (kind === 'record') { o.values = safeJSON(o.values_json, {}); delete o.values_json; o.deleted = bool(o.deleted); }
  if (kind === 'screening') { o.answers = safeJSON(o.answers_json, []); delete o.answers_json; o.deleted = bool(o.deleted); o.score = +o.score || 0; }
  return o;
}
function safeJSON(s, d) { try { return JSON.parse(s); } catch (e) { return d; } }

function syncData(user, d) {
  var changes = d.changes || [];
  if (changes.length > 500) throw err('Terlalu banyak perubahan dalam satu kali sinkron.');
  withLock(function () {
    var tables = {};
    ['member', 'record', 'screening'].forEach(function (k) { tables[k] = readAll(KIND[k]); });
    var myMembers = {};
    tables.member.forEach(function (m) { if (m.user_id === user.id) myMembers[m.id] = 1; });
    var taken = {}; tables.member.forEach(function (m) { taken[m.id] = 1; });
    changes.forEach(function (c) { if (c.kind === 'member' && c.payload && c.payload.id && !taken[c.payload.id]) myMembers[c.payload.id] = 'new'; });
    changes.forEach(function (c) {
      var kind = c.kind, p = c.payload; if (!KIND[kind] || !p || !p.id) return;
      if (kind !== 'member' && !myMembers[p.member_id]) return; // tolak data untuk anggota keluarga lain
      var ex = tables[kind].filter(function (x) { return x.id === p.id; })[0];
      if (ex && ex.user_id !== user.id) return; // bukan milik pengguna ini
      if (ex && String(ex.updated_at) > String(p.updated_at || '')) return; // versi server lebih baru
      var row = toRow(kind, p, user);
      writeRow(KIND[kind], row, ex ? ex._row : null);
      if (!ex) tables[kind].push(row);
    });
  });
  var since = d.since || '';
  var pick = function (kind) {
    return readAll(KIND[kind]).filter(function (x) { return x.user_id === user.id && (!since || String(x.updated_at) > since); }).map(function (r) { return fromRow(kind, r); });
  };
  return { members: pick('member'), records: pick('record'), screenings: pick('screening'), serverTime: now() };
}

// ---------------------------------------------------------
// Mode tenaga kesehatan / kader
// ---------------------------------------------------------
function requireStaff(user) {
  if (STAFF.indexOf(user.role) < 0) throw err('Fitur ini khusus kader dan tenaga kesehatan.', 'FORBIDDEN');
  if (user.status !== 'aktif') throw err('Akun Anda masih menunggu verifikasi admin puskesmas/Dinkes.', 'PENDING');
}
function sameText(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }
// Wilayah kerja: kader = desa; nakes = puskesmas atau kecamatan; admin = kabupaten (atau semua bila kosong)
function inScope(staff, fam) {
  if (!bool(fam.consent_share) || fam.role !== 'keluarga') return false;
  if (staff.role === 'admin') return !staff.kabupaten || sameText(staff.kabupaten, fam.kabupaten);
  if (!sameText(staff.kabupaten, fam.kabupaten)) return false;
  if (staff.role === 'kader') return sameText(staff.kecamatan, fam.kecamatan) && sameText(staff.desa, fam.desa);
  return sameText(staff.faskes, fam.faskes) || sameText(staff.kecamatan, fam.kecamatan);
}
function scopeLabel(u) {
  if (u.role === 'kader') return 'Desa ' + u.desa + ', ' + u.kecamatan;
  if (u.role === 'admin') return u.kabupaten || 'Semua wilayah';
  return (u.faskes || 'Kec. ' + u.kecamatan);
}

function nakesDashboard(user) {
  requireStaff(user);
  var fams = readAll('Users').filter(function (f) { return inScope(user, f); });
  var famIds = {}; fams.forEach(function (f) { famIds[f.id] = 1; });
  var members = readAll('Members').filter(function (m) { return famIds[m.user_id] && !bool(m.deleted); }).map(function (r) { return fromRow('member', r); });
  var cutoff = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
  var records = readAll('Records').filter(function (r) { return famIds[r.user_id] && !bool(r.deleted) && String(r.date) >= cutoff; }).map(function (r) { return fromRow('record', r); });
  var cutS = new Date(Date.now() - 90 * 864e5).toISOString();
  var screenings = readAll('Screenings').filter(function (r) { return famIds[r.user_id] && !bool(r.deleted) && String(r.created_at) >= cutS; }).map(function (r) { return fromRow('screening', r); });
  audit(user, 'dashboard', '', fams.length + ' keluarga');
  return {
    scope: scopeLabel(user),
    families: fams.map(function (f) { return { id: f.id, name: f.name, phone: f.phone, desa: f.desa, kecamatan: f.kecamatan }; }),
    members: members, records: records, screenings: screenings,
  };
}

function memberInScope(user, memberId) {
  requireStaff(user);
  var m = readAll('Members').filter(function (x) { return x.id === memberId; })[0];
  if (!m) throw err('Data warga tidak ditemukan.');
  var fam = readAll('Users').filter(function (x) { return x.id === m.user_id; })[0];
  if (!fam || !inScope(user, fam)) throw err('Warga ini di luar wilayah kerja Anda atau belum mengizinkan berbagi data.', 'FORBIDDEN');
  return { member: fromRow('member', m), family: fam };
}

function nakesAddRecord(user, d) {
  var r = d.record || {};
  var s = memberInScope(user, r.member_id);
  if (!r.type || !r.date) throw err('Data catatan tidak lengkap.');
  withLock(function () {
    writeRow('Records', {
      id: r.id || uid('r'), user_id: s.family.id, member_id: r.member_id, type: r.type, date: r.date, values_json: JSON.stringify(r.values || {}),
      source: 'nakes', created_by: user.id, deleted: false, created_at: now(), updated_at: now(),
    });
  });
  audit(user, 'add_record', r.member_id, r.type);
  return { ok: true };
}

function audit(user, action, memberId, detail) {
  try { sheet('Audit').appendRow([now(), user ? user.id : '', user ? user.role : '', action, memberId || '', detail || '']); } catch (e) { console.warn('audit gagal', e); }
}

// ---------------------------------------------------------
// AI (Gemini)
// ---------------------------------------------------------
var SYSTEM_PROMPT = [
  'Anda adalah "Teman AI", asisten kesehatan keluarga di aplikasi Temanii (Indonesia).',
  'Pengguna adalah keluarga awam di berbagai daerah, termasuk perdesaan. Jawab dalam Bahasa Indonesia yang sederhana, hangat, dan ringkas (maksimal ±180 kata), gunakan poin bila membantu.',
  'Aturan keselamatan:',
  '1. Anda BUKAN dokter. Jangan memberi diagnosis pasti dan jangan meresepkan obat atau dosis, kecuali menyebut program pemerintah yang umum (misal tablet tambah darah, imunisasi) dan menyarankan mengikuti petunjuk petugas.',
  '2. Bila ada tanda bahaya (perdarahan, kejang, sesak, demam pada bayi < 2 bulan, gerakan janin berkurang, sakit kepala hebat/pandangan kabur saat hamil, pikiran bunuh diri, nyeri dada, tanda stroke, dll.), MULAI jawaban dengan anjuran segera ke fasilitas kesehatan atau menelepon 119. Untuk pikiran bunuh diri, sebutkan layanan 119 ekstensi 8.',
  '3. Selalu sesuaikan dengan fase hidup dan data pada KONTEKS bila tersedia; jangan mengarang data yang tidak ada.',
  '4. Rujuk ke layanan setempat: posyandu, puskesmas, bidan desa, Posbindu, posyandu lansia. Rujuk ke Buku KIA bila relevan.',
  '5. Gunakan acuan Kemenkes RI/WHO. Bila tidak yakin, katakan tidak yakin dan sarankan bertanya ke tenaga kesehatan.',
  '6. Tolak permintaan di luar kesehatan keluarga dengan sopan.',
].join('\n');

function gemini(contents, system, maxTokens) {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('GEMINI_API_KEY');
  if (!key) throw err('Kunci AI belum diatur di server (GEMINI_API_KEY).');
  var model = props.getProperty('GEMINI_MODEL') || 'gemini-2.5-flash';
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
  var res = UrlFetchApp.fetch(url, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-goog-api-key': key },
    payload: JSON.stringify({
      system_instruction: { parts: [{ text: system }] },
      contents: contents,
      generationConfig: { temperature: 0.4, maxOutputTokens: maxTokens || 900 },
    }),
  });
  var code = res.getResponseCode(), body = safeJSON(res.getContentText(), {});
  if (code !== 200) { console.error('Gemini', code, res.getContentText()); throw err('Layanan AI sedang sibuk (' + code + '). Coba lagi sebentar.'); }
  var c = body.candidates && body.candidates[0];
  var text = c && c.content && c.content.parts ? c.content.parts.map(function (p) { return p.text || ''; }).join('') : '';
  if (!text) throw err('AI tidak memberikan jawaban. Coba ulangi dengan kalimat lain.');
  return { text: text.trim(), model: model };
}

function aiChat(user, d) {
  var q = String(d.question || '').slice(0, 1000);
  if (!q) throw err('Pertanyaan kosong.');
  rateLimit('ai:' + user.id, 40, 3600);
  var ctx = bool(user.consent_ai) && d.context ? '\n\nKONTEKS ANGGOTA KELUARGA (dari catatan Temanii):\n' + JSON.stringify(d.context) : '';
  var contents = (d.history || []).slice(-8).map(function (h) { return { role: h.role === 'user' ? 'user' : 'model', parts: [{ text: String(h.text || '').slice(0, 1500) }] }; });
  contents.push({ role: 'user', parts: [{ text: q + (d.redFlag ? '\n\n[Sistem: terdeteksi kemungkinan tanda bahaya: ' + d.redFlag + ']' : '') }] });
  var r = gemini(contents, SYSTEM_PROMPT + ctx, 900);
  try { sheet('AILog').appendRow([now(), user.id, d.memberId || '', 'chat', q, r.text.slice(0, 2000), !!d.redFlag, r.model]); } catch (e) {}
  return { text: r.text, urgent: !!d.redFlag };
}

function aiSummary(user, d) {
  var s = memberInScope(user, d.memberId);
  rateLimit('ais:' + user.id, 60, 3600);
  var m = s.member;
  var recs = readAll('Records').filter(function (r) { return r.member_id === m.id && !bool(r.deleted); }).map(function (r) { return fromRow('record', r); });
  var scr = readAll('Screenings').filter(function (r) { return r.member_id === m.id && !bool(r.deleted); }).map(function (r) { return fromRow('screening', r); });
  var stage = TemaniiRules.stageOf(m);
  var data = {
    fase: TemaniiRules.stage(stage).long, jenis_kelamin: m.sex, tgl_lahir: m.dob, kehamilan: stage === 'hamil' ? TemaniiRules.pregnancy(m.hpht) : null,
    kondisi: m.conditions, alergi: m.allergies,
    catatan_terbaru: recs.sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 25).map(function (r) { return { tgl: r.date, jenis: r.type, nilai: r.values, oleh: r.source }; }),
    skrining: scr.slice(-5).map(function (x) { return { jenis: x.title, hasil: x.label, tgl: x.created_at }; }),
    peringatan: TemaniiRules.flagsFor(m, recs, scr).map(function (f) { return f.reason; }),
    jadwal: TemaniiRules.dueItems(m, recs).slice(0, 6),
  };
  var sys = 'Anda membantu kader/bidan puskesmas di Indonesia. Buat ringkasan klinis singkat (maks 140 kata) dari data warga berikut dengan format: 1) Kondisi saat ini, 2) Temuan yang perlu perhatian, 3) Saran tindak lanjut sesuai pedoman Kemenkes (kunjungan rumah, rujukan, edukasi). Jangan menebak data yang tidak ada. Jangan sebut nama.';
  var r = gemini([{ role: 'user', parts: [{ text: JSON.stringify(data) }] }], sys, 700);
  audit(user, 'ai_summary', m.id, '');
  try { sheet('AILog').appendRow([now(), user.id, m.id, 'summary', '', r.text.slice(0, 2000), false, r.model]); } catch (e) {}
  return { text: r.text };
}

// ---------------------------------------------------------
// Konten (CMS sederhana) & administrasi petugas
// ---------------------------------------------------------
function requireAdmin(user) {
  if (user.role !== 'admin' || user.status !== 'aktif') throw err('Fitur ini khusus admin.', 'FORBIDDEN');
}
function contentList(user) {
  var admin = user.role === 'admin';
  var items = readAll('Content').filter(function (r) { return admin || (r.status === 'published' && !bool(r.deleted)); }).map(function (r) {
    var o = safeJSON(r.data_json, {});
    o.id = r.id; o.kind = r.kind; o.status = r.status; o.deleted = bool(r.deleted); o.updated_at = r.updated_at;
    return o;
  });
  return { items: items, serverTime: now() };
}
function contentSave(user, d) {
  requireAdmin(user);
  var it = d.item || {};
  if (!it.id || ['banner', 'article', 'course', 'module'].indexOf(it.kind) < 0) throw err('Konten tidak valid.');
  var json = JSON.stringify(it);
  if (json.length > 45000) throw err('Konten terlalu besar untuk satu sel (maks ±45.000 karakter). Pecah modul menjadi beberapa modul.');
  return withLock(function () {
    var ex = readAll('Content').filter(function (r) { return r.id === it.id; })[0];
    writeRow('Content', { id: it.id, kind: it.kind, stage: it.stage || '', title: it.title || '', status: it.status || 'draft', order: it.order || '', data_json: json, deleted: !!it.deleted, updated_at: now(), updated_by: user.id }, ex ? ex._row : null);
    audit(user, it.deleted ? 'content_delete' : 'content_save', '', it.kind + ':' + it.id);
    return { ok: true };
  });
}
function adminUsers(user) {
  requireAdmin(user);
  var list = readAll('Users').filter(function (u) { return STAFF.indexOf(u.role) >= 0 && u.id !== user.id && (!user.kabupaten || sameText(user.kabupaten, u.kabupaten)); });
  return { users: list.map(function (u) { var p = publicUser(u); p.created_at = u.created_at; return p; }) };
}
function adminUserSet(user, d) {
  requireAdmin(user);
  if (['aktif', 'nonaktif', 'menunggu'].indexOf(d.status) < 0) throw err('Status tidak valid.');
  return withLock(function () {
    var u = readAll('Users').filter(function (x) { return x.id === d.id; })[0];
    if (!u || STAFF.indexOf(u.role) < 0) throw err('Akun petugas tidak ditemukan.');
    if (user.kabupaten && !sameText(user.kabupaten, u.kabupaten)) throw err('Akun di luar wilayah Anda.', 'FORBIDDEN');
    u.status = d.status; writeRow('Users', u, u._row);
    audit(user, 'user_status', '', u.id + '=' + d.status);
    return { ok: true };
  });
}

function rateLimit(key, max, sec) {
  var c = CacheService.getScriptCache(); var n = +(c.get(key) || 0);
  if (n >= max) throw err('Batas penggunaan AI tercapai. Coba lagi nanti.');
  c.put(key, String(n + 1), sec);
}

// ---------------------------------------------------------
// Utilitas admin (jalankan dari editor atau menu Spreadsheet)
// ---------------------------------------------------------
function setup() {
  var book = ss();
  Object.keys(SHEETS).forEach(function (name) {
    var sh = book.getSheetByName(name) || book.insertSheet(name);
    var h = SHEETS[name];
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#EFEAFD');
    sh.setFrozenRows(1);
    // simpan semua sebagai teks agar tanggal/nomor HP tidak diubah otomatis oleh Sheets
    sh.getRange(1, 1, sh.getMaxRows(), h.length).setNumberFormat('@');
  });
  var def = book.getSheetByName('Sheet1') || book.getSheetByName('Lembar1');
  if (def && book.getSheets().length > 1 && def.getLastRow() === 0) book.deleteSheet(def);
  // lindungi kolom PIN
  var u = book.getSheetByName('Users');
  u.hideColumns(SHEETS.Users.indexOf('pin_hash') + 1, 2);
  return 'Setup selesai';
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Temanii')
    .addItem('1. Siapkan sheet (setup)', 'setup')
    .addItem('2. Atur kunci AI Gemini', 'menuSetKey')
    .addItem('Verifikasi akun kader/nakes terpilih', 'menuApprove')
    .addItem('Jadikan admin (baris terpilih)', 'menuMakeAdmin')
    .addItem('Hapus sesi kedaluwarsa', 'cleanupSessions')
    .addToUi();
}
function menuSetKey() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Kunci API Gemini', 'Tempel kunci dari aistudio.google.com (disimpan di Script Properties, tidak terlihat di sheet).', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() === ui.Button.OK && r.getResponseText()) { PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', r.getResponseText().trim()); ui.alert('Kunci AI disimpan.'); }
}
function menuApprove() { setSelectedUser({ status: 'aktif' }, 'diverifikasi'); }
function menuMakeAdmin() { setSelectedUser({ role: 'admin', status: 'aktif' }, 'dijadikan admin'); }
function setSelectedUser(patch, label) {
  var sh = SpreadsheetApp.getActiveSheet(); var ui = SpreadsheetApp.getUi();
  if (sh.getName() !== 'Users') return ui.alert('Buka sheet Users dan pilih baris akun terlebih dahulu.');
  var row = sh.getActiveRange().getRow(); if (row < 2) return ui.alert('Pilih baris akun (bukan judul).');
  var h = SHEETS.Users;
  Object.keys(patch).forEach(function (k) { sh.getRange(row, h.indexOf(k) + 1).setValue(patch[k]); });
  ui.alert('Akun ' + sh.getRange(row, h.indexOf('name') + 1).getValue() + ' ' + label + '.');
}
function cleanupSessions() {
  var sh = sheet('Sessions'); var rows = readAll('Sessions'); var t = now();
  for (var i = rows.length - 1; i >= 0; i--) if (rows[i].expires_at < t) sh.deleteRow(rows[i]._row);
}
