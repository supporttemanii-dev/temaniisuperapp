// Onboarding, beranda, detail anggota, notifikasi.
import { db } from './db.js';
import { CONFIG } from './config.js';
import { esc, icon, fmtDate, fmtShort, relDay, ageLabel, uid, nowISO, todayStr, parseDate, daysBetween } from './util.js';
import { toast, avatar, stageColor, lineChart, levelTag, sheet, riskIcon } from './ui.js';
import { route, page, go, memberSheet, recordSheet, recordTypePicker, recordRow, shell } from './core.js';
import { RECORD_TYPES, SCREENINGS, QUICK, summarize } from './content.js';
import { call, hasServer, sync } from './api.js';
import { banners, articles, courses, STAGE_ART, refreshContent } from './store.js';
import { habitsFor, isChecked, toggleHabit, streak, BADGES } from './gamify.js';
import { a11ySheet } from './views-a11y.js';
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
      <div class="row between"><div class="brandmark" style="flex:none"><img src="assets/icons/icon-192.png" alt="">Temanii</div><button class="btn sm line" id="a11y" aria-label="Atur tampilan: teks besar, kontras, suara">${icon('accessibility', 'sm')} Tampilan</button></div>
      <div class="art" style="position:relative">${lifelineArt()}<img src="${CONFIG.HERO_IMG}" alt="Ilustrasi keluarga" style="position:relative" onerror="this.remove()"></div>
      <h1>Satu catatan kesehatan untuk seluruh keluarga.</h1>
      <p class="lead">Dari program hamil, kehamilan, tumbuh kembang anak, hingga lansia. Temanii menemani setiap fase dan terhubung dengan kader serta bidan di wilayah Anda.</p>
      <div class="foot">
        <button class="btn block" id="start">Mulai sekarang</button>
        <button class="btn line block" id="login">Saya sudah punya akun</button>
      </div>`, { dots: false });
    el.querySelector('#start').onclick = () => { ob.step = 1; renderOb(); };
    el.querySelector('#login').onclick = () => { ob.mode = 'masuk'; renderOb(); };
    el.querySelector('#a11y').onclick = () => a11ySheet();
    return;
  }
  if (ob.step === 1) {
    const roles = [
      ['keluarga', 'users', 'Keluarga', 'Catat kesehatan diri, pasangan, anak, dan orang tua.'],
      ['kader', 'hand-heart', 'Kader kesehatan', 'Pantau keluarga binaan di posyandu desa.'],
      ['nakes', 'stethoscope', 'Tenaga kesehatan', 'Bidan, perawat, dokter, atau petugas puskesmas.'],
      // Mode lokal (tanpa server): peran admin bisa dicoba langsung. Dengan server, admin ditetapkan di Spreadsheet.
      ...(hasServer() ? [] : [['admin', 'layout-grid', 'Admin konten (uji coba)', 'Kelola banner, artikel, video, dan modul. Hanya di mode uji coba.']]),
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
    go(session.user.role === 'admin' ? '#/admin' : '#/nakes');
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
    : `<div class="notice info">${icon('info')}<div>Aplikasi ini sedang berjalan dalam mode uji coba lokal, sehingga akun belum bisa dipulihkan dari perangkat lain. Silakan mulai baru.</div></div>`}
    <div class="foot"><button class="btn line block" id="back">Kembali</button></div>`, { dots: false });
  el.querySelector('#back').onclick = () => { ob.mode = 'daftar'; ob.step = 0; renderOb(); };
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
      await sync().catch(() => {}); refreshContent();
      shell(); go(['nakes', 'kader'].includes(res.user.role) ? '#/nakes' : '#/');
    } catch (x) { er.hidden = false; er.textContent = x.message; }
  });
}

