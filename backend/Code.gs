/**
 * =========================================================
 * TEMANII — Backend Google Apps Script (v4)
 * Database : Google Spreadsheet (satu file, beberapa sheet)
 * Email    : MailApp (kode verifikasi/OTP)
 * AI       : Google Gemini API (kunci di Script Properties)
 *
 * Pasang  : lihat docs/PANDUAN-BACKEND.md
 * Pasangan: Rules.gs (salinan assets/js/rules.js)
 * Setelah memperbarui kode: jalankan setup() sekali, lalu
 * Terapkan → Kelola deployment → Edit → Versi baru.
 * =========================================================
 */

var APP = { name: 'Temanii API', version: '4.0.0' };

// Kolom baru SELALU ditambahkan di akhir agar data lama tetap aman.
var SHEETS = {
  Users: ['id', 'phone', 'name', 'role', 'job', 'unit', 'status', 'provinsi', 'kabupaten', 'kecamatan', 'desa', 'faskes', 'pin_hash', 'salt', 'consent_share', 'consent_ai', 'consent_at', 'created_at', 'last_login', 'email', 'username', 'pass_hash', 'email_verified', 'fails', 'locked_until'],
  Sessions: ['token', 'user_id', 'created_at', 'expires_at'],
  Devices: ['device_id', 'user_id', 'token_hash', 'pin_hash', 'salt', 'fails', 'name', 'created_at', 'last_used', 'revoked'],
  Members: ['id', 'user_id', 'name', 'relation', 'sex', 'dob', 'hpht', 'delivered_at', 'promil', 'cycle', 'blood', 'jkn', 'conditions', 'allergies', 'deleted', 'created_at', 'updated_at', 'locked', 'lock_meta'],
  Records: ['id', 'user_id', 'member_id', 'type', 'date', 'values_json', 'source', 'created_by', 'deleted', 'created_at', 'updated_at'],
  Screenings: ['id', 'user_id', 'member_id', 'type', 'title', 'level', 'label', 'score', 'answers_json', 'deleted', 'created_at', 'updated_at'],
  Shares: ['id', 'owner_id', 'member_id', 'companion_id', 'perm', 'status', 'code', 'expires_at', 'created_at', 'updated_at'],
  AILog: ['ts', 'user_id', 'member_id', 'kind', 'question', 'answer', 'urgent', 'model'],
  Audit: ['ts', 'actor_id', 'actor_role', 'action', 'target_member', 'detail'],
  Content: ['id', 'kind', 'stage', 'title', 'status', 'order', 'data_json', 'deleted', 'updated_at', 'updated_by'],
};
var SESSION_DAYS = 30;
var STAFF = ['kader', 'nakes', 'admin'];
var PUBLIC = { 'ping': 1, 'auth.check': 1, 'auth.otp.send': 1, 'auth.register': 1, 'auth.login': 1, 'auth.pin.login': 1, 'auth.reset.send': 1, 'auth.reset': 1 };

// ---------------------------------------------------------
// Entry points
// ---------------------------------------------------------
function doGet() {
  return json({ ok: true, data: { name: APP.name, version: APP.version, time: new Date().toISOString(), ready: isReady() } });
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (x) { return json({ ok: false, error: 'Format permintaan tidak valid.' }); }
  var action = req.action, data = req.data || {};
  try {
    var user = PUBLIC[action] ? null : requireUser(req.token);
    var out;
    switch (action) {
      case 'ping': out = { name: APP.name, version: APP.version, ready: isReady(), ai: !!prop('GEMINI_API_KEY'), mail: mailQuota() }; break;
      case 'auth.check': out = checkAvailable(data); break;
      case 'auth.otp.send': out = otpSendRegister(data); break;
      case 'auth.register': out = register(data); break;
      case 'auth.login': out = login(data); break;
      case 'auth.pin.set': out = pinSet(user, data); break;
      case 'auth.pin.login': out = pinLogin(data); break;
      case 'auth.reset.send': out = resetSend(data); break;
      case 'auth.reset': out = resetPassword(data); break;
      case 'auth.password': out = changePassword(user, data); break;
      case 'auth.logout': out = logout(user, data, req.token); break;
      case 'user.consent': out = setConsent(user, data); break;
      case 'user.update': out = updateProfile(user, data); break;
      case 'sync': out = syncData(user, data); break;
      case 'share.create': out = shareCreate(user, data); break;
      case 'share.accept': out = shareAccept(user, data); break;
      case 'share.list': out = shareList(user); break;
      case 'share.revoke': out = shareRevoke(user, data); break;
      case 'content.list': out = contentList(user); break;
      case 'nakes.dashboard': out = nakesDashboard(user); break;
      case 'nakes.addRecord': out = nakesAddRecord(user, data); break;
      case 'nakes.audit': audit(user, data.action || 'view', data.memberId, ''); out = { ok: true }; break;
      case 'ai.chat': out = aiChat(user, data); break;
      case 'ai.summary': out = aiSummary(user, data); break;
      case 'ai.test': requireAdmin(user); out = aiTest(); break;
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
function prop(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function isReady() { try { return !!ss().getSheetByName('Devices') && !!ss().getSheetByName('Shares'); } catch (e) { return false; } }
function mailQuota() { try { return MailApp.getRemainingDailyQuota(); } catch (e) { return -1; } }

// ---------------------------------------------------------
// Penyimpanan (Spreadsheet)
// ---------------------------------------------------------
function ss() {
  var id = prop('SPREADSHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}
function sheet(name) {
  var sh = ss().getSheetByName(name);
  if (!sh) throw err('Server belum siap: sheet "' + name + '" belum ada. Admin perlu menjalankan setup() di Apps Script.', 'SETUP');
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
function lc(s) { return String(s || '').trim().toLowerCase(); }
function safeJSON(s, d) { try { return JSON.parse(s); } catch (e) { return d; } }

// ---------------------------------------------------------
// Keamanan dasar: hash, OTP, batas percobaan
// ---------------------------------------------------------
function hashSecret(secret, salt) {
  var h = salt + ':' + secret;
  for (var i = 0; i < 2000; i++) h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + salt, Utilities.Charset.UTF_8));
  return h;
}
function sha(s) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8)); }
function rateLimit(key, max, sec, msg) {
  var c = CacheService.getScriptCache(); var n = +(c.get(key) || 0);
  if (n >= max) throw err(msg || 'Terlalu banyak percobaan. Coba lagi nanti.', 'RATE');
  c.put(key, String(n + 1), sec);
}
function normPhone(p) { return String(p || '').replace(/[^\d+]/g, '').replace(/^\+?62/, '0'); }
function maskEmail(e) { var p = String(e).split('@'); return p[0].slice(0, 2) + '•••@' + (p[1] || ''); }
function validEmail(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || '')); }
function validPassword(p) { p = String(p || ''); return p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p); }

