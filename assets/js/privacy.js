// Privasi per anggota (PIN rekam kesehatan) dan akses pendamping (companion).
import { db } from './db.js';
import { esc, icon, fmtDate } from './util.js';
import { sheet, toast, withBusy, confirmSheet } from './ui.js';
import { call, hasServer, sync } from './api.js';
import { go } from './core.js';
import { haptic } from './a11y.js';

const pinField = (id, label) => `<div class="field"><label for="${id}">${label}</label><input class="input pin6" id="${id}" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off"></div>`;
const weak = (p) => /^(\d)\1{5}$/.test(p) || '0123456789'.includes(p) || '9876543210'.includes(p);

// Pastikan rekam kesehatan anggota terbuka sebelum melanjutkan
export function requireUnlocked(m, fn) {
  if (!m || db.canSee(m.id)) return fn?.();
  sheet(`<div class="lockgate"><div class="badge-ic">${icon('lock', 'lg')}</div><h2>Rekam kesehatan terkunci</h2><p class="muted small" style="margin:6px 0 14px">Masukkan PIN rekam kesehatan ${esc(m.name.split(' ')[0])}.</p></div>
    ${pinField('mp', 'PIN rekam kesehatan')}<div class="notice danger form-err" hidden style="margin-top:10px"></div>
    <button class="btn block" id="ok" style="margin-top:14px">${icon('lock')} Buka</button>
    <button class="btn line block sm" id="lost" style="margin-top:8px">Lupa PIN?</button>`, {
    label: 'Buka rekam kesehatan',
    onMount(el, close) {
      const inp = el.querySelector('#mp'); const er = el.querySelector('.form-err');
      const go2 = () => withBusy(el.querySelector('#ok'), async () => {
        if (!/^\d{6}$/.test(inp.value)) throw new Error('PIN terdiri dari 6 angka.');
        await db.unlockMember(m.id, inp.value); close(); toast('Rekam kesehatan dibuka'); fn?.();
      }, 'Membuka…').catch((x) => { er.hidden = false; er.textContent = x.message; inp.value = ''; haptic(40); });
      el.querySelector('#ok').onclick = go2;
      inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, ''); if (inp.value.length === 6) go2(); });
      el.querySelector('#lost').onclick = async () => {
        close();
        if (m.shared) return toast('Minta PIN kepada pemilik data, atau minta pemilik membuka kuncinya.', 4500);
        if (await confirmSheet('Lupa PIN rekam kesehatan?', `PIN tidak disimpan di mana pun, termasuk di server, sehingga catatan terkunci milik ${m.name} tidak bisa dibuka lagi. Anda bisa menghapus catatan terkunci itu agar anggota ini dapat dipakai kembali.`, 'Hapus catatan terkunci', true)) {
          db.forgetLockedData(m.id); toast('Kunci dihapus. Catatan baru bisa ditambahkan lagi.'); go(`#/anggota/${m.id}`);
        }
      };
    },
  });
}

export function lockSetupSheet(m, done) {
  sheet(`<h2>Kunci rekam kesehatan</h2><p class="small muted" style="margin:4px 0 12px">Catatan dan hasil skrining ${esc(m.name)} akan disandikan dengan PIN ini. Anggota keluarga lain di aplikasi ini tidak bisa membukanya tanpa PIN.</p>
    <div class="notice warn" style="margin-bottom:12px">${icon('triangle-alert')}<div>PIN tidak bisa dipulihkan oleh siapa pun, termasuk admin. Bila lupa, catatan terkunci harus dihapus. Petugas kesehatan juga tidak dapat melihat catatan yang terkunci.</div></div>
    <div class="stack">${pinField('p1', 'PIN 6 angka')}${pinField('p2', 'Ulangi PIN')}</div><div class="notice danger form-err" hidden style="margin-top:10px"></div>
    <button class="btn block" id="ok" style="margin-top:14px">${icon('lock')} Kunci sekarang</button>`, {
    label: 'Kunci rekam kesehatan',
    onMount(el, close) {
      el.querySelectorAll('.pin6').forEach((i) => i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, ''); }));
      el.querySelector('#ok').onclick = (e) => withBusy(e.currentTarget, async () => {
        const a = el.querySelector('#p1').value, b = el.querySelector('#p2').value;
        if (!/^\d{6}$/.test(a)) throw new Error('PIN harus 6 angka.');
        if (weak(a)) throw new Error('PIN terlalu mudah ditebak.');
        if (a !== b) throw new Error('Ulangi PIN belum sama.');
        await db.lockMember(m.id, a); close(); toast('Rekam kesehatan dikunci'); done?.();
      }, 'Menyandikan…').catch((x) => { const er = el.querySelector('.form-err'); er.hidden = false; er.textContent = x.message; });
    },
  });
}

