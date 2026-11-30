/* Mines — grille 5×5 : retournez des gemmes, évitez les mines (retour théorique 96 %) */
(() => {
const RC = window.RC;
const N = 25, EDGE = 0.96, COUNTS = [1, 3, 5, 8, 12];
const GEM = '<svg viewBox="0 0 24 24"><path d="M7 4h10l4 5-9 11L3 9z" fill="url(#gemg)" stroke="#fff4c8" stroke-width=".7" stroke-linejoin="round"/><path d="M3 9h18M9.5 4L8 9l4 11M14.5 4L16 9l-4 11" fill="none" stroke="#fff4c8" stroke-opacity=".7" stroke-width=".6"/></svg>';
const BOMB = '<svg viewBox="0 0 24 24"><g stroke="#e0505a" stroke-width="1.8" stroke-linecap="round"><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/></g><circle cx="12" cy="12" r="6" fill="#1a1013" stroke="#e0505a" stroke-width="1.4"/><circle cx="10" cy="10" r="1.6" fill="#ff9aa0" opacity=".8"/></svg>';
const mult = (k, M) => { if (!k) return 1; let m = EDGE; for (let i = 0; i < k; i++) m *= (N - i) / (N - M - i); return Math.floor(m * 100 + 1e-9) / 100; };

RC.registerGame({
  id: 'mines', name: 'Mines', tagline: 'Gemmes à ramasser, mines à éviter', max: 10000,
  thumb: `<svg viewBox="0 0 160 120" fill="none"><defs><linearGradient id="gm0" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e3a1"/><stop offset="1" stop-color="#c79a35"/></linearGradient></defs>
    ${[0, 1, 2].map((r) => [0, 1, 2].map((c) => `<rect x="${34 + c * 31}" y="${14 + r * 31}" width="27" height="27" rx="6" fill="${r === 1 && c === 1 ? '#1a1013' : '#0f3a2b'}" stroke="${r === 1 && c === 1 ? '#e0505a' : '#d9b25a'}" stroke-opacity="${r === 1 && c === 1 ? 1 : .55}"/>`).join('')).join('')}
    <path d="M45 28h9l4 5-8.5 10L41 33z" fill="url(#gm0)"/><path d="M107 59h9l4 5-8.5 10L103 64z" fill="url(#gm0)"/><circle cx="80" cy="73" r="7" fill="#e0505a"/><path d="M80 63v-4M80 87v-4M70 73h-4M94 73h-4" stroke="#e0505a" stroke-width="2.2" stroke-linecap="round"/></svg>`,

  mount(stage, controls, ctx) {
    stage.innerHTML = `
      <svg width="0" height="0" style="position:absolute"><defs><linearGradient id="gemg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b3"/><stop offset=".55" stop-color="#e2b650"/><stop offset="1" stop-color="#a97a22"/></linearGradient></defs></svg>
      <div class="mn-info"><div><small>Multiplicateur</small><b class="mn-mult">×1,00</b></div><div><small>Prochaine gemme</small><b class="mn-next">—</b></div></div>
      <div class="mn-grid">${Array.from({ length: N }, (_, i) => `<button class="mn-cell" data-i="${i}" aria-label="Case ${i + 1}"></button>`).join('')}</div>
      <div class="result"></div>`;
    controls.innerHTML = '<div class="pills"></div><div class="bb"></div><div class="actions"></div>';
    const cells = RC.$$('.mn-cell', stage), multEl = RC.$('.mn-mult', stage), nextEl = RC.$('.mn-next', stage), resultEl = RC.$('.result', stage);
    const pills = RC.$('.pills', controls), bbHost = RC.$('.bb', controls), actions = RC.$('.actions', controls);
    const bb = ctx.betBar(bbHost, {});

    let M = 3, state = 'idle', stake = 0, allIn = false, mines = new Set(), opened = new Set();
    const k = () => opened.size;
    const payoutNow = () => Math.floor(stake * mult(k(), M));

    function renderPills() {
      pills.innerHTML = COUNTS.map((c) => `<button class="pill ${c === M ? 'on' : ''}" data-m="${c}" ${state !== 'idle' ? 'disabled' : ''}>${c} mine${c > 1 ? 's' : ''}</button>`).join('');
    }
    function info() {
      multEl.textContent = RC.fmtMult(mult(k(), M)).replace(/^×(\d+)$/, '×$1,00');
      nextEl.textContent = k() < N - M ? RC.fmtMult(mult(k() + 1, M)) : '—';
    }
    function setActions(mode) {
      const idle = mode === 'idle';
      pills.style.display = bbHost.style.display = idle ? '' : 'none';
      if (idle) actions.innerHTML = '<button class="btn" data-a="start">Commencer</button>';
      else if (mode === 'play') actions.innerHTML = `<div class="ck-actions"><button class="btn ghost two-line" data-a="cash" ${k() ? '' : 'disabled'}>Encaisser<small>${RC.fmt(payoutNow())}</small></button><button class="btn two-line" data-a="rand">Case au hasard<small>${RC.fmtMult(mult(k() + 1, M))}</small></button></div>`;
      else actions.innerHTML = '<div class="ck-actions"><button class="btn ghost" disabled>…</button><button class="btn" disabled>…</button></div>';
    }
    function clearGrid() {
      cells.forEach((c) => { c.className = 'mn-cell'; c.innerHTML = ''; c.disabled = true; });
    }

    function start() {
      if (state !== 'idle') return;
      const bet = bb.get(), t = RC.wallet.take(bet);
      if (!t) { bbHost.classList.remove('shake'); void bbHost.offsetWidth; bbHost.classList.add('shake'); RC.buzz(60); return; }
      stake = bet; allIn = t.allIn; state = 'play';
      mines = new Set(RC.shuffle(Array.from({ length: N }, (_, i) => i)).slice(0, M)); opened = new Set();
      resultEl.className = 'result'; clearGrid(); cells.forEach((c) => { c.disabled = false; });
      renderPills(); info(); setActions('play');
    }

    function open(i) {
      if (state !== 'play' || opened.has(i)) return;
      if (RC.lucky() && k() && mult(k() + 1, M) > RC.LUCKY_MAXMULT) { cash(); return; } // plafond de la session
      const c = cells[i];
      if (mines.has(i) && RC.lucky()) { // session chanceuse : la mine change de place
        const free = [...Array(N).keys()].filter((j) => j !== i && !opened.has(j) && !mines.has(j));
        if (free.length) { mines.delete(i); mines.add(RC.pick(free)); }
      }
      if (mines.has(i)) {
        state = 'busy'; c.classList.add('open', 'mine', 'hit'); c.innerHTML = BOMB;
        RC.sfx.boom(); RC.buzz([70, 30, 110]); stage.classList.remove('hit'); void stage.offsetWidth; stage.classList.add('hit');
        RC.settle({ game: 'mines', stake, payout: 0, allIn, resultEl, label: 'Boum !' });
        reveal(); after(); return;
      }
      opened.add(i); c.classList.add('open', 'gem'); c.innerHTML = GEM; c.disabled = true;
      RC.sfx.gem(); RC.buzz(12);
      info();
      if (k() === N - M) { RC.achieve('mines_clear'); cash(); return; }
      setActions('play');
    }
    function cash() {
      if (state !== 'play' && state !== 'busy') return;
      if (!k()) return;
      const p = payoutNow(), mm = mult(k(), M); state = 'busy';
      RC.settle({ game: 'mines', stake, payout: p, allIn, resultEl, label: 'Encaissé · ' + RC.fmtMult(mm) });
      reveal(); after();
    }
    function reveal() {
      cells.forEach((c, i) => {
        c.disabled = true;
        if (opened.has(i) || c.classList.contains('hit')) return;
        c.classList.add('open', 'ghost', mines.has(i) ? 'mine' : 'gem'); c.innerHTML = mines.has(i) ? BOMB : GEM;
      });
    }
    function after() {
      setActions('wait');
      ctx.sleep(2000).then(() => { if (!ctx.alive) return; state = 'idle'; clearGrid(); opened = new Set(); info(); renderPills(); setActions('idle'); bb.lock(false); });
    }

    stage.addEventListener('click', (e) => { const c = e.target.closest('.mn-cell'); if (c && !c.disabled) open(+c.dataset.i); });
    pills.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b || state !== 'idle') return; M = +b.dataset.m; RC.sfx.tap(); renderPills(); info(); });
    actions.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      RC.sfx.tap();
      if (b.dataset.a === 'start') start();
      else if (b.dataset.a === 'cash') cash();
      else if (b.dataset.a === 'rand') { const free = [...Array(N).keys()].filter((i) => !opened.has(i)); open(RC.pick(free)); }
    });

    ctx.onLeave(() => {
      if (state === 'play') { state = 'done'; RC.round({ game: 'mines', stake, payout: k() ? payoutNow() : stake, allIn }); }
    });

    clearGrid(); cells.forEach((c) => { c.disabled = true; }); info(); renderPills(); setActions('idle');
  },
});
})();
