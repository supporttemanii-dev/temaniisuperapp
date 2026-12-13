// Panel admin: kelola banner beranda, artikel & video, kelas & modul belajar
// (termasuk kuis), serta verifikasi akun kader/nakes.
import { db } from './db.js';
import { esc, icon, fmtDate, uid, nowISO, todayStr } from './util.js';
import { toast, sheet, confirmSheet } from './ui.js';
import { route, page, go } from './core.js';
import { banners, articles, courses, adminItems, loadModule, md, youtubeId, refreshContent, popups } from './store.js';
import { withBusy } from './ui.js';
import { call, hasServer } from './api.js';
const R = window.TemaniiRules;

const isAdmin = () => db.get().session?.user?.role === 'admin';
const online = () => hasServer() && db.get().session?.mode === 'server';

async function saveItem(item) {
  const it = { ...item, updated_at: nowISO(), updated_by: db.get().session.user.id };
  if (online()) await call('admin.content.save', { item: it });
  db.patch('content', (c) => ({ ...c, items: [...(c.items || []).filter((x) => x.id !== it.id), it] }));
  return it;
}
async function removeItem(item) { return saveItem({ ...item, deleted: true }); }

const TABS = [['banner', 'Banner'], ['popup', 'Pop-up'], ['artikel', 'Artikel'], ['modul', 'Modul'], ['petugas', 'Petugas'], ['server', 'Server']];

