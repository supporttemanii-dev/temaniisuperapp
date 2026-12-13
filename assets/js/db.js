// Penyimpanan lokal (offline-first). Semua perubahan entitas masuk "outbox"
// lalu dikirim ke backend Apps Script saat online (lihat api.js).
import { uid, nowISO } from './util.js';
import { seal, open, createLock, unlockWith } from './crypto.js';

// Brankas di memori (tidak pernah disimpan): kunci & isi catatan anggota yang dibuka
const vault = { keys: new Map(), plain: new Map() };
const UNLOCK_MS = 10 * 60 * 1000;

const KEY = 'temanii:v2';
let db;
const listeners = new Set();

const blank = () => ({
  v: 2,
  session: null, // { user:{...}, token, mode:'local'|'server' }
  settings: { activeMemberId: null, consentShare: false, consentAI: false, consentAt: null, remindersOn: false },
  prefs: { fz: 1, theme: 'auto', contrast: false, motion: false, simple: false, haptics: true },
  members: [], records: [], screenings: [],
  modules: {}, // { moduleId: { step, total, done, at, quiz } }
  activity: { days: {}, points: 0, badges: {}, log: [] },
  checklist: {}, // { 'YYYY-MM-DD': { memberId: { itemId: true } } }
  reflections: {}, // { moduleId: { answers:[], actions:{} } }
  content: { items: [], at: null }, // konten dari admin (banner, artikel, modul)
  tourSeen: {},
  chat: {}, // { memberId: [ {role, text, at, urgent} ] }
  outbox: [], lastSync: null, seenNotif: [],
});

let state = load();
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 2) { const b = blank(); return { ...b, ...s, settings: { ...b.settings, ...s.settings }, prefs: { ...b.prefs, ...(s.prefs || {}) }, activity: { ...b.activity, ...(s.activity || {}) } }; } } catch (e) { /* abaikan */ }
  return blank();
}
let saveTimer;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('Penyimpanan penuh', e); }
  }, 60);
  listeners.forEach((fn) => fn(state));
}

