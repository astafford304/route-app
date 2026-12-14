/* ---------- views ---------- */
let V = {view:'today', date:todayStr()};
const go = (view, extra={}) => { V = {...V, view, ...extra}; render(); window.scrollTo(0,0); };

function nav(){
  const b = (v, l, i) => `<button class="${['today','stop','done','ns'].includes(V.view) && v==='today' || V.view===v || (['customer','edit'].includes(V.view) && v==='customers') ? 'on':''}" data-act="nav" data-v="${v}" aria-label="${l}">${ic[i]}${l}</button>`;
  return `<nav class="nav">${b('today','Today','today')}${b('customers','Customers','people')}${b('settings','Settings','gear')}</nav>`;
}

function tags(s, c){
  let t = '';
  if (c && !c.past) t += `<span class="tag t-carry">CARRIED OVER${c.bumps>1?' ×'+c.bumps:''}</span>`;
  if (s.call) t += '<span class="tag t-call">CALL FIRST</span>';
  if (/secur/i.test(s.notes + s.customer)) t += '<span class="tag t-sec">SECURITY</span>';
  if (s.added && (Date.parse(todayStr()) - Date.parse(s.added)) < 45*864e5) t += '<span class="tag t-carry" style="background:#1d4ed8">NEW</span>';
  if (s.days) t += `<span class="tag t-day">${esc(s.days.toUpperCase())} ONLY</span>`;
  return t;
}