export function changeMemberPinSheet(m, done) {
  requireUnlocked(m, () => sheet(`<h2>Ubah PIN rekam kesehatan</h2><div class="stack" style="margin-top:12px">${pinField('p1', 'PIN baru')}${pinField('p2', 'Ulangi PIN baru')}</div><div class="notice danger form-err" hidden style="margin-top:10px"></div><button class="btn block" id="ok" style="margin-top:14px">Simpan PIN baru</button>`, {
    onMount(el, close) {
      el.querySelector('#ok').onclick = (e) => withBusy(e.currentTarget, async () => {
        const a = el.querySelector('#p1').value, b = el.querySelector('#p2').value;
        if (!/^\d{6}$/.test(a) || weak(a)) throw new Error('PIN harus 6 angka dan tidak mudah ditebak.');
        if (a !== b) throw new Error('Ulangi PIN belum sama.');
        await db.changeMemberPin(m.id, a); close(); toast('PIN diperbarui'); done?.();
      }, 'Menyandikan ulang…').catch((x) => { const er = el.querySelector('.form-err'); er.hidden = false; er.textContent = x.message; });
    },
  }));
}

// ---------- kartu privasi & pendamping di halaman anggota ----------
export function privacyCard(m) {
  const locked = db.isLocked(m.id);
  if (m.shared) {
    return `<div class="card flat" style="margin-top:14px"><div class="row"><div class="badge-ic">${icon('hand-heart')}</div><div class="grow"><div class="b">Anda pendamping</div><div class="small muted">Data milik ${esc(m.shared.owner_name || 'keluarga lain')} · ${m.shared.perm === 'catat' ? 'boleh melihat & mencatat' : 'hanya melihat'}</div></div></div>
      <button class="btn line block sm" data-unshare="${esc(m.shared.share_id)}" style="margin-top:10px">Berhenti mendampingi</button></div>`;
  }
  return `<div class="sec-h"><h2>Privasi & pendamping</h2></div>
    <div class="list">
      ${locked
    ? `<div class="li"><div class="badge-ic" style="background:var(--ok-bg);color:var(--ok)">${icon('lock')}</div><div class="grow"><div class="t">Terkunci dengan PIN</div><div class="s">Catatan disandikan di HP dan server</div></div></div>
         <button class="li" data-pv="change"><div class="badge-ic">${icon('pencil')}</div><div class="grow t">Ubah PIN rekam kesehatan</div>${icon('chevron-right', 'chev')}</button>
         <button class="li" data-pv="relock"><div class="badge-ic">${icon('eye-off')}</div><div class="grow t">Kunci sekarang</div></button>
         <button class="li" data-pv="remove"><div class="badge-ic">${icon('lock')}</div><div class="grow"><div class="t">Lepas kunci</div><div class="s">Catatan kembali bisa dilihat semua pengguna akun ini</div></div></button>`
    : `<button class="li" data-pv="lock"><div class="badge-ic">${icon('lock')}</div><div class="grow"><div class="t">Kunci dengan PIN pribadi</div><div class="s">Agar anggota keluarga lain tidak bisa melihat catatannya</div></div>${icon('chevron-right', 'chev')}</button>`}
      <button class="li" data-pv="invite"><div class="badge-ic">${icon('hand-heart')}</div><div class="grow"><div class="t">Undang pendamping</div><div class="s">Mis. anak yang mendampingi orang tua lansia</div></div>${icon('chevron-right', 'chev')}</button>
    </div>
    <div id="shareList"></div>`;
}
export function bindPrivacy(root, m, refresh) {
  root.querySelector('[data-unshare]')?.addEventListener('click', async (e) => {
    if (!(await confirmSheet('Berhenti mendampingi?', `Data ${m.name} tidak akan tampil lagi di akun Anda.`, 'Berhenti', true))) return;
    try { await call('share.revoke', { id: e.currentTarget.dataset.unshare }); db.patch('members', (ms) => ms.filter((x) => x.id !== m.id)); db.patch('records', (rs) => rs.filter((r) => r.member_id !== m.id)); toast('Pendampingan dihentikan'); go('#/'); } catch (x) { toast(x.message); }
  });
  root.querySelectorAll('[data-pv]').forEach((b) => b.onclick = () => {
    const a = b.dataset.pv;
    if (a === 'lock') return lockSetupSheet(m, refresh);
    if (a === 'change') return changeMemberPinSheet(m, refresh);
    if (a === 'relock') { db.relock(m.id); toast('Rekam kesehatan dikunci'); return refresh(); }
    if (a === 'remove') return requireUnlocked(m, async () => { if (await confirmSheet('Lepas kunci PIN?', 'Catatan tidak lagi disandikan dan bisa dilihat siapa pun yang memakai akun ini, serta petugas kesehatan bila berbagi data diaktifkan.', 'Lepas kunci', true)) { db.removeMemberLock(m.id); toast('Kunci dilepas'); refresh(); } });
    if (a === 'invite') return inviteSheet(m);
  });
  loadShares(root.querySelector('#shareList'), m);
}
async function loadShares(box, m) {
  if (!box || !hasServer() || db.get().session?.mode !== 'server') return;
  try {
    const r = await call('share.list', {}, { quiet: true });
    const mine = r.given.filter((s) => s.member_id === m.id);
    if (!mine.length) return;
    box.innerHTML = `<div class="list" style="margin-top:10px">${mine.map((s) => `<div class="li"><div class="badge-ic">${icon(s.status === 'aktif' ? 'user-check' : 'clock')}</div><div class="grow"><div class="t">${s.status === 'aktif' ? esc(s.companion_name) : `Kode ${esc(s.code)}`}</div><div class="s">${s.perm === 'catat' ? 'Melihat & mencatat' : 'Hanya melihat'} · ${s.status === 'aktif' ? 'aktif' : `berlaku sampai ${fmtDate(s.expires_at)}`}</div></div><button class="btn sm danger" data-rv="${esc(s.id)}">Cabut</button></div>`).join('')}</div>`;
    box.querySelectorAll('[data-rv]').forEach((b) => b.onclick = async () => { if (await confirmSheet('Cabut akses pendamping?', 'Pendamping tidak bisa lagi melihat data ini.', 'Cabut', true)) { await call('share.revoke', { id: b.dataset.rv }); toast('Akses dicabut'); loadShares(box, m); } });
  } catch (e) { /* abaikan */ }
}
function inviteSheet(m) {
  if (!hasServer() || db.get().session?.mode !== 'server') return toast('Fitur pendamping membutuhkan akun yang tersambung ke server Temanii.', 4500);
  sheet(`<h2>Undang pendamping</h2><p class="small muted" style="margin:4px 0 12px">Pendamping memakai akun Temanii miliknya sendiri, lalu memasukkan kode undangan di menu Profil → Saya pendamping.</p>
    <div class="field"><span class="lbl">Izin pendamping</span><div class="seg" id="perm"><button class="on" data-v="lihat">Hanya melihat</button><button data-v="catat">Melihat & mencatat</button></div></div>
    <div id="out" style="margin-top:14px"></div>
    <button class="btn block" id="ok" style="margin-top:14px">${icon('share-2')} Buat kode undangan</button>`, {
    label: 'Undang pendamping',
    onMount(el) {
      let perm = 'lihat';
      el.querySelectorAll('#perm button').forEach((b) => b.onclick = () => { perm = b.dataset.v; el.querySelectorAll('#perm button').forEach((x) => x.classList.toggle('on', x === b)); });
      el.querySelector('#ok').onclick = (e) => { const btn = e.currentTarget; withBusy(btn, async () => {
        await sync().catch(() => {});
        const r = await call('share.create', { memberId: m.id, perm });
        const msg = `Halo, saya mengundang Anda menjadi pendamping kesehatan ${m.name} di aplikasi Temanii. Buka Profil → Saya pendamping, lalu masukkan kode: ${r.code}`;
        el.querySelector('#out').innerHTML = `<div class="card tint" style="text-align:center"><div class="small muted">Kode undangan (berlaku 48 jam)</div><div style="font-size:34px;font-weight:800;letter-spacing:6px;margin:6px 0">${esc(r.code)}</div>
          <div class="grid2" style="margin-top:8px"><button class="btn sm line" id="cp">${icon('share-2', 'sm')} Salin pesan</button><a class="btn sm" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${icon('phone', 'sm')} Kirim via WA</a></div></div>`;
        el.querySelector('#cp').onclick = async () => { try { await navigator.clipboard.writeText(msg); toast('Pesan disalin'); } catch (x) { toast('Salin manual: ' + r.code); } };
        btn.hidden = true;
      }, 'Membuat kode…').catch((x) => toast(x.message)); };
    },
  });
}
export function acceptShareSheet(done) {
  if (!hasServer() || db.get().session?.mode !== 'server') return toast('Fitur pendamping membutuhkan akun yang tersambung ke server Temanii.', 4500);
  sheet(`<h2>Jadi pendamping</h2><p class="small muted" style="margin:4px 0 12px">Masukkan kode 6 karakter dari keluarga yang Anda dampingi.</p>
    <div class="field"><label for="code">Kode undangan</label><input class="input" id="code" maxlength="6" autocapitalize="characters" style="text-transform:uppercase;letter-spacing:4px;font-weight:800"></div>
    <div class="notice danger form-err" hidden style="margin-top:10px"></div>
    <button class="btn block" id="ok" style="margin-top:14px">Hubungkan</button>`, {
    label: 'Jadi pendamping',
    onMount(el, close) {
      el.querySelector('#ok').onclick = (e) => withBusy(e.currentTarget, async () => {
        const code = el.querySelector('#code').value.trim();
        if (code.length !== 6) throw new Error('Kode terdiri dari 6 karakter.');
        const r = await call('share.accept', { code });
        db.set({ lastSync: null }); await sync().catch(() => {});
        close(); toast(`Anda kini mendampingi ${r.memberName}`); done?.();
      }, 'Menghubungkan…').catch((x) => { const er = el.querySelector('.form-err'); er.hidden = false; er.textContent = x.message; });
    },
  });
}
