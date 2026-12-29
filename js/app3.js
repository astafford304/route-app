/* ---------- lock / unlock ---------- */
let FACE = null, PIN = null;
async function unlockWith(p){
  const meta = await kget('meta');
  KEY = await deriveKey(p, meta.salt);
  try { await dec(meta.check); } catch(x) { KEY = null; return false; }
  const st = await kget('state');
  S = st ? JSON.parse(td.decode(await dec(st))) : blank();
  FACE = meta.face || null;
  await migrateAndSave();
  return true;
}
/* Face ID: a passkey on this phone with the PRF extension. Face ID unlocks a secret that decrypts the PIN,
   and the PIN then makes the data key as usual. Nothing leaves the phone. */
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function prfKey(bytes){ return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', bytes), 'AES-GCM', false, ['encrypt','decrypt']); }
async function faceSetup(){
  if (!window.PublicKeyCredential) throw new Error('This phone can\'t do passkeys.');
  const salt = crypto.getRandomValues(new Uint8Array(32));
  const cred = await navigator.credentials.create({publicKey:{
    rp:{name:'Route'}, user:{id:crypto.getRandomValues(new Uint8Array(16)), name:'Route app', displayName:(S.settings.name || 'Route') + ' - Route app'},
    challenge:crypto.getRandomValues(new Uint8Array(32)), pubKeyCredParams:[{type:'public-key', alg:-7}, {type:'public-key', alg:-257}],
    authenticatorSelection:{authenticatorAttachment:'platform', userVerification:'required', residentKey:'preferred'}, timeout:60000,
    extensions:{prf:{eval:{first:salt}}}}});
  const ext = cred.getClientExtensionResults ? cred.getClientExtensionResults() : {};
  if (!ext.prf || ext.prf.enabled === false) throw new Error('This phone\'s Face ID can\'t protect the key yet (needs a newer iOS).');
  let out = ext.prf.results && ext.prf.results.first;
  const id = new Uint8Array(cred.rawId);
  if (!out) out = await faceEval(id, salt);
  const k = await prfKey(out), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM', iv}, k, te.encode(PIN)));
  const meta = await kget('meta'); meta.face = {id:b64(id), salt:b64(salt), iv, ct}; await kset('meta', meta); FACE = meta.face;
}
async function faceEval(id, salt){
  const a = await navigator.credentials.get({publicKey:{challenge:crypto.getRandomValues(new Uint8Array(32)), allowCredentials:[{type:'public-key', id}], userVerification:'required', timeout:60000, extensions:{prf:{eval:{first:salt}}}}});
  const ext = a.getClientExtensionResults ? a.getClientExtensionResults() : {};
  if (!ext.prf || !ext.prf.results || !ext.prf.results.first) throw new Error('Face ID gave no key');
  return ext.prf.results.first;
}
async function faceGetPin(){
  const f = FACE; const out = await faceEval(unb64(f.id), unb64(f.salt));
  const k = await prfKey(out);
  return td.decode(await crypto.subtle.decrypt({name:'AES-GCM', iv:f.iv}, k, f.ct));
}
async function start(){
  if (DEMO) { S = DEMO.state; migrateState(); V = {view:'today', date:DEMO.date}; render(); return; }
  if (!window.crypto || !crypto.subtle || !window.indexedDB) { app.innerHTML = '<div class="lock"><h1>Route</h1><div class="err">This browser can\'t run the app securely. Open it in Safari over https.</div></div>'; return; }
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch(e){}
  let meta = null; try { meta = await kget('meta'); } catch(e){}
  FACE = meta && meta.face || null;
  app.innerHTML = viewLock(!meta); bindLock(!meta);
}
function bindLock(setup){
  $('#lockf').addEventListener('submit', async e => {
    e.preventDefault();
    const p = $('#pin').value.trim(), er = $('#perr');
    if (!/^\d{4,8}$/.test(p)) { er.textContent = 'Use 4 to 8 digits.'; return; }
    er.textContent = 'Working…';
    try {
      if (setup) {
        if (p !== $('#pin2').value.trim()) { er.textContent = 'PINs don\'t match.'; return; }
        const salt = crypto.getRandomValues(new Uint8Array(16));
        KEY = await deriveKey(p, salt);
        await kset('meta', {salt, check: await enc(te.encode('ok'))});
        S = blank(); await save();
      } else {
        if (!await unlockWith(p)) { er.textContent = 'Wrong PIN.'; $('#pin').value=''; return; }
      }
      PIN = p; V = {view:'today', date:todayStr()}; touch(); render();
    } catch(x) { er.textContent = 'Something went wrong: ' + x.message; }
  });
  const fb = $('#faceBtn');
  if (fb) fb.addEventListener('click', async () => {
    const er = $('#perr'); er.textContent = '';
    try { const p = await faceGetPin(); if (!p || !await unlockWith(p)) throw new Error('no match'); PIN = p; V = {view:'today', date:todayStr()}; touch(); render(); }
    catch (x) { er.textContent = x.name === 'NotAllowedError' ? 'Face ID was cancelled. Use your PIN.' : 'Face ID didn\'t work. Use your PIN.'; }
  });
  setTimeout(() => $('#pin') && $('#pin').focus(), 50);
}
function lock(){ if (DEMO) return toast('Demo: the real app locks here and asks for your PIN'); S = null; KEY = null; PIN = null; pendingPhoto = null; pendingURL = null; app.innerHTML = viewLock(false); bindLock(false); }
let last = Date.now(), hiddenAt = 0;
const touch = () => { last = Date.now(); };
['pointerdown','keydown'].forEach(ev => document.addEventListener(ev, touch, {passive:true}));
setInterval(() => { if (S && Date.now() - last > 5*60*1000) lock(); }, 15000);
document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else if (S && hiddenAt && Date.now() - hiddenAt > 5*60*1000) lock(); });

