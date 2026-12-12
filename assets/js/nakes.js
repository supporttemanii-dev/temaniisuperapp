// Mode Kader / Tenaga Kesehatan: dashboard wilayah, daftar risiko, kunjungan.
import { db } from './db.js';
import { esc, icon, fmtDate, ageLabel, toDateStr, addDays, toCSV, download, uid, nowISO, daysBetween } from './util.js';
import { toast, sheet, avatar, levelTag, bindSeg, recordForm, readRecordForm } from './ui.js';
import { route, page, go } from './core.js';
import { RECORD_TYPES, summarize } from './content.js';
import { dueRow } from './views-home.js';
import { call, hasServer } from './api.js';
const R = window.TemaniiRules;

let cache = null; // { at, demo, rows:[{member, family, records, screenings}] }

async function load(force) {
  const s = db.get();
  if (cache && !force && Date.now() - cache.at < 120000) return cache;
  if (hasServer() && s.session.mode === 'server') {
    const res = await call('nakes.dashboard', {});
    const recBy = group(res.records, 'member_id'), scrBy = group(res.screenings, 'member_id'); const fam = Object.fromEntries(res.families.map((f) => [f.id, f]));
    cache = { at: Date.now(), demo: false, scope: res.scope, rows: res.members.map((m) => ({ member: m, family: fam[m.user_id] || {}, records: recBy[m.id] || [], screenings: scrBy[m.id] || [] })) };
  } else cache = { at: Date.now(), demo: true, scope: s.session.user.desa || s.session.user.kecamatan || 'Wilayah contoh', rows: demoRows() };
  cache.rows.forEach((r) => { r.flags = R.flagsFor(r.member, r.records, r.screenings); r.stage = R.stageOf(r.member); r.level = r.flags[0]?.level || 'hijau'; r.due = R.dueItems(r.member, r.records); });
  return cache;
}
const group = (arr = [], k) => arr.reduce((a, x) => ((a[x[k]] = a[x[k]] || []).push(x), a), {});

const FILTERS = [['semua', 'Semua'], ['merah', 'Risiko tinggi'], ['kuning', 'Perlu dipantau'], ['hamil', 'Ibu hamil'], ['nifas', 'Nifas'], ['anak', 'Bayi & balita'], ['lansia', 'Lansia'], ['telat', 'Jadwal terlambat']];

