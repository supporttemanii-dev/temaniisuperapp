// Belajar (katalog kelas), Info kesehatan (artikel & video), Teman AI, Profil.
import { db } from './db.js';
import { CONFIG } from './config.js';
import { esc, icon, fmtDate, download, nowISO } from './util.js';
import { toast, avatar, sheet, confirmSheet } from './ui.js';
import { route, page, go, memberSheet, doSync } from './core.js';
import { courses, articles, article, md, youtubeId, STAGE_ART } from './store.js';
import { ask, suggestions, detectRedFlag } from './ai.js';
import { call, hasServer, sync } from './api.js';
import { bindListen, speak, stopSpeak, isSpeaking, ttsSupported } from './a11y.js';
import { setCoursesRef } from './gamify.js';
import { articleCard } from './views-home.js';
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
function courseCard(c) {
  const done = c.modules.filter((x) => db.moduleProgress(x.id)?.done).length;
  const pct = Math.round((done / Math.max(1, c.modules.length)) * 100);
  const col = R.stage(c.stage).color;
  return `<a class="course" href="#/kursus/${c.id}" style="--c:${col}"><div class="cv">${icon('book-heart', 'xl')}${c.img ? `<img src="${esc(c.img)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>
    <div class="bd"><div class="t">${esc(c.title)}</div><div class="d">${esc(c.desc || '')}</div><div class="row small"><div class="pbar"><i style="width:${pct}%"></i></div><span class="muted b">${done}/${c.modules.length}</span></div></div></a>`;
}

route('/kursus/:id', ({ id }) => {
  const c = courses().find((x) => x.id === id); if (!c) return go('#/belajar');
  const col = R.stage(c.stage).color;
  const nextUp = c.modules.find((x) => !db.moduleProgress(x.id)?.done) || c.modules[0];
  const v = page(`
    <section class="course-hero" style="--c:${col}">${c.img ? `<img src="${esc(c.img)}" alt="" onerror="this.remove()">` : ''}<div class="tx"><div class="tiny b" style="opacity:.85">${esc(R.stage(c.stage).long)}</div><h1>${esc(c.title)}</h1><p class="small" style="opacity:.9;margin-top:4px">${c.modules.length} modul · kuis dan latihan interaktif</p></div></section>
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
    ${ttsSupported() ? `<button class="btn ghost sm" id="read" style="margin:14px 0 4px" aria-pressed="false">${icon('volume-2', 'sm')} Dengarkan artikel</button>` : ''}
    <div class="body" id="abody">${md(a.body)}</div>
    <div class="notice info" style="margin-top:20px">${icon('info')}<div>Informasi edukatif. Untuk kondisi khusus, konsultasikan ke tenaga kesehatan.</div></div>
    <a class="btn line block" href="#/ai" style="margin-top:12px">${icon('sparkles')} Tanya Teman AI tentang ini</a>
  </article>`, { title: 'Info kesehatan', back: '#/info', listen: false });
  bindListen(v.querySelector('#read'), () => `${a.title}. ${v.querySelector('#abody').innerText}`);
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
  const chat = v.querySelector('#chat'); const ta = v.querySelector('#cq');
  const scroll = () => window.scrollTo({ top: document.body.scrollHeight, behavior: db.get().prefs.motion ? 'auto' : 'smooth' });
  scroll();
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(min-width:960px)').matches) { e.preventDefault(); v.querySelector('#cf').requestSubmit(); } });
  chat.addEventListener('click', (e) => {
    const b = e.target.closest('[data-say]'); if (!b) return;
    if (isSpeaking()) { stopSpeak(); return; }
    speak(b.closest('.msg').querySelector('.mt').innerText);
  });
  const send = async (text) => {
    text = text.trim(); if (!text) return;
    v.querySelector('.suggest')?.remove();
    db.pushChat(m?.id, { role: 'user', text });
    chat.insertAdjacentHTML('beforeend', bubble({ role: 'user', text }) + '<div class="msg a typing" id="typing" aria-label="Teman AI sedang menulis"><span></span><span></span><span></span></div>');
    ta.value = ''; ta.style.height = 'auto'; scroll();
    try {
      const r = await ask(m, text);
      db.pushChat(m?.id, { role: 'model', text: r.text, urgent: r.urgent, source: r.source });
      v.querySelector('#typing')?.remove();
      chat.insertAdjacentHTML('beforeend', bubble({ role: 'model', ...r }));
    } catch (e) {
      v.querySelector('#typing')?.remove();
      const red = detectRedFlag(text);
      chat.insertAdjacentHTML('beforeend', `<div class="msg a">${esc(red ? 'Koneksi ke AI gagal, tetapi pertanyaan Anda menyebut tanda bahaya. Segera ke fasilitas kesehatan terdekat atau hubungi 119.' : `Teman AI belum bisa dihubungi: ${e.message}`)}</div>`);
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
  return `<div class="msg ${u ? 'u' : 'a'} ${x.urgent ? 'urgent' : ''}">${x.urgent ? `<b>${icon('octagon-alert', 'sm')} Perlu perhatian segera</b>\n` : ''}<span class="mt">${esc(x.text)}</span>${x.urgent ? `\n\n<a class="btn sm solid-danger" href="tel:119">${icon('phone', 'sm')} Hubungi 119</a>` : ''}${!u && ttsSupported() ? `<div class="tools"><button class="btn sm ghost" data-say aria-label="Dengarkan jawaban">${icon('volume-2', 'sm')} Dengarkan</button></div>` : ''}</div>`;
}

// =============== PROFIL ===============
route('/profil', () => {
  const s = db.get(); const u = s.session.user;
  const roleLabel = { keluarga: 'Keluarga', kader: 'Kader kesehatan', nakes: 'Tenaga kesehatan', admin: 'Admin' }[u.role] || u.role;
  const v = page(`
    <div class="card row" style="margin-bottom:14px"><div class="badge-ic" style="width:56px;height:56px;border-radius:18px;font-weight:800;font-size:18px">${esc(u.name.split(' ').map((w) => w[0]).slice(0, 2).join(''))}</div>
      <div class="grow"><h2>${esc(u.name)}</h2><div class="small muted">${esc(roleLabel)} · ${esc(u.phone)}</div><div class="small muted">${esc([u.desa, u.kecamatan, u.kabupaten].filter(Boolean).join(', '))}</div></div></div>
    <div class="list">
      <a class="li" href="#/tampilan" id="a11yLink"><div class="badge-ic">${icon('accessibility')}</div><div class="grow"><div class="t">Tampilan & aksesibilitas</div><div class="s">Teks besar, kontras, mode gelap, suara, mode sederhana</div></div>${icon('chevron-right', 'chev')}</a>
      <a class="li" href="#/lencana"><div class="badge-ic">${icon('award')}</div><div class="grow"><div class="t">Lencana & poin</div><div class="s">${s.activity.points || 0} poin</div></div>${icon('chevron-right', 'chev')}</a>
      ${u.role === 'admin' ? `<a class="li" href="#/admin"><div class="badge-ic">${icon('layout-grid')}</div><div class="grow"><div class="t">Kelola konten</div><div class="s">Banner, artikel & video, modul, petugas</div></div>${icon('chevron-right', 'chev')}</a>` : ''}
    </div>

    <div class="sec-h"><h2>Keluarga</h2></div>
    <div class="list">${db.members().map((m) => `<a class="li" href="#/anggota/${m.id}"><span class="mchip" style="border:0;padding:0;background:none">${avatar(m)}</span><div class="grow"><div class="t">${esc(m.name)}</div><div class="s">${esc(R.stage(R.stageOf(m)).long)}</div></div>${icon('chevron-right', 'chev')}</a>`).join('')}
      <button class="li" id="addM"><div class="badge-ic">${icon('user-plus')}</div><div class="grow t" style="color:var(--brand)">Tambah anggota</div></button></div>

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
      ${s.session.mode === 'server' ? `<div class="row between small"><span class="muted">Sinkron terakhir</span><b>${s.lastSync ? fmtDate(s.lastSync) + ' ' + new Date(s.lastSync).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : 'Belum'}</b></div><div class="row between small"><span class="muted">Menunggu dikirim</span><b>${s.outbox.length} perubahan</b></div><button class="btn ghost" id="syn">${icon('refresh-cw')} Sinkronkan sekarang</button>` : hasServer() ? `<button class="btn" id="up">${icon('cloud')} Simpan akun ke server</button><p class="hint">Agar data aman bila ganti HP dan bisa dipantau petugas (bila diizinkan).</p>` : `<p class="hint">Unduh cadangan data secara berkala agar tidak hilang.</p>`}
    </div>

    <div class="list" style="margin-top:18px">
      <a class="li" href="#/darurat"><div class="badge-ic" style="background:var(--danger-bg);color:var(--danger)">${icon('siren')}</div><div class="grow t">Nomor darurat</div>${icon('chevron-right', 'chev')}</a>
      <a class="li" href="#/tentang"><div class="badge-ic">${icon('info')}</div><div class="grow t">Tentang & ketentuan</div>${icon('chevron-right', 'chev')}</a>
      <button class="li" id="out"><div class="badge-ic">${icon('log-out')}</div><div class="grow t">Keluar</div></button>
      <button class="li" id="wipe"><div class="badge-ic" style="background:var(--danger-bg);color:var(--danger)">${icon('trash-2')}</div><div class="grow t" style="color:var(--danger)">Hapus semua data di perangkat</div></button>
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
  v.querySelector('#up')?.addEventListener('click', () => upgradeToServer());
  v.querySelector('#out').onclick = async () => {
    const pending = db.get().outbox.length && db.get().session.mode === 'server';
    if (await confirmSheet('Keluar dari Temanii?', pending ? `Masih ada ${db.get().outbox.length} perubahan yang belum tersinkron dan akan hilang.` : (db.get().session.mode === 'local' ? 'Data hanya tersimpan di perangkat ini dan akan dihapus. Unduh cadangan dulu bila perlu.' : 'Data tetap aman di server. Anda bisa masuk lagi dengan nomor HP dan PIN.'), 'Keluar', true)) { db.reset(); location.hash = '#/mulai'; location.reload(); }
  };
  v.querySelector('#wipe').onclick = async () => { if (await confirmSheet('Hapus semua data?', 'Semua anggota, catatan, dan pengaturan di perangkat ini akan dihapus permanen.', 'Hapus permanen', true)) { db.reset(); location.hash = '#/mulai'; location.reload(); } };
});

