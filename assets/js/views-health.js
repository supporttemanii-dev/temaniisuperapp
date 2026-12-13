// Catatan (PHR), grafik per jenis, skrining, dan alat hitung.
import { db } from './db.js';
import { esc, icon, fmtDate, fmtShort, todayStr, addDays, toDateStr, round, num, daysBetween, ageParts } from './util.js';
import { toast, avatar, lineChart, levelTag, sheet } from './ui.js';
import { route, page, go, recordSheet, recordTypePicker, recordRow, pickMemberThen, memberSheet } from './core.js';
import { RECORD_TYPES, SCREENINGS, summarize, chartValue } from './content.js';
import { recordActions } from './views-home.js';
import { award } from './gamify.js';
import { requireUnlocked } from './privacy.js';
const R = window.TemaniiRules;

// =============== HUB CATATAN ===============
route('/catat', () => {
  const ms = db.members();
  const all = db.records().slice(0, 40);
  const byId = Object.fromEntries(ms.map((m) => [m.id, m]));
  const v = page(`
        <p class="muted" style="margin-bottom:16px">Rekam kesehatan pribadi setiap anggota keluarga, tersimpan rapi dan bisa dibagikan ke petugas.</p>
    <div class="list" id="famList">${ms.map((m) => { const st = R.stage(R.stageOf(m)); const n = db.records(m.id).length; return `<a class="li" href="#/anggota/${m.id}"><span class="mchip" style="border:0;padding:0;background:none">${avatar(m, 40)}</span><div class="grow"><div class="t">${esc(m.name)}</div><div class="s"><span style="color:${st.color};font-weight:700">${esc(st.label)}</span> · ${n} catatan</div></div>${icon('chevron-right', 'chev')}</a>`; }).join('')}
      <button class="li" id="addM"><div class="badge-ic">${icon('user-plus')}</div><div class="grow"><div class="t" style="color:var(--brand)">Tambah anggota keluarga</div></div></button></div>
    <div class="grid2" style="margin-top:14px">
      <button class="btn" id="newRec">${icon('plus')} Catat baru</button>
      <a class="btn ghost" href="#/skrining">${icon('clipboard-check')} Skrining</a>
    </div>
    <a class="card row" href="#/alat" style="margin-top:12px;text-decoration:none;color:inherit"><div class="badge-ic">${icon('calculator')}</div><div class="grow"><div class="b">Alat hitung</div><div class="small muted">HPL, masa subur, IMT, usia kehamilan</div></div>${icon('chevron-right', 'chev')}</a>
    <div class="sec-h"><h2>Terbaru</h2></div>
    ${all.length ? `<div class="list">${all.map((r) => byId[r.member_id] ? recordRow(r, byId[r.member_id]).replace('<div class="s">', `<div class="s">${esc(byId[r.member_id].name.split(' ')[0])} · `) : '').join('')}</div>` : `<div class="empty">${icon('notebook-pen')}<p>Belum ada catatan.</p></div>`}
  `, { title: 'Catatan kesehatan', tour: 'catat' });
  v.querySelector('#addM').onclick = () => memberSheet(null, () => go('#/catat'));
  v.querySelector('#newRec').onclick = () => pickMemberThen((m) => recordTypePicker(m, () => go('#/catat')));
  v.querySelectorAll('[data-rec]').forEach((row) => row.onclick = () => { const r = db.records().find((x) => x.id === row.dataset.rec); if (r) recordActions(byId[r.member_id], r, () => go('#/catat')); });
});