route('/nakes', async (_, q) => {
  const u = db.get().session.user;
  if (!['nakes', 'kader', 'admin'].includes(u.role)) return go('#/');
  page(`<div class="empty"><div class="typing"><span></span><span></span><span></span></div><p>Memuat data wilayah…</p></div>`, { title: 'Dashboard wilayah' });
  let d;
  try { d = await load(q.r === '1'); } catch (e) {
    return page(`<div class="notice danger">${icon('circle-alert')}<div>${esc(e.message)}${e.code === 'PENDING' ? '' : '<br>Periksa koneksi lalu coba lagi.'}</div></div><button class="btn block" style="margin-top:12px" onclick="location.hash='#/nakes?r=1'">Coba lagi</button>`, { title: 'Dashboard wilayah' });
  }
  const f = q.f || 'semua'; const term = (q.q || '').toLowerCase();
  const rows = d.rows.filter((r) => {
    if (term && !(`${r.member.name} ${r.family.name || ''} ${r.family.desa || ''}`.toLowerCase().includes(term))) return false;
    if (f === 'merah' || f === 'kuning') return r.level === f;
    if (f === 'hamil' || f === 'nifas' || f === 'lansia') return r.stage === f;
    if (f === 'anak') return r.stage === 'bayi' || r.stage === 'balita';
    if (f === 'telat') return r.due.some((x) => x.late);
    return true;
  }).sort((a, b) => rank(a.level) - rank(b.level) || a.member.name.localeCompare(b.member.name));
  const cnt = (fn) => d.rows.filter(fn).length;
  const hamil = d.rows.filter((r) => r.stage === 'hamil');
  const balita = d.rows.filter((r) => r.stage === 'bayi' || r.stage === 'balita');
  const month = toDateStr(new Date()).slice(0, 7);
  const ditimbang = balita.filter((r) => r.records.some((x) => x.type === 'berat' && x.date.startsWith(month))).length;
  const ancOk = hamil.filter((r) => r.records.some((x) => x.type === 'kunjungan' && daysBetween(x.date, new Date()) <= 35)).length;
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

  const v = page(`
    ${d.demo ? `<div class="notice warn" style="margin-bottom:12px">${icon('info')}<div><b>Data contoh.</b> Tampilan ini memakai data fiktif agar alur kerja kader/bidan bisa dicoba. Data warga asli muncul setelah aplikasi tersambung ke server dan warga mengizinkan berbagi data.</div></div>` : ''}
    ${u.status === 'menunggu' ? `<div class="notice warn" style="margin-bottom:12px">${icon('clock')}<div>Akun Anda menunggu verifikasi admin puskesmas/Dinkes.</div></div>` : ''}
    <div class="row between" style="margin-bottom:12px"><div><div class="small muted">Wilayah kerja</div><h2>${esc(d.scope || '-')}</h2></div><button class="btn sm line" id="csv">${icon('download', 'sm')} CSV</button></div>
    <div class="grid3">
      <div class="kpi"><div class="v">${new Set(d.rows.map((r) => r.member.user_id)).size}</div><div class="l">Keluarga</div></div>
      <div class="kpi red"><div class="v">${cnt((r) => r.level === 'merah')}</div><div class="l">Risiko tinggi</div></div>
      <div class="kpi amber"><div class="v">${cnt((r) => r.level === 'kuning')}</div><div class="l">Perlu dipantau</div></div>
      <div class="kpi"><div class="v">${hamil.length}</div><div class="l">Ibu hamil</div></div>
      <div class="kpi"><div class="v">${balita.length}</div><div class="l">Bayi & balita</div></div>
      <div class="kpi"><div class="v">${cnt((r) => r.stage === 'lansia')}</div><div class="l">Lansia</div></div>
    </div>
    <div class="card flat" style="margin-top:10px"><div class="small b" style="margin-bottom:8px">Cakupan bulan ini</div>
      ${bar('Balita ditimbang', ditimbang, balita.length, pct(ditimbang, balita.length))}
      ${bar('Ibu hamil periksa ≤ 35 hari terakhir', ancOk, hamil.length, pct(ancOk, hamil.length))}
    </div>
    <div class="field" style="margin-top:14px"><label class="sr-only" for="sq">Cari</label><input class="input" id="sq" placeholder="Cari nama warga atau desa…" value="${esc(q.q || '')}"></div>
    <div class="chips" style="margin-top:10px">${FILTERS.map(([k, l]) => `<button class="chip ${k === f ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
    <div class="list" style="margin-top:8px">${rows.length ? rows.map((r) => `<a class="li" href="#/nakes/m/${r.member.id}"><span class="risk-dot ${r.level}" aria-label="${r.level}"></span><div class="grow"><div class="t">${esc(r.member.name)} <span class="tiny muted">· ${esc(R.stage(r.stage).label)}${r.member.dob ? `, ${ageLabel(r.member.dob)}` : ''}</span></div><div class="s">${esc(r.flags[0]?.reason || (r.due[0] ? `${r.due[0].title} · ${fmtDate(r.due[0].date)}` : 'Tidak ada catatan risiko'))}</div><div class="tiny muted">${esc(r.family.name ? `KK ${r.family.name}` : '')}${r.family.desa ? ` · ${esc(r.family.desa)}` : ''}</div></div>${icon('chevron-right', 'chev')}</a>`).join('') : `<div class="empty">${icon('search')}<p>Tidak ada warga yang cocok.</p></div>`}</div>
    <p class="tiny muted" style="margin-top:10px">Setiap pembukaan data warga dicatat dalam log audit sesuai prinsip pelindungan data pribadi.</p>
  `, { title: 'Dashboard wilayah', right: `<button class="iconbtn" id="rf" aria-label="Muat ulang">${icon('refresh-cw')}</button>` });
  const nav = (p) => go(`#/nakes?${new URLSearchParams({ f, q: q.q || '', ...p })}`);
  v.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => nav({ f: b.dataset.f }));
  let t; v.querySelector('#sq').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { nav({ q: e.target.value }); setTimeout(() => { const i = document.querySelector('#sq'); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); }); }, 350); };
  document.querySelector('#rf').onclick = () => go('#/nakes?r=1');
  v.querySelector('#csv').onclick = () => download(`temanii-wilayah-${toDateStr(new Date())}.csv`, toCSV(rows.map((r) => ({ nama: r.member.name, fase: R.stage(r.stage).label, usia: r.member.dob ? ageLabel(r.member.dob) : '', kepala_keluarga: r.family.name || '', desa: r.family.desa || '', hp: r.family.phone || '', status: r.level, alasan: r.flags.map((x) => x.reason).join('; '), jadwal_berikut: r.due[0] ? `${r.due[0].title} ${r.due[0].date}` : '' }))), 'text/csv');
});
const rank = (l) => ({ merah: 0, kuning: 1, hijau: 2 }[l] ?? 3);
const bar = (l, a, b, p) => `<div style="margin-bottom:8px"><div class="row between small"><span>${l}</span><b>${a}/${b} · ${p}%</b></div><div style="height:8px;border-radius:9px;background:var(--line);overflow:hidden;margin-top:4px"><i style="display:block;height:100%;width:${p}%;background:${p >= 80 ? 'var(--ok)' : p >= 50 ? '#E59A00' : 'var(--danger)'}"></i></div></div>`;