/* ---------- actions ---------- */
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]'); if (!el || !S) return;
  const a = el.dataset.act, d = el.dataset;
  if (a === 'nav') return go(d.v, {wipe:false, importNote:'', opt:null, reorder:false});
  if (a === 'today') return go('today', {date:todayStr()});
  if (a === 'stop') return go('stop', {k:d.k, tpl:'way', eta:20, who:null});
  if (a === 'customer') return go('customer', {k:d.k});
  if (a === 'done') { pendingPhoto = null; pendingURL = null; return go('done', {k:d.k, form:null}); }
  if (a === 'ns') return go('ns', {k:d.k, nsf:null});
  if (a === 'who') { V.who = +d.i; return render(); }
  if (a === 'tpl') { V.tpl = d.t; return render(); }
  if (a === 'eta') { V.eta = +d.e; return render(); }
  if (a === 'lock') return lock();
  if (a === 'fstatus') { keepForm(); V.form.status = d.s; return render(); }
  if (a === 'farea') { keepForm(); const f = V.form.areas, i = f.indexOf(d.a); i < 0 ? f.push(d.a) : f.splice(i,1); return render(); }
  if (a === 'savedone') return saveDone();
  if (a === 'fsvc') { keepForm(); V.form.svc = d.v; return render(); }
  if (a === 'fpay') { keepForm(); V.form.pay = d.v; return render(); }
  if (a === 'fmeth') { keepForm(); V.form.method = d.v; return render(); }
  if (a === 'frowadd') { keepForm(); V.form.rows.push({product:'',epa:'',qty:'',equip:''}); return render(); }
  if (a === 'frowdel') { keepForm(); V.form.rows.splice(+d.i, 1); return render(); }
  if (a === 'proddel') { S.products.splice(+d.i, 1); await save(); return render(); }
  if (a === 'nsr') { keepNS(); V.nsf.reason = V.nsf.reason === d.r ? '' : d.r; return render(); }
  if (a === 'savens') return saveNS();
  if (a === 'sample') { S.stops = SAMPLE(); migrateState(); await save(); toast('Sample route loaded'); return go('today'); }
  if (a === 'savesettings') { S.settings.name = $('#sname').value.trim(); S.settings.company = $('#sco').value.trim(); S.settings.route = parseInt($('#sroute').value) || S.settings.route; await save(); return toast('Saved'); }
  if (a === 'export') return exportAll();
  if (a === 'week') return weekClick();
  if (a === 'wkgo') return sendWeek();
  if (a === 'wkno') { V.wk = null; return render(); }
  if (a === 'wkbk') { V.wk = null; render(); return makeBackup(); }
  if (a === 'reorder') { V.reorder = !V.reorder; return render(); }
  if (a === 'offtog') { V.offOpen = !V.offOpen; V.bb = null; return render(); }
  if (a === 'bbsel') { V.bb = V.bb === d.k ? null : d.k; return render(); }
  if (a === 'bbcancel') { V.bb = null; return render(); }
  if (a === 'bbset' || a === 'bbpick') {
    const s = stopByKey(d.k); if (!s) return;
    const m = a === 'bbpick' ? ($('#bbm').value || '') : d.m;
    if (!/^\d{4}-\d{2}$/.test(m) || m < V.date.slice(0,7)) { const er = $('#bberr'); if (er) er.textContent = 'Pick this month or a later one.'; return; }
    s.backThru = m; s.editedT = Date.now(); V.bb = null; await save();
    toast(`${s.customer} back on through ${ymLabel(m)}`); return render();
  }
  if (a === 'bbundo') { const s = stopByKey(d.k); if (!s) return; s.backThru = ''; s.editedT = Date.now(); await save(); toast(`${s.customer} back to RNS`); return render(); }
  if (a === 'unhold' || a === 'unholdundo') {
    const s = stopByKey(d.k); if (!s) return;
    S.unhold = S.unhold || {};
    for (const x of Object.keys(S.unhold)) if (x.split('|').pop() < todayStr()) delete S.unhold[x];
    if (a === 'unhold') { S.unhold[unholdKey(s, V.date)] = true; V.bb = null; } else delete S.unhold[unholdKey(s, V.date)];
    await save(); toast(a === 'unhold' ? `${s.customer} off hold for today` : `${s.customer} back on hold`); return render();
  }
  if (a === 'mv') return moveStop(d.k, +d.d);
  if (a === 'pinhere') return pinHere(d.k);
  if (a === 'geocode') return geocodeAll();
  if (a === 'optimize') return optimize();
  if (a === 'useorder') return useOrder();
  if (a === 'gmaps') return openGoogle();
  if (a === 'mapstop') return go('stop', {k:d.k, tpl:'way', eta:20, who:null});
  if (a === 'faceon') { try { await faceSetup(); toast('Face ID is on'); } catch (x) { toast(x.name === 'NotAllowedError' ? 'Face ID setup cancelled' : x.message); } return render(); }
  if (a === 'faceoff') { const m = await kget('meta'); delete m.face; await kset('meta', m); FACE = null; toast('Face ID is off'); return render(); }
  if (a === 'add') return go('edit', {k:null, ef:null, delAsk:false});
  if (a === 'edit') return go('edit', {k:d.k, ef:null, delAsk:false});
  if (a === 'efmon') { keepEdit(); const sk = V.ef.skip, i = sk.indexOf(d.m); i < 0 ? sk.push(d.m) : sk.splice(i,1); return render(); }
  if (a === 'saveedit') return saveEdit();
  if (a === 'delask') { keepEdit(); V.delAsk = true; return render(); }
  if (a === 'delno') { keepEdit(); V.delAsk = false; return render(); }
  if (a === 'delyes') return deleteCustomer();
  if (a === 'saveroute') return saveRouteFile();
  if (a === 'wipe1') { V.wipe = true; return render(); }
  if (a === 'wipe0') { V.wipe = false; return render(); }
  if (a === 'wipe2') { await kclear(); S = null; KEY = null; return start(); }
});
document.addEventListener('change', async e => {
  if (!S) return;
  const t = e.target;
  if (t.id === 'dpick' && t.value) return go('today', {date:t.value, bb:null, wk:null});
  if (t.dataset.act === 'nsmove') { keepNS(); V.nsf.move = t.value; return render(); }
  if (t.id === 'cam' && t.files[0]) return takePhoto(t.files[0]);
  if (t.id === 'pic' && t.files[0]) return addPic(t.files[0]);
  if (t.id === 'shop') { S.settings.shop = t.value.trim(); delete S.settings.shopLL; await save(); return; }
  if (t.id === 'imp' && t.files[0]) return importFile(t.files[0]);
});
document.addEventListener('change', e => { const m = /^fp_(\d+)$/.exec(e.target.id || ''); if (!m || !S) return; const p = (S.products || []).find(x => x.name.toLowerCase() === e.target.value.trim().toLowerCase()); const ep = $('#fe_' + m[1]); if (p && ep && !ep.value) ep.value = p.epa || ''; });
document.addEventListener('input', e => { if (e.target.id === 'cq') { V.q = e.target.value; const pos = e.target.selectionStart; render(); const q = $('#cq'); q.focus(); q.setSelectionRange(pos, pos); } });
// the date label opens the hidden picker
document.addEventListener('click', e => { if (e.target.closest('label[for=dpick]')) { const p = $('#dpick'); try { p.showPicker(); } catch(x) { p.style.pointerEvents='auto'; p.focus(); p.click(); } } });

