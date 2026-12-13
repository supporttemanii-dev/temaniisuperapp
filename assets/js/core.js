// Inti aplikasi: router, kerangka tampilan, sheet anggota & catatan.
import { db } from './db.js';
import { $, esc, icon, fmtDate, todayStr, ageLabel, daysBetween } from './util.js';
import { sheet, toast, recordForm, bindSeg, readRecordForm, avatar, levelTag, confirmSheet } from './ui.js';
import { RECORD_TYPES, summarize } from './content.js';
import { hasServer, sync, isOnline } from './api.js';
import { startTour } from './tour.js';
import { award } from './gamify.js';
import { requireUnlocked } from './privacy.js';
const R = window.TemaniiRules;

export const routes = [];
export const OPEN_ROUTES = ['/mulai', '/daftar', '/masuk', '/lupa'];
// status kunci aplikasi (PIN) — diatur oleh auth.js
export const appLock = { locked: false, next: null };
export function route(pattern, handler) { routes.push({ re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), handler }); }
export const go = (h) => { if (location.hash === h) dispatch(); else location.hash = h; };

const NAV = [
  ['#/', 'Beranda', 'house'], ['#/catat', 'Catatan', 'notebook-pen'], ['#/ai', 'Teman AI', 'sparkles', true], ['#/belajar', 'Belajar', 'book-open'], ['#/profil', 'Profil', 'user'],
];

export function shell() {
  const s = db.get(); const role = s.session?.user?.role;
  const isStaff = ['nakes', 'kader', 'admin'].includes(role);
  const nav = isStaff ? [NAV[0], ['#/nakes', 'Wilayah', 'map-pin'], NAV[2], NAV[3], NAV[4]] : NAV;
  const side = [...NAV.slice(0, 2), ['#/skrining', 'Skrining', 'clipboard-check'], ['#/info', 'Info kesehatan', 'newspaper'], ...NAV.slice(2),
    ...(isStaff ? [['#/nakes', 'Dashboard wilayah', 'map-pin']] : []), ...(role === 'admin' ? [['#/admin', 'Kelola konten', 'layout-grid']] : []), ['#/tampilan', 'Tampilan & aksesibilitas', 'accessibility']];
  document.getElementById('app').innerHTML = `
  <a class="sr-only" href="#main">Lewati ke konten</a>
  <div class="shell">
    <nav class="side" aria-label="Navigasi utama">
      <div class="brandmark"><img src="assets/icons/icon-192.png" alt="">Temanii</div>
      ${side.map(([h, l, i]) => `<a href="${h}" data-nav="${h}">${icon(i)}<span>${l}</span></a>`).join('')}
      <div class="foot">Temanii · pendamping kesehatan keluarga sepanjang hayat</div>
    </nav>
    <main class="main" id="main" tabindex="-1"></main>
    <nav class="bnav" aria-label="Navigasi bawah">
      ${nav.map(([h, l, i, ai]) => ai ? `<a href="${h}" data-nav="${h}" class="ai-tab" data-tour="ai"><span class="bubble">${icon(i)}</span><span>${l}</span></a>` : `<a href="${h}" data-nav="${h}">${icon(i)}<span>${l}</span></a>`).join('')}
    </nav>
  </div>`;
}

export function syncPill() {
  const s = db.get();
  if (s.session?.mode !== 'server') return `<span class="sync-pill" title="Data tersimpan di perangkat ini">${icon('lock', 'sm')}Lokal</span>`;
  if (!isOnline()) return `<span class="sync-pill off">${icon('cloud-off', 'sm')}Offline</span>`;
  const n = s.outbox.length;
  return `<button class="sync-pill" data-sync title="Sinkronkan sekarang">${icon(n ? 'refresh-cw' : 'cloud', 'sm')}${n ? `${n} antre` : 'Tersinkron'}</button>`;
}

// Render halaman. opts: {title, back, right}
export function page(html, { title, back, right = '', brand = false, tour = null, listen = true, before = '', topClass = '' } = {}) {
  const main = document.getElementById('main');
  const tools = `${tour ? `<button class="iconbtn" data-help aria-label="Petunjuk halaman" data-tour="help">${icon('circle-help')}</button>` : ''}`;
  const top = brand
    ? `<div class="brandmark"><img src="assets/icons/icon-192.png" alt="">Temanii</div>${right}${tools}`
    : `${back ? `<button class="iconbtn" data-back="${esc(back)}" aria-label="Kembali">${icon('arrow-left')}</button>` : ''}<h1 class="title">${esc(title || '')}</h1>${right}${tools}`;
  main.innerHTML = `<header class="topbar ${topClass}">${top}</header>${before}<div class="view">${html}</div>`;
  main.querySelector('[data-back]')?.addEventListener('click', (e) => { const b = e.currentTarget.dataset.back; if (history.length > 1 && b === 'history') history.back(); else go(b === 'history' ? '#/' : b); });
  main.querySelector('[data-sync]')?.addEventListener('click', doSync);
  if (tour) {
    main.querySelector('[data-help]').onclick = () => startTour(tour, { force: true });
    setTimeout(() => { if (location.hash && document.body.contains(main)) startTour(tour); }, 650);
  }
  window.scrollTo(0, 0);
  return main.querySelector('.view');
}

