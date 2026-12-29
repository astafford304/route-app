/* ---------- export (.zip, folders like on your PC) ---------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files){
  const parts = [], cen = []; let off = 0;
  for (const f of files) {
    const name = te.encode(f.name), crc = crc32(f.data), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, crc, true);
    h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, name.length, true);
    parts.push(h, name, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true);
    c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    cen.push(c, name); off += 30 + name.length + f.data.length;
  }
  const size = cen.reduce((a, x) => a + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, e], {type:'application/zip'});
}
const safe = s => String(s).replace(/[\\/:*?"<>|]/g, '').trim() || 'Unknown';
async function exportAll(){
  if (!S.records.length && !(S.pics || []).length) return toast('Nothing to export yet');
  toast('Building export…');
  const files = [], byDay = {};
  for (const r of S.records) {
    const s = stopByKey(r.key) || {};
    const dir = `Pest Control/Customers/${safe(r.customer)}/${r.date} ${r.status}`;
    const txt = [`${r.customer}`, `${[s.address, s.city, s.state].filter(Boolean).join(', ')}`, `Date: ${r.date}`, `Route: ${r.fromCode}`, `Status: ${r.status}`,
      r.reason ? `Reason: ${r.reason}` : '', r.areas && r.areas.length ? `Areas treated: ${r.areas.join(', ')}` : '', r.timeIn ? `Time in: ${r.timeIn}  Time out: ${r.timeOut || ''}` : '', r.svc ? `Service: ${r.svc}` : '', ...(r.rows || []).map((x, i) => `Pesticide ${i+1}: ${x.product}  EPA# ${x.epa || '-'}  Qty ${x.qty || '-'}  Equipment ${x.equip || '-'}`), !r.rows && r.product ? `Product: ${r.product}` : '', r.pay ? `Payment: ${r.pay}${r.pay === 'COD' ? ` paid $${(r.paid||0).toFixed(2)} ${r.method || ''}${r.checkNo ? ' #' + r.checkNo : ''} balance $${(r.balance||0).toFixed(2)}` : ''}` : '', r.notes ? `Remarks: ${r.notes}` : ''].filter(Boolean).join('\n');
    files.push({name:`${dir}/service.txt`, data:te.encode(txt)});
    if (r.photo) { const p = await loadPhoto(r.id); if (p) files.push({name:`${dir}/ticket.jpg`, data:p}); }
    (byDay[r.date] = byDay[r.date] || []).push(`${r.status.padEnd(4)} ${r.customer}${r.reason ? ' (' + r.reason + ')' : ''}`);
  }
  for (const x of (S.pics || [])) { const s = stopByKey(x.key) || {}; const p = await loadPhoto(x.id); if (p) files.push({name:`Pest Control/Customers/${safe(s.customer || 'Unknown')}/photos/${x.date} ${x.id}.jpg`, data:p}); }
  for (const [d, lines] of Object.entries(byDay)) files.push({name:`Pest Control/Daily/${d}/route-summary.txt`, data:te.encode(`Route summary ${d}\n\n` + lines.join('\n'))});
  const blob = zip(files), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `route-export-${todayStr()}.zip`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/* ---------- end-of-day report for the office (PDF + Excel) ---------- */
function reportRows(date){
  const {info, items} = todayItems(date);
  const rows = items.map((i, k) => {
    const s = i.s, st = stateFor(keyOf(s), date), r = st && st.r, c = S.carries.find(x => x.key === keyOf(s) && x.fromDate === date);
    let notes = [];
    if (i.c && !i.c.past) notes.push(`Carried over from ${i.c.fromCode}${i.c.reason ? ' (' + i.c.reason + ')' : ''}`);
    if (s.added && s.added.slice(0,7) === date.slice(0,7)) notes.push('NEW customer (added ' + nice(s.added) + ')');
    if (st && st.early) notes.push('Done early on ' + nice(st.early.date));
    if (r && r.status === 'NS') notes.push(`NS${r.reason ? ': ' + r.reason : ''}. ${c ? 'Moved to ' + (c.to === 'catchup' ? 'catch-up day' : nice(c.to)) : 'Not rescheduled'}`);
    if (r && r.timeIn) notes.push(`${r.svc || ''} in ${r.timeIn}, out ${r.timeOut || ''}`.trim());
    if (r && r.pay) notes.push(r.pay === 'COD' ? `COD paid $${(r.paid||0).toFixed(2)}${r.method ? ' ' + r.method : ''}${r.checkNo ? ' #' + r.checkNo : ''}${r.balance ? ', balance $' + r.balance.toFixed(2) : ''}` : r.pay === 'BILL' ? 'Bill' : 'Payment: other');
    if (r && r.areas && r.areas.length) notes.push('Areas: ' + r.areas.join(', '));
    if (r && r.product) notes.push('Product: ' + r.product);
    if (r && r.notes) notes.push(r.notes);
    return {n:k+1, customer:s.customer, address:[s.address, s.city, s.state].filter(Boolean).join(', '), status:st ? st.status : 'Not done', amount:Number(s.amount) || 0, paid:r && r.pay === 'COD' ? Number(r.paid) || 0 : 0, notes:notes.join('. ')};
  });
  const serviced = rows.filter(r => ['RS','AS'].includes(r.status)).reduce((a, r) => a + r.amount, 0);
  const title = info.code ? `Route ${info.code}` : info.catchup ? 'Catch-up day' : 'Route';
  return {rows, serviced, title};
}