route('/admin', async (_, q) => {
  if (!isAdmin()) return go('#/');
  const tab = q.tab || 'banner';
  let body = '';
  if (tab === 'banner') {
    const list = banners({ all: true });
    body = `<button class="btn block" id="add">${icon('plus')} Banner baru</button>
      <div class="list" style="margin-top:12px">${list.map((b) => `<button class="adm-item li" data-id="${esc(b.id)}"><span class="badge-ic" style="background:${esc(b.color || '#5B2BE0')};color:#fff">${icon('megaphone')}</span><div class="grow"><div class="t">${esc(b.title)}</div><div class="s">${esc(b.kicker || '')}${b.end ? ` · sampai ${fmtDate(b.end)}` : ''}</div></div><span class="pill-status ${b.status === 'published' ? 'pub' : 'draft'}">${b.status === 'published' ? 'Tayang' : 'Draf'}</span></button>`).join('')}</div>`;
  } else if (tab === 'artikel') {
    const list = articles({ all: true });
    body = `<button class="btn block" id="add">${icon('plus')} Artikel atau video baru</button>
      <div class="list" style="margin-top:12px">${list.map((a) => `<button class="adm-item li" data-id="${esc(a.id)}"><span class="badge-ic" style="background:${R.stage(a.stage || 'dewasa').color}1F;color:${R.stage(a.stage || 'dewasa').color}">${icon(a.video ? 'play' : 'file-text')}</span><div class="grow"><div class="t">${esc(a.title)}</div><div class="s">${esc(R.stage(a.stage || 'dewasa').label)} · ${esc(a.category || '')}</div></div><span class="pill-status ${a.status === 'published' ? 'pub' : 'draft'}">${a.status === 'published' ? 'Tayang' : 'Draf'}</span></button>`).join('')}</div>`;
  } else if (tab === 'modul') {
    const cs = courses({ all: true });
    body = `<button class="btn line block" id="addCourse">${icon('plus')} Kelas baru</button>
      ${cs.map((c) => `<div class="sec-h"><h2>${esc(c.title)}</h2><button data-editcourse="${esc(c.id)}">Ubah kelas</button></div>
        <div class="list">${c.modules.map((m, k) => `<a class="adm-item li" href="#/admin/modul/${esc(m.id)}?c=${esc(c.id)}"><span class="badge-ic">${k + 1}</span><div class="grow"><div class="t">${esc(m.title)}</div><div class="s">${adminItems('module').some((x) => x.id === m.id && !x.deleted) ? 'Sudah diubah admin' : 'Konten bawaan'}</div></div>${icon('pencil', 'sm')}</a>`).join('')}
        <button class="li" data-newmod="${esc(c.id)}"><span class="badge-ic">${icon('plus')}</span><div class="grow t" style="color:var(--brand)">Tambah modul ke kelas ini</div></button></div>`).join('')}`;
  } else if (tab === 'petugas') {
    body = `<div id="staff"><div class="skel" style="height:140px"></div></div>`;
  } else if (tab === 'popup') {
    const list = popups({ all: true });
    body = `<p class="small muted" style="margin-bottom:10px">Pop-up tampil satu kali di beranda setiap pengguna saat aplikasi dibuka, selama masa tayang.</p><button class="btn block" id="add">${icon('plus')} Pop-up baru</button>
      <div class="list" style="margin-top:12px">${list.map((b) => `<button class="adm-item li" data-id="${esc(b.id)}"><span class="badge-ic" style="background:${esc(b.color || '#5B2BE0')};color:#fff">${icon('megaphone')}</span><div class="grow"><div class="t">${esc(b.title)}</div><div class="s">${esc({ semua: 'Semua pengguna', keluarga: 'Keluarga', petugas: 'Kader & nakes' }[b.audience || 'semua'])}${b.end ? ` · sampai ${fmtDate(b.end)}` : ''}</div></div><span class="pill-status ${b.status === 'published' ? 'pub' : 'draft'}">${b.status === 'published' ? 'Tayang' : 'Draf'}</span></button>`).join('') || '<p class="empty">Belum ada pop-up.</p>'}</div>`;
  } else if (tab === 'server') {
    body = `<div id="srv"><div class="skel" style="height:160px"></div></div>`;
  }
  const v = page(`
    ${!online() ? `<div class="notice warn" style="margin-bottom:12px">${icon('info')}<div>Mode lokal: perubahan hanya tersimpan di perangkat ini. Hubungkan ke server agar konten tampil di semua pengguna.</div></div>` : ''}
    <div class="chips" id="admTabs" role="tablist" style="margin-bottom:14px">${TABS.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="chip ${k === tab ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
    ${body}`, { title: 'Kelola konten', back: '#/profil', tour: 'admin', listen: false });
  v.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => go(`#/admin?tab=${b.dataset.tab}`));
  if (tab === 'banner') {
    v.querySelector('#add').onclick = () => bannerForm({ id: uid('b'), kind: 'banner', status: 'draft', color: '#5B2BE0', order: 10 });
    v.querySelectorAll('[data-id]').forEach((b) => b.onclick = () => bannerForm(banners({ all: true }).find((x) => x.id === b.dataset.id)));
  }
  if (tab === 'artikel') {
    v.querySelector('#add').onclick = () => articleForm({ id: uid('a'), kind: 'article', status: 'draft', stage: 'hamil', minutes: 2, body: '' });
    v.querySelectorAll('[data-id]').forEach((b) => b.onclick = () => articleForm(articles({ all: true }).find((x) => x.id === b.dataset.id)));
  }
  if (tab === 'modul') {
    v.querySelector('#addCourse').onclick = () => courseForm({ id: uid('c'), kind: 'course', status: 'published', stage: 'remaja', modules: [] });
    v.querySelectorAll('[data-editcourse]').forEach((b) => b.onclick = () => courseForm(courses({ all: true }).find((x) => x.id === b.dataset.editcourse)));
    v.querySelectorAll('[data-newmod]').forEach((b) => b.onclick = () => newModule(b.dataset.newmod));
  }
  if (tab === 'petugas') loadStaff(v.querySelector('#staff'));
  if (tab === 'popup') {
    v.querySelector('#add').onclick = () => popupForm({ id: uid('p'), kind: 'popup', status: 'draft', color: '#5B2BE0', audience: 'semua' });
    v.querySelectorAll('[data-id]').forEach((b) => b.onclick = () => popupForm(popups({ all: true }).find((x) => x.id === b.dataset.id)));
  }
  if (tab === 'server') loadServer(v.querySelector('#srv'));
});

// ---------- form umum ----------
const field = (k, label, val, type = 'text', extra = '') => `<div class="field"><label for="f_${k}">${label}</label>${type === 'textarea' ? `<textarea class="input" id="f_${k}" name="${k}" ${extra}>${esc(val ?? '')}</textarea>` : `<input class="input" id="f_${k}" name="${k}" type="${type}" value="${esc(val ?? '')}" ${extra}>`}</div>`;
const stageSel = (val) => `<div class="field"><label for="f_stage">Fase hidup</label><select class="input" id="f_stage" name="stage">${R.STAGES.map((s) => `<option value="${s.id}" ${s.id === val ? 'selected' : ''}>${esc(s.long)}</option>`).join('')}</select></div>`;
const statusSel = (val) => `<div class="field"><label for="f_status">Status</label><select class="input" id="f_status" name="status"><option value="published" ${val === 'published' ? 'selected' : ''}>Tayang</option><option value="draft" ${val !== 'published' ? 'selected' : ''}>Draf</option></select></div>`;
const LINKS = [['#/skrining/bahaya-hamil', 'Skrining tanda bahaya hamil'], ['#/skrining/jiwa', 'Skrining kesehatan jiwa'], ['#/skrining/ptm', 'Skrining risiko PTM'], ['#/belajar', 'Modul belajar'], ['#/info', 'Info kesehatan'], ['#/catat', 'Catatan kesehatan'], ['#/ai', 'Teman AI'], ['#/darurat', 'Darurat']];

