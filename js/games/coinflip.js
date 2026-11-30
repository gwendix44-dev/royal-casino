/* Pile ou face à mise doublée — chaque bon choix fait monter le gain ×1,96 */
(() => {
const RC = window.RC;
const STEP = 1.96, MAXS = 10;
const mult = (n) => Math.floor(Math.pow(STEP, n) * 100) / 100;

RC.registerGame({
  id: 'coinflip', name: 'Pile ou face', tagline: 'Doublez votre mise, ou presque', max: 10000,
  thumb: `<svg viewBox="0 0 160 120" fill="none"><defs><radialGradient id="cfg" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#f6e3a1"/><stop offset=".6" stop-color="#d9b25a"/><stop offset="1" stop-color="#8f6b21"/></radialGradient></defs>
    <ellipse cx="80" cy="102" rx="34" ry="6" fill="#000" opacity=".3"/><circle cx="80" cy="56" r="40" fill="url(#cfg)"/><circle cx="80" cy="56" r="32" stroke="#8f6b21" stroke-width="2" stroke-dasharray="3 3"/>
    <text x="80" y="71" text-anchor="middle" font-size="42" font-family="Georgia,serif" font-weight="700" fill="#5e4310">€</text></svg>`,

  mount(stage, controls, ctx) {
    stage.innerHTML = `
      <div class="cf-ladder"></div>
      <div class="cf-wrap"><div class="cf-coin"><div class="cf-face f"><b>€</b><small>PILE</small></div><div class="cf-face b"><b>♛</b><small>FACE</small></div></div></div>
      <div class="cf-info"><span class="cf-streak">Série 0</span></div>
      <div class="result"></div>`;
    controls.innerHTML = `
      <div class="cf-sides"><button class="pill on" data-s="pile">Pile</button><button class="pill" data-s="face">Face</button></div>
      <div class="bb"></div><div class="actions"></div>`;
    const ladder = RC.$('.cf-ladder', stage), coin = RC.$('.cf-coin', stage), wrap = RC.$('.cf-wrap', stage), streakEl = RC.$('.cf-streak', stage), resultEl = RC.$('.result', stage);
    const sides = RC.$('.cf-sides', controls), bbHost = RC.$('.bb', controls), actions = RC.$('.actions', controls);
    const bb = ctx.betBar(bbHost, {});

    let side = 'pile', state = 'idle', streak = 0, stake = 0, allIn = false, angle = 0, pendingWin = null;
    const payoutNow = () => Math.floor(stake * mult(streak));

    function paintLadder() {
      ladder.innerHTML = Array.from({ length: 8 }, (_, i) => `<i class="${streak > i ? 'done' : streak === i && state !== 'idle' ? 'cur' : ''}">${RC.fmtMult(mult(i + 1))}</i>`).join('');
    }
    function paintInfo() {
      streakEl.textContent = streak ? `Série ${streak} · gain ${RC.fmt(payoutNow())}` : 'Série 0';
    }
    function setActions(mode) {
      bbHost.style.display = mode === 'idle' ? '' : 'none';
      if (mode === 'idle') actions.innerHTML = '<button class="btn" data-a="flip">Lancer la pièce</button>';
      else if (mode === 'active') actions.innerHTML = `<div class="ck-actions"><button class="btn ghost two-line" data-a="cash">Encaisser<small>${RC.fmt(payoutNow())}</small></button><button class="btn two-line" data-a="flip">Doubler<small>${RC.fmtMult(mult(streak + 1))}</small></button></div>`;
      else actions.innerHTML = '<div class="ck-actions"><button class="btn ghost" disabled>…</button><button class="btn" disabled>…</button></div>';
      RC.$$('button', sides).forEach((b) => { b.disabled = mode === 'wait'; });
    }

    async function flip() {
      if (state === 'idle') {
        const bet = bb.get(), t = RC.wallet.take(bet);
        if (!t) { bbHost.classList.remove('shake'); void bbHost.offsetWidth; bbHost.classList.add('shake'); RC.buzz(60); return; }
        stake = bet; allIn = t.allIn; streak = 0; resultEl.className = 'result'; state = 'active';
      }
      if (state !== 'active') return;
      state = 'flipping'; setActions('wait'); paintLadder();
      const res = RC.lucky() ? side : (RC.rand() < 0.5 ? 'pile' : 'face'), ok = res === side;
      pendingWin = ok;
      const target = res === 'pile' ? 0 : 180;
      angle = angle + 360 * 4 + (((target - angle) % 360) + 360) % 360;
      coin.style.transition = RC.reducedMotion() ? 'none' : 'transform 1.25s cubic-bezier(.2,.7,.25,1)';
      coin.style.transform = `rotateY(${angle}deg)`;
      wrap.classList.remove('toss'); void wrap.offsetWidth; wrap.classList.add('toss');
      const tk = setInterval(() => RC.sfx.tick(), 110); ctx.onDispose(() => clearInterval(tk));
      await ctx.sleep(1300); clearInterval(tk); if (!ctx.alive) return;
      RC.sfx.thump(); RC.buzz(25);
      pendingWin = null;
      if (ok) {
        streak++; paintLadder(); paintInfo();
        if (streak >= 5) RC.achieve('coin5');
        if (streak >= MAXS || (RC.lucky() && mult(streak + 1) > RC.LUCKY_MAXMULT)) { cash(); return; }
        state = 'active'; setActions('active');
      } else {
        state = 'done';
        RC.settle({ game: 'coinflip', stake, payout: 0, allIn, resultEl, label: 'C’était ' + (side === 'pile' ? 'face' : 'pile') });
        streak = 0; paintInfo(); after();
      }
    }
    function cash() {
      if (state !== 'active' && state !== 'flipping') return;
      const p = payoutNow(), n = streak; state = 'done';
      RC.settle({ game: 'coinflip', stake, payout: p, allIn, resultEl, label: 'Série de ' + n + ' · ' + RC.fmtMult(mult(n)) });
      after();
    }
    function after() {
      setActions('wait');
      ctx.sleep(1700).then(() => { if (!ctx.alive) return; state = 'idle'; streak = 0; paintLadder(); paintInfo(); setActions('idle'); bb.lock(false); });
    }

    sides.addEventListener('click', (e) => {
      const b = e.target.closest('[data-s]'); if (!b || b.disabled) return;
      side = b.dataset.s; RC.sfx.tap();
      RC.$$('button', sides).forEach((x) => x.classList.toggle('on', x === b));
    });
    actions.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      RC.sfx.tap(); if (b.dataset.a === 'flip') flip(); else cash();
    });

    ctx.onLeave(() => {
      if (state === 'flipping') { state = 'done'; RC.round({ game: 'coinflip', stake, payout: pendingWin ? Math.floor(stake * mult(streak + 1)) : 0, allIn }); }
      else if (state === 'active') { state = 'done'; RC.round({ game: 'coinflip', stake, payout: streak ? payoutNow() : stake, allIn }); }
    });

    paintLadder(); paintInfo(); setActions('idle');
  },
});
})();
