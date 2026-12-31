"use strict";
/* ---------- truck: one odometer number a week, and a gas log ----------
   Replaces app4's Mileage tab and Today card. Friday's number carries into Monday by itself.
   S.gas = [{id, date, t, truck, odo, gal, cost, full}]  (odo may be null) */
const num = (sel, max) => { const v = String(($(sel) || {}).value || '').replace(/[$,\s]/g, ''); return /^\d*\.?\d+$|^\d+\.$/.test(v) && +v > 0 && +v <= max ? +v : null; };
const sayErr = (id, t) => { const e = $(id); if (e) e.textContent = t; };
const truckOf = id => (($(id) || {}).value || '').trim();
const truckNames = () => [...new Set([S.settings.truck, ...Object.values(S.miles || {}).map(m => m.truck), ...(S.gas || []).map(g => g.truck)].filter(Boolean))];
const truckInput = (id, val) => `<label class="muted" for="${id}">Truck</label><input id="${id}" type="text" list="trucks" placeholder="e.g. 16 - black Dodge" value="${esc(val || '')}">`;

/* weeks that fill in by themselves keep the truck name, and a new truck's odometer never closes out the old truck's week */
const _setMiles = setMiles;
setMiles = function(start, which, val){
  const prev = (S.miles || {})[shiftWeek(start, -1)], open = prev && prev.end == null, usual = S.settings.truck, typed = truckOf('#mitruck');
  _setMiles(start, which, val);
  for (const m of [S.miles[start], prev]) if (m && !m.truck && usual) m.truck = usual;
  if (which === 'start' && open && typed && prev.truck && typed.toLowerCase() !== prev.truck.toLowerCase()) delete prev.end;
};

/* miles per gallon, worked out between two full tanks of the same truck */
function gasMpg(){
  const by = {}, out = {};
  for (const g of [...(S.gas || [])].sort((a, b) => a.date.localeCompare(b.date) || a.t - b.t)) {
    const k = g.truck.toLowerCase(), p = by[k] = by[k] || {odo:null, gal:0};
    p.gal += g.gal;
    if (!g.full || g.odo == null) continue;
    if (p.odo != null && g.odo > p.odo) out[g.id] = (g.odo - p.odo) / p.gal;
    p.odo = g.odo; p.gal = 0;
  }
  return out;
}
/* miles for a month (YYYY-MM) or year (YYYY); a split week goes with its Wednesday */
function milesIn(prefix){
  const w = Object.keys(S.miles || {}).filter(k => weekDates(k)[2].startsWith(prefix)).map(k => weekMiles(k).miles).filter(x => x != null);
  return w.length ? w.reduce((a, b) => a + b, 0) : null;
}

/* the card on Today: only when a number is actually needed */
mileCard = function(){
  const today = todayStr(), ws = weekDates(today)[0];
  if (!S.stops.length || weekDates(V.date)[0] !== ws || (V.wk && V.wk.step === 'miles')) return '';
  const m = weekMiles(ws), wd = parseYmd(today).getDay();
  if (m.start == null) return `<div class="card" style="border-color:var(--red)"><div class="lbl">STARTING MILEAGE</div>
    <div class="muted">What's the odometer now? After this, Route only asks once a week, on Friday.</div>
    ${truckInput('mitruck', m.truck || S.settings.truck)}
    <label class="muted" for="mistart">Odometer</label>
    <div class="g2"><input id="mistart" type="text" inputmode="numeric" placeholder="Odometer"><button class="btn pri" data-act="misave">Save</button></div>
    <div class="err" id="mierr"></div></div>${truckList()}`;
  if (m.end == null && (wd === 5 || wd === 6 || wd === 0)) return `<div class="card" style="border-color:var(--red)"><div class="lbl">END OF WEEK MILEAGE</div>
    <div class="muted">This week started at ${fmtMi(m.start)}. What's the odometer now?</div>
    <div class="g2"><input id="friodo" type="text" inputmode="numeric" placeholder="Odometer" aria-label="Ending odometer"><button class="btn pri" data-act="mifri">Save</button></div>
    <div class="err" id="frierr"></div></div>`;
  return '';
};
const truckList = () => `<datalist id="trucks">${truckNames().map(t => `<option value="${esc(t)}">`).join('')}</datalist>`;