route('/nakes/m/:id', async ({ id }) => {
  const d = await load();
  const r = d.rows.find((x) => x.member.id === id); if (!r) return go('#/nakes');
  const m = r.member; const S = R.stage(r.stage);
  if (!d.demo) call('nakes.audit', { memberId: id, action: 'view' }).catch(() => {});
  const recs = r.records.slice().sort((a, b) => b.date.localeCompare(a.date));
  const v = page(`
    <div class="row" style="margin-bottom:12px"><span class="mchip" style="border:0;padding:0;background:none">${avatar(m, 50)}</span><div class="grow"><h1 style="font-size:21px">${esc(m.name)}</h1><div class="small"><b style="color:${S.color}">${esc(S.long)}</b>${m.dob ? ` · ${ageLabel(m.dob)}` : ''}</div><div class="tiny muted">${esc(r.family.name ? `KK ${r.family.name}` : '')} ${r.family.desa ? `· ${esc(r.family.desa)}` : ''}</div></div></div>
    <div class="grid3">
      ${r.family.phone ? `<a class="btn line sm" href="https://wa.me/${r.family.phone.replace(/^0/, '62')}" target="_blank" rel="noopener">${icon('phone', 'sm')} WhatsApp</a>` : '<span></span>'}
      <button class="btn ghost sm" id="sum">${icon('sparkles', 'sm')} Ringkasan AI</button>
      <button class="btn sm" id="visit">${icon('plus', 'sm')} Kunjungan</button>
    </div>
    <div id="sumBox"></div>
    ${r.stage === 'hamil' ? `<div class="card flat small" style="margin-top:12px"><b>Kehamilan:</b> ${R.pregnancy(m.hpht).week} minggu · HPL ${fmtDate(R.pregnancy(m.hpht).edd)}</div>` : ''}
    <div class="sec-h"><h2>Peringatan</h2></div>
    ${r.flags.length ? `<div class="stack">${r.flags.map((x) => `<div class="notice ${x.level === 'merah' ? 'danger' : 'warn'}">${icon('triangle-alert')}<div><b>${esc(x.reason)}</b><div class="tiny">${fmtDate(x.date)} · dari ${esc(x.source)}</div></div></div>`).join('')}</div>` : `<div class="notice ok">${icon('circle-check')}<div>Tidak ada peringatan aktif.</div></div>`}
    <div class="sec-h"><h2>Jadwal</h2></div>
    ${r.due.length ? `<div class="list">${r.due.slice(0, 6).map(dueRow).join('')}</div>` : '<p class="muted small">Tidak ada jadwal.</p>'}
    <div class="sec-h"><h2>Riwayat catatan</h2><span class="small muted">${recs.length}</span></div>
    ${recs.length ? `<div class="list">${recs.slice(0, 30).map((x) => { const c = R.classify(x.type, x.values, m); return `<div class="li"><div class="badge-ic">${icon(RECORD_TYPES[x.type]?.icon || 'file-text')}</div><div class="grow"><div class="t">${esc(summarize(x.type, x.values))}</div><div class="s">${esc(RECORD_TYPES[x.type]?.label || x.type)} · ${fmtDate(x.date)}${x.source === 'nakes' ? ' · petugas' : ''}</div></div>${c && c.level !== 'hijau' ? levelTag(c) : ''}</div>`; }).join('')}</div>` : '<p class="muted small">Belum ada catatan.</p>'}
  `, { title: 'Data warga', back: '#/nakes' });

  v.querySelector('#visit').onclick = () => visitSheet(r, d.demo, () => go(`#/nakes/m/${id}`));
  v.querySelector('#sum').onclick = async (e) => {
    const box = v.querySelector('#sumBox'); e.target.disabled = true;
    box.innerHTML = `<div class="card tint small" style="margin-top:12px">Menyusun ringkasan…</div>`;
    let text;
    if (!d.demo) { try { text = (await call('ai.summary', { memberId: id }, { timeout: 45000 })).text; } catch (x) { text = localSummary(r) + `\n\n(AI tidak tersedia: ${x.message})`; } } else text = localSummary(r);
    box.innerHTML = `<div class="card tint small" style="margin-top:12px;white-space:pre-wrap"><b>${icon('sparkles', 'sm')} Ringkasan untuk petugas</b>\n${esc(text)}</div>`;
  };
});