function otpIssue(purpose, email, name) {
  rateLimit('otps:' + lc(email), 5, 3600, 'Kode sudah dikirim beberapa kali. Coba lagi dalam 1 jam.');
  var code = String(Math.floor(100000 + Math.random() * 900000));
  CacheService.getScriptCache().put('otp:' + purpose + ':' + lc(email), JSON.stringify({ h: sha(code + lc(email)), t: 0 }), 600);
  var titles = { register: 'Kode verifikasi pendaftaran', device: 'Kode masuk dari perangkat baru', reset: 'Kode atur ulang kata sandi' };
  var html = '<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:1px solid #eee;border-radius:16px">'
    + '<div style="font-size:20px;font-weight:800;color:#5B2BE0">Temanii</div>'
    + '<p>Halo' + (name ? ' ' + name : '') + ',</p><p>' + (titles[purpose] || 'Kode verifikasi') + ' Anda:</p>'
    + '<div style="font-size:32px;font-weight:800;letter-spacing:8px;background:#F4F2F9;padding:14px;border-radius:12px;text-align:center">' + code + '</div>'
    + '<p style="color:#666;font-size:13px">Berlaku 10 menit. Jangan berikan kode ini kepada siapa pun, termasuk petugas Temanii.</p>'
    + '<p style="color:#666;font-size:13px">Bila Anda tidak meminta kode ini, abaikan email ini.</p></div>';
  MailApp.sendEmail({ to: email, subject: 'Temanii: ' + (titles[purpose] || 'Kode verifikasi') + ' ' + code, htmlBody: html, name: 'Temanii' });
  return maskEmail(email);
}
function otpVerify(purpose, email, code) {
  var c = CacheService.getScriptCache(), k = 'otp:' + purpose + ':' + lc(email);
  var o = safeJSON(c.get(k), null);
  if (!o) throw err('Kode sudah kedaluwarsa. Minta kode baru.', 'OTP');
  if (o.t >= 5) { c.remove(k); throw err('Terlalu banyak salah. Minta kode baru.', 'OTP'); }
  if (o.h !== sha(String(code || '').trim() + lc(email))) { o.t++; c.put(k, JSON.stringify(o), 600); throw err('Kode verifikasi salah.', 'OTP'); }
  c.remove(k);
}