/* ---------- weekly report for the office: Mon-Fri of the week you're looking at ---------- */
function weekDates(date){
  const d = parseYmd(date); d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return [0,1,2,3,4].map(i => { const x = new Date(d); x.setDate(d.getDate() + i); return ymd(x); });
}
const cntS = (rows, s) => rows.filter(r => r.status === s).length;
function weekReport(date){
  const dates = weekDates(date);
  const days = dates.map(dt => Object.assign({date:dt}, reportRows(dt))).filter(d => d.rows.length);
  const all = days.flatMap(d => d.rows);
  return {start:dates[0], end:dates[4], days, all, serviced:days.reduce((a, d) => a + d.serviced, 0), cod:all.reduce((a, r) => a + r.paid, 0)};
}
function weekLabel(w){
  const a = parseYmd(w.start), b = parseYmd(w.end);
  return `${MON[a.getMonth()]} ${a.getDate()}-${a.getMonth() === b.getMonth() ? '' : MON[b.getMonth()] + ' '}${b.getDate()}`;
}
const money = n => '$' + (n || 0).toFixed(2);
function daySummary(d){
  return {day:nice(d.date), route:d.title.replace('Route ', ''), stops:d.rows.length, RS:cntS(d.rows,'RS'), AS:cntS(d.rows,'AS'), NS:cntS(d.rows,'NS'), RNS:cntS(d.rows,'RNS'), ANS:cntS(d.rows,'ANS'), nd:cntS(d.rows,'Not done'), serviced:d.serviced, cod:d.rows.reduce((a, r) => a + r.paid, 0)};
}

/* ---------- weekly mileage: odometer on Monday morning; the week's ending number is next Monday's start ---------- */
const shiftWeek = (start, n) => { const d = parseYmd(start); d.setDate(d.getDate() + 7 * n); return ymd(d); };
const fmtMi = n => Number(n).toLocaleString('en-US');
function weekMiles(start){
  const m = (S.miles || {})[start] || {};
  return {start:m.start, end:m.end, ok:m.ok, truck:m.truck || '', miles:m.start != null && m.end != null ? m.end - m.start : null};
}
function setMiles(start, which, val){
  S.miles = S.miles || {};
  const m = S.miles[start] = S.miles[start] || {};
  m[which] = val;
  if (which === 'end') { const n = S.miles[shiftWeek(start, 1)] = S.miles[shiftWeek(start, 1)] || {}; if (!n.ok) n.start = val; }
  if (which === 'start') { const p = S.miles[shiftWeek(start, -1)]; if (p && p.start != null && p.end == null && val >= p.start) p.end = val; }
  for (const k of Object.keys(S.miles).sort().slice(0, -60)) delete S.miles[k];
}
// weeks that have a mileage entry, oldest first, up to the given week
const mileLog = upto => Object.keys(S.miles || {}).sort().filter(k => k <= upto && (S.miles[k].start != null || S.miles[k].end != null));
ic.truck = '<svg viewBox="0 0 24 24"><rect x="1" y="3" width="15" height="13"/><path d="M16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>';

