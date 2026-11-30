/* La poule qui traverse la route — chaque voie franchie fait monter le multiplicateur */
(() => {
const RC = window.RC;
const LH = 64, MAX = 24, EDGE = 0.96;
const LEVELS = { easy: { p: 0.92, name: 'Facile' }, mid: { p: 0.85, name: 'Moyen' }, hard: { p: 0.75, name: 'Difficile' } };
const CAR_COLORS = ['#b3262e', '#e8dcc0', '#2f6f8f', '#d9b25a', '#5d3a7a', '#1f8f5f'];

const HEN = `<svg viewBox="0 0 56 56" width="52" height="52"><ellipse cx="28" cy="50" rx="14" ry="3" fill="rgba(0,0,0,.35)"/>
  <path d="M10 30c0-9 8-16 18-16s16 6 16 15-5 17-17 17c-10 0-17-6-17-16z" fill="#f7f1e3"/>
  <path d="M12 30c-4-2-6-6-5-10 4 1 8 3 10 7z" fill="#e5dcc6"/>
  <path d="M20 31c4-3 11-3 15 1-3 6-11 8-15-1z" fill="#e8dfc9" stroke="#cfc3a6" stroke-width=".8"/>
  <path d="M33 12c0-4 3-6 5-4 1-3 5-3 6 0 3-1 4 3 2 5-3 2-8 2-13-1z" fill="#c9303a"/>
  <path d="M44 22l7 3-7 3z" fill="#e69a2e"/><path d="M43 28c1 3 1 5-1 6 0-2 0-4 1-6z" fill="#c9303a"/>
  <circle cx="39" cy="21" r="2" fill="#1b1b1b"/><circle cx="39.6" cy="20.4" r=".6" fill="#fff"/>
  <path d="M24 46v5M32 46v5M21 52h6M29 52h6" stroke="#e69a2e" stroke-width="2" stroke-linecap="round"/></svg>`;

RC.registerGame({
  id: 'chicken', name: 'La poule', tagline: 'Traversez sans vous faire écraser', max: 10000,
  thumb: `<svg viewBox="0 0 160 120" fill="none"><rect x="0" y="30" width="160" height="60" fill="#16211c"/>
    <path d="M0 60h160" stroke="#f4ead2" stroke-opacity=".55" stroke-width="2" stroke-dasharray="14 12"/>
    <rect x="12" y="38" width="38" height="17" rx="5" fill="#b3262e"/><rect x="30" y="41" width="14" height="9" rx="2" fill="#0c1511"/>
    <rect x="108" y="66" width="38" height="17" rx="5" fill="#d9b25a"/><rect x="114" y="69" width="14" height="9" rx="2" fill="#0c1511"/>
    <g transform="translate(62 14) scale(1.3)"><path d="M10 30c0-9 8-16 18-16s16 6 16 15-5 17-17 17c-10 0-17-6-17-16z" fill="#f7f1e3"/><path d="M33 12c0-4 3-6 5-4 1-3 5-3 6 0 3-1 4 3 2 5-3 2-8 2-13-1z" fill="#c9303a"/><path d="M44 22l7 3-7 3z" fill="#e69a2e"/><circle cx="39" cy="21" r="2" fill="#1b1b1b"/></g></svg>`,

  mount(stage, controls, ctx) {
    stage.classList.add('ck-stage');
    stage.innerHTML = `
      <div class="ck-info"><b class="ck-mult">×1,00</b><span class="ck-pot"></span></div>
      <div class="ck-road"></div>
      <div class="ck-hen">${HEN}</div>
      <div class="result float"></div>`;
    controls.innerHTML = '<div class="pills"></div><div class="bb"></div><div class="actions"></div>';
    const road = RC.$('.ck-road', stage), hen = RC.$('.ck-hen', stage), resultEl = RC.$('.result', stage);
    const multEl = RC.$('.ck-mult', stage), potEl = RC.$('.ck-pot', stage);
    const pills = RC.$('.pills', controls), bbHost = RC.$('.bb', controls), actions = RC.$('.actions', controls);
    const bb = ctx.betBar(bbHost, {});

    let level = 'mid', state = 'idle', n = 0, stake = 0, allIn = false, pendingSurvive = null;
    const P = () => LEVELS[level].p;
    const mult = (k) => Math.floor((EDGE / Math.pow(P(), k)) * 100) / 100;
    const payoutAt = (k) => Math.floor(stake * mult(k));

    /* voies */
    road.style.height = (MAX + 1) * LH + 'px';
    let lanes = '<div class="ck-lane start" style="bottom:0"><span>Départ</span></div>';
    for (let i = 1; i <= MAX; i++) {
      const dur = 3.2 + RC.rand() * 3.6, delay = -RC.rand() * dur, col = RC.pick(CAR_COLORS), rtl = i % 2 === 0;
      lanes += `<div class="ck-lane ${i === MAX ? 'end' : ''}" style="bottom:${i * LH}px" data-i="${i}">
        <div class="car ${rtl ? 'rtl' : ''}" style="animation-duration:${dur.toFixed(2)}s;animation-delay:${delay.toFixed(2)}s"><i style="--c:${col}"></i></div>
        <em class="tag"></em></div>`;
    }
    road.innerHTML = lanes;
    const laneEl = (i) => road.querySelector(`[data-i="${i}"]`);
    function updateTags() {
      road.querySelectorAll('.tag').forEach((t, idx) => { t.textContent = RC.fmtMult(mult(idx + 1)); });
    }
    function paintLanes() {
      road.querySelectorAll('.ck-lane[data-i]').forEach((l) => {
        const i = +l.dataset.i;
        l.classList.toggle('passed', i <= n && state !== 'idle');
        l.classList.toggle('next', i === n + 1 && (state === 'active' || state === 'idle' || state === 'moving'));
      });
    }
    function scroll() { road.style.transform = `translateY(${n * LH}px)`; }
    function info() {
      if (state === 'idle' || n === 0) { multEl.textContent = RC.fmtMult(mult(1)).replace('×', '×'); potEl.textContent = 'Première voie'; return; }
      multEl.textContent = RC.fmtMult(mult(n)); potEl.textContent = 'Gain ' + RC.fmt(payoutAt(n));
    }

    function renderPills() {
      pills.innerHTML = Object.entries(LEVELS).map(([k, v]) => `<button class="pill ${k === level ? 'on' : ''}" data-l="${k}" ${state !== 'idle' ? 'disabled' : ''}>${v.name}</button>`).join('');
    }
    function setActions(mode) {
      pills.style.display = bbHost.style.display = mode === 'idle' ? '' : 'none';
      if (mode === 'idle') actions.innerHTML = '<button class="btn" data-a="go">Traverser</button>';
      else if (mode === 'active') {
        actions.innerHTML = `<div class="ck-actions"><button class="btn ghost two-line" data-a="cash">Encaisser<small>${RC.fmt(payoutAt(n))}</small></button>
          <button class="btn two-line" data-a="go">Avancer<small>${RC.fmtMult(mult(n + 1))}</small></button></div>`;
      } else actions.innerHTML = '<div class="ck-actions"><button class="btn ghost" disabled>…</button><button class="btn" disabled>…</button></div>';
    }

    function resetRound() {
      n = 0; state = 'idle'; hen.className = 'ck-hen'; scroll(); paintLanes(); info(); renderPills(); setActions('idle');
      bb.lock(false);
    }

    async function go() {
      if (state === 'idle') {
        const bet = bb.get(), t = RC.wallet.take(bet);
        if (!t) { bbHost.classList.remove('shake'); void bbHost.offsetWidth; bbHost.classList.add('shake'); RC.buzz(60); return; }
        stake = bet; allIn = t.allIn; n = 0;
        resultEl.className = 'result float'; hen.className = 'ck-hen';
        road.querySelectorAll('.car.kill').forEach((c) => c.remove());
        state = 'active'; renderPills();
      }
      if (state !== 'active') return;
      state = 'moving'; setActions('wait');
      pendingSurvive = RC.lucky() || RC.rand() < P();
      n++; paintLanes(); scroll(); info();
      hen.classList.remove('hop'); void hen.offsetWidth; hen.classList.add('hop');
      RC.sfx.step(); RC.buzz(15);
      await ctx.sleep(420); if (!ctx.alive) return;
      if (pendingSurvive) {
        pendingSurvive = null;
        if (n === 10) RC.achieve('chicken10');
        if (n >= MAX || (RC.lucky() && mult(n + 1) > RC.LUCKY_MAXMULT)) { cash(); return; }
        state = 'active'; setActions('active'); paintLanes();
      } else {
        pendingSurvive = null;
        await crash(); if (!ctx.alive) return;
        state = 'dead';
        RC.settle({ game: 'chicken', stake, payout: 0, allIn, resultEl, label: 'Écrasée à la voie ' + n });
        after();
      }
    }

    async function crash() {
      const lane = laneEl(n), w = stage.clientWidth;
      const car = RC.html(`<div class="car kill"><i style="--c:#b3262e"></i></div>`);
      car.style.cssText = `left:0;transform:translateX(${w + 20}px);animation:none;transition:transform .32s cubic-bezier(.5,0,1,.7)`;
      lane.appendChild(car);
      void car.offsetWidth;
      car.style.transform = `translateX(${w / 2 - 34}px)`;
      await ctx.sleep(300); if (!ctx.alive) return;
      hen.classList.add('dead'); RC.sfx.boom(); RC.buzz([60, 30, 90]);
      stage.classList.remove('hit'); void stage.offsetWidth; stage.classList.add('hit');
      car.style.transition = 'transform .5s linear'; car.style.transform = `translateX(-120px)`;
      await ctx.sleep(550);
    }

    function cash() {
      if (state !== 'active' && state !== 'moving') return;
      state = 'done';
      hen.classList.add('win');
      RC.settle({ game: 'chicken', stake, payout: payoutAt(n), allIn, resultEl, label: 'Encaissé · ' + RC.fmtMult(mult(n)) });
      after();
    }
    function after() {
      setActions('wait');
      ctx.sleep(1700).then(() => { if (ctx.alive) resetRound(); });
    }

    pills.addEventListener('click', (e) => {
      const b = e.target.closest('[data-l]'); if (!b || state !== 'idle') return;
      level = b.dataset.l; RC.sfx.tap(); renderPills(); updateTags(); info(); paintLanes();
    });
    actions.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      RC.sfx.tap();
      if (b.dataset.a === 'go') go(); else if (b.dataset.a === 'cash') cash();
    });

    ctx.onLeave(() => {
      if (state === 'moving') { // manche en cours : on la règle selon le tirage déjà fait
        const ok = pendingSurvive; state = 'done';
        RC.round({ game: 'chicken', stake, payout: ok ? payoutAt(n) : 0, allIn });
      } else if (state === 'active') {
        state = 'done';
        RC.round({ game: 'chicken', stake, payout: n > 0 ? payoutAt(n) : stake, allIn });
      }
    });

    updateTags(); resetRound();
  },
});
})();
