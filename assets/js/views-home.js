// Onboarding, beranda, detail anggota, notifikasi.
import { db } from './db.js';
import { CONFIG } from './config.js';
import { esc, icon, fmtDate, fmtShort, relDay, ageLabel, uid, nowISO, todayStr, parseDate, daysBetween } from './util.js';
import { toast, avatar, stageColor, lineChart, levelTag, sheet } from './ui.js';
import { route, page, go, memberSheet, recordSheet, recordTypePicker, recordRow, shell } from './core.js';
import { RECORD_TYPES, SCREENINGS, QUICK, summarize, STAGE_IMG } from './content.js';
import { COURSES } from './courses.js';
import { call, hasServer, sync } from './api.js';
const R = window.TemaniiRules;

// =============== ONBOARDING ===============
let ob = { step: 0, role: 'keluarga', mode: 'daftar' };
route('/mulai', (_, q) => { if (q.masuk) ob.mode = 'masuk'; renderOb(); });

function obFrame(inner, { dots = true } = {}) {
  document.getElementById('app').innerHTML = `<div class="ob">${dots && ob.step > 0 ? `<div class="steps-dots">${[1, 2, 3].map((i) => `<i class="${i <= ob.step ? 'on' : ''}"></i>`).join('')}</div>` : ''}${inner}</div>`;
  return document.querySelector('.ob');
}