/* the Mileage tab: this week's truck and odometer, plus past weeks (tap one to fix it) */
function viewMiles(){
  const cur = weekDates(todayStr())[0], ws = V.miWeek || cur, m = weekMiles(ws);
  const lbl = k => 'Week of ' + weekLabel({start:k, end:weekDates(k)[4]});
  const past = mileLog(cur).reverse();
  return `<div class="hdr"><h1>Mileage</h1><div class="sm">Odometer at the start and end of each week</div></div>
  <div class="wrap">
    <div class="card"><div class="lbl">${esc(lbl(ws).toUpperCase())}${ws === cur ? ' · THIS WEEK' : ''}</div>
      <label class="muted" for="mitruck">Truck</label><input id="mitruck" type="text" placeholder="e.g. 16 - black Dodge" value="${esc(m.truck || S.settings.truck || '')}">
      <div class="g2"><div><label class="muted" for="mistart">Start (Monday)</label><input id="mistart" type="text" inputmode="numeric" value="${m.start ?? ''}"></div>
        <div><label class="muted" for="miend">End</label><input id="miend" type="text" inputmode="numeric" value="${m.end ?? ''}"></div></div>
      ${m.miles != null ? `<div class="name">${fmtMi(m.miles)} miles</div>` : ''}
      <div class="err" id="mierr"></div>
      <button class="btn pri" data-act="miweeksave">Save</button>
      ${ws !== cur ? '<button class="btn" data-act="miweek" data-w="">Back to this week</button>' : ''}
      <div class="muted">The end number also becomes next week's start. It goes to the office with the weekly report.</div></div>
    <div class="lbl">PAST WEEKS</div>
    ${past.length ? past.map(k => { const x = weekMiles(k); return `<button class="card" style="text-align:left" data-act="miweek" data-w="${k}"><span class="row"><span class="name">${esc(lbl(k))}</span><span class="svc">${x.miles != null ? fmtMi(x.miles) + ' mi' : ''}</span></span><span class="muted">${esc(x.truck || 'No truck entered')} · ${x.start != null ? fmtMi(x.start) : '?'} to ${x.end != null ? fmtMi(x.end) : '?'}</span></button>`; }).join('') : '<div class="muted">No weeks logged yet.</div>'}
  </div>${nav()}`;
}

const readMi = sel => { const v = String(($(sel) || {}).value || '').replace(/[,\s]/g, ''); return /^\d{1,7}$/.test(v) ? +v : null; };
function mileCard(){
  if (!S.stops.length) return '';
  const day = parseYmd(V.date).getDay(); if (day < 1 || day > 5) return '';
  const ws = weekDates(V.date)[0]; if (ws !== weekDates(todayStr())[0]) return '';
  const m = weekMiles(ws); if (m.ok) return '';
  return `<div class="card" style="border-color:var(--red)"><div class="lbl">MONDAY MILEAGE</div>
    <div class="muted">${m.start != null ? 'Starting odometer for this week, carried over from last week\'s ending number. Fix it if it\'s off.' : 'Enter your truck and odometer to start the week.'}</div>
    <label class="muted" for="mitruck">Truck</label><input id="mitruck" type="text" placeholder="e.g. 16 - black Dodge" value="${esc(m.truck || S.settings.truck || '')}">
    <label class="muted" for="mistart">Odometer</label>
    <div class="g2"><input id="mistart" type="text" inputmode="numeric" placeholder="Odometer" value="${m.start != null ? m.start : ''}" aria-label="Starting odometer"><button class="btn pri" data-act="misave">Save</button></div>
    <div class="err" id="mierr"></div></div>`;
}
// the Monday card sits at the top of Today (same add-on approach as the backup reminder)
const _vtMiles = viewToday;
viewToday = function(){
  const h = _vtMiles(), at = h.indexOf('<div class="wrap">');
  if (at < 0) return h;
  const p = at + '<div class="wrap">'.length;
  return h.slice(0, p) + mileCard() + h.slice(p);
};
document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('[data-act]'); if (!el || !S) return;
  const a = el.dataset.act, er = $('#mierr');
  if (a === 'misave') {
    const v = readMi('#mistart'); if (v == null) { if (er) er.textContent = 'Enter the odometer number (digits only).'; return; }
    const ws = weekDates(V.date)[0], truck = (($('#mitruck') || {}).value || '').trim();
    if (!truck) { if (er) er.textContent = 'Enter your truck (number or description).'; return; }
    setMiles(ws, 'start', v); S.miles[ws].ok = true; S.miles[ws].truck = truck; S.settings.truck = truck;
    save().catch(() => {}); toast('Mileage saved: ' + fmtMi(v)); return render();
  }
  if (a === 'minext') {
    const ws = V.wk && V.wk.start, v = readMi('#miend'), m = weekMiles(ws);
    if (v == null) { if (er) er.textContent = 'Enter the odometer number (digits only).'; return; }
    if (m.start != null && v < m.start) { if (er) er.textContent = `That's less than this week's starting number (${fmtMi(m.start)}).`; return; }
    const truck = (($('#mitruck') || {}).value || '').trim();
    setMiles(ws, 'end', v); if (truck) { S.miles[ws].truck = truck; S.settings.truck = truck; } save().catch(() => {});
    return weekClick(true);
  }
  if (a === 'miskip') return weekClick(true);
  if (a === 'miweek') { V.miWeek = el.dataset.w || null; render(); return window.scrollTo(0, 0); }
  if (a === 'miweeksave') {
    const ws = V.miWeek || weekDates(todayStr())[0], truck = (($('#mitruck') || {}).value || '').trim();
    const raw = sel => String(($(sel) || {}).value || '').trim(), st = readMi('#mistart'), en = readMi('#miend');
    if ((raw('#mistart') && st == null) || (raw('#miend') && en == null)) { if (er) er.textContent = 'Odometer numbers are digits only.'; return; }
    if (st != null && en != null && en < st) { if (er) er.textContent = 'The end number is less than the start.'; return; }
    S.miles = S.miles || {}; const m = S.miles[ws] = S.miles[ws] || {};
    if (st != null) { setMiles(ws, 'start', st); m.ok = true; } else delete m.start;
    if (en != null) setMiles(ws, 'end', en); else delete m.end;
    if (truck) { m.truck = truck; S.settings.truck = truck; }
    save().catch(() => {}); toast('Mileage saved'); return render();
  }
});

