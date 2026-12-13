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
import { requireUnlocked, privacyCard, bindPrivacy } from './privacy.js';
const R = window.TemaniiRules;

// =============== BERANDA (gaya mobile banking) ===============
// Menu beranda: 4 fitur inti + 3 fitur sesuai fase anggota aktif + "Semua fitur"
const CORE = [['#/catat', 'Catatan kesehatan', 'notebook-pen', '#5B2BE0'], ['#/skrining', 'Skrining', 'clipboard-check', '#C62F42'], ['#/belajar', 'Modul belajar', 'book-open', '#3557D6'], ['#/ai', 'Teman AI', 'sparkles', '#C23FCC']];
const BY_STAGE = {
  promil: [['#/alat/subur', 'Masa subur', 'calendar', '#EC4F8C'], ['#/skrining/promil', 'Cek kesiapan', 'flower-2', '#EC4F8C'], ['#/info?s=promil', 'Info promil', 'newspaper', '#0B8494']],
  hamil: [['#/alat/janin', 'Gerak janin', 'footprints', '#8A44E6'], ['#/skrining/bahaya-hamil', 'Tanda bahaya', 'triangle-alert', '#C62F42'], ['#/notif', 'Jadwal periksa', 'calendar-check', '#D9620F']],
  nifas: [['#/skrining/bahaya-nifas', 'Tanda bahaya', 'triangle-alert', '#C62F42'], ['#/skrining/jiwa', 'Cek perasaan', 'brain', '#8A44E6'], ['#/notif', 'Jadwal nifas', 'calendar-check', '#D9620F']],
  bayi: [['@jadwal', 'Imunisasi', 'syringe', '#3557D6'], ['#/skrining/bahaya-bayi', 'Tanda bahaya', 'triangle-alert', '#C62F42'], ['#/skrining/perkembangan', 'Tumbuh kembang', 'footprints', '#0B8494']],
  balita: [['@jadwal', 'Imunisasi', 'syringe', '#3557D6'], ['#/skrining/perkembangan', 'Tumbuh kembang', 'footprints', '#0B8494'], ['#/skrining/bahaya-balita', 'Anak sakit?', 'triangle-alert', '#C62F42']],
  anak: [['@berat', 'Berat & tinggi', 'ruler', '#1677C9'], ['#/info?s=anak', 'Info anak', 'newspaper', '#0B8494'], ['#/skrining/bahaya-balita', 'Anak sakit?', 'triangle-alert', '#C62F42']],
  remaja: [['#/skrining/anemia-remaja', 'Cek anemia', 'droplets', '#C62F42'], ['#/skrining/jiwa', 'Cek perasaan', 'brain', '#8A44E6'], ['#/info?s=remaja', 'Info remaja', 'newspaper', '#0B8494']],
  dewasa: [['#/skrining/ptm', 'Risiko PTM', 'heart-pulse', '#C62F42'], ['#/alat/imt', 'Cek IMT', 'gauge', '#2C8A47'], ['#/info?s=dewasa', 'Info kesehatan', 'newspaper', '#0B8494']],
  lansia: [['@td', 'Catat tensi', 'heart-pulse', '#C62F42'], ['#/skrining/jatuh', 'Risiko jatuh', 'person-standing', '#D9620F'], ['#/darurat', 'Darurat', 'siren', '#C62F42']],
};
function menuFor(m) {
  const st = m ? R.stageOf(m) : null;
  const extra = st ? BY_STAGE[st] : [['#/info', 'Info kesehatan', 'newspaper', '#0B8494'], ['#/notif', 'Jadwal', 'calendar-check', '#D9620F'], ['#/darurat', 'Darurat', 'siren', '#C62F42']];
  return [...CORE.slice(0, 2), ...extra.slice(0, 2), CORE[2], CORE[3], extra[2], ['#/fitur', 'Semua fitur', 'layout-grid', '#6B6585']];
}
const menuHref = (h, m) => (h === '@jadwal' ? `#/anggota/${m?.id}?tab=jadwal` : h);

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
    <nav class="menu" aria-label="Menu utama" style="margin-top:14px">${menuFor(m).map(([h, l, i, c]) => h.startsWith('@') && h !== '@jadwal' ? `<button data-rec="${h.slice(1)}" style="--c:${c}"><span class="m-ic">${icon(i)}</span>${l}</button>` : `<a href="${menuHref(h, m)}" style="--c:${c}"><span class="m-ic">${icon(i)}</span>${l}</a>`).join('')}</nav>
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
  v.querySelectorAll('[data-unlock]').forEach((b) => b.onclick = () => requireUnlocked(db.member(b.dataset.unlock), () => go('#/')));
  v.querySelectorAll('.menu [data-rec]').forEach((b) => b.onclick = () => (m ? recordSheet(m, b.dataset.rec, null, () => go('#/')) : memberSheet(null, () => go('#/'))));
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
  const sharedTag = m.shared ? `<span class="shared-tag">${icon('hand-heart', 'sm')} Didampingi</span>` : '';
  if (!db.canSee(m.id)) {
    return `<article class="status" style="--stage:${S.color}" aria-label="${esc(m.name)}, terkunci"><div class="who">${avatar(m, 40)}<div class="grow"><div class="nm">${esc(m.name)}</div><div class="ph">${esc(S.long)}</div>${sharedTag}</div></div>
      <div class="lockgate" style="padding:14px 0 4px"><div class="badge-ic">${icon('lock', 'lg')}</div><div class="b">Rekam kesehatan terkunci</div><p class="small muted" style="margin:4px 0 12px">Dilindungi PIN pribadi ${esc(m.name.split(' ')[0])}.</p><button class="btn sm" data-unlock="${m.id}">Buka dengan PIN</button></div></article>`;
  }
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
    <div class="who">${avatar(m, 40)}<div class="grow"><div class="nm">${esc(m.name)}${db.isLocked(m.id) ? ` ${icon('lock', 'sm')}` : ''}</div><div class="ph">${esc(S.long)}</div>${sharedTag}</div>${m.shared ? '' : `<button class="iconbtn" data-edit="${m.id}" aria-label="Ubah data ${esc(m.name)}">${icon('pencil', 'sm')}</button>`}</div>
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
  const ART_IC = { promil: 'flower-2', hamil: 'heart', nifas: 'heart-pulse', bayi: 'baby', balita: 'footprints', anak: 'school', remaja: 'smile', dewasa: 'apple', lansia: 'person-standing' };
  return `<a class="art-card" href="#/info/${encodeURIComponent(a.id)}" style="--c:${col}"><div class="cv">${icon(vid ? 'play' : ART_IC[a.stage] || 'file-text')}${a.cover ? `<img src="${esc(a.cover)}" alt="" loading="lazy" onerror="this.remove()">` : ''}${vid ? `<span class="play">${icon('play', 'sm')} Video</span>` : ''}</div><div class="bd"><div class="tiny b" style="color:${col}">${esc(a.category || R.stage(a.stage || 'dewasa').label)}</div><div class="t">${esc(a.title)}</div><div class="m">${a.minutes ? `${a.minutes} menit baca` : ''}</div></div></a>`;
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