// Ilustrasi "jalur hidup": sembilan fase pada satu lengkung
function lifelineArt() {
  const pts = R.STAGES.map((st, k) => { const t = k / 8; const x = 30 + t * 300; const y = 200 - Math.sin(t * Math.PI) * 130; return { ...st, x, y }; });
  return `<svg viewBox="0 0 360 260" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%">
    <path d="M30 200 Q180 -60 330 200" fill="none" stroke="#5B2BE0" stroke-opacity=".18" stroke-width="16" stroke-linecap="round"/>
    ${pts.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="${p.id === 'hamil' || p.id === 'lansia' ? 15 : 11}" fill="${p.color}"/><text x="${p.x}" y="${p.y + 32}" text-anchor="middle" font-size="11" font-weight="700" fill="#433C5E" font-family="Jakarta,sans-serif">${p.label}</text>`).join('')}
  </svg>`;
}

// =============== BERANDA (gaya mobile banking) ===============
const MENU = [
  ['#/catat', 'Catatan kesehatan', 'notebook-pen', '#5B2BE0'],
  ['#/skrining', 'Skrining', 'clipboard-check', '#C62F42'],
  ['#/belajar', 'Modul belajar', 'book-open', '#3557D6'],
  ['#/info', 'Info kesehatan', 'newspaper', '#0B8494'],
  ['#/notif', 'Jadwal', 'calendar-check', '#D9620F'],
  ['#/ai', 'Teman AI', 'sparkles', '#C23FCC'],
  ['#/darurat', 'Darurat', 'siren', '#C62F42'],
  ['more', 'Lainnya', 'layout-grid', '#6B6585'],
];

route('/', () => {
  const s = db.get(); const u = s.session.user;
  if (s.prefs.simple) return simpleHome();
  const ms = db.members();
  const m = db.activeMember();
  const isStaff = ['nakes', 'kader', 'admin'].includes(u.role);
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam';
  const allDue = ms.flatMap((x) => R.dueItems(x, db.records(x.id)).map((d) => ({ ...d, m: x })));
  const notifCount = allDue.filter((d) => d.late || daysBetween(new Date(), d.date) <= 3).length;
  const stageCol = m ? stageColor(R.stageOf(m)) : '#5B2BE0';
  const first = u.name.split(' ').find((w) => !w.endsWith('.')) || u.name;
  const bn = banners();
  const arts = articles();
  const st = m ? R.stageOf(m) : null;
  const artSorted = [...arts.filter((a) => a.stage === st), ...arts.filter((a) => a.stage !== st)].slice(0, 6);
  const lastMod = Object.entries(s.modules).filter(([, p]) => !p.done).sort((a, b) => (b[1].at || '').localeCompare(a[1].at || ''))[0];
  const cs = courses();
  const lastCourse = lastMod && cs.find((c) => c.modules.some((x) => x.id === lastMod[0]));
  const lastTitle = lastCourse?.modules.find((x) => x.id === lastMod[0])?.title;

  const hero = `<section class="hero" style="--stage:${stageCol}">
      <p class="hi">${greet},</p><h1>${esc(first)}</h1>
      ${u.desa || u.kecamatan ? `<span class="wilayah">${icon('map-pin', 'sm')}${esc([u.desa, u.kecamatan].filter(Boolean).join(', '))}</span>` : ''}
    </section>`;
  const v = page(`
    <div class="status-wrap">
      <div class="status-track" id="statusTrack" aria-label="Kartu kesehatan anggota keluarga">${ms.map(statusCard).join('')}<div class="status add"><div><div class="badge-ic" style="margin:0 auto 10px">${icon('user-plus')}</div><div class="b">Tambah anggota keluarga</div><p class="small muted" style="margin:4px 0 12px">Pasangan, anak, atau orang tua yang Anda dampingi.</p><button class="btn sm" data-add>Tambah</button></div></div></div>
      <div class="dots" id="sDots">${[...ms, 0].map((_, k) => `<i class="${k === Math.max(0, ms.indexOf(m)) ? 'on' : ''}"></i>`).join('')}</div>
    </div>
    ${isStaff ? `<a class="card row" href="#/nakes" style="text-decoration:none;color:inherit;margin-top:14px"><div class="badge-ic">${icon('map-pin')}</div><div class="grow"><div class="b">Dashboard wilayah</div><div class="small muted">${esc(u.faskes || u.kecamatan || '')}${u.status === 'menunggu' ? ' · menunggu verifikasi' : ''}</div></div>${icon('chevron-right', 'chev')}</a>` : ''}
    <nav class="menu" aria-label="Menu utama" style="margin-top:14px">${MENU.map(([h, l, i, c]) => h === 'more' ? `<button data-more style="--c:${c}"><span class="m-ic">${icon(i)}</span>${l}</button>` : `<a href="${h}" style="--c:${c}"><span class="m-ic">${icon(i)}</span>${l}</a>`).join('')}</nav>
    ${bn.length ? `<div class="sec-h"><h2>Untuk Anda</h2></div><div class="banner-track" id="bTrack">${bn.map(bannerCard).join('')}</div><div class="dots" id="bDots">${bn.map((_, k) => `<i class="${k ? '' : 'on'}"></i>`).join('')}</div>` : ''}
    ${m ? dailyBlock(m) : ''}
    ${m ? flagsBlock(m) : ''}
    ${lastMod && lastTitle ? `<div class="sec-h"><h2>Lanjutkan belajar</h2></div><a class="card row" href="#/modul/${lastMod[0]}?c=${lastCourse.id}" style="text-decoration:none;color:inherit"><div class="badge-ic" style="background:${R.stage(lastCourse.stage).color};color:#fff">${icon('play')}</div><div class="grow"><div class="b">${esc(lastTitle)}</div><div class="row small muted" style="margin-top:6px"><div class="pbar"><i style="width:${Math.round((lastMod[1].step / lastMod[1].total) * 100)}%"></i></div>${Math.round((lastMod[1].step / lastMod[1].total) * 100)}%</div></div></a>` : ''}
    <div class="sec-h"><h2>Info kesehatan</h2><a href="#/info">Lihat semua</a></div>
    <div class="hscroll">${artSorted.map(articleCard).join('')}</div>
    ${badgesBlock()}
  `, { brand: true, topClass: 'on-brand', before: hero, tour: 'home', right: `<a class="iconbtn" href="#/notif" aria-label="Pengingat${notifCount ? `, ${notifCount} baru` : ''}">${icon('bell')}${notifCount ? '<span class="dot"></span>' : ''}</a>` });
  document.querySelector('.topbar .brandmark').style.color = '#fff';

  // geser kartu status = ganti anggota aktif
  const tr = v.querySelector('#statusTrack'); const dots = [...v.querySelectorAll('#sDots i')];
  const ai = Math.max(0, ms.indexOf(m));
  requestAnimationFrame(() => { tr.scrollLeft = ai * (tr.clientWidth + 12); });
  let t;
  tr.addEventListener('scroll', () => {
    const k = Math.round(tr.scrollLeft / (tr.clientWidth + 12)); dots.forEach((d, j) => d.classList.toggle('on', j === k));
    clearTimeout(t); t = setTimeout(() => { const x = ms[k]; if (x && x.id !== db.activeMember()?.id) { db.setting('activeMemberId', x.id); go('#/'); } }, 380);
  }, { passive: true });
  v.querySelectorAll('[data-add]').forEach((b) => b.onclick = () => memberSheet(null, (x) => { db.setting('activeMemberId', x.id); go('#/'); }));
  v.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => memberSheet(db.member(b.dataset.edit), () => go('#/')));
  v.querySelector('[data-more]').onclick = moreSheet;
  bindDaily(v, m);
  // banner: titik penanda + putar otomatis pelan
  const bt = v.querySelector('#bTrack');
  if (bt) {
    const bd = [...v.querySelectorAll('#bDots i')];
    const idx = () => Math.round(bt.scrollLeft / (bt.firstElementChild.getBoundingClientRect().width + 12));
    bt.addEventListener('scroll', () => bd.forEach((d, j) => d.classList.toggle('on', j === idx())), { passive: true });
    if (!db.get().prefs.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches && bn.length > 1) {
      let paused = false; bt.addEventListener('pointerdown', () => { paused = true; });
      const timer = setInterval(() => { if (!document.body.contains(bt)) return clearInterval(timer); if (paused || document.hidden) return; const n = (idx() + 1) % bn.length; bt.children[n].scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }, 6000);
    }
  }
});

function statusCard(m) {
  const stId = R.stageOf(m); const S = R.stage(stId); const recs = db.records(m.id);
  let big = '', unit = '', meta = '', prog = null;
  if (stId === 'hamil') { const p = R.pregnancy(m.hpht); big = p.week; unit = `minggu ${p.day} hari`; meta = p.daysLeft >= 0 ? `Trimester ${p.trimester} · perkiraan lahir ${fmtDate(p.edd)}` : `Sudah lewat HPL ${-p.daysLeft} hari. Segera periksa.`; prog = p.pct; }
  else if (stId === 'nifas') { const d = daysBetween(m.delivered_at, new Date()); big = `Hari ${d}`; unit = 'dari 42 hari nifas'; meta = 'Istirahat cukup dan kenali tanda bahaya nifas.'; prog = Math.round((d / 42) * 100); }
  else if (stId === 'promil') {
    const h = db.records(m.id, 'haid')[0];
    if (h) { const f = R.fertile(h.date, +(m.cycle || 28)); const inWin = todayStr() >= f.start && todayStr() <= f.end; big = inWin ? 'Subur' : fmtShort(f.start); unit = inWin ? 'masa subur sekarang' : 'perkiraan masa subur'; meta = `Ovulasi sekitar ${fmtDate(f.ovulation)}`; }
    else { big = '—'; unit = 'catat haid terakhir'; meta = 'Untuk memperkirakan masa subur.'; }
  } else if (m.dob) {
    const a = ageLabel(m.dob).split(' '); big = a[0]; unit = a.slice(1).join(' ');
    const w = R.latest(recs, 'berat'); const td = R.latest(recs, 'td');
    meta = stId === 'lansia' || stId === 'dewasa' ? (td ? `Tensi terakhir ${td.values.sys}/${td.values.dia} · ${relDay(td.date)}` : 'Belum ada catatan tensi.') : (w ? `Berat ${w.values.value} kg · ${relDay(w.date)}` : 'Belum ada catatan berat badan.');
  }
  const due = R.dueItems(m, recs)[0];
  const flags = R.flagsFor(m, recs, db.screenings(m.id));
  const last = recs[0];
  return `<article class="status" style="--stage:${S.color}" aria-label="${esc(m.name)}, ${esc(S.long)}">
    <div class="who">${avatar(m, 40)}<div class="grow"><div class="nm">${esc(m.name)}</div><div class="ph">${esc(S.long)}</div></div><button class="iconbtn" data-edit="${m.id}" aria-label="Ubah data ${esc(m.name)}">${icon('pencil', 'sm')}</button></div>
    <div class="big"><b>${esc(big)}</b><span>${esc(unit)}</span></div>
    <div class="meta">${esc(meta)}</div>
    ${prog != null ? `<div class="bar"><i style="width:${prog}%"></i></div>` : ''}
    <div class="foot">
      <a href="#/anggota/${m.id}?tab=jadwal"><span class="k">Jadwal berikutnya</span><span class="v">${due ? `${esc(due.title.replace(/^Imunisasi /, ''))}` : 'Tidak ada'}</span><span class="k">${due ? (due.late ? 'terlambat' : relDay(due.date)) : ''}</span></a>
      <a href="#/anggota/${m.id}"><span class="k">Peringatan</span><span class="v ${flags.length ? 'alert' : ''}">${flags.length ? `${icon('triangle-alert', 'sm')} ${flags.length} perlu dicek` : `${icon('circle-check', 'sm')} Aman`}</span></a>
      <a href="#/anggota/${m.id}?tab=catatan"><span class="k">Catatan terakhir</span><span class="v">${last ? relDay(last.date) : 'Belum ada'}</span></a>
    </div>
  </article>`;
}

function bannerCard(b) {
  const inner = `<span class="deco"></span><span class="deco2"></span>${b.image ? `<img class="art" src="${esc(b.image)}" alt="" loading="lazy" onerror="this.remove()">` : ''}<div class="bt">${b.kicker ? `<div class="k">${esc(b.kicker)}</div>` : ''}<h3>${esc(b.title)}</h3>${b.text ? `<p>${esc(b.text)}</p>` : ''}</div>`;
  const ext = /^https?:/.test(b.link || '');
  return `<a class="banner" style="--bc:${esc(b.color || '#5B2BE0')}" href="${esc(b.link || '#/info')}" ${ext ? 'target="_blank" rel="noopener"' : ''}>${inner}</a>`;
}
export function articleCard(a) {
  const col = R.stage(a.stage || 'dewasa').color;
  const vid = !!a.video;
  const cover = a.cover || STAGE_ART[a.stage];
  return `<a class="art-card" href="#/info/${encodeURIComponent(a.id)}" style="--c:${col}"><div class="cv">${icon(vid ? 'play' : 'file-text')}${cover ? `<img src="${esc(cover)}" alt="" loading="lazy" style="object-fit:${a.cover ? 'cover' : 'contain'};padding:${a.cover ? 0 : '8px'}" onerror="this.remove()">` : ''}${vid ? `<span class="play">${icon('play', 'sm')} Video</span>` : ''}</div><div class="bd"><div class="tiny b" style="color:${col}">${esc(a.category || R.stage(a.stage || 'dewasa').label)}</div><div class="t">${esc(a.title)}</div><div class="m">${a.minutes ? `${a.minutes} menit baca` : ''}</div></div></a>`;
}

function dailyBlock(m) {
  const hs = habitsFor(m); if (!hs.length) return '';
  const done = hs.filter((h) => isChecked(m.id, h.id)).length; const sk = streak();
  return `<div class="sec-h"><h2>Kebiasaan hari ini</h2>${sk ? `<span class="streak">${icon('flame', 'sm')} ${sk} hari berturut-turut</span>` : ''}</div>
  <section class="daily" id="daily" data-m="${m.id}">
    <div class="head"><div class="ring" id="dRing" style="--p:${Math.round((done / hs.length) * 100)}"><b>${done}/${hs.length}</b></div><div><div class="b">${esc(m.name.split(' ')[0])}</div><div class="small muted" id="dMsg">${dailyMsg(done, hs.length)}</div></div></div>
    ${hs.map((h) => `<div class="todo ${isChecked(m.id, h.id) ? 'done' : ''}" data-h="${h.id}" role="checkbox" tabindex="0" aria-checked="${isChecked(m.id, h.id)}"><span class="bx">${icon('check', 'sm')}</span><span class="tx">${esc(h.label)}</span></div>`).join('')}
  </section>`;
}
const dailyMsg = (d, n) => (d === n ? 'Semua sudah dilakukan hari ini. Hebat!' : d ? `${n - d} lagi untuk hari ini` : 'Centang yang sudah dilakukan');
function bindDaily(v, m) {
  const box = v.querySelector('#daily'); if (!box) return;
  const hs = habitsFor(m);
  box.querySelectorAll('.todo').forEach((t) => {
    const tog = () => {
      const on = toggleHabit(m.id, t.dataset.h); t.classList.toggle('done', on); t.setAttribute('aria-checked', on);
      const d = hs.filter((h) => isChecked(m.id, h.id)).length;
      const ring = box.querySelector('#dRing'); ring.style.setProperty('--p', Math.round((d / hs.length) * 100)); ring.querySelector('b').textContent = `${d}/${hs.length}`;
      box.querySelector('#dMsg').textContent = dailyMsg(d, hs.length);
    };
    t.onclick = tog; t.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); tog(); } };
  });
}

function badgesBlock() {
  const got = db.get().activity.badges || {}; const pts = db.get().activity.points || 0;
  return `<div class="sec-h"><h2>Lencana</h2><a href="#/lencana">${pts} poin</a></div>
    <div class="hscroll badges">${BADGES.map((b) => `<div class="bdg ${got[b.id] ? '' : 'locked'}" style="--c:${b.c}"><div class="md">${icon(got[b.id] ? b.icon : 'lock')}</div>${esc(b.name)}</div>`).join('')}</div>`;
}

function flagsBlock(m) {
  const f = R.flagsFor(m, db.records(m.id), db.screenings(m.id));
  if (!f.length) return '';
  return `<div class="sec-h"><h2>Perlu perhatian</h2><a href="#/anggota/${m.id}">Detail</a></div><div class="stack">${f.slice(0, 2).map((x) => `<div class="notice ${x.level === 'merah' ? 'danger' : 'warn'}">${icon(x.level === 'merah' ? 'octagon-alert' : 'triangle-alert')}<div><b>${x.level === 'merah' ? 'Risiko tinggi: ' : 'Pantau: '}${esc(x.reason)}</b><div class="tiny" style="opacity:.8">${fmtDate(x.date)}</div></div></div>`).join('')}</div>`;
}

export function dueRow(d) {
  const dt = parseDate(d.date);
  return `<div class="due li ${d.late ? 'late' : ''}"><div class="when"><b>${dt.getDate()}</b>${fmtShort(d.date).split(' ')[1]}</div><div class="grow"><div class="t">${esc(d.title)}</div><div class="s">${d.late ? `${icon('triangle-alert', 'sm')} Terlambat · ` : ''}${relDay(d.date)}${d.m ? ` · ${esc(d.m.name.split(' ')[0])}` : ''}</div></div></div>`;
}

function moreSheet() {
  const role = db.get().session.user.role;
  const items = [
    ['#/alat', 'Alat hitung', 'calculator', 'HPL, masa subur, IMT, usia anak'],
    ['#/catat', 'Keluarga & rekam kesehatan', 'users', 'Data dan catatan setiap anggota'],
    ['#/lencana', 'Lencana & poin', 'award', 'Pencapaian keluarga Anda'],
    ['#/tampilan', 'Tampilan & aksesibilitas', 'accessibility', 'Teks besar, kontras, suara, mode sederhana'],
    ...(['nakes', 'kader', 'admin'].includes(role) ? [['#/nakes', 'Dashboard wilayah', 'map-pin', 'Pantau warga binaan']] : []),
    ...(role === 'admin' ? [['#/admin', 'Kelola konten', 'layout-grid', 'Banner, artikel, modul, petugas']] : []),
    ['#/tentang', 'Tentang Temanii', 'info', 'Ketentuan dan privasi'],
  ];
  sheet(`<h2>Semua menu</h2><div class="list" style="margin-top:12px">${items.map(([h, l, i, d]) => `<a class="li" href="${h}" data-close><div class="badge-ic">${icon(i)}</div><div class="grow"><div class="t">${l}</div><div class="s">${d}</div></div>${icon('chevron-right', 'chev')}</a>`).join('')}</div>`, { label: 'Semua menu' });
}

// ---------- Beranda mode sederhana (lansia) ----------
function simpleHome() {
  const u = db.get().session.user; const m = db.activeMember();
  const hs = m ? habitsFor(m) : [];
  const obat = hs.find((h) => h.id === 'obat');
  const v = page(`
    <h1 style="margin:6px 0 4px">Halo, ${esc(u.name.split(' ').find((w) => !w.endsWith('.')) || u.name)}</h1>
    <p class="muted" style="margin-bottom:16px">Ketuk salah satu tombol besar di bawah.</p>
    ${m ? `<a class="card row" href="#/anggota/${m.id}" style="text-decoration:none;color:inherit;margin-bottom:14px">${avatar(m, 48)}<div class="grow"><div class="b">${esc(m.name)}</div><div class="small muted">${esc(R.stage(R.stageOf(m)).long)}</div></div>${icon('chevron-right', 'chev')}</a>` : ''}
    <div class="big-tiles">
      <button class="big-tile" data-rec="td" style="--c:#C62F42">${icon('heart-pulse')}Catat tensi</button>
      <button class="big-tile" data-rec="gula" style="--c:#D9620F">${icon('droplet')}Catat gula darah</button>
      ${obat ? `<button class="big-tile" id="obat" style="--c:#2C8A47" aria-pressed="${isChecked(m.id, 'obat')}">${icon(isChecked(m.id, 'obat') ? 'circle-check' : 'pill')}${isChecked(m.id, 'obat') ? 'Obat sudah diminum' : 'Sudah minum obat?'}</button>` : `<a class="big-tile" href="#/skrining" style="--c:#2C8A47">${icon('clipboard-check')}Skrining</a>`}
      <a class="big-tile" href="#/ai" style="--c:#C23FCC">${icon('sparkles')}Tanya Teman AI</a>
      <a class="big-tile" href="#/info" style="--c:#0B8494">${icon('newspaper')}Info kesehatan</a>
      <a class="big-tile sos" href="tel:119">${icon('phone')}Darurat 119</a>
    </div>
    <button class="btn line block" style="margin-top:16px" id="full">${icon('layout-grid')} Tampilkan semua menu</button>
  `, { brand: true });
  v.querySelectorAll('[data-rec]').forEach((b) => b.onclick = () => m ? recordSheet(m, b.dataset.rec, null, () => go('#/')) : memberSheet(null, () => go('#/')));
  v.querySelector('#obat')?.addEventListener('click', () => { toggleHabit(m.id, 'obat'); go('#/'); });
  v.querySelector('#full').onclick = () => { db.pref('simple', false); document.documentElement.removeAttribute('data-simple'); go('#/'); };
}

// ---------- Darurat ----------
route('/darurat', () => {
  page(`
    <div class="notice danger" style="margin-bottom:14px">${icon('siren')}<div><b>Keadaan darurat?</b> Telepon 119 atau langsung ke IGD/puskesmas terdekat. Jangan menunggu.</div></div>
    <div class="stack">${CONFIG.EMERGENCY.map((e, k) => `<a class="btn ${k ? 'line' : 'solid-danger'} block" href="tel:${e.number}" style="justify-content:flex-start;min-height:64px">${icon('phone', 'lg')}<span style="text-align:left"><b>${esc(e.label)}</b><br><span class="small" style="opacity:.85">${esc(e.number)}${e.note ? ` · ${esc(e.note)}` : ''}</span></span></a>`).join('')}</div>
    <div class="sec-h"><h2>Cek tanda bahaya</h2></div>
    <div class="list">${['bahaya-hamil', 'bahaya-nifas', 'bahaya-bayi', 'bahaya-balita'].map((k) => `<a class="li" href="#/skrining/${k}"><div class="badge-ic" style="background:var(--danger-bg);color:var(--danger)">${icon('triangle-alert')}</div><div class="grow t">${esc(SCREENINGS[k].title)}</div>${icon('chevron-right', 'chev')}</a>`).join('')}</div>
    <div class="card flat" style="margin-top:14px"><div class="b">Siapkan sebelum berangkat</div><ul class="small" style="margin:6px 0 0;padding-left:18px;color:var(--ink-2)"><li>Buku KIA atau kartu kesehatan Temanii</li><li>Kartu JKN/BPJS dan KTP</li><li>Obat yang sedang diminum</li><li>Pendamping keluarga</li></ul></div>
  `, { title: 'Darurat', back: '#/' });
});

// ---------- Lencana ----------
route('/lencana', () => {
  const a = db.get().activity; const got = a.badges || {};
  page(`
    <div class="grid3"><div class="kpi"><div class="v">${a.points || 0}</div><div class="l">Poin</div></div><div class="kpi"><div class="v">${streak()}</div><div class="l">Hari berturut-turut</div></div><div class="kpi"><div class="v">${Object.keys(got).length}/${BADGES.length}</div><div class="l">Lencana</div></div></div>
    <div class="sec-h"><h2>Lencana</h2></div>
    <div class="list">${BADGES.map((b) => `<div class="li"><div class="bdg ${got[b.id] ? '' : 'locked'}" style="--c:${b.c};width:auto"><div class="md" style="margin:0;width:44px;height:44px">${icon(got[b.id] ? b.icon : 'lock')}</div></div><div class="grow"><div class="t">${esc(b.name)}</div><div class="s">${got[b.id] ? `Didapat ${fmtDate(got[b.id])}` : 'Belum didapat'}</div></div></div>`).join('')}</div>
    <div class="sec-h"><h2>Cara mendapat poin</h2></div>
    <div class="card flat small"><div class="row between"><span>Mencatat kesehatan</span><b>+5</b></div><div class="row between"><span>Mencentang kebiasaan harian</span><b>+2</b></div><div class="row between"><span>Menyelesaikan skrining</span><b>+5</b></div><div class="row between"><span>Menyelesaikan modul</span><b>+20</b></div><div class="row between"><span>Nilai kuis sempurna</span><b>+10</b></div></div>
  `, { title: 'Lencana & poin', back: 'history' });
});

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
      ${scr.length ? `<div class="list">${scr.map((s) => `<div class="li">${riskIcon(s.level)}<div class="grow"><div class="t">${esc(s.title)}</div><div class="s">${esc(s.label)} · ${fmtDate(s.created_at)}</div></div></div>`).join('')}</div>` : '<p class="muted small">Belum ada skrining.</p>'}`;
  }
  const v = page(`
    <div class="row" style="margin-bottom:14px"><span class="mchip" style="border:0;padding:0;background:none">${avatar(m, 52)}</span>
      <div class="grow"><h1 style="font-size:22px">${esc(m.name)}</h1><div class="small"><span class="b" style="color:${S.color}">${esc(S.long)}</span>${m.dob ? ` · ${ageLabel(m.dob)}` : ''}</div></div></div>
    <div class="seg" role="tablist" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
    ${body}
    <div class="print-only small" style="margin-top:20px">Dicetak dari Temanii pada ${fmtDate(new Date(), true)}. Catatan mandiri — bukan pengganti rekam medis resmi.</div>
    <div style="height:70px"></div>
    <div class="composer no-print" style="background:none"><button class="btn block" id="add" style="box-shadow:0 10px 24px -10px rgba(91,43,224,.7)">${icon('plus')} Tambah catatan</button></div>
  `, { title: 'Rekam kesehatan', back: 'history', tour: 'anggota', right: `<button class="iconbtn" id="edit" aria-label="Ubah data">${icon('pencil')}</button>` });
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
