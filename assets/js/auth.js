// Akun & keamanan gaya mobile banking:
// daftar (HP, email, username, kata sandi + kode email) → buat PIN 6 angka;
// masuk dengan HP/email/username + sandi (perangkat baru diverifikasi via email);
// masuk cepat & buka kunci aplikasi dengan PIN; lupa sandi via kode email.
import { db } from './db.js';
import { CONFIG, serverConfigError } from './config.js';
import { esc, icon, uid, nowISO, sha256 } from './util.js';
import { toast, withBusy, sheet } from './ui.js';
import { route, go, shell, appLock, memberSheet } from './core.js';
import { call, hasServer, sync, deviceId, deviceName, setAuthLostHandler } from './api.js';
import { a11ySheet } from './views-a11y.js';
import { haptic } from './a11y.js';
const R = window.TemaniiRules;

// ---------- penyimpanan PIN perangkat ----------
const PIN_KEY = 'temanii:pin';
const LOCAL_USERS = 'temanii:local-users';
const getPin = () => { try { return JSON.parse(localStorage.getItem(PIN_KEY)); } catch (e) { return null; } };
const setPin = (v) => (v ? localStorage.setItem(PIN_KEY, JSON.stringify(v)) : localStorage.removeItem(PIN_KEY));
export const hasDevicePin = () => !!getPin()?.hash;

// ---------- kerangka layar ----------
function frame(inner, { back, step, steps } = {}) {
  document.querySelector('.shell')?.remove();
  document.getElementById('app').innerHTML = `<div class="ob">
    <div class="row between" style="margin-bottom:10px">${back ? `<button class="iconbtn" data-back aria-label="Kembali">${icon('arrow-left')}</button>` : `<div class="brandmark" style="flex:none"><img src="assets/icons/icon-192.png" alt="">Temanii</div>`}
      <button class="btn sm line" data-a11y aria-label="Atur tampilan">${icon('accessibility', 'sm')} Tampilan</button></div>
    ${steps ? `<div class="steps-dots" aria-label="Langkah ${step} dari ${steps}">${Array.from({ length: steps }, (_, i) => `<i class="${i < step ? 'on' : ''}"></i>`).join('')}</div>` : ''}
    ${inner}</div>`;
  const el = document.querySelector('.ob');
  el.querySelector('[data-a11y]').onclick = () => a11ySheet();
  if (back) el.querySelector('[data-back]').onclick = typeof back === 'function' ? back : () => go(back);
  return el;
}
function errBox(el, msg) { const b = el.querySelector('.form-err'); if (!b) return toast(msg); b.hidden = !msg; b.innerHTML = msg ? `${icon('circle-alert')}<div>${esc(msg)}</div>` : ''; if (msg) haptic(40); }

