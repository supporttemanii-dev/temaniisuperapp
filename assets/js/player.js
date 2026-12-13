// Pemutar modul belajar native: setiap layar dirender dengan komponen Temanii.
import { db } from './db.js';
import { esc, icon } from './util.js';
import { loadModule, courses } from './store.js';
import { route, go } from './core.js';
import { speak, stopSpeak, isSpeaking, readableText, ttsSupported, haptic } from './a11y.js';
import { award, confetti, rewardToast, checkBadges } from './gamify.js';
import { startTour } from './tour.js';
const R = window.TemaniiRules;

const TYPE_LABEL = { hook: 'Pembuka', goals: 'Tujuan belajar', cards: 'Kartu belajar', explore: 'Jelajahi', text: 'Bacaan', flip: 'Kartu balik', sort: 'Latihan', myth: 'Mitos atau fakta', stories: 'Kisah nyata', decision: 'Panduan keputusan', quiz: 'Kuis', reflect: 'Refleksi', summary: 'Selesai' };

route('/modul/:id', async ({ id }, q) => {
  const cs = courses({ all: true });
  const course = cs.find((c) => c.id === q.c) || cs.find((c) => c.modules.some((m) => m.id === id));
  const color = R.stage(course?.stage || 'hamil').color;
  document.querySelector('.player')?.remove();
  const el = document.createElement('div');
  el.className = 'player'; el.style.setProperty('--c', color);
  el.innerHTML = `<div class="empty" style="margin:auto"><div class="typing"><span></span><span></span><span></span></div><p>Membuka modul…</p></div>`;
  document.body.appendChild(el);
  document.body.style.overflow = 'hidden';
  let mod;
  try { mod = await loadModule(id); } catch (e) {
    el.innerHTML = `<div class="view" style="margin:auto;text-align:center"><p class="b">${esc(e.message)}</p><button class="btn" style="margin-top:14px" id="x">Kembali</button></div>`;
    el.querySelector('#x').onclick = () => close(); return;
  }
  const screens = mod.screens || [];
  const prog = db.moduleProgress(id);
  let i = Math.min(Math.max(0, (+q.s || prog?.last || 1) - 1), screens.length - 1);
  if (prog?.done && !q.s) i = 0;
  const idx = course ? course.modules.findIndex((m) => m.id === id) : -1;
  const next = idx >= 0 ? course.modules[idx + 1] : null;

  el.innerHTML = `
    <header>
      <button class="iconbtn" id="px" aria-label="Tutup modul">${icon('x')}</button>
      <div class="t"><b>${esc(mod.title)}</b><span id="pStep"></span></div>
      ${ttsSupported() ? `<button class="iconbtn" id="pListen" aria-label="Dengarkan layar ini" aria-pressed="false">${icon('volume-2')}</button>` : ''}
      <button class="iconbtn" id="pHelp" aria-label="Petunjuk">${icon('circle-help')}</button>
    </header>
    <div class="segbar" aria-hidden="true">${screens.map(() => '<i></i>').join('')}</div>
    <main class="stage" id="stage" tabindex="-1"></main>
    <footer><button class="btn line" id="pPrev" aria-label="Layar sebelumnya">${icon('chevron-left')}</button><button class="btn" id="pNext">Lanjut</button></footer>`;
  const stage = el.querySelector('#stage');
  const segs = [...el.querySelectorAll('.segbar i')];

  function close() { stopSpeak(); el.remove(); document.body.style.overflow = ''; window.removeEventListener('hashchange', onHash); document.removeEventListener('keydown', onKey); }
  const onHash = () => { if (!location.hash.startsWith('#/modul/')) close(); };
  window.addEventListener('hashchange', onHash);
  const onKey = (e) => { if (e.target.closest('input,textarea')) return; if (e.key === 'ArrowRight') move(1); if (e.key === 'ArrowLeft') move(-1); if (e.key === 'Escape') el.querySelector('#px').click(); };
  document.addEventListener('keydown', onKey);
  el.querySelector('#px').onclick = () => { close(); go(course ? `#/kursus/${course.id}` : '#/belajar'); };
  el.querySelector('#pHelp').onclick = () => startTour('modul', { force: true });
  const lb = el.querySelector('#pListen');
  lb?.addEventListener('click', () => {
    if (isSpeaking()) { stopSpeak(); lb.setAttribute('aria-pressed', 'false'); return; }
    lb.setAttribute('aria-pressed', 'true'); speak(readableText(stage), { onEnd: () => lb.setAttribute('aria-pressed', 'false') });
  });
  el.querySelector('#pPrev').onclick = () => move(-1);
  el.querySelector('#pNext').onclick = () => {
    if (i === screens.length - 1) { close(); go(next ? `#/modul/${next.id}?c=${course.id}` : course ? `#/kursus/${course.id}` : '#/belajar'); return; }
    move(1);
  };
  // geser untuk pindah layar
  let sx = 0, sy = 0;
  stage.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 50 && !e.target.closest('.lcards,.hscroll,.pool')) move(dx < 0 ? 1 : -1);
  });

  function move(d) { const n = i + d; if (n < 0 || n >= screens.length) return; i = n; render(d < 0); }
  function render(back = false) {
    stopSpeak(); lb?.setAttribute('aria-pressed', 'false');
    const s = screens[i];
    segs.forEach((g, k) => g.classList.toggle('on', k <= i));
    el.querySelector('#pStep').textContent = `${TYPE_LABEL[s.t] || 'Layar'} · ${i + 1} dari ${screens.length}`;
    el.querySelector('#pPrev').disabled = i === 0;
    el.querySelector('#pNext').textContent = i === screens.length - 1 ? (next ? 'Modul berikutnya' : 'Selesai') : s.t === 'hook' ? 'Mulai belajar' : 'Lanjut';
    stage.innerHTML = `<section class="slide ${back ? 'back' : ''}" aria-label="${esc(s.title || TYPE_LABEL[s.t])}">${(RENDER[s.t] || RENDER.text)(s, ctx)}</section>`;
    stage.scrollTop = 0; stage.focus({ preventScroll: true });
    const slide = stage.firstElementChild;
    (BIND[s.t] || (() => {}))(slide, s, ctx);
    const r = db.setModuleProgress(id, i + 1, screens.length);
    if (r.justDone) { award('module'); setTimeout(() => rewardToast('Modul selesai! +20 poin', 'party-popper'), 400); }
    if (s.t === 'summary') confetti(slide);
    if (db.get().prefs.ttsAuto && ttsSupported()) setTimeout(() => lb?.click(), 300);
  }
  const ctx = { id, mod, color, course, next, screens };
  render();
  setTimeout(() => startTour('modul'), 700);
});

