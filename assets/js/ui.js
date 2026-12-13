// Komponen UI kecil: toast, sheet, grafik SVG, avatar, form catatan.
import { esc, icon, initials, todayStr, fmtShort, num } from './util.js';
const R = window.TemaniiRules;

export function toast(msg, ms = 2600) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const el = document.createElement('div');
  el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
  document.body.appendChild(el); setTimeout(() => el.remove(), ms);
}

export function sheet(html, { onMount, onClose, label = 'Dialog' } = {}) {
  const scrim = document.createElement('div');
  scrim.className = 'scrim';
  scrim.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="grab"></div>${html}</div>`;
  let closed = false;
  const close = () => { if (closed) return; closed = true; scrim.remove(); document.removeEventListener('keydown', onKey); window.removeEventListener('hashchange', close); onClose?.(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  window.addEventListener('hashchange', close);
  scrim.addEventListener('click', (e) => { if (e.target === scrim || e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(scrim);
  const first = scrim.querySelector('input,select,textarea,button:not([data-close])');
  setTimeout(() => first?.focus({ preventScroll: true }), 50);
  onMount?.(scrim.querySelector('.sheet'), close);
  return close;
}

export function confirmSheet(title, text, okLabel = 'Ya, lanjutkan', danger = false) {
  return new Promise((resolve) => {
    let ok = false;
    sheet(`<h2>${esc(title)}</h2><p class="muted" style="margin:6px 0 18px">${esc(text)}</p>
      <div class="grid2"><button class="btn line" data-close>Batal</button><button class="btn ${danger ? 'danger' : ''}" id="ok">${esc(okLabel)}</button></div>`, {
      onMount: (el, close) => { el.querySelector('#ok').onclick = () => { ok = true; close(); }; },
      onClose: () => resolve(ok),
    });
  });
}

export const stageColor = (id) => R.stage(id).color;
export function avatar(m, size = 32) {
  const st = R.stageOf(m);
  return `<span class="av" style="background:${stageColor(st)};width:${size}px;height:${size}px">${esc(initials(m.name))}</span>`;
}

// Grafik garis sederhana (tanpa library) — points: [{x:date, ys:[..]}]
export function lineChart(points, { height = 160, colors = ['#5B2BE0', '#EC4F8C'], unit = '', band = null } = {}) {
  if (!points.length) return '';
  const W = 320, H = height, P = { l: 34, r: 10, t: 12, b: 22 };
  const xs = points.map((p) => +new Date(p.x));
  const all = points.flatMap((p) => p.ys).filter((v) => !isNaN(v));
  let min = Math.min(...all), max = Math.max(...all);
  if (band) { min = Math.min(min, band[0]); max = Math.max(max, band[1]); }
  if (min === max) { min -= 1; max += 1; }
  const pad = (max - min) * 0.12; min -= pad; max += pad;
  const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1;
  const sx = (x) => P.l + (x1 === x0 ? (W - P.l - P.r) / 2 : ((x - x0) / (x1 - x0)) * (W - P.l - P.r));
  const sy = (y) => P.t + (1 - (y - min) / (max - min)) * (H - P.t - P.b);
  const ticks = 4; let grid = '';
  for (let i = 0; i <= ticks; i++) {
    const v = min + ((max - min) * i) / ticks, y = sy(v);
    grid += `<line x1="${P.l}" x2="${W - P.r}" y1="${y}" y2="${y}" stroke="#ECE8F6"/><text x="${P.l - 6}" y="${y + 3}" text-anchor="end">${Math.round(v * 10) / 10}</text>`;
  }
  const bandRect = band ? `<rect x="${P.l}" width="${W - P.l - P.r}" y="${sy(band[1])}" height="${sy(band[0]) - sy(band[1])}" fill="#E3F5EF" opacity=".8"/>` : '';
  const nSeries = Math.max(...points.map((p) => p.ys.length));
  let lines = '';
  for (let s = 0; s < nSeries; s++) {
    const pts = points.map((p, i) => [sx(xs[i]), sy(p.ys[s])]).filter((p) => !isNaN(p[1]));
    lines += `<polyline fill="none" stroke="${colors[s % colors.length]}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${pts.map((p) => p.join(',')).join(' ')}"/>`;
    lines += pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#fff" stroke="${colors[s % colors.length]}" stroke-width="2"/>`).join('');
  }
  const lab = [points[0], points[points.length - 1]].filter((v, i, a) => a.indexOf(v) === i)
    .map((p, i, a) => `<text x="${sx(+new Date(p.x))}" y="${H - 6}" text-anchor="${a.length === 1 ? 'middle' : i ? 'end' : 'start'}">${fmtShort(p.x)}</text>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik ${esc(unit)}">${bandRect}${grid}${lines}${lab}</svg>`;
}

