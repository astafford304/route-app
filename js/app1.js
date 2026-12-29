"use strict";
/* ============ Route app, Phase 1 ============
   Everything lives on this phone, encrypted with a key made from your PIN.
   Nothing is sent anywhere. */

const DEMO = window.DEMO || null;
const todayStr = () => DEMO ? DEMO.date : ymd(new Date());
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DAYN = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const ORD = ['','First','Second','Third','Fourth','Fifth'];
const pad = n => String(n).padStart(2,'0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parseYmd = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const nice = s => { const d = parseYmd(s); return `${DAYN[d.getDay()].slice(0,3)}, ${MON[d.getMonth()]} ${d.getDate()}`; };
const digits = p => String(p||'').replace(/\D/g,'');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const ic = {
  today:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  people:'<svg viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg>',
  gear:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  pin:'<svg viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
  lock:'<svg class="ic" viewBox="0 0 24 24" style="width:34px;height:34px;color:#fff"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>'
};

function toast(t){ const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => el.hidden = true, 2600); }

/* ---------- storage (IndexedDB) ---------- */
let dbp = null;
function db(){
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('routeapp', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function kv(mode, fn){ const d = await db(); return new Promise((res, rej) => { const t = d.transaction('kv', mode); const st = t.objectStore('kv'); const r = fn(st); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error); }); }
const kget = k => kv('readonly', s => s.get(k));
const kset = (k, v) => kv('readwrite', s => s.put(v, k));
const kdel = k => kv('readwrite', s => s.delete(k));
const kclear = () => kv('readwrite', s => s.clear());

/* ---------- encryption (AES-GCM, key from PIN via PBKDF2) ---------- */
const te = new TextEncoder(), td = new TextDecoder();
let KEY = null;
async function deriveKey(pin, salt){
  const base = await crypto.subtle.importKey('raw', te.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2', salt, iterations:250000, hash:'SHA-256'}, base, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
}
async function enc(bytes){ const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv}, KEY, bytes)); return {iv, ct}; }
async function dec(o){ return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM', iv:o.iv}, KEY, o.ct)); }

/* ---------- app state ---------- */
let S = null;          // decrypted state, only in memory while unlocked
const STATE_V = 2;
const blank = () => ({ v:STATE_V, settings:{route:2, name:'Aaron', company:'Pest Control Plus'}, stops:[], records:[], carries:[] });
const MEM = {};
async function save(){ if (DEMO) return; await kset('state', await enc(te.encode(JSON.stringify(S)))); }
async function savePhoto(id, bytes){ if (DEMO) { MEM[id] = bytes; return; } await kset('p:'+id, await enc(bytes)); }
async function loadPhoto(id){ if (DEMO) return MEM[id] || null; const o = await kget('p:'+id); return o ? dec(o) : null; }

/* ---------- route math ---------- */
function routeInfo(dateStr){
  const d = parseYmd(dateStr), wd = d.getDay();
  if (wd === 0 || wd === 6) return {weekend:true};
  const week = Math.floor((d.getDate()-1)/7) + 1;
  if (week === 5) return {catchup:true, day:wd};
  return {code:`${S.settings.route}-${week}-${wd}`, week, day:wd};
}
function nextWorkday(dateStr){ const d = parseYmd(dateStr); do { d.setDate(d.getDate()+1); } while (d.getDay() === 0 || d.getDay() === 6); return ymd(d); }
const keyOf = s => s.id || (s.code + '#' + s.n);
const stopByKey = k => S.stops.find(s => keyOf(s) === k);
const newStopId = () => 'i' + uid();
const normText = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
const ADDR_WORD = {st:'street', str:'street', ave:'avenue', rd:'road', dr:'drive', ln:'lane', blvd:'boulevard', ct:'court', hwy:'highway', cir:'circle', pl:'place', ter:'terrace', pkwy:'parkway'};
const normAddr = t => normText(t).split(' ').map(w => ADDR_WORD[w] || w).join(' ');
const nameKey = s => normText(s && s.customer);
const addrKey = s => { const a = [normAddr(s && s.address), normText(s && s.city), normText(s && s.state)].filter(Boolean).join('|'); return a; };
const identKey = s => { const a = addrKey(s), n = nameKey(s); return n && a ? n + '||' + a : ''; };
function allocStopId(used, prefer){
  if (prefer && !used.has(prefer)) { used.add(prefer); return prefer; }
  let id; do { id = newStopId(); } while (used.has(id));
  used.add(id); return id;
}
function remapCustomerKeys(map){
  if (!map || !Object.keys(map).length) return;
  const rk = k => (k && map[k]) ? map[k] : k;
  for (const r of S.records || []) r.key = rk(r.key);
  for (const p of S.pics || []) p.key = rk(p.key);
  for (const c of S.carries || []) c.key = rk(c.key);
  for (const r of S.removed || []) r.id = rk(r.id);
  const remapObj = obj => {
    if (!obj) return obj;
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      const i = k.lastIndexOf('|');
      out[i < 0 ? rk(k) : rk(k.slice(0, i)) + k.slice(i)] = v;
    }
    return out;
  };
  if (S.unhold) S.unhold = remapObj(S.unhold);
  if (S.tin) S.tin = remapObj(S.tin);
}
// Give every customer a permanent id. Safe to run more than once, and safe if the
// phone closes mid-way: nothing is written until the whole state is ready to save.
function migrateState(){
  if (!S) return false;
  let changed = false;
  S.stops = S.stops || [];
  S.records = S.records || [];
  S.carries = S.carries || [];
  const before = S.stops.map(s => ({s, old: (s.id && String(s.id)) || (s.code + '#' + s.n)}));
  const used = new Set();
  for (const s of S.stops) {
    const id = s.id && String(s.id);
    if (id && !used.has(id)) { if (s.id !== id) { s.id = id; changed = true; } used.add(id); }
    else if (s.id) { s.id = ''; changed = true; }
  }
  for (const s of S.stops) {
    if (s.id) continue;
    s.id = allocStopId(used, s.code + '#' + s.n);
    changed = true;
  }
  const map = {};
  for (const {s, old} of before) {
    if (old && old !== s.id && !S.stops.some(x => x.id === old)) map[old] = s.id;
  }
  if (Object.keys(map).length) { remapCustomerKeys(map); changed = true; }
  if (S.v !== STATE_V) { S.v = STATE_V; changed = true; }
  return changed;
}
async function migrateAndSave(){ if (migrateState()) await save(); }
function ensureStopIds(stops){
  const used = new Set();
  for (const s of stops) {
    const id = s.id && String(s.id);
    if (id && !used.has(id)) { s.id = id; used.add(id); }
    else s.id = '';
  }
  for (const s of stops) if (!s.id) s.id = allocStopId(used);
}
// Match spreadsheet rows to customers already on the phone.
// 1) same permanent id (from Save route file)
// 2) same name + address
// 3) unique name, if the address changed
// 4) unique address, if the name changed
// Same name at a different address stays two customers unless that name is unique.
function matchImportStops(oldStops, newStops){
  const usedOld = new Set(), matchOf = new Array(newStops.length).fill(-1);
  const take = (ni, oi) => { if (oi < 0 || usedOld.has(oi) || matchOf[ni] >= 0) return false; matchOf[ni] = oi; usedOld.add(oi); return true; };
  for (let ni = 0; ni < newStops.length; ni++) {
    const id = newStops[ni].id && String(newStops[ni].id);
    if (!id) continue;
    take(ni, oldStops.findIndex((s, i) => !usedOld.has(i) && s.id === id));
  }
  for (let ni = 0; ni < newStops.length; ni++) {
    if (matchOf[ni] >= 0) continue;
    const k = identKey(newStops[ni]); if (!k) continue;
    const hits = [];
    oldStops.forEach((s, i) => { if (!usedOld.has(i) && identKey(s) === k) hits.push(i); });
    if (hits.length === 1) take(ni, hits[0]);
    else if (hits.length > 1) {
      const N = newStops[ni];
      hits.sort((a, b) => {
        const A = oldStops[a], B = oldStops[b];
        return (A.code === N.code ? 0 : 1) - (B.code === N.code ? 0 : 1) || Math.abs(A.n - N.n) - Math.abs(B.n - N.n);
      });
      take(ni, hits[0]);
    }
  }
  const uniquePair = (keyFn, need) => {
    const news = {}, olds = {};
    newStops.forEach((s, ni) => { if (matchOf[ni] >= 0) return; const k = keyFn(s); if (!k || (need && !need(s))) return; (news[k] = news[k] || []).push(ni); });
    oldStops.forEach((s, oi) => { if (usedOld.has(oi)) return; const k = keyFn(s); if (!k || (need && !need(s))) return; (olds[k] = olds[k] || []).push(oi); });
    for (const [k, nis] of Object.entries(news)) { const ois = olds[k] || []; if (nis.length === 1 && ois.length === 1) take(nis[0], ois[0]); }
  };
  uniquePair(nameKey);
  uniquePair(addrKey, s => !!normAddr(s.address));
  return matchOf;
}
const recFor = (k, date) => S.records.filter(r => r.key === k && r.date === date).pop();
// done earlier in the same month (pulled forward) -> shows as already serviced on its own day
const earlyFor = (k, date) => S.records.filter(r => r.key === k && r.date !== date && r.date.slice(0,7) === date.slice(0,7) && ['RS','AS'].includes(r.status)).pop();
const stateFor = (k, date) => { const r = recFor(k, date); if (r) return {status:r.status, r}; const e = earlyFor(k, date); return e ? {status:'AS', early:e} : null; };