// ---------- helpers ----------
const head = (s, fallback) => `${s.chip ? `<span class="chipline">${esc(s.chip)}</span>` : ''}<h2 class="st">${esc(s.title || fallback || '')}</h2>${s.sub ? `<p class="ss">${esc(s.sub)}</p>` : '<div style="height:14px"></div>'}`;
const rich = (t) => esc(t).replace(/&lt;(\/?)(strong|em)&gt;/g, '<$1$2>').replace(/\n/g, '<br>');
const notes = (s) => (s.notes || []).map((n) => `<div class="notice ${n.tone === 'ok' ? 'ok' : n.tone === 'warn' ? 'warn' : 'info'}" style="margin-top:14px">${icon(n.tone === 'warn' ? 'triangle-alert' : n.tone === 'ok' ? 'shield-check' : 'info')}<div>${rich(n.text)}</div></div>`).join('');
const blocks = (bs) => {
  let out = '', tags = [];
  const flush = () => { if (tags.length) { out += `<div class="row wrap" style="gap:6px;margin:6px 0">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>`; tags = []; } };
  bs.forEach((b) => {
    if (b.k === 'tag') { tags.push(b.text); return; }
    flush();
    if (b.k === 'label') out += `<div class="blk-label">${esc(b.text)}</div>`;
    else if (b.k === 'h') out += `<div class="blk-h">${esc(b.text)}</div>`;
    else if (b.k === 'step') out += `<div class="blk-step"><b>${b.n}</b><p>${esc(b.text)}</p></div>`;
    else out += `<p class="blk-p">${esc(b.text)}</p>`;
  });
  flush(); return out;
};