async function pushConsent() {
  const s = db.get(); if (s.session.mode !== 'server') return;
  try { await call('user.consent', { share: s.settings.consentShare, ai: s.settings.consentAI }); } catch (e) { /* dicoba lagi lain kali */ }
}

function upgradeToServer() {
  const u = db.get().session.user;
  sheet(`<h2>Simpan akun ke server</h2><p class="muted small" style="margin:4px 0 14px">Buat PIN agar akun dan data keluarga tersimpan aman dan bisa dibuka dari HP lain.</p>
    <div class="field"><label for="pin">PIN 6 angka</label><input class="input" id="pin" type="password" inputmode="numeric" maxlength="6"></div>
    <div id="e" class="notice danger" hidden style="margin-top:10px"></div>
    <button class="btn block" id="go" style="margin-top:14px">Simpan</button>`, {
    onMount: (el, close) => el.querySelector('#go').onclick = async () => {
      const pin = el.querySelector('#pin').value; const er = el.querySelector('#e');
      if (!/^\d{6}$/.test(pin)) { er.hidden = false; er.textContent = 'PIN harus 6 angka.'; return; }
      try {
        const s = db.get();
        const res = await call('auth.register', { ...u, pin, consentShare: s.settings.consentShare, consentAI: s.settings.consentAI });
        db.set({ session: { user: res.user, token: res.token, mode: 'server' }, lastUserId: res.user.id });
        const st = db.get();
        db.set({ outbox: [...st.members.map((p) => ({ qid: 'q' + p.id, kind: 'member', payload: p })), ...st.records.map((p) => ({ qid: 'q' + p.id, kind: 'record', payload: p })), ...st.screenings.map((p) => ({ qid: 'q' + p.id, kind: 'screening', payload: p }))] });
        await sync(); close(); toast('Akun tersimpan di server'); go('#/profil');
      } catch (x) { er.hidden = false; er.textContent = x.message; }
    },
  });
}

