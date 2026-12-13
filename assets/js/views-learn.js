// Belajar (katalog kelas), Info kesehatan (artikel & video), Teman AI, Profil.
import { db } from './db.js';
import { CONFIG } from './config.js';
import { esc, icon, fmtDate, download, nowISO } from './util.js';
import { toast, avatar, sheet, confirmSheet } from './ui.js';
import { route, page, go, memberSheet, doSync } from './core.js';
import { courses, articles, article, md, youtubeId, STAGE_ART } from './store.js';
import { ask, suggestions, detectRedFlag } from './ai.js';
import { call, hasServer, sync } from './api.js';
import { setCoursesRef } from './gamify.js';
import { articleCard } from './views-home.js';
import { logout, changeDevicePin, lockApp, hasDevicePin } from './auth.js';
import { acceptShareSheet } from './privacy.js';
import { withBusy } from './ui.js';
const R = window.TemaniiRules;

// =============== BELAJAR ===============
route('/belajar', (_, q) => {
  const m = db.activeMember();
  const cs = courses(); setCoursesRef(cs);
  const st = q.s || (m ? R.stageOf(m) : 'promil');
  const mine = cs.filter((c) => c.stage === st || (st === 'bayi' && c.id === 'menyusui'));
  const arts = articles().filter((a) => a.stage === st);
  const mods = db.get().modules;
  const totalDone = Object.values(mods).filter((x) => x.done).length;
  const total = cs.reduce((a, c) => a + c.modules.length, 0);
  const v = page(`
    <div class="card row" style="margin-bottom:14px"><div class="ring" style="--p:${Math.round((totalDone / Math.max(1, total)) * 100)}"><b>${totalDone}</b></div><div class="grow"><div class="b">${totalDone} dari ${total} modul selesai</div><div class="small muted">Belajar 10–15 menit sehari sudah cukup.</div></div></div>
    <div class="chips" role="tablist" aria-label="Fase hidup">${R.STAGES.map((s) => `<button class="chip ${s.id === st ? 'on' : ''}" role="tab" aria-selected="${s.id === st}" data-s="${s.id}">${esc(s.label)}</button>`).join('')}</div>
    <div class="stack" style="margin-top:12px">${mine.map(courseCard).join('')}</div>
    ${!mine.length ? `<div class="notice info" style="margin-top:12px">${icon('info')}<div>Kelas interaktif untuk fase ${esc(R.stage(st).label.toLowerCase())} sedang disiapkan. Sementara itu, baca info kesehatan di bawah.</div></div>` : ''}
    ${arts.length ? `<div class="sec-h"><h2>Bacaan singkat</h2><a href="#/info?s=${st}">Semua</a></div><div class="hscroll">${arts.map(articleCard).join('')}</div>` : ''}
  `, { title: 'Modul belajar', tour: 'belajar' });
  v.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => go(`#/belajar?s=${b.dataset.s}`));
  v.querySelector('.chip.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
});
const COURSE_IC = { kesuburan: 'flower-2', trimester1: 'heart', trimester2: 'baby', trimester3: 'calendar-check', nifas: 'heart-pulse', menyusui: 'milk', bayi06: 'baby', bayi612: 'apple', anak13: 'footprints' };
const STAGE_IC = { promil: 'flower-2', hamil: 'heart', nifas: 'heart-pulse', bayi: 'baby', balita: 'footprints', anak: 'school', remaja: 'smile', dewasa: 'activity', lansia: 'person-standing' };
export const courseIcon = (c) => COURSE_IC[c.id] || STAGE_IC[c.stage] || 'book-heart';
function courseCard(c) {
  const done = c.modules.filter((x) => db.moduleProgress(x.id)?.done).length;
  const pct = Math.round((done / Math.max(1, c.modules.length)) * 100);
  const col = R.stage(c.stage).color;
  return `<a class="course" href="#/kursus/${c.id}" style="--c:${col}"><div class="cv">${icon(courseIcon(c), 'xl')}</div>
    <div class="bd"><div class="t">${esc(c.title)}</div><div class="d">${esc(c.desc || '')}</div><div class="row small"><div class="pbar"><i style="width:${pct}%"></i></div><span class="muted b">${done}/${c.modules.length}</span></div></div></a>`;
}

