/* Today list: finished stops fold into a "Done" section and NS stops into "Skipped",
   so the list only shows what's left. Tap a section to open it, check a stop or undo it. */
(function(){
  const open = {done:false, ns:false};
  const st = document.createElement('style');
  st.textContent = '.fold summary{list-style:none;justify-content:space-between}'
    + '.fold summary::-webkit-details-marker{display:none}'
    + '.fold-ar{display:inline-block;transition:transform .15s}'
    + '.fold[open] .fold-ar{transform:rotate(90deg)}'
    + '.fold-box{display:flex;flex-direction:column;gap:10px;padding-top:10px}';
  document.head.appendChild(st);

  const orig = window.render;
  window.render = function(){
    const out = orig.apply(this, arguments);
    try { if (typeof V !== 'undefined' && V.view === 'today') markRNS(); } catch (e) { console.error(e); }
    try { if (typeof V !== 'undefined' && V.view === 'today' && !V.reorder) foldToday(); } catch (e) { console.error(e); }
    try { if (typeof V !== 'undefined' && V.view === 'stop') springButton(); } catch (e) { console.error(e); }
    try { if (typeof V !== 'undefined' && V.view === 'done') statusLabels(); } catch (e) { console.error(e); }
    try { backupNote(); } catch (e) { console.error(e); }
    return out;
  };

  // Done screen status chips use the office's wording
  function statusLabels(){
    const L = {RS:'RS · regular service', RNS:'RNS · request no service', ANS:'ANS · accounting no service'};
    for (const b of document.querySelectorAll('#app [data-act="fstatus"]')) if (L[b.dataset.s]) b.textContent = L[b.dataset.s];
  }

  function foldToday(){
    const root = document.getElementById('app');
    const handled = [...root.querySelectorAll('.wrap > .card.dim')].filter(c => c.querySelector(':scope > .top > .chk'));
    if (!handled.length) return;
    const wrap = handled[0].parentNode;
    const left = [...wrap.querySelectorAll(':scope > .card:not(.dim)')].filter(c => c.querySelector(':scope > .top > .chk')).length;
    const anchor = wrap.querySelector(':scope > [data-act="reorder"], :scope > [data-act="report"]');
    const done = [], ns = [];
    handled.forEach(c => (c.querySelector('.chk.ns') ? ns : done).push(c));

    if (!left) {
      const c = document.createElement('div');
      c.className = 'card';
      c.innerHTML = '<div class="name">Route\'s done ✓</div><div class="muted">Every stop is handled. Send the day to the office below.</div>';
      wrap.insertBefore(c, anchor);
    }
    [['done', 'Done', done], ['ns', 'Skipped · NS / RNS', ns]].forEach(([k, label, arr]) => {
      if (!arr.length) return;
      const d = document.createElement('details');
      d.className = 'fold';
      d.open = open[k];
      d.addEventListener('toggle', () => { open[k] = d.open; });
      const s = document.createElement('summary');
      s.className = 'btn';
      s.innerHTML = '<span>' + label + ' (' + arr.length + ')</span><span class="fold-ar" aria-hidden="true">›</span>';
      const box = document.createElement('div');
      box.className = 'fold-box';
      arr.forEach(c => box.appendChild(c));
      d.append(s, box);
      wrap.insertBefore(d, anchor);
    });
  }

  /* RNS till spring: customer asked for no service until spring. The stop drops off the route
     and comes back the first time its normal route day comes up in March. */
  function springMonth(date){
    const d = parseYmd(date);
    return (d.getMonth() < 2 ? d.getFullYear() : d.getFullYear() + 1) + '-03';
  }
  const monthName = ym => MON[+ym.slice(5) - 1] + ' ' + ym.slice(0, 4);

  // RNS stops on the Today list show "RNS" and fold in with the skipped stops
  function markRNS(){
    const root = document.getElementById('app');
    for (const b of root.querySelectorAll('.chk[aria-label$="marked RNS"]')) { b.textContent = 'RNS'; b.className = 'chk ns'; }
  }

  function springButton(){
    const s = stopByKey(V.k); if (!s) return;
    const nsBtn = document.querySelector('#app .wrap > .g2 > [data-act="ns"]'); if (!nsBtn) return;
    const row = nsBtn.parentNode, k = keyOf(s);
    if (s.rnsUntil && s.rnsUntil > V.date.slice(0, 7)) {
      const b = document.createElement('div');
      b.className = 'banner';
      b.textContent = 'RNS till spring. Back on its route day (' + s.code + ') in ' + monthName(s.rnsUntil) + '.';
      const u = document.createElement('button');
      u.className = 'btn'; u.dataset.act = 'rnsundo'; u.dataset.k = k;
      u.textContent = 'Undo RNS till spring';
      row.after(b, u);
    } else {
      const btn = document.createElement('button');
      btn.className = 'btn big'; btn.dataset.act = 'rnsspring'; btn.dataset.k = k;
      btn.textContent = 'RNS · till spring (back ' + monthName(springMonth(V.date)) + ')';
      row.after(btn);
    }
  }

  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('[data-act="rnsspring"], [data-act="rnsundo"]');
    if (!b || typeof S === 'undefined' || !S) return;
    const k = b.dataset.k, s = stopByKey(k); if (!s) return;
    try {
      if (b.dataset.act === 'rnsspring') {
        s.rnsUntil = springMonth(V.date); s.editedT = Date.now();
        S.records = S.records.filter(r => !(r.key === k && r.date === V.date));
        S.records.push({id:uid(), key:k, customer:s.customer, fromCode:s.code, date:V.date, t:Date.now(), status:'RNS', reason:'Till spring', photo:false});
        S.carries = S.carries.filter(c => c.key !== k);
        await save();
        toast(s.customer + ': RNS till ' + monthName(s.rnsUntil));
        go('today');
      } else {
        s.rnsUntil = ''; s.editedT = Date.now();
        S.records = S.records.filter(r => !(r.key === k && r.date === V.date && r.status === 'RNS' && r.reason === 'Till spring'));
        await save();
        toast(s.customer + ' is back on the route');
        render();
      }
    } catch (err) { console.error(err); toast('Couldn\'t save that'); }
  });

  /* Backup reminder: remembers when you last exported, nags on Today after 7 days. */
  document.addEventListener('click', e => {
    if (!e.target.closest || !e.target.closest('[data-act="export"]')) return;
    try { if (typeof S !== 'undefined' && S) { S.lastBackup = Date.now(); save(); setTimeout(() => { try { if (S) render(); } catch (x) {} }, 500); } } catch (err) { console.error(err); }
  }, true);

  function ago(t){
    const d = Math.floor((Date.now() - t) / 864e5);
    return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago';
  }
  function backupNote(){
    if (typeof S === 'undefined' || !S || typeof V === 'undefined') return;
    const root = document.getElementById('app');
    const last = S.lastBackup;
    if (V.view === 'today') {
      const has = (S.records && S.records.length) || (S.pics && S.pics.length);
      if (!has || (last && Date.now() - last < 7 * 864e5)) return;
      const wrap = root.querySelector(':scope > .wrap');
      if (!wrap) return;
      const b = document.createElement('div');
      b.className = 'banner';
      b.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px';
      b.innerHTML = '<span>' + (last ? 'Last backup ' + ago(last) + '.' : 'No backup yet.') + ' Export to keep a copy off the phone.</span>'
        + '<button class="btn amb" data-act="export" style="flex:none;min-height:40px">Back up</button>';
      wrap.prepend(b);
    } else if (V.view === 'settings') {
      const btn = root.querySelector('[data-act="export"]');
      if (!btn) return;
      const m = document.createElement('div');
      m.className = 'muted';
      m.textContent = last ? 'Last backup: ' + ago(last) + ' (' + new Date(last).toLocaleDateString() + ')' : 'No backup made yet.';
      btn.after(m);
    }
  }
})();