route('/tentang', () => {
  page(`<article class="article"><div class="body">
    <h1 style="margin-bottom:8px">Tentang Temanii</h1>
    <p>Temanii adalah pendamping kesehatan keluarga sepanjang siklus hidup: program hamil, kehamilan, nifas, bayi, balita, anak, remaja, dewasa, hingga lansia. Setiap anggota keluarga memiliki catatan kesehatan pribadi yang dapat dibagikan ke kader dan tenaga kesehatan di wilayahnya.</p>
    <h3>Bukan pengganti layanan medis</h3><p>Informasi, skrining, dan jawaban Teman AI bersifat edukatif dan deteksi dini. Keputusan medis tetap pada tenaga kesehatan. Dalam keadaan darurat, hubungi 119 atau datangi fasilitas kesehatan terdekat.</p>
    <h3>Data Anda</h3><ul><li>Data disimpan di perangkat dan, bila tersambung, di server Temanii.</li><li>Petugas kesehatan hanya melihat data keluarga yang mengizinkan berbagi, di wilayah kerjanya.</li><li>Setiap akses petugas dicatat dalam log audit.</li><li>Anda dapat mengunduh dan menghapus data kapan saja dari menu Profil.</li></ul>
    <h3>Acuan</h3><p>Buku KIA Kemenkes RI, KMK HK.01.07/MENKES/1098/2024 tentang jenis dan jadwal imunisasi program, standar pelayanan ANC 6 kali, kunjungan nifas dan neonatal, serta klasifikasi IMT Kemenkes.</p>
  </div></article>`, { title: 'Tentang', back: '#/profil' });
});