route('/kursus/:id', ({ id }) => {
  const c = courses().find((x) => x.id === id); if (!c) return go('#/belajar');
  const col = R.stage(c.stage).color;
  const nextUp = c.modules.find((x) => !db.moduleProgress(x.id)?.done) || c.modules[0];
  const v = page(`
    <section class="course-hero" style="--c:${col}"><span class="hero-ic" aria-hidden="true">${icon(courseIcon(c))}</span><div class="tx"><div class="tiny b" style="opacity:.85">${esc(R.stage(c.stage).long)}</div><h1>${esc(c.title)}</h1><p class="small" style="opacity:.9;margin-top:4px">${c.modules.length} modul · kuis dan latihan interaktif</p></div></section>
    ${nextUp ? `<a class="btn block" href="#/modul/${nextUp.id}?c=${c.id}" style="margin-bottom:14px">${icon('play')} ${db.moduleProgress(nextUp.id) ? 'Lanjutkan' : 'Mulai'}: ${esc(nextUp.title)}</a>` : ''}
    <div class="list" style="--c:${col}">${c.modules.map((x, k) => { const p = db.moduleProgress(x.id); const pct = p ? Math.round((p.step / p.total) * 100) : 0; return `<a class="mod" href="#/modul/${x.id}?c=${c.id}"><span class="n ${p?.done ? 'done' : ''}">${p?.done ? icon('check') : k + 1}</span><div class="grow"><div class="b">${esc(x.title)}</div><div class="small muted">${p?.done ? `Selesai${p.quiz != null ? ` · nilai kuis ${p.quiz}` : ''}` : p ? `Sedang dipelajari · ${pct}%` : 'Belum dimulai'}</div>${p && !p.done ? `<div class="pbar" style="margin-top:6px;max-width:180px"><i style="width:${pct}%"></i></div>` : ''}</div>${icon('chevron-right', 'chev')}</a>`; }).join('')}</div>
    <button class="btn ghost block" id="offline" style="margin-top:14px">${icon('download')} Simpan kelas ini untuk dibuka tanpa internet</button>
  `, { title: 'Kelas', back: '#/belajar?s=' + c.stage });
  v.querySelector('#offline').onclick = async (e) => {
    if (!('caches' in window)) return toast('Peramban tidak mendukung mode offline');
    e.currentTarget.disabled = true; let n = 0; const btn = e.currentTarget;
    const cache = await caches.open('temanii-content');
    for (const x of c.modules) { try { await cache.add(`content/modules/${x.id}.json`); n++; btn.textContent = `Menyimpan ${n}/${c.modules.length}…`; } catch (er) { /* modul buatan admin sudah tersimpan di perangkat */ n++; } }
    btn.textContent = `${n} modul siap dibuka tanpa internet`; toast('Kelas tersimpan untuk offline');
  };
});

