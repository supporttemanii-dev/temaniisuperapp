// Pop-up pengumuman dari admin: tampil sekali per pengumuman, hanya di beranda.
import { db } from './db.js';
import { esc, icon } from './util.js';
import { appLock } from './core.js';
import { popups } from './store.js';

const SEEN = 'temanii:popup-seen';
const seen = () => { try { return JSON.parse(localStorage.getItem(SEEN)) || []; } catch (e) { return []; } };
let showing = false;

export function maybePopup() {
  const s = db.get();
  if (showing || !s.session || appLock.locked || !['', '#/'].includes(location.hash)) return;
  if (document.querySelector('.scrim,.player,.tour-tip,#splash:not(.hide)')) { setTimeout(maybePopup, 1500); return; }
  const role = s.session.user.role;
  const p = popups().find((x) => !seen().includes(x.id + ':' + (x.updated_at || '')) && (!x.audience || x.audience === 'semua' || x.audience === role || (x.audience === 'petugas' && ['kader', 'nakes', 'admin'].includes(role))));
  if (!p) return;
  showing = true;
  const el = document.createElement('div');
  el.className = 'popup'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', p.title);
  const ext = /^https?:/.test(p.link || '');
  el.innerHTML = `<div class="box" style="--c:${esc(p.color || '#5B2BE0')}">
    <div class="media">${icon('megaphone')}${p.image ? `<img src="${esc(p.image)}" alt="" onerror="this.remove()">` : ''}<button class="iconbtn x" data-x aria-label="Tutup">${icon('x')}</button></div>
    <div class="bd"><h2>${esc(p.title)}</h2>${p.text ? `<p class="muted" style="margin-top:6px;white-space:pre-line">${esc(p.text)}</p>` : ''}
      <div class="grid2" style="margin-top:16px">${p.link ? `<button class="btn line" data-x>Nanti saja</button><a class="btn" data-go href="${esc(p.link)}" ${ext ? 'target="_blank" rel="noopener"' : ''}>${esc(p.cta || 'Lihat')}</a>` : `<span></span><button class="btn" data-x>Mengerti</button>`}</div>
    </div></div>`;
  const close = () => { localStorage.setItem(SEEN, JSON.stringify([...seen(), p.id + ':' + (p.updated_at || '')].slice(-50))); el.remove(); showing = false; };
  el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('[data-x]') || e.target.closest('[data-go]')) close(); });
  document.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', k); } });
  document.body.appendChild(el);
  el.querySelector('[data-x]').focus();
}
