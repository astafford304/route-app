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
    try { if (typeof V !== 'undefined' && V.view === 'today' && !V.reorder) foldToday(); } catch (e) { console.error(e); }
    try { backupNote(); } catch (e) { console.error(e); }
    return out;
  };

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
    [['done', 'Done', done], ['ns', 'Skipped · NS', ns]].forEach(([k, label, arr]) => {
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
