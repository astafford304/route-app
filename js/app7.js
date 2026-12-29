"use strict";
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
/* ---------- full backup & restore ----------
   One file with everything: customers, every visit record, carry-overs, products,
   reminders, settings and all photos. Locked with the PIN you have when you make it
   (AES-GCM, key from the PIN via PBKDF2), so the file is useless to anyone without it.
   File layout: "RTBK" + version(1) + salt(16) + iv(12) + encrypted body.
   Body: 4-byte length + JSON {state, photos:[{id,off,len}]} + photo bytes. */

const BK_MAGIC = [82, 84, 66, 75]; // "RTBK"
const BK_ITER = 250000;
const DAY_MS = 86400000;

async function bkKey(pin, salt){
  const base = await crypto.subtle.importKey('raw', te.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2', salt, iterations:BK_ITER, hash:'SHA-256'}, base, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
}
async function photoIds(){
  if (DEMO) return Object.keys(MEM);
  const keys = await kv('readonly', s => s.getAllKeys());
  return (keys || []).filter(k => typeof k === 'string' && k.startsWith('p:')).map(k => k.slice(2));
}

async function makeBackup(){
  if (!PIN && !DEMO) return toast('Unlock with your PIN first');
  toast('Building backup…');
  const ids = await photoIds(), parts = [], index = [];
  let off = 0;
  for (const id of ids) { const b = await loadPhoto(id); if (!b) continue; index.push({id, off, len:b.length}); parts.push(b); off += b.length; }
  const made = new Date().toISOString();
  const head = te.encode(JSON.stringify({app:'route', v:1, made, state:S, photos:index}));
  const body = new Uint8Array(4 + head.length + off);
  new DataView(body.buffer).setUint32(0, head.length);
  body.set(head, 4);
  let p = 4 + head.length; for (const b of parts) { body.set(b, p); p += b.length; }
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv}, await bkKey(PIN || '0000', salt), body));
  const out = new Uint8Array(5 + 16 + 12 + ct.length);
  out.set(BK_MAGIC, 0); out[4] = 1; out.set(salt, 5); out.set(iv, 21); out.set(ct, 33);
  const file = new File([out], `route-backup-${todayStr()}.rbak`, {type:'application/octet-stream'});
  const mark = async () => { S.lastBackup = Date.now(); await save(); render(); };
  try { if (navigator.canShare && navigator.canShare({files:[file]})) { await navigator.share({files:[file], title:file.name}); await mark(); toast('Backup made'); return; } }
  catch (x) { if (x.name === 'AbortError') return toast('Backup not saved'); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  await mark(); toast('Backup saved');
}