function gasForm(){
  const f = V.gasf;
  if (!f) return '<button class="btn pri big" data-act="gasadd">+ Add gas</button>';
  return `<div class="card" style="border-color:var(--red)"><div class="lbl">${f.id ? 'EDIT GAS' : 'ADD GAS'}</div>
    <div class="g2"><div><label class="muted" for="ggal">Gallons</label><input id="ggal" type="text" inputmode="decimal" value="${f.gal ?? ''}"></div>
      <div><label class="muted" for="gcost">Total cost ($)</label><input id="gcost" type="text" inputmode="decimal" value="${f.cost ?? ''}"></div></div>
    <div class="g2"><div><label class="muted" for="godo">Odometer</label><input id="godo" type="text" inputmode="numeric" value="${f.odo ?? ''}"></div>
      <div><label class="muted" for="gdate">Date</label><input id="gdate" type="date" max="${todayStr()}" value="${f.date}"></div></div>
    ${truckInput('gtruck', f.truck)}
    <label class="radio"><input type="checkbox" id="gfull" ${f.full ? 'checked' : ''}>Filled it all the way up</label>
    <div class="err" id="gerr"></div>
    <div class="g2"><button class="btn" data-act="gasno">Cancel</button><button class="btn pri" data-act="gassave">Save</button></div>
    ${f.id ? (f.del ? '<div class="banner" style="color:var(--redt)">Delete this fill-up?</div><div class="g2"><button class="btn" data-act="gasdelno">Keep</button><button class="btn pri" data-act="gasdelyes">Delete</button></div>' : '<button class="btn" data-act="gasdel" style="color:var(--redt)">Delete this fill-up</button>') : ''}</div>`;
}

viewMiles = function(){
  const today = todayStr(), cur = weekDates(today)[0], ws = V.miWeek || cur, m = weekMiles(ws), ym = today.slice(0, 7);
  const lbl = k => 'Week of ' + weekLabel({start:k, end:weekDates(k)[4]});
  const past = mileLog(cur).filter(k => k !== cur).reverse();
  const gas = [...(S.gas || [])].sort((a, b) => b.date.localeCompare(a.date) || b.t - a.t), mpg = gasMpg(), last = gas.find(g => mpg[g.id]);
  const mo = milesIn(ym), yr = milesIn(ym.slice(0, 4)), sum = p => gas.filter(g => g.date.startsWith(p)).reduce((a, g) => a + g.cost, 0);
  const stat = (l, v) => `<div class="card" style="gap:2px;padding:12px"><span class="muted">${l}</span><span style="font-size:20px;font-weight:700">${v}</span></div>`;
  const shown = V.gasAll ? gas : gas.slice(0, 5);
  return `<div class="hdr"><h1>Mileage &amp; gas</h1><div class="sm">${MONL[+ym.slice(5) - 1]} ${ym.slice(0, 4)}</div></div>
  <div class="wrap">
    <div class="g3">${stat('Miles', mo != null ? fmtMi(mo) : '-')}${stat('Gas', money(sum(ym)))}${stat('Last MPG', last ? mpg[last.id].toFixed(1) : '-')}</div>
    <div class="muted" style="text-align:center">This year: ${yr != null ? fmtMi(yr) : 0} miles \u00b7 ${money(sum(ym.slice(0, 4)))} gas</div>
    ${gasForm()}
    <div class="card"><div class="lbl">${esc(lbl(ws).toUpperCase())}${ws === cur ? ' \u00b7 THIS WEEK' : ''}</div>
      ${truckInput('mitruck', m.truck || S.settings.truck)}
      <div class="g2"><div><label class="muted" for="mistart">Start</label><input id="mistart" type="text" inputmode="numeric" value="${m.start ?? ''}"></div>
        <div><label class="muted" for="miend">End (Friday)</label><input id="miend" type="text" inputmode="numeric" value="${m.end ?? ''}"></div></div>
      ${m.miles != null ? `<div class="name">${fmtMi(m.miles)} miles</div>` : ''}
      <div class="err" id="mierr"></div>
      <button class="btn pri" data-act="miweeksave">Save mileage</button>
      ${ws !== cur ? '<button class="btn" data-act="miweek" data-w="">Back to this week</button>' : ''}
      <div class="muted">Friday's number fills in Monday for you. Mileage goes to the office with the weekly report. Gas doesn't.</div></div>
    <div class="lbl">GAS</div>
    ${shown.length ? shown.map(g => `<button class="card" style="text-align:left;gap:4px" data-act="gasedit" data-w="${esc(g.id)}"><span class="row"><span class="name">${esc(nice(g.date))}</span><span class="svc">${money(g.cost)}</span></span><span class="muted">${g.gal} gal at $${(g.cost / g.gal).toFixed(2)}${g.odo != null ? ' \u00b7 ' + fmtMi(g.odo) : ''}${mpg[g.id] ? ` \u00b7 ${mpg[g.id].toFixed(1)} mpg` : ''}${g.full ? '' : ' \u00b7 part tank'}</span><span class="muted">${esc(g.truck)}</span></button>`).join('') : '<div class="muted">No gas logged yet.</div>'}
    ${gas.length > shown.length ? `<button class="btn" data-act="gasall">Show all ${gas.length}</button>` : ''}
    <div class="lbl">PAST WEEKS</div>
    ${past.length ? past.map(k => { const x = weekMiles(k); return `<button class="card" style="text-align:left;gap:4px" data-act="miweek" data-w="${k}"><span class="row"><span class="name">${esc(lbl(k))}</span><span class="svc">${x.miles != null ? fmtMi(x.miles) + ' mi' : ''}</span></span><span class="muted">${esc(x.truck || 'No truck entered')} \u00b7 ${x.start != null ? fmtMi(x.start) : '?'} to ${x.end != null ? fmtMi(x.end) : '?'}</span></button>`; }).join('') : '<div class="muted">No past weeks yet.</div>'}
  </div>${truckList()}${nav()}`;
};