function localSummary(r) {
  const m = r.member; const lines = [];
  lines.push(`${m.name}, ${R.stage(r.stage).long}${m.dob ? `, usia ${ageLabel(m.dob)}` : ''}.`);
  if (r.stage === 'hamil') { const p = R.pregnancy(m.hpht); lines.push(`Usia kehamilan ${p.week} minggu, HPL ${fmtDate(p.edd)}.`); }
  ['td', 'berat', 'hb', 'lila', 'gula'].forEach((t) => { const x = R.latest(r.records, t); if (x) lines.push(`• ${RECORD_TYPES[t].label}: ${summarize(t, x.values)} (${fmtDate(x.date)})`); });
  if (r.flags.length) lines.push(`Prioritas: ${r.flags.map((f) => f.reason).join('; ')}.`);
  const late = r.due.filter((x) => x.late); if (late.length) lines.push(`Tindak lanjut: ${late.map((x) => x.title).join(', ')}.`);
  if (!r.flags.length && !late.length) lines.push('Tidak ada masalah menonjol. Lanjutkan pemantauan rutin.');
  return lines.join('\n');
}

function visitSheet(r, demo, done) {
  const m = r.member; const st = r.stage;
  const types = Object.entries(RECORD_TYPES).filter(([, d]) => d.stages.includes(st));
  sheet(`<h2>Catat kunjungan</h2><p class="muted small" style="margin-bottom:12px">${esc(m.name)} · hasil langsung masuk ke rekam kesehatan warga.</p>
    <div class="field"><label for="vt">Jenis catatan</label><select class="input" id="vt">${types.map(([k, d]) => `<option value="${k}">${esc(d.label)}</option>`).join('')}</select></div>
    <div id="vf" style="margin-top:12px"></div>`, {
    onMount(el, close) {
      const render = () => {
        const t = el.querySelector('#vt').value; const def = RECORD_TYPES[t];
        el.querySelector('#vf').innerHTML = recordForm(t, def, null); bindSeg(el.querySelector('#vf'));
        el.querySelector('#recForm').onsubmit = async (e) => {
          e.preventDefault();
          const { values, date, errs } = readRecordForm(e.target, def);
          if (errs.length) { const b = el.querySelector('#formErr'); b.hidden = false; b.textContent = errs.join(' '); return; }
          const rec = { id: uid('r'), member_id: m.id, user_id: m.user_id, type: t, date, values, source: 'nakes', created_by: db.get().session.user.id, created_at: nowISO(), updated_at: nowISO() };
          try {
            if (!demo) await call('nakes.addRecord', { record: rec });
            r.records.push(rec); r.flags = R.flagsFor(m, r.records, r.screenings); r.level = r.flags[0]?.level || 'hijau'; r.due = R.dueItems(m, r.records);
            close(); toast(demo ? 'Tersimpan (data contoh)' : 'Tersimpan ke rekam kesehatan warga'); done();
          } catch (x) { const b = el.querySelector('#formErr'); b.hidden = false; b.textContent = x.message; }
        };
      };
      el.querySelector('#vt').onchange = render; render();
    },
  });
}