const RENDER = {
  hook: (s, c) => `<div class="hook"><h2>${esc(s.title)}</h2>${s.fact ? `<p class="fact">${rich(s.fact)}</p>` : ''}${s.question ? `<div class="q">${esc(s.question)}</div>` : ''}
    <div class="stats"><div><b>${c.screens.length}</b><span>layar</span></div><div><b>±${Math.max(8, Math.round(c.screens.length * 1.3))}</b><span>menit</span></div><div><b>${c.screens.filter((x) => ['quiz', 'sort', 'myth', 'flip', 'decision', 'explore'].includes(x.t)).length}</b><span>interaktif</span></div></div></div>
    ${db.moduleProgress(c.id)?.done ? `<div class="notice ok" style="margin-top:14px">${icon('circle-check')}<div>Anda sudah menyelesaikan modul ini${db.moduleProgress(c.id).quiz != null ? `, nilai kuis terbaik ${db.moduleProgress(c.id).quiz}` : ''}. Silakan ulangi kapan saja.</div></div>` : ''}`,
  goals: (s) => `${head(s)}<div class="card">${s.items.map((t) => `<div class="goal">${icon('target')}<p>${rich(t)}</p></div>`).join('')}</div>${notes(s)}`,
  cards: (s) => `${head(s)}<div class="lcards" id="lc">${s.cards.map((c, k) => `<article class="lcard" aria-label="Kartu ${k + 1} dari ${s.cards.length}"><div class="tiny muted b">${k + 1} / ${s.cards.length}</div><h3>${esc(c.title)}</h3><p>${rich(c.body)}</p>${c.example ? `<div class="ex"><b>Gambarannya</b>${rich(c.example)}</div>` : ''}${c.key ? `<div class="key"><b>Intinya</b>${rich(c.key)}</div>` : ''}</article>`).join('')}</div>
    <div class="lnav"><button class="iconbtn" data-lc="-1" aria-label="Kartu sebelumnya">${icon('chevron-left')}</button><div class="dots" id="lcDots">${s.cards.map((_, k) => `<i class="${k ? '' : 'on'}"></i>`).join('')}</div><button class="iconbtn" data-lc="1" aria-label="Kartu berikutnya">${icon('chevron-right')}</button></div>${notes(s)}`,
  explore: (s) => `${head(s)}<div class="progress-note" id="exN">0 dari ${s.items.length} sudah dibuka</div>${s.items.map((it, k) => `<div class="acc"><button aria-expanded="false" data-k="${k}"><span class="num">${k + 1}</span><span class="t">${esc(it.label)}${it.sub ? `<span class="s">${esc(it.sub)}</span>` : ''}</span>${it.tag ? `<span class="tag">${esc(it.tag)}</span>` : ''}${icon('chevron-right', 'chev')}</button><div class="body"><div><div>${blocks(it.detail)}</div></div></div></div>`).join('')}${notes(s)}`,
  text: (s) => `${head(s)}<div class="card">${blocks(s.blocks || [])}</div>${s.tool ? `<a class="btn ghost block" style="margin-top:14px" href="#/alat/${s.tool}">${icon('calculator')} Coba hitung di menu Alat</a>` : ''}${notes(s)}`,
  flip: (s) => `${head(s)}<div class="progress-note" id="flN">Ketuk kartu untuk membalik · 0 dari ${s.cards.length}</div><div class="flips">${s.cards.map((c, k) => `<button class="flip" data-k="${k}" aria-pressed="false" aria-label="${esc(c.title)}. Ketuk untuk membalik"><div class="in"><div class="fc">${icon('rotate-ccw')}<div><b>${esc(c.title)}</b><br><span>Ketuk untuk lihat</span></div></div><div class="bc"><b>${esc(c.backTitle)}</b>${esc(c.back)}</div></div></button>`).join('')}</div>${notes(s)}`,
  sort: (s) => `${head(s)}<div class="pool" id="pool">${s.items.map((it, k) => `<button data-k="${k}">${esc(it.label)}</button>`).join('')}</div><div class="zones">${s.zones.map((z) => `<button class="zone" data-z="${esc(z.id)}"><div class="zl">${icon('layers', 'sm')}${esc(z.label)}</div><div class="got"></div></button>`).join('')}</div><div id="sortRes" style="margin-top:12px"></div>${notes(s)}`,
  myth: (s) => `${head(s)}<div id="myth"></div>${notes(s)}`,
  stories: (s) => `${head(s)}${s.stories.map((st) => `<article class="story"><div class="row"><span class="av">${esc((st.name || '?')[0])}</span><div><div class="b">${esc(st.name)}</div><div class="tiny muted">${esc(st.meta)}</div></div></div>${st.parts.map((p) => `<div class="part"><b>${esc(p.label)}</b><p>${rich(p.text)}</p></div>`).join('')}${st.lesson ? `<div class="lesson">${icon('lightbulb', 'sm')} ${rich(st.lesson)}</div>` : ''}</article>`).join('')}${notes(s)}`,
  decision: (s) => `${head(s)}<div id="dt"></div>${notes(s)}`,
  quiz: (s) => `${head(s)}<div id="qz"></div>`,
  reflect: (s, c) => {
    const saved = db.get().reflections[c.id] || {};
    return `${head(s, 'Refleksi')}${s.questions.length ? `<div class="card">${s.questions.map((q, k) => `<div style="${k ? 'border-top:1px solid var(--line);padding-top:12px;margin-top:12px' : ''}"><p class="b">${esc(q)}</p><div class="yn" data-q="${k}"><button class="y ${saved.answers?.[k] === 1 ? 'on' : ''}" data-v="1">Sudah</button><button class="n ${saved.answers?.[k] === 0 ? 'on' : ''}" data-v="0">Belum</button></div></div>`).join('')}</div>` : ''}
      ${s.actions.length ? `<div class="sec-h"><h2>Rencana aksiku</h2></div><div class="daily">${s.actions.map((a, k) => `<div class="todo ${saved.actions?.[k] ? 'done' : ''}" data-a="${k}" role="checkbox" aria-checked="${!!saved.actions?.[k]}" tabindex="0"><span class="bx">${icon('check', 'sm')}</span><span class="tx">${esc(a.text)}${a.cat ? ` <span class="tag grey">${esc(a.cat)}</span>` : ''}</span></div>`).join('')}</div>` : ''}${notes(s)}`;
  },
  summary: (s, c) => {
    const p = db.moduleProgress(c.id);
    return `<div class="celebrate"><div class="medal">${icon('award')}</div><h2 class="st">${esc(s.title || 'Modul selesai')}</h2><p class="ss">${esc(s.text || '')}</p>${p?.quiz != null ? `<span class="tag ok">${icon('star')} Nilai kuis ${p.quiz}</span>` : ''}</div>
      ${s.points.length ? `<div class="sec-h"><h2>Yang perlu diingat</h2></div><div class="card">${s.points.map((t) => `<div class="goal">${icon('circle-check')}<p>${rich(t)}</p></div>`).join('')}</div>` : ''}
      ${c.next ? `<div class="card tint" style="margin-top:14px"><div class="tiny muted b">Berikutnya</div><div class="b">${esc(c.next.title)}</div></div>` : ''}`;
  },
};