// Ilustrasi pembuka: foto keluarga bila tersedia; bila gagal dimuat, diganti ilustrasi "jalur hidup"
function heroArt() {
  return `<div class="art" id="heroArt"><img src="${CONFIG.HERO_IMG}" alt="Ilustrasi keluarga Indonesia" onerror="this.closest('.art').innerHTML=window.__lifelineArt()"></div>`;
}
window.__lifelineArt = () => {
  const pts = R.STAGES.map((st, k) => { const t = k / 8; return { ...st, x: 30 + t * 300, y: 196 - Math.sin(t * Math.PI) * 128 }; });
  return `<svg viewBox="0 0 360 250" role="img" aria-label="Jalur hidup dari promil sampai lansia" style="width:92%;height:auto">
    <path d="M30 196 Q180 -60 330 196" fill="none" stroke="#5B2BE0" stroke-opacity=".16" stroke-width="16" stroke-linecap="round"/>
    ${pts.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="11" fill="${p.color}"/><text x="${p.x}" y="${p.y + 30}" text-anchor="middle" font-size="11" font-weight="700" fill="#433C5E" font-family="Jakarta,sans-serif">${p.label}</text>`).join('')}
  </svg>`;
};

// =============== SAMBUTAN ===============
route('/mulai', () => {
  if (db.get().session) return go('#/');
  const cfgErr = serverConfigError();
  const el = frame(`
    ${heroArt()}
    <h1>Satu catatan kesehatan untuk seluruh keluarga.</h1>
    <p class="lead">Dari program hamil sampai lansia. Temanii menemani setiap fase dan terhubung dengan kader serta bidan di wilayah Anda.</p>
    ${cfgErr ? `<div class="notice danger" style="margin-top:14px">${icon('circle-alert')}<div>${esc(cfgErr)}</div></div>` : !hasServer() ? `<div class="notice warn" style="margin-top:14px">${icon('info')}<div><b>Mode uji.</b> Server belum diatur, sehingga akun dan data hanya tersimpan di perangkat ini.</div></div>` : ''}
    <div class="foot">
      <button class="btn block" id="reg">${icon('user-plus')} Daftar akun baru</button>
      <button class="btn line block" id="login">Masuk</button>
    </div>`);
  el.querySelector('#reg').onclick = () => go('#/daftar');
  el.querySelector('#login').onclick = () => go('#/masuk');
});

// =============== DAFTAR ===============
let reg = null;
const ROLES = () => [
  ['keluarga', 'users', 'Keluarga', 'Catat kesehatan diri, pasangan, anak, dan orang tua.'],
  ['kader', 'hand-heart', 'Kader kesehatan', 'Pantau keluarga binaan di posyandu desa.'],
  ['nakes', 'stethoscope', 'Tenaga kesehatan', 'Bidan, perawat, dokter, atau petugas puskesmas.'],
  ...(hasServer() ? [] : [['admin', 'layout-grid', 'Admin konten (mode uji)', 'Mencoba panel admin. Dengan server, admin ditetapkan di Spreadsheet.']]),
];
route('/daftar', () => {
  if (db.get().session && reg?.step !== 6) return go('#/');
  if (!reg) reg = { step: 1, role: 'keluarga', d: {} };
  const steps = hasServer() ? 6 : 5;
  const d = reg.d; const staff = reg.role !== 'keluarga';
  const back = () => { if (reg.step === 1) { reg = null; go('#/mulai'); } else { reg.step--; go('#/daftar'); } };
  const next = () => { reg.step++; go('#/daftar'); };

  if (reg.step === 1) {
    const el = frame(`<h1>Siapa Anda?</h1><p class="lead" style="margin-bottom:16px">Pilih peran agar tampilan sesuai kebutuhan.</p>
      <div class="stack" role="radiogroup">${ROLES().map(([v, i, t, ds]) => `<button class="role-card ${reg.role === v ? 'on' : ''}" role="radio" aria-checked="${reg.role === v}" data-r="${v}"><div class="badge-ic">${icon(i)}</div><div><div class="b">${t}</div><div class="small muted">${ds}</div></div></button>`).join('')}</div>
      <div class="foot"><button class="btn block" id="n">Lanjut</button></div>`, { back, step: 1, steps });
    el.querySelectorAll('[data-r]').forEach((b) => b.onclick = () => { reg.role = b.dataset.r; el.querySelectorAll('[data-r]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); });
    el.querySelector('#n').onclick = next; return;
  }
  if (reg.step === 2) {
    const el = frame(`<h1>Buat akun</h1><p class="lead" style="margin-bottom:16px">Anda bisa masuk memakai nomor HP, email, atau username.</p>
      <form id="f" class="stack" novalidate autocomplete="on">
        ${fld('name', 'Nama lengkap', d.name, 'text', 'autocomplete="name"')}
        ${fld('phone', 'Nomor HP (WhatsApp)', d.phone, 'tel', 'inputmode="tel" autocomplete="tel" placeholder="08xxxxxxxxxx"')}
        ${fld('email', 'Email', d.email, 'email', 'autocomplete="email" inputmode="email" placeholder="nama@contoh.com"', hasServer() ? 'Kode verifikasi akan dikirim ke email ini.' : '')}
        ${fld('username', 'Username', d.username, 'text', 'autocomplete="username" autocapitalize="none" spellcheck="false"', '4–20 huruf kecil, angka, titik, atau garis bawah.')}
        <div class="field"><label for="f_password">Kata sandi</label><div class="pw"><input class="input" id="f_password" name="password" type="password" autocomplete="new-password" value="${esc(d.password || '')}"><button type="button" class="iconbtn" data-eye aria-label="Tampilkan kata sandi">${icon('eye')}</button></div>
          <div class="pw-meter" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span class="hint" id="pwHint">Minimal 8 karakter, memuat huruf dan angka.</span></div>
        ${fld('password2', 'Ulangi kata sandi', d.password2, 'password', 'autocomplete="new-password"')}
        <div class="notice danger form-err" hidden></div>
      </form>
      <div class="foot"><button class="btn block" id="n">Lanjut</button></div>`, { back, step: 2, steps });
    const f = el.querySelector('#f');
    f.name.addEventListener('blur', () => { if (!f.username.value && f.name.value) f.username.value = f.name.value.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').trim().split(/\s+/).slice(0, 2).join('.').slice(0, 20); });
    bindPw(el);
    el.querySelector('#n').onclick = (e) => withBusy(e.currentTarget, async () => {
      const v = Object.fromEntries(new FormData(f));
      v.phone = normPhone(v.phone); v.email = v.email.trim().toLowerCase(); v.username = v.username.trim().toLowerCase();
      const m = validateAccount(v); if (m) return errBox(el, m);
      if (hasServer()) {
        for (const k of ['phone', 'email', 'username']) {
          const r = await call('auth.check', { field: k, value: v[k] }).catch((x) => { throw x; });
          if (!r.available) return errBox(el, { phone: 'Nomor HP sudah terdaftar. Silakan masuk.', email: 'Email sudah terdaftar. Silakan masuk.', username: 'Username sudah dipakai. Pilih yang lain.' }[k]);
        }
      } else if (localUsers().some((u) => u.phone === v.phone || u.email === v.email || u.username === v.username)) return errBox(el, 'Data ini sudah terdaftar di perangkat. Silakan masuk.');
      Object.assign(d, v); next();
    }, 'Memeriksa…').catch((x) => errBox(el, x.message));
    return;
  }
  if (reg.step === 3) {
    const el = frame(`<h1>Wilayah</h1><p class="lead" style="margin-bottom:16px">${staff ? 'Wilayah kerja menentukan keluarga yang bisa Anda pantau.' : 'Agar kader dan bidan di wilayah Anda bisa membantu bila diizinkan.'}</p>
      <form id="f" class="stack" novalidate>
        ${staff && reg.role !== 'admin' ? `<div class="grid2"><div class="field"><label for="f_job">Jabatan</label><select class="input" id="f_job" name="job">${(reg.role === 'kader' ? ['Kader posyandu', 'Kader lansia', 'Kader TPK/KB'] : ['Bidan', 'Perawat', 'Dokter', 'Ahli gizi', 'Petugas promkes', 'Lainnya']).map((x) => `<option ${d.job === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>${fld('unit', reg.role === 'kader' ? 'Nama posyandu' : 'NIP/STR (opsional)', d.unit)}</div>` : ''}
        <div class="grid2">${fld('kabupaten', 'Kabupaten/Kota', d.kabupaten)}${fld('kecamatan', 'Kecamatan', d.kecamatan)}</div>
        <div class="grid2">${fld('desa', 'Desa/Kelurahan', d.desa)}${fld('faskes', staff ? 'Puskesmas tempat bertugas' : 'Puskesmas terdekat (opsional)', d.faskes)}</div>
        <div class="notice danger form-err" hidden></div>
      </form><div class="foot"><button class="btn block" id="n">Lanjut</button></div>`, { back, step: 3, steps });
    el.querySelector('#n').onclick = () => {
      const v = Object.fromEntries(new FormData(el.querySelector('#f')));
      if (!v.kabupaten?.trim() || !v.kecamatan?.trim()) return errBox(el, 'Isi kabupaten dan kecamatan.');
      if (reg.role !== 'nakes' && !v.desa?.trim()) return errBox(el, 'Isi desa/kelurahan.');
      if (staff && reg.role !== 'admin' && !v.faskes?.trim()) return errBox(el, 'Isi puskesmas tempat bertugas.');
      Object.assign(d, v); next();
    };
    return;
  }
  if (reg.step === 4) {
    const el = frame(`<h1>Privasi & persetujuan</h1><p class="lead" style="margin-bottom:14px">Data kesehatan adalah data pribadi yang spesifik. Anda yang memegang kendali.</p>
      <div class="stack">
        <div class="notice info">${icon('shield-check')}<div>Temanii mengikuti prinsip UU No. 27/2022 tentang Pelindungan Data Pribadi: data dipakai sesuai tujuan, bisa Anda unduh, dan bisa Anda hapus kapan saja. Catatan anggota tertentu juga bisa dikunci dengan PIN pribadi.</div></div>
        ${chk('c1', '<b>Saya setuju</b> data saya dan keluarga disimpan sebagai catatan kesehatan pribadi di Temanii. <span class="muted">(wajib)</span>', d.c1)}
        ${reg.role === 'keluarga' ? chk('c2', '<b>Bagikan ke petugas kesehatan</b> di wilayah saya agar bisa dipantau dan diingatkan. <span class="muted">(bisa diubah)</span>', d.c2 ?? true) : ''}
        ${chk('c3', '<b>Izinkan Teman AI</b> membaca ringkasan catatan untuk jawaban yang lebih sesuai. Nama lengkap dan nomor HP tidak dikirim. <span class="muted">(bisa diubah)</span>', d.c3 ?? true)}
        ${staff ? chk('c4', '<b>Saya menjaga kerahasiaan</b> data warga dan hanya memakainya untuk pelayanan kesehatan. <span class="muted">(wajib)</span>', d.c4) : ''}
        <div class="notice danger form-err" hidden></div>
      </div><div class="foot"><button class="btn block" id="n">${hasServer() ? 'Kirim kode verifikasi' : 'Lanjut buat PIN'}</button></div>`, { back, step: 4, steps });
    bindChecks(el);
    el.querySelector('#n').onclick = (e) => {
      ['c1', 'c2', 'c3', 'c4'].forEach((k) => { const c = el.querySelector('#' + k); if (c) d[k] = c.checked; });
      if (!d.c1 || (staff && !d.c4)) return errBox(el, 'Centang persetujuan yang wajib untuk melanjutkan.');
      if (!hasServer()) { reg.step = 6; return go('#/daftar'); }
      withBusy(e.currentTarget, async () => { const r = await call('auth.otp.send', { purpose: 'register', ...accountPayload() }); d.maskedEmail = r.email; next(); }, 'Mengirim kode…').catch((x) => errBox(el, x.message));
    };
    return;
  }
  if (reg.step === 5) {
    const el = frame(`<h1>Cek email Anda</h1><p class="lead" style="margin-bottom:18px">Masukkan 6 angka yang kami kirim ke <b>${esc(d.maskedEmail || d.email)}</b>. Periksa juga folder Spam.</p>
      ${otpInput()}<div class="notice danger form-err" hidden style="margin-top:12px"></div>
      <button class="btn line block sm" id="resend" style="margin-top:14px" disabled>Kirim ulang kode</button>
      <div class="foot"><button class="btn block" id="n">Verifikasi & buat akun</button></div>`, { back, step: 5, steps });
    const getCode = bindOtp(el, () => el.querySelector('#n').click());
    resendTimer(el.querySelector('#resend'), () => call('auth.otp.send', { purpose: 'register', ...accountPayload() }));
    el.querySelector('#n').onclick = (e) => {
      const otp = getCode(); if (otp.length !== 6) return errBox(el, 'Masukkan 6 angka kode verifikasi.');
      withBusy(e.currentTarget, async () => {
        const res = await call('auth.register', { ...accountPayload(), otp, deviceId: deviceId() });
        startSession(res.user, res.token, 'server');
        reg.step = 6; go('#/daftar');
      }, 'Membuat akun…').catch((x) => errBox(el, x.message));
    };
    return;
  }
  if (reg.step === 6) {
    createPinScreen({
      title: 'Buat PIN 6 angka', sub: 'PIN dipakai untuk masuk cepat dan membuka aplikasi di HP ini.', step: steps, steps,
      onDone: async (pin) => {
        if (!hasServer()) {
          const salt = uid('s'); const u = { id: uid('u'), name: d.name.trim(), phone: d.phone, email: d.email, username: d.username, role: reg.role, job: d.job || '', unit: d.unit || '', kabupaten: d.kabupaten, kecamatan: d.kecamatan, desa: d.desa, faskes: d.faskes, status: 'aktif', created_at: nowISO() };
          saveLocalUser({ ...u, salt, pass: await sha256(salt + d.password) });
          startSession(u, '', 'local');
        }
        await savePin(pin);
        db.setting('consentShare', !!d.c2); db.setting('consentAI', !!d.c3); db.setting('consentAt', nowISO());
        if (db.get().session.mode === 'server') call('user.consent', { share: !!d.c2, ai: !!d.c3 }, { quiet: true }).catch(() => {});
        const role = reg.role; reg = null;
        enterApp({ welcome: true, role });
      },
    });
  }
});

