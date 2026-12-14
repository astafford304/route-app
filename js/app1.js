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
const blank = () => ({ v:1, settings:{route:2, name:'Aaron', company:'Pest Control Plus'}, stops:[], records:[], carries:[] });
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