// =============== GRAFIK PER JENIS ===============
const BANDS = { td: null, suhu: [36, 37.4], hb: null, gerakjanin: null };
route('/catatan/:mid/:type', ({ mid, type }) => {
  const m = db.member(mid); const def = RECORD_TYPES[type]; if (!m || !def) return go('#/');
  if (!db.canSee(m.id)) return go(`#/anggota/${m.id}`);
  const recs = db.records(m.id, type);
  const pts = recs.slice().reverse().map((r) => ({ x: r.date, ys: chartValue(type, r.values) }));
  const last = recs[0]; const c = last ? R.classify(type, last.values, m) : null;
  let extra = '';
  if (type === 'berat' && m.dob && R.months(m.dob, new Date()) < 60 && recs.length >= 2) {
    const a = +recs[1].values.value, b = +recs[0].values.value;
    extra = `<div class="notice ${b > a ? 'ok' : 'warn'}" style="margin-top:12px">${icon(b > a ? 'circle-check' : 'triangle-alert')}<div>${b > a ? `<b>Naik (N)</b> ${round(b - a, 2)} kg sejak penimbangan sebelumnya.` : '<b>Tidak naik (T)</b>. Bila 2 kali berturut-turut, konsultasikan ke posyandu/puskesmas.'}</div></div>`;
  }
  if (type === 'berat') {
    const t = R.latest(db.records(m.id), 'tinggi');
    if (t && last && m.dob && R.months(m.dob, new Date()) >= 228) {
      const imt = round(last.values.value / ((t.values.value / 100) ** 2), 1); const ci = R.classify('imt', { value: imt }, m);
      extra += `<div class="card flat row" style="margin-top:12px"><div class="grow"><div class="small muted">IMT (dari tinggi ${t.values.value} cm)</div><div class="b" style="font-size:20px">${imt}</div></div>${levelTag(ci)}</div>`;
    }
  }
  const v = page(`
    <div class="row" style="margin-bottom:12px"><div class="badge-ic">${icon(def.icon)}</div><div class="grow"><h1 style="font-size:21px">${esc(def.label)}</h1><div class="small muted">${esc(m.name)}</div></div></div>
    <div class="card">
      ${last ? `<div class="row between"><div><div class="small muted">Terakhir · ${fmtDate(last.date)}</div><div style="font-size:28px;font-weight:800;letter-spacing:-.02em">${esc(summarize(type, last.values))}</div></div>${levelTag(c)}</div>${c?.advice ? `<p class="small muted" style="margin-top:6px">${esc(c.advice)}</p>` : ''}` : '<p class="muted">Belum ada data.</p>'}
      ${pts.length >= 2 ? `<div style="margin-top:12px">${lineChart(pts, { unit: def.unit, band: BANDS[type] || null })}</div>${type === 'td' ? '<div class="tiny muted"><span style="color:#5B2BE0">●</span> sistolik <span style="color:#EC4F8C">●</span> diastolik</div>' : ''}` : ''}
    </div>
    ${extra}
    <div class="sec-h"><h2>Riwayat</h2><span class="small muted">${recs.length} catatan</span></div>
    ${recs.length ? `<div class="list">${recs.map((r) => recordRow(r, m)).join('')}</div>` : ''}
    <div style="height:70px"></div>
    <div class="composer" style="background:none"><button class="btn block" id="add">${icon('plus')} Catat ${esc(def.label.toLowerCase())}</button></div>
  `, { title: def.label, back: `#/anggota/${m.id}` });
  v.querySelector('#add').onclick = () => recordSheet(m, type, null, () => go(`#/catatan/${mid}/${type}`));
  v.querySelectorAll('[data-rec]').forEach((row) => row.onclick = () => { const r = recs.find((x) => x.id === row.dataset.rec); if (r) recordActions(m, r, () => go(`#/catatan/${mid}/${type}`)); });
});

// =============== SKRINING ===============
const SCR_GROUPS = [['tanda-bahaya', 'Tanda bahaya', 'Kenali kapan harus segera ke fasilitas kesehatan'], ['risiko', 'Risiko kesehatan', 'Penyakit tidak menular, TBC, anemia, risiko jatuh'], ['tumbuh-kembang', 'Tumbuh kembang', 'Perkembangan bayi dan balita'], ['kesiapan', 'Kesiapan', 'Program hamil dan persalinan'], ['jiwa', 'Kesehatan jiwa', 'Perasaan dan stres']];
route('/skrining', (_, q) => {
  const ms = db.members();
  const m = (q.m && db.member(q.m)) || db.activeMember();
  const st = m ? R.stageOf(m) : 'dewasa';
  const all = q.all === '1';
  const scrColor = (d) => (d.kind === 'tanda-bahaya' ? '#C62F42' : d.kind === 'jiwa' ? '#8A44E6' : d.kind === 'tumbuh-kembang' ? '#3557D6' : d.kind === 'kesiapan' ? '#C23FCC' : '#0B8494');
  const tile = ([k, d]) => `<a class="scr-tile" href="#/skrining/${k}${m ? `?m=${m.id}` : ''}" style="--c:${scrColor(d)}"><span class="m-ic">${icon(d.icon)}</span><span class="t">${esc(d.title)}</span><span class="s">${d.questions.length} pertanyaan</span></a>`;
  const list = Object.entries(SCREENINGS).filter(([, d]) => all || d.stages.includes(st));
  const v = page(`
    ${ms.length > 1 ? `<div class="chips" style="margin-bottom:10px">${ms.map((x) => `<button class="chip ${x.id === m?.id ? 'on' : ''}" data-m="${x.id}">${esc(x.name.split(' ')[0])}</button>`).join('')}</div>` : ''}
    <div class="seg" style="margin-bottom:6px"><button class="${all ? '' : 'on'}" data-all="0">Sesuai ${esc(m ? m.name.split(' ')[0] : 'fase')}</button><button class="${all ? 'on' : ''}" data-all="1">Semua skrining (${Object.keys(SCREENINGS).length})</button></div>
    <p class="small muted" style="margin:10px 0 4px">${all ? 'Semua alat skrining Temanii.' : `Disesuaikan untuk fase ${esc(R.stage(st).long.toLowerCase())}.`} Hasilnya bukan diagnosis.</p>
    ${SCR_GROUPS.map(([kind, title, desc]) => { const g = list.filter(([, d]) => d.kind === kind); return g.length ? `<div class="sec-h"><h2>${title}</h2></div><p class="tiny muted" style="margin:-6px 0 10px">${desc}</p><div class="scr-grid">${g.map(tile).join('')}</div>` : ''; }).join('')}
  `, { title: 'Skrining', back: 'history', tour: 'skrining' });
  v.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => go(`#/skrining?m=${b.dataset.m}${all ? '&all=1' : ''}`));
  v.querySelectorAll('[data-all]').forEach((b) => b.onclick = () => go(`#/skrining?${m ? `m=${m.id}&` : ''}all=${b.dataset.all}`));
});