// ---------------------------------------------------------
// Akun: daftar, masuk, PIN perangkat, lupa sandi
// ---------------------------------------------------------
function publicUser(u) {
  return { id: u.id, phone: u.phone, email: u.email, username: u.username, name: u.name, role: u.role, job: u.job, unit: u.unit, status: u.status, provinsi: u.provinsi, kabupaten: u.kabupaten, kecamatan: u.kecamatan, desa: u.desa, faskes: u.faskes, consent_share: bool(u.consent_share), consent_ai: bool(u.consent_ai) };
}
function newSession(userId) {
  var token = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  writeRow('Sessions', { token: sha(token), user_id: userId, created_at: now(), expires_at: new Date(Date.now() + SESSION_DAYS * 864e5).toISOString() });
  CacheService.getScriptCache().put('s:' + sha(token), userId, 21600);
  return token;
}
function findUser(identifier) {
  var id = lc(identifier), ph = normPhone(identifier);
  return readAll('Users').filter(function (u) {
    return (u.email && lc(u.email) === id) || (u.username && lc(u.username) === id) || (/^0\d{8,13}$/.test(ph) && String(u.phone) === ph);
  })[0];
}
function checkAvailable(d) {
  rateLimit('chk:' + lc(d.value), 30, 600);
  var v = lc(d.value), users = readAll('Users');
  var taken = users.some(function (u) {
    if (d.field === 'email') return lc(u.email) === v;
    if (d.field === 'username') return lc(u.username) === v;
    if (d.field === 'phone') return String(u.phone) === normPhone(d.value);
    return false;
  });
  return { available: !taken };
}
function validateNew(d, users) {
  var phone = normPhone(d.phone);
  if (!d.name || String(d.name).trim().length < 2) throw err('Nama wajib diisi.');
  if (!/^08\d{8,12}$/.test(phone)) throw err('Nomor HP tidak valid.');
  if (!validEmail(d.email)) throw err('Alamat email tidak valid.');
  if (!/^[a-z0-9._]{4,20}$/.test(lc(d.username))) throw err('Username 4–20 karakter: huruf kecil, angka, titik, atau garis bawah.');
  if (!validPassword(d.password)) throw err('Kata sandi minimal 8 karakter dan memuat huruf serta angka.');
  users.forEach(function (u) {
    if (String(u.phone) === phone) throw err('Nomor HP sudah terdaftar. Silakan masuk.');
    if (lc(u.email) === lc(d.email)) throw err('Email sudah terdaftar. Silakan masuk.');
    if (lc(u.username) === lc(d.username)) throw err('Username sudah dipakai. Pilih yang lain.');
  });
  return phone;
}
function otpSendRegister(d) {
  if (d.purpose !== 'register') throw err('Permintaan kode tidak valid.');
  validateNew(d, readAll('Users'));
  return { email: otpIssue('register', d.email, d.name) };
}
function register(d) {
  var role = ['keluarga', 'kader', 'nakes'].indexOf(d.role) >= 0 ? d.role : 'keluarga';
  var phone = validateNew(d, readAll('Users'));
  otpVerify('register', d.email, d.otp);
  return withLock(function () {
    validateNew(d, readAll('Users')); // cek ulang di dalam kunci
    var salt = Utilities.getUuid();
    var u = {
      id: uid('u'), phone: phone, email: lc(d.email), username: lc(d.username), name: String(d.name).trim(), role: role, job: d.job || '', unit: d.unit || '',
      status: role === 'keluarga' ? 'aktif' : 'menunggu', provinsi: d.provinsi || '', kabupaten: d.kabupaten || '', kecamatan: d.kecamatan || '', desa: d.desa || '', faskes: d.faskes || '',
      pass_hash: hashSecret(String(d.password), salt), salt: salt, email_verified: true, fails: 0,
      consent_share: !!d.consentShare, consent_ai: !!d.consentAI, consent_at: now(), created_at: now(), last_login: now(),
    };
    writeRow('Users', u);
    trustDevice(u.id, d.deviceId);
    audit(u, 'register', '', role);
    return { user: publicUser(u), token: newSession(u.id) };
  });
}
function checkPassword(u, password) {
  if (u.pass_hash) return hashSecret(String(password || ''), u.salt) === u.pass_hash;
  return !!u.pin_hash && hashSecret(String(password || ''), u.salt) === u.pin_hash; // akun lama (v2/v3) memakai PIN sebagai sandi
}
function knownDevice(userId, deviceId) {
  if (!deviceId) return false;
  return readAll('Devices').some(function (x) { return x.device_id === deviceId && x.user_id === userId; });
}
function trustDevice(userId, deviceId) {
  if (!deviceId || knownDevice(userId, deviceId)) return;
  writeRow('Devices', { device_id: deviceId, user_id: userId, token_hash: '', pin_hash: '', salt: '', fails: 0, name: '', created_at: now(), last_used: now(), revoked: true });
}
function login(d) {
  rateLimit('login:' + lc(d.identifier), 20, 900);
  var u = findUser(d.identifier);
  if (!u) throw err('Akun tidak ditemukan. Periksa nomor HP, email, atau username.');
  if (u.status === 'nonaktif') throw err('Akun dinonaktifkan. Hubungi admin.');
  if (u.locked_until && u.locked_until > now()) throw err('Akun dikunci sementara karena terlalu banyak salah sandi. Coba lagi setelah 15 menit, atau pakai Lupa kata sandi.');
  if (!checkPassword(u, d.password)) {
    withLock(function () { u.fails = (+u.fails || 0) + 1; if (u.fails >= 5) { u.locked_until = new Date(Date.now() + 15 * 60000).toISOString(); u.fails = 0; } writeRow('Users', u, u._row); });
    throw err('Kata sandi salah.');
  }
  // perangkat baru → verifikasi email (bila akun punya email)
  if (u.email && !knownDevice(u.id, d.deviceId)) {
    if (!d.otp) return { needOtp: true, email: otpIssue('device', u.email, u.name) };
    otpVerify('device', u.email, d.otp);
  }
  withLock(function () { u.fails = 0; u.locked_until = ''; u.last_login = now(); writeRow('Users', u, u._row); trustDevice(u.id, d.deviceId); });
  return { user: publicUser(u), token: newSession(u.id), legacy: !u.pass_hash };
}
function pinSet(user, d) {
  if (!/^\d{6}$/.test(String(d.pin || ''))) throw err('PIN harus 6 angka.');
  if (/^(\d)\1{5}$/.test(d.pin) || '0123456789'.indexOf(d.pin) >= 0 || '9876543210'.indexOf(d.pin) >= 0) throw err('PIN terlalu mudah ditebak. Hindari angka berulang atau berurutan.');
  if (!d.deviceId) throw err('Perangkat tidak dikenali.');
  return withLock(function () {
    var token = Utilities.getUuid() + Utilities.getUuid();
    var salt = Utilities.getUuid();
    var ex = readAll('Devices').filter(function (x) { return x.device_id === d.deviceId && x.user_id === user.id; })[0];
    writeRow('Devices', { device_id: d.deviceId, user_id: user.id, token_hash: sha(token), pin_hash: hashSecret(String(d.pin), salt), salt: salt, fails: 0, name: String(d.name || '').slice(0, 60), created_at: ex ? ex.created_at : now(), last_used: now(), revoked: false }, ex ? ex._row : null);
    return { deviceToken: token };
  });
}
function pinLogin(d) {
  rateLimit('pin:' + d.deviceId, 30, 900);
  var dev = readAll('Devices').filter(function (x) { return x.device_id === d.deviceId && x.token_hash && x.token_hash === sha(d.deviceToken || ''); })[0];
  if (!dev || bool(dev.revoked)) throw err('PIN di perangkat ini sudah tidak berlaku. Silakan masuk dengan kata sandi.', 'PIN_RESET');
  var u = readAll('Users').filter(function (x) { return x.id === dev.user_id; })[0];
  if (!u || u.status === 'nonaktif') throw err('Akun tidak aktif.', 'PIN_RESET');
  if (hashSecret(String(d.pin || ''), dev.salt) !== dev.pin_hash) {
    var left = 0;
    withLock(function () { dev.fails = (+dev.fails || 0) + 1; left = 5 - dev.fails; if (dev.fails >= 5) dev.revoked = true; writeRow('Devices', dev, dev._row); });
    if (left <= 0) throw err('PIN salah 5 kali. Demi keamanan, masuk kembali dengan kata sandi.', 'PIN_RESET');
    throw err('PIN salah. Sisa ' + left + ' kesempatan.', 'PIN');
  }
  withLock(function () { dev.fails = 0; dev.last_used = now(); writeRow('Devices', dev, dev._row); u.last_login = now(); writeRow('Users', u, u._row); });
  return { user: publicUser(u), token: newSession(u.id) };
}
function resetSend(d) {
  rateLimit('rs:' + lc(d.identifier), 5, 3600);
  var u = findUser(d.identifier);
  if (!u || !u.email) throw err('Akun dengan data tersebut tidak ditemukan atau belum memiliki email. Hubungi kader/admin untuk bantuan.');
  return { email: otpIssue('reset', u.email, u.name) };
}
function resetPassword(d) {
  var u = findUser(d.identifier);
  if (!u || !u.email) throw err('Akun tidak ditemukan.');
  if (!validPassword(d.password)) throw err('Kata sandi minimal 8 karakter dan memuat huruf serta angka.');
  otpVerify('reset', u.email, d.otp);
  return withLock(function () {
    u.salt = Utilities.getUuid(); u.pass_hash = hashSecret(String(d.password), u.salt); u.pin_hash = ''; u.fails = 0; u.locked_until = '';
    writeRow('Users', u, u._row);
    readAll('Devices').forEach(function (x) { if (x.user_id === u.id && !bool(x.revoked)) { x.revoked = true; x.token_hash = ''; writeRow('Devices', x, x._row); } });
    trustDevice(u.id, d.deviceId);
    audit(u, 'password_reset', '', '');
    return { user: publicUser(u), token: newSession(u.id) };
  });
}
function changePassword(user, d) {
  if (!checkPassword(user, d.old)) throw err('Kata sandi lama salah.');
  if (!validPassword(d.password)) throw err('Kata sandi minimal 8 karakter dan memuat huruf serta angka.');
  return withLock(function () { user.salt = Utilities.getUuid(); user.pass_hash = hashSecret(String(d.password), user.salt); user.pin_hash = ''; writeRow('Users', user, user._row); return { ok: true }; });
}
function logout(user, d, token) {
  withLock(function () {
    readAll('Devices').forEach(function (x) { if (x.user_id === user.id && x.device_id === d.deviceId && x.token_hash) { x.token_hash = ''; x.revoked = true; writeRow('Devices', x, x._row); } });
    var t = sha(token); var sh = sheet('Sessions');
    readAll('Sessions').filter(function (s) { return s.token === t; }).reverse().forEach(function (s) { sh.deleteRow(s._row); });
  });
  CacheService.getScriptCache().remove('s:' + sha(token));
  return { ok: true };
}
function requireUser(token) {
  if (!token) throw err('Sesi berakhir. Silakan masuk kembali.', 'AUTH');
  var cache = CacheService.getScriptCache(), t = sha(token);
  var userId = cache.get('s:' + t);
  if (!userId) {
    var s = readAll('Sessions').filter(function (x) { return x.token === t || x.token === token; })[0];
    if (!s || s.expires_at < now()) throw err('Sesi berakhir. Silakan masuk kembali.', 'AUTH');
    userId = s.user_id; cache.put('s:' + t, userId, 21600);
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
function updateProfile(user, d) {
  return withLock(function () {
    ['name', 'kabupaten', 'kecamatan', 'desa', 'faskes'].forEach(function (k) { if (d[k] !== undefined) user[k] = String(d[k]).trim(); });
    writeRow('Users', user, user._row);
    return { user: publicUser(user) };
  });
}

// ---------------------------------------------------------
// Sinkronisasi data keluarga + data yang didampingi
// ---------------------------------------------------------
var KIND = { member: 'Members', record: 'Records', screening: 'Screenings' };
function toRow(kind, p, ownerId, actorId) {
  if (kind === 'member') return { id: p.id, user_id: ownerId, name: p.name, relation: p.relation, sex: p.sex, dob: p.dob, hpht: p.hpht, delivered_at: p.delivered_at, promil: !!p.promil, cycle: p.cycle || '', blood: p.blood, jkn: p.jkn, conditions: p.conditions, allergies: p.allergies, deleted: !!p.deleted, created_at: p.created_at, updated_at: p.updated_at || now(), locked: !!p.locked, lock_meta: p.lock_meta ? JSON.stringify(p.lock_meta) : '' };
  if (kind === 'record') return { id: p.id, user_id: ownerId, member_id: p.member_id, type: p.type, date: p.date, values_json: JSON.stringify(p.enc ? { _enc: p.enc } : (p.values || {})), source: p.source || 'mandiri', created_by: p.created_by || actorId, deleted: !!p.deleted, created_at: p.created_at, updated_at: p.updated_at || now() };
  return { id: p.id, user_id: ownerId, member_id: p.member_id, type: p.type, title: p.title, level: p.enc ? '' : p.level, label: p.enc ? '' : p.label, score: p.enc ? '' : p.score, answers_json: JSON.stringify(p.enc ? { _enc: p.enc } : (p.answers || [])), deleted: !!p.deleted, created_at: p.created_at, updated_at: p.updated_at || now() };
}
function fromRow(kind, r) {
  var o = {}; for (var k in r) if (k !== '_row') o[k] = r[k];
  if (kind === 'member') { o.promil = bool(o.promil); o.deleted = bool(o.deleted); o.locked = bool(o.locked); o.lock_meta = safeJSON(o.lock_meta, null); }
  if (kind === 'record') { var v = safeJSON(o.values_json, {}); if (v && v._enc) { o.enc = v._enc; o.values = null; } else o.values = v; delete o.values_json; o.deleted = bool(o.deleted); }
  if (kind === 'screening') { var a = safeJSON(o.answers_json, []); if (a && a._enc) { o.enc = a._enc; o.answers = null; } else o.answers = a; delete o.answers_json; o.deleted = bool(o.deleted); o.score = +o.score || 0; }
  return o;
}
function activeShares(userId) {
  return readAll('Shares').filter(function (s) { return s.companion_id === userId && s.status === 'aktif'; });
}
function syncData(user, d) {
  var changes = d.changes || [];
  if (changes.length > 500) throw err('Terlalu banyak perubahan dalam satu kali sinkron.');
  var shares = activeShares(user.id);
  var sharedPerm = {}; shares.forEach(function (s) { sharedPerm[s.member_id] = s; });
  withLock(function () {
    var tables = {};
    ['member', 'record', 'screening'].forEach(function (k) { tables[k] = readAll(KIND[k]); });
    var owner = {}; tables.member.forEach(function (m) { owner[m.id] = m.user_id; });
    changes.forEach(function (c) { if (c.kind === 'member' && c.payload && c.payload.id && !owner[c.payload.id]) owner[c.payload.id] = user.id; });
    changes.forEach(function (c) {
      var kind = c.kind, p = c.payload; if (!KIND[kind] || !p || !p.id) return;
      var ownerId;
      if (kind === 'member') { if (owner[p.id] !== user.id) return; ownerId = user.id; } // pendamping tidak mengubah profil
      else {
        var mo = owner[p.member_id];
        if (mo === user.id) ownerId = user.id;
        else if (sharedPerm[p.member_id] && sharedPerm[p.member_id].perm === 'catat' && mo === sharedPerm[p.member_id].owner_id) ownerId = mo;
        else return;
      }
      var ex = tables[kind].filter(function (x) { return x.id === p.id; })[0];
      if (ex && ex.user_id !== ownerId) return;
      if (ex && String(ex.updated_at) > String(p.updated_at || '')) return;
      var row = toRow(kind, p, ownerId, user.id);
      writeRow(KIND[kind], row, ex ? ex._row : null);
      if (!ex) tables[kind].push(row);
    });
  });
  var since = d.since || '';
  var sharedIds = {}; shares.forEach(function (s) { sharedIds[s.member_id] = s; });
  var ownerNames = {}; readAll('Users').forEach(function (u) { ownerNames[u.id] = u.name; });
  var mine = function (x) { return x.user_id === user.id || sharedIds[x.member_id] || sharedIds[x.id]; };
  var pick = function (kind) {
    return readAll(KIND[kind]).filter(function (x) { return (kind === 'member' ? (x.user_id === user.id || sharedIds[x.id]) : mine(x)) && (!since || String(x.updated_at) > since || (kind === 'member' && sharedIds[x.id])); }).map(function (r) {
      var o = fromRow(kind, r);
      if (kind === 'member' && sharedIds[o.id]) o.shared = { share_id: sharedIds[o.id].id, owner_id: o.user_id, owner_name: ownerNames[o.user_id] || '', perm: sharedIds[o.id].perm };
      return o;
    });
  };
  return { members: pick('member'), records: pick('record'), screenings: pick('screening'), sharedIds: Object.keys(sharedIds), serverTime: now() };
}

// ---------------------------------------------------------
// Pendamping (companion): undangan berbasis kode
// ---------------------------------------------------------
function shareCreate(user, d) {
  var m = readAll('Members').filter(function (x) { return x.id === d.memberId && x.user_id === user.id && !bool(x.deleted); })[0];
  if (!m) throw err('Anggota keluarga tidak ditemukan. Sinkronkan data terlebih dahulu.');
  var perm = d.perm === 'catat' ? 'catat' : 'lihat';
  var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', code = '';
  for (var i = 0; i < 6; i++) code += abc.charAt(Math.floor(Math.random() * abc.length));
  return withLock(function () {
    var s = { id: uid('sh'), owner_id: user.id, member_id: m.id, companion_id: '', perm: perm, status: 'menunggu', code: code, expires_at: new Date(Date.now() + 48 * 3600e3).toISOString(), created_at: now(), updated_at: now() };
    writeRow('Shares', s); audit(user, 'share_create', m.id, perm);
    return { code: code, expires_at: s.expires_at };
  });
}
function shareAccept(user, d) {
  rateLimit('shc:' + user.id, 10, 3600);
  var code = String(d.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return withLock(function () {
    var s = readAll('Shares').filter(function (x) { return x.code === code && x.status === 'menunggu'; })[0];
    if (!s || s.expires_at < now()) throw err('Kode undangan tidak berlaku atau sudah kedaluwarsa.');
    if (s.owner_id === user.id) throw err('Anda tidak bisa mendampingi anggota keluarga sendiri dengan kode ini.');
    s.companion_id = user.id; s.status = 'aktif'; s.code = ''; s.updated_at = now();
    writeRow('Shares', s, s._row); audit(user, 'share_accept', s.member_id, s.perm);
    var m = readAll('Members').filter(function (x) { return x.id === s.member_id; })[0];
    return { memberName: m ? m.name : '', perm: s.perm };
  });
}
function shareList(user) {
  var users = {}; readAll('Users').forEach(function (u) { users[u.id] = u; });
  var mem = {}; readAll('Members').forEach(function (m) { mem[m.id] = m; });
  var all = readAll('Shares').filter(function (s) { return s.status !== 'dicabut' && (s.owner_id === user.id || s.companion_id === user.id); });
  var map = function (s) { return { id: s.id, member_id: s.member_id, member_name: (mem[s.member_id] || {}).name || '', perm: s.perm, status: s.status, code: s.owner_id === user.id && s.status === 'menunggu' ? s.code : '', expires_at: s.expires_at, owner_name: (users[s.owner_id] || {}).name || '', companion_name: (users[s.companion_id] || {}).name || '' }; };
  return { given: all.filter(function (s) { return s.owner_id === user.id; }).map(map), received: all.filter(function (s) { return s.companion_id === user.id; }).map(map) };
}
function shareRevoke(user, d) {
  return withLock(function () {
    var s = readAll('Shares').filter(function (x) { return x.id === d.id; })[0];
    if (!s || (s.owner_id !== user.id && s.companion_id !== user.id)) throw err('Akses pendamping tidak ditemukan.');
    s.status = 'dicabut'; s.updated_at = now(); writeRow('Shares', s, s._row); audit(user, 'share_revoke', s.member_id, '');
    return { ok: true };
  });
}

// ---------------------------------------------------------
// Mode tenaga kesehatan / kader
// ---------------------------------------------------------
function requireStaff(user) {
  if (STAFF.indexOf(user.role) < 0) throw err('Fitur ini khusus kader dan tenaga kesehatan.', 'FORBIDDEN');
  if (user.status !== 'aktif') throw err('Akun Anda masih menunggu verifikasi admin puskesmas/Dinkes.', 'PENDING');
}
function sameText(a, b) { return lc(a) === lc(b); }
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
  var records = readAll('Records').filter(function (r) { return famIds[r.user_id] && !bool(r.deleted) && String(r.date) >= cutoff; }).map(function (r) { return fromRow('record', r); }).filter(function (r) { return !r.enc; });
  var cutS = new Date(Date.now() - 90 * 864e5).toISOString();
  var screenings = readAll('Screenings').filter(function (r) { return famIds[r.user_id] && !bool(r.deleted) && String(r.created_at) >= cutS; }).map(function (r) { return fromRow('screening', r); }).filter(function (r) { return !r.enc; });
  audit(user, 'dashboard', '', fams.length + ' keluarga');
  return { scope: scopeLabel(user), families: fams.map(function (f) { return { id: f.id, name: f.name, phone: f.phone, desa: f.desa, kecamatan: f.kecamatan }; }), members: members, records: records, screenings: screenings };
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
    writeRow('Records', { id: r.id || uid('r'), user_id: s.family.id, member_id: r.member_id, type: r.type, date: r.date, values_json: JSON.stringify(r.values || {}), source: 'nakes', created_by: user.id, deleted: false, created_at: now(), updated_at: now() });
  });
  audit(user, 'add_record', r.member_id, r.type);
  return { ok: true };
}
function audit(user, action, memberId, detail) {
  try { sheet('Audit').appendRow([now(), user ? user.id : '', user ? user.role : '', action, memberId || '', detail || '']); } catch (e) { console.warn('audit gagal', e); }
}

