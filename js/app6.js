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
})();