function accountPayload() {
  const d = reg.d;
  return { name: d.name, phone: d.phone, email: d.email, username: d.username, password: d.password, role: reg.role, job: d.job, unit: d.unit, kabupaten: d.kabupaten, kecamatan: d.kecamatan, desa: d.desa, faskes: d.faskes, consentShare: !!d.c2, consentAI: !!d.c3 };
}

// =============== MASUK ===============
let loginState = null;
route('/masuk', (_, q) => {
  if (db.get().session && !appLock.locked) return go('#/');
  if (q.otp && loginState) return loginOtp();
  const el = frame(`<h1>Masuk</h1><p class="lead" style="margin-bottom:18px">Gunakan nomor HP, email, atau username beserta kata sandi.</p>
    <form id="f" class="stack" novalidate>
      ${fld('id', 'Nomor HP, email, atau username', loginState?.identifier || '', 'text', 'autocomplete="username" autocapitalize="none" spellcheck="false"')}
      <div class="field"><label for="f_password">Kata sandi</label><div class="pw"><input class="input" id="f_password" name="password" type="password" autocomplete="current-password"><button type="button" class="iconbtn" data-eye aria-label="Tampilkan kata sandi">${icon('eye')}</button></div></div>
      <div class="notice danger form-err" hidden></div>
      <button class="btn block" type="submit" id="go">Masuk</button>
    </form>
    <button class="btn line block sm" style="margin-top:12px" id="lupa">Lupa kata sandi?</button>
    <div class="foot"><p class="small muted" style="text-align:center">Belum punya akun? <a href="#/daftar">Daftar</a></p></div>`, { back: '#/mulai' });
  bindPw(el, false);
  el.querySelector('#lupa').onclick = () => go('#/lupa');
  el.querySelector('#f').onsubmit = (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    if (!v.id.trim() || !v.password) return errBox(el, 'Isi data masuk dan kata sandi.');
    withBusy(el.querySelector('#go'), async () => {
      if (!hasServer()) {
        const u = localUsers().find((x) => [x.phone, x.email, x.username].includes(normId(v.id)));
        if (!u || (await sha256(u.salt + v.password)) !== u.pass) throw new Error('Data masuk atau kata sandi salah.');
        startSession(stripLocal(u), '', 'local');
        return afterLogin();
      }
      const res = await call('auth.login', { identifier: v.id.trim(), password: v.password, deviceId: deviceId() });
      if (res.needOtp) { loginState = { identifier: v.id.trim(), password: v.password, email: res.email }; return go('#/masuk?otp=1'); }
      startSession(res.user, res.token, 'server');
      await afterLogin();
    }, 'Memeriksa…').catch((x) => errBox(el, x.message));
  };
});
function loginOtp() {
  const el = frame(`<h1>Verifikasi perangkat baru</h1><p class="lead" style="margin-bottom:18px">Demi keamanan, masukkan kode yang kami kirim ke <b>${esc(loginState.email)}</b>.</p>
    ${otpInput()}<div class="notice danger form-err" hidden style="margin-top:12px"></div>
    <button class="btn line block sm" id="resend" style="margin-top:14px" disabled>Kirim ulang kode</button>
    <div class="foot"><button class="btn block" id="n">Verifikasi & masuk</button></div>`, { back: () => { loginState = null; go('#/masuk'); } });
  const getCode = bindOtp(el, () => el.querySelector('#n').click());
  resendTimer(el.querySelector('#resend'), () => call('auth.login', { identifier: loginState.identifier, password: loginState.password, deviceId: deviceId() }));
  el.querySelector('#n').onclick = (e) => {
    const otp = getCode(); if (otp.length !== 6) return errBox(el, 'Masukkan 6 angka kode verifikasi.');
    withBusy(e.currentTarget, async () => {
      const res = await call('auth.login', { identifier: loginState.identifier, password: loginState.password, deviceId: deviceId(), otp });
      loginState = null; startSession(res.user, res.token, 'server'); await afterLogin();
    }, 'Memverifikasi…').catch((x) => errBox(el, x.message));
  };
}
async function afterLogin() {
  const s = db.get();
  if (s.session.mode === 'server') {
    db.setting('consentShare', !!s.session.user.consent_share); db.setting('consentAI', !!s.session.user.consent_ai);
    await sync({ quiet: false }).catch(() => {});
  }
  if (getPin()?.userId === s.session.user.id) return enterApp();
  createPinScreen({ title: 'Buat PIN untuk HP ini', sub: 'Berikutnya Anda cukup memasukkan PIN untuk membuka Temanii.', onDone: async (pin) => { await savePin(pin); enterApp(); } });
}

