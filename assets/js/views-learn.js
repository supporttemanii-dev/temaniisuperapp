// Belajar (modul interaktif), Teman AI, dan Profil.
import { db } from './db.js';
import { CONFIG } from './config.js';
import { esc, icon, fmtDate, download, nowISO } from './util.js';
import { toast, avatar, sheet, confirmSheet } from './ui.js';
import { route, page, go, memberSheet, doSync } from './core.js';
import { COURSES } from './courses.js';
import { GUIDES } from './content.js';
import { ask, suggestions, detectRedFlag } from './ai.js';
import { call, hasServer, apiUrl, sync } from './api.js';
const R = window.TemaniiRules;

// =============== BELAJAR ===============
route('/belajar', (_, q) => {
  const m = db.activeMember();
  const st = q.s || (m ? R.stageOf(m) : 'promil');
  const cs = COURSES.filter((c) => c.stage === st || (st === 'bayi' && c.id === 'menyusui'));
  const gs = GUIDES.filter((g) => g.stage === st);
  const totalDone = Object.values(db.get().modules).filter((x) => x.done).length;
  const total = COURSES.reduce((a, c) => a + c.modules.length, 0);
  const v = page(`
    <h1 style="margin:4px 0 2px">Belajar</h1>
    <p class="muted small" style="margin-bottom:12px">${total} modul interaktif · ${totalDone} selesai</p>
    <div class="stage-tabs"><div class="chips">${R.STAGES.map((s) => `<button class="chip ${s.id === st ? 'on' : ''}" data-s="${s.id}">${esc(s.label)}</button>`).join('')}</div></div>
    ${cs.length ? `<div class="stack">${cs.map(courseCard).join('')}</div>` : ''}
    ${gs.length ? `<div class="sec-h"><h2>Panduan singkat</h2></div><div class="list">${gs.map((g) => `<a class="li" href="#/panduan/${g.id}"><div class="badge-ic" style="background:${R.stage(g.stage).color}1A;color:${R.stage(g.stage).color}">${icon('file-text')}</div><div class="grow"><div class="t">${esc(g.title)}</div><div class="s">${g.body.length} poin · ±2 menit</div></div>${icon('chevron-right', 'chev')}</a>`).join('')}</div>` : ''}
    ${!cs.length ? `<div class="notice info" style="margin-top:14px">${icon('info')}<div>Modul interaktif untuk fase ${esc(R.stage(st).label.toLowerCase())} sedang disiapkan. Sementara itu, baca panduan singkat di atas.</div></div>` : ''}
    <a class="card row" href="${CONFIG.ACADEMY_URL}" target="_blank" rel="noopener" style="margin-top:16px;text-decoration:none;color:inherit"><div class="badge-ic">${icon('graduation-cap')}</div><div class="grow"><div class="b">Temanii Academy</div><div class="small muted">Kelas lengkap dengan video & podcast</div></div>${icon('chevron-right', 'chev')}</a>
  `, { title: 'Belajar' });
  v.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => go(`#/belajar?s=${b.dataset.s}`));
  v.querySelector('.chip.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
});
function courseCard(c) {
  const done = c.modules.filter((x) => db.moduleProgress(x.file)?.done).length;
  const pct = Math.round((done / c.modules.length) * 100);
  return `<a class="card" href="#/kursus/${c.id}" style="padding:0;overflow:hidden;text-decoration:none;color:inherit;display:grid;grid-template-columns:110px 1fr">
    <img src="${c.img}" alt="" loading="lazy" style="width:110px;height:100%;min-height:110px;object-fit:cover;background:var(--tint)" onerror="this.style.visibility='hidden'">
    <div style="padding:14px"><div class="b">${esc(c.title)}</div><div class="small muted" style="margin:2px 0 8px">${esc(c.desc)}</div>
    <div class="row small"><div class="grow" style="height:6px;border-radius:9px;background:var(--line);overflow:hidden"><i style="display:block;height:100%;width:${pct}%;background:var(--ok)"></i></div><span class="muted b">${done}/${c.modules.length}</span></div></div></a>`;
}

