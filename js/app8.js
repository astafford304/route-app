"use strict";
/* ---------- PC copy: catch up from the phone's newest backup, then save spreadsheets ----------
   Only shows on a computer (mouse, not touch). One way: phone -> PC. Nothing is sent anywhere. */
const isPC = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
const XLSX_T = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MONL = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const monthName = ym => `${MONL[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
const whenMade = t => { const d = new Date(t); return `${nice(ymd(d))}, ${d.toLocaleTimeString('en-US', {hour:'numeric', minute:'2-digit'})}`; };
function saveFile(blob, name){
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  toast('Saved to Downloads: ' + name);
}

/* ---------- report fix (phone and PC) ----------
   A stop done early counts on the day it was done, so leave it out of "Serviced" on its regular day.
   Before this its price was added twice. */
const _reportRows = reportRows;
reportRows = function(date){
  const d = _reportRows(date);
  d.serviced -= d.rows.filter(r => r.status === 'AS' && /Done early on /.test(r.notes)).reduce((a, r) => a + r.amount, 0);
  return d;
};

/* ---------- find and load the newest backup ---------- */
async function newestBackup(dir){
  let best = null;
  for await (const h of dir.values()) {
    if (h.kind !== 'file' || !/^route-backup.*\.rbak$/i.test(h.name)) continue;
    const f = await h.getFile(), day = (h.name.match(/\d{4}-\d\d-\d\d/) || [''])[0];
    if (!best || day > best.day || (day === best.day && f.lastModified > best.f.lastModified)) best = {f, day};
  }
  return best && best.f;
}
async function catchUp(pickAgain){
  V.pc = {};
  try {
    let dir = pickAgain ? null : await kget('bkdir');
    if (dir && await dir.queryPermission({mode:'read'}) !== 'granted' && await dir.requestPermission({mode:'read'}) !== 'granted') return pcFail('Chrome needs your OK to look in the backup folder. Tap Catch up and choose Allow.');
    if (!dir) dir = await showDirectoryPicker({id:'routebackups', mode:'read'});
    const f = await newestBackup(dir);
    if (!f) { await kdel('bkdir'); return pcFail(`No Route backups in the folder "${dir.name}". Pick the folder you save your phone's backups to.`); }
    await kset('bkdir', dir);   // remember the folder only once it has worked
    await loadBackupFile(f);
  } catch (x) {
    if (x.name === 'AbortError') return render();
    pcFail(x.name === 'NotFoundError' ? 'That backup folder moved or was deleted. Pick it again.' : 'Couldn\'t read the backup folder. Pick it again.');
  }
}
const pcFail = err => { V.pc = {err}; render(); };
async function loadBackupFile(f){
  V.pc = {name:f.name, buf:await f.arrayBuffer(), busy:true}; render();
  await tryOpen(PIN || '', true);
}
async function tryOpen(pin, first){
  try { V.pc.open = await openBackup(V.pc.buf, pin); }
  catch (x) {
    if (x.message === 'pin') { V.pc.busy = false; V.pc.askPin = true; V.pc.err = first ? '' : 'Wrong PIN for this backup'; render(); const i = $('#pcpin'); if (i) i.focus(); return; }
    return pcFail(x.message === 'newer' ? 'This backup is from a newer version of the app. Reload this page and try again.' : 'That file isn\'t a Route backup.');
  }
  // anything entered on this PC that the phone doesn't have would be lost, so ask first
  const have = new Set(V.pc.open.state.records.map(r => r.id)), extra = S.records.filter(r => !have.has(r.id)).length;
  const older = !!S.pcMade && V.pc.open.made < S.pcMade;
  if (extra || older) { Object.assign(V.pc, {busy:false, askPin:false, confirm:true, extra, older}); return render(); }
  return pcApply();
}
async function pcApply(){
  const open = V.pc.open;
  V.rst = {open}; await doRestore();
  S.pcMade = open.made; await save();
  V.pc = {}; V.pcMonth = null; go('pc');
  toast('This PC is caught up');
}