route('/skrining/:id', ({ id }, q) => {
  const d = SCREENINGS[id]; if (!d) return go('#/skrining');
  const m = (q.m && db.member(q.m)) || db.activeMember();
  if (m && !db.canSee(m.id)) return requireUnlocked(m, () => go(location.hash)) || page(`<div class="empty">${icon('lock')}<p>Buka kunci rekam kesehatan ${esc(m.name)} untuk menyimpan skrining.</p></div>`, { title: 'Skrining', back: 'history' });
  const canSave = m && !(m.shared && m.shared.perm !== 'catat');
  const mo = m?.dob ? R.months(m.dob, new Date()) : 999;
  const qs = d.questions.filter((x) => !x.when || x.when(mo));
  const ans = new Array(qs.length).fill(null);
  const v = page(`
    <div class="row" style="margin-bottom:10px"><div class="badge-ic" style="${d.kind === 'tanda-bahaya' ? 'background:var(--danger-bg);color:var(--danger)' : ''}">${icon(d.icon)}</div><div class="grow"><h1 style="font-size:var(--t-xl)">${esc(d.title)}</h1>${m ? `<p class="small muted">Untuk ${esc(m.name)}</p>` : ''}</div></div>
    <p class="muted" style="margin-bottom:12px">${esc(d.intro)}</p>
    <div class="pbar" style="margin-bottom:12px"><i id="prog" style="width:0%"></i></div>
    <div class="list" id="qs">${qs.map((qq, i) => `<div class="q" data-i="${i}"><div class="qt">${i + 1}. ${esc(qq.q)}</div><div class="opts" role="radiogroup">${qq.options.map((o, j) => `<button type="button" role="radio" aria-checked="false" data-j="${j}">${esc(o.label)}</button>`).join('')}</div></div>`).join('')}</div>
    <div id="err" class="notice danger" hidden style="margin-top:12px"></div>
    <button class="btn block" id="done" style="margin-top:14px">Lihat hasil</button>
    ${m && !canSave ? `<p class="tiny muted" style="margin-top:8px">Izin Anda hanya melihat, sehingga hasil tidak disimpan ke rekam kesehatan.</p>` : ''}
    <p class="tiny muted" style="margin-top:10px">Skrining ini untuk edukasi dan deteksi dini, bukan diagnosis. Selalu ikuti arahan tenaga kesehatan.</p>
  `, { title: 'Skrining', back: 'history' });
  v.querySelector('#qs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-j]'); if (!b) return;
    const qEl = b.closest('.q'); const i = +qEl.dataset.i;
    qEl.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); });
    ans[i] = qs[i].options[+b.dataset.j].score;
    v.querySelector('#prog').style.width = `${Math.round((ans.filter((a) => a !== null).length / qs.length) * 100)}%`;
    const nx = v.querySelector(`.q[data-i="${i + 1}"]`); if (nx && ans[i + 1] === null) nx.scrollIntoView({ block: 'center', behavior: db.get().prefs.motion ? 'auto' : 'smooth' });
  });
  v.querySelector('#done').onclick = () => {
    if (ans.some((a) => a === null)) { const e = v.querySelector('#err'); e.hidden = false; e.textContent = `Masih ada ${ans.filter((a) => a === null).length} pertanyaan yang belum dijawab.`; v.querySelector('.q:has(.opts:not(:has(.on)))')?.scrollIntoView({ block: 'center' }); return; }
    const res = d.evaluate(ans, qs);
    if (canSave) {
      try { db.saveScreening({ member_id: m.id, type: id, title: d.title, answers: ans, level: res.level, label: res.label, score: ans.reduce((a, b) => a + b, 0) }); award('screening'); } catch (x) { toast(x.message); }
    }
    const cls = res.level === 'merah' ? 'danger' : res.level === 'kuning' ? 'warn' : 'ok';
    const ic = res.level === 'merah' ? 'octagon-alert' : res.level === 'kuning' ? 'triangle-alert' : 'circle-check';
    sheet(`<div class="result ${cls}"><div class="small b" style="opacity:.75">Hasil skrining</div><h2>${icon(ic)} ${esc(res.label)}</h2><p>${esc(res.advice)}</p></div>
      ${res.level === 'merah' ? `<a class="btn solid-danger block" href="tel:119" style="margin-top:12px">${icon('phone')} Hubungi 119</a>` : ''}
      ${canSave && db.get().settings.consentShare && res.level !== 'hijau' && !db.isLocked(m.id) ? `<p class="small muted" style="margin-top:12px">${icon('share-2', 'sm')} Hasil ini akan terlihat oleh kader/bidan di wilayah Anda setelah tersinkron.</p>` : ''}
      <div class="grid2" style="margin-top:12px"><a class="btn line" href="#/ai" data-close>${icon('sparkles')} Tanya AI</a><button class="btn" data-close id="ok">Selesai</button></div>`, {
      label: 'Hasil skrining', onClose: () => { if (!location.hash.startsWith('#/ai')) go(m ? `#/anggota/${m.id}?tab=skrining` : '#/skrining'); },
    });
  };
});