function keepForm(){
  const f = V.form; if (!f) return;
  const v = id => { const el = $('#' + id); return el ? el.value : null; };
  if (v('fnotes') != null) f.notes = v('fnotes');
  if (v('ftin') != null) f.timeIn = v('ftin'); if (v('ftout') != null) f.timeOut = v('ftout');
  if (v('fsvco') != null) f.svcOther = v('fsvco'); if (v('fpaid') != null) f.paid = v('fpaid'); if (v('fchk') != null) f.checkNo = v('fchk').trim();
  (f.rows || []).forEach((r, i) => {
    if (v('fp_' + i) == null) return;
    const name = v('fp_' + i).trim(), known = (S.products || []).find(p => p.name.toLowerCase() === name.toLowerCase());
    if (name !== r.product && known && !v('fe_' + i).trim()) r.epa = known.epa; else r.epa = v('fe_' + i).trim();
    r.product = name; r.qty = v('fq_' + i).trim(); r.equip = v('fq2_' + i).trim();
  });
}
function keepNS(){ if (!V.nsf) return; const r = $('#nsreason'), p = $('#nspick'); if (r && r.value.trim()) V.nsf.reason = r.value.trim(); if (p) V.nsf.pick = p.value; }

async function takePhoto(file){
  try {
    const bmp = await createImageBitmap(file);
    const sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width*sc); c.height = Math.round(bmp.height*sc);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    // re-drawing on a canvas throws away all photo metadata, including GPS location
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.72));
    pendingPhoto = new Uint8Array(await blob.arrayBuffer());
    if (pendingURL) URL.revokeObjectURL(pendingURL);
    pendingURL = URL.createObjectURL(blob);
    keepForm(); render();
  } catch(x) { toast('Couldn\'t read that photo'); }
}