async function openBackup(buf, pin){
  const u = new Uint8Array(buf);
  if (u.length < 50 || BK_MAGIC.some((b, i) => u[i] !== b)) throw new Error('notbackup');
  if (u[4] !== 1) throw new Error('newer');
  let body;
  try { body = new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM', iv:u.slice(21, 33)}, await bkKey(pin, u.slice(5, 21)), u.slice(33))); }
  catch (x) { throw new Error('pin'); }
  const len = new DataView(body.buffer).getUint32(0);
  const head = JSON.parse(td.decode(body.subarray(4, 4 + len)));
  if (head.app !== 'route' || !head.state || !Array.isArray(head.state.stops)) throw new Error('notbackup');
  const base = 4 + len;
  head.getPhoto = x => body.slice(base + x.off, base + x.off + x.len);
  return head;
}

async function doRestore(){
  const b = V.rst && V.rst.open; if (!b) return;
  toast('Restoring…');
  for (const id of await photoIds()) { if (DEMO) delete MEM[id]; else await kdel('p:' + id); }
  for (const x of b.photos) await savePhoto(x.id, b.getPhoto(x));
  S = b.state;
  migrateState();
  S.lastBackup = Date.parse(b.made) || Date.now();
  await save();
  const n = b.photos.length;
  V.rst = null;
  toast(`Restored ${plural(S.stops.length, 'customer')}, ${plural(S.records.length, 'record')}, ${plural(n, 'photo')}`);
  go('today');
}

function ago(t){
  if (!t) return 'never';
  const d = Math.floor((Date.now() - t) / DAY_MS);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}
function backupDue(){
  if (!S || (!S.records.length && !S.stops.length)) return false;
  return !S.lastBackup || Date.now() - S.lastBackup > 7 * DAY_MS;
}

function backupCard(){
  const r = V.rst || {};
  let restore;
  if (r.open) {
    const b = r.open, n = b.photos.length, made = new Date(b.made);
    restore = `<div class="banner">Backup from <b>${esc(nice(ymd(made)))}</b>: ${plural(b.state.stops.length, 'customer')}, ${plural(b.state.records.length, 'record')}, ${plural(n, 'photo')}.<br>This <b>replaces everything</b> on this phone with what's in the backup.</div>
      <div class="g2"><button class="btn" data-act="rstno">Cancel</button><button class="btn pri" data-act="rstgo">Restore it</button></div>`;
  } else if (r.buf) {
    restore = `<div class="muted">${esc(r.name)}: enter the PIN you had when you made this backup.</div>
      <input id="rstpin" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="Backup PIN" aria-label="Backup PIN">
      <div class="err">${esc(r.err || '')}</div>
      <div class="g2"><button class="btn" data-act="rstno">Cancel</button><button class="btn pri" data-act="rstpin">Open backup</button></div>`;
  } else {
    restore = `<label class="btn" for="rst">Restore from a backup</label><input id="rst" type="file" hidden>
      <div class="muted">Pick a route-backup file. You'll see what's in it before anything changes.</div>`;
  }
  return `<div class="card"><div class="lbl">FULL BACKUP &amp; RESTORE</div>
    <div class="muted">Last full backup: <b style="color:${backupDue() ? 'var(--redt)' : 'inherit'}">${ago(S.lastBackup)}</b>. One file with everything: customers, every visit, carry-overs, products and photos, locked with your PIN.</div>
    <button class="btn pri" data-act="backup">Make full backup</button>
    <div class="muted">Save it to OneDrive or Files, then keep it in the Backups folder on your PC. Do it every Friday.</div>
    ${restore}</div>`;
}

/* add the card to Settings and a reminder to Today, without touching the other files */
const _viewSettings = viewSettings;
viewSettings = function(){
  const h = _viewSettings(), at = h.indexOf('<div class="card"><div class="lbl">SECURITY');
  return at < 0 ? h : h.slice(0, at) + backupCard() + h.slice(at);
};
const _viewToday = viewToday;
viewToday = function(){
  const h = _viewToday(), at = h.indexOf('<div class="wrap">');
  if (at < 0) return h;
  let note = '';
  if (!S.stops.length && !S.records.length) note = `<button class="banner" data-act="gosettings" style="width:100%;text-align:left">New phone or reinstalled? Tap here, then <b>Restore from a backup</b>.</button>`;
  else if (backupDue()) note = `<button class="banner" data-act="gosettings" style="width:100%;text-align:left;color:var(--redt)">No full backup ${S.lastBackup ? 'in ' + ago(S.lastBackup).replace(' ago', '') : 'yet'}. Tap to make one.</button>`;
  const p = at + '<div class="wrap">'.length;
  return h.slice(0, p) + note + h.slice(p);
};

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b || !S) return;
  const a = b.dataset.act;
  if (a === 'backup') return makeBackup();
  if (a === 'gosettings') return go('settings');
  if (a === 'rstno') { V.rst = null; return render(); }
  if (a === 'rstgo') return doRestore();
  if (a === 'rstpin') {
    const pin = ($('#rstpin') || {}).value || '';
    if (!pin) { V.rst.err = 'Enter the PIN'; return render(); }
    try { V.rst.open = await openBackup(V.rst.buf, pin); V.rst.err = ''; }
    catch (x) {
      V.rst.err = x.message === 'pin' ? 'Wrong PIN for this backup' : x.message === 'newer' ? 'This backup is from a newer version of the app' : 'That file isn\'t a route backup';
      if (x.message !== 'pin') V.rst = {err:V.rst.err};
    }
    render();
    if (V.rst && V.rst.err && !V.rst.open && V.rst.buf) { const i = $('#rstpin'); if (i) i.focus(); }
    if (V.rst && !V.rst.buf && V.rst.err) { toast(V.rst.err); V.rst = null; }
  }
});
document.addEventListener('change', async e => {
  if (!S || e.target.id !== 'rst' || !e.target.files[0]) return;
  const f = e.target.files[0];
  V.rst = {name:f.name, buf:await f.arrayBuffer()};
  render();
  const i = $('#rstpin'); if (i) i.focus();
});