const BIND = {
  cards(sl) {
    const tr = sl.querySelector('#lc'); const dots = [...sl.querySelectorAll('#lcDots i')];
    const cur = () => Math.round(tr.scrollLeft / (tr.firstElementChild.getBoundingClientRect().width + 12));
    tr.addEventListener('scroll', () => { const k = cur(); dots.forEach((d, j) => d.classList.toggle('on', j === k)); }, { passive: true });
    sl.querySelectorAll('[data-lc]').forEach((b) => b.onclick = () => { const k = Math.max(0, Math.min(dots.length - 1, cur() + +b.dataset.lc)); tr.children[k].scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); });
  },
  explore(sl, s) {
    const seen = new Set();
    sl.querySelectorAll('.acc > button').forEach((b) => b.onclick = () => {
      const acc = b.parentElement; const open = !acc.classList.contains('open');
      acc.classList.toggle('open', open); b.setAttribute('aria-expanded', open);
      if (open) { acc.classList.add('seen'); seen.add(b.dataset.k); haptic(8); sl.querySelector('#exN').textContent = seen.size === s.items.length ? `Semua ${s.items.length} sudah dibuka` : `${seen.size} dari ${s.items.length} sudah dibuka`; }
    });
  },
  flip(sl, s) {
    const seen = new Set();
    sl.querySelectorAll('.flip').forEach((f) => f.onclick = () => {
      f.classList.toggle('on'); f.setAttribute('aria-pressed', f.classList.contains('on')); seen.add(f.dataset.k); haptic(8);
      sl.querySelector('#flN').textContent = `Ketuk kartu untuk membalik · ${seen.size} dari ${s.cards.length}`;
    });
  },
  sort(sl, s) {
    let sel = null; let right = 0, done = 0;
    const pool = sl.querySelector('#pool');
    pool.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; pool.querySelectorAll('button').forEach((x) => x.classList.toggle('sel', x === b && !b.classList.contains('sel'))); sel = b.classList.contains('sel') ? b : null; sl.querySelectorAll('.zone').forEach((z) => z.classList.toggle('armed', !!sel)); };
    sl.querySelectorAll('.zone').forEach((z) => z.onclick = () => {
      if (!sel) { sl.querySelector('#sortRes').innerHTML = `<p class="small muted">Pilih salah satu kartu di atas dulu.</p>`; return; }
      const it = s.items[+sel.dataset.k]; const ok = it.zone === z.dataset.z; done++; if (ok) right++;
      z.querySelector('.got').insertAdjacentHTML('beforeend', `<span class="${ok ? 'y' : 'n'}">${icon(ok ? 'check' : 'x', 'sm')}${esc(it.label)}${ok ? '' : ` → ${esc(s.zones.find((x) => x.id === it.zone)?.label || '')}`}</span>`);
      haptic(ok ? 10 : 40); sel.remove(); sel = null; sl.querySelectorAll('.zone').forEach((x) => x.classList.remove('armed'));
      if (done === s.items.length) sl.querySelector('#sortRes').innerHTML = `<div class="notice ${right === done ? 'ok' : 'info'}">${icon(right === done ? 'party-popper' : 'lightbulb')}<div><b>${right} dari ${done} tepat.</b> ${right === done ? 'Hebat!' : 'Lihat kartu bertanda silang untuk kelompok yang benar.'}</div></div>`;
    });
  },
  myth(sl, s) {
    let k = 0, right = 0; const box = sl.querySelector('#myth');
    const show = () => {
      if (k >= s.items.length) { box.innerHTML = `<div class="notice ok">${icon('circle-check')}<div><b>${right} dari ${s.items.length} benar.</b> Pengetahuan yang tepat membantu keputusan yang tepat.</div></div><button class="btn line block" style="margin-top:10px" id="again">${icon('rotate-ccw')} Ulangi</button>`; box.querySelector('#again').onclick = () => { k = 0; right = 0; show(); }; return; }
      const it = s.items[k];
      box.innerHTML = `<div class="qhead"><span>Pernyataan ${k + 1} dari ${s.items.length}</span><span>${right} benar</span></div><div class="mythcard"><p class="stmt">“${esc(it.statement)}”</p><div class="grid2"><button class="btn line" data-v="0">Mitos</button><button class="btn line" data-v="1">Fakta</button></div><div id="vd"></div></div>`;
      box.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => {
        const ok = (+b.dataset.v === 1) === it.fact; if (ok) right++; haptic(ok ? 10 : 40);
        box.querySelectorAll('[data-v]').forEach((x) => { x.disabled = true; x.classList.toggle('picked', x === b); });
        box.querySelector('#vd').innerHTML = `<div class="verdict ${ok ? 'y' : 'n'}"><b>${icon(ok ? 'circle-check' : 'circle-x', 'sm')} ${ok ? 'Tepat' : 'Kurang tepat'}: ini ${it.fact ? 'fakta' : 'mitos'}.</b>${esc(it.explain)}</div><button class="btn block" style="margin-top:10px" id="nx">${k === s.items.length - 1 ? 'Lihat hasil' : 'Pernyataan berikutnya'}</button>`;
        box.querySelector('#nx').onclick = () => { k++; show(); };
      });
    };
    show();
  },
  decision(sl, s) {
    const box = sl.querySelector('#dt'); const path = [];
    const show = (n) => {
      const crumbs = path.length ? `<div class="crumbs">${path.map((p) => `<span>${esc(p)}</span>`).join('')}</div>` : '';
      if (n.result) {
        box.innerHTML = `${crumbs}<div class="result-card ${n.tone}"><h3>${icon(n.tone === 'danger' ? 'siren' : 'lightbulb')}${esc(n.title)}</h3><p>${esc(n.text)}</p></div>${n.tone === 'danger' ? `<a class="btn solid-danger block" style="margin-top:10px" href="tel:119">${icon('phone')} Hubungi 119</a>` : ''}<button class="btn line block" style="margin-top:10px" id="re">${icon('rotate-ccw')} Mulai lagi</button>`;
        box.querySelector('#re').onclick = () => { path.length = 0; show(s.tree); }; return;
      }
      box.innerHTML = `${crumbs}<p class="dt-q">${esc(n.q)}</p>${n.opts.map((o, k) => `<button class="opt" data-k="${k}"><span class="k">${icon('chevron-right', 'sm')}</span>${esc(o.label)}</button>`).join('')}`;
      box.querySelectorAll('[data-k]').forEach((b) => b.onclick = () => { const o = n.opts[+b.dataset.k]; path.push(o.label); haptic(8); show(o.next); });
    };
    show(s.tree);
  },
  quiz(sl, s, c) {
    const box = sl.querySelector('#qz'); let k = 0, right = 0;
    const show = () => {
      if (k >= s.questions.length) {
        const pct = Math.round((right / s.questions.length) * 100);
        const prev = db.moduleProgress(c.id)?.quiz ?? -1;
        db.setModuleProgress(c.id, db.moduleProgress(c.id)?.last || 1, c.screens.length, { quiz: Math.max(prev, pct) });
        if (pct === 100 && prev < 100) award('quizPerfect');
        checkBadges();
        box.innerHTML = `<div class="score"><div class="ring" style="--p:${pct}"><b>${pct}</b></div><h3>${pct >= 80 ? 'Luar biasa!' : pct >= 60 ? 'Sudah baik' : 'Ayo coba lagi'}</h3><p class="muted">${right} dari ${s.questions.length} jawaban benar${prev >= 0 ? ` · nilai terbaik ${Math.max(prev, pct)}` : ''}</p></div><button class="btn line block" id="again">${icon('rotate-ccw')} Ulangi kuis</button>`;
        if (pct >= 80) confetti(sl);
        box.querySelector('#again').onclick = () => { k = 0; right = 0; show(); }; return;
      }
      const q = s.questions[k];
      box.innerHTML = `<div class="qhead"><span>Soal ${k + 1} dari ${s.questions.length}</span><span>${right} benar</span></div><div class="pbar" style="margin-bottom:14px"><i style="width:${(k / s.questions.length) * 100}%;background:var(--c)"></i></div><p class="qq">${esc(q.q)}</p>${q.options.map((o, j) => `<button class="opt" data-j="${j}"><span class="k">${'ABCDE'[j]}</span>${esc(o)}</button>`).join('')}<div id="fb"></div>`;
      box.querySelectorAll('[data-j]').forEach((b) => b.onclick = () => {
        const j = +b.dataset.j; const ok = j === q.answer; if (ok) right++; haptic(ok ? 10 : 40);
        box.querySelectorAll('[data-j]').forEach((x) => { x.disabled = true; const jj = +x.dataset.j; if (jj === q.answer) x.classList.add('right'); else if (jj === j) x.classList.add('wrong'); });
        box.querySelector('#fb').innerHTML = `<div class="verdict ${ok ? 'y' : 'n'}" style="margin-top:12px"><b>${icon(ok ? 'circle-check' : 'circle-x', 'sm')} ${ok ? 'Benar' : 'Belum tepat'}</b>${esc(q.explain)}</div><button class="btn block" style="margin-top:10px" id="nx">${k === s.questions.length - 1 ? 'Lihat nilai' : 'Soal berikutnya'}</button>`;
        box.querySelector('#nx').focus();
        box.querySelector('#nx').onclick = () => { k++; show(); sl.closest('.stage').scrollTop = 0; };
      });
    };
    show();
  },
  reflect(sl, s, c) {
    const save = (fn) => db.patch('reflections', (r) => ({ ...r, [c.id]: fn(r[c.id] || { answers: [], actions: {} }) }));
    sl.querySelectorAll('.yn').forEach((g) => g.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      g.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); haptic(8);
      save((r) => { const a = [...(r.answers || [])]; a[+g.dataset.q] = +b.dataset.v; return { ...r, answers: a }; });
    });
    sl.querySelectorAll('.todo').forEach((t) => {
      const tog = () => { const on = !t.classList.contains('done'); t.classList.toggle('done', on); t.setAttribute('aria-checked', on); haptic(10); save((r) => ({ ...r, actions: { ...(r.actions || {}), [t.dataset.a]: on } })); };
      t.onclick = tog; t.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); tog(); } };
    });
  },
};