// =============== INFO KESEHATAN ===============
route('/info', (_, q) => {
  const all = articles(); const st = q.s || 'semua';
  const list = st === 'semua' ? all : all.filter((a) => a.stage === st);
  const stages = R.STAGES.filter((s) => all.some((a) => a.stage === s.id));
  const v = page(`
    <div class="chips" role="tablist" aria-label="Topik">${[['semua', 'Semua'], ...stages.map((s) => [s.id, s.label])].map(([k, l]) => `<button class="chip ${k === st ? 'on' : ''}" data-s="${k}" role="tab" aria-selected="${k === st}">${esc(l)}</button>`).join('')}</div>
    <div class="list" style="margin-top:12px">${list.map((a) => `<a class="li" href="#/info/${encodeURIComponent(a.id)}"><div class="badge-ic" style="background:${R.stage(a.stage || 'dewasa').color}1F;color:${R.stage(a.stage || 'dewasa').color}">${icon(a.video ? 'play' : 'file-text')}</div><div class="grow"><div class="t">${esc(a.title)}</div><div class="s">${esc(a.category || '')}${a.minutes ? ` · ${a.minutes} menit` : ''}${a.video ? ' · video' : ''}</div></div>${icon('chevron-right', 'chev')}</a>`).join('') || `<div class="empty">${icon('newspaper')}<p>Belum ada info untuk topik ini.</p></div>`}</div>
  `, { title: 'Info kesehatan', back: '#/', tour: 'info' });
  v.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => go(`#/info?s=${b.dataset.s}`));
});
route('/info/:id', ({ id }) => {
  const a = article(decodeURIComponent(id)); if (!a) return go('#/info');
  const col = R.stage(a.stage || 'dewasa').color; const yt = youtubeId(a.video);
  const v = page(`<article class="article" style="--c:${col}">
    ${yt ? `<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${yt}" title="${esc(a.title)}" allow="accelerometer; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>` : a.cover ? `<div class="cover"><img src="${esc(a.cover)}" alt="" onerror="this.remove()"></div>` : ''}
    <span class="tag" style="background:${col}1F;color:${col}">${esc(a.category || R.stage(a.stage || 'dewasa').long)}</span>
    <h1 style="margin:10px 0 6px">${esc(a.title)}</h1>
    ${a.summary ? `<p class="muted" style="font-size:var(--t-b)">${esc(a.summary)}</p>` : ''}
    <div class="body" id="abody">${md(a.body)}</div>
    <div class="notice info" style="margin-top:20px">${icon('info')}<div>Informasi edukatif. Untuk kondisi khusus, konsultasikan ke tenaga kesehatan.</div></div>
    <a class="btn line block" href="#/ai" style="margin-top:12px">${icon('sparkles')} Tanya Teman AI tentang ini</a>
  </article>`, { title: 'Info kesehatan', back: '#/info', listen: false });
});