db = {
  get: () => state,
  on: (fn) => (listeners.add(fn), () => listeners.delete(fn)),
  set(patch) { state = { ...state, ...patch }; persist(); },
  setting(k, v) { state.settings = { ...state.settings, [k]: v }; persist(); },
  pref(k, v) { state.prefs = { ...state.prefs, [k]: v }; persist(); },
  patch(key, fn) { state[key] = fn(state[key]); persist(); },
  reset() { const prefs = state.prefs; state = { ...blank(), prefs }; persist(); },

  // ---------- anggota keluarga ----------
  members: () => state.members.filter((m) => !m.deleted),
  member: (id) => state.members.find((m) => m.id === id && !m.deleted),
  activeMember() {
    const ms = db.members();
    return ms.find((m) => m.id === state.settings.activeMemberId) || ms[0] || null;
  },
  saveMember(m) {
    const now = nowISO();
    const ex = state.members.find((x) => x.id === m.id);
    const rec = { ...(ex || {}), ...m, id: m.id || uid('m'), updated_at: now, created_at: ex?.created_at || now };
    state.members = ex ? state.members.map((x) => (x.id === rec.id ? rec : x)) : [...state.members, rec];
    queue('member', rec); persist(); return rec;
  },
  deleteMember(id) {
    const m = state.members.find((x) => x.id === id); if (!m) return;
    m.deleted = true; m.updated_at = nowISO(); queue('member', m);
    if (state.settings.activeMemberId === id) state.settings.activeMemberId = null;
    persist();
  },

  // ---------- catatan kesehatan (PHR) ----------
  // Catatan anggota yang dikunci hanya muncul bila anggota itu sedang dibuka.
  records(memberId, type) {
    const out = [];
    for (const r of state.records) {
      if (r.deleted || (memberId && r.member_id !== memberId) || (type && r.type !== type)) continue;
      if (r.enc || r.sealing) { const p = vault.plain.get(r.id); if (!p) continue; out.push({ ...r, values: p.values }); } else out.push(r);
    }
    return out.sort((a, b) => (b.date + b.created_at).localeCompare(a.date + a.created_at));
  },
  saveRecord(r) {
    const now = nowISO();
    const ex = state.records.find((x) => x.id === r.id);
    const rec = { source: 'mandiri', ...(ex || {}), ...r, id: r.id || uid('r'), updated_at: now, created_at: ex?.created_at || now, created_by: ex?.created_by || state.session?.user?.id || 'lokal' };
    const m = state.members.find((x) => x.id === rec.member_id);
    if (m?.locked) {
      const k = keyFor(m.id); if (!k) throw new Error('Buka kunci rekam kesehatan anggota ini terlebih dahulu.');
      vault.plain.set(rec.id, { values: rec.values }); rec.values = null; rec.sealing = true;
      put('records', rec);
      seal(k, { values: vault.plain.get(rec.id).values }).then((box) => { const cur = state.records.find((x) => x.id === rec.id); if (!cur) return; cur.enc = box; delete cur.sealing; queue('record', cur); persist(); });
      persist(); return { ...rec, values: vault.plain.get(rec.id).values };
    }
    put('records', rec); queue('record', rec); persist(); return rec;
  },
  deleteRecord(id) {
    const r = state.records.find((x) => x.id === id); if (!r) return;
    r.deleted = true; r.updated_at = nowISO(); queue('record', r); persist();
  },

  // ---------- skrining ----------
  screenings(memberId) {
    const out = [];
    for (const s of state.screenings) {
      if (s.deleted || (memberId && s.member_id !== memberId)) continue;
      if (s.enc || s.sealing) { const p = vault.plain.get(s.id); if (!p) continue; out.push({ ...s, ...p }); } else out.push(s);
    }
    return out.sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  saveScreening(s) {
    const now = nowISO();
    const rec = { ...s, id: s.id || uid('s'), created_at: now, updated_at: now };
    const m = state.members.find((x) => x.id === rec.member_id);
    if (m?.locked) {
      const k = keyFor(m.id); if (!k) throw new Error('Buka kunci rekam kesehatan anggota ini terlebih dahulu.');
      const secret = { answers: rec.answers, level: rec.level, label: rec.label, score: rec.score };
      vault.plain.set(rec.id, secret);
      const stored = { ...rec, answers: null, level: '', label: '', score: '', sealing: true };
      put('screenings', stored);
      seal(k, secret).then((box) => { const cur = state.screenings.find((x) => x.id === rec.id); if (!cur) return; cur.enc = box; delete cur.sealing; queue('screening', cur); persist(); });
      persist(); return rec;
    }
    put('screenings', rec); queue('screening', rec); persist(); return rec;
  },

  // ---------- kunci PIN per anggota ----------
  isLocked: (mid) => !!state.members.find((m) => m.id === mid)?.locked,
  isUnlocked: (mid) => !!keyFor(mid),
  canSee: (mid) => !db.isLocked(mid) || !!keyFor(mid),
  async lockMember(mid, pin) {
    const m = state.members.find((x) => x.id === mid); if (!m) throw new Error('Anggota tidak ditemukan.');
    if (m.locked) throw new Error('Anggota ini sudah memakai PIN.');
    const { key, meta } = await createLock(pin);
    await resealAll(mid, key, true);
    vault.keys.set(mid, { key, until: Date.now() + UNLOCK_MS });
    db.saveMember({ ...m, locked: true, lock_meta: meta });
  },
  async unlockMember(mid, pin) {
    const m = state.members.find((x) => x.id === mid); if (!m?.locked) return;
    const key = await unlockWith(pin, m.lock_meta);
    await decryptAll(mid, key);
    vault.keys.set(mid, { key, until: Date.now() + UNLOCK_MS });
    listeners.forEach((fn) => fn(state));
  },
  relock(mid) {
    const ids = mid ? [mid] : [...vault.keys.keys()];
    ids.forEach((id) => { vault.keys.delete(id); [...state.records, ...state.screenings].forEach((r) => { if (r.member_id === id && (r.enc || r.sealing)) vault.plain.delete(r.id); }); });
  },
  async changeMemberPin(mid, newPin) {
    const m = state.members.find((x) => x.id === mid); const k = keyFor(mid);
    if (!m?.locked || !k) throw new Error('Buka kunci terlebih dahulu.');
    const { key, meta } = await createLock(newPin);
    await resealAll(mid, key, false);
    vault.keys.set(mid, { key, until: Date.now() + UNLOCK_MS });
    db.saveMember({ ...m, lock_meta: meta });
  },
  removeMemberLock(mid) {
    const m = state.members.find((x) => x.id === mid); if (!m?.locked || !keyFor(mid)) throw new Error('Buka kunci terlebih dahulu.');
    const now = nowISO();
    state.records.forEach((r) => { if (r.member_id === mid && r.enc) { const p = vault.plain.get(r.id); if (!p) return; r.values = p.values; delete r.enc; r.updated_at = now; queue('record', r); } });
    state.screenings.forEach((r) => { if (r.member_id === mid && r.enc) { const p = vault.plain.get(r.id); if (!p) return; Object.assign(r, p); delete r.enc; r.updated_at = now; queue('screening', r); } });
    db.relock(mid);
    db.saveMember({ ...m, locked: false, lock_meta: null });
  },
  forgetLockedData(mid) {
    // PIN lupa: catatan terkunci dihapus agar anggota bisa dipakai lagi
    const m = state.members.find((x) => x.id === mid); if (!m) return;
    const now = nowISO();
    [...state.records, ...state.screenings].forEach((r) => { if (r.member_id === mid && r.enc && !r.deleted) { r.deleted = true; r.updated_at = now; queue(state.records.includes(r) ? 'record' : 'screening', r); } });
    db.relock(mid);
    db.saveMember({ ...m, locked: false, lock_meta: null });
  },

  // ---------- modul belajar ----------
  moduleProgress: (id) => state.modules[id] || null,
  setModuleProgress(id, step, total, extra = {}) {
    const cur = state.modules[id] || {};
    const best = Math.max(cur.step || 0, step);
    const done = cur.done || best >= total;
    state.modules = { ...state.modules, [id]: { ...cur, ...extra, step: best, last: step, total, done, at: nowISO() } };
    persist();
    return { justDone: done && !cur.done };
  },

  // ---------- chat AI ----------
  chat: (mid) => state.chat[mid || '_'] || [],
  pushChat(mid, msg) { const k = mid || '_'; state.chat = { ...state.chat, [k]: [...(state.chat[k] || []), { at: nowISO(), ...msg }].slice(-60) }; persist(); },
  clearChat(mid) { const k = mid || '_'; state.chat = { ...state.chat, [k]: [] }; persist(); },

  // ---------- sinkronisasi ----------
  takeOutbox() { return state.outbox.slice(); },
  ackOutbox(ids) { const s = new Set(ids); state.outbox = state.outbox.filter((o) => !s.has(o.qid)); persist(); },
  mergeFromServer({ members = [], records = [], screenings = [], sharedIds = null }) {
    const merge = (local, incoming) => {
      const map = new Map(local.map((x) => [x.id, x]));
      incoming.forEach((x) => { const l = map.get(x.id); if (!l || (x.updated_at || '') > (l.updated_at || '')) map.set(x.id, x); });
      return [...map.values()];
    };
    state.members = merge(state.members, members);
    if (sharedIds) { const ok = new Set(sharedIds); const gone = new Set(state.members.filter((m) => m.shared && !ok.has(m.id)).map((m) => m.id)); if (gone.size) { state.members = state.members.filter((m) => !gone.has(m.id)); state.records = state.records.filter((r) => !gone.has(r.member_id)); state.screenings = state.screenings.filter((r) => !gone.has(r.member_id)); } }
    state.records = merge(state.records, records);
    state.screenings = merge(state.screenings, screenings);
    persist();
    // catatan terkunci yang baru masuk: buka bila anggotanya sedang terbuka
    vault.keys.forEach((v, mid) => { decryptAll(mid, v.key).then(() => listeners.forEach((fn) => fn(state))); });
  },
};

function put(key, rec) {
  const ex = state[key].some((x) => x.id === rec.id);
  state[key] = ex ? state[key].map((x) => (x.id === rec.id ? rec : x)) : [...state[key], rec];
}
function keyFor(mid) {
  const v = vault.keys.get(mid); if (!v) return null;
  if (Date.now() > v.until) { db.relock(mid); return null; }
  v.until = Date.now() + UNLOCK_MS; // diperpanjang selama dipakai
  return v.key;
}
async function decryptAll(mid, key) {
  for (const r of state.records) if (r.member_id === mid && r.enc && !vault.plain.has(r.id)) { try { vault.plain.set(r.id, await open(key, r.enc)); } catch (e) { /* kunci lama: lewati */ } }
  for (const r of state.screenings) if (r.member_id === mid && r.enc && !vault.plain.has(r.id)) { try { vault.plain.set(r.id, await open(key, r.enc)); } catch (e) { /* lewati */ } }
}
async function resealAll(mid, key, fromPlain) {
  const now = nowISO();
  for (const r of state.records) {
    if (r.member_id !== mid || r.deleted) continue;
    const secret = fromPlain ? { values: r.values } : vault.plain.get(r.id); if (!secret) continue;
    vault.plain.set(r.id, secret); r.enc = await seal(key, secret); r.values = null; r.updated_at = now; queue('record', r);
  }
  for (const r of state.screenings) {
    if (r.member_id !== mid || r.deleted) continue;
    const secret = fromPlain ? { answers: r.answers, level: r.level, label: r.label, score: r.score } : vault.plain.get(r.id); if (!secret) continue;
    vault.plain.set(r.id, secret); r.enc = await seal(key, secret); Object.assign(r, { answers: null, level: '', label: '', score: '' }); r.updated_at = now; queue('screening', r);
  }
  persist();
}

function queue(kind, payload) {
  state.outbox = [...state.outbox.filter((o) => !(o.kind === kind && o.payload.id === payload.id)), { qid: uid('q'), kind, payload, at: nowISO() }];
}

export { db };