/* ---------- RNS bring-back and hold-for-today ---------- */
// RNS by its own settings (yearly skip months or a one-time "back on" month)
const rnsOn = (s, date) => s.skip.includes(MON[parseYmd(date).getMonth()]) || !!(s.rnsUntil && date.slice(0,7) < s.rnsUntil);
// brought back: serviced anyway through s.backThru (YYYY-MM); the yearly skip months stay as they are
const backOn = (s, date) => !!(s.backThru && date.slice(0,7) <= s.backThru);
const unholdKey = (s, date) => keyOf(s) + '|' + date;
const unheld = (s, date) => !!(S.unhold && S.unhold[unholdKey(s, date)]);
const ymLabel = ym => MON[+ym.slice(5,7) - 1] + (ym.slice(0,4) !== todayStr().slice(0,4) ? ' ' + ym.slice(0,4) : '');
// last month of this RNS stretch: end of the run of skip months, or the month before "RNS until"
function rnsEnd(s, date){
  let y = +date.slice(0,4), mi = +date.slice(5,7) - 1;
  if (s.skip.includes(MON[mi])) {
    for (let i = 0; i < 11; i++) { const nm = (mi + 1) % 12; if (!s.skip.includes(MON[nm])) break; if (nm === 0) y++; mi = nm; }
    return `${y}-${pad(mi+1)}`;
  }
  if (s.rnsUntil) { const [ry, rm] = s.rnsUntil.split('-').map(Number), d = new Date(ry, rm - 2, 1); return ymd(d).slice(0,7); }
  return date.slice(0,7);
}

function todayItems(date){
  const info = routeInfo(date);
  let route = [], skipped = [], held = [];
  if (info.code) for (const s of S.stops.filter(s => s.code === info.code).sort((a,b) => a.n - b.n)) {
    if (s.hold && !unheld(s, date)) held.push(s);
    else if (rnsOn(s, date) && !backOn(s, date)) skipped.push(s);
    else route.push(s);
  }
  const carried = S.carries.filter(c => (c.to && c.to !== 'catchup' && c.to <= date) || (info.catchup && c.to === 'catchup'))
    .map(c => ({c, s:stopByKey(c.key)})).filter(x => x.s && !route.includes(x.s));
  // stops already handled today (moved away by NS) still show so the day reads right
  const items = [...route.map(s => ({s})), ...carried];
  for (const r of S.records.filter(r => r.date === date)) if (!items.some(i => keyOf(i.s) === r.key)) { const s = stopByKey(r.key); if (s) items.push({s, c:{fromCode:r.fromCode, fromDate:'', reason:'', bumps:0, past:true}}); }
  return {info, items, skipped, held};
}