export async function doSync() {
  try { const r = await sync(); if (!r?.skipped) toast('Data tersinkron'); dispatch(); } catch (e) { toast(e.message); }
}

export function dispatch() {
  const s = db.get();
  const hash = location.hash.replace(/^#/, '') || '/';
  const path = hash.split('?')[0];
  const open = OPEN_ROUTES.some((p) => path.startsWith(p));
  if (!s.session && !open) { location.replace('#/mulai'); return; }
  if (s.session && appLock.locked && !path.startsWith('/kunci')) { appLock.next = hash; location.replace('#/kunci'); return; }
  if (s.session && !open && !path.startsWith('/kunci') && !document.querySelector('.shell')) shell();
  const q = Object.fromEntries(new URLSearchParams(hash.split('?')[1] || ''));
  for (const r of routes) {
    const m = path.match(r.re);
    if (m) {
      if (!open && !path.startsWith('/kunci') && !document.querySelector('.shell')) shell();
      document.querySelectorAll('[data-nav]').forEach((a) => {
        const h = a.dataset.nav.slice(1);
        a.classList.toggle('on', h === '/' ? path === '/' : path.startsWith(h));
      });
      try { r.handler({ ...m.groups }, q); } catch (e) { console.error(e); page(`<div class="notice danger">${icon('circle-alert')}<div>Terjadi kesalahan saat membuka halaman: ${esc(e.message)}</div></div>`, { title: 'Ups', back: '#/' }); }
      return;
    }
  }
  go('#/');
}

// ---------------- Anggota keluarga ----------------
const REL = [['diri', 'Saya sendiri'], ['pasangan', 'Pasangan'], ['anak', 'Anak'], ['ortu', 'Orang tua'], ['lain', 'Lainnya']];
export function memberSheet(prefill, onSaved) {
  if (prefill?.shared) return toast('Profil ini dikelola oleh pemilik data. Anda hanya pendamping.');
  const existing = prefill?.id ? prefill : null;
  const m = prefill || { relation: db.members().length ? 'anak' : 'diri', sex: 'P' };
  const status = m.hpht && !m.delivered_at ? 'hamil' : m.delivered_at && daysBetween(m.delivered_at, new Date()) <= 42 ? 'nifas' : m.promil ? 'promil' : 'none';
  sheet(`
    <h2>${existing ? 'Ubah data anggota' : 'Tambah anggota keluarga'}</h2>
    <p class="muted small" style="margin-bottom:14px">Data ini membentuk catatan kesehatan pribadi setiap anggota.</p>
    <form id="mForm" class="stack" novalidate>
      <div class="field"><label for="m_name">Nama lengkap</label><input class="input" id="m_name" name="name" value="${esc(m.name || '')}" required autocomplete="name"></div>
      <div class="grid2">
        <div class="field"><label for="m_rel">Hubungan</label><select class="input" id="m_rel" name="relation">${REL.map(([v, l]) => `<option value="${v}" ${m.relation === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><span class="lbl">Jenis kelamin</span><input type="hidden" name="sex" value="${m.sex || 'P'}"><div class="seg" data-seg="sex"><button type="button" data-v="P" class="${m.sex !== 'L' ? 'on' : ''}">Perempuan</button><button type="button" data-v="L" class="${m.sex === 'L' ? 'on' : ''}">Laki-laki</button></div></div>
      </div>
      <div class="field"><label for="m_dob">Tanggal lahir</label><input class="input" type="date" id="m_dob" name="dob" max="${todayStr()}" value="${esc(m.dob || '')}" required></div>
      <div id="pregBox" class="stack" ${m.sex === 'L' ? 'hidden' : ''}>
        <div class="field"><span class="lbl">Kondisi saat ini</span><input type="hidden" name="status" value="${status}">
          <div class="opts" data-seg="status">${[['none', 'Tidak ada'], ['promil', 'Sedang promil'], ['hamil', 'Sedang hamil'], ['nifas', 'Baru melahirkan']].map(([v, l]) => `<button type="button" data-v="${v}" class="${status === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="field" id="hphtBox" ${status === 'hamil' ? '' : 'hidden'}><label for="m_hpht">Hari pertama haid terakhir (HPHT)</label><input class="input" type="date" id="m_hpht" name="hpht" max="${todayStr()}" value="${esc(m.hpht || '')}"><span class="hint">Dipakai untuk menghitung usia kehamilan dan HPL.</span></div>
        <div class="field" id="delBox" ${status === 'nifas' ? '' : 'hidden'}><label for="m_del">Tanggal melahirkan</label><input class="input" type="date" id="m_del" name="delivered_at" max="${todayStr()}" value="${esc(m.delivered_at || '')}"></div>
      </div>
      <details><summary class="small b" style="cursor:pointer;padding:6px 0">Info kesehatan tambahan (opsional)</summary>
        <div class="stack" style="margin-top:10px">
          <div class="grid2"><div class="field"><label for="m_blood">Golongan darah</label><select class="input" id="m_blood" name="blood">${['', 'A', 'B', 'AB', 'O'].map((b) => `<option ${m.blood === b ? 'selected' : ''} value="${b}">${b || 'Belum tahu'}</option>`).join('')}</select></div>
          <div class="field"><label for="m_bpjs">No. JKN/BPJS</label><input class="input" id="m_bpjs" name="jkn" inputmode="numeric" value="${esc(m.jkn || '')}"></div></div>
          <div class="field"><label for="m_cond">Penyakit / kondisi yang dimiliki</label><input class="input" id="m_cond" name="conditions" placeholder="mis. hipertensi, asma" value="${esc(m.conditions || '')}"></div>
          <div class="field"><label for="m_all">Alergi</label><input class="input" id="m_all" name="allergies" placeholder="obat, makanan" value="${esc(m.allergies || '')}"></div>
        </div></details>
      <div id="mErr" class="notice danger" hidden></div>
      <button class="btn block" type="submit">${icon('check')} Simpan</button>
      ${existing ? `<button type="button" class="btn danger block" id="mDel">${icon('trash-2')} Hapus anggota</button>` : ''}
    </form>`, {
    label: 'Data anggota keluarga',
    onMount(el, close) {
      bindSeg(el);
      const f = el.querySelector('#mForm');
      el.querySelector('[data-seg="sex"]').addEventListener('click', () => setTimeout(() => { el.querySelector('#pregBox').hidden = f.sex.value === 'L'; }));
      el.querySelector('[data-seg="status"]').addEventListener('click', () => setTimeout(() => { el.querySelector('#hphtBox').hidden = f.status.value !== 'hamil'; el.querySelector('#delBox').hidden = f.status.value !== 'nifas'; }));
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(f));
        const err = [];
        if (!v.name.trim()) err.push('Nama wajib diisi.');
        if (!v.dob) err.push('Tanggal lahir wajib diisi.');
        if (v.sex === 'P' && v.status === 'hamil') {
          if (!v.hpht) err.push('Isi HPHT untuk menghitung usia kehamilan.');
          else if (daysBetween(v.hpht, new Date()) > 300) err.push('HPHT lebih dari 43 minggu lalu. Periksa kembali tanggalnya.');
        }
        if (v.sex === 'P' && v.status === 'nifas' && !v.delivered_at) err.push('Isi tanggal melahirkan.');
        if (err.length) { const b = el.querySelector('#mErr'); b.hidden = false; b.textContent = err.join(' '); return; }
        const rec = {
          ...(existing || {}), name: v.name.trim(), relation: v.relation, sex: v.sex, dob: v.dob, blood: v.blood, jkn: v.jkn, conditions: v.conditions, allergies: v.allergies,
          promil: v.sex === 'P' && v.status === 'promil', hpht: v.sex === 'P' && v.status === 'hamil' ? v.hpht : '', delivered_at: v.sex === 'P' && v.status === 'nifas' ? v.delivered_at : (existing?.delivered_at && v.status !== 'hamil' ? existing.delivered_at : ''),
        };
        const saved = db.saveMember(rec);
        if (!db.get().settings.activeMemberId) db.setting('activeMemberId', saved.id);
        close(); toast(existing ? 'Data diperbarui' : `${saved.name.split(' ')[0]} ditambahkan`); onSaved?.(saved);
      });
      el.querySelector('#mDel')?.addEventListener('click', async () => {
        close();
        if (await confirmSheet('Hapus anggota?', `Semua catatan ${existing.name} akan ikut terhapus dari perangkat ini.`, 'Hapus', true)) { db.deleteMember(existing.id); toast('Anggota dihapus'); go('#/'); }
      });
    },
  });
}

// ---------------- Catatan kesehatan ----------------
export function recordSheet(member, type, existing, onSaved) {
  const def = RECORD_TYPES[type]; if (!def || !member) return;
  if (member.shared && member.shared.perm !== 'catat') return toast('Izin Anda hanya melihat. Minta pemilik data memberi izin mencatat.', 4000);
  if (!db.canSee(member.id)) return requireUnlocked(member, () => recordSheet(db.member(member.id), type, existing, onSaved));
  sheet(`<div class="row" style="margin-bottom:12px"><div class="badge-ic">${icon(def.icon)}</div><div class="grow"><h2>${esc(def.label)}</h2><div class="muted small">${esc(member.name)}</div></div></div>
    ${recordForm(type, def, existing)}`, {
    label: def.label,
    onMount(el, close) {
      bindSeg(el);
      const f = el.querySelector('#recForm');
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const { values, date, errs } = readRecordForm(f, def);
        if (errs.length) { const b = el.querySelector('#formErr'); b.hidden = false; b.textContent = errs.join(' '); return; }
        let rec; try { rec = db.saveRecord({ ...(existing || {}), member_id: member.id, type, date, values }); } catch (x) { const b = el.querySelector('#formErr'); b.hidden = false; b.textContent = x.message; return; }
        if (!existing?.id) award('record');
        // simpan IMT otomatis bila ada berat & tinggi dewasa
        close();
        const c = R.classify(type, values, member);
        if (c && c.level !== 'hijau') {
          sheet(`<div class="result ${c.level === 'merah' ? 'danger' : 'warn'}"><h2>${esc(c.label)}</h2><p>${esc(c.advice || '')}</p></div>
            <p class="small muted" style="margin:12px 0">${esc(def.label)}: ${esc(summarize(type, values))}. Catatan ini akan terlihat oleh petugas kesehatan bila Anda mengizinkan berbagi data.</p>
            ${c.level === 'merah' ? `<a class="btn block danger" href="tel:119">${icon('phone')} Hubungi 119</a>` : ''}
            <button class="btn line block" data-close style="margin-top:8px">Mengerti</button>`, { label: 'Hasil' });
        } else toast('Catatan tersimpan');
        onSaved?.(rec);
      });
    },
  });
}