async function gasSave(){
  const f = V.gasf, date = ($('#gdate') || {}).value, gal = num('#ggal', 200), cost = num('#gcost', 2000), odo = readMi('#godo'), truck = truckOf('#gtruck');
  if (gal == null) return sayErr('#gerr', 'Enter the gallons, like 14.2.');
  if (cost == null) return sayErr('#gerr', 'Enter the total cost, like 42.50.');
  if (odo == null && truckOf('#godo')) return sayErr('#gerr', 'The odometer is digits only. Leave it blank if you didn\'t get it.');
  if (!date || date > todayStr()) return sayErr('#gerr', 'Pick a date that isn\'t in the future.');
  if (!truck) return sayErr('#gerr', 'Enter your truck (number or description).');
  if (odo != null) {
    const same = (S.gas || []).filter(g => g.id !== f.id && g.odo != null && g.truck.toLowerCase() === truck.toLowerCase());
    const lo = Math.max(0, ...same.filter(g => g.date < date).map(g => g.odo)), hi = Math.min(Infinity, ...same.filter(g => g.date > date).map(g => g.odo));
    if (odo < lo) return sayErr('#gerr', `That's lower than an earlier fill-up (${fmtMi(lo)}). Check the number.`);
    if (odo > hi) return sayErr('#gerr', `That's higher than a later fill-up (${fmtMi(hi)}). Check the number.`);
  }
  const rec = {id:f.id || 'g' + uid(), t:f.t || Date.now(), date, truck, odo, gal, cost, full:$('#gfull').checked};
  S.gas = (S.gas || []).filter(g => g.id !== rec.id).concat(rec);
  S.settings.truck = S.settings.truck || truck;
  V.gasf = null; await save(); toast('Gas saved: ' + money(cost)); render();
}

/* a Gas tab for the PC's All visits spreadsheet */
function gasSheet(){
  const mpg = gasMpg();
  return {name:'Gas', widths:[12,22,12,10,12,14,10,12], rows:[['Date','Truck','Odometer','Gallons','Total cost','Price per gallon','MPG','Full tank'],
    ...[...(S.gas || [])].sort((a, b) => a.date.localeCompare(b.date) || a.t - b.t).map(g => [g.date, g.truck, g.odo ?? '', g.gal, g.cost, +(g.cost / g.gal).toFixed(3), mpg[g.id] ? +mpg[g.id].toFixed(1) : '', g.full ? 'Yes' : 'No'])]};
}

document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('[data-act]'); if (!el || !S) return;
  const a = el.dataset.act;
  if (a === 'mifri') {
    const ws = weekDates(todayStr())[0], v = readMi('#friodo'), m = weekMiles(ws);
    if (v == null) return sayErr('#frierr', 'Enter the odometer number (digits only).');
    if (v < m.start) return sayErr('#frierr', `That's less than this week's starting number (${fmtMi(m.start)}).`);
    setMiles(ws, 'end', v); if (!S.miles[ws].truck && S.settings.truck) S.miles[ws].truck = S.settings.truck;
    save().catch(() => {}); toast(`${fmtMi(v - m.start)} miles this week`); return render();
  }
  if (a === 'gasadd') { V.gasf = {date:todayStr(), truck:S.settings.truck || '', full:true}; render(); const i = $('#ggal'); if (i) i.focus(); return; }
  if (a === 'gasedit') { const g = (S.gas || []).find(x => x.id === el.dataset.w); if (g) { V.gasf = {...g}; render(); window.scrollTo(0, 0); } return; }
  if (a === 'gasno') { V.gasf = null; return render(); }
  if (a === 'gassave') return gasSave();
  if (a === 'gasdel') { V.gasf.del = true; return render(); }
  if (a === 'gasdelno') { V.gasf.del = false; return render(); }
  if (a === 'gasdelyes') { const id = V.gasf.id; S.gas = S.gas.filter(g => g.id !== id); V.gasf = null; save().catch(() => {}); toast('Fill-up deleted'); return render(); }
  if (a === 'gasall') { V.gasAll = true; return render(); }
});