function viewToday(){
  const {info, items, skipped, held} = todayItems(V.date);
  const remind = info.code && S.reminders ? S.reminders[info.code] : '';
  const d = parseYmd(V.date);
  const isToday = V.date === todayStr();
  let title = 'Today\'s route', sub = '';
  if (info.weekend) { title = 'Day off'; sub = 'No route on weekends.'; }
  else if (info.catchup) { title = 'Catch-up day'; sub = `${ORD[5]} ${DAYN[d.getDay()]}: missed and NS stops from this month.`; }
  else sub = `Route ${info.code} · ${ORD[info.week]} ${DAYN[d.getDay()]}`;
  const full = items.map(i => stateFor(keyOf(i.s), V.date));
  const states = full.map(x => x ? x.status : null);
  const doneN = states.filter(x => x).length;
  const total = items.reduce((a, i) => a + (Number(i.s.amount)||0), 0);
  const calls = items.filter((i, k) => i.s.call && !states[k]).length;
  const nx = nextWorkday(V.date);
  const tomorrow = info.weekend ? [] : todayItems(nx).items.filter(i => /day before|today for tomorrow/i.test(i.s.notes + ' ' + i.s.instructions) && !stateFor(keyOf(i.s), nx));
  const noStops = !S.stops.length;

  let list = items.map((i, k) => {
    const s = i.s, st = states[k], c = i.c;
    const ph = s.contacts.find(x => x.phone);
    const cls = st ? 'chk ' + (st === 'NS' ? 'ns' : 'ok') : 'chk';
    return `<div class="card ${st?'dim':''}">
      <div class="top">
        <button class="${cls}" data-act="${st?'stop':'done'}" data-k="${esc(keyOf(s))}" aria-label="${st?'Stop '+s.n+' marked '+st:'Finish stop '+s.n}">${st ? (st==='NS'?'NS':'✓') : (k+1)}</button>
        <button class="info" data-act="stop" data-k="${esc(keyOf(s))}">
          <span class="name">${esc(s.customer)}</span><span>${tags(s, c)}</span>
          <span class="addr">${esc([s.address, s.city, s.state].filter(Boolean).join(', '))}</span>
          <span class="svc">${esc(s.instructions.length > 70 ? s.instructions.slice(0,68)+'…' : s.instructions)}</span>
          ${c && !c.past ? `<span class="note" style="color:#FFE4E8">From ${esc(c.fromCode)}${c.fromDate?' ('+esc(nice(c.fromDate))+')':''}${c.reason?': '+esc(c.reason):''}</span>` : ''}
          ${s.notes && !st ? `<span class="note">${esc(s.notes)}</span>` : ''}
          ${st === 'NS' ? `<span class="note" style="color:var(--amb)">${esc(nsText(keyOf(s)))}</span>` : ''}
          ${full[k] && full[k].early ? `<span class="note">Already serviced ${esc(nice(full[k].early.date))}</span>` : ''}
        </button>
        ${V.reorder && !c ? `<span style="display:flex;flex-direction:column;gap:6px;flex:none"><button class="btn" style="min-width:44px;padding:0" data-act="mv" data-k="${esc(keyOf(s))}" data-d="-1" aria-label="Move ${esc(s.customer)} up">▲</button><button class="btn" style="min-width:44px;padding:0" data-act="mv" data-k="${esc(keyOf(s))}" data-d="1" aria-label="Move ${esc(s.customer)} down">▼</button></span>` : `<span class="amt">${s.amount ? '$'+Number(s.amount).toFixed(0) : ''}</span>`}
      </div>
      ${backOn(s, V.date) && rnsOn(s, V.date) ? `<div class="row"><span class="tag t-back">BACK ON THRU ${esc(ymLabel(s.backThru).toUpperCase())}</span><button class="back" style="font-size:14px;min-height:36px" data-act="bbundo" data-k="${esc(keyOf(s))}">Undo</button></div>` : ''}
      ${s.hold && unheld(s, V.date) ? `<div class="row"><span class="tag t-unhold">OFF HOLD TODAY</span><button class="back" style="font-size:14px;min-height:36px" data-act="unholdundo" data-k="${esc(keyOf(s))}">Undo</button></div>` : ''}
      ${st ? '' : `<div class="g3">
        <button class="btn pri" data-act="stop" data-k="${esc(keyOf(s))}">Text</button>
        ${ph ? `<a class="btn" href="tel:${digits(ph.phone)}">Call</a>` : '<span class="btn" style="opacity:.4">Call</span>'}
        <a class="btn" href="https://maps.apple.com/?q=${encodeURIComponent([s.address,s.city,s.state].filter(Boolean).join(', '))}" target="_blank" rel="noopener">Map</a>
      </div>`}
    </div>`;
  }).join('');

  if (noStops) list = `<div class="card"><div class="name">No route loaded yet</div><div class="muted">Go to Settings and import your route file (the Excel sheet), or load the sample route to try it out.</div><button class="btn pri" data-act="nav" data-v="settings">Open Settings</button></div>`;
  else if (!items.length) list = `<div class="card"><div class="muted">${info.weekend ? 'Nothing scheduled. Go enjoy the weekend.' : info.catchup ? 'Nothing to catch up on. Clean month.' : 'No stops found for route '+esc(info.code)+'. Is it in your route file?'}</div></div>`;

  return `<div class="hdr">
    <div class="row"><label class="sm" for="dpick">${esc(DAYN[d.getDay()])}, ${MON[d.getMonth()]} ${d.getDate()}${isToday?'':' (not today)'} ▾</label><button class="sm" data-act="lock" style="background:none;border:0;min-height:32px">Lock</button></div>
    <input id="dpick" type="date" value="${V.date}" style="position:absolute;opacity:0;pointer-events:none;width:1px;height:1px" aria-label="Pick a date to view">
    <h1>${title}</h1>
    <div class="row sm" style="color:#fff"><span>${sub}</span></div>
    ${items.length ? `<div class="row sm" style="color:#fff"><span>${doneN} of ${items.length} handled</span><span>$${total.toFixed(2)}</span></div><div class="bar"><div style="width:${items.length?Math.round(doneN/items.length*100):0}%"></div></div>` : ''}
  </div>
  <div class="wrap">
    ${!isToday ? `<button class="btn" data-act="today">Back to today</button>` : ''}
    ${calls ? `<div class="banner">${calls} customer${calls>1?'s need':' needs'} a call first</div>` : ''}
    ${tomorrow.length ? `<div class="card" style="border-color:#5C4A12"><div class="lbl" style="color:var(--amb)">CALL TODAY FOR ${esc(nice(nx).toUpperCase())}</div>${tomorrow.map(i => { const ph = i.s.contacts.find(x => x.phone); return `<div class="contact"><button class="info" data-act="stop" data-k="${esc(keyOf(i.s))}"><span class="name">${esc(i.s.customer)}</span><span class="muted">${esc(i.s.notes)}</span></button>${ph ? `<a class="btn" style="min-width:80px" href="tel:${digits(ph.phone)}">Call</a>` : ''}</div>`; }).join('')}</div>` : ''}
    ${remind ? `<div class="banner" style="color:#FFE4E8;background:#5A0A16;border-color:#9E0C24">Today: ${esc(remind)}</div>` : ''}
    ${offRoute(skipped, held)}
    ${list}
    ${info.code && items.length > 1 ? `<button class="btn" data-act="reorder">${V.reorder ? 'Done reordering' : 'Change stop order'}</button>` : ''}
    ${items.length ? `<button class="btn pri big" data-act="report">Send day to office</button><div class="muted" style="text-align:center">PDF route sheet + Excel copy, ready to attach to an email.</div>` : ''}
  </div>${nav()}`;
}