export function pickMemberThen(fn) {
  const ms = db.members();
  if (ms.length === 1) return fn(ms[0]);
  if (!ms.length) return memberSheet(null, fn);
  sheet(`<h2>Untuk siapa?</h2><div class="list" style="margin-top:12px">${ms.map((m) => `<button class="li" data-m="${m.id}"><span class="mchip" style="border:0;padding:0">${avatar(m)}</span><div class="grow"><div class="t">${esc(m.name)}</div><div class="s">${esc(R.stage(R.stageOf(m)).long)}</div></div>${icon('chevron-right', 'chev')}</button>`).join('')}</div>`, {
    onMount: (el, close) => el.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) { close(); fn(db.member(b.dataset.m)); } }),
  });
}

export function recordTypePicker(member, onSaved) {
  if (member.shared && member.shared.perm !== 'catat') return toast('Izin Anda hanya melihat. Minta pemilik data memberi izin mencatat.', 4000);
  if (!db.canSee(member.id)) return requireUnlocked(member, () => recordTypePicker(db.member(member.id), onSaved));
  const st = R.stageOf(member);
  const types = Object.entries(RECORD_TYPES).filter(([, d]) => d.stages.includes(st));
  sheet(`<h2>Catat untuk ${esc(member.name.split(' ')[0])}</h2><p class="muted small">${esc(R.stage(st).long)}</p>
    <div class="grid3" style="margin-top:14px">${types.map(([k, d]) => `<button class="metric" data-t="${k}" style="border:0;text-align:center;padding:12px 6px"><div class="badge-ic" style="margin:0 auto 6px">${icon(d.icon)}</div><div class="small b">${esc(d.label)}</div></button>`).join('')}</div>`, {
    onMount: (el, close) => el.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) { close(); recordSheet(member, b.dataset.t, null, onSaved); } }),
  });
}

export function recordRow(r, member) {
  const def = RECORD_TYPES[r.type]; if (!def) return '';
  const c = R.classify(r.type, r.values, member);
  return `<div class="li" data-rec="${r.id}"><div class="badge-ic">${icon(def.icon)}</div><div class="grow"><div class="t">${esc(summarize(r.type, r.values))}</div><div class="s">${esc(def.label)} · ${fmtDate(r.date)}${r.source === 'nakes' ? ' · dicatat petugas' : ''}</div></div>${c && c.level !== 'hijau' ? levelTag(c) : ''}</div>`;
}

export { hasServer };