function formSheet(title, html, onSave, onDelete) {
  sheet(`<h2>${esc(title)}</h2><form id="af" class="stack" style="margin-top:12px" novalidate>${html}<div id="aErr" class="notice danger" hidden></div><button class="btn block" type="submit">${icon('check')} Simpan</button>${onDelete ? `<button type="button" class="btn danger block" id="del">${icon('trash-2')} Hapus</button>` : ''}</form>`, {
    label: title,
    onMount(el, close) {
      const f = el.querySelector('#af');
      el.querySelectorAll('[data-swatch]').forEach((b) => b.onclick = () => { f.color.value = b.dataset.swatch; el.querySelectorAll('[data-swatch]').forEach((x) => x.setAttribute('aria-pressed', x === b)); });
      el.querySelector('#linkSel')?.addEventListener('change', (e) => { if (e.target.value) f.link.value = e.target.value; });
      f.addEventListener('submit', async (e) => {
        e.preventDefault(); const v = Object.fromEntries(new FormData(f)); const er = el.querySelector('#aErr');
        try { await onSave(v); close(); toast('Tersimpan'); go(location.hash); } catch (x) { er.hidden = false; er.textContent = x.message; }
      });
      el.querySelector('#del')?.addEventListener('click', async () => { close(); if (await confirmSheet('Hapus konten ini?', 'Konten tidak akan tampil lagi untuk pengguna.', 'Hapus', true)) { await onDelete(); toast('Dihapus'); go(location.hash); } });
      el.querySelector('#prev')?.addEventListener('click', () => { const v = Object.fromEntries(new FormData(f)); el.querySelector('#pv').innerHTML = `<div class="article"><div class="body">${md(v.body)}</div></div>`; });
    },
  });
}

function bannerForm(b) {
  const isNew = !adminItems('banner').some((x) => x.id === b.id) && !banners({ all: true }).some((x) => x.id === b.id);
  formSheet(isNew ? 'Banner baru' : 'Ubah banner', `
    ${field('title', 'Judul', b.title, 'text', 'required maxlength="60"')}
    ${field('kicker', 'Label kecil di atas judul', b.kicker, 'text', 'maxlength="40"')}
    ${field('text', 'Keterangan singkat', b.text, 'text', 'maxlength="90"')}
    <div class="field"><span class="lbl">Warna</span><input type="hidden" name="color" value="${esc(b.color || '#5B2BE0')}"><div class="row wrap">${['#5B2BE0', '#C23FCC', '#EC4F8C', '#3557D6', '#0B8494', '#2C8A47', '#D9620F', '#C62F42'].map((c) => `<button type="button" data-swatch="${c}" aria-label="Warna ${c}" aria-pressed="${c === b.color}" style="width:36px;height:36px;border-radius:10px;border:0;background:${c}"></button>`).join('')}</div></div>
    ${field('image', 'Gambar ilustrasi (URL, latar transparan lebih bagus)', b.image, 'url')}
    <div class="field"><label for="linkSel">Tujuan saat diketuk</label><select class="input" id="linkSel"><option value="">Pilih halaman…</option>${LINKS.map(([h, l]) => `<option value="${h}">${l}</option>`).join('')}</select></div>
    ${field('link', 'Atau isi tautan (internal #/… atau https://…)', b.link)}
    <div class="grid2">${field('start', 'Mulai tayang', b.start, 'date')}${field('end', 'Selesai tayang', b.end, 'date')}</div>
    <div class="grid2">${field('order', 'Urutan', b.order ?? 10, 'number')}${statusSel(b.status)}</div>`,
  async (v) => { if (!v.title.trim()) throw new Error('Judul wajib diisi.'); await saveItem({ ...b, ...v, order: +v.order || 10 }); },
  isNew ? null : () => removeItem(b));
}