function renderOb() {
  if (db.get().session) return go('#/');
  if (ob.mode === 'masuk') return renderLogin();
  if (ob.step === 0) {
    const el = obFrame(`
      <div class="brandmark" style="flex:none"><img src="assets/icons/icon-192.png" alt="">Temanii</div>
      <div class="art"><img src="${CONFIG.HERO_IMG}" alt="Ilustrasi keluarga" onerror="this.style.display='none'"></div>
      <h1>Satu catatan kesehatan untuk seluruh keluarga.</h1>
      <p class="lead">Dari program hamil, kehamilan, tumbuh kembang anak, hingga lansia. Temanii menemani setiap fase dan terhubung dengan kader serta bidan di wilayah Anda.</p>
      <div class="foot">
        <button class="btn block" id="start">Mulai sekarang</button>
        <button class="btn line block" id="login">Saya sudah punya akun</button>
      </div>`, { dots: false });
    el.querySelector('#start').onclick = () => { ob.step = 1; renderOb(); };
    el.querySelector('#login').onclick = () => { ob.mode = 'masuk'; renderOb(); };
    return;
  }
  if (ob.step === 1) {
    const roles = [
      ['keluarga', 'users', 'Keluarga', 'Catat kesehatan diri, pasangan, anak, dan orang tua.'],
      ['kader', 'hand-heart', 'Kader kesehatan', 'Pantau keluarga binaan di posyandu desa.'],
      ['nakes', 'stethoscope', 'Tenaga kesehatan', 'Bidan, perawat, dokter, atau petugas puskesmas.'],
    ];
    const el = obFrame(`<h1>Siapa Anda?</h1><p class="lead" style="margin-bottom:18px">Pilih peran agar tampilan sesuai kebutuhan.</p>
      <div class="stack">${roles.map(([v, i, t, d]) => `<button class="role-card ${ob.role === v ? 'on' : ''}" data-r="${v}"><div class="badge-ic">${icon(i)}</div><div><div class="b">${t}</div><div class="small muted">${d}</div></div></button>`).join('')}</div>
      <div class="foot"><button class="btn block" id="next">Lanjut</button><button class="btn line block" id="back">Kembali</button></div>`);
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) { ob.role = b.dataset.r; renderOb(); } });
    el.querySelector('#next').onclick = () => { ob.step = 2; renderOb(); };
    el.querySelector('#back').onclick = () => { ob.step = 0; renderOb(); };
    return;
  }
  if (ob.step === 2) {
    const d = ob.data || {};
    const isStaff = ob.role !== 'keluarga';
    const el = obFrame(`<h1>Data akun</h1><p class="lead" style="margin-bottom:16px">${hasServer() ? 'Akun tersimpan aman di server Temanii.' : 'Mode lokal: data hanya tersimpan di perangkat ini.'}</p>
      <form id="acc" class="stack" novalidate>
        <div class="field"><label for="a_name">Nama lengkap</label><input class="input" id="a_name" name="name" autocomplete="name" value="${esc(d.name || '')}" required></div>
        <div class="field"><label for="a_phone">Nomor HP (WhatsApp)</label><input class="input" id="a_phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="08xxxxxxxxxx" value="${esc(d.phone || '')}" required></div>
        ${hasServer() ? `<div class="field"><label for="a_pin">Buat PIN 6 angka</label><input class="input" id="a_pin" name="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password" required><span class="hint">Dipakai untuk masuk dari perangkat lain.</span></div>` : ''}
        ${isStaff ? `<div class="grid2"><div class="field"><label for="a_job">Jabatan</label><select class="input" id="a_job" name="job">${(ob.role === 'kader' ? ['Kader posyandu', 'Kader lansia', 'Kader TPK/KB'] : ['Bidan', 'Perawat', 'Dokter', 'Ahli gizi', 'Petugas promkes', 'Lainnya']).map((x) => `<option>${x}</option>`).join('')}</select></div><div class="field"><label for="a_nip">${ob.role === 'kader' ? 'Posyandu' : 'NIP/STR (opsional)'}</label><input class="input" id="a_nip" name="unit" value="${esc(d.unit || '')}"></div></div>` : ''}
        <div class="grid2">
          <div class="field"><label for="a_kab">Kabupaten/Kota</label><input class="input" id="a_kab" name="kabupaten" value="${esc(d.kabupaten || '')}" required></div>
          <div class="field"><label for="a_kec">Kecamatan</label><input class="input" id="a_kec" name="kecamatan" value="${esc(d.kecamatan || '')}" required></div>
        </div>
        <div class="grid2">
          <div class="field"><label for="a_desa">Desa/Kelurahan</label><input class="input" id="a_desa" name="desa" value="${esc(d.desa || '')}" ${isStaff && ob.role === 'nakes' ? '' : 'required'}></div>
          <div class="field"><label for="a_fk">Puskesmas</label><input class="input" id="a_fk" name="faskes" value="${esc(d.faskes || '')}" ${isStaff ? 'required' : ''}></div>
        </div>
        <div id="aErr" class="notice danger" hidden></div>
      </form>
      <div class="foot"><button class="btn block" id="next">Lanjut</button><button class="btn line block" id="back">Kembali</button></div>`);
    el.querySelector('#back').onclick = () => { ob.step = 1; renderOb(); };
    el.querySelector('#next').onclick = () => {
      const f = el.querySelector('#acc'); const v = Object.fromEntries(new FormData(f)); const err = [];
      if (!v.name?.trim()) err.push('Nama wajib diisi.');
      v.phone = (v.phone || '').replace(/[^\d+]/g, '').replace(/^\+?62/, '0');
      if (!/^08\d{8,12}$/.test(v.phone)) err.push('Nomor HP tidak valid (contoh 081234567890).');
      if (hasServer() && !/^\d{6}$/.test(v.pin || '')) err.push('PIN harus 6 angka.');
      if (!v.kabupaten?.trim() || !v.kecamatan?.trim()) err.push('Isi kabupaten dan kecamatan.');
      if (ob.role !== 'nakes' && !v.desa?.trim()) err.push('Isi desa/kelurahan.');
      if (ob.role !== 'keluarga' && !v.faskes?.trim()) err.push('Isi puskesmas tempat bertugas.');
      if (err.length) { const b = el.querySelector('#aErr'); b.hidden = false; b.textContent = err.join(' '); return; }
      ob.data = v; ob.step = 3; renderOb();
    };
    return;
  }
  if (ob.step === 3) {
    const el = obFrame(`<h1>Privasi & persetujuan</h1><p class="lead" style="margin-bottom:16px">Data kesehatan adalah data pribadi yang spesifik. Anda yang memegang kendali.</p>
      <div class="stack">
        <div class="notice info">${icon('shield-check')}<div>Temanii mengikuti prinsip UU No. 27/2022 tentang Pelindungan Data Pribadi: data dipakai sesuai tujuan, bisa Anda unduh, dan bisa Anda hapus kapan saja.</div></div>
        <label class="check"><input type="checkbox" id="c1"><span><b>Saya setuju</b> data saya dan keluarga disimpan untuk catatan kesehatan pribadi di Temanii. <span class="muted">(wajib)</span></span></label>
        ${ob.role === 'keluarga' ? `<label class="check"><input type="checkbox" id="c2" checked><span><b>Bagikan ke petugas kesehatan</b> di wilayah saya (kader & bidan puskesmas) agar bisa dipantau dan diingatkan. <span class="muted">(bisa diubah)</span></span></label>` : ''}
        <label class="check"><input type="checkbox" id="c3" checked><span><b>Izinkan Teman AI</b> membaca ringkasan catatan untuk jawaban yang lebih personal. Ringkasan dikirim ke layanan AI tanpa nama lengkap atau nomor HP. <span class="muted">(bisa diubah)</span></span></label>
        ${ob.role !== 'keluarga' ? `<label class="check"><input type="checkbox" id="c4"><span><b>Saya menjaga kerahasiaan</b> data warga yang saya akses dan hanya memakainya untuk pelayanan kesehatan. <span class="muted">(wajib)</span></span></label>` : ''}
        <div id="cErr" class="notice danger" hidden></div>
      </div>
      <div class="foot"><button class="btn block" id="go">${ob.role === 'keluarga' ? 'Buat akun' : 'Kirim pendaftaran'}</button><button class="btn line block" id="back">Kembali</button></div>`);
    el.querySelectorAll('.check input').forEach((c) => { const sync = () => c.closest('.check').classList.toggle('on', c.checked); c.addEventListener('change', sync); sync(); });
    el.querySelector('#back').onclick = () => { ob.step = 2; renderOb(); };
    el.querySelector('#go').onclick = async (e) => {
      const err = el.querySelector('#cErr');
      if (!el.querySelector('#c1').checked || (el.querySelector('#c4') && !el.querySelector('#c4').checked)) { err.hidden = false; err.textContent = 'Centang persetujuan yang wajib untuk melanjutkan.'; return; }
      const consent = { share: !!el.querySelector('#c2')?.checked, ai: el.querySelector('#c3').checked };
      e.target.disabled = true; e.target.textContent = 'Memproses…';
      try { await register(consent); } catch (x) { err.hidden = false; err.textContent = x.message; e.target.disabled = false; e.target.textContent = 'Coba lagi'; }
    };
  }
}