// ---------------------------------------------------------
// AI (Gemini) — dengan cadangan model otomatis
// ---------------------------------------------------------
var SYSTEM_PROMPT = [
  'Anda adalah "Teman AI", asisten kesehatan keluarga di aplikasi Temanii (Indonesia).',
  'Pengguna adalah keluarga awam di berbagai daerah, termasuk perdesaan dan lansia. Jawab dalam Bahasa Indonesia yang sederhana, hangat, dan ringkas (sekitar 80–180 kata). Gunakan butir "- " bila membantu dan **tebal** untuk hal penting.',
  'Aturan keselamatan:',
  '1. Anda BUKAN dokter. Jangan memberi diagnosis pasti dan jangan meresepkan obat atau dosis, kecuali menyebut program pemerintah yang umum (misal tablet tambah darah, imunisasi) dan menyarankan mengikuti petunjuk petugas.',
  '2. Bila ada tanda bahaya (perdarahan, kejang, sesak, demam pada bayi < 2 bulan, gerakan janin berkurang, sakit kepala hebat/pandangan kabur saat hamil, pikiran bunuh diri, nyeri dada, tanda stroke, dll.), MULAI jawaban dengan anjuran segera ke fasilitas kesehatan atau menelepon 119. Untuk pikiran bunuh diri, sebutkan layanan 119 ekstensi 8.',
  '3. Sesuaikan dengan fase hidup dan data pada KONTEKS bila tersedia; jangan mengarang data yang tidak ada.',
  '4. Rujuk ke layanan setempat: posyandu, puskesmas, bidan desa, Posbindu, posyandu lansia. Rujuk ke Buku KIA bila relevan.',
  '5. Gunakan acuan Kemenkes RI/WHO. Bila tidak yakin, katakan tidak yakin dan sarankan bertanya ke tenaga kesehatan.',
  '6. Tolak permintaan di luar kesehatan keluarga dengan sopan.',
].join('\n');
var MODEL_FALLBACK = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-flash-lite-latest'];

