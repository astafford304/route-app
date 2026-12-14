/* ---------- write a .xlsx (no libraries) ---------- */
function writeXLSX(sheets){
  const x = t => String(t ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const L = i => (i >= 26 ? String.fromCharCode(64 + Math.floor(i/26)) : '') + String.fromCharCode(65 + i % 26);
  const cell = (r, i, v, hdr) => v === '' || v == null ? '' : (typeof v === 'number' ? `<c r="${L(i)}${r}"${hdr?' s="1"':''}><v>${v}</v></c>` : `<c r="${L(i)}${r}" t="inlineStr"${hdr?' s="1"':''}><is><t xml:space="preserve">${x(v)}</t></is></c>`);
  const sheetXml = sh => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${sh.widths.map((w, i) => `<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${sh.rows.map((row, ri) => `<row r="${ri+1}">${row.map((v, ci) => cell(ri+1, ci, v, ri === 0)).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  const f = (name, s) => ({name, data:te.encode(s)});
  return zip([
    f('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`),
    f('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    f('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`),
    f('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    f('xl/styles.xml', styles),
    ...sheets.map((s, i) => f(`xl/worksheets/sheet${i+1}.xml`, sheetXml(s)))
  ]);
}
async function saveRouteFile(){
  const H = ['Route code','Route','Week','Day','Stop #','Customer','Amount','Address','City','State','Target pests / instructions','Contact 1 name','Phone 1','Contact 2 name','Phone 2','Notes','Call first','Days only','Skip months','RNS until','Service thru','On hold','Flag (* column)','ID','Added','Lat','Lng'];
  const rows = [H, ...[...S.stops].sort((a,b) => a.code.localeCompare(b.code) || a.n - b.n).map(s => { const [r,w,d] = s.code.split('-').map(Number), c = s.contacts;
    return [s.code, r, w, d, s.n, s.customer, s.amount || 0, s.address, s.city, s.state, s.instructions, (c[0]||{}).name||'', (c[0]||{}).phone||'', (c[1]||{}).name||'', (c[1]||{}).phone||'', s.notes, s.call ? 'Y' : 'N', s.days, s.skip.join(','), s.rnsUntil || '', s.backThru || '', s.hold || '', s.flag || '', keyOf(s), s.added || '', s.lat || '', s.lng || '']; })];
  const codes = [...new Set(S.stops.map(s => s.code))].sort();
  const routes = [['Route code','Reminder for this day'], ...codes.map(c => [c, (S.reminders || {})[c] || ''])];
  const file = new File([writeXLSX([{name:'Stops', rows, widths:[10,6,6,5,6,28,9,30,12,6,46,20,16,20,16,44,8,9,18,10,11,24,22,14,11]}, {name:'Routes', rows:routes, widths:[11,80]}])], 'Route sheets.xlsx', {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const mark = async () => { S.lastSavedT = Date.now(); await save(); };
  try { if (navigator.canShare && navigator.canShare({files:[file]})) { await navigator.share({files:[file], title:'Route sheets'}); await mark(); return; } } catch (x) { if (x.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  await mark(); toast('Route file saved');
}

/* ---------- stop order ---------- */
async function moveStop(k, dir){
  const s = stopByKey(k); if (!s) return;
  const day = S.stops.filter(x => x.code === s.code).sort((a,b) => a.n - b.n);
  const i = day.indexOf(s), j = i + dir; if (j < 0 || j >= day.length) return;
  [day[i], day[j]] = [day[j], day[i]]; day.forEach((x, n) => { x.n = n + 1; x.editedT = Date.now(); });
  await save(); render();
}

/* ---------- photos of problems ---------- */
async function shrink(file){
  const bmp = await createImageBitmap(file), sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width*sc); c.height = Math.round(bmp.height*sc);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', 0.72))).arrayBuffer());
}
async function addPic(file){
  try {
    const bytes = await shrink(file), id = uid();
    await savePhoto(id, bytes);
    (S.pics = S.pics || []).push({id, key:V.k, date:V.date, t:Date.now(), note:''});
    await save(); toast('Photo saved to this customer'); render();
  } catch (x) { toast('Couldn\'t save that photo'); }
}

/* ---------- map locations ---------- */
const here = () => new Promise((res, rej) => { if (!navigator.geolocation) return rej(new Error('no gps')); navigator.geolocation.getCurrentPosition(p => res([p.coords.latitude, p.coords.longitude]), rej, {enableHighAccuracy:true, timeout:15000, maximumAge:60000}); });
async function pinHere(k){
  try { const [lat, lng] = await here(); const s = stopByKey(k); s.lat = lat; s.lng = lng; s.geoFail = false; s.editedT = Date.now(); await save(); toast('Pinned to where you are'); render(); }
  catch (x) { toast('Couldn\'t get your location. Allow location for Route in Settings.'); }
}
async function geocodeOne(q){
  const u = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&viewbox=-82.2,37.7,-80.6,36.8&q=' + encodeURIComponent(q);
  const r = await fetch(u, {headers:{'Accept':'application/json'}}); if (!r.ok) throw new Error('lookup failed');
  const j = await r.json(); return j[0] ? [parseFloat(j[0].lat), parseFloat(j[0].lon)] : null;
}
let geoBusy = false;
async function geocodeAll(){
  if (geoBusy) return; geoBusy = true;
  const todo = S.stops.filter(x => !x.lat && (x.address || '').match(/\d/));
  let ok = 0, miss = 0;
  for (let i = 0; i < todo.length; i++) {
    const s = todo[i];
    V.geo = `Looking up ${i+1} of ${todo.length}: ${s.customer}…`; if (V.view === 'settings') render();
    try {
      const addr = s.address.split(/ & | and /i)[0];
      const ll = await geocodeOne([addr, s.city || 'Bluefield', s.state].filter(Boolean).join(', '));
      if (ll) { s.lat = ll[0]; s.lng = ll[1]; s.geoFail = false; ok++; } else { s.geoFail = true; miss++; }
    } catch (x) { V.geo = 'Lookup stopped (no signal?). Try again later.'; break; }
    await new Promise(r => setTimeout(r, 1100));
  }
  const noNum = S.stops.filter(x => !x.lat && !(x.address || '').match(/\d/)).length;
  if (!V.geo.startsWith('Lookup stopped')) V.geo = `Found ${ok}. ${miss ? miss + ' not found. ' : ''}${noNum ? noNum + ' have no street number. ' : ''}For any that are missing or wrong, open the stop and tap Pin map location while you're there.`;
  await save(); geoBusy = false; render();
}

/* ---------- map of the day (no libraries: OpenStreetMap tiles placed by hand) ---------- */
const llToPx = (lat, lng, z) => { const n = 256 * 2 ** z, r = lat * Math.PI / 180; return [(lng + 180) / 360 * n, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n]; };
const miles = (a, b) => { const R = 3958.8, t = x => x * Math.PI / 180, dLa = t(b[0]-a[0]), dLo = t(b[1]-a[1]); const h = Math.sin(dLa/2)**2 + Math.cos(t(a[0]))*Math.cos(t(b[0]))*Math.sin(dLo/2)**2; return 2 * R * Math.asin(Math.sqrt(h)); };
function dayStops(){ const {items} = todayItems(V.date); return items.filter(i => !recFor(keyOf(i.s), V.date)).map(i => i.s); }
function viewMap(){
  const {info} = todayItems(V.date), all = dayStops(), on = all.filter(s => s.lat), off = all.filter(s => !s.lat);
  const order = V.opt ? V.opt.order : on;
  const dist = list => { let d = 0, prev = V.start || null; for (const s of list) { const p = [s.lat, s.lng]; if (prev) d += miles(prev, p); prev = p; } return d; };
  return `<div class="hdr"><h1>Map</h1><div class="sm">${info.code ? 'Route ' + esc(info.code) : 'Today'} · ${on.length} of ${all.length} stops still to do are on the map</div></div>
  <div class="wrap">
    <div id="mapbox" style="position:relative;height:340px;border-radius:14px;overflow:hidden;background:#1A1A1D;border:1px solid var(--line)"><div class="muted" style="padding:14px">${on.length ? 'Loading map… (needs signal)' : 'No stops on the map yet. Go to Settings → Find locations.'}</div></div>
    <div class="muted" style="font-size:11px">Map © OpenStreetMap contributors</div>
    ${on.length > 1 ? `<button class="btn pri big" data-act="optimize">Suggest the best order</button>` : ''}
    ${V.opt ? `<div class="banner">Suggested order: about ${V.opt.after.toFixed(1)} miles straight-line, vs ${V.opt.before.toFixed(1)} the current way. ${V.opt.from}</div>
      <button class="btn pri" data-act="useorder">Use this order</button>` : ''}
    ${order.length ? `<div class="card"><div class="lbl">${V.opt ? 'SUGGESTED ORDER' : 'STOPS LEFT TODAY'}</div>${order.map((s, i) => `<button class="info contact" data-act="mapstop" data-k="${esc(keyOf(s))}"><span class="name">${i+1}. ${esc(s.customer)}</span><span class="muted">${esc(s.address)}</span></button>`).join('')}</div>` : ''}
    ${order.length > 1 ? '<button class="btn" data-act="gmaps">Open this order in Google Maps</button>' : ''}
    ${off.length ? `<div class="muted">Not on the map: ${off.map(s => esc(s.customer)).join(', ')}. Open the stop and tap Pin map location when you're there.</div>` : ''}
  </div>${nav()}`;
}
function drawMap(){
  const box = $('#mapbox'); if (!box) return;
  const list = (V.opt ? V.opt.order : dayStops().filter(s => s.lat)); if (!list.length) return;
  const pts = list.map(s => [s.lat, s.lng]).concat(V.start ? [V.start] : []);
  const W = box.clientWidth, H = box.clientHeight;
  let z = 16; for (; z > 3; z--) { const xs = pts.map(p => llToPx(p[0], p[1], z)); const w = Math.max(...xs.map(a => a[0])) - Math.min(...xs.map(a => a[0])), h = Math.max(...xs.map(a => a[1])) - Math.min(...xs.map(a => a[1])); if (w < W - 60 && h < H - 60) break; }
  const xs = pts.map(p => llToPx(p[0], p[1], z));
  const cx = (Math.max(...xs.map(a => a[0])) + Math.min(...xs.map(a => a[0]))) / 2, cy = (Math.max(...xs.map(a => a[1])) + Math.min(...xs.map(a => a[1]))) / 2;
  const ox = cx - W/2, oy = cy - H/2;
  let html = '';
  for (let tx = Math.floor(ox/256); tx <= Math.floor((ox+W)/256); tx++) for (let ty = Math.floor(oy/256); ty <= Math.floor((oy+H)/256); ty++)
    html += `<img src="https://tile.openstreetmap.org/${z}/${tx}/${ty}.png" alt="" style="position:absolute;left:${tx*256-ox}px;top:${ty*256-oy}px;width:256px;height:256px;filter:brightness(.8) contrast(1.05)" loading="lazy">`;
  const P = pts.map(p => { const q = llToPx(p[0], p[1], z); return [q[0]-ox, q[1]-oy]; });
  html += `<svg width="${W}" height="${H}" style="position:absolute;left:0;top:0" aria-hidden="true"><polyline points="${(V.start ? [P[P.length-1], ...P.slice(0, list.length)] : P.slice(0, list.length)).map(p => p.join(',')).join(' ')}" fill="none" stroke="#D7192B" stroke-width="3" stroke-dasharray="6 5"/></svg>`;
  if (V.start) html += `<div style="position:absolute;left:${P[P.length-1][0]-9}px;top:${P[P.length-1][1]-9}px;width:18px;height:18px;border-radius:9px;background:#2563eb;border:3px solid #fff" title="Start"></div>`;
  list.forEach((s, i) => { html += `<button data-act="mapstop" data-k="${esc(keyOf(s))}" aria-label="${i+1}. ${esc(s.customer)}" style="position:absolute;left:${P[i][0]-15}px;top:${P[i][1]-15}px;width:30px;height:30px;border-radius:15px;background:#D7192B;color:#fff;border:2px solid #fff;font-weight:700;font-size:13px;padding:0">${i+1}</button>`; });
  box.innerHTML = html;
}

/* ---------- smart stop order: nearest neighbour, then 2-opt (straight-line miles) ---------- */
async function startPoint(){
  try { const p = await here(); return {ll:p, from:'Starting from where you are now.'}; } catch (x) {}
  if (!S.settings.shopLL) { try { const ll = await geocodeOne(S.settings.shop || '32786 Governor G C Peery Hwy, North Tazewell, VA'); if (ll) { S.settings.shopLL = ll; await save(); } } catch (x) {} }
  return S.settings.shopLL ? {ll:S.settings.shopLL, from:'Starting from the shop (location is off).'} : {ll:null, from:'Couldn\'t find a start point, so it starts at your first stop.'};
}
async function optimize(){
  toast('Working out the best order…');
  const st = await startPoint(); V.start = st.ll;
  const stops = dayStops().filter(s => s.lat), P = s => [s.lat, s.lng];
  const len = list => { let d = 0, prev = V.start; for (const s of list) { if (prev) d += miles(prev, P(s)); prev = P(s); } return d; };
  const before = len(stops);
  // nearest neighbour
  const left = [...stops], route = []; let cur = V.start || P(left[0]);
  while (left.length) { let bi = 0, bd = Infinity; left.forEach((s, i) => { const d = miles(cur, P(s)); if (d < bd) { bd = d; bi = i; } }); const s = left.splice(bi, 1)[0]; route.push(s); cur = P(s); }
  // 2-opt
  let better = true;
  while (better) { better = false;
    for (let i = 0; i < route.length - 1; i++) for (let j = i + 1; j < route.length; j++) {
      const cand = [...route.slice(0, i), ...route.slice(i, j + 1).reverse(), ...route.slice(j + 1)];
      if (len(cand) + 1e-9 < len(route)) { route.splice(0, route.length, ...cand); better = true; }
    } }
  V.opt = {order:route, before, after:len(route), from:st.from};
  render();
}
async function useOrder(){
  if (!V.opt) return;
  const code = routeInfo(V.date).code, rank = new Map(V.opt.order.map((s, i) => [s, i]));
  if (code) {
    const day = S.stops.filter(x => x.code === code).sort((a, b) => (rank.has(a) ? rank.get(a) : 999 + a.n) - (rank.has(b) ? rank.get(b) : 999 + b.n));
    day.forEach((x, n) => { x.n = n + 1; x.editedT = Date.now(); });
  }
  V.opt = null; await save(); toast('Stop order saved for this route day'); go('today');
}
function openGoogle(){
  const list = V.opt ? V.opt.order : dayStops().filter(s => s.lat);
  const a = list.map(s => [s.address, s.city, s.state].filter(Boolean).join(', '));
  if (a.length < 2) return;
  const dest = a[a.length - 1], way = a.slice(0, -1).slice(0, 9);
  window.open('https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + encodeURIComponent(dest) + (way.length ? '&waypoints=' + encodeURIComponent(way.join('|')) : ''), '_blank');
}

/* ---------- sample route (made-up customers) ---------- */
function SAMPLE(){
  const r = S.settings.route, mk = (week, day, list) => list.map((x, i) => ({code:`${r}-${week}-${day}`, n:i+1, customer:x[0], amount:x[1], address:x[2], city:'Bluefield', state:x[3], instructions:x[4],
    contacts:x[5], notes:x[6] || '', call:!!x[7], days:x[8] || '', skip:x[9] || [], flag:''}));
  const day = [
    ['Sample, Carol', 35, '100 Example St.', 'WV', 'GP Int & Ext', [{name:'Carol', phone:'555-010-0001'}], 'Dog in backyard'],
    ['Sample Diner', 60, '200 Test Ave.', 'VA', 'Roaches & mice. Kitchen, storage, bait boxes outside.', [{name:'Manager', phone:'555-010-0002'}], 'See security for access'],
    ['Placeholder, Dave', 30, '300 Demo Rd.', 'WV', 'GP Ext only', [{name:'Dave', phone:'555-010-0003'}, {name:'Tina', phone:'555-010-0004'}], 'Call before servicing', true],
    ['Fakename, Shirley', 35, '400 Mock Ln.', 'WV', 'GP & mice. INT & EXT', [{name:'', phone:'555-010-0005'}], 'RNS yearly Dec–March', true, '', ['Dec','Jan','Feb','Mar']]
  ];
  const out = [];
  for (let w = 1; w <= 4; w++) for (let d = 1; d <= 5; d++) out.push(...mk(w, d, day.map(x => [x[0] + (w>1||d>1 ? ` ${w}-${d}` : ''), ...x.slice(1)])));
  return out;
}

try { if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {}); } catch(e){}
start();