async function register(consent) {
  const v = ob.data; const { pin, ...profile } = v;
  const userBase = { ...profile, role: ob.role };
  let session;
  if (hasServer()) {
    const res = await call('auth.register', { ...userBase, pin, consentShare: consent.share, consentAI: consent.ai });
    session = { user: res.user, token: res.token, mode: 'server' };
  } else {
    session = { user: { id: uid('u'), ...userBase, status: 'aktif', created_at: nowISO() }, token: '', mode: 'local' };
  }
  db.set({ session, lastUserId: session.user.id });
  db.setting('consentShare', consent.share); db.setting('consentAI', consent.ai); db.setting('consentAt', nowISO());
  ob = { step: 0, role: 'keluarga', mode: 'daftar' };
  shell();
  if (session.user.role === 'keluarga') {
    go('#/');
    setTimeout(() => memberSheet({ name: session.user.name, relation: 'diri', sex: 'P' }, () => go('#/')), 300);
  } else {
    if (session.user.status === 'menunggu') toast('Pendaftaran terkirim. Admin Dinkes/puskesmas akan memverifikasi akun Anda.', 5000);
    go('#/nakes');
  }
}

function renderLogin() {
  const el = obFrame(`<div class="brandmark" style="flex:none;margin-bottom:24px"><img src="assets/icons/icon-192.png" alt="">Temanii</div>
    <h1>Masuk</h1><p class="lead" style="margin-bottom:18px">Gunakan nomor HP dan PIN yang Anda buat saat mendaftar.</p>
    ${hasServer() ? `<form id="lf" class="stack" novalidate>
      <div class="field"><label for="l_phone">Nomor HP</label><input class="input" id="l_phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required></div>
      <div class="field"><label for="l_pin">PIN</label><input class="input" id="l_pin" name="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="current-password" required></div>
      <div id="lErr" class="notice danger" hidden></div>
      <button class="btn block" type="submit">Masuk</button></form>`
    : `<div class="notice warn">${icon('cloud-off')}<div>Server belum diatur, jadi akun belum bisa dipulihkan. Atur alamat server di bawah, atau mulai baru dalam mode lokal.</div></div>
      <div class="field" style="margin-top:14px"><label for="srv">Alamat server (URL Web App Apps Script)</label><input class="input" id="srv" placeholder="https://script.google.com/macros/s/…/exec"></div>
      <button class="btn ghost block" id="saveSrv" style="margin-top:10px">Simpan alamat server</button>`}
    <div class="foot"><button class="btn line block" id="back">Kembali</button></div>`, { dots: false });
  el.querySelector('#back').onclick = () => { ob.mode = 'daftar'; ob.step = 0; renderOb(); };
  el.querySelector('#saveSrv')?.addEventListener('click', () => { const u = el.querySelector('#srv').value.trim(); if (!/^https:\/\/script\.google\.com\//.test(u)) return toast('URL harus diawali https://script.google.com/'); db.setting('apiUrl', u); toast('Server disimpan'); renderLogin(); });
  el.querySelector('#lf')?.addEventListener('submit', async (e) => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); const er = el.querySelector('#lErr');
    v.phone = (v.phone || '').replace(/[^\d+]/g, '').replace(/^\+?62/, '0');
    try {
      const res = await call('auth.login', { phone: v.phone, pin: v.pin });
      // perangkat dipakai akun lain: jangan campur data keluarga
      if (db.get().lastUserId && db.get().lastUserId !== res.user.id) db.reset();
      db.set({ session: { user: res.user, token: res.token, mode: 'server' }, lastSync: null, lastUserId: res.user.id });
      db.setting('consentShare', !!res.user.consent_share); db.setting('consentAI', !!res.user.consent_ai);
      ob = { step: 0, role: 'keluarga', mode: 'daftar' };
      await sync().catch(() => {});
      shell(); go(['nakes', 'kader'].includes(res.user.role) ? '#/nakes' : '#/');
    } catch (x) { er.hidden = false; er.textContent = x.message; }
  });
}

// =============== BERANDA ===============
route('/', () => {
  const s = db.get(); const u = s.session.user;
  const ms = db.members();
  const m = db.activeMember();
  const isStaff = ['nakes', 'kader'].includes(u.role);
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam';
  const allDue = ms.flatMap((x) => R.dueItems(x, db.records(x.id)).map((d) => ({ ...d, m: x })));
  const notifCount = allDue.filter((d) => d.late || daysBetween(new Date(), d.date) <= 3).length;

  const v = page(`
    <div class="hello"><p class="muted small">${greet},</p><h1>${esc(u.name.split(' ').find((w) => !w.endsWith('.')) || u.name)}</h1></div>
    ${isStaff ? `<a class="card row" href="#/nakes" style="text-decoration:none;color:inherit;margin-bottom:14px;background:var(--ink);color:#fff"><div class="badge-ic" style="background:rgba(255,255,255,.15);color:#fff">${icon('map-pin')}</div><div class="grow"><div class="b">Dashboard wilayah</div><div class="small" style="opacity:.8">${esc(u.faskes || u.kecamatan || '')}${u.status === 'menunggu' ? ' · menunggu verifikasi' : ''}</div></div>${icon('chevron-right')}</a>` : ''}
    ${ms.length ? `
      <div class="chips" role="tablist" aria-label="Anggota keluarga">${ms.map((x) => `<button class="mchip ${x.id === m?.id ? 'on' : ''}" data-mid="${x.id}" role="tab" aria-selected="${x.id === m?.id}">${avatar(x)}${esc(x.name.split(' ')[0])}</button>`).join('')}<button class="mchip add" id="addM">${icon('user-plus', 'sm')} Tambah</button></div>
      ${lifeline(ms, m)}
      <div style="margin-top:14px">${todayCard(m)}</div>
      <div class="sec-h"><h2>Catat cepat</h2></div>
      ${quick(m)}
      ${flagsBlock(m)}
      ${dueBlock(m)}
      ${metricsBlock(m)}
      ${learnBlock(m)}
    ` : `
      <div class="card" style="text-align:center;padding:26px 18px">
        <img src="${STAGE_IMG.balita}" alt="" style="width:150px;margin:0 auto 10px" onerror="this.remove()">
        <h2>Tambahkan anggota keluarga</h2><p class="muted" style="margin:6px 0 16px">Mulai dari diri sendiri, lalu pasangan, anak, atau orang tua yang Anda dampingi.</p>
        <button class="btn" id="addM">${icon('user-plus')} Tambah anggota</button>
      </div>`}
  `, { brand: true, right: `<a class="iconbtn" href="#/notif" aria-label="Pengingat">${icon('bell')}${notifCount ? '<span class="dot"></span>' : ''}</a>` });

  v.querySelectorAll('[data-mid]').forEach((b) => b.onclick = () => { db.setting('activeMemberId', b.dataset.mid); go('#/'); });
  v.querySelectorAll('#addM').forEach((b) => b.onclick = () => memberSheet(null, (x) => { db.setting('activeMemberId', x.id); go('#/'); }));
  v.querySelectorAll('[data-q]').forEach((b) => b.onclick = () => {
    const q = b.dataset.q;
    if (q.startsWith('scr:')) return go(`#/skrining/${q.slice(4)}?m=${m.id}`);
    if (q.startsWith('tool:')) return go(`#/alat/${q.slice(5)}?m=${m.id}`);
    if (q === 'more') return recordTypePicker(m, () => go('#/'));
    recordSheet(m, q, null, () => go('#/'));
  });
  v.querySelector('[data-today-edit]')?.addEventListener('click', () => memberSheet(m, () => go('#/')));
});

function lifeline(ms, active) {
  const idx = (st) => R.STAGES.findIndex((s) => s.id === st);
  const n = R.STAGES.length - 1;
  // anggota pada fase yang sama digeser sedikit agar tak bertumpuk
  const seen = {};
  const who = ms.map((x) => {
    const st = R.stageOf(x); const i = idx(st); seen[i] = (seen[i] || 0) + 1;
    const off = (seen[i] - 1) * 3.2;
    const left = 3 + (i / n) * 94 + off;
    return `<div class="who ${x.id === active?.id ? 'active' : ''}" style="left:${Math.min(97, left)}%">${avatar(x, x.id === active?.id ? 36 : 30)}</div>`;
  }).join('');
  const st = active ? R.stage(R.stageOf(active)) : null;
  return `<section class="lifeline" aria-label="Jalur hidup keluarga">
    <div class="row between"><div><div class="small muted b">Jalur hidup keluarga</div>${st ? `<div class="stage-name" style="color:${st.color}">${esc(active.name.split(' ')[0])} · ${esc(st.long)}</div>` : ''}</div></div>
    <div class="track">${R.STAGES.map((_, i) => `<span class="stop" style="left:${3 + (i / n) * 94}%"></span>`).join('')}${who}</div>
    <div class="labels">${R.STAGES.map((s) => `<span>${s.label}</span>`).join('')}</div>
  </section>`;
}

function todayCard(m) {
  if (!m) return '';
  const st = R.stageOf(m); const color = stageColor(st);
  let k = '', big = '', sub = '', prog = null;
  if (st === 'hamil') {
    const p = R.pregnancy(m.hpht);
    k = `Kehamilan · trimester ${p.trimester}`; big = `${p.week}<small>minggu ${p.day} hari</small>`;
    sub = p.daysLeft >= 0 ? `Perkiraan lahir ${fmtDate(p.edd, true)} · ${p.daysLeft} hari lagi` : `HPL ${fmtDate(p.edd)} sudah lewat ${-p.daysLeft} hari. Segera periksa ke bidan.`; prog = p.pct;
  } else if (st === 'nifas') {
    const d = daysBetween(m.delivered_at, new Date());
    k = 'Masa nifas'; big = `Hari ke-${d}<small>dari 42</small>`; sub = 'Istirahat cukup, makan bergizi, dan kenali tanda bahaya nifas.'; prog = Math.round((d / 42) * 100);
  } else if (st === 'promil') {
    const h = db.records(m.id, 'haid')[0];
    k = 'Program hamil';
    if (h) { const f = R.fertile(h.date, +(m.cycle || 28)); const inWin = todayStr() >= f.start && todayStr() <= f.end; big = inWin ? 'Masa subur' : fmtShort(f.start); sub = inWin ? `Perkiraan ovulasi ${fmtDate(f.ovulation)}` : `Perkiraan masa subur mulai · haid berikutnya ${fmtShort(f.nextPeriod)}`; }
    else { big = 'Catat haid'; sub = 'Catat hari pertama haid terakhir untuk memperkirakan masa subur.'; }
  } else if (m.dob) {
    k = R.stage(st).long; big = ageLabel(m.dob).replace(/^(\d+)\s/, '$1<small>') + '</small>';
    const w = R.latest(db.records(m.id), 'berat');
    sub = w ? `Berat terakhir ${w.values.value} kg (${relDay(w.date)})` : 'Belum ada catatan berat badan.';
  }
  return `<section class="today" style="--stage:linear-gradient(135deg,${color},${shade(color)})">
    <div class="k">${esc(k)}</div><div class="big">${big}</div><div class="sub">${esc(sub).replace(/&lt;small&gt;/g, '')}</div>
    ${prog != null ? `<div class="prog" aria-hidden="true"><i style="width:${prog}%"></i></div>` : ''}
    <div class="actions"><a class="btn" href="#/anggota/${m.id}">${icon('file-text', 'sm')} Rekam kesehatan</a><button class="btn" data-today-edit>${icon('pencil', 'sm')} Ubah data</button></div>
  </section>`;
}
function shade(hex) { const n = parseInt(hex.slice(1), 16); const f = (c) => Math.max(0, Math.round(c * 0.72)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }

function quick(m) {
  const st = R.stageOf(m);
  const items = QUICK[st] || QUICK.dewasa;
  const col = stageColor(st);
  return `<div class="quick">${items.map(([q, l, i]) => `<button data-q="${q}"><span class="q-ic" style="background:${col}1A;color:${col}">${icon(i)}</span>${esc(l)}</button>`).join('')}</div>
    <button class="btn ghost block sm" data-q="more" style="margin-top:10px">${icon('plus', 'sm')} Catatan lainnya</button>`;
}

function flagsBlock(m) {
  const f = R.flagsFor(m, db.records(m.id), db.screenings(m.id));
  if (!f.length) return '';
  return `<div class="sec-h"><h2>Perlu perhatian</h2></div><div class="stack">${f.slice(0, 3).map((x) => `<div class="notice ${x.level === 'merah' ? 'danger' : 'warn'}">${icon(x.level === 'merah' ? 'circle-alert' : 'triangle-alert')}<div><b>${esc(x.reason)}</b><div class="tiny" style="opacity:.8">${fmtDate(x.date)}</div></div></div>`).join('')}</div>`;
}

function dueBlock(m) {
  const due = R.dueItems(m, db.records(m.id)).slice(0, 4);
  if (!due.length) return '';
  return `<div class="sec-h"><h2>Jadwal</h2><a href="#/anggota/${m.id}?tab=jadwal">Semua</a></div>
    <div class="list">${due.map(dueRow).join('')}</div>`;
}
export function dueRow(d) {
  const dt = parseDate(d.date);
  return `<div class="due li ${d.late ? 'late' : ''}"><div class="when"><b>${dt.getDate()}</b>${fmtShort(d.date).split(' ')[1]}</div><div class="grow"><div class="t">${esc(d.title)}</div><div class="s">${d.late ? 'Terlambat · ' : ''}${relDay(d.date)}${d.m ? ` · ${esc(d.m.name.split(' ')[0])}` : ''}</div></div></div>`;
}

function metricsBlock(m) {
  const st = R.stageOf(m);
  const pick = { hamil: ['berat', 'td', 'hb', 'gerakjanin'], nifas: ['td', 'berat', 'hb', 'mood'], bayi: ['berat', 'tinggi', 'lk', 'suhu'], balita: ['berat', 'tinggi', 'lk', 'suhu'], anak: ['berat', 'tinggi', 'suhu', 'hb'], remaja: ['berat', 'tinggi', 'hb', 'mood'], promil: ['berat', 'td', 'hb', 'lila'], dewasa: ['td', 'gula', 'berat', 'mood'], lansia: ['td', 'gula', 'berat', 'mood'] }[st];
  const recs = db.records(m.id);
  return `<div class="sec-h"><h2>Ringkasan</h2><a href="#/anggota/${m.id}">Rekam kesehatan</a></div>
  <div class="grid2">${pick.map((t) => {
    const r = R.latest(recs, t); const d = RECORD_TYPES[t];
    const c = r ? R.classify(t, r.values, m) : null;
    const val = r ? (t === 'td' ? `${r.values.sys}/${r.values.dia}` : t === 'gerakjanin' ? r.values.count : t === 'mood' ? `${r.values.score}` : r.values.value) : '—';
    return `<a class="metric" href="#/catatan/${m.id}/${t}"><div class="lbl">${icon(d.icon, 'sm')}${esc(d.label)}</div><div class="val">${esc(val)}<small>${r ? esc(d.unit) : ''}</small></div><div class="when">${r ? relDay(r.date) : 'Belum dicatat'} ${c && c.level !== 'hijau' ? levelTag(c) : ''}</div></a>`;
  }).join('')}</div>`;
}

function learnBlock(m) {
  const st = R.stageOf(m);
  const cs = COURSES.filter((c) => c.stage === st || (st === 'bayi' && c.id === 'menyusui'));
  if (!cs.length) return `<div class="sec-h"><h2>Bacaan untuk fase ini</h2><a href="#/belajar?s=${st}">Semua</a></div><a class="card row" href="#/belajar?s=${st}" style="text-decoration:none;color:inherit"><div class="badge-ic">${icon('book-open')}</div><div class="grow"><div class="b">Panduan ${esc(R.stage(st).label.toLowerCase())}</div><div class="small muted">Bacaan singkat dan praktis.</div></div>${icon('chevron-right', 'chev')}</a>`;
  return `<div class="sec-h"><h2>Belajar sesuai fase</h2><a href="#/belajar?s=${st}">Semua</a></div>
    <div class="chips" style="gap:12px">${cs.map((c) => {
      const done = c.modules.filter((x) => db.moduleProgress(x.file)?.done).length;
      return `<a href="#/kursus/${c.id}" class="card" style="min-width:220px;max-width:240px;padding:0;overflow:hidden;text-decoration:none;color:inherit;flex:none"><img src="${c.img}" alt="" loading="lazy" style="height:110px;width:100%;object-fit:cover;background:var(--tint)" onerror="this.style.visibility='hidden'"><div style="padding:12px 14px"><div class="b">${esc(c.title)}</div><div class="small muted">${done}/${c.modules.length} modul selesai</div></div></a>`;
    }).join('')}</div>`;
}

// =============== DETAIL ANGGOTA (Rekam kesehatan pribadi) ===============
route('/anggota/:id', ({ id }, q) => {
  const m = db.member(id); if (!m) return go('#/');
  const tab = q.tab || 'ringkas';
  const st = R.stageOf(m); const S = R.stage(st);
  const recs = db.records(m.id);
  const scr = db.screenings(m.id);
  const tabs = [['ringkas', 'Ringkasan'], ['catatan', 'Catatan'], ['jadwal', 'Jadwal'], ['skrining', 'Skrining']];
  let body = '';
  if (tab === 'ringkas') {
    const flags = R.flagsFor(m, recs, scr);
    const types = Object.entries(RECORD_TYPES).filter(([k, d]) => d.chart && (d.stages.includes(st) || recs.some((r) => r.type === k)));
    body = `
      ${flags.length ? `<div class="stack" style="margin-bottom:14px">${flags.map((x) => `<div class="notice ${x.level === 'merah' ? 'danger' : 'warn'}">${icon('triangle-alert')}<div><b>${esc(x.reason)}</b><div class="tiny">${fmtDate(x.date)}</div></div></div>`).join('')}</div>` : `<div class="notice ok" style="margin-bottom:14px">${icon('circle-check')}<div>Tidak ada peringatan aktif.</div></div>`}
      <div class="card flat"><div class="grid2 small">
        <div><div class="muted">Usia</div><div class="b">${m.dob ? ageLabel(m.dob) : '-'}</div></div>
        <div><div class="muted">Gol. darah</div><div class="b">${esc(m.blood || '-')}</div></div>
        ${st === 'hamil' ? `<div><div class="muted">HPHT</div><div class="b">${fmtDate(m.hpht)}</div></div><div><div class="muted">HPL</div><div class="b">${fmtDate(R.pregnancy(m.hpht).edd)}</div></div>` : ''}
        <div><div class="muted">Kondisi</div><div class="b">${esc(m.conditions || '-')}</div></div>
        <div><div class="muted">Alergi</div><div class="b">${esc(m.allergies || '-')}</div></div>
      </div></div>
      <div class="sec-h"><h2>Tren pengukuran</h2></div>
      <div class="list">${types.map(([k, d]) => { const r = R.latest(recs, k); return `<a class="li" href="#/catatan/${m.id}/${k}"><div class="badge-ic">${icon(d.icon)}</div><div class="grow"><div class="t">${esc(d.label)}</div><div class="s">${r ? `${esc(summarize(k, r.values))} · ${relDay(r.date)}` : 'Belum ada data'}</div></div>${icon('chevron-right', 'chev')}</a>`; }).join('')}</div>
      <button class="btn line block" style="margin-top:14px" id="print">${icon('printer')} Cetak / simpan PDF kartu kesehatan</button>`;
  } else if (tab === 'catatan') {
    body = recs.length ? `<div class="list">${recs.slice(0, 80).map((r) => recordRow(r, m)).join('')}</div>` : `<div class="empty">${icon('notebook-pen')}<p>Belum ada catatan. Ketuk tombol di bawah untuk mulai mencatat.</p></div>`;
  } else if (tab === 'jadwal') {
    const due = R.dueItems(m, recs);
    const doneImun = recs.filter((r) => r.type === 'imunisasi');
    body = `${due.length ? `<div class="list">${due.map(dueRow).join('')}</div>` : `<div class="empty">${icon('calendar-check')}<p>Tidak ada jadwal mendatang untuk fase ini.</p></div>`}
      ${['bayi', 'balita'].includes(st) ? `<div class="sec-h"><h2>Status imunisasi</h2></div><div class="list">${R.IMUNISASI.map((it) => { const d = doneImun.find((r) => r.values.code === it.code); return `<div class="li"><div class="badge-ic" style="${d ? 'background:var(--ok-bg);color:var(--ok)' : ''}">${icon(d ? 'check' : 'syringe')}</div><div class="grow"><div class="t">${esc(it.name)}</div><div class="s">${d ? `Diberikan ${fmtDate(d.date)}` : `Usia ${it.age < 30 ? 'baru lahir' : Math.round(it.age / 30.4) + ' bulan'}`}</div></div>${d ? '' : `<button class="btn sm ghost" data-imun="${it.code}">Catat</button>`}</div>`; }).join('')}</div>` : ''}
      ${st === 'hamil' ? `<div class="notice info" style="margin-top:14px">${icon('info')}<div>Pemeriksaan kehamilan minimal 6 kali: 2 kali di trimester 1, 1 kali di trimester 2, dan 3 kali di trimester 3. Minimal 2 kali diperiksa dokter (termasuk USG).</div></div>` : ''}`;
  } else {
    const list = Object.entries(SCREENINGS).filter(([, d]) => d.stages.includes(st));
    body = `<div class="list">${list.map(([k, d]) => `<a class="li" href="#/skrining/${k}?m=${m.id}"><div class="badge-ic">${icon(d.icon)}</div><div class="grow"><div class="t">${esc(d.title)}</div><div class="s">${esc(d.intro.slice(0, 60))}…</div></div>${icon('chevron-right', 'chev')}</a>`).join('')}</div>
      <div class="sec-h"><h2>Riwayat skrining</h2></div>
      ${scr.length ? `<div class="list">${scr.map((s) => `<div class="li"><span class="risk-dot ${s.level}"></span><div class="grow"><div class="t">${esc(s.title)}</div><div class="s">${esc(s.label)} · ${fmtDate(s.created_at)}</div></div></div>`).join('')}</div>` : '<p class="muted small">Belum ada skrining.</p>'}`;
  }
  const v = page(`
    <div class="row" style="margin-bottom:14px"><span class="mchip" style="border:0;padding:0;background:none">${avatar(m, 52)}</span>
      <div class="grow"><h1 style="font-size:22px">${esc(m.name)}</h1><div class="small"><span class="b" style="color:${S.color}">${esc(S.long)}</span>${m.dob ? ` · ${ageLabel(m.dob)}` : ''}</div></div></div>
    <div class="seg" role="tablist" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
    ${body}
    <div class="print-only small" style="margin-top:20px">Dicetak dari Temanii pada ${fmtDate(new Date(), true)}. Catatan mandiri — bukan pengganti rekam medis resmi.</div>
    <div style="height:70px"></div>
    <div class="composer no-print" style="background:none"><button class="btn block" id="add" style="box-shadow:0 10px 24px -10px rgba(91,43,224,.7)">${icon('plus')} Tambah catatan</button></div>
  `, { title: 'Rekam kesehatan', back: 'history', right: `<button class="iconbtn" id="edit" aria-label="Ubah data">${icon('pencil')}</button>` });
  v.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => go(`#/anggota/${id}?tab=${b.dataset.tab}`));
  v.querySelector('#add').onclick = () => recordTypePicker(m, () => go(`#/anggota/${id}?tab=catatan`));
  document.querySelector('#edit').onclick = () => memberSheet(m, () => go(`#/anggota/${id}`));
  v.querySelector('#print')?.addEventListener('click', () => go(`#/kartu/${m.id}`));
  v.querySelectorAll('[data-imun]').forEach((b) => b.onclick = () => recordSheet(m, 'imunisasi', { values: { code: b.dataset.imun } }, () => go(`#/anggota/${id}?tab=jadwal`)));
  v.querySelectorAll('[data-rec]').forEach((row) => row.onclick = () => { const r = db.records(m.id).find((x) => x.id === row.dataset.rec); if (r) recordActions(m, r, () => go(`#/anggota/${id}?tab=catatan`)); });
});

export function recordActions(m, r, done) {
  const d = RECORD_TYPES[r.type];
  sheet(`<h2>${esc(d.label)}</h2><p class="muted">${esc(summarize(r.type, r.values))} · ${fmtDate(r.date)}</p>
    <div class="grid2" style="margin-top:16px"><button class="btn line" id="e">${icon('pencil')} Ubah</button><button class="btn danger" id="d">${icon('trash-2')} Hapus</button></div>`, {
    onMount: (el, close) => {
      el.querySelector('#e').onclick = () => { close(); recordSheet(m, r.type, r, done); };
      el.querySelector('#d').onclick = () => { db.deleteRecord(r.id); close(); toast('Catatan dihapus'); done(); };
    },
  });
}

// =============== KARTU KESEHATAN (cetak) ===============
route('/kartu/:id', ({ id }) => {
  const m = db.member(id); if (!m) return go('#/');
  const recs = db.records(m.id); const st = R.stageOf(m);
  const types = ['berat', 'tinggi', 'td', 'gula', 'hb', 'lila', 'lk'];
  const v = page(`
    <div class="card" id="kartu">
      <div class="row between"><div class="brandmark" style="flex:none;font-size:18px"><img src="assets/icons/icon-192.png" alt="" style="width:26px;height:26px">Temanii</div><span class="tag">Kartu kesehatan keluarga</span></div>
      <h2 style="margin-top:14px">${esc(m.name)}</h2>
      <div class="grid2 small" style="margin-top:8px">
        <div><span class="muted">Tgl lahir:</span> <b>${fmtDate(m.dob)}</b></div><div><span class="muted">Fase:</span> <b>${esc(R.stage(st).long)}</b></div>
        <div><span class="muted">Gol. darah:</span> <b>${esc(m.blood || '-')}</b></div><div><span class="muted">JKN:</span> <b>${esc(m.jkn || '-')}</b></div>
        <div><span class="muted">Kondisi:</span> <b>${esc(m.conditions || '-')}</b></div><div><span class="muted">Alergi:</span> <b>${esc(m.allergies || '-')}</b></div>
        ${st === 'hamil' ? `<div><span class="muted">HPHT:</span> <b>${fmtDate(m.hpht)}</b></div><div><span class="muted">HPL:</span> <b>${fmtDate(R.pregnancy(m.hpht).edd)}</b></div>` : ''}
      </div>
      <h3 style="margin:16px 0 6px">Pengukuran terakhir</h3>
      <table class="t"><tr><th>Jenis</th><th>Hasil</th><th>Tanggal</th></tr>${types.map((t) => { const r = R.latest(recs, t); return r ? `<tr><td>${esc(RECORD_TYPES[t].label)}</td><td>${esc(summarize(t, r.values))}</td><td>${fmtDate(r.date)}</td></tr>` : ''; }).join('')}</table>
      <h3 style="margin:16px 0 6px">Imunisasi & kunjungan</h3>
      <table class="t"><tr><th>Jenis</th><th>Tanggal</th></tr>${recs.filter((r) => ['imunisasi', 'kunjungan'].includes(r.type)).slice(0, 30).map((r) => `<tr><td>${esc(summarize(r.type, r.values))}</td><td>${fmtDate(r.date)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">Belum ada</td></tr>'}</table>
      <p class="tiny muted" style="margin-top:14px">Dicetak ${fmtDate(new Date(), true)} · Catatan mandiri keluarga, bukan pengganti Buku KIA/rekam medis resmi.</p>
    </div>
    <button class="btn block no-print" style="margin-top:14px" onclick="window.print()">${icon('printer')} Cetak / simpan PDF</button>
  `, { title: 'Kartu kesehatan', back: `#/anggota/${id}` });
});

// =============== PENGINGAT / NOTIFIKASI ===============
route('/notif', () => {
  const ms = db.members();
  const due = ms.flatMap((x) => R.dueItems(x, db.records(x.id)).map((d) => ({ ...d, m: x }))).sort((a, b) => (a.late === b.late ? (a.date < b.date ? -1 : 1) : a.late ? -1 : 1));
  const flags = ms.flatMap((x) => R.flagsFor(x, db.records(x.id), db.screenings(x.id)).filter((f) => f.source !== 'jadwal').map((f) => ({ ...f, m: x })));
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const v = page(`
    ${perm !== 'granted' && perm !== 'unsupported' ? `<div class="card tint row" style="margin-bottom:14px"><div class="grow small"><b>Aktifkan notifikasi</b><br><span class="muted">Dapatkan pengingat jadwal imunisasi, periksa hamil, dan cek rutin.</span></div><button class="btn sm" id="perm">Aktifkan</button></div>` : ''}
    ${flags.length ? `<div class="sec-h" style="margin-top:4px"><h2>Peringatan kesehatan</h2></div><div class="stack">${flags.map((f) => `<a class="notice ${f.level === 'merah' ? 'danger' : 'warn'}" href="#/anggota/${f.m.id}" style="text-decoration:none">${icon('triangle-alert')}<div><b>${esc(f.m.name.split(' ')[0])}: ${esc(f.reason)}</b><div class="tiny">${fmtDate(f.date)}</div></div></a>`).join('')}</div>` : ''}
    <div class="sec-h"><h2>Jadwal keluarga</h2></div>
    ${due.length ? `<div class="list">${due.map(dueRow).join('')}</div>` : `<div class="empty">${icon('calendar-check')}<p>Tidak ada jadwal mendatang.</p></div>`}
  `, { title: 'Pengingat', back: '#/' });
  v.querySelector('#perm')?.addEventListener('click', async () => { const p = await Notification.requestPermission(); if (p === 'granted') { db.setting('remindersOn', true); toast('Notifikasi aktif'); } go('#/notif'); });
});
