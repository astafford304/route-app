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
    return {n:k+1, customer:s.customer, address:[s.address, s.city, s.state].filter(Boolean).join(', '), status:st ? st.status : 'Not done', amount:Number(s.amount) || 0, notes:notes.join('. ')};
  });
  const serviced = rows.filter(r => ['RS','AS'].includes(r.status)).reduce((a, r) => a + r.amount, 0);
  const title = info.code ? `Route ${info.code}` : info.catchup ? 'Catch-up day' : 'Route';
  return {rows, serviced, title};
}

// a small hand-built PDF (no libraries), landscape letter, Helvetica
function makePDF(date, rep){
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
    txt(M + 8, y - 18, `${S.settings.company || 'Route'} - ${rep.title}`, 14, true);
    txt(W - M - 230, y - 18, `${nice(date)}, ${parseYmd(date).getFullYear()} - Tech: ${S.settings.name || ''}`, 10, true);
    ops.push('0 0 0 rg', '0.6 0.6 0.6 RG', '0.5 w');
    y -= 44; let x = M;
    for (const c of cols) { txt(x + 3, y, c.h, 9, true); x += c.w; }
    y -= 6; line(M, y, W - M, y);
  };
  header();
  for (const r of rep.rows) {
    const cells = cols.map(c => wrap(c.k === 'amount' ? (r.amount ? '$' + r.amount.toFixed(2) : '') : r[c.k], c.w - 6, 9));
    const h = Math.max(...cells.map(c => c.length)) * 11 + 6;
    if (y - h < M + 40) { pages.push(ops); header(); }
    let x = M;
    cols.forEach((c, i) => { cells[i].forEach((ln, j) => txt(x + 3, y - 12 - j * 11, ln, 9, c.k === 'status' && r.status !== 'RS')); x += c.w; });
    y -= h; line(M, y, W - M, y);
  }
  y -= 18;
  const count = s => rep.rows.filter(r => r.status === s).length;
  txt(M, y, `Serviced (RS/AS): $${rep.serviced.toFixed(2)}`, 11, true);
  txt(M + 220, y, `RS ${count('RS')}   AS ${count('AS')}   NS ${count('NS')}   RNS ${count('RNS')}   ANS ${count('ANS')}   Not done ${count('Not done')}`, 10);
  txt(M, M - 10, 'RS regular service - NS no service, will service later - AS already serviced for month - RNS request no service by customer - ANS accounting no service', 7);
  pages.push(ops);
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

// a minimal .xlsx (no libraries)
function makeXLSX(date, rep){
  const x = t => String(t ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const L = i => String.fromCharCode(65 + i);
  const strC = (r, i, v, s = 0) => `<c r="${L(i)}${r}" t="inlineStr"${s ? ` s="${s}"` : ''}><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const numC = (r, i, v, s = 0) => `<c r="${L(i)}${r}"${s ? ` s="${s}"` : ''}><v>${v}</v></c>`;
  const head = ['Date','Route','Stop','Customer','Address','Status','Amount','Notes'];
  let rows = `<row r="1">${head.map((h, i) => strC(1, i, h, 1)).join('')}</row>`;
  rep.rows.forEach((r, k) => { const n = k + 2;
    rows += `<row r="${n}">${strC(n,0,date)}${strC(n,1,rep.title.replace('Route ',''))}${numC(n,2,r.n)}${strC(n,3,r.customer)}${strC(n,4,r.address)}${strC(n,5,r.status)}${numC(n,6,r.amount,2)}${strC(n,7,r.notes)}</row>`; });
  const last = rep.rows.length + 1, t = last + 2;
  rows += `<row r="${t}">${strC(t,5,'Serviced (RS/AS)',1)}<c r="G${t}" s="3"><f>SUMIFS(G2:G${last},F2:F${last},"RS")+SUMIFS(G2:G${last},F2:F${last},"AS")</f><v>${rep.serviced}</v></c></row>`;
  const widths = [11,8,6,26,32,10,10,60];
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData></worksheet>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const f = (name, s) => ({name, data:te.encode(s)});
  return zip([
    f('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'),
    f('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    f('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Day" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    f('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
    f('xl/styles.xml', styles),
    f('xl/worksheets/sheet1.xml', sheet)
  ]);
}

async function sendReport(){
  const rep = reportRows(V.date);
  const base = `${rep.title.replace('Route ', 'Route ')} ${V.date}`.replace(/[\\/:*?"<>|]/g, '');
  const pdf = new File([makePDF(V.date, rep)], base + '.pdf', {type:'application/pdf'});
  const xlsx = new File([makeXLSX(V.date, rep)], base + '.xlsx', {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const files = [pdf, xlsx];
  try {
    if (navigator.canShare && navigator.canShare({files})) {
      await navigator.share({files, title:`${rep.title} ${nice(V.date)}`, text:`${rep.title} for ${nice(V.date)}. Serviced: $${rep.serviced.toFixed(2)}. - ${S.settings.name}`});
      return;
    }
  } catch (x) { if (x.name === 'AbortError') return; }
  for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); }
  toast('Report saved. Attach it to an email to the office.');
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
  if (old) { rec.id = keyOf(old); rec.added = old.added; Object.assign(old, rec); }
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