/* "Not on route today" chip: RNS customers (tap to bring back) and on-hold customers (tap to take off hold for today) */
function offRoute(skipped, held){
  // a stop already marked today (e.g. "RNS till spring" tapped today) shows in the list's Skipped fold instead
  skipped = skipped.filter(s => !recFor(keyOf(s), V.date)); held = held.filter(s => !recFor(keyOf(s), V.date));
  const n = skipped.length + held.length; if (!n) return '';
  const pills = (arr, hold) => arr.map(s => `<button class="chip ${V.bb === keyOf(s) ? 'on' : ''}" style="${hold ? 'border-style:dashed' : ''}" data-act="bbsel" data-k="${esc(keyOf(s))}">${esc(s.customer)}${hold && s.hold ? ' (' + esc(s.hold) + ')' : ''}</button>`).join('');
  let h = `<button class="btn amb" style="align-self:flex-start;border-radius:22px;background:var(--ambbg)" data-act="offtog" aria-expanded="${!!V.offOpen}">Not on route today · ${n} ${V.offOpen ? '▲' : '▼'}</button>`;
  if (V.offOpen) {
    if (skipped.length) h += `<div class="lbl">RNS · TAP TO BRING BACK</div><div class="chips">${pills(skipped)}</div>`;
    if (held.length) h += `<div class="lbl">ON HOLD</div><div class="chips">${pills(held, true)}</div>`;
    const s = V.bb && [...skipped, ...held].find(x => keyOf(x) === V.bb);
    if (s) h += bbSheet(s, held.includes(s));
  }
  return h;
}
function bbSheet(s, isHold){
  const k = esc(keyOf(s)), cur = V.date.slice(0,7);
  const opt = (act, m, label, small) => `<button class="btn" style="flex-direction:column;align-items:flex-start;padding:8px 14px;text-align:left" data-act="${act}" data-k="${k}" data-m="${m}">${label}<span class="muted" style="font-weight:400">${small}</span></button>`;
  if (isHold) return `<div class="card" style="border-color:var(--red)">
    <div class="name">${esc(s.customer)} is on hold</div>${s.hold ? `<div class="muted">Hold note: ${esc(s.hold)}</div>` : ''}
    <div class="banner">Holds usually come from the office. Only take them off if the office said it's OK.</div>
    ${opt('unhold', '', 'Take off hold for today', 'Adds them to today\'s route. The hold stays on for next time.')}
    <button class="btn" data-act="bbcancel">Keep on hold</button></div>`;
  const end = rnsEnd(s, V.date), winter = [10,11,0,1,2].includes(parseYmd(V.date).getMonth());
  const why = rnsOn(s, V.date) && s.skip.includes(MON[parseYmd(V.date).getMonth()]) ? `Normally RNS ${s.skip.join(', ')}. That stays as is.` : `RNS until ${ymLabel(s.rnsUntil)}.`;
  return `<div class="card" style="border-color:var(--red)">
    <div class="name">Bring back ${esc(s.customer)}</div><div class="muted">${esc(why)}</div>
    ${opt('bbset', cur, 'This month only', 'Back to RNS next month')}
    ${end !== cur ? opt('bbset', end, winter ? 'This winter' : 'Rest of this RNS stretch', 'Serviced through ' + ymLabel(end)) : ''}
    <label class="muted" for="bbm">Or pick the last month to service</label>
    <div class="g2"><input id="bbm" type="month" min="${cur}" value="${end}"><button class="btn" data-act="bbpick" data-k="${k}">Use this month</button></div>
    <div class="err" id="bberr"></div>
    <button class="btn" data-act="bbcancel">Cancel</button></div>`;
}

function nsText(k){
  const c = S.carries.find(c => c.key === k && c.fromDate === V.date);
  const r = recFor(k, V.date);
  if (!c) return 'NS' + (r && r.reason ? ': ' + r.reason : '') + '. Not rescheduled.';
  return `NS${c.reason ? ': '+c.reason : ''}. Moved to ${c.to === 'catchup' ? 'catch-up day' : nice(c.to)}.`;
}