// =============== LUPA KATA SANDI ===============
let resetState = null;
route('/lupa', () => {
  if (!hasServer()) {
    frame(`<h1>Lupa kata sandi</h1><div class="notice info" style="margin-top:10px">${icon('info')}<div>Dalam mode uji, akun hanya ada di perangkat ini sehingga kata sandi tidak bisa dipulihkan lewat email. Silakan daftar ulang.</div></div>`, { back: '#/masuk' }); return;
  }
  if (!resetState) {
    const el = frame(`<h1>Lupa kata sandi</h1><p class="lead" style="margin-bottom:18px">Masukkan nomor HP, email, atau username akun Anda. Kami kirim kode ke email yang terdaftar.</p>
      <form id="f" class="stack" novalidate>${fld('id', 'Nomor HP, email, atau username', '', 'text', 'autocapitalize="none"')}<div class="notice danger form-err" hidden></div><button class="btn block" id="n">Kirim kode</button></form>`, { back: '#/masuk' });
    el.querySelector('#f').onsubmit = (e) => {
      e.preventDefault(); const id = e.target.id.value.trim(); if (!id) return errBox(el, 'Isi data akun Anda.');
      withBusy(el.querySelector('#n'), async () => { const r = await call('auth.reset.send', { identifier: id }); resetState = { identifier: id, email: r.email }; go('#/lupa'); }, 'Mengirim…').catch((x) => errBox(el, x.message));
    };
    return;
  }
  const el = frame(`<h1>Atur kata sandi baru</h1><p class="lead" style="margin-bottom:18px">Kode dikirim ke <b>${esc(resetState.email)}</b>.</p>
    ${otpInput()}
    <form id="f" class="stack" style="margin-top:16px" novalidate>
      <div class="field"><label for="f_password">Kata sandi baru</label><div class="pw"><input class="input" id="f_password" name="password" type="password" autocomplete="new-password"><button type="button" class="iconbtn" data-eye aria-label="Tampilkan kata sandi">${icon('eye')}</button></div><div class="pw-meter" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span class="hint" id="pwHint">Minimal 8 karakter, memuat huruf dan angka.</span></div>
      <div class="notice danger form-err" hidden></div>
      <button class="btn block" id="n">Simpan kata sandi</button>
    </form>`, { back: () => { resetState = null; go('#/lupa'); } });
  const getCode = bindOtp(el); bindPw(el);
  el.querySelector('#f').onsubmit = (e) => {
    e.preventDefault(); const otp = getCode(); const pw = e.target.password.value;
    if (otp.length !== 6) return errBox(el, 'Masukkan 6 angka kode.');
    if (!pwOk(pw)) return errBox(el, 'Kata sandi minimal 8 karakter dan memuat huruf serta angka.');
    withBusy(el.querySelector('#n'), async () => {
      const res = await call('auth.reset', { identifier: resetState.identifier, otp, password: pw, deviceId: deviceId() });
      resetState = null; setPin(null); startSession(res.user, res.token, 'server'); toast('Kata sandi diperbarui'); await afterLogin();
    }, 'Menyimpan…').catch((x) => errBox(el, x.message));
  };
});