/* ---------- month report ---------- */
function monthReport(ym){
  const weeks = [], last = new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate(), today = todayStr();
  for (let n = 1; n <= last; n++) {
    const date = `${ym}-${pad(n)}`, wd = parseYmd(date).getDay();
    if (wd === 0 || wd === 6 || date > today) continue;
    const d = Object.assign({date}, reportRows(date)); if (!d.rows.length) continue;
    const start = weekDates(date)[0];
    let w = weeks.find(x => x.start === start);
    if (!w) {
      const mine = weekDates(date)[2].slice(0, 7) === ym;   // a week split between months: its miles go with the month that has its Wednesday
      weeks.push(w = {start, days:[], miles:mine ? weekMiles(start).miles : null});
    }
    w.days.push(d);
  }
  for (const w of weeks) {
    w.rows = w.days.flatMap(d => d.rows); w.serviced = w.days.reduce((a, d) => a + d.serviced, 0); w.cod = w.rows.reduce((a, r) => a + r.paid, 0);
    w.label = w.days.length > 1 ? `${MON[+ym.slice(5, 7) - 1]} ${+w.days[0].date.slice(8)}-${+w.days[w.days.length - 1].date.slice(8)}` : `${MON[+ym.slice(5, 7) - 1]} ${+w.days[0].date.slice(8)}`;
  }
  const rows = weeks.flatMap(w => w.rows), sum = k => weeks.reduce((a, w) => a + (w[k] || 0), 0);
  return {ym, weeks, rows, serviced:sum('serviced'), cod:sum('cod'), miles:weeks.some(w => w.miles != null) ? sum('miles') : null};
}
function makeMonthXLSX(m){
  const line = (label, x) => [label, x.rows.length, ...['RS','AS','NS','RNS','ANS','Not done'].map(s => cntS(x.rows, s)), x.serviced, x.cod, x.miles ?? ''];
  const sheets = [{name:'Month summary', widths:[16,8,8,8,8,8,8,10,16,14,10],
    rows:[['Week','Stops','RS','AS','NS','RNS','ANS','Not done','Serviced (RS/AS)','COD collected','Miles'], ...m.weeks.map(w => line(w.label, w)), [], line(monthName(m.ym), m)]}];
  for (const w of m.weeks) sheets.push({name:w.label, widths:[12,10,6,28,34,10,10,60],
    rows:[['Date','Route','Stop','Customer','Address','Status','Amount','Notes'], ...w.days.flatMap(d => d.rows.map(r => [d.date, d.title.replace('Route ', ''), r.n, r.customer, r.address, r.status, r.amount, r.notes]))]});
  return writeXLSX(sheets);
}

/* ---------- every visit ever, one row each ---------- */
function makeHistoryXLSX(){
  const H = ['Date','Customer','Address','City','State','Route','Status','Reason','Price (now)','Payment','Paid','Balance','Method','Check #','Service','Time in','Time out','Products','Areas','Notes'];
  const rows = [...S.records].sort((a, b) => a.date.localeCompare(b.date) || a.t - b.t).map(r => {
    const s = stopByKey(r.key) || {}, cod = r.pay === 'COD';
    return [r.date, r.customer, s.address || '', s.city || '', s.state || '', r.fromCode || '', r.status, r.reason || '', Number(s.amount) || '', cod ? 'COD' : r.pay === 'BILL' ? 'Bill' : r.pay ? 'Other' : '',
      cod ? Number(r.paid) || 0 : '', cod ? Number(r.balance) || 0 : '', r.method || '', r.checkNo || '', r.svc || '', r.timeIn || '', r.timeOut || '', r.product || '', (r.areas || []).join(', '), r.notes || ''];
  });
  const mi = mileLog(todayStr()).map(k => { const v = weekMiles(k); return [k, v.truck, v.start ?? '', v.end ?? '', v.miles ?? '']; });
  return writeXLSX([{name:'All visits', rows:[H, ...rows], widths:[12,28,30,14,7,9,8,22,11,9,9,9,9,9,10,9,9,44,28,40]},
    {name:'Mileage', rows:[['Week of (Monday)','Truck','Start odometer','End odometer','Miles'], ...mi], widths:[18,22,16,16,10]}, gasSheet()]);
}