// =============== TEMAN AI ===============
route('/ai', () => {
  const m = db.activeMember();
  const s = db.get();
  const msgs = db.chat(m?.id);
  const serverAI = hasServer() && s.session?.mode === 'server' && s.settings.consentAI;
  const v = page(`
    <div class="card tint row" id="aiCtx" style="margin-bottom:14px">
      <div class="badge-ic" style="background:var(--brand);color:#fff">${icon('bot')}</div>
      <div class="grow small"><b>Teman AI</b> ${serverAI ? `<span class="tag ok">${icon('circle-check')}Terhubung</span>` : `<span class="tag grey">Mode dasar</span>`}<br><span class="muted">${m ? `Menjawab untuk ${esc(m.name.split(' ')[0])} (${esc(R.stage(R.stageOf(m)).label.toLowerCase())}).` : 'Tambahkan anggota keluarga untuk jawaban personal.'}</span></div>
      ${db.members().length > 1 ? `<button class="btn sm line" id="who">Ganti</button>` : ''}
    </div>
    <div class="chat" id="chat" aria-live="polite">
      ${!msgs.length ? `<div class="msg a">Halo! Saya Teman AI dari Temanii. Tanyakan apa saja seputar kesehatan keluarga: kehamilan, tumbuh kembang anak, sampai kesehatan lansia.\n\nSaya bukan pengganti tenaga kesehatan. Bila ada tanda bahaya, saya akan mengarahkan Anda ke fasilitas kesehatan.</div>
        <div class="suggest">${suggestions(m).map((t) => `<button data-sg="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : msgs.map(bubble).join('')}
    </div>
    <div class="composer"><form id="cf"><label class="sr-only" for="cq">Pertanyaan</label><textarea id="cq" rows="1" placeholder="Tulis pertanyaan…" maxlength="1000"></textarea><button type="submit" aria-label="Kirim">${icon('send')}</button></form></div>
  `, { title: 'Teman AI', tour: 'ai', listen: false, right: msgs.length ? `<button class="iconbtn" id="clr" aria-label="Hapus percakapan">${icon('trash-2')}</button>` : '' });
  const chat = v.querySelector('#chat'); const ta = v.querySelector('#cq'); let sending = false;
  const scroll = () => window.scrollTo({ top: document.body.scrollHeight, behavior: db.get().prefs.motion ? 'auto' : 'smooth' });
  scroll();
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(min-width:960px)').matches) { e.preventDefault(); v.querySelector('#cf').requestSubmit(); } });
  const send = async (text) => {
    text = text.trim(); if (!text || sending) return;
    sending = true; v.querySelector('#cf button').disabled = true;
    v.querySelector('.suggest')?.remove();
    db.pushChat(m?.id, { role: 'user', text });
    chat.insertAdjacentHTML('beforeend', bubble({ role: 'user', text }) + '<div class="msg a typing" id="typing" aria-label="Teman AI sedang menulis"><span></span><span></span><span></span><small class="tiny muted" id="tyMsg" style="margin-left:8px"></small></div>');
    ta.value = ''; ta.style.height = 'auto'; scroll();
    const slow = setTimeout(() => { const t = v.querySelector('#tyMsg'); if (t) t.textContent = 'Sedang menyusun jawaban…'; }, 4000);
    try {
      const r = await ask(m, text);
      db.pushChat(m?.id, { role: 'model', text: r.text, urgent: r.urgent, source: r.source });
      v.querySelector('#typing')?.remove();
      chat.insertAdjacentHTML('beforeend', bubble({ role: 'model', ...r }, true));
      await typeOut(chat.lastElementChild, scroll);
    } catch (e) {
      v.querySelector('#typing')?.remove();
      const red = detectRedFlag(text);
      chat.insertAdjacentHTML('beforeend', `<div class="msg a ${red ? 'urgent' : ''}">${esc(red ? 'Koneksi ke Teman AI gagal, tetapi pertanyaan Anda menyebut tanda bahaya. Segera ke fasilitas kesehatan terdekat atau hubungi 119.' : e.message)}<div class="tools"><button class="btn sm ghost" data-retry="${esc(text)}">${icon('refresh-cw', 'sm')} Coba lagi</button></div></div>`);
      chat.lastElementChild.querySelector('[data-retry]').onclick = (ev) => { ev.currentTarget.closest('.msg').remove(); const all = db.chat(m?.id); if (all.length && all[all.length - 1].role === 'user') db.patch('chat', (c) => ({ ...c, [m?.id || '_']: all.slice(0, -1) })); send(text); };
    } finally { clearTimeout(slow); sending = false; v.querySelector('#cf button').disabled = false; scroll(); }
  };
  v.querySelector('#cf').addEventListener('submit', (e) => { e.preventDefault(); send(ta.value); });
  v.querySelectorAll('[data-sg]').forEach((b) => b.onclick = () => send(b.dataset.sg));
  document.querySelector('#clr')?.addEventListener('click', () => { db.clearChat(m?.id); go('#/ai'); });
  v.querySelector('#who')?.addEventListener('click', () => {
    sheet(`<h2>Bertanya untuk siapa?</h2><div class="list" style="margin-top:12px">${db.members().map((x) => `<button class="li" data-m="${x.id}"><span class="mchip" style="border:0;padding:0;background:none">${avatar(x)}</span><div class="grow t">${esc(x.name)}</div></button>`).join('')}</div>`, {
      onMount: (el, close) => el.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) { db.setting('activeMemberId', b.dataset.m); close(); go('#/ai'); } }),
    });
  });
});
// Format ringan untuk jawaban AI: **tebal**, butir "- " / "• ", baris baru
function mdLite(t) {
  const lines = esc(t).split('\n'); let out = '', ul = false;
  for (const raw of lines) {
    const l = raw.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    const li = l.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)$/);
    if (li) { if (!ul) { out += '<ul>'; ul = true; } out += `<li>${li[1]}</li>`; continue; }
    if (ul) { out += '</ul>'; ul = false; }
    out += l.trim() ? `<p>${l}</p>` : '';
  }
  return out + (ul ? '</ul>' : '');
}
function bubble(x, animate = false) {
  const u = x.role === 'user';
  const body = u ? `<p>${esc(x.text)}</p>` : mdLite(x.text);
  return `<div class="msg ${u ? 'u' : 'a'} ${x.urgent ? 'urgent' : ''} ${animate ? 'typing-in' : ''}">${x.urgent ? `<b class="row" style="gap:6px">${icon('octagon-alert', 'sm')} Perlu perhatian segera</b>` : ''}<div class="mt">${body}</div>${x.urgent ? `<a class="btn sm solid-danger" style="margin-top:8px" href="tel:119">${icon('phone', 'sm')} Hubungi 119</a>` : ''}</div>`;
}
// Efek mengetik: tampilkan jawaban kata demi kata agar terasa mulus
async function typeOut(el, onStep) {
  if (!el || db.get().prefs.motion || matchMedia('(prefers-reduced-motion: reduce)').matches) { el?.classList.remove('typing-in'); return; }
  const walker = document.createTreeWalker(el.querySelector('.mt'), NodeFilter.SHOW_TEXT);
  const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
  const full = nodes.map((n) => n.textContent); nodes.forEach((n) => { n.textContent = ''; });
  el.classList.remove('typing-in');
  const total = full.join('').length; const step = Math.max(2, Math.ceil(total / 90));
  for (let i = 0; i < nodes.length; i++) {
    for (let k = 0; k < full[i].length; k += step) { nodes[i].textContent = full[i].slice(0, k + step); if (k % (step * 6) === 0) onStep?.(); await new Promise((r) => setTimeout(r, 12)); }
    nodes[i].textContent = full[i];
  }
}