// =============== KUNCI APLIKASI / MASUK DENGAN PIN ===============
let localFails = 0;
route('/kunci', () => {
  const s = db.get(); const p = getPin();
  if (!s.session) return go('#/mulai');
  if (!p?.hash) { appLock.locked = false; return go('#/'); }
  const first = (s.session.user.name || '').split(' ').find((w) => !w.endsWith('.')) || '';
  pinPad({
    title: `Halo, ${first}`, sub: 'Masukkan PIN untuk membuka Temanii',
    footer: `<div class="row between" style="margin-top:8px"><button class="btn sm line" id="forgot">Lupa PIN</button><button class="btn sm line" id="switch">Ganti akun</button></div>`,
    onComplete: async (pin) => {
      if ((await sha256(p.salt + pin)) !== p.hash) {
        localFails++;
        if (localFails >= 5) { localFails = 0; await forgetPin('PIN salah 5 kali. Silakan masuk dengan kata sandi.'); return true; }
        throw new Error(`PIN salah. Sisa ${5 - localFails} kesempatan.`);
      }
      localFails = 0;
      if (s.session.mode === 'server' && p.deviceToken && navigator.onLine) {
        try { const res = await call('auth.pin.login', { deviceId: deviceId(), deviceToken: p.deviceToken, pin }); startSession(res.user, res.token, 'server'); }
        catch (x) { if (x.code === 'PIN_RESET') { await forgetPin(x.message); return true; } if (!['NETWORK', 'TIMEOUT', 'OFFLINE'].includes(x.code)) throw x; }
      }
      unlockApp(); return true;
    },
    bind: (el) => {
      el.querySelector('#forgot').onclick = () => forgetPin('Masuk dengan kata sandi untuk membuat PIN baru.');
      el.querySelector('#switch').onclick = () => logout({ confirmText: 'Keluar dari akun ini di HP ini? Data yang belum tersinkron akan hilang.' });
    },
  });
});
async function forgetPin(msg) {
  setPin(null); const keep = db.get().session?.user?.email || db.get().session?.user?.username || '';
  db.set({ session: null }); appLock.locked = false; loginState = { identifier: keep };
  toast(msg, 4000); go('#/masuk');
}
function unlockApp() {
  appLock.locked = false;
  import('./store.js').then((st) => st.refreshContent().then(() => import('./popup.js').then((p) => p.maybePopup())));
  sync().catch(() => {}); const next = appLock.next && !appLock.next.startsWith('/kunci') ? '#' + appLock.next : '#/';
  appLock.next = null; shell(); location.hash = next === location.hash ? '#/' : next;
  if (location.hash === '#/') import('./core.js').then((c) => c.dispatch());
}