/* ---------- the PC screen ---------- */
function viewPC(){
  const p = V.pc || {}, months = [...new Set(S.records.map(r => r.date.slice(0, 7)))].sort().reverse();
  const folderBtn = window.showDirectoryPicker ? '<button class="btn pri big" data-act="pcgo">Catch up this PC</button>' : '';
  const pick = (label, cls) => `<label class="btn ${cls}" for="pcfile">${label}</label><input id="pcfile" type="file" accept=".rbak" hidden>`;
  let top;
  if (p.busy) top = `<div class="card"><div class="name">Opening ${esc(p.name)}...</div></div>`;
  else if (p.askPin) top = `<div class="card"><div class="name">${esc(p.name)}</div><div class="muted">Type the PIN your phone had when it made this backup.</div>
    <input id="pcpin" type="password" inputmode="numeric" autocomplete="off" placeholder="Phone PIN" aria-label="Phone PIN"><div class="err">${esc(p.err || '')}</div>
    <div class="g2"><button class="btn" data-act="pcno">Cancel</button><button class="btn pri" data-act="pcpin">Open</button></div></div>`;
  else if (p.confirm) top = `<div class="card" style="border-color:#5C4A12"><div class="name">Check this first</div>
    ${p.extra ? `<div class="banner">${plural(p.extra, 'visit')} on this PC ${p.extra === 1 ? 'isn\'t' : 'aren\'t'} in the phone's backup. Catching up will erase ${p.extra === 1 ? 'it' : 'them'} from this PC.</div>` : ''}
    ${p.older ? `<div class="banner">This backup (${esc(whenMade(p.open.made))}) is older than what's already on this PC.</div>` : ''}
    <div class="g2"><button class="btn" data-act="pcno">Cancel</button><button class="btn pri" data-act="pcyes">Catch up anyway</button></div></div>`;
  else top = `${p.err ? `<div class="banner">${esc(p.err)}</div>` : ''}${folderBtn || pick('Pick your newest backup', 'pri big')}
    <div class="muted" style="text-align:center">${folderBtn ? 'Finds the newest backup from your phone and loads it. The first time, pick the folder your backups are in.' : 'Loads your phone\'s backup onto this PC.'}</div>
    ${folderBtn ? `<div class="g2"><button class="btn" data-act="pcfolder">Change folder</button>${pick('Pick one file', '')}</div>` : ''}`;
  let body = '';
  if (months.length) {
    const ym = months.includes(V.pcMonth) ? V.pcMonth : months[0], m = monthReport(ym), i = months.indexOf(ym);
    const stat = (l, v) => `<div class="card" style="gap:2px"><span class="muted">${l}</span><span style="font-size:22px;font-weight:700">${v}</span></div>`;
    const file = (act, name, about, arg = '') => `<div class="contact"><span style="flex:1"><span class="name">${esc(name)}</span><br><span class="muted">${esc(about)}</span></span><button class="btn pri" data-act="${act}" data-w="${arg}" aria-label="Save ${esc(name)}">Save</button></div>`;
    body = `<div class="row" style="margin-top:8px"><button class="btn" data-act="pcmon" data-w="${months[i + 1] || ''}" ${months[i + 1] ? '' : 'disabled style="opacity:.35"'} aria-label="Earlier month">\u2039</button><h2>${monthName(ym)}</h2><button class="btn" data-act="pcmon" data-w="${months[i - 1] || ''}" ${months[i - 1] ? '' : 'disabled style="opacity:.35"'} aria-label="Later month">\u203a</button></div>
      <div class="g3">${stat('Stops done', cntS(m.rows, 'RS'))}${stat('Serviced', '$' + Math.round(m.serviced).toLocaleString('en-US'))}${stat('Miles', m.miles != null ? fmtMi(m.miles) : '-')}</div>
      <div class="card"><div class="lbl">WEEK BY WEEK</div>${m.weeks.map(w => `<div class="row"><span class="name">${esc(w.label)}</span><span class="muted">${cntS(w.rows, 'RS')} done${cntS(w.rows, 'Not done') ? `, ${cntS(w.rows, 'Not done')} not marked` : ''} \u00b7 ${money(w.serviced)}${w.miles != null ? ` \u00b7 ${fmtMi(w.miles)} mi` : ''}</span></div>`).join('')}</div>
      <div class="card"><div class="lbl">SPREADSHEETS</div>
        ${file('pcall', 'All visits', `Every visit you've ever done: ${plural(S.records.length, 'row')}, plus mileage and gas`)}
        ${file('pcmonth', monthName(ym), 'This month, one tab per week', ym)}</div>
      <div class="card"><div class="lbl">WEEKLY PDFS FOR THE OFFICE</div>${m.weeks.map(w => file('pcweek', 'Week of ' + weekLabel({start:w.start, end:weekDates(w.start)[4]}), 'Same report your phone sends', w.start)).join('')}</div>
      <div class="muted" style="text-align:center">Files go to your Downloads folder. They aren't locked, so anyone who has them can open them.</div>`;
  } else body = '<div class="card"><div class="muted">Nothing here yet. Catch up this PC to see your visits.</div></div>';
  return `<div class="hdr"><h1>This PC</h1><div class="sm">${S.pcMade ? 'Matches your phone as of ' + esc(whenMade(S.pcMade)) : 'Not caught up yet'}</div></div>
  <div class="wrap">${top}${p.busy || p.askPin || p.confirm ? '' : body}</div>${nav().replace('class=""', 'class="on"')}`;   // light up Today, the first tab
}