// =============== PROFIL ===============
route('/profil', () => {
  const s = db.get(); const u = s.session.user;
  const roleLabel = { keluarga: 'Keluarga', kader: 'Kader kesehatan', nakes: 'Tenaga kesehatan', admin: 'Admin' }[u.role] || u.role;
  const v = page(`
    <div class="card row" style="margin-bottom:14px"><div class="badge-ic" style="width:56px;height:56px;border-radius:18px;font-weight:800;font-size:18px">${esc(u.name.split(' ').map((w) => w[0]).slice(0, 2).join(''))}</div>
      <div class="grow"><h2>${esc(u.name)}</h2><div class="small muted">${esc(roleLabel)} · ${esc(u.phone)}</div><div class="small muted">${esc([u.desa, u.kecamatan, u.kabupaten].filter(Boolean).join(', '))}</div></div></div>
    <div class="list">
      <a class="li" href="#/tampilan" id="a11yLink"><div class="badge-ic">${icon('accessibility')}</div><div class="grow"><div class="t">Tampilan & aksesibilitas</div><div class="s">Teks besar, kontras, mode gelap, mode sederhana</div></div>${icon('chevron-right', 'chev')}</a>
      <a class="li" href="#/lencana"><div class="badge-ic">${icon('award')}</div><div class="grow"><div class="t">Lencana & poin</div><div class="s">${s.activity.points || 0} poin</div></div>${icon('chevron-right', 'chev')}</a>
      ${u.role === 'admin' ? `<a class="li" href="#/admin"><div class="badge-ic">${icon('layout-grid')}</div><div class="grow"><div class="t">Kelola konten</div><div class="s">Banner, artikel & video, modul, petugas</div></div>${icon('chevron-right', 'chev')}</a>` : ''}
    </div>

    <div class="sec-h"><h2>Keluarga</h2></div>
    <div class="list">${db.members().map((m) => `<a class="li" href="#/anggota/${m.id}"><span class="mchip" style="border:0;padding:0;background:none">${avatar(m)}</span><div class="grow"><div class="t">${esc(m.name)}</div><div class="s">${esc(R.stage(R.stageOf(m)).long)}</div></div>${icon('chevron-right', 'chev')}</a>`).join('')}
      <button class="li" id="addM"><div class="badge-ic">${icon('user-plus')}</div><div class="grow t" style="color:var(--brand)">Tambah anggota</div></button></div>

    <div class="sec-h"><h2>Keamanan</h2></div>
    <div class="list">
      <button class="li" id="cpin"><div class="badge-ic">${icon('lock')}</div><div class="grow"><div class="t">Ubah PIN aplikasi</div><div class="s">PIN 6 angka untuk membuka Temanii di HP ini</div></div>${icon('chevron-right', 'chev')}</button>
      ${s.session.mode === 'server' ? `<button class="li" id="cpw"><div class="badge-ic">${icon('shield-check')}</div><div class="grow"><div class="t">Ubah kata sandi</div><div class="s">Dipakai untuk masuk di HP lain</div></div>${icon('chevron-right', 'chev')}</button>` : ''}
      ${hasDevicePin() ? `<button class="li" id="lockNow"><div class="badge-ic">${icon('eye-off')}</div><div class="grow t">Kunci aplikasi sekarang</div></button>` : ''}
      <a class="li" href="#/pendamping"><div class="badge-ic">${icon('hand-heart')}</div><div class="grow"><div class="t">Pendamping</div><div class="s">Undang atau jadi pendamping anggota keluarga</div></div>${icon('chevron-right', 'chev')}</a>
    </div>

    <div class="sec-h"><h2>Privasi & data</h2></div>
    <div class="list">
      <label class="li" style="cursor:pointer"><div class="badge-ic">${icon('share-2')}</div><div class="grow"><div class="t">Bagikan ke petugas kesehatan</div><div class="s">Kader & bidan di wilayah Anda bisa memantau</div></div><span class="switch"><input type="checkbox" id="cs" ${s.settings.consentShare ? 'checked' : ''} aria-label="Bagikan ke petugas kesehatan"></span></label>
      <label class="li" style="cursor:pointer"><div class="badge-ic">${icon('sparkles')}</div><div class="grow"><div class="t">Izinkan Teman AI membaca ringkasan</div><div class="s">Jawaban lebih personal</div></div><span class="switch"><input type="checkbox" id="ca" ${s.settings.consentAI ? 'checked' : ''} aria-label="Izinkan Teman AI membaca ringkasan"></span></label>
      <button class="li" id="exp"><div class="badge-ic">${icon('download')}</div><div class="grow"><div class="t">Unduh semua data saya</div><div class="s">Berkas cadangan, bisa dipulihkan kembali</div></div></button>
      <label class="li" style="cursor:pointer"><div class="badge-ic">${icon('upload')}</div><div class="grow"><div class="t">Pulihkan dari berkas cadangan</div><div class="s">Gabungkan data dari berkas Temanii</div></div><input type="file" id="imp" accept="application/json" hidden></label>
    </div>

    <div class="sec-h"><h2>Sinkronisasi</h2></div>
    <div class="card flat stack">
      <div class="row between small"><span class="muted">Penyimpanan</span><b>${s.session.mode === 'server' ? 'Tersimpan aman di server Temanii' : 'Hanya di perangkat ini'}</b></div>
      ${s.session.mode === 'server' ? `<div class="row between small"><span class="muted">Sinkron terakhir</span><b>${s.lastSync ? fmtDate(s.lastSync) + ' ' + new Date(s.lastSync).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : 'Belum'}</b></div><div class="row between small"><span class="muted">Menunggu dikirim</span><b>${s.outbox.length} perubahan</b></div><button class="btn ghost" id="syn">${icon('refresh-cw')} Sinkronkan sekarang</button>` : hasServer() ? `<div class="notice warn">${icon('info')}<div>Akun ini dibuat dalam mode uji sebelum server tersambung. Unduh cadangan data, keluar, daftar akun baru, lalu pulihkan cadangan di menu Profil.</div></div>` : `<p class="hint">Mode uji: unduh cadangan data secara berkala agar tidak hilang.</p>`}
    </div>

    <div class="list" style="margin-top:18px">
      <a class="li" href="#/darurat"><div class="badge-ic" style="background:var(--danger-bg);color:var(--danger)">${icon('siren')}</div><div class="grow t">Nomor darurat</div>${icon('chevron-right', 'chev')}</a>
      <a class="li" href="#/tentang"><div class="badge-ic">${icon('info')}</div><div class="grow t">Tentang & ketentuan</div>${icon('chevron-right', 'chev')}</a>
      <button class="li" id="out"><div class="badge-ic">${icon('log-out')}</div><div class="grow t">Keluar</div></button>
      <button class="li" id="wipe"><div class="badge-ic" style="background:var(--danger-bg);color:var(--danger)">${icon('trash-2')}</div><div class="grow t" style="color:var(--danger)">Hapus semua data di perangkat ini</div></button>
    </div>
    <p class="tiny muted" style="text-align:center;margin-top:16px">Temanii v${CONFIG.VERSION}</p>
  `, { title: 'Profil', tour: 'profil' });

  v.querySelector('#addM').onclick = () => memberSheet(null, () => go('#/profil'));
  v.querySelector('#cs').onchange = (e) => { db.setting('consentShare', e.target.checked); db.setting('consentAt', nowISO()); pushConsent(); toast(e.target.checked ? 'Data dibagikan ke petugas wilayah' : 'Berbagi data dihentikan'); };
  v.querySelector('#ca').onchange = (e) => { db.setting('consentAI', e.target.checked); pushConsent(); };
  v.querySelector('#exp').onclick = () => {
    const st = db.get();
    download(`temanii-cadangan-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'temanii', exported_at: nowISO(), user: st.session.user, members: st.members, records: st.records, screenings: st.screenings, modules: st.modules, activity: st.activity }, null, 2));
  };
  v.querySelector('#imp').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const j = JSON.parse(await f.text()); if (j.app !== 'temanii') throw new Error('Bukan berkas cadangan Temanii'); db.mergeFromServer(j); if (j.modules) db.set({ modules: { ...j.modules, ...db.get().modules } }); toast('Data dipulihkan'); go('#/profil'); } catch (x) { toast(x.message); }
  };
  v.querySelector('#syn')?.addEventListener('click', doSync);
  v.querySelector('#out').onclick = () => logout();
  v.querySelector('#cpin').onclick = () => changeDevicePin();
  v.querySelector('#lockNow')?.addEventListener('click', () => lockApp());
  v.querySelector('#cpw')?.addEventListener('click', () => sheet(`<h2>Ubah kata sandi</h2><form id="pf" class="stack" style="margin-top:12px" novalidate>
      <div class="field"><label for="po">Kata sandi lama</label><input class="input" id="po" type="password" autocomplete="current-password"></div>
      <div class="field"><label for="pn">Kata sandi baru</label><input class="input" id="pn" type="password" autocomplete="new-password"><span class="hint">Minimal 8 karakter, memuat huruf dan angka.</span></div>
      <div class="notice danger" id="pe" hidden></div><button class="btn block" id="ps">Simpan</button></form>`, {
    onMount: (el, close) => el.querySelector('#pf').onsubmit = (e) => { e.preventDefault(); withBusy(el.querySelector('#ps'), async () => { await call('auth.password', { old: el.querySelector('#po').value, password: el.querySelector('#pn').value }); close(); toast('Kata sandi diperbarui'); }, 'Menyimpan…').catch((x) => { const b = el.querySelector('#pe'); b.hidden = false; b.textContent = x.message; }); },
  }));
  v.querySelector('#wipe').onclick = async () => { if (await confirmSheet('Hapus semua data di perangkat?', s.session.mode === 'server' ? 'Data di perangkat ini dihapus dan Anda keluar. Data yang sudah tersinkron tetap aman di server.' : 'Mode uji: semua anggota, catatan, dan akun di perangkat ini akan dihapus permanen.', 'Hapus', true)) { localStorage.removeItem('temanii:pin'); if (s.session.mode !== 'server') localStorage.removeItem('temanii:local-users'); db.reset(); location.hash = '#/mulai'; location.reload(); } };
});

async function pushConsent() {
  const s = db.get(); if (s.session.mode !== 'server') return;
  try { await call('user.consent', { share: s.settings.consentShare, ai: s.settings.consentAI }); } catch (e) { /* dicoba lagi lain kali */ }
}

route('/pendamping', async () => {
  const online = hasServer() && db.get().session.mode === 'server';
  const v = page(`
    <div class="card tint row" style="margin-bottom:14px"><div class="badge-ic" style="background:var(--s-lansia);color:#fff">${icon('hand-heart')}</div><div class="grow small"><b>Pendamping</b> adalah anggota keluarga yang membantu memantau kesehatan, misalnya anak untuk orang tuanya yang lansia. Pendamping memakai akun Temanii miliknya sendiri.</div></div>
    <div class="grid2"><button class="btn" id="acc">${icon('user-plus')} Masukkan kode</button><a class="btn ghost" href="#/catat">${icon('share-2')} Undang pendamping</a></div>
    <p class="tiny muted" style="margin-top:8px">Untuk mengundang: buka rekam kesehatan anggota → Privasi & pendamping → Undang pendamping.</p>
    <div id="lists">${online ? '<div class="skel" style="height:120px;margin-top:16px"></div>' : `<div class="notice info" style="margin-top:14px">${icon('info')}<div>Fitur pendamping aktif setelah aplikasi tersambung ke server Temanii.</div></div>`}</div>
  `, { title: 'Pendamping', back: 'history' });
  v.querySelector('#acc').onclick = () => acceptShareSheet(() => go('#/pendamping'));
  if (!online) return;
  try {
    const r = await call('share.list', {}, { quiet: true });
    const row = (x, mine) => `<div class="li"><div class="badge-ic">${icon(x.status === 'aktif' ? 'user-check' : 'clock')}</div><div class="grow"><div class="t">${esc(mine ? x.member_name : x.member_name)}</div><div class="s">${mine ? (x.status === 'aktif' ? `Didampingi ${esc(x.companion_name)}` : `Kode ${esc(x.code)} · menunggu`) : `Milik ${esc(x.owner_name)}`} · ${x.perm === 'catat' ? 'lihat & catat' : 'hanya lihat'}</div></div><button class="btn sm danger" data-rv="${esc(x.id)}">${mine ? 'Cabut' : 'Berhenti'}</button></div>`;
    v.querySelector('#lists').innerHTML = `<div class="sec-h"><h2>Yang saya dampingi</h2></div>${r.received.length ? `<div class="list">${r.received.map((x) => row(x, false)).join('')}</div>` : '<p class="small muted">Belum ada.</p>'}
      <div class="sec-h"><h2>Pendamping keluarga saya</h2></div>${r.given.length ? `<div class="list">${r.given.map((x) => row(x, true)).join('')}</div>` : '<p class="small muted">Belum ada.</p>'}`;
    v.querySelectorAll('[data-rv]').forEach((b) => b.onclick = async () => { if (await confirmSheet('Akhiri pendampingan?', 'Akses data akan dihentikan.', 'Akhiri', true)) { await call('share.revoke', { id: b.dataset.rv }); await sync().catch(() => {}); toast('Pendampingan diakhiri'); go('#/pendamping'); } });
  } catch (e) { v.querySelector('#lists').innerHTML = `<div class="notice danger" style="margin-top:14px">${icon('circle-alert')}<div>${esc(e.message)}</div></div>`; }
});

route('/tentang', () => {
  page(`<article class="article"><div class="body">
    <h1 style="margin-bottom:8px">Tentang Temanii</h1>
    <p>Temanii adalah pendamping kesehatan keluarga sepanjang siklus hidup: program hamil, kehamilan, nifas, bayi, balita, anak, remaja, dewasa, hingga lansia. Setiap anggota keluarga memiliki catatan kesehatan pribadi yang dapat dibagikan ke kader dan tenaga kesehatan di wilayahnya.</p>
    <h3>Bukan pengganti layanan medis</h3><p>Informasi, skrining, dan jawaban Teman AI bersifat edukatif dan deteksi dini. Keputusan medis tetap pada tenaga kesehatan. Dalam keadaan darurat, hubungi 119 atau datangi fasilitas kesehatan terdekat.</p>
    <h3>Data Anda</h3><ul><li>Data disimpan di perangkat dan, bila tersambung, di server Temanii.</li><li>Petugas kesehatan hanya melihat data keluarga yang mengizinkan berbagi, di wilayah kerjanya.</li><li>Setiap akses petugas dicatat dalam log audit.</li><li>Anda dapat mengunduh dan menghapus data kapan saja dari menu Profil.</li></ul>
    <h3>Acuan</h3><p>Buku KIA Kemenkes RI, KMK HK.01.07/MENKES/1098/2024 tentang jenis dan jadwal imunisasi program, standar pelayanan ANC 6 kali, kunjungan nifas dan neonatal, serta klasifikasi IMT Kemenkes.</p>
  </div></article>`, { title: 'Tentang', back: '#/profil' });
});