route('/kursus/:id', ({ id }) => {
  const c = COURSES.find((x) => x.id === id); if (!c) return go('#/belajar');
  const col = R.stage(c.stage).color;
  const v = page(`
    <div class="list"><div class="course-h"><img src="${c.img}" alt="" onerror="this.style.visibility='hidden'"><div><h2>${esc(c.title)}</h2><div class="small muted">${c.modules.length} modul · ±20 menit per modul</div></div></div>
    ${c.modules.map((x, i) => { const p = db.moduleProgress(x.file); const pct = p ? Math.round((p.step / p.total) * 100) : 0; return `<a class="mod" href="#/modul/${x.file}?c=${c.id}"><span class="n" style="background:${p?.done ? 'var(--ok)' : col}">${p?.done ? icon('check') : i + 1}</span><div class="grow"><div class="b">${esc(x.title)}</div><div class="small muted">${p?.done ? 'Selesai' : p ? `Sedang dipelajari · ${pct}%` : `${x.slides || 14} layar interaktif`}</div>${p && !p.done ? `<div class="pg"><i style="width:${pct}%"></i></div>` : ''}</div>${icon('chevron-right', 'chev')}</a>`; }).join('')}</div>
    <button class="btn ghost block" id="offline" style="margin-top:14px">${icon('download')} Simpan semua modul untuk offline</button>
  `, { title: 'Kursus', back: '#/belajar?s=' + c.stage });
  v.querySelector('#offline').onclick = async (e) => {
    if (!('caches' in window)) return toast('Peramban tidak mendukung mode offline');
    e.target.disabled = true; let n = 0;
    const cache = await caches.open('temanii-modules');
    for (const x of c.modules) { try { await cache.add(`modules/${x.file}.html`); n++; e.target.textContent = `Menyimpan ${n}/${c.modules.length}…`; } catch (er) { /* lanjut */ } }
    e.target.textContent = `${n} modul tersimpan untuk offline`; toast('Modul bisa dibuka tanpa internet');
  };
});

// Penampil modul (iframe) + pelacakan progres via postMessage
route('/modul/:file', ({ file }, q) => {
  const c = COURSES.find((x) => x.id === q.c) || COURSES.find((x) => x.modules.some((y) => y.file === file));
  const mod = c?.modules.find((y) => y.file === file); if (!mod) return go('#/belajar');
  const idx = c.modules.indexOf(mod); const next = c.modules[idx + 1];
  document.querySelector('.viewer')?.remove();
  const el = document.createElement('div');
  el.className = 'viewer';
  el.innerHTML = `<header><button class="iconbtn" id="vx" aria-label="Tutup modul">${icon('x')}</button><div class="grow" style="min-width:0"><div class="b" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(mod.title)}</div><div class="tiny muted" id="vp">${esc(c.title)}</div></div>${next ? `<button class="btn sm ghost" id="vn">Berikutnya</button>` : ''}</header>
    <iframe src="modules/${file}.html" title="${esc(mod.title)}" allow="fullscreen"></iframe>`;
  document.body.appendChild(el);
  const close = () => { el.remove(); window.removeEventListener('message', onMsg); };
  const onMsg = (e) => {
    if (e.data?.type !== 'temanii-module-progress') return;
    db.setModuleProgress(file, e.data.step, e.data.total);
    const p = db.moduleProgress(file);
    el.querySelector('#vp').textContent = p.done ? `${c.title} · selesai ✓` : `${c.title} · ${e.data.step}/${e.data.total}`;
  };
  window.addEventListener('message', onMsg);
  el.querySelector('#vx').onclick = () => { close(); go(`#/kursus/${c.id}`); };
  el.querySelector('#vn')?.addEventListener('click', () => { close(); go(`#/modul/${next.file}?c=${c.id}`); });
  window.addEventListener('hashchange', close, { once: true });
  // halaman di belakang viewer
  page('', { title: c.title, back: `#/kursus/${c.id}` });
});