function popupForm(p) {
  const isNew = !popups({ all: true }).some((x) => x.id === p.id);
  formSheet(isNew ? 'Pop-up baru' : 'Ubah pop-up', `
    ${field('title', 'Judul', p.title, 'text', 'required maxlength="70"')}
    ${field('text', 'Isi pesan', p.text, 'textarea', 'rows="4" maxlength="400"')}
    <div class="field"><span class="lbl">Warna</span><input type="hidden" name="color" value="${esc(p.color || '#5B2BE0')}"><div class="row wrap">${['#5B2BE0', '#C23FCC', '#EC4F8C', '#3557D6', '#0B8494', '#2C8A47', '#D9620F', '#C62F42'].map((c) => `<button type="button" data-swatch="${c}" aria-label="Warna ${c}" aria-pressed="${c === p.color}" style="width:36px;height:36px;border-radius:10px;border:0;background:${c}"></button>`).join('')}</div></div>
    ${field('image', 'Gambar (URL, opsional)', p.image, 'url')}
    <div class="grid2">${field('cta', 'Teks tombol', p.cta || 'Lihat', 'text', 'maxlength="24"')}<div class="field"><label for="linkSel">Tujuan tombol</label><select class="input" id="linkSel"><option value="">Pilih halaman…</option>${LINKS.map(([h, l]) => `<option value="${h}">${l}</option>`).join('')}</select></div></div>
    ${field('link', 'Atau tautan (internal #/… atau https://…). Kosongkan bila tanpa tombol.', p.link)}
    <div class="field"><label for="f_audience">Ditujukan untuk</label><select class="input" id="f_audience" name="audience">${[['semua', 'Semua pengguna'], ['keluarga', 'Keluarga'], ['petugas', 'Kader & tenaga kesehatan']].map(([v, l]) => `<option value="${v}" ${p.audience === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="grid2">${field('start', 'Mulai tayang', p.start, 'date')}${field('end', 'Selesai tayang', p.end, 'date')}</div>
    ${statusSel(p.status)}`,
  async (v) => { if (!v.title.trim()) throw new Error('Judul wajib diisi.'); await saveItem({ ...p, ...v }); },
  isNew ? null : () => removeItem(p));
}

async function loadServer(box) {
  if (!hasServer()) { box.innerHTML = `<div class="notice warn">${icon('info')}<div>Mode uji: <b>SERVER_URL</b> di <code>assets/js/config.js</code> masih kosong. Isi dengan URL Web App Apps Script (berakhiran /exec), lalu unggah ulang aplikasi.</div></div>`; return; }
  try {
    const r = await call('ping', {});
    const row = (ok, t, d) => `<div class="li">${ok ? `<span class="risk hijau">${icon('circle-check')}</span>` : `<span class="risk merah">${icon('octagon-alert')}</span>`}<div class="grow"><div class="t">${t}</div><div class="s">${d}</div></div></div>`;
    box.innerHTML = `<div class="list">
      ${row(true, 'Server tersambung', `${esc(r.name)} versi ${esc(r.version)}`)}
      ${row(r.ready, 'Struktur Spreadsheet', r.ready ? 'Semua sheet siap' : 'Jalankan menu Temanii → Siapkan / perbarui sheet di Spreadsheet')}
      ${row(r.ai, 'Kunci AI Gemini', r.ai ? 'Sudah diatur' : 'Belum diatur: menu Temanii → Atur kunci AI Gemini')}
      ${row(r.mail > 0, 'Email kode verifikasi', r.mail >= 0 ? `Sisa kuota hari ini: ${r.mail} email` : 'Izin email belum diberikan: jalankan setup() sekali dari editor')}
    </div>
    <button class="btn block" id="aitest" style="margin-top:14px">${icon('sparkles')} Tes Teman AI</button><div id="aiout" style="margin-top:10px"></div>`;
    box.querySelector('#aitest').onclick = (e) => withBusy(e.currentTarget, async () => {
      const t = await call('ai.test', {}, { timeout: 60000 });
      box.querySelector('#aiout').innerHTML = `<div class="notice ok">${icon('circle-check')}<div><b>AI berjalan</b> (model ${esc(t.model)})<br>${esc(String(t.text).replace(/[*_#`]+/g, ""))}</div></div>`;
    }, 'Menguji AI…').catch((x) => { box.querySelector('#aiout').innerHTML = `<div class="notice danger">${icon('circle-alert')}<div>${esc(x.message)}</div></div>`; });
  } catch (e) { box.innerHTML = `<div class="notice danger">${icon('circle-alert')}<div><b>Server belum bisa dihubungi.</b><br>${esc(e.message)}</div></div>`; }
}

function articleForm(a) {
  const isNew = !articles({ all: true }).some((x) => x.id === a.id);
  formSheet(isNew ? 'Artikel atau video baru' : 'Ubah artikel', `
    ${field('title', 'Judul', a.title, 'text', 'required maxlength="90"')}
    <div class="grid2">${stageSel(a.stage)}${field('category', 'Kategori', a.category, 'text', 'placeholder="mis. Gizi anak"')}</div>
    ${field('summary', 'Ringkasan (1 kalimat)', a.summary, 'text', 'maxlength="140"')}
    ${field('video', 'Tautan video YouTube (opsional)', a.video, 'url', 'placeholder="https://youtu.be/..."')}
    ${field('cover', 'Gambar sampul (URL, opsional)', a.cover, 'url')}
    ${field('body', 'Isi artikel', a.body, 'textarea', 'rows="12" class="input code"')}
    <p class="hint">Format: baris diawali <b>## </b> menjadi subjudul, <b>- </b> menjadi butir, <b>**teks**</b> menjadi tebal. Beri baris kosong antarparagraf.</p>
    <button type="button" class="btn line sm" id="prev">${icon('eye', 'sm')} Pratinjau isi</button><div id="pv" class="card flat"></div>
    <div class="grid2">${field('minutes', 'Lama baca (menit)', a.minutes ?? 2, 'number')}${statusSel(a.status)}</div>`,
  async (v) => {
    if (!v.title.trim()) throw new Error('Judul wajib diisi.');
    if (v.video && !youtubeId(v.video)) throw new Error('Tautan video harus dari YouTube.');
    if (!v.body.trim() && !v.video) throw new Error('Isi artikel atau tautan video wajib diisi.');
    await saveItem({ ...a, ...v, minutes: +v.minutes || 2 });
  }, isNew ? null : () => removeItem(a));
}

function courseForm(c) {
  const isNew = !courses({ all: true }).some((x) => x.id === c.id);
  formSheet(isNew ? 'Kelas baru' : 'Ubah kelas', `
    ${field('title', 'Nama kelas', c.title, 'text', 'required')}
    ${stageSel(c.stage)}
    ${field('desc', 'Deskripsi singkat', c.desc)}
    ${field('img', 'Gambar sampul (URL)', c.img, 'url')}
    ${statusSel(c.status)}`,
  async (v) => { if (!v.title.trim()) throw new Error('Nama kelas wajib diisi.'); const { modules, ...rest } = c; await saveItem({ ...rest, ...v, kind: 'course', modules: isNew ? [] : modules.filter((m) => !adminItems('module').some((x) => x.id === m.id)) }); },
  isNew ? null : () => removeItem(c));
}

function newModule(courseId) {
  const id = uid('mod');
  const blank = { id, kind: 'module', course: courseId, status: 'draft', title: 'Modul baru', screens: [
    { t: 'hook', title: 'Modul baru', fact: 'Tulis fakta pembuka yang menarik.', question: 'Tulis pertanyaan pemantik.' },
    { t: 'goals', chip: 'Tujuan belajar', title: 'Yang akan dipelajari', items: ['Tujuan pertama'] },
    { t: 'cards', chip: 'Kartu belajar', title: 'Konsep utama', cards: [{ title: 'Judul kartu', body: 'Isi kartu.', example: '', key: '' }] },
    { t: 'quiz', chip: 'Kuis', title: 'Uji pemahaman', questions: [{ q: 'Pertanyaan?', options: ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'], answer: 0, explain: 'Penjelasan jawaban.' }] },
    { t: 'summary', title: 'Modul selesai', text: 'Terima kasih sudah belajar.', points: ['Poin penting'] },
  ] };
  db.patch('content', (c) => ({ ...c, items: [...(c.items || []), { ...blank, local: true }] }));
  go(`#/admin/modul/${id}?c=${courseId}`);
}

// ---------- editor modul ----------
const TL = { hook: 'Pembuka', goals: 'Tujuan belajar', cards: 'Kartu belajar', explore: 'Jelajahi (lanjutan)', text: 'Bacaan', flip: 'Kartu balik', sort: 'Kelompokkan (lanjutan)', myth: 'Mitos atau fakta', stories: 'Kisah (lanjutan)', decision: 'Panduan keputusan (lanjutan)', quiz: 'Kuis', reflect: 'Refleksi (lanjutan)', summary: 'Penutup' };
const NEW_SCREEN = {
  text: { t: 'text', title: 'Judul bacaan', blocks: [{ k: 'p', text: 'Isi paragraf.' }] },
  cards: { t: 'cards', title: 'Kartu belajar', cards: [{ title: 'Judul', body: 'Isi', example: '', key: '' }] },
  quiz: { t: 'quiz', title: 'Kuis', questions: [{ q: 'Pertanyaan?', options: ['A', 'B', 'C', 'D'], answer: 0, explain: '' }] },
  myth: { t: 'myth', title: 'Mitos atau fakta?', items: [{ statement: 'Pernyataan', fact: false, explain: 'Penjelasan' }] },
  flip: { t: 'flip', title: 'Kartu balik', cards: [{ title: 'Depan', backTitle: 'Judul belakang', back: 'Isi belakang' }] },
  goals: { t: 'goals', title: 'Tujuan belajar', items: ['Tujuan'] },
};

route('/admin/modul/:id', async ({ id }, q) => {
  if (!isAdmin()) return go('#/');
  let mod;
  try { mod = JSON.parse(JSON.stringify(await loadModule(id))); } catch (e) { return page(`<div class="notice danger">${esc(e.message)}</div>`, { title: 'Ubah modul', back: '#/admin?tab=modul' }); }
  const course = q.c || adminItems('module').find((x) => x.id === id)?.course;
  const draft = { kind: 'module', status: 'published', ...(adminItems('module').find((x) => x.id === id) || {}), id, course, title: mod.title, screens: mod.screens };
  const render = () => {
    const v = page(`
      <div class="card stack">
        ${field('mtitle', 'Judul modul', draft.title)}
        ${statusSel(draft.status)}
      </div>
      <div class="sec-h"><h2>Layar (${draft.screens.length})</h2></div>
      <div class="list">${draft.screens.map((s, k) => `<div class="adm-item"><span class="badge-ic">${k + 1}</span><div class="grow"><div class="t">${esc(s.title || TL[s.t])}</div><div class="s">${esc(TL[s.t] || s.t)}${s.t === 'quiz' ? ` · ${s.questions.length} soal` : ''}</div></div>
        <button class="iconbtn" data-up="${k}" aria-label="Naikkan">${icon('arrow-up', 'sm')}</button><button class="iconbtn" data-edit="${k}" aria-label="Ubah layar">${icon('pencil', 'sm')}</button><button class="iconbtn" data-rm="${k}" aria-label="Hapus layar">${icon('trash-2', 'sm')}</button></div>`).join('')}</div>
      <div class="row wrap" style="margin-top:12px">${Object.keys(NEW_SCREEN).map((t) => `<button class="btn sm line" data-new="${t}">${icon('plus', 'sm')} ${TL[t]}</button>`).join('')}</div>
      <div class="grid2" style="margin-top:18px"><button class="btn line" id="pv">${icon('eye')} Pratinjau</button><button class="btn" id="save">${icon('check')} Simpan modul</button></div>
      ${adminItems('module').some((x) => x.id === id && !x.deleted && !x.local) ? `<button class="btn danger block" id="reset" style="margin-top:10px">${icon('rotate-ccw')} Kembalikan ke konten bawaan / hapus</button>` : ''}
    `, { title: 'Ubah modul', back: '#/admin?tab=modul', listen: false });
    v.querySelector('#f_mtitle').oninput = (e) => { draft.title = e.target.value; };
    v.querySelector('#f_status').onchange = (e) => { draft.status = e.target.value; };
    v.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => { const k = +b.dataset.up; if (k > 0) { [draft.screens[k - 1], draft.screens[k]] = [draft.screens[k], draft.screens[k - 1]]; render(); } });
    v.querySelectorAll('[data-rm]').forEach((b) => b.onclick = async () => { if (await confirmSheet('Hapus layar ini?', 'Perubahan baru tersimpan setelah Anda menekan Simpan modul.', 'Hapus', true)) { draft.screens.splice(+b.dataset.rm, 1); render(); } });
    v.querySelectorAll('[data-new]').forEach((b) => b.onclick = () => { draft.screens.splice(Math.max(0, draft.screens.length - 1), 0, JSON.parse(JSON.stringify(NEW_SCREEN[b.dataset.new]))); render(); });
    v.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => screenEditor(draft.screens[+b.dataset.edit], (ns) => { draft.screens[+b.dataset.edit] = ns; render(); }));
    v.querySelector('#save').onclick = async () => {
      try { const { local, ...it } = draft; await saveItem(it); toast('Modul tersimpan'); } catch (e) { toast(e.message); }
    };
    v.querySelector('#pv').onclick = async () => { const { local, ...it } = draft; db.patch('content', (c) => ({ ...c, items: [...c.items.filter((x) => x.id !== id), { ...it, local: true, status: it.status }] })); go(`#/modul/${id}?c=${course}&s=1`); };
    v.querySelector('#reset')?.addEventListener('click', async () => { if (await confirmSheet('Kembalikan modul?', 'Perubahan admin dihapus. Modul bawaan akan tampil kembali; modul buatan admin akan terhapus.', 'Kembalikan', true)) { await removeItem(draft); go('#/admin?tab=modul'); } });
  };
  render();
});

function screenEditor(s, done) {
  const lines = (a) => (a || []).join('\n');
  const common = `${field('chip', 'Label kecil', s.chip)}${field('title', 'Judul layar', s.title)}${s.t !== 'hook' && s.t !== 'summary' ? field('sub', 'Petunjuk singkat', s.sub) : ''}`;
  let extra = '';
  const rep = (arr, render) => arr.map((x, k) => `<fieldset class="card flat" style="margin:0;border:1px solid var(--line)" data-rep="${k}"><legend class="tiny b">#${k + 1}</legend>${render(x, k)}</fieldset>`).join('');
  switch (s.t) {
    case 'hook': extra = field('fact', 'Fakta pembuka', s.fact, 'textarea') + field('question', 'Pertanyaan pemantik', s.question); break;
    case 'goals': extra = field('items', 'Tujuan (satu per baris)', lines(s.items), 'textarea', 'rows="6"'); break;
    case 'summary': extra = field('text', 'Pesan penutup', s.text, 'textarea') + field('points', 'Poin penting (satu per baris)', lines(s.points), 'textarea', 'rows="6"'); break;
    case 'text': extra = field('blocks', 'Isi (satu paragraf per baris, ## untuk subjudul)', (s.blocks || []).map((b) => (b.k === 'h' || b.k === 'label' ? '## ' : '') + b.text).join('\n'), 'textarea', 'rows="12"'); break;
    case 'cards': extra = `<div id="reps" class="stack">${rep(s.cards, (c, k) => `${field(`c${k}_title`, 'Judul', c.title)}${field(`c${k}_body`, 'Isi', c.body, 'textarea')}${field(`c${k}_example`, 'Gambaran/contoh', c.example, 'textarea')}${field(`c${k}_key`, 'Intinya', c.key)}`)}</div><button type="button" class="btn sm line" data-addrep>${icon('plus', 'sm')} Tambah kartu</button>`; break;
    case 'flip': extra = `<div id="reps" class="stack">${rep(s.cards, (c, k) => `${field(`c${k}_title`, 'Sisi depan', c.title)}${field(`c${k}_backTitle`, 'Judul belakang', c.backTitle)}${field(`c${k}_back`, 'Isi belakang', c.back, 'textarea')}`)}</div><button type="button" class="btn sm line" data-addrep>${icon('plus', 'sm')} Tambah kartu</button>`; break;
    case 'myth': extra = `<div id="reps" class="stack">${rep(s.items, (c, k) => `${field(`c${k}_statement`, 'Pernyataan', c.statement, 'textarea')}<div class="field"><label for="f_c${k}_fact">Jawaban</label><select class="input" id="f_c${k}_fact" name="c${k}_fact"><option value="0" ${!c.fact ? 'selected' : ''}>Mitos</option><option value="1" ${c.fact ? 'selected' : ''}>Fakta</option></select></div>${field(`c${k}_explain`, 'Penjelasan', c.explain, 'textarea')}`)}</div><button type="button" class="btn sm line" data-addrep>${icon('plus', 'sm')} Tambah pernyataan</button>`; break;
    case 'quiz': extra = `<div id="reps" class="stack">${rep(s.questions, (c, k) => `${field(`c${k}_q`, 'Pertanyaan', c.q, 'textarea')}${field(`c${k}_options`, 'Pilihan jawaban (satu per baris)', lines(c.options), 'textarea', 'rows="4"')}${field(`c${k}_answer`, 'Jawaban benar (nomor baris, mulai 1)', (c.answer ?? 0) + 1, 'number', 'min="1" max="6"')}${field(`c${k}_explain`, 'Penjelasan', c.explain, 'textarea')}`)}</div><button type="button" class="btn sm line" data-addrep>${icon('plus', 'sm')} Tambah soal</button>`; break;
    default: extra = `${field('json', 'Isi lanjutan (format JSON)', JSON.stringify(s, null, 1), 'textarea', 'rows="16" class="input code"')}<p class="hint">Jenis layar ini memakai format data terstruktur. Ubah teks di antara tanda kutip saja bila ragu.</p>`;
  }
  const repKey = { cards: 'cards', flip: 'cards', myth: 'items', quiz: 'questions' }[s.t];
  sheet(`<h2>Ubah layar: ${esc(TL[s.t] || s.t)}</h2><form id="sf" class="stack" style="margin-top:12px" novalidate>${s.t === 'json' ? '' : common}${extra}<div id="sErr" class="notice danger" hidden></div><button class="btn block" type="submit">${icon('check')} Terapkan</button></form>`, {
    label: 'Ubah layar',
    onMount(el, close) {
      el.querySelector('[data-addrep]')?.addEventListener('click', () => {
        const tmpl = JSON.parse(JSON.stringify(NEW_SCREEN[s.t === 'flip' ? 'flip' : s.t][repKey][0]));
        close(); screenEditor({ ...s, [repKey]: [...s[repKey], tmpl] }, done);
      });
      el.querySelector('#sf').addEventListener('submit', (e) => {
        e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); const er = el.querySelector('#sErr');
        try {
          let ns = { ...s, chip: v.chip ?? s.chip, title: v.title ?? s.title, sub: v.sub ?? s.sub };
          const L = (x) => String(x || '').split('\n').map((y) => y.trim()).filter(Boolean);
          if (s.t === 'hook') Object.assign(ns, { fact: v.fact, question: v.question });
          else if (s.t === 'goals') ns.items = L(v.items);
          else if (s.t === 'summary') Object.assign(ns, { text: v.text, points: L(v.points) });
          else if (s.t === 'text') ns.blocks = L(v.blocks).map((l) => (l.startsWith('## ') ? { k: 'h', text: l.slice(3) } : { k: 'p', text: l }));
          else if (repKey) {
            ns[repKey] = s[repKey].map((_, k) => {
              const g = (f) => (v[`c${k}_${f}`] ?? '').trim();
              if (s.t === 'cards') return { title: g('title'), body: g('body'), example: g('example'), key: g('key') };
              if (s.t === 'flip') return { title: g('title'), backTitle: g('backTitle'), back: g('back') };
              if (s.t === 'myth') return { statement: g('statement'), fact: g('fact') === '1', explain: g('explain') };
              const opts = L(v[`c${k}_options`]); const ans = (+g('answer') || 1) - 1;
              if (opts.length < 2) throw new Error(`Soal ${k + 1}: minimal 2 pilihan jawaban.`);
              if (ans < 0 || ans >= opts.length) throw new Error(`Soal ${k + 1}: nomor jawaban benar di luar pilihan.`);
              return { q: g('q'), options: opts, answer: ans, explain: g('explain') };
            }).filter((x) => Object.values(x).some((y) => y !== '' && y !== false));
          } else if (v.json) { ns = JSON.parse(v.json); if (!ns.t) throw new Error('Format tidak valid: kolom "t" hilang.'); }
          close(); done(ns);
        } catch (x) { er.hidden = false; er.textContent = x.message.startsWith('Unexpected') ? 'Format JSON tidak valid. Periksa tanda kutip dan koma.' : x.message; }
      });
    },
  });
}

// ---------- verifikasi petugas ----------
async function loadStaff(box) {
  if (!online()) { box.innerHTML = `<div class="notice info">${icon('info')}<div>Verifikasi kader dan tenaga kesehatan tersedia setelah aplikasi tersambung ke server. Di server, akun baru berstatus <b>menunggu</b> sampai Anda setujui di sini.</div></div>`; return; }
  try {
    const r = await call('admin.users.list', {});
    const row = (u) => `<div class="adm-item"><span class="badge-ic">${icon(u.role === 'kader' ? 'hand-heart' : 'stethoscope')}</span><div class="grow"><div class="t">${esc(u.name)}</div><div class="s">${esc(u.role)} · ${esc(u.job || '')} · ${esc(u.faskes || u.desa || '')}, ${esc(u.kecamatan || '')}</div><div class="tiny muted">${esc(u.phone)} · daftar ${fmtDate(u.created_at)}</div></div>${u.status === 'menunggu' ? `<button class="btn sm" data-ok="${u.id}">Setujui</button><button class="btn sm danger" data-no="${u.id}">Tolak</button>` : `<span class="pill-status ${u.status === 'aktif' ? 'pub' : 'draft'}">${esc(u.status)}</span>`}</div>`;
    const pend = r.users.filter((u) => u.status === 'menunggu'); const rest = r.users.filter((u) => u.status !== 'menunggu');
    box.innerHTML = `<div class="sec-h" style="margin-top:0"><h2>Menunggu verifikasi (${pend.length})</h2></div><div class="list">${pend.map(row).join('') || '<p class="empty">Tidak ada pendaftaran baru.</p>'}</div>
      <div class="sec-h"><h2>Petugas terdaftar (${rest.length})</h2></div><div class="list">${rest.map(row).join('')}</div>`;
    box.querySelectorAll('[data-ok],[data-no]').forEach((b) => b.onclick = async () => {
      const ok = !!b.dataset.ok; b.disabled = true;
      try { await call('admin.users.set', { id: b.dataset.ok || b.dataset.no, status: ok ? 'aktif' : 'nonaktif' }); toast(ok ? 'Akun disetujui' : 'Akun ditolak'); loadStaff(box); } catch (e) { toast(e.message); b.disabled = false; }
    });
  } catch (e) { box.innerHTML = `<div class="notice danger">${icon('circle-alert')}<div>${esc(e.message)}</div></div>`; }
}
export { refreshContent };