async function saveDone(){
  keepForm();
  const s = stopByKey(V.k), f = V.form, id = uid();
  const rows = f.rows.filter(r => r.product || r.qty);
  S.products = S.products || [];
  for (const r of rows) if (r.product) { const p = S.products.find(x => x.name.toLowerCase() === r.product.toLowerCase()); if (!p) S.products.push({name:r.product, epa:r.epa}); else if (r.epa && !p.epa) p.epa = r.epa; }
  const amt = Number(s.amount) || 0, paid = f.pay === 'COD' ? (parseFloat(f.paid) || 0) : 0;
  const rec = {id, key:V.k, customer:s.customer, fromCode:s.code, date:V.date, t:Date.now(), status:f.status, areas:[...f.areas], notes:f.notes.trim(), photo:!!pendingPhoto,
    timeIn:f.timeIn, timeOut:f.timeOut, svc:f.svc === 'Other' ? (f.svcOther.trim() || 'Other') : f.svc, rows, pay:f.pay, paid, method:f.pay === 'COD' ? f.method : '', checkNo:f.pay === 'COD' && f.method === 'Check' ? (f.checkNo || '') : '', balance:f.pay === 'COD' ? Math.max(0, amt - paid) : null,
    product:rows.map(r => [r.product, r.epa && 'EPA ' + r.epa, r.qty, r.equip].filter(Boolean).join(' ')).join('; ')};
  if (pendingPhoto) await savePhoto(id, pendingPhoto);
  S.records = S.records.filter(r => !(r.key === V.k && r.date === V.date));
  S.records.push(rec);
  S.carries = S.carries.filter(c => c.key !== V.k);   // served, so nothing to carry anymore
  await save(); pendingPhoto = null; pendingURL = null;
  toast(f.status === 'RS' ? 'Saved. Nice work.' : 'Saved as ' + f.status);
  go('today');
}