// ---------- Form catatan (dibangun dari RECORD_TYPES) ----------
export function recordForm(type, def, existing) {
  const v = existing?.values || {};
  const fields = def.fields.map((f) => {
    const val = v[f.k] ?? '';
    if (f.type === 'number') return `<div class="field"><label for="f_${f.k}">${esc(f.label)}</label><div class="unit-in"><input class="input" id="f_${f.k}" name="${f.k}" type="number" inputmode="decimal" step="${f.step || 1}" min="${f.min ?? ''}" max="${f.max ?? ''}" value="${esc(val)}" ${f.optional ? '' : 'required'}><span>${esc(f.unit || '')}</span></div></div>`;
    if (f.type === 'text') return `<div class="field"><label for="f_${f.k}">${esc(f.label)}</label><input class="input" id="f_${f.k}" name="${f.k}" value="${esc(val)}" ${f.optional ? '' : 'required'}></div>`;
    if (f.type === 'textarea') return `<div class="field"><label for="f_${f.k}">${esc(f.label)}</label><textarea class="input" id="f_${f.k}" name="${f.k}" ${f.optional ? '' : 'required'}>${esc(val)}</textarea></div>`;
    if (f.type === 'select') return `<div class="field"><label for="f_${f.k}">${esc(f.label)}</label><select class="input" id="f_${f.k}" name="${f.k}" required>${f.options.map((o) => `<option value="${esc(o[0])}" ${String(o[0]) === String(val) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></div>`;
    if (f.type === 'seg' || f.type === 'scale') {
      const cur = val || (f.type === 'seg' ? f.options[0][0] : '');
      return `<div class="field"><span class="lbl">${esc(f.label)}</span><input type="hidden" name="${f.k}" value="${esc(cur)}">
        <div class="${f.type === 'scale' ? 'opts' : 'seg'}" data-seg="${f.k}">${f.options.map((o) => `<button type="button" data-v="${esc(o[0])}" class="${String(o[0]) === String(cur) ? 'on' : ''}">${esc(o[1])}</button>`).join('')}</div></div>`;
    }
    return '';
  }).join('');
  return `<form id="recForm" class="stack" novalidate>
    ${fields}
    <div class="field"><label for="f_date">${type === 'haid' ? 'Hari pertama haid' : 'Tanggal'}</label><input class="input" type="date" id="f_date" name="date" max="${todayStr()}" value="${esc(existing?.date || todayStr())}" required></div>
    ${def.hint ? `<p class="hint">${esc(def.hint)}</p>` : ''}
    <div id="formErr" class="notice danger" hidden></div>
    <button class="btn block" type="submit">${icon('check')} Simpan catatan</button>
  </form>`;
}
export function bindSeg(root) {
  root.querySelectorAll('[data-seg]').forEach((g) => g.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v]'); if (!b) return;
    g.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    root.querySelector(`input[name="${g.dataset.seg}"]`).value = b.dataset.v;
  }));
}
export function readRecordForm(form, def) {
  const fd = new FormData(form); const values = {}; const errs = [];
  for (const f of def.fields) {
    let v = (fd.get(f.k) ?? '').toString().trim();
    if (!v && !f.optional) { errs.push(`${f.label} wajib diisi.`); continue; }
    if (!v) continue;
    if (f.type === 'number' || f.type === 'scale') {
      const n = num(v); if (n === null) { errs.push(`${f.label} harus berupa angka.`); continue; }
      if ((f.min != null && n < f.min) || (f.max != null && n > f.max)) { errs.push(`${f.label} di luar rentang wajar (${f.min}–${f.max} ${f.unit || ''}).`); continue; }
      v = n;
    }
    values[f.k] = v;
  }
  const date = fd.get('date');
  if (!date) errs.push('Tanggal wajib diisi.'); else if (date > todayStr()) errs.push('Tanggal tidak boleh di masa depan.');
  return { values, date, errs };
}

export function levelTag(c) {
  if (!c) return '';
  const cls = c.level === 'merah' ? 'danger' : c.level === 'kuning' ? 'warn' : 'ok';
  const ic = c.level === 'merah' ? 'octagon-alert' : c.level === 'kuning' ? 'triangle-alert' : 'circle-check';
  return `<span class="tag ${cls}">${icon(ic)}${esc(c.label)}</span>`;
}

export function riskIcon(level) {
  const ic = level === 'merah' ? 'octagon-alert' : level === 'kuning' ? 'triangle-alert' : 'circle-check';
  const lb = level === 'merah' ? 'Risiko tinggi' : level === 'kuning' ? 'Perlu dipantau' : 'Aman';
  return `<span class="risk ${level}" role="img" aria-label="${lb}" title="${lb}">${icon(ic)}</span>`;
}

// Tombol dengan status memuat: await withBusy(btn, async () => {...}, 'Memproses…')
export async function withBusy(btn, fn, label = 'Memproses…') {
  if (!btn) return fn();
  const html = btn.innerHTML; btn.classList.add('loading'); btn.disabled = true;
  btn.innerHTML = `<span class="spin" aria-hidden="true"></span>${esc(label)}`;
  try { return await fn(); } finally { if (document.contains(btn)) { btn.innerHTML = html; btn.disabled = false; btn.classList.remove('loading'); } }
}