// =============== ALAT HITUNG ===============
export const TOOLS = [['hpl', 'Hari perkiraan lahir (HPL)', 'baby', '#C23FCC'], ['janin', 'Hitung gerakan janin', 'footprints', '#8A44E6'], ['subur', 'Kalender masa subur', 'calendar', '#EC4F8C'], ['imt', 'Indeks massa tubuh (IMT)', 'gauge', '#2C8A47'], ['usia', 'Usia anak hari ini', 'clock', '#3557D6']];
route('/alat', () => {
  page(`<div class="list">${TOOLS.map(([k, l, i, c]) => `<a class="li" href="#/alat/${k}"><div class="badge-ic" style="background:${c}1F;color:${c}">${icon(i)}</div><div class="grow t">${l}</div>${icon('chevron-right', 'chev')}</a>`).join('')}</div>`, { title: 'Alat hitung', back: 'history' });
});

route('/alat/janin', (_, q) => {
  const m = (q.m && db.member(q.m)) || db.members().find((x) => R.stageOf(x) === 'hamil') || db.activeMember();
  let count = 0, start = null, timer;
  const v = page(`
    <div class="card" style="text-align:center">
      <p class="muted small">Berbaring miring ke kiri, lalu ketuk tombol setiap kali merasakan gerakan janin (tendangan, putaran, atau dorongan).</p>
      <div style="font-size:72px;font-weight:800;letter-spacing:-.04em;line-height:1;margin:16px 0 4px" id="cnt" aria-live="polite">0</div>
      <div class="small muted">gerakan · <span id="tm">00:00</span></div>
      <div class="pbar" style="margin:14px auto 18px;max-width:260px"><i id="pg" style="width:0%"></i></div>
      <button class="btn block" id="tap" style="min-height:96px;font-size:var(--t-l);border-radius:24px">${icon('footprints', 'lg')} Ada gerakan</button>
      <div class="grid2" style="margin-top:10px"><button class="btn line sm" id="undo">Batalkan satu</button><button class="btn line sm" id="reset">Mulai ulang</button></div>
    </div>
    <div id="res" style="margin-top:14px"></div>
    <div class="notice info" style="margin-top:14px">${icon('info')}<div>Menurut Buku KIA, janin sehat bergerak <b>minimal 10 kali dalam 12 jam</b> (usia kehamilan 28 minggu ke atas). Bila kurang, segera periksa ke bidan atau puskesmas.</div></div>
  `, { title: 'Hitung gerakan janin', back: 'history' });
  const fmt = (ms) => { const s2 = Math.floor(ms / 1000); return `${String(Math.floor(s2 / 3600)).padStart(1, '0')}:${String(Math.floor((s2 % 3600) / 60)).padStart(2, '0')}:${String(s2 % 60).padStart(2, '0')}`; };
  const draw = () => {
    v.querySelector('#cnt').textContent = count; v.querySelector('#pg').style.width = `${Math.min(100, count * 10)}%`;
    if (count >= 10) {
      clearInterval(timer);
      v.querySelector('#res').innerHTML = `<div class="result ok"><h2>${icon('circle-check')} 10 gerakan tercapai</h2><p>Dalam ${fmt(Date.now() - start)}. Janin aktif.</p></div>${m ? `<button class="btn block" id="save" style="margin-top:10px">${icon('check')} Simpan ke catatan ${esc(m.name.split(' ')[0])}</button>` : ''}`;
      v.querySelector('#save')?.addEventListener('click', () => { if (!db.canSee(m.id)) return requireUnlocked(m, () => v.querySelector('#save').click()); try { db.saveRecord({ member_id: m.id, type: 'gerakjanin', date: todayStr(), values: { count: 10 } }); award('record'); toast('Tersimpan'); go(`#/catatan/${m.id}/gerakjanin`); } catch (x) { toast(x.message); } });
    }
  };
  v.querySelector('#tap').onclick = () => {
    if (!start) { start = Date.now(); timer = setInterval(() => { if (!document.contains(v)) return clearInterval(timer); v.querySelector('#tm').textContent = fmt(Date.now() - start); }, 1000); }
    if (count < 10) { count++; if (navigator.vibrate && db.get().prefs.haptics) navigator.vibrate(15); draw(); }
  };
  v.querySelector('#undo').onclick = () => { if (count > 0 && count < 10) { count--; draw(); } };
  v.querySelector('#reset').onclick = () => { clearInterval(timer); count = 0; start = null; v.querySelector('#tm').textContent = '00:00'; v.querySelector('#res').innerHTML = ''; draw(); };
});