// a small hand-built PDF (no libraries), landscape letter, Helvetica: week summary, then each day
function makeWeekPDF(wk){
  const W = 792, H = 612, M = 36;
  const cols = [{k:'n', h:'#', w:22}, {k:'customer', h:'Customer', w:140}, {k:'address', h:'Address', w:170}, {k:'status', h:'Status', w:56}, {k:'amount', h:'Amount', w:56}, {k:'notes', h:'Notes', w:W - 2*M - 444}];
  const clean = t => String(t).replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E]/g, '');
  const pe = t => clean(t).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const wrap = (t, w, size) => { const max = Math.max(4, Math.floor(w / (size * 0.5))); const out = []; let line = ''; for (const word of clean(t).split(' ')) { if ((line + ' ' + word).trim().length > max && line) { out.push(line); line = word; } else line = (line + ' ' + word).trim(); } if (line) out.push(line); return out.length ? out : ['']; };
  const pages = []; let ops = [], y = 0;
  const txt = (x, yy, t, size = 9, bold = false) => ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${yy} Td (${pe(t)}) Tj ET`);
  const line = (x1, y1, x2, y2) => ops.push(`${x1} ${y1} m ${x2} ${y2} l S`);
  const header = () => {
    ops = []; y = H - M;
    ops.push('0.84 0.1 0.17 rg', `${M} ${y - 26} ${W - 2*M} 26 re f`, '1 1 1 rg');
    txt(M + 8, y - 18, `${S.settings.company || 'Route'} - Week of ${weekLabel(wk)}, ${parseYmd(wk.end).getFullYear()}`, 14, true);
    txt(W - M - 200, y - 18, `Tech: ${S.settings.name || ''}`, 10, true);
    ops.push('0 0 0 rg', '0.6 0.6 0.6 RG', '0.5 w');
    y -= 44;
  };
  const finish = (key = true) => { if (key) txt(M, M - 10, 'RS regular service - NS no service, will service later - AS already serviced for month - RNS request no service by customer - ANS accounting no service', 7); pages.push(ops); };
  const room = h => { if (y - h < M + 14) { finish(); header(); return true; } return false; };
  const colHead = () => { let x = M; for (const c of cols) { txt(x + 3, y, c.h, 9, true); x += c.w; } y -= 6; line(M, y, W - M, y); };

  header();
  // week summary table
  const sc = [{k:'day', h:'Day', w:90}, {k:'route', h:'Route', w:90}, {k:'stops', h:'Stops', w:44}, {k:'RS', h:'RS', w:36}, {k:'AS', h:'AS', w:36}, {k:'NS', h:'NS', w:36}, {k:'RNS', h:'RNS', w:36}, {k:'ANS', h:'ANS', w:36}, {k:'nd', h:'Not done', w:60}, {k:'serviced', h:'Serviced', w:80}, {k:'cod', h:'COD collected', w:90}];
  const sw = sc.reduce((a, c) => a + c.w, 0);
  txt(M, y, 'WEEK SUMMARY', 11, true); y -= 18;
  let x = M; for (const c of sc) { txt(x + 3, y, c.h, 9, true); x += c.w; } y -= 6; line(M, y, M + sw, y);
  const sumRow = (v, bold) => { y -= 14; let xx = M; for (const c of sc) { const val = c.k === 'serviced' || c.k === 'cod' ? money(v[c.k]) : String(v[c.k]); txt(xx + 3, y + 3, val, 9, bold); xx += c.w; } y -= 2; line(M, y, M + sw, y); };
  for (const d of wk.days) sumRow(daySummary(d), false);
  const all = wk.all;
  sumRow({day:'Week total', route:'', stops:all.length, RS:cntS(all,'RS'), AS:cntS(all,'AS'), NS:cntS(all,'NS'), RNS:cntS(all,'RNS'), ANS:cntS(all,'ANS'), nd:cntS(all,'Not done'), serviced:wk.serviced, cod:wk.cod}, true);
  y -= 10;

  // each day
  for (const d of wk.days) {
    room(70);
    y -= 18;
    ops.push('0.93 0.93 0.93 rg', `${M} ${y - 6} ${W - 2*M} 20 re f`, '0 0 0 rg');
    txt(M + 6, y, `${nice(d.date)} - ${d.title}`, 11, true);
    y -= 26; colHead();
    for (const r of d.rows) {
      const cells = cols.map(c => wrap(c.k === 'amount' ? (r.amount ? money(r.amount) : '') : r[c.k], c.w - 6, 9));
      const h = Math.max(...cells.map(c => c.length)) * 11 + 6;
      if (room(h)) { txt(M, y, `${nice(d.date)} - ${d.title} (continued)`, 10, true); y -= 16; colHead(); }
      let xx = M;
      cols.forEach((c, i) => { cells[i].forEach((ln, j) => txt(xx + 3, y - 12 - j * 11, ln, 9, c.k === 'status' && r.status !== 'RS')); xx += c.w; });
      y -= h; line(M, y, W - M, y);
    }
    y -= 14;
    txt(M, y, `Serviced (RS/AS): ${money(d.serviced)}`, 10, true);
    txt(M + 200, y, `RS ${cntS(d.rows,'RS')}   AS ${cntS(d.rows,'AS')}   NS ${cntS(d.rows,'NS')}   RNS ${cntS(d.rows,'RNS')}   ANS ${cntS(d.rows,'ANS')}   Not done ${cntS(d.rows,'Not done')}`, 9);
    y -= 6;
  }
  finish();
  // mileage sheet: its own page at the end
  header();
  const mi = weekMiles(wk.start);
  txt(M, y, 'MILEAGE SHEET', 14, true); y -= 24;
  txt(M, y, `Tech: ${S.settings.name || ''}`, 11); y -= 16;
  txt(M, y, `Truck: ${mi.truck || 'not entered'}`, 11); y -= 16;
  txt(M, y, `Week of ${weekLabel(wk)}, ${parseYmd(wk.end).getFullYear()}`, 11); y -= 26;
  const mc = [{h:'Week of (Monday)', w:150}, {h:'Truck', w:190}, {h:'Start odometer', w:120}, {h:'End odometer', w:120}, {h:'Miles', w:80}];
  const mw = mc.reduce((a, c) => a + c.w, 0);
  x = M; for (const c of mc) { txt(x + 3, y, c.h, 10, true); x += c.w; } y -= 6; line(M, y, M + mw, y);
  const logWeeks = mileLog(wk.start).slice(-12);
  for (const k of logWeeks) {
    const v = weekMiles(k), cur = k === wk.start;
    y -= 16; x = M;
    [nice(k), v.truck || '', v.start != null ? fmtMi(v.start) : '', v.end != null ? fmtMi(v.end) : '', v.miles != null ? fmtMi(v.miles) : ''].forEach((t, i) => { txt(x + 3, y + 4, t, 10, cur); x += mc[i].w; });
    y -= 2; line(M, y, M + mw, y);
  }
  y -= 26;
  txt(M, y, `Miles this week: ${mi.miles != null ? fmtMi(mi.miles) : 'not entered'}`, 13, true);
  finish(false);
  // assemble objects
  const objs = [];
  const add = s => { objs.push(s); return objs.length; };
  add('<< /Type /Catalog /Pages 2 0 R >>'); add('');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids = [];
  for (const p of pages) {
    const stream = p.join('\n');
    const cid = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${cid} 0 R >>`));
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i+1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([Uint8Array.from(out, ch => ch.charCodeAt(0) & 255)], {type:'application/pdf'});
}