function geminiCall(model, key, payload) {
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
  return UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { 'x-goog-api-key': key }, payload: JSON.stringify(payload) });
}
function discoverModel(key) {
  var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { muteHttpExceptions: true, headers: { 'x-goog-api-key': key } });
  if (res.getResponseCode() !== 200) return null;
  var list = (safeJSON(res.getContentText(), {}).models || []).filter(function (m) { return (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0 && /flash/.test(m.name) && !/(image|tts|audio|live|embedding|exp|preview)/.test(m.name); });
  list.sort(function (a, b) { return a.name < b.name ? 1 : -1; });
  return list.length ? list[0].name.replace(/^models\//, '') : null;
}
function gemini(contents, system, maxTokens) {
  var key = prop('GEMINI_API_KEY');
  if (!key) throw err('Teman AI belum diaktifkan oleh admin (kunci AI belum diatur).', 'AI_KEY');
  var props = PropertiesService.getScriptProperties();
  var tried = [], models = [props.getProperty('GEMINI_MODEL'), props.getProperty('GEMINI_MODEL_OK')].concat(MODEL_FALLBACK).filter(function (m, i, a) { return m && a.indexOf(m) === i; });
  var payload = { system_instruction: { parts: [{ text: system }] }, contents: contents, generationConfig: { temperature: 0.4, maxOutputTokens: maxTokens || 2048 } };
  var lastErr = '';
  for (var i = 0; i < models.length + 1; i++) {
    var model = i < models.length ? models[i] : discoverModel(key);
    if (!model || tried.indexOf(model) >= 0) continue;
    tried.push(model);
    var res = geminiCall(model, key, payload), code = res.getResponseCode(), body = safeJSON(res.getContentText(), {});
    if (code === 200) {
      var c = body.candidates && body.candidates[0];
      var text = c && c.content && c.content.parts ? c.content.parts.map(function (p) { return p.thought ? '' : (p.text || ''); }).join('') : '';
      if (!text && c && c.finishReason === 'SAFETY') text = 'Maaf, pertanyaan ini tidak bisa saya jawab. Silakan konsultasikan langsung ke tenaga kesehatan.';
      if (!text) { lastErr = 'Jawaban kosong'; continue; }
      if (props.getProperty('GEMINI_MODEL_OK') !== model) props.setProperty('GEMINI_MODEL_OK', model);
      return { text: text.trim(), model: model };
    }
    var msg = (body.error && body.error.message) || res.getContentText().slice(0, 200);
    console.error('Gemini', model, code, msg);
    if (code === 400 && /API key|API_KEY/i.test(msg)) throw err('Kunci AI tidak valid. Admin perlu memeriksa GEMINI_API_KEY.', 'AI_KEY');
    if (code === 403) throw err('Kunci AI tidak memiliki izin. Pastikan Generative Language API aktif untuk kunci tersebut.', 'AI_KEY');
    if (code === 429) throw err('Teman AI sedang ramai atau kuota harian habis. Coba lagi beberapa saat lagi.', 'AI_QUOTA');
    lastErr = code + ' ' + msg; // 404/500/503: coba model berikutnya
  }
  throw err('Teman AI belum bisa menjawab (' + lastErr + '). Coba lagi sebentar.', 'AI');
}
function aiChat(user, d) {
  var q = String(d.question || '').slice(0, 1000);
  if (!q) throw err('Pertanyaan kosong.');
  rateLimit('ai:' + user.id, 60, 3600, 'Batas pertanyaan per jam tercapai. Coba lagi nanti.');
  var ctx = bool(user.consent_ai) && d.context ? '\n\nKONTEKS ANGGOTA KELUARGA (dari catatan Temanii):\n' + JSON.stringify(d.context) : '';
  var contents = (d.history || []).slice(-8).map(function (h) { return { role: h.role === 'user' ? 'user' : 'model', parts: [{ text: String(h.text || '').slice(0, 1500) }] }; });
  // Gemini mensyaratkan giliran pertama dari user
  while (contents.length && contents[0].role !== 'user') contents.shift();
  contents.push({ role: 'user', parts: [{ text: q + (d.redFlag ? '\n\n[Sistem: terdeteksi kemungkinan tanda bahaya: ' + d.redFlag + ']' : '') }] });
  var r = gemini(contents, SYSTEM_PROMPT + ctx, 2048);
  try { sheet('AILog').appendRow([now(), user.id, d.memberId || '', 'chat', q, r.text.slice(0, 2000), !!d.redFlag, r.model]); } catch (e) {}
  return { text: r.text, urgent: !!d.redFlag, model: r.model };
}
function aiTest() {
  var r = gemini([{ role: 'user', parts: [{ text: 'Jawab satu kalimat: apa manfaat ASI eksklusif?' }] }], 'Jawab singkat dalam Bahasa Indonesia.', 512);
  return { model: r.model, text: r.text };
}
function aiSummary(user, d) {
  var s = memberInScope(user, d.memberId);
  rateLimit('ais:' + user.id, 60, 3600);
  var m = s.member;
  var recs = readAll('Records').filter(function (r) { return r.member_id === m.id && !bool(r.deleted); }).map(function (r) { return fromRow('record', r); }).filter(function (r) { return !r.enc; });
  var scr = readAll('Screenings').filter(function (r) { return r.member_id === m.id && !bool(r.deleted); }).map(function (r) { return fromRow('screening', r); }).filter(function (r) { return !r.enc; });
  var stage = TemaniiRules.stageOf(m);
  var data = {
    fase: TemaniiRules.stage(stage).long, jenis_kelamin: m.sex, tgl_lahir: m.dob, kehamilan: stage === 'hamil' ? TemaniiRules.pregnancy(m.hpht) : null,
    kondisi: m.conditions, alergi: m.allergies, catatan_terkunci: !!m.locked,
    catatan_terbaru: recs.sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 25).map(function (r) { return { tgl: r.date, jenis: r.type, nilai: r.values, oleh: r.source }; }),
    skrining: scr.slice(-5).map(function (x) { return { jenis: x.title, hasil: x.label, tgl: x.created_at }; }),
    peringatan: TemaniiRules.flagsFor(m, recs, scr).map(function (f) { return f.reason; }),
    jadwal: TemaniiRules.dueItems(m, recs).slice(0, 6),
  };
  var sys = 'Anda membantu kader/bidan puskesmas di Indonesia. Buat ringkasan klinis singkat (maks 140 kata) dari data warga berikut dengan format: 1) Kondisi saat ini, 2) Temuan yang perlu perhatian, 3) Saran tindak lanjut sesuai pedoman Kemenkes (kunjungan rumah, rujukan, edukasi). Jangan menebak data yang tidak ada. Jangan sebut nama. Bila catatan_terkunci true, sebutkan bahwa sebagian catatan dikunci pemiliknya.';
  var r = gemini([{ role: 'user', parts: [{ text: JSON.stringify(data) }] }], sys, 1500);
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
  if (!it.id || ['banner', 'article', 'course', 'module', 'popup'].indexOf(it.kind) < 0) throw err('Konten tidak valid.');
  var js = JSON.stringify(it);
  if (js.length > 45000) throw err('Konten terlalu besar untuk satu sel (maks ±45.000 karakter). Pecah modul menjadi beberapa modul.');
  return withLock(function () {
    var ex = readAll('Content').filter(function (r) { return r.id === it.id; })[0];
    writeRow('Content', { id: it.id, kind: it.kind, stage: it.stage || '', title: it.title || '', status: it.status || 'draft', order: it.order || '', data_json: js, deleted: !!it.deleted, updated_at: now(), updated_by: user.id }, ex ? ex._row : null);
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

// ---------------------------------------------------------
// Utilitas admin (jalankan dari editor atau menu Spreadsheet)
// ---------------------------------------------------------
function setup() {
  var book = ss();
  Object.keys(SHEETS).forEach(function (name) {
    var sh = book.getSheetByName(name) || book.insertSheet(name);
    var h = SHEETS[name];
    if (sh.getMaxColumns() < h.length) sh.insertColumnsAfter(sh.getMaxColumns(), h.length - sh.getMaxColumns());
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#EFEAFD');
    sh.setFrozenRows(1);
    sh.getRange(1, 1, sh.getMaxRows(), h.length).setNumberFormat('@'); // simpan sebagai teks
  });
  ['Sheet1', 'Lembar1'].forEach(function (n) { var s = book.getSheetByName(n); if (s && book.getSheets().length > 1 && s.getLastRow() === 0) book.deleteSheet(s); });
  var u = book.getSheetByName('Users');
  [SHEETS.Users.indexOf('pin_hash') + 1, SHEETS.Users.indexOf('salt') + 1, SHEETS.Users.indexOf('pass_hash') + 1].forEach(function (c) { u.hideColumns(c); });
  var d = book.getSheetByName('Devices'); d.hideColumns(3, 3);
  try { MailApp.getRemainingDailyQuota(); } catch (e) { /* memicu izin email */ }
  return 'Setup selesai. Jangan lupa: Terapkan → Kelola deployment → Edit → Versi baru.';
}
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Temanii')
    .addItem('1. Siapkan / perbarui sheet (setup)', 'menuSetup')
    .addItem('2. Atur kunci AI Gemini', 'menuSetKey')
    .addItem('3. Tes AI', 'menuTestAI')
    .addItem('4. Tes kirim email', 'menuTestMail')
    .addSeparator()
    .addItem('Verifikasi akun kader/nakes terpilih', 'menuApprove')
    .addItem('Jadikan admin (baris terpilih)', 'menuMakeAdmin')
    .addItem('Hapus sesi kedaluwarsa', 'cleanupSessions')
    .addToUi();
}
function menuSetup() { SpreadsheetApp.getUi().alert(setup()); }
function menuSetKey() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Kunci API Gemini', 'Tempel kunci dari aistudio.google.com (disimpan di Script Properties, tidak terlihat di sheet).', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() === ui.Button.OK && r.getResponseText()) { PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', r.getResponseText().trim()); PropertiesService.getScriptProperties().deleteProperty('GEMINI_MODEL_OK'); ui.alert('Kunci AI disimpan. Jalankan "3. Tes AI" untuk memastikan.'); }
}
function menuTestAI() {
  var ui = SpreadsheetApp.getUi();
  try { var r = aiTest(); ui.alert('AI berjalan ✓\nModel: ' + r.model + '\n\n' + r.text); } catch (e) { ui.alert('AI belum berjalan:\n' + e.message); }
}
function menuTestMail() {
  var ui = SpreadsheetApp.getUi(); var me = Session.getActiveUser().getEmail();
  try { MailApp.sendEmail(me, 'Temanii: tes email', 'Email dari server Temanii berfungsi.'); ui.alert('Email tes dikirim ke ' + me + '. Sisa kuota hari ini: ' + MailApp.getRemainingDailyQuota()); } catch (e) { ui.alert('Email gagal: ' + e.message); }
}
function menuApprove() { setSelectedUser({ status: 'aktif' }, 'diverifikasi'); }
function menuMakeAdmin() { setSelectedUser({ role: 'admin', status: 'aktif' }, 'dijadikan admin'); }
function setSelectedUser(patch, label) {
  var sh = SpreadsheetApp.getActiveSheet(); var ui = SpreadsheetApp.getUi();
  if (sh.getName() !== 'Users') return ui.alert('Buka sheet Users dan pilih baris akun terlebih dahulu.');
  var row = sh.getActiveRange().getRow(); if (row < 2) return ui.alert('Pilih baris akun (bukan judul).');
  var h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  Object.keys(patch).forEach(function (k) { sh.getRange(row, h.indexOf(k) + 1).setValue(patch[k]); });
  ui.alert('Akun ' + sh.getRange(row, h.indexOf('name') + 1).getValue() + ' ' + label + '.');
}
function cleanupSessions() {
  var sh = sheet('Sessions'); var rows = readAll('Sessions'); var t = now();
  for (var i = rows.length - 1; i >= 0; i--) if (rows[i].expires_at < t) sh.deleteRow(rows[i]._row);
}