// ---------- data contoh (fiktif) ----------
function demoRows() {
  const T = new Date(); const D = (n) => toDateStr(addDays(T, n));
  const fam = (id, name, desa, phone) => ({ id, name, desa, phone });
  const F = [fam('f1', 'Budi Santoso', 'Sukamaju', '081200000001'), fam('f2', 'Ahmad Fauzi', 'Sukamaju', '081200000002'), fam('f3', 'Made Wirawan', 'Mekarsari', '081200000003'), fam('f4', 'Yohanes Lapu', 'Mekarsari', '081200000004'), fam('f5', 'Siti Rahma', 'Sukamaju', '081200000005'), fam('f6', 'Hendra Gunawan', 'Tanjung', '081200000006'), fam('f7', 'La Ode Rusli', 'Tanjung', '081200000007')];
  const rec = (mid, type, date, values, source = 'mandiri') => ({ id: uid('d'), member_id: mid, type, date, values, source });
  const rows = [];
  const add = (f, m, records = [], screenings = []) => rows.push({ member: { ...m, user_id: f.id }, family: f, records, screenings });
  add(F[0], { id: 'd1', name: 'Rina Wulandari', sex: 'P', dob: '1996-03-12', hpht: D(-34 * 7) }, [rec('d1', 'td', D(-2), { sys: 146, dia: 94 }), rec('d1', 'kunjungan', D(-30), { code: 'K3' }), rec('d1', 'kunjungan', D(-120), { code: 'K1' }), rec('d1', 'kunjungan', D(-95), { code: 'K2' }), rec('d1', 'hb', D(-30), { value: 10.4 })]);
  add(F[0], { id: 'd2', name: 'Dimas Santoso', sex: 'L', dob: D(-2 * 365 - 40) }, [rec('d2', 'berat', D(-62), { value: 11.2 }), rec('d2', 'berat', D(-32), { value: 11.1 }), rec('d2', 'berat', D(-3), { value: 11.0 })]);
  add(F[1], { id: 'd3', name: 'Nur Aisyah', sex: 'P', dob: '1999-08-02', delivered_at: D(-5) }, [rec('d3', 'td', D(-1), { sys: 118, dia: 76 })], [{ type: 'jiwa', title: 'Cek kesehatan jiwa singkat', level: 'kuning', label: 'Indikasi gejala depresi', created_at: new Date(+T - 864e5).toISOString() }]);
  add(F[1], { id: 'd4', name: 'Bayi Ny. Aisyah', sex: 'P', dob: D(-5) }, [rec('d4', 'imunisasi', D(-5), { code: 'HB0' }, 'nakes'), rec('d4', 'berat', D(-5), { value: 3.1 }, 'nakes')]);
  add(F[2], { id: 'd5', name: 'Kadek Ayu', sex: 'P', dob: '2001-01-20', hpht: D(-9 * 7) }, [rec('d5', 'lila', D(-10), { value: 22.5 }, 'nakes')]);
  add(F[2], { id: 'd6', name: 'Nyoman Sari', sex: 'P', dob: '1958-05-17' }, [rec('d6', 'td', D(-40), { sys: 168, dia: 98 }), rec('d6', 'gula', D(-40), { value: 212, kind: 'sewaktu' })]);
  add(F[3], { id: 'd7', name: 'Maria Lapu', sex: 'P', dob: '1994-11-30', hpht: D(-30 * 7) }, [rec('d7', 'gerakjanin', D(0), { count: 6 }), rec('d7', 'kunjungan', D(-20), { code: 'K4' }), rec('d7', 'kunjungan', D(-150), { code: 'K1' }), rec('d7', 'kunjungan', D(-125), { code: 'K2' }), rec('d7', 'kunjungan', D(-80), { code: 'K3' })]);
  add(F[3], { id: 'd8', name: 'Kristo Lapu', sex: 'L', dob: D(-140) }, [rec('d8', 'imunisasi', D(-140), { code: 'HB0' }), rec('d8', 'imunisasi', D(-115), { code: 'BCG' }), rec('d8', 'imunisasi', D(-115), { code: 'OPV1' }), rec('d8', 'berat', D(-10), { value: 6.4 }, 'nakes')]);
  add(F[4], { id: 'd9', name: 'Siti Rahma', sex: 'P', dob: '1990-02-14', promil: true }, [rec('d9', 'haid', D(-12), { days: 5, flow: 'sedang' })]);
  add(F[4], { id: 'd10', name: 'Haji Umar', sex: 'L', dob: '1950-07-07' }, [rec('d10', 'td', D(-15), { sys: 132, dia: 84 }, 'nakes')], [{ type: 'jatuh', title: 'Risiko jatuh lansia', level: 'kuning', label: 'Berisiko jatuh', created_at: new Date(+T - 3 * 864e5).toISOString() }]);
  add(F[5], { id: 'd11', name: 'Putri Gunawan', sex: 'P', dob: D(-14 * 365) }, [rec('d11', 'hb', D(-20), { value: 10.9 }, 'nakes')]);
  add(F[5], { id: 'd12', name: 'Hendra Gunawan', sex: 'L', dob: '1985-04-04' }, [rec('d12', 'td', D(-200), { sys: 124, dia: 80 })]);
  add(F[6], { id: 'd13', name: 'Wa Ode Sitti', sex: 'P', dob: '1997-09-09', hpht: D(-20 * 7) }, [rec('d13', 'kunjungan', D(-10), { code: 'K3' }), rec('d13', 'kunjungan', D(-100), { code: 'K1' }), rec('d13', 'kunjungan', D(-70), { code: 'K2' }), rec('d13', 'td', D(-10), { sys: 112, dia: 72 }), rec('d13', 'hb', D(-10), { value: 11.8 })]);
  add(F[6], { id: 'd14', name: 'La Ode Fajar', sex: 'L', dob: D(-3 * 365 - 100) }, [rec('d14', 'berat', D(-60), { value: 13.0 }), rec('d14', 'berat', D(-28), { value: 13.4 })]);
  return rows;
}