// Excel: a Week summary tab, then one tab per day
function makeWeekXLSX(wk){
  const sh = ['Day','Route','Stops','RS','AS','NS','RNS','ANS','Not done','Serviced (RS/AS)','COD collected'];
  const srow = v => [v.day, v.route, v.stops, v.RS, v.AS, v.NS, v.RNS, v.ANS, v.nd, v.serviced, v.cod];
  const all = wk.all;
  const summary = [sh, ...wk.days.map(d => srow(daySummary(d))), [],
    srow({day:'Week total', route:'', stops:all.length, RS:cntS(all,'RS'), AS:cntS(all,'AS'), NS:cntS(all,'NS'), RNS:cntS(all,'RNS'), ANS:cntS(all,'ANS'), nd:cntS(all,'Not done'), serviced:wk.serviced, cod:wk.cod})];
  const flag = [];
  for (const d of wk.days) for (const r of d.rows) if (r.status !== 'RS' && r.status !== 'AS' || /NEW customer/.test(r.notes)) flag.push([nice(d.date), d.title.replace('Route ', ''), r.customer, r.status, r.notes]);
  if (flag.length) summary.push([], ['Needs a look (not serviced or new customer)'], ['Day','Route','Customer','Status','Notes'], ...flag);
  const sheets = [{name:'Week summary', rows:summary, widths:[14,10,26,8,8,8,8,8,10,16,14]}];
  for (const d of wk.days) {
    const rows = [['Date','Route','Stop','Customer','Address','Status','Amount','Notes'],
      ...d.rows.map(r => [d.date, d.title.replace('Route ', ''), r.n, r.customer, r.address, r.status, r.amount, r.notes]),
      [], ['', '', '', '', '', 'Serviced (RS/AS)', d.serviced]];
    sheets.push({name:nice(d.date).replace(',', ''), rows, widths:[11,8,6,26,32,10,10,60]});
  }
  // mileage sheet: its own tab at the end
  const mi = weekMiles(wk.start);
  const log = mileLog(wk.start).map(k => { const v = weekMiles(k); return [nice(k), v.truck, v.start ?? '', v.end ?? '', v.miles ?? '']; });
  sheets.push({name:'Mileage', widths:[22,22,16,16,10], rows:[['Mileage sheet', `Week of ${weekLabel(wk)}`], ['Tech', S.settings.name || ''], ['Truck', mi.truck || 'not entered'],
    ['Miles this week', mi.miles ?? 'not entered'], [], ['Week of (Monday)','Truck','Start odometer','End odometer','Miles'], ...log]});
  return writeXLSX(sheets);
}