// ---------- komponen PIN ----------
function createPinScreen({ title, sub, onDone, step, steps }) {
  let first = null;
  const ask = (t, s) => pinPad({
    title: t, sub: s, step, steps,
    onComplete: async (pin) => {
      if (!first) {
        if (/^(\d)\1{5}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) throw new Error('PIN terlalu mudah ditebak. Hindari angka berulang atau berurutan.');
        first = pin; ask('Ulangi PIN', 'Masukkan PIN yang sama sekali lagi'); return true;
      }
      if (pin !== first) { first = null; setTimeout(() => ask(title, 'PIN tidak sama. Coba buat lagi.'), 50); return true; }
      await onDone(pin); return true;
    },
  });
  ask(title, sub);
}
export function pinPad({ title, sub, onComplete, footer = '', bind, step, steps, len = 6 }) {
  const el = frame(`<div class="pinwrap"><div class="badge-ic" style="width:56px;height:56px;border-radius:18px;margin:0 auto 14px">${icon('lock', 'lg')}</div>
    <h1 style="text-align:center;font-size:var(--t-xl)">${esc(title)}</h1><p class="lead" style="text-align:center" id="pinSub">${esc(sub)}</p>
    <div class="pin-dots" aria-live="polite" aria-label="0 dari ${len} angka">${Array.from({ length: len }, () => '<i></i>').join('')}</div>
    <div class="notice danger form-err" hidden style="margin:0 auto 10px;max-width:320px"></div>
    <div class="keypad" role="group" aria-label="Papan angka">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-k="${n}">${n}</button>`).join('')}<span></span><button data-k="0">0</button><button data-k="del" aria-label="Hapus">${icon('arrow-left')}</button></div>
    ${footer}</div>`, { step, steps });
  let val = ''; let busy = false;
  const dots = [...el.querySelectorAll('.pin-dots i')];
  const draw = () => { dots.forEach((d, i) => d.classList.toggle('on', i < val.length)); el.querySelector('.pin-dots').setAttribute('aria-label', `${val.length} dari ${len} angka`); };
  const press = async (k) => {
    if (busy) return;
    if (k === 'del') { val = val.slice(0, -1); return draw(); }
    if (val.length >= len) return;
    val += k; haptic(8); draw(); errBox(el, '');
    if (val.length === len) {
      busy = true; el.querySelector('.pin-dots').classList.add('wait');
      try { await onComplete(val); } catch (x) { el.querySelector('.pin-dots').classList.add('shake'); setTimeout(() => el.querySelector('.pin-dots')?.classList.remove('shake'), 450); errBox(el, x.message); val = ''; draw(); }
      busy = false; el.querySelector('.pin-dots')?.classList.remove('wait');
    }
  };
  el.querySelectorAll('[data-k]').forEach((b) => b.onclick = () => press(b.dataset.k));
  const onKey = (e) => { if (!document.contains(el)) return document.removeEventListener('keydown', onKey); if (/^\d$/.test(e.key)) press(e.key); if (e.key === 'Backspace') press('del'); };
  document.addEventListener('keydown', onKey);
  bind?.(el);
  return el;
}
// Sesi lama tanpa PIN perangkat (mis. dari versi sebelumnya): wajib buat PIN dulu
export function ensurePin() {
  createPinScreen({ title: 'Buat PIN 6 angka', sub: 'Mulai versi ini, Temanii dibuka dengan PIN agar data keluarga lebih aman.', onDone: async (pin) => { await savePin(pin); enterApp(); } });
}
async function savePin(pin) {
  const s = db.get(); const salt = uid('p');
  const rec = { userId: s.session.user.id, name: s.session.user.name, salt, hash: await sha256(salt + pin) };
  if (s.session.mode === 'server') { const r = await call('auth.pin.set', { deviceId: deviceId(), pin, name: deviceName() }); rec.deviceToken = r.deviceToken; }
  setPin(rec);
}
export async function changeDevicePin() {
  createPinScreen({ title: 'PIN baru', sub: 'Buat PIN 6 angka yang baru untuk HP ini', onDone: async (pin) => { await savePin(pin); toast('PIN diperbarui'); location.hash = '#/profil'; shell(); import('./core.js').then((c) => c.dispatch()); } });
}

// ---------- sesi ----------
function startSession(user, token, mode) {
  const prev = db.get().lastUserId;
  if (prev && prev !== user.id) { db.reset(); }
  db.set({ session: { user, token, mode }, lastUserId: user.id });
}
function enterApp({ welcome = false, role } = {}) {
  appLock.locked = false; shell();
  import('./store.js').then((st) => st.refreshContent());
  const r = role || db.get().session.user.role;
  if (welcome && r === 'keluarga') { go('#/'); setTimeout(() => memberSheet({ name: db.get().session.user.name, relation: 'diri', sex: 'P' }, () => go('#/')), 350); return; }
  if (welcome && db.get().session.user.status === 'menunggu') toast('Pendaftaran terkirim. Admin puskesmas/Dinkes akan memverifikasi akun Anda.', 5000);
  go(r === 'admin' && welcome ? '#/admin' : ['nakes', 'kader'].includes(r) && welcome ? '#/nakes' : '#/');
}
export async function logout({ confirmText } = {}) {
  const { confirmSheet } = await import('./ui.js');
  const s = db.get(); const pending = s.outbox.length && s.session?.mode === 'server';
  if (confirmText !== false && !(await confirmSheet('Keluar dari Temanii?', confirmText || (pending ? `Masih ada ${s.outbox.length} perubahan yang belum tersinkron dan akan hilang.` : s.session?.mode === 'local' ? 'Mode uji: akun dan data di perangkat ini tetap tersimpan, Anda bisa masuk lagi.' : 'Data tetap aman di server. Anda bisa masuk lagi dengan nomor HP/email/username dan kata sandi.'), 'Keluar', true))) return;
  if (s.session?.mode === 'server') { try { await call('auth.logout', { deviceId: deviceId() }, { timeout: 8000 }); } catch (e) { /* tetap keluar */ } }
  setPin(null); db.relock();
  if (s.session?.mode === 'server') db.reset(); else db.set({ session: null });
  appLock.locked = false; location.hash = '#/mulai'; location.reload();
}

// Kunci otomatis setelah aplikasi lama ditinggalkan
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
  if (hiddenAt && Date.now() - hiddenAt > CONFIG.LOCK_AFTER_MIN * 60000) lockApp();
});
export function lockApp() {
  const s = db.get(); if (!s.session || !hasDevicePin() || appLock.locked) return;
  db.relock(); appLock.locked = true; appLock.next = location.hash.replace(/^#/, '');
  document.querySelectorAll('.scrim,.player').forEach((x) => x.remove()); document.body.style.overflow = '';
  location.hash = '#/kunci';
}
// Sesi server habis: minta PIN lagi (atau sandi bila PIN tak ada)
setAuthLostHandler(() => { if (hasDevicePin()) { appLock.locked = true; location.hash = '#/kunci'; } else forgetPin('Sesi berakhir. Silakan masuk kembali.'); });

// ---------- akun mode uji (tanpa server) ----------
function localUsers() { try { return JSON.parse(localStorage.getItem(LOCAL_USERS)) || []; } catch (e) { return []; } }
function saveLocalUser(u) { localStorage.setItem(LOCAL_USERS, JSON.stringify([...localUsers().filter((x) => x.id !== u.id), u])); }
const stripLocal = ({ salt, pass, ...u }) => u;

// ---------- bagian form ----------
function fld(name, label, val, type = 'text', extra = '', hint = '') {
  return `<div class="field"><label for="f_${name}">${label}</label><input class="input" id="f_${name}" name="${name}" type="${type}" value="${esc(val || '')}" ${extra}>${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
}
function chk(id, html, on) { return `<label class="check ${on ? 'on' : ''}"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span>${html}</span></label>`; }
function bindChecks(el) { el.querySelectorAll('.check input').forEach((c) => { const f = () => c.closest('.check').classList.toggle('on', c.checked); c.addEventListener('change', f); }); }
const normPhone = (p) => String(p || '').replace(/[^\d+]/g, '').replace(/^\+?62/, '0');
const normId = (v) => { const t = String(v).trim().toLowerCase(); return /^[+\d\s-]+$/.test(t) ? normPhone(t) : t; };
const pwOk = (p) => p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);
function validateAccount(v) {
  if (!v.name?.trim() || v.name.trim().length < 2) return 'Nama wajib diisi.';
  if (!/^08\d{8,12}$/.test(v.phone)) return 'Nomor HP tidak valid (contoh 081234567890).';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) return 'Alamat email tidak valid.';
  if (!/^[a-z0-9._]{4,20}$/.test(v.username)) return 'Username 4–20 karakter: huruf kecil, angka, titik, atau garis bawah.';
  if (!pwOk(v.password)) return 'Kata sandi minimal 8 karakter dan memuat huruf serta angka.';
  if (v.password !== v.password2) return 'Ulangi kata sandi belum sama.';
  return '';
}
function bindPw(el, meter = true) {
  el.querySelectorAll('[data-eye]').forEach((b) => b.onclick = () => { const i = b.parentElement.querySelector('input'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'); b.innerHTML = icon(show ? 'eye-off' : 'eye'); });
  if (!meter) return;
  const i = el.querySelector('#f_password'); const bars = [...el.querySelectorAll('.pw-meter i')]; const hint = el.querySelector('#pwHint');
  const upd = () => {
    const p = i.value; let sc = 0; if (p.length >= 8) sc++; if (/[A-Za-z]/.test(p) && /\d/.test(p)) sc++; if (p.length >= 12) sc++; if (/[^A-Za-z0-9]/.test(p) || /[A-Z]/.test(p) && /[a-z]/.test(p)) sc++;
    bars.forEach((b, k) => { b.className = k < sc ? (sc <= 1 ? 'w' : sc === 2 ? 'm' : 's') : ''; });
    if (hint) hint.textContent = !p ? 'Minimal 8 karakter, memuat huruf dan angka.' : !pwOk(p) ? 'Belum cukup: minimal 8 karakter dengan huruf dan angka.' : sc >= 3 ? 'Kata sandi kuat.' : 'Cukup. Tambahkan panjang atau simbol agar lebih kuat.';
  };
  i.addEventListener('input', upd); upd();
}
function otpInput() { return `<div class="otp" role="group" aria-label="Kode verifikasi 6 angka">${Array.from({ length: 6 }, (_, i) => `<input inputmode="numeric" autocomplete="${i ? 'off' : 'one-time-code'}" maxlength="6" aria-label="Angka ${i + 1}">`).join('')}</div>`; }
function bindOtp(el, onFull) {
  const ins = [...el.querySelectorAll('.otp input')];
  ins.forEach((inp, k) => {
    inp.addEventListener('input', () => {
      const v = inp.value.replace(/\D/g, '');
      if (v.length > 1) { v.slice(0, 6).split('').forEach((c, j) => { if (ins[k + j]) ins[k + j].value = c; }); ins[Math.min(5, k + v.length - 1)].focus(); }
      else { inp.value = v; if (v && ins[k + 1]) ins[k + 1].focus(); }
      if (ins.every((x) => x.value)) onFull?.();
    });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !inp.value && ins[k - 1]) ins[k - 1].focus(); });
  });
  setTimeout(() => ins[0].focus(), 100);
  return () => ins.map((x) => x.value).join('');
}
function resendTimer(btn, fn) {
  let t = 60;
  const tick = () => { if (!document.contains(btn)) return; if (t > 0) { btn.disabled = true; btn.textContent = `Kirim ulang kode (${t--} dtk)`; setTimeout(tick, 1000); } else { btn.disabled = false; btn.textContent = 'Kirim ulang kode'; } };
  tick();
  btn.onclick = () => withBusy(btn, async () => { await fn(); toast('Kode baru telah dikirim'); }, 'Mengirim…').then(() => { t = 60; tick(); }).catch((x) => toast(x.message));
}