route('/panduan/:id', ({ id }) => {
  const g = GUIDES.find((x) => x.id === id); if (!g) return go('#/belajar');
  const S = R.stage(g.stage);
  page(`<span class="tag" style="background:${S.color}1A;color:${S.color}">${esc(S.long)}</span>
    <h1 style="margin:10px 0 6px">${esc(g.title)}</h1>
    <article class="guide">${g.body.map(([h, p]) => `<h3>${esc(h)}</h3><p>${esc(p)}</p>`).join('')}</article>
    <div class="notice info" style="margin-top:20px">${icon('info')}<div>Informasi edukatif. Untuk kondisi khusus, konsultasikan ke tenaga kesehatan.</div></div>
    <a class="btn ghost block" href="#/ai" style="margin-top:12px">${icon('sparkles')} Tanya Teman AI tentang ini</a>`, { title: 'Panduan', back: `#/belajar?s=${g.stage}` });
});

// =============== TEMAN AI ===============
route('/ai', () => {
  const m = db.activeMember();
  const s = db.get();
  const msgs = db.chat(m?.id);
  const serverAI = hasServer() && s.session?.mode === 'server' && s.settings.consentAI;
  const v = page(`
    <div class="card tint row" style="margin-bottom:14px">
      <div class="badge-ic" style="background:linear-gradient(135deg,var(--brand),var(--pink));color:#fff">${icon('bot')}</div>
      <div class="grow small"><b>Teman AI</b> ${serverAI ? '<span class="tag ok">Terhubung</span>' : '<span class="tag grey">Mode lokal</span>'}<br><span class="muted">${m ? `Menjawab dalam konteks ${esc(m.name.split(' ')[0])} (${esc(R.stage(R.stageOf(m)).label.toLowerCase())}).` : 'Tambahkan anggota keluarga untuk jawaban personal.'}</span></div>
      ${db.members().length > 1 ? `<button class="btn sm line" id="who">Ganti</button>` : ''}
    </div>
    <div class="chat" id="chat" aria-live="polite">
      ${!msgs.length ? `<div class="msg a">Halo! Saya Teman AI dari Temanii. Tanyakan apa saja seputar kesehatan keluarga, misalnya kehamilan, tumbuh kembang anak, atau kesehatan lansia.\n\nSaya bukan pengganti tenaga kesehatan. Bila ada tanda bahaya, saya akan mengarahkan Anda ke fasilitas kesehatan.</div>
        <div class="suggest">${suggestions(m).map((t) => `<button data-sg="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : msgs.map(bubble).join('')}
    </div>
    <div class="composer"><form id="cf"><label class="sr-only" for="cq">Pertanyaan</label><textarea id="cq" rows="1" placeholder="Tulis pertanyaan…" maxlength="1000"></textarea><button type="submit" aria-label="Kirim">${icon('send')}</button></form></div>
  `, { title: 'Teman AI', right: msgs.length ? `<button class="iconbtn" id="clr" aria-label="Hapus percakapan">${icon('trash-2')}</button>` : '' });
  const chat = v.querySelector('#chat'); const ta = v.querySelector('#cq');
  const scroll = () => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  scroll();
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(min-width:960px)').matches) { e.preventDefault(); v.querySelector('#cf').requestSubmit(); } });
  const send = async (text) => {
    text = text.trim(); if (!text) return;
    v.querySelector('.suggest')?.remove();
    db.pushChat(m?.id, { role: 'user', text });
    chat.insertAdjacentHTML('beforeend', bubble({ role: 'user', text }) + '<div class="msg a typing" id="typing"><span></span><span></span><span></span></div>');
    ta.value = ''; ta.style.height = 'auto'; scroll();
    try {
      const r = await ask(m, text);
      db.pushChat(m?.id, { role: 'model', text: r.text, urgent: r.urgent, source: r.source });
      v.querySelector('#typing')?.remove();
      chat.insertAdjacentHTML('beforeend', bubble({ role: 'model', ...r }));
    } catch (e) {
      v.querySelector('#typing')?.remove();
      const red = detectRedFlag(text);
      chat.insertAdjacentHTML('beforeend', `<div class="msg a">${esc(red ? 'Koneksi ke AI gagal, tetapi pertanyaan Anda menyebut tanda bahaya. Segera ke fasilitas kesehatan terdekat atau hubungi 119.' : `Maaf, Teman AI tidak bisa dihubungi: ${e.message}`)}</div>`);
    }
    scroll();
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
function bubble(x) {
  const u = x.role === 'user';
  return `<div class="msg ${u ? 'u' : 'a'} ${x.urgent ? 'urgent' : ''}">${x.urgent ? `<b>${icon('circle-alert', 'sm')} Perlu perhatian segera</b>\n` : ''}${esc(x.text)}${x.urgent ? `\n\n<a class="btn sm danger" href="tel:119">${icon('phone', 'sm')} Hubungi 119</a>` : ''}</div>`;
}

// =============== PROFIL ===============
route('/profil', () => {
  const s = db.get(); const u = s.session.user;
  const roleLabel = { keluarga: 'Keluarga', kader: 'Kader kesehatan', nakes: 'Tenaga kesehatan', admin: 'Admin' }[u.role] || u.role;
  const v = page(`
    <div class="card row" style="margin-bottom:14px"><div class="badge-ic" style="width:54px;height:54px;border-radius:18px;font-weight:800;font-size:18px">${esc(u.name.split(' ').map((w) => w[0]).slice(0, 2).join(''))}</div>
      <div class="grow"><h2>${esc(u.name)}</h2><div class="small muted">${esc(roleLabel)} · ${esc(u.phone)}</div><div class="small muted">${esc([u.desa, u.kecamatan, u.kabupaten].filter(Boolean).join(', '))}</div></div></div>

    <div class="sec-h" style="margin-top:6px"><h2>Keluarga</h2></div>
    <div class="list">${db.members().map((m) => `<a class="li" href="#/anggota/${m.id}"><span class="mchip" style="border:0;padding:0;background:none">${avatar(m)}</span><div class="grow"><div class="t">${esc(m.name)}</div><div class="s">${esc(R.stage(R.stageOf(m)).long)}</div></div>${icon('chevron-right', 'chev')}</a>`).join('')}
      <button class="li" id="addM"><div class="badge-ic">${icon('user-plus')}</div><div class="grow t" style="color:var(--brand)">Tambah anggota</div></button></div>

    <div class="sec-h"><h2>Privasi & data</h2></div>
    <div class="list">
      <label class="li"><div class="badge-ic">${icon('share-2')}</div><div class="grow"><div class="t">Bagikan ke petugas kesehatan</div><div class="s">Kader & bidan di wilayah Anda bisa memantau</div></div><input type="checkbox" id="cs" ${s.settings.consentShare ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--brand)"></label>
      <label class="li"><div class="badge-ic">${icon('sparkles')}</div><div class="grow"><div class="t">Izinkan Teman AI membaca ringkasan</div><div class="s">Jawaban lebih personal</div></div><input type="checkbox" id="ca" ${s.settings.consentAI ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--brand)"></label>
      <button class="li" id="exp"><div class="badge-ic">${icon('download')}</div><div class="grow"><div class="t">Unduh semua data saya</div><div class="s">Format JSON, bisa dipulihkan kembali</div></div></button>
      <label class="li" style="cursor:pointer"><div class="badge-ic">${icon('file-text')}</div><div class="grow"><div class="t">Pulihkan dari file cadangan</div><div class="s">Gabungkan data dari file JSON</div></div><input type="file" id="imp" accept="application/json" hidden></label>
    </div>

    <div class="sec-h"><h2>Server & sinkronisasi</h2></div>
    <div class="card flat stack">
      <div class="row between small"><span class="muted">Mode</span><b>${s.session.mode === 'server' ? 'Tersambung server' : 'Lokal (perangkat ini)'}</b></div>
      ${s.session.mode === 'server' ? `<div class="row between small"><span class="muted">Sinkron terakhir</span><b>${s.lastSync ? fmtDate(s.lastSync) + ' ' + new Date(s.lastSync).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : 'Belum'}</b></div><div class="row between small"><span class="muted">Menunggu dikirim</span><b>${s.outbox.length} perubahan</b></div><button class="btn ghost" id="syn">${icon('refresh-cw')} Sinkronkan sekarang</button>` : ''}
      <div class="field"><label for="srv">Alamat server (URL Web App)</label><input class="input" id="srv" value="${esc(apiUrl())}" placeholder="https://script.google.com/macros/s/…/exec"></div>
      <div class="grid2"><button class="btn line sm" id="test">Uji koneksi</button><button class="btn sm" id="saveSrv">Simpan</button></div>
      ${s.session.mode === 'local' && hasServer() ? `<button class="btn block" id="up">${icon('cloud')} Hubungkan akun ke server</button>` : ''}
    </div>

    <div class="sec-h"><h2>Bantuan darurat</h2></div>
    <div class="list">${CONFIG.EMERGENCY.map((e) => `<a class="li" href="tel:${e.number}"><div class="badge-ic" style="background:var(--danger-bg);color:var(--danger)">${icon('phone')}</div><div class="grow"><div class="t">${esc(e.label)}</div><div class="s">${esc(e.number)}${e.note ? ` · ${esc(e.note)}` : ''}</div></div></a>`).join('')}</div>

    <div class="list" style="margin-top:18px">
      <a class="li" href="#/tentang"><div class="badge-ic">${icon('info')}</div><div class="grow t">Tentang & ketentuan</div>${icon('chevron-right', 'chev')}</a>
      <button class="li" id="out"><div class="badge-ic">${icon('log-out')}</div><div class="grow t">Keluar</div></button>
      <button class="li" id="wipe"><div class="badge-ic" style="background:var(--danger-bg);color:var(--danger)">${icon('trash-2')}</div><div class="grow t" style="color:var(--danger)">Hapus semua data di perangkat</div></button>
    </div>
    <p class="tiny muted" style="text-align:center;margin-top:16px">Temanii v${CONFIG.VERSION}</p>
  `, { title: 'Profil' });

  v.querySelector('#addM').onclick = () => memberSheet(null, () => go('#/profil'));
  v.querySelector('#cs').onchange = (e) => { db.setting('consentShare', e.target.checked); db.setting('consentAt', nowISO()); pushConsent(); toast(e.target.checked ? 'Data dibagikan ke petugas wilayah' : 'Berbagi data dihentikan'); };
  v.querySelector('#ca').onchange = (e) => { db.setting('consentAI', e.target.checked); pushConsent(); };
  v.querySelector('#exp').onclick = () => {
    const st = db.get();
    download(`temanii-cadangan-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'temanii', exported_at: nowISO(), user: st.session.user, members: st.members, records: st.records, screenings: st.screenings, modules: st.modules }, null, 2));
  };
  v.querySelector('#imp').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const j = JSON.parse(await f.text()); if (j.app !== 'temanii') throw new Error('Bukan file cadangan Temanii'); db.mergeFromServer(j); if (j.modules) db.set({ modules: { ...j.modules, ...db.get().modules } }); toast('Data dipulihkan'); go('#/profil'); } catch (x) { toast(x.message); }
  };
  v.querySelector('#syn')?.addEventListener('click', doSync);
  v.querySelector('#saveSrv').onclick = () => { const u2 = v.querySelector('#srv').value.trim(); if (u2 && !/^https:\/\/script\.google(usercontent)?\.com\//.test(u2)) return toast('URL harus dari script.google.com'); db.setting('apiUrl', u2); toast('Alamat server disimpan'); go('#/profil'); };
  v.querySelector('#test').onclick = async () => {
    const u2 = v.querySelector('#srv').value.trim(); if (!u2) return toast('Isi alamat server');
    const old = db.get().settings.apiUrl; db.setting('apiUrl', u2);
    try { const r = await call('ping'); toast(`Terhubung: ${r.name} (${r.version})`); } catch (x) { toast('Gagal: ' + x.message); db.setting('apiUrl', old); }
  };
  v.querySelector('#up')?.addEventListener('click', () => upgradeToServer());
  v.querySelector('#out').onclick = async () => {
    const pending = db.get().outbox.length && db.get().session.mode === 'server';
    if (await confirmSheet('Keluar dari Temanii?', pending ? `Masih ada ${db.get().outbox.length} perubahan yang belum tersinkron dan akan hilang.` : (db.get().session.mode === 'local' ? 'Mode lokal: semua data di perangkat ini akan dihapus. Unduh cadangan dulu bila perlu.' : 'Data tetap aman di server. Anda bisa masuk lagi dengan nomor HP dan PIN.'), 'Keluar', true)) { db.reset(); location.hash = '#/mulai'; location.reload(); }
  };
  v.querySelector('#wipe').onclick = async () => { if (await confirmSheet('Hapus semua data?', 'Semua anggota, catatan, dan pengaturan di perangkat ini akan dihapus permanen.', 'Hapus permanen', true)) { db.reset(); location.hash = '#/mulai'; location.reload(); } };
});

async function pushConsent() {
  const s = db.get(); if (s.session.mode !== 'server') return;
  try { await call('user.consent', { share: s.settings.consentShare, ai: s.settings.consentAI }); } catch (e) { /* dicoba lagi lain kali */ }
}

function upgradeToServer() {
  const u = db.get().session.user;
  sheet(`<h2>Hubungkan ke server</h2><p class="muted small" style="margin:4px 0 14px">Buat PIN agar akun dan data keluarga tersimpan di server dan bisa dipantau petugas (bila diizinkan).</p>
    <div class="field"><label for="pin">PIN 6 angka</label><input class="input" id="pin" type="password" inputmode="numeric" maxlength="6"></div>
    <div id="e" class="notice danger" hidden style="margin-top:10px"></div>
    <button class="btn block" id="go" style="margin-top:14px">Hubungkan</button>`, {
    onMount: (el, close) => el.querySelector('#go').onclick = async () => {
      const pin = el.querySelector('#pin').value; const er = el.querySelector('#e');
      if (!/^\d{6}$/.test(pin)) { er.hidden = false; er.textContent = 'PIN harus 6 angka.'; return; }
      try {
        const s = db.get();
        const res = await call('auth.register', { ...u, pin, consentShare: s.settings.consentShare, consentAI: s.settings.consentAI });
        db.set({ session: { user: res.user, token: res.token, mode: 'server' }, lastUserId: res.user.id });
        // kirim seluruh data lokal sebagai perubahan awal
        const st = db.get();
        db.set({ outbox: [...st.members.map((p) => ({ qid: 'q' + p.id, kind: 'member', payload: p })), ...st.records.map((p) => ({ qid: 'q' + p.id, kind: 'record', payload: p })), ...st.screenings.map((p) => ({ qid: 'q' + p.id, kind: 'screening', payload: p }))] });
        await sync(); close(); toast('Akun tersambung ke server'); go('#/profil');
      } catch (x) { er.hidden = false; er.textContent = x.message; }
    },
  });
}

route('/tentang', () => {
  page(`<article class="guide">
    <h1 style="margin-bottom:8px">Tentang Temanii</h1>
    <p>Temanii adalah pendamping kesehatan keluarga sepanjang siklus hidup: program hamil, kehamilan, nifas, bayi, balita, anak, remaja, dewasa, hingga lansia. Setiap anggota keluarga memiliki catatan kesehatan pribadi yang dapat dibagikan ke kader dan tenaga kesehatan di wilayahnya.</p>
    <h3>Bukan pengganti layanan medis</h3><p>Informasi, skrining, dan jawaban Teman AI bersifat edukatif dan deteksi dini. Keputusan medis tetap pada tenaga kesehatan. Dalam keadaan darurat, hubungi 119 atau datangi fasilitas kesehatan terdekat.</p>
    <h3>Data Anda</h3><ul><li>Data disimpan di perangkat dan, bila tersambung, di server Temanii.</li><li>Petugas kesehatan hanya melihat data keluarga yang mengizinkan berbagi, di wilayah kerjanya.</li><li>Setiap akses petugas dicatat dalam log audit.</li><li>Anda dapat mengunduh dan menghapus data kapan saja dari menu Profil.</li></ul>
    <h3>Acuan</h3><p>Buku KIA Kemenkes RI, KMK HK.01.07/MENKES/1098/2024 tentang jenis dan jadwal imunisasi program, standar pelayanan ANC 6 kali, kunjungan nifas dan neonatal, serta klasifikasi IMT Kemenkes.</p>
  </article>`, { title: 'Tentang', back: '#/profil' });
});