// on a PC: a "This PC" button at the top of Today, and no "back up your phone" nagging
const _backupDue = backupDue;
backupDue = function(){ return isPC() && S && S.pcMade ? false : _backupDue(); };
const _vtPC = viewToday;
viewToday = function(){
  if (V.view === 'pc') return viewPC();   // render() falls back to viewToday for views it doesn't list
  const h = _vtPC(), tag = '<div class="wrap">', at = h.indexOf(tag);
  if (at < 0 || !isPC()) return h;
  const p = at + tag.length;
  return h.slice(0, p) + `<button class="btn big" data-act="pcopen">${S.pcMade ? 'This PC: reports and catch up' : 'Set up this PC from your phone\'s backup'}</button>` + h.slice(p);
};

document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('[data-act]'); if (!el || !S) return;
  const a = el.dataset.act, w = el.dataset.w;
  if (a === 'pcopen') return go('pc', {pc:{}});
  if (a === 'pcgo') return catchUp(false);
  if (a === 'pcfolder') return catchUp(true);
  if (a === 'pcno') { V.pc = {}; return render(); }
  if (a === 'pcyes') return pcApply();
  if (a === 'pcpin') { const pin = ($('#pcpin') || {}).value || ''; return pin ? tryOpen(pin, false) : undefined; }
  if (a === 'pcmon') { if (w) { V.pcMonth = w; render(); } return; }
  if (a === 'pcall') return saveFile(new Blob([makeHistoryXLSX()], {type:XLSX_T}), `All visits through ${todayStr()}.xlsx`);
  if (a === 'pcmonth') return saveFile(new Blob([makeMonthXLSX(monthReport(w))], {type:XLSX_T}), `${monthName(w)}.xlsx`);
  if (a === 'pcweek') return saveFile(makeWeekPDF(weekReport(w)), `Week of ${w}.pdf`);
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'pcpin' && e.target.value) tryOpen(e.target.value, false); });
document.addEventListener('change', e => { if (S && e.target.id === 'pcfile' && e.target.files[0]) loadBackupFile(e.target.files[0]); });