/* the Send week button on Today, and what replaces it while you're confirming or backing up */
function weekBlock(){
  const wk = weekReport(V.date); if (!wk.days.length) return '';
  const w = V.wk && V.wk.start === wk.start ? V.wk : {};
  const sent = S.weekSent || {}, lastStart = Object.keys(sent).sort().pop();
  let h;
  if (w.step === 'miles') {
    const m = weekMiles(wk.start);
    h = `<div class="card" style="border-color:var(--red)"><div class="lbl">END OF WEEK MILEAGE</div>
      <div class="muted">Odometer now. ${m.start != null ? `This week started at ${fmtMi(m.start)}. ` : ''}This number also starts next week.</div>
      <label class="muted" for="mitruck">Truck</label><input id="mitruck" type="text" placeholder="e.g. 16 - black Dodge" value="${esc(m.truck || S.settings.truck || '')}">
      <label class="muted" for="miend">Odometer</label><input id="miend" type="text" inputmode="numeric" placeholder="Odometer" value="${m.end != null ? m.end : ''}" aria-label="Ending odometer">
      <div class="err" id="mierr"></div>
      <div class="g2"><button class="btn" data-act="miskip">Skip</button><button class="btn pri" data-act="minext">Next</button></div></div>`;
  } else if (w.step === 'warn') {
    h = `<div class="card" style="border-color:#5C4A12"><div class="lbl" style="color:var(--amb)">NOT EVERYTHING IS MARKED</div>
      ${w.list.map(x => `<div class="muted"><b>${esc(x.day)}</b>: ${plural(x.n, 'stop')} not marked${x.future ? ' (day hasn\'t come yet)' : ''}</div>`).join('')}
      <div class="muted">Those go to the office as "Not done".</div>
      <div class="g2"><button class="btn" data-act="wkno">Go back</button><button class="btn pri" data-act="wkgo">Send anyway</button></div></div>`;
  } else if (w.step === 'backup') {
    h = `<div class="card"><div class="name">Week sent ✓</div><div class="muted">Now back up your phone. One file with everything, locked with your PIN. Save it to Files or OneDrive.</div>
      <div class="g2"><button class="btn" data-act="wkno">Later</button><button class="btn pri" data-act="wkbk">Make backup</button></div></div>`;
  } else {
    const note = sent[wk.start] ? `Sent ${nice(sent[wk.start])}. Tap to send it again.`
      : `One PDF + one Excel for the whole week, ready to email.${lastStart ? ` Last week sent: week of ${MON[parseYmd(lastStart).getMonth()]} ${parseYmd(lastStart).getDate()}.` : ''}`;
    h = `<button class="btn pri big" data-act="week">Send week to office (${esc(weekLabel(wk))})</button><div class="muted" style="text-align:center">${esc(note)}</div>`;
  }
  return `<div data-wk style="display:contents">${h}</div>`;
}