/* message templates */
function greet(s){
  const c = s.contacts[V.who ?? 0];
  if (c && c.name && !/^main$/i.test(c.name)) return c.name.split(' ')[0];
  if (s.customer.includes(',')) return s.customer.split(',')[1].trim().split(' ')[0];
  return 'there';
}
function message(s){
  const g = greet(s), me = S.settings.name || 'your tech', co = S.settings.company;
  const eta = V.eta || 20;
  return {
    way:`Hi ${g}, this is ${me} with ${co}. I'm headed your way for your pest service, about ${eta} min out.`,
    late:`Hi ${g}, ${me} with ${co}. Running a little behind today, should be there in about ${eta} min. Sorry about that!`,
    call:`Hi ${g}, this is ${me} with ${co}. I'm scheduled to service your place today. Is now a good time?`,
    done:`Hi ${g}, your pest service is done for this month. Thanks! - ${me}, ${co}`
  }[V.tpl || 'way'];
}

function viewStop(){
  const s = stopByKey(V.k); if (!s) return go('today');
  S.tin = S.tin || {}; if (!S.tin[tinKey(keyOf(s), V.date)] && V.date === todayStr()) { S.tin[tinKey(keyOf(s), V.date)] = hhmm(); save(); }
  const k = keyOf(s), r = recFor(k, V.date);
  const withPh = s.contacts.map((c,i) => ({...c, i})).filter(c => c.phone);
  if (V.who == null || !s.contacts[V.who] || !s.contacts[V.who].phone) V.who = withPh.length ? withPh[0].i : 0;
  const ph = s.contacts[V.who] && s.contacts[V.who].phone;
  const m = message(s);
  const tpls = [['way','On my way'],['late','Running late'],['call','Is now OK?'],['done','All done']];
  return `<div class="hdr plain"><button class="back" data-act="nav" data-v="today">‹ Today</button><span class="muted">Route ${esc(s.code)} · stop ${s.n}</span></div>
  <div class="wrap">
    <div><h2>${esc(s.customer)}</h2><div>${tags(s)}</div>
      <a class="addr" href="https://maps.apple.com/?q=${encodeURIComponent([s.address,s.city,s.state].filter(Boolean).join(', '))}" target="_blank" rel="noopener">${esc([s.address,s.city,s.state].filter(Boolean).join(', '))}</a>
      ${s.amount ? `<div class="svc">$${Number(s.amount).toFixed(2)}</div>` : ''}</div>
    ${!r && !todayItems(V.date).items.some(i => keyOf(i.s) === k) ? `<div class="banner" style="color:#FFE4E8;background:#5A0A16;border-color:#9E0C24">Not on today's route. If you service it today, it shows as already done on its own day (${esc(s.code)}).</div>` : ''}
    ${!r && earlyFor(k, V.date) ? `<div class="banner">Already serviced ${esc(nice(earlyFor(k, V.date).date))} this month.</div>` : ''}
    ${r ? `<div class="banner">Marked ${esc(r.status)} today${r.status==='NS' ? '. ' + esc(nsText(k)) : ''}</div>` : ''}
    <div class="card"><div class="lbl">INSTRUCTIONS</div><div style="font-size:15px">${esc(s.instructions || 'None')}</div>
      ${s.notes ? `<div class="note" style="color:var(--amb)">${esc(s.notes)}</div>` : ''}
      ${s.flag ? `<div class="note">* ${esc(s.flag)}</div>` : ''}</div>
    <div class="card"><div class="lbl">CONTACTS</div>
      ${s.contacts.length ? s.contacts.map((c,i) => `<div class="contact"><span>${esc(c.name || 'Phone '+(i+1))}<br><span class="muted">${esc(c.phone || 'no number')}</span></span>${c.phone ? `<a class="btn" style="min-width:80px" href="tel:${digits(c.phone)}">Call</a>` : ''}</div>`).join('') : '<div class="muted">No contacts on file.</div>'}</div>
    <div class="card"><div class="lbl">SEND A TEXT</div>
      ${withPh.length > 1 ? `<div class="chips">${withPh.map(c => `<button class="chip ${c.i===V.who?'on':''}" data-act="who" data-i="${c.i}">${esc(c.name || c.phone)}</button>`).join('')}</div>` : ''}
      <div class="chips">${tpls.map(([t,l]) => `<button class="chip ${(V.tpl||'way')===t?'on':''}" data-act="tpl" data-t="${t}">${l}</button>`).join('')}</div>
      ${['way','late'].includes(V.tpl||'way') ? `<div class="chips">${[10,20,30,45].map(e => `<button class="chip ${(V.eta||20)===e?'on':''}" data-act="eta" data-e="${e}">${e} min</button>`).join('')}</div>` : ''}
      <div class="bubble">${esc(m)}</div>
      ${ph ? `<a class="btn pri big" href="sms:${digits(ph)}&body=${encodeURIComponent(m)}">Open in Messages</a><div class="muted" style="text-align:center">Opens Messages ready to go. You still hit send.</div>` : '<div class="muted">No phone number for this customer.</div>'}</div>
    <div class="card"><div class="lbl">PHOTOS</div>
      <label class="btn" for="pic">Add a photo (problem, damage, bait station…)</label><input id="pic" type="file" accept="image/*" capture="environment" hidden>
      ${(S.pics || []).filter(x => x.key === k).length ? `<div class="muted">${(S.pics || []).filter(x => x.key === k).length} photo(s) on file. See Past visits.</div>` : ''}</div>
    <div class="g2"><button class="btn big amb" data-act="ns" data-k="${esc(k)}">NS · can't service</button><button class="btn big pri" data-act="done" data-k="${esc(k)}">Done · ticket</button></div>
    <div class="g2"><button class="btn" data-act="customer" data-k="${esc(k)}">Past visits</button><button class="btn" data-act="edit" data-k="${esc(k)}">Edit customer</button></div>
  </div>${nav()}`;
}

/* done (service record) */
let pendingPhoto = null, pendingURL = null;
const AREAS = ['Kitchen','Bathrooms','Garage','Perimeter','Interior','Exterior','Attic','Crawlspace','Bait boxes'];
const EQUIP = ['Backpack sprayer','Hand sprayer','B&G','Power sprayer','Duster','Bait gun','Granule spreader','Bait stations','Glue boards / traps'];
const hhmm = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const tinKey = (k, date) => k + '|' + date;
function viewDone(){
  const s = stopByKey(V.k); if (!s) return go('today');
  S.products = S.products || [];
  const f = V.form || (V.form = {status:'RS', svc:'P/C', svcOther:'', areas:[], rows:[{product:'',epa:'',qty:'',equip:''}], pay:'BILL', paid:'', method:'', notes:'',
    timeIn:(S.tin || {})[tinKey(V.k, V.date)] || hhmm(), timeOut:hhmm()});
  const amt = Number(s.amount) || 0, paid = parseFloat(f.paid) || 0, bal = Math.max(0, amt - paid);
  const chip = (act, val, cur, label) => `<button class="chip ${cur===val?'on':''}" data-act="${act}" data-v="${esc(val)}">${esc(label || val)}</button>`;
  const row = (r, i) => `<div class="card" style="padding:10px;gap:8px;background:var(--bg)">
      <div class="row"><span class="lbl">LINE ${i+1}</span>${f.rows.length > 1 ? `<button class="back" style="min-height:32px;font-size:13px" data-act="frowdel" data-i="${i}">Remove</button>` : ''}</div>
      <input id="fp_${i}" type="text" list="prodlist" placeholder="Pesticide" value="${esc(r.product)}" aria-label="Pesticide line ${i+1}">
      <div class="g2"><input id="fe_${i}" type="text" placeholder="EPA #" value="${esc(r.epa)}" aria-label="EPA number line ${i+1}"><input id="fq_${i}" type="text" placeholder="Quantity" value="${esc(r.qty)}" aria-label="Quantity line ${i+1}"></div>
      <input id="fq2_${i}" type="text" list="equiplist" placeholder="Equipment" value="${esc(r.equip)}" aria-label="Equipment line ${i+1}"></div>`;
  return `<div class="hdr plain"><button class="back" data-act="stop" data-k="${esc(V.k)}">‹ ${esc(s.customer)}</button><span class="muted">${esc(s.code)}${amt ? ' · $' + amt.toFixed(2) : ''}</span></div>
  <div class="wrap">
    <h2>Wrap up this stop</h2>
    <div class="card"><div class="lbl">TICKET PHOTO</div>
      ${pendingURL ? `<img class="photo" src="${pendingURL}" alt="Ticket photo">` : '<div class="muted">Snap the finished service ticket. Location data is stripped from the picture.</div>'}
      <label class="btn ${pendingURL?'':'pri'}" for="cam">${pendingURL ? 'Retake photo' : 'Take ticket photo'}</label>
      <input id="cam" type="file" accept="image/*" capture="environment" hidden></div>
    <div class="card"><div class="g2"><div><label class="lbl" for="ftin">TIME IN</label><input id="ftin" type="time" value="${esc(f.timeIn)}"></div>
      <div><label class="lbl" for="ftout">TIME OUT</label><input id="ftout" type="time" value="${esc(f.timeOut)}"></div></div>
      <div class="lbl">SERVICE</div><div class="chips">${chip('fsvc','P/C',f.svc,'P/C · pest control')}${chip('fsvc','S/C',f.svc,'S/C · service call')}${chip('fsvc','Other',f.svc)}</div>
      ${f.svc === 'Other' ? `<input id="fsvco" type="text" placeholder="What kind of service" value="${esc(f.svcOther)}" aria-label="Other service">` : ''}</div>
    <div class="card"><div class="lbl">STATUS</div><div class="chips">
      ${[['RS','RS · regular'],['AS','AS · already done'],['RNS','RNS · customer declined'],['ANS','ANS · accounting']].map(([c,l]) => `<button class="chip ${f.status===c?'on':''}" data-act="fstatus" data-s="${c}">${l}</button>`).join('')}</div></div>
    <div class="card"><div class="lbl">PESTICIDE · EPA # · QUANTITY · EQUIPMENT</div>
      <datalist id="prodlist">${S.products.map(p => `<option value="${esc(p.name)}">`).join('')}</datalist>
      <datalist id="equiplist">${EQUIP.map(e => `<option value="${esc(e)}">`).join('')}</datalist>
      ${f.rows.map(row).join('')}
      ${f.rows.length < 3 ? '<button class="btn" data-act="frowadd">+ Add another product</button>' : ''}
      <div class="muted">Pick a product you've used before and its EPA # fills in. New ones get saved to your list.</div></div>
    <div class="card"><div class="lbl">AREAS TREATED</div><div class="chips">
      ${AREAS.map(a => `<button class="chip ${f.areas.includes(a)?'on':''}" data-act="farea" data-a="${esc(a)}">${esc(a)}</button>`).join('')}</div></div>
    <div class="card"><div class="lbl">PAYMENT</div>
      <div class="chips">${chip('fpay','COD',f.pay)}${chip('fpay','BILL',f.pay,'Bill')}${chip('fpay','OTHER',f.pay,'Other')}</div>
      ${f.pay === 'COD' ? `<div class="g2"><div><label class="muted" for="fpaid">Paid ($)</label><input id="fpaid" type="number" inputmode="decimal" step="0.01" value="${esc(f.paid)}"></div>
        <div><span class="muted">Balance</span><div class="name" style="padding:11px 0">$${bal.toFixed(2)}</div></div></div>
        <div class="chips">${chip('fmeth','Cash',f.method)}${chip('fmeth','Check',f.method)}</div>
        ${f.method === 'Check' ? `<label class="muted" for="fchk">Check #</label><input id="fchk" type="text" inputmode="numeric" value="${esc(f.checkNo || '')}">` : ''}` : ''}</div>
    <div class="card"><label class="lbl" for="fnotes">REMARKS</label><textarea id="fnotes" placeholder="Activity seen, follow-ups">${esc(f.notes)}</textarea></div>
    <button class="btn pri big" data-act="savedone">Save · next stop</button>
    <div class="muted" style="text-align:center">Saved encrypted on this phone.</div>
  </div>${nav()}`;
}

/* NS (can't service) */
const REASONS = ['Customer not home','Gate locked','Weather','Ran out of time','Customer asked to reschedule','No access'];
function viewNS(){
  const s = stopByKey(V.k); if (!s) return go('today');
  const nx = nextWorkday(V.date);
  const f = V.nsf || (V.nsf = {reason:'', move:'next', pick:nextWorkday(nx)});
  const opt = (v, l) => `<label class="radio"><input type="radio" name="mv" value="${v}" ${f.move===v?'checked':''} data-act="nsmove">${l}</label>`;
  return `<div class="hdr plain"><button class="back" data-act="stop" data-k="${esc(V.k)}">‹ ${esc(s.customer)}</button></div>
  <div class="wrap">
    <h2>NS · can't service</h2>
    <div class="card"><div class="lbl">WHY</div>
      <div class="chips">${REASONS.map(r => `<button class="chip ${f.reason===r?'on':''}" data-act="nsr" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>
      <input id="nsreason" type="text" placeholder="Or type the reason" value="${esc(REASONS.includes(f.reason)?'':f.reason)}"></div>
    <div class="card"><div class="lbl">RESCHEDULE</div>
      ${opt('next', `Next workday (${nice(nx)})`)}
      ${opt('pick', 'Pick a day')}
      ${f.move==='pick' ? `<input id="nspick" type="date" value="${f.pick}" min="${nx}">` : ''}
      ${opt('catchup', 'Save for catch-up day')}
      ${opt('none', 'Don\'t reschedule (office handles it)')}</div>
    <button class="btn pri big" data-act="savens">Save NS</button>
  </div>${nav()}`;
}

/* customers + history */
function viewCustomers(){
  const q = (V.q || '').toLowerCase();
  const list = [...S.stops].sort((a,b) => a.customer.localeCompare(b.customer)).filter(s => { if (!q) return true; const qd = q.replace(/\D/g,''); return (s.customer + ' ' + s.address).toLowerCase().includes(q) || (qd.length >= 3 && s.contacts.some(c => digits(c.phone).includes(qd))); });
  return `<div class="hdr"><h1>Customers</h1><div class="sm">${S.stops.length} on your route</div></div>
  <div class="wrap"><button class="btn pri big" data-act="add">+ Add customer</button><input id="cq" type="search" placeholder="Search name, address or phone #" value="${esc(V.q||'')}" aria-label="Search customers">
  ${list.map(s => { const n = S.records.filter(r => r.key === keyOf(s)).length; return `<button class="card" style="text-align:left" data-act="customer" data-k="${esc(keyOf(s))}"><span class="row"><span class="name">${esc(s.customer)}</span><span class="muted">${esc(s.code)}</span></span><span class="addr">${esc(s.address)}</span><span class="muted">${n} visit${n===1?'':'s'} recorded</span></button>`; }).join('') || '<div class="muted">No customers yet.</div>'}
  </div>${nav()}`;
}
function viewCustomer(){
  const s = stopByKey(V.k); if (!s) return go('customers');
  const recs = S.records.filter(r => r.key === V.k).sort((a,b) => b.date.localeCompare(a.date) || b.t - a.t);
  return `<div class="hdr plain"><button class="back" data-act="nav" data-v="customers">‹ Customers</button></div>
  <div class="wrap"><h2>${esc(s.customer)}</h2><div class="addr">${esc([s.address,s.city,s.state].filter(Boolean).join(', '))} · route ${esc(s.code)}</div>
  <div class="g2"><button class="btn" data-act="stop" data-k="${esc(V.k)}">Open stop</button><button class="btn" data-act="edit" data-k="${esc(V.k)}">Edit customer</button></div>
  ${(S.pics || []).filter(x => x.key === V.k).length ? `<div class="lbl" style="margin-top:6px">PHOTOS</div><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${(S.pics || []).filter(x => x.key === V.k).sort((a,b) => b.t - a.t).map(x => `<figure style="margin:0"><img class="thumb" style="width:100%;height:110px" data-photo="${x.id}" alt="${esc(x.note || 'Photo')}"><figcaption class="muted" style="font-size:12px">${esc(nice(x.date))}${x.note ? ' · ' + esc(x.note) : ''}</figcaption></figure>`).join('')}</div>` : ''}
  <div class="lbl" style="margin-top:6px">PAST VISITS</div>
  ${recs.map(r => `<div class="card" style="flex-direction:row;align-items:center">${r.photo ? `<img class="thumb" data-photo="${r.id}" alt="Ticket">` : '<div class="thumb"></div>'}
    <div style="flex:1;display:flex;flex-direction:column;gap:2px"><span class="row"><span class="name">${esc(nice(r.date))}</span><span class="svc">${esc(r.status)}</span></span>
    ${r.areas && r.areas.length ? `<span class="muted">${esc(r.areas.join(' · '))}</span>` : ''}
    ${r.timeIn ? `<span class="muted">${esc(r.svc || '')} · in ${esc(r.timeIn)}, out ${esc(r.timeOut || '')}${r.pay ? ' · ' + esc(r.pay === 'COD' ? `COD $${(r.paid||0).toFixed(2)} ${r.method||''}${r.checkNo ? ' #' + r.checkNo : ''}` : r.pay === 'BILL' ? 'Bill' : 'Other') : ''}</span>` : ''}
    ${r.product ? `<span class="muted">${esc(r.product)}</span>` : ''}
    <span style="font-size:14px">${esc(r.notes || r.reason || '')}</span></div></div>`).join('') || '<div class="muted">No visits recorded in the app yet.</div>'}
  </div>${nav()}`;
}

/* settings */
function viewSettings(){
  const st = S.settings, codes = [...new Set(S.stops.map(s => s.code))].sort();
  const photos = S.records.filter(r => r.photo).length;
  return `<div class="hdr"><h1>Settings</h1><div class="sm">Everything here stays on this phone, encrypted.</div></div>
  <div class="wrap">
    ${V.importNote ? `<div class="banner">${esc(V.importNote)}</div>` : ''}
    <div class="card"><div class="lbl">ROUTE FILE</div>
      <div class="muted">${S.stops.length ? `${S.stops.length} stops across ${codes.length} route day${codes.length===1?'':'s'}: ${esc(codes.join(', '))}` : 'Nothing loaded yet.'}</div>
      <label class="btn pri" for="imp">Import route file (.xlsx or .csv)</label><input id="imp" type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden>
      <div class="muted">Importing replaces the stop list. Your visit history stays.</div>
      <button class="btn" data-act="saveroute">Save route file (.xlsx)</button>
      <div class="muted">Saves your customer list, including anything you added or changed in the app, as a new Route sheets.xlsx. If you import an older file, the app keeps anything you added, changed or removed on the phone since your last save.</div>
      <button class="btn" data-act="sample">Load sample route (fake customers)</button></div>
    <div class="card"><div class="lbl">YOU</div>
      <label class="muted" for="sname">Your name (used in texts)</label><input id="sname" type="text" value="${esc(st.name)}">
      <label class="muted" for="sco">Company</label><input id="sco" type="text" value="${esc(st.company)}">
      <label class="muted" for="sroute">Route number</label><input id="sroute" type="number" inputmode="numeric" value="${esc(st.route)}">
      <button class="btn" data-act="savesettings">Save</button></div>
    <div class="card"><div class="lbl">YOUR PRODUCTS</div>
      ${(S.products || []).length ? S.products.map((p, i) => `<div class="contact"><span>${esc(p.name)}<br><span class="muted">EPA ${esc(p.epa || 'not set')}</span></span><button class="btn" data-act="proddel" data-i="${i}" aria-label="Remove ${esc(p.name)}">Remove</button></div>`).join('') : '<div class="muted">Products get added here the first time you use them on the Done screen.</div>'}</div>
    <div class="card"><div class="lbl">BACKUP</div>
      <div class="muted">${S.records.length} records, ${photos} ticket photos on this phone. Export saves them as folders (Customers / Daily) in a .zip you can keep in Files or send to your PC.</div>
      <button class="btn pri" data-act="export">Export everything (.zip)</button></div>
    <div class="card"><div class="lbl">SECURITY</div>
      <div class="muted">Locks itself after 5 minutes of not being used. Your PIN never leaves the phone and can't be recovered, so don't forget it.</div>
      ${FACE ? '<div class="muted">Face ID unlock is on.</div><button class="btn" data-act="faceoff">Turn off Face ID</button>' : '<button class="btn pri" data-act="faceon">Turn on Face ID unlock</button><div class="muted">Your PIN still works as a backup.</div>'}
      <button class="btn" data-act="lock">Lock now</button>
      ${V.wipe ? `<div class="banner" style="color:var(--redt)">This deletes every stop, record and photo on this phone. Export first if you need them.</div><div class="g2"><button class="btn" data-act="wipe0">Cancel</button><button class="btn pri" data-act="wipe2">Erase it all</button></div>` : `<button class="btn" data-act="wipe1" style="color:var(--redt)">Erase everything</button>`}</div>
    <div class="muted" style="text-align:center;padding:8px 0">Route · Phase 1 · built by Squanch Cave Studios</div>
  </div>${nav()}`;
}

/* lock screens */
function viewLock(setup, err=''){
  return `<form class="lock" id="lockf">
    <div class="logo">${ic.lock}</div>
    <h1>${setup ? 'Set your PIN' : 'Route'}</h1>
    <div class="muted">${setup ? 'Pick a 4 to 8 digit PIN. It encrypts everything in the app. There is no reset, so pick one you won\'t forget.' : 'Enter your PIN to unlock.'}</div>
    <input id="pin" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="${setup?'new-password':'current-password'}" placeholder="PIN" aria-label="PIN">
    ${setup ? '<input id="pin2" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="new-password" placeholder="Same PIN again" aria-label="Confirm PIN">' : ''}
    <div class="err" id="perr">${esc(err)}</div>
    <button class="btn pri big" type="submit">${setup ? 'Set PIN' : 'Unlock'}</button>
    ${!setup && FACE ? '<button class="btn big" type="button" id="faceBtn">Unlock with Face ID</button>' : ''}
  </form>`;
}

function render(){
  if (!S) return;
  const v = {today:viewToday, stop:viewStop, done:viewDone, ns:viewNS, customers:viewCustomers, customer:viewCustomer, settings:viewSettings, edit:viewEdit}[V.view] || viewToday;
  app.innerHTML = v();
  if (['customer','stop'].includes(V.view)) for (const img of app.querySelectorAll('img[data-photo]')) loadPhoto(img.dataset.photo).then(b => { if (b) img.src = URL.createObjectURL(new Blob([b], {type:'image/jpeg'})); }).catch(() => {});
}
