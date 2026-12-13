// Penyimpanan lokal (offline-first). Semua perubahan entitas masuk "outbox"
// lalu dikirim ke backend Apps Script saat online (lihat api.js).
import { uid, nowISO } from './util.js';

const KEY = 'temanii:v2';
const listeners = new Set();

const blank = () => ({
  v: 2,
  session: null, // { user:{...}, token, mode:'local'|'server' }
  settings: { activeMemberId: null, consentShare: false, consentAI: false, consentAt: null, remindersOn: false },
  prefs: { fz: 1, theme: 'auto', contrast: false, motion: false, simple: false, haptics: true, ttsRate: 1, ttsAuto: false },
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

export const db = {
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
  records(memberId, type) {
    return state.records
      .filter((r) => !r.deleted && (!memberId || r.member_id === memberId) && (!type || r.type === type))
      .sort((a, b) => (b.date + b.created_at).localeCompare(a.date + a.created_at));
  },
  saveRecord(r) {
    const now = nowISO();
    const ex = state.records.find((x) => x.id === r.id);
    const rec = { source: 'mandiri', ...(ex || {}), ...r, id: r.id || uid('r'), updated_at: now, created_at: ex?.created_at || now, created_by: ex?.created_by || state.session?.user?.id || 'lokal' };
    state.records = ex ? state.records.map((x) => (x.id === rec.id ? rec : x)) : [...state.records, rec];
    queue('record', rec); persist(); return rec;
  },
  deleteRecord(id) {
    const r = state.records.find((x) => x.id === id); if (!r) return;
    r.deleted = true; r.updated_at = nowISO(); queue('record', r); persist();
  },

  // ---------- skrining ----------
  screenings: (memberId) => state.screenings.filter((s) => !s.deleted && (!memberId || s.member_id === memberId)).sort((a, b) => b.created_at.localeCompare(a.created_at)),
  saveScreening(s) {
    const now = nowISO();
    const rec = { ...s, id: s.id || uid('s'), created_at: now, updated_at: now };
    state.screenings = [...state.screenings, rec]; queue('screening', rec); persist(); return rec;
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
  mergeFromServer({ members = [], records = [], screenings = [] }) {
    const merge = (local, incoming) => {
      const map = new Map(local.map((x) => [x.id, x]));
      incoming.forEach((x) => { const l = map.get(x.id); if (!l || (x.updated_at || '') > (l.updated_at || '')) map.set(x.id, x); });
      return [...map.values()];
    };
    state.members = merge(state.members, members);
    state.records = merge(state.records, records);
    state.screenings = merge(state.screenings, screenings);
    persist();
  },
};

function queue(kind, payload) {
  state.outbox = [...state.outbox.filter((o) => !(o.kind === kind && o.payload.id === payload.id)), { qid: uid('q'), kind, payload, at: nowISO() }];
}