function weekClick(skipMiles){
  const wk = weekReport(V.date), today = todayStr();
  if (!skipMiles && weekMiles(wk.start).end == null && wk.start <= today) { V.wk = {start:wk.start, step:'miles'}; return render(); }
  const list = wk.days.map(d => ({day:nice(d.date), n:cntS(d.rows, 'Not done'), future:d.date > today})).filter(x => x.n);
  if (list.length) { V.wk = {start:wk.start, step:'warn', list}; return render(); }
  return sendWeek();
}

async function sendWeek(){
  const wk = weekReport(V.date);
  const base = `Week of ${wk.start}`;
  const files = [new File([makeWeekPDF(wk)], base + '.pdf', {type:'application/pdf'}),
    new File([makeWeekXLSX(wk)], base + '.xlsx', {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})];
  const done = async () => {
    S.weekSent = S.weekSent || {}; S.weekSent[wk.start] = todayStr();
    for (const k of Object.keys(S.weekSent).sort().slice(0, -12)) delete S.weekSent[k];
    await save(); V.wk = {start:wk.start, step:'backup'}; render();
  };
  try {
    if (navigator.canShare && navigator.canShare({files})) {
      await navigator.share({files, title:`Week of ${weekLabel(wk)}`, text:`Week of ${weekLabel(wk)}. Serviced: ${money(wk.serviced)}.${weekMiles(wk.start).miles != null ? ` Miles: ${fmtMi(weekMiles(wk.start).miles)}.` : ''} - ${S.settings.name}`});
      return done();
    }
  } catch (x) { if (x.name === 'AbortError') { V.wk = null; render(); return toast('Not sent'); } }
  for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); }
  toast('Week report saved. Attach it to an email to the office.');
  return done();
}

/* ---------- add / edit customer ---------- */
const FIELDS = [['customer','Customer name (Last, First or business)'],['address','Street address'],['city','City'],['state','State'],
  ['instructions','Target pests / instructions'],['c1n','Contact 1 name'],['c1p','Phone 1'],['c2n','Contact 2 name'],['c2p','Phone 2'],
  ['notes','Notes (gate code, dogs, best time...)'],['days','Days only (e.g. Mon)'],['hold','On hold (ANS, as needed...) - blank if active'],['flag','Flag / other']];