// ---------- Semua fitur ----------
route('/fitur', () => {
  const role = db.get().session.user.role; const m = db.activeMember();
  const G = [
    ['Kesehatan keluarga', [['#/catat', 'Catatan kesehatan', 'notebook-pen', '#5B2BE0'], ['#/skrining?all=1', 'Semua skrining', 'clipboard-check', '#C62F42'], ['#/notif', 'Jadwal & pengingat', 'calendar-check', '#D9620F'], ['#/alat', 'Alat hitung', 'calculator', '#2C8A47'], ['#/alat/janin', 'Gerak janin', 'footprints', '#8A44E6'], [m ? `#/kartu/${m.id}` : '#/catat', 'Kartu kesehatan', 'printer', '#3557D6']]],
    ['Belajar & informasi', [['#/belajar', 'Modul belajar', 'book-open', '#3557D6'], ['#/info', 'Info kesehatan', 'newspaper', '#0B8494'], ['#/ai', 'Teman AI', 'sparkles', '#C23FCC'], ['#/lencana', 'Lencana & poin', 'award', '#B7791F']]],
    ['Keluarga & pendamping', [['#/profil', 'Anggota keluarga', 'users', '#5B2BE0'], ['#/pendamping', 'Pendamping', 'hand-heart', '#D9620F']]],
    ['Bantuan', [['#/darurat', 'Darurat', 'siren', '#C62F42'], ['#/tampilan', 'Tampilan', 'accessibility', '#6B6585'], ['#/tentang', 'Tentang', 'info', '#6B6585']]],
    ...(['nakes', 'kader', 'admin'].includes(role) ? [['Petugas', [['#/nakes', 'Dashboard wilayah', 'map-pin', '#0B8494'], ...(role === 'admin' ? [['#/admin', 'Kelola konten', 'layout-grid', '#5B2BE0']] : [])]]] : []),
  ];
  page(G.map(([t, items]) => `<div class="sec-h"><h2>${t}</h2></div><nav class="menu" aria-label="${t}">${items.map(([h, l, i, c]) => `<a href="${h}" style="--c:${c}"><span class="m-ic">${icon(i)}</span>${l}</a>`).join('')}</nav>`).join(''), { title: 'Semua fitur', back: '#/' });
});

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
  if (!db.canSee(m.id)) {
    const v = page(`<div class="card lockgate"><div class="badge-ic">${icon('lock', 'lg')}</div><h2>Rekam kesehatan ${esc(m.name.split(' ')[0])} terkunci</h2><p class="muted small" style="margin:6px 0 16px">Catatan ini dilindungi PIN pribadi dan disimpan tersandi.</p><button class="btn" id="un">${icon('lock')} Masukkan PIN</button></div>`, { title: 'Rekam kesehatan', back: 'history' });
    v.querySelector('#un').onclick = () => requireUnlocked(m, () => go(`#/anggota/${id}?tab=${q.tab || 'ringkas'}`));
    setTimeout(() => v.querySelector('#un')?.click(), 150);
    return;
  }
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
      <button class="btn line block" style="margin-top:14px" id="print">${icon('printer')} Cetak / simpan PDF kartu kesehatan</button>
      ${privacyCard(m)}`;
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
      <div class="grow"><h1 style="font-size:var(--t-xl)">${esc(m.name)}</h1><div class="small"><span class="b" style="color:${S.color}">${esc(S.long)}</span>${m.dob ? ` · ${ageLabel(m.dob)}` : ''}</div>${m.shared ? `<span class="shared-tag">${icon('hand-heart', 'sm')} Didampingi · ${m.shared.perm === 'catat' ? 'lihat & catat' : 'hanya lihat'}</span>` : ''}${db.isLocked(m.id) ? ` <span class="tag ok">${icon('lock')} Terkunci PIN</span>` : ''}</div></div>
    <div class="seg" role="tablist" style="margin-bottom:14px">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
    ${body}
    <div class="print-only small" style="margin-top:20px">Dicetak dari Temanii pada ${fmtDate(new Date(), true)}. Catatan mandiri — bukan pengganti rekam medis resmi.</div>
    <div style="height:70px"></div>
    ${m.shared && m.shared.perm !== 'catat' ? '' : `<div class="composer no-print" style="background:none"><button class="btn block" id="add" style="box-shadow:0 10px 24px -10px rgba(91,43,224,.7)">${icon('plus')} Tambah catatan</button></div>`}
  `, { title: 'Rekam kesehatan', back: 'history', tour: 'anggota', right: m.shared ? '' : `<button class="iconbtn" id="edit" aria-label="Ubah data">${icon('pencil')}</button>` });
  v.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => go(`#/anggota/${id}?tab=${b.dataset.tab}`));
  v.querySelector('#add')?.addEventListener('click', () => recordTypePicker(m, () => go(`#/anggota/${id}?tab=catatan`)));
  document.querySelector('#edit')?.addEventListener('click', () => memberSheet(m, () => go(`#/anggota/${id}`)));
  bindPrivacy(v, m, () => go(`#/anggota/${id}`));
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