async function saveNS(){
  keepNS();
  const s = stopByKey(V.k), f = V.nsf;
  const prev = S.carries.find(c => c.key === V.k);
  const to = f.move === 'next' ? nextWorkday(V.date) : f.move === 'pick' ? f.pick : f.move === 'catchup' ? 'catchup' : null;
  if (f.move === 'pick' && (!f.pick || f.pick <= V.date)) return toast('Pick a day after today');
  S.records = S.records.filter(r => !(r.key === V.k && r.date === V.date));
  S.records.push({id:uid(), key:V.k, customer:s.customer, fromCode:s.code, date:V.date, t:Date.now(), status:'NS', reason:f.reason, photo:false});
  S.carries = S.carries.filter(c => c.key !== V.k);
  if (to) S.carries.push({key:V.k, fromCode:prev ? prev.fromCode : s.code, fromDate:V.date, reason:f.reason, to, bumps:(prev ? prev.bumps : 0) + 1});
  await save();
  toast(to ? 'NS saved. Moved to ' + (to === 'catchup' ? 'catch-up day' : nice(to)) : 'NS saved');
  go('today');
}
/* ---------- import (.xlsx or .csv) ---------- */
async function unzip(buf){
  const u = new Uint8Array(buf), dv = new DataView(buf), files = {};
  let e = u.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Not an Excel file');
  let off = dv.getUint32(e+16, true); const n = dv.getUint16(e+10, true);
  for (let i = 0; i < n; i++) {
    const nl = dv.getUint16(off+28, true), xl = dv.getUint16(off+30, true), cl = dv.getUint16(off+32, true);
    files[td.decode(u.subarray(off+46, off+46+nl))] = {m:dv.getUint16(off+10, true), cs:dv.getUint32(off+20, true), lh:dv.getUint32(off+42, true)};
    off += 46 + nl + xl + cl;
  }
  return async name => {
    const f = files[name]; if (!f) return null;
    const st = f.lh + 30 + dv.getUint16(f.lh+26, true) + dv.getUint16(f.lh+28, true);
    const data = u.subarray(st, st + f.cs);
    if (f.m === 0) return td.decode(data);
    return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
}
const xml = s => new DOMParser().parseFromString(s, 'application/xml');
const colIdx = r => { let n = 0; for (const ch of r.replace(/\d+/g,'')) n = n*26 + ch.charCodeAt(0) - 64; return n - 1; };
async function readXlsx(buf, want = 'stops'){
  const get = await unzip(buf);
  const wb = xml(await get('xl/workbook.xml')), rels = xml(await get('xl/_rels/workbook.xml.rels'));
  const sheets = [...wb.getElementsByTagName('sheet')];
  const sh = sheets.find(x => x.getAttribute('name').toLowerCase() === want) || (want === 'stops' ? sheets[0] : null);
  if (!sh) return null;
  const rid = sh.getAttribute('r:id');
  const rel = [...rels.getElementsByTagName('Relationship')].find(x => x.getAttribute('Id') === rid);
  let target = rel.getAttribute('Target'); target = target.startsWith('/') ? target.slice(1) : 'xl/' + target;
  const ssx = await get('xl/sharedStrings.xml');
  const ss = ssx ? [...xml(ssx).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
  const rows = [];
  for (const row of xml(await get(target)).getElementsByTagName('row')) {
    const r = [];
    for (const c of row.getElementsByTagName('c')) {
      const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0];
      let val = '';
      if (t === 's') val = ss[+v.textContent] ?? '';
      else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
      else if (v) val = v.textContent;
      r[colIdx(c.getAttribute('r'))] = val;
    }
    rows[+row.getAttribute('r') - 1] = r;
  }
  return rows.filter(Boolean);
}
function readCsv(text){
  const rows = []; let r = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i+1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { r.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i+1] === '\n') i++; r.push(f); rows.push(r); r = []; f = ''; }
    else f += ch;
  }
  if (f || r.length) { r.push(f); rows.push(r); }
  return rows;
}
function rowsToStops(rows){
  const H = (rows[0] || []).map(h => String(h || '').trim().toLowerCase());
  const col = (...names) => { for (const n of names) { const i = H.indexOf(n); if (i >= 0) return i; } return -1; };
  const C = {code:col('route code'), route:col('route'), week:col('week'), day:col('day'), n:col('stop #','stop'), cust:col('customer','customer name'), amt:col('amount','amt'),
    addr:col('address'), city:col('city'), st:col('state'), ins:col('target pests / instructions','target insects/special instructions','instructions'),
    c1:col('contact 1 name'), p1:col('phone 1','phone #s','phone'), c2:col('contact 2 name'), p2:col('phone 2'), notes:col('notes'), call:col('call first'),
    days:col('days only'), skip:col('skip months'), rns:col('rns until'), back:col('service thru'), hold:col('on hold'), flag:col('flag (* column)','flag'), id:col('id'), added:col('added'), lat:col('lat'), lng:col('lng')};
  if (C.cust < 0) throw new Error('Couldn\'t find a Customer column');
  const g = (r, i) => i < 0 ? '' : String(r[i] ?? '').trim();
  const out = [];
  for (const r of rows.slice(1)) {
    const cust = g(r, C.cust); if (!cust) continue;
    let code = g(r, C.code);
    if (!code && g(r, C.route)) code = `${g(r,C.route)}-${g(r,C.week)}-${g(r,C.day)}`;
    if (!code) continue;
    const contacts = [[g(r,C.c1), g(r,C.p1)], [g(r,C.c2), g(r,C.p2)]].filter(([a,b]) => a || b).map(([name, phone]) => ({name, phone}));
    out.push({code, n:parseInt(g(r,C.n)) || out.filter(s => s.code === code).length + 1, customer:cust, amount:parseFloat(g(r,C.amt).replace(/[$,]/g,'')) || 0,
      address:g(r,C.addr), city:g(r,C.city), state:g(r,C.st), instructions:g(r,C.ins), contacts, notes:g(r,C.notes),
      call:/^y/i.test(g(r,C.call)), days:g(r,C.days), skip:g(r,C.skip).split(/[,\s]+/).map(m => m.slice(0,3)).map(m => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase()).filter(m => MON.includes(m)), rnsUntil:(g(r,C.rns).match(/^(\d{4})-(\d{1,2})/) || []).slice(1).map((x,i) => i ? x.padStart(2,'0') : x).join('-'), backThru:(g(r,C.back).match(/^(\d{4})-(\d{1,2})/) || []).slice(1).map((x,i) => i ? x.padStart(2,'0') : x).join('-'), hold:g(r,C.hold), flag:g(r,C.flag), id:g(r,C.id), added:g(r,C.added), lat:parseFloat(g(r,C.lat)) || undefined, lng:parseFloat(g(r,C.lng)) || undefined});
  }
  return out;
}
async function importFile(file){
  try {
    const isCsv = /\.csv$/i.test(file.name), buf = isCsv ? null : await file.arrayBuffer();
    const rows = isCsv ? readCsv(await file.text()) : await readXlsx(buf);
    const stops = rowsToStops(rows);
    if (!stops.length) throw new Error('No stops found');
    migrateState();
    const since = S.lastSavedT || 0;
    const matchOf = matchImportStops(S.stops, stops);
    const matchedOld = new Set(matchOf.filter(i => i >= 0));
    const keptAdd = [], keptEdit = [], keptRemove = [];
    for (let i = 0; i < stops.length; i++) {
      const oi = matchOf[i]; if (oi < 0) continue;
      const old = S.stops[oi];
      // customers added on the phone are always kept if the file doesn't have them; edits are kept if made since the last save
      if (old.editedT > since) { stops[i] = old; keptEdit.push(old.customer); }
      else {
        stops[i].id = old.id;
        if (!stops[i].added && old.added) stops[i].added = old.added;
        if (stops[i].lat == null && old.lat != null) { stops[i].lat = old.lat; stops[i].lng = old.lng; }
      }
    }
    for (let oi = 0; oi < S.stops.length; oi++) {
      if (matchedOld.has(oi)) continue;
      const old = S.stops[oi];
      if (String(old.id || '').startsWith('c')) { stops.push(old); keptAdd.push(old.customer); }
    }
    for (const r of (S.removed || []).filter(r => r.t > since)) { const i = stops.findIndex(x => x.id === r.id || keyOf(x) === r.id); if (i >= 0) { keptRemove.push(stops[i].customer); stops.splice(i, 1); } }
    ensureStopIds(stops);
    V.importNote = (keptAdd.length || keptEdit.length || keptRemove.length) ? [
      keptAdd.length ? `Kept ${keptAdd.length} customer${keptAdd.length>1?'s':''} you added on the phone that ${keptAdd.length>1?"weren't":"wasn't"} in this file: ${keptAdd.join(', ')}.` : '',
      keptEdit.length ? `Kept your phone changes for: ${keptEdit.join(', ')}.` : '',
      keptRemove.length ? `Left out ${keptRemove.join(', ')} (you removed ${keptRemove.length>1?'them':'that one'} on the phone).` : '',
      'Tap Save route file so your PC copy has these too.'].filter(Boolean).join(' ') : '';
    S.stops = stops; S.reminders = {};
    if (!isCsv) { const rr = await readXlsx(buf, 'routes'); if (rr) { const H = rr[0].map(h => String(h||'').toLowerCase()); const ci = H.indexOf('route code'), ri = H.indexOf('reminder for this day'); if (ci >= 0 && ri >= 0) for (const r of rr.slice(1)) if (r[ci] && r[ri]) S.reminders[String(r[ci]).trim()] = String(r[ri]).trim(); } }
    await save();
    toast(`Imported ${stops.length} stops`); render();
  } catch(x) { toast('Import failed: ' + x.message); }
}