function viewEdit(){
  const s = V.k ? stopByKey(V.k) : null;
  const codes = [...new Set(S.stops.map(x => x.code))].sort();
  if (!V.ef) {
    const c = s ? s.contacts : [];
    V.ef = s ? {customer:s.customer, code:s.code, n:s.n, amount:s.amount || '', address:s.address, city:s.city, state:s.state, instructions:s.instructions,
      c1n:(c[0]||{}).name||'', c1p:(c[0]||{}).phone||'', c2n:(c[1]||{}).name||'', c2p:(c[1]||{}).phone||'', notes:s.notes, call:s.call, days:s.days,
      skip:[...s.skip], rnsUntil:s.rnsUntil || '', backThru:s.backThru || '', hold:s.hold || '', flag:s.flag || ''}
    : {customer:'', code:codes[0] || '', n:'', amount:'', address:'', city:'', state:'', instructions:'', c1n:'', c1p:'', c2n:'', c2p:'', notes:'', call:false, days:'', skip:[], rnsUntil:'', backThru:'', hold:'', flag:''};
  }
  const f = V.ef, inp = (k, l, type='text', extra='') => `<label class="muted" for="ef_${k}">${l}</label><input id="ef_${k}" type="${type}" value="${esc(f[k])}" ${extra}>`;
  return `<div class="hdr plain"><button class="back" data-act="${s ? 'customer' : 'nav'}" data-v="customers" data-k="${esc(V.k||'')}">‹ ${s ? esc(s.customer) : 'Customers'}</button></div>
  <div class="wrap">
    <h2>${s ? 'Edit customer' : 'Add customer'}</h2>
    <div class="card">
      ${inp('customer', FIELDS[0][1])}
      <div class="g2"><div>${inp('code','Route day (e.g. 2-3-4)','text','list="codes" autocapitalize="off"')}<datalist id="codes">${codes.map(c => `<option value="${c}">`).join('')}</datalist></div>
        <div>${inp('n','Stop # (order)','number','inputmode="numeric"')}</div></div>
      ${inp('amount','Amount ($)','number','inputmode="decimal" step="0.01"')}
    </div>
    <div class="card"><div class="lbl">WHERE</div>${inp('address', FIELDS[1][1])}<div class="g2"><div>${inp('city','City')}</div><div>${inp('state','State')}</div></div></div>
    <div class="card"><div class="lbl">WHO</div>
      <div class="g2"><div>${inp('c1n','Contact 1 name')}</div><div>${inp('c1p','Phone 1','tel')}</div></div>
      <div class="g2"><div>${inp('c2n','Contact 2 name')}</div><div>${inp('c2p','Phone 2','tel')}</div></div>
      <label class="radio"><input type="checkbox" id="ef_call" ${f.call ? 'checked' : ''}>Call first</label></div>
    <div class="card"><div class="lbl">SERVICE</div>
      <label class="muted" for="ef_instructions">${FIELDS[4][1]}</label><textarea id="ef_instructions">${esc(f.instructions)}</textarea>
      <label class="muted" for="ef_notes">${FIELDS[9][1]}</label><textarea id="ef_notes">${esc(f.notes)}</textarea>
      ${inp('days', FIELDS[10][1])}</div>
    <div class="card"><div class="lbl">SKIP THESE MONTHS EVERY YEAR (yearly RNS, quarterly)</div>
      <div class="chips">${MON.map(m => `<button class="chip ${f.skip.includes(m) ? 'on' : ''}" data-act="efmon" data-m="${m}">${m}</button>`).join('')}</div>
      ${inp('rnsUntil','One-time RNS: back on (month)','month')}
      ${inp('backThru','Bring back: service anyway through (month) - blank if not','month')}
      ${inp('hold', FIELDS[11][1])}
      ${inp('flag', FIELDS[12][1])}</div>
    <div class="err" id="eferr"></div>
    <button class="btn pri big" data-act="saveedit">${s ? 'Save changes' : 'Add to route'}</button>
    ${s ? (V.delAsk ? `<div class="banner" style="color:var(--redt)">Remove ${esc(s.customer)} from your route? Their visit history stays.</div><div class="g2"><button class="btn" data-act="delno">Keep</button><button class="btn pri" data-act="delyes">Remove</button></div>` : `<button class="btn" data-act="delask" style="color:var(--redt)">Remove customer</button>`) : ''}
  </div>${nav()}`;
}
function keepEdit(){
  if (!V.ef) return;
  for (const k of ['customer','code','n','amount','address','city','state','c1n','c1p','c2n','c2p','days','rnsUntil','backThru','hold','flag']) { const el = $('#ef_' + k); if (el) V.ef[k] = el.value.trim(); }
  for (const k of ['instructions','notes']) { const el = $('#ef_' + k); if (el) V.ef[k] = el.value.trim(); }
  const c = $('#ef_call'); if (c) V.ef.call = c.checked;
}
async function saveEdit(){
  keepEdit(); const f = V.ef, er = $('#eferr');
  if (!f.customer) return er.textContent = 'Give the customer a name.';
  if (!/^\d+-\d-[1-5]$/.test(f.code)) return er.textContent = 'Route day should look like 2-3-4 (route-week-day, day 1-5).';
  const old = V.k ? stopByKey(V.k) : null;
  const n = parseInt(f.n) || (Math.max(0, ...S.stops.filter(x => x.code === f.code && x !== old).map(x => x.n)) + 1);
  const contacts = [[f.c1n, f.c1p], [f.c2n, f.c2p]].filter(([a,b]) => a || b).map(([name, phone]) => ({name, phone}));
  const rec = {code:f.code, n, customer:f.customer, amount:parseFloat(f.amount) || 0, address:f.address, city:f.city, state:f.state, instructions:f.instructions,
    contacts, notes:f.notes, call:f.call, days:f.days, skip:MON.filter(m => f.skip.includes(m)), rnsUntil:f.rnsUntil, backThru:f.backThru, hold:f.hold, flag:f.flag};
  rec.editedT = Date.now();
  if (old) { rec.id = old.id || keyOf(old); rec.added = old.added; rec.lat = old.lat; rec.lng = old.lng; Object.assign(old, rec); }
  else { rec.id = 'c' + uid(); rec.added = todayStr(); S.stops.push(rec); }
  await save(); toast(old ? 'Saved' : `${rec.customer} added to ${rec.code}`);
  go('customer', {k:rec.id, ef:null});
}
async function deleteCustomer(){
  const s = stopByKey(V.k); if (!s) return go('customers');
  (S.removed = S.removed || []).push({id:keyOf(s), t:Date.now()});
  S.stops = S.stops.filter(x => x !== s); S.carries = S.carries.filter(c => c.key !== V.k);
  await save(); toast(s.customer + ' removed'); go('customers', {ef:null, delAsk:false});
}