route('/alat/:id', ({ id }, q) => {
  const m = (q.m && db.member(q.m)) || db.activeMember();
  const T = TOOLS.find((t) => t[0] === id); if (!T || id === 'janin') return go('#/alat');
  let form = '', calc;
  if (id === 'hpl') {
    form = `<div class="field"><label for="x1">Hari pertama haid terakhir (HPHT)</label><input class="input" type="date" id="x1" max="${todayStr()}" value="${esc(m?.hpht || '')}"></div>`;
    calc = (el) => {
      const h = el.querySelector('#x1').value; if (!h) return 'Isi HPHT terlebih dahulu.';
      if (daysBetween(h, new Date()) > 300 || daysBetween(h, new Date()) < 0) return 'HPHT harus dalam 43 minggu terakhir.';
      const p = R.pregnancy(h);
      return `<div class="result ok"><div class="small b">Perkiraan lahir</div><h2>${fmtDate(p.edd, true)}</h2><p>Usia kehamilan saat ini <b>${p.week} minggu ${p.day} hari</b> (trimester ${p.trimester}).</p></div>
        <p class="tiny muted" style="margin-top:8px">Dihitung dengan rumus Naegele (HPHT + 280 hari). USG trimester 1 memberi perkiraan lebih akurat.</p>
        ${m && m.sex === 'P' && !m.hpht ? `<button class="btn ghost block" id="apply" style="margin-top:10px">Tandai ${esc(m.name.split(' ')[0])} sedang hamil</button>` : ''}`;
    };
  } else if (id === 'subur') {
    const h = m ? db.records(m.id, 'haid')[0] : null;
    form = `<div class="field"><label for="x1">Hari pertama haid terakhir</label><input class="input" type="date" id="x1" max="${todayStr()}" value="${esc(h?.date || '')}"></div>
      <div class="field"><label for="x2">Panjang siklus rata-rata</label><div class="unit-in"><input class="input" type="number" id="x2" min="21" max="45" value="${esc(m?.cycle || 28)}"><span>hari</span></div></div>`;
    calc = (el) => {
      const d = el.querySelector('#x1').value; const c = +el.querySelector('#x2').value;
      if (!d) return 'Isi tanggal haid terakhir.'; if (c < 21 || c > 45) return 'Panjang siklus 21–45 hari.';
      if (m) db.saveMember({ ...m, cycle: c });
      const months = [0, 1, 2].map((k) => R.fertile(toDateStr(addDays(d, c * k)), c));
      return `<div class="result ok"><div class="small b">Masa subur berikutnya</div><h2>${fmtShort(months[0].start)} – ${fmtShort(months[0].end)}</h2><p>Perkiraan ovulasi ${fmtDate(months[0].ovulation, true)}. Haid berikutnya sekitar ${fmtDate(months[0].nextPeriod)}.</p></div>
        <div class="list" style="margin-top:12px">${months.slice(1).map((f) => `<div class="li"><div class="grow"><div class="t">${fmtShort(f.start)} – ${fmtShort(f.end)}</div><div class="s">Ovulasi ${fmtShort(f.ovulation)}</div></div></div>`).join('')}</div>
        <p class="tiny muted" style="margin-top:8px">Perkiraan untuk siklus teratur. Siklus tidak teratur sebaiknya dikonsultasikan.</p>`;
    };
  } else if (id === 'imt') {
    const w = m ? R.latest(db.records(m.id), 'berat') : null, t = m ? R.latest(db.records(m.id), 'tinggi') : null;
    form = `<div class="grid2"><div class="field"><label for="x1">Berat</label><div class="unit-in"><input class="input" type="number" inputmode="decimal" id="x1" value="${esc(w?.values.value || '')}"><span>kg</span></div></div>
      <div class="field"><label for="x2">Tinggi</label><div class="unit-in"><input class="input" type="number" inputmode="decimal" id="x2" value="${esc(t?.values.value || '')}"><span>cm</span></div></div></div>`;
    calc = (el) => {
      const bw = num(el.querySelector('#x1').value), h = num(el.querySelector('#x2').value);
      if (!bw || !h || bw < 20 || bw > 300 || h < 100 || h > 230) return 'Isi berat (20–300 kg) dan tinggi (100–230 cm).';
      const v = round(bw / (h / 100) ** 2, 1); const c = R.classify('imt', { value: v }, m || {});
      const cls = c.level === 'hijau' ? 'ok' : 'warn';
      return `<div class="result ${cls}"><div class="small b">IMT Anda</div><h2>${v} · ${esc(c.label)}</h2><p>${esc(c.advice || 'Berat badan Anda dalam rentang normal (18,5–25,0).')}</p></div>
        <p class="tiny muted" style="margin-top:8px">Klasifikasi IMT Kemenkes untuk dewasa ≥ 18 tahun. Tidak berlaku untuk anak dan ibu hamil.</p>
        ${m ? `<button class="btn ghost block" id="saveBT" style="margin-top:10px">Simpan berat & tinggi ke catatan ${esc(m.name.split(' ')[0])}</button>` : ''}`;
    };
  } else if (id === 'usia') {
    form = `<div class="field"><label for="x1">Tanggal lahir</label><input class="input" type="date" id="x1" max="${todayStr()}" value="${esc(m?.dob || '')}"></div>`;
    calc = (el) => {
      const d = el.querySelector('#x1').value; if (!d) return 'Isi tanggal lahir.';
      const a = ageParts(d);
      return `<div class="result ok"><h2>${a.y} tahun ${a.m} bulan ${a.d} hari</h2><p>Total ${a.months} bulan (${a.days} hari). Fase: ${esc(R.stage(R.stageOf({ dob: d })).long)}.</p></div>`;
    };
  }
  const v = page(`<div class="card stack">${form}<button class="btn block" id="calc">Hitung</button></div><div id="out" style="margin-top:14px"></div>`, { title: T[1], back: 'history' });
  v.querySelector('#calc').onclick = () => {
    const r = calc(v); const out = v.querySelector('#out');
    out.innerHTML = r.startsWith('<') ? r : `<div class="notice danger">${icon('circle-alert')}<div>${esc(r)}</div></div>`;
    out.querySelector('#apply')?.addEventListener('click', () => { db.saveMember({ ...m, hpht: v.querySelector('#x1').value, promil: false, delivered_at: '' }); toast('Status kehamilan disimpan'); go('#/'); });
    out.querySelector('#saveBT')?.addEventListener('click', () => { db.saveRecord({ member_id: m.id, type: 'berat', date: todayStr(), values: { value: num(v.querySelector('#x1').value) } }); db.saveRecord({ member_id: m.id, type: 'tinggi', date: todayStr(), values: { value: num(v.querySelector('#x2').value) } }); toast('Tersimpan ke catatan'); });
  };
});
