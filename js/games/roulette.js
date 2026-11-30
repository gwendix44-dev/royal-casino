/* Roulette européenne — une seule case zéro, plusieurs mises possibles par tour */
(() => {
const RC = window.RC;
const ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const colorOf = (n) => (n === 0 ? 'green' : REDS.has(n) ? 'red' : 'black');
const TAU = Math.PI * 2, SLOT = TAU / 37;

/** Multiplicateur total (mise comprise) de la mise `key` pour le numéro `n`. */
function winMult(key, n) {
  const [k, v] = key.split(':');
  if (k === 'n') return +v === n ? 36 : 0;
  if (k === 'd') return n > 0 && Math.floor((n - 1) / 12) === +v ? 3 : 0;
  if (n === 0) return 0;
  switch (key) {
    case 'lo': return n <= 18 ? 2 : 0;
    case 'hi': return n >= 19 ? 2 : 0;
    case 'even': return n % 2 === 0 ? 2 : 0;
    case 'odd': return n % 2 === 1 ? 2 : 0;
    case 'red': return REDS.has(n) ? 2 : 0;
    case 'black': return !REDS.has(n) ? 2 : 0;
  }
  return 0;
}
const short = (c) => (c % 100 === 0 ? String(c / 100) : (c / 100).toFixed(2).replace('.', ','));

RC.registerGame({
  id: 'roulette', name: 'Roulette', tagline: 'Rouge, noir ou numéro plein', max: 10000,
  thumb: `<svg viewBox="0 0 160 120" fill="none"><circle cx="80" cy="62" r="40" stroke="#101914" stroke-width="17"/><circle cx="80" cy="62" r="40" stroke="#b3262e" stroke-width="17" stroke-dasharray="6.98 6.98"/><circle cx="80" cy="62" r="50" stroke="#d9b25a" stroke-width="3"/><circle cx="80" cy="62" r="29" stroke="#d9b25a" stroke-width="1.2"/><circle cx="80" cy="62" r="9" fill="#d9b25a"/><path d="M80 53v-16M80 71v16M71 62H55M89 62h16" stroke="#8f6b21" stroke-width="2"/><circle cx="104" cy="30" r="4.5" fill="#f4ead2"/></svg>`,

  mount(stage, controls, ctx) {
    const nums = Array.from({ length: 36 }, (_, i) => i + 1);
    const cell = (key, cls, label) => `<button class="rl-c ${cls}" data-b="${key}"><span>${label}</span><em class="stk"></em></button>`;
    stage.innerHTML = `
      <div class="rl-hist"></div>
      <div class="rl-table">
        ${cell('n:0', 'green zero', '0')}
        <div class="rl-nums">${nums.map((n) => cell('n:' + n, colorOf(n), n)).join('')}</div>
        <div class="rl-row3">${cell('d:0', 'out', '1 – 12')}${cell('d:1', 'out', '13 – 24')}${cell('d:2', 'out', '25 – 36')}</div>
        <div class="rl-row6">${cell('lo', 'out', '1–18')}${cell('even', 'out', 'Pair')}${cell('red', 'redc', '')}${cell('black', 'blackc', '')}${cell('odd', 'out', 'Impair')}${cell('hi', 'out', '19–36')}</div>
      </div>
      <div class="rl-pop"><div class="rl-pop-in"><canvas width="280" height="280"></canvas><div class="rl-num"></div><div class="result"></div></div></div>`;
    controls.innerHTML = `
      <div class="rl-tools"><button class="btn ghost small" data-a="undo">Annuler</button><div class="rl-total"><small>Total misé</small><b>0 €</b></div><button class="btn ghost small" data-a="clear">Effacer</button></div>
      <div class="bb"></div>
      <button class="btn" data-a="spin">Tourner</button>`;

    const histEl = RC.$('.rl-hist', stage), pop = RC.$('.rl-pop', stage), numEl = RC.$('.rl-num', stage), resultEl = RC.$('.result', stage);
    const canvas = RC.$('canvas', stage), g = canvas.getContext('2d');
    const totalEl = RC.$('.rl-total b', controls), bbHost = RC.$('.bb', controls), spinBtn = RC.$('[data-a=spin]', controls);
    const bb = ctx.betBar(bbHost, { label: 'Jeton' });
    // netteté sur écrans denses
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.height = 280 * dpr; canvas.style.width = canvas.style.height = '280px'; g.scale(dpr, dpr);

    let bets = {}, stack = [], busy = false, pending = null;
    RC.lastRoulette ||= [];
    const total = () => Object.values(bets).reduce((a, b) => a + b, 0);

    function paintHist() {
      histEl.innerHTML = RC.lastRoulette.slice(0, 10).map((n) => `<i class="${colorOf(n)}">${n}</i>`).join('') || '<span>Placez vos jetons</span>';
    }
    function paintBets() {
      RC.$$('.rl-c', stage).forEach((c) => {
        const a = bets[c.dataset.b], s = c.querySelector('.stk');
        s.textContent = a ? short(a) : ''; s.classList.toggle('on', !!a); c.classList.toggle('has', !!a);
      });
      totalEl.textContent = RC.fmt(total());
      spinBtn.disabled = busy || total() === 0;
    }

    stage.addEventListener('click', (e) => {
      if (busy) { if (e.target.closest('.rl-pop') && !pending) pop.classList.remove('open'); return; }
      const c = e.target.closest('.rl-c'); if (!c) return;
      const chip = bb.get();
      if (total() + chip > RC.wallet.balance) { bbHost.classList.remove('shake'); void bbHost.offsetWidth; bbHost.classList.add('shake'); RC.buzz(50); return; }
      const k = c.dataset.b; bets[k] = (bets[k] || 0) + chip; stack.push({ k, amt: chip });
      RC.sfx.chip(); paintBets();
    });
    controls.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b || busy) return;
      if (b.dataset.a === 'undo') { const s = stack.pop(); if (s) { bets[s.k] -= s.amt; if (bets[s.k] <= 0) delete bets[s.k]; RC.sfx.tap(); paintBets(); } }
      else if (b.dataset.a === 'clear') { bets = {}; stack = []; RC.sfx.tap(); paintBets(); }
      else if (b.dataset.a === 'spin') spin();
    });

    /* ── roue ── */
    function drawWheel(theta, ballAng, ballR, showBall) {
      const S = 280, c = S / 2, R = 132;
      g.clearRect(0, 0, S, S);
      // cuvette
      let gr = g.createRadialGradient(c, c, R * .6, c, c, R + 8); gr.addColorStop(0, '#2a1a0c'); gr.addColorStop(1, '#4a2f14');
      g.fillStyle = gr; g.beginPath(); g.arc(c, c, R + 8, 0, TAU); g.fill();
      g.strokeStyle = '#d9b25a'; g.lineWidth = 3; g.beginPath(); g.arc(c, c, R + 6, 0, TAU); g.stroke();
      g.save(); g.translate(c, c); g.rotate(theta);
      const r1 = R * 0.62, r2 = R * 0.93;
      for (let i = 0; i < 37; i++) {
        const n = ORDER[i], a0 = i * SLOT - SLOT / 2 - Math.PI / 2, a1 = a0 + SLOT;
        g.fillStyle = n === 0 ? '#14583f' : REDS.has(n) ? '#a8232b' : '#111a15';
        g.beginPath(); g.arc(0, 0, r2, a0, a1); g.arc(0, 0, r1, a1, a0, true); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(217,178,90,.65)'; g.lineWidth = 0.8; g.stroke();
        g.save(); g.rotate(a0 + SLOT / 2 + Math.PI / 2); g.fillStyle = '#f4ead2'; g.font = '700 9px Figtree, sans-serif'; g.textAlign = 'center';
        g.fillText(n, 0, -(r2 - 9)); g.restore();
      }
      g.fillStyle = '#0a1a13'; g.beginPath(); g.arc(0, 0, r1, 0, TAU); g.fill();
      g.strokeStyle = '#d9b25a'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, r1, 0, TAU); g.stroke();
      gr = g.createRadialGradient(-6, -6, 2, 0, 0, r1 * .55); gr.addColorStop(0, '#f6e3a1'); gr.addColorStop(1, '#8f6b21');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r1 * .5, 0, TAU); g.fill();
      g.strokeStyle = '#d9b25a'; g.lineWidth = 3; for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(0, 8); g.lineTo(0, r1 * .9); g.stroke(); }
      g.restore();
      if (showBall) {
        const bx = c + Math.cos(ballAng) * ballR, by = c + Math.sin(ballAng) * ballR;
        g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(bx + 1.5, by + 2, 5.5, 0, TAU); g.fill();
        gr = g.createRadialGradient(bx - 2, by - 2, 1, bx, by, 6); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#cfc7b0');
        g.fillStyle = gr; g.beginPath(); g.arc(bx, by, 5.5, 0, TAU); g.fill();
      }
    }
    let theta0 = RC.rand() * TAU;
    drawWheel(theta0, 0, 0, false);

    function animateSpin(num) {
      return new Promise((resolve) => {
        const idx = ORDER.indexOf(num), phiEnd = idx * SLOT - Math.PI / 2;
        const T = RC.reducedMotion() ? 600 : 5200, t0 = performance.now(), turnsW = 3 + RC.rand(), turnsB = 6 + Math.floor(RC.rand() * 2);
        const th0 = theta0; let lastSlot = -1, lastTick = 0;
        const rRim = 132 * 0.945, rPocket = 132 * 0.77;
        ctx.raf((now) => {
          const k = Math.max(0, Math.min(1, (now - t0) / T));
          const ew = 1 - Math.pow(1 - k, 3), eb = 1 - Math.pow(1 - k, 2.4);
          const th = th0 + ew * turnsW * TAU;
          const phi = phiEnd + (1 - eb) * turnsB * TAU;
          let r = rRim;
          if (k > 0.68) { const u = Math.min(1, (k - 0.68) / 0.26); r = rRim - (rRim - rPocket) * (1 - Math.pow(1 - u, 2)) + Math.sin(u * 14) * (1 - u) * 6; }
          const abs = th + phi;
          drawWheel(th, abs, r, true);
          const slot = Math.floor((((abs - th) % TAU) + TAU) % TAU / SLOT);
          if (slot !== lastSlot && k > 0.2 && k < 0.95 && now - lastTick > 55) { RC.sfx.tick(); lastTick = now; }
          lastSlot = slot;
          if (k >= 1) { theta0 = th; resolve(); return false; }
        });
      });
    }

    async function spin() {
      if (busy || !total()) return;
      const stake = total(), t = RC.wallet.take(stake);
      if (!t) { bbHost.classList.remove('shake'); void bbHost.offsetWidth; bbHost.classList.add('shake'); RC.buzz(60); return; }
      busy = true; bb.lock(true); paintBets(); resultEl.className = 'result'; numEl.className = 'rl-num'; numEl.textContent = '';
      const snap = { ...bets };
      const gain = (n) => { let p = 0; for (const [k, a] of Object.entries(snap)) p += a * winMult(k, n); return p; };
      let num = RC.randInt(37);
      if (RC.lucky()) {
        const all = Array.from({ length: 37 }, (_, n) => n), good = all.filter((n) => gain(n) > stake), ok = good.filter((n) => gain(n) <= stake * RC.LUCKY_MAXMULT);
        num = ok.length ? RC.pick(ok) : good.length ? good.reduce((b, n) => (gain(n) < gain(b) ? n : b)) : all.reduce((b, n) => (gain(n) > gain(b) ? n : b), 0);
      }
      let payout = 0, plein = false;
      for (const [k, a] of Object.entries(snap)) { const m = winMult(k, num); payout += a * m; if (m === 36) plein = true; }
      pending = () => {
        pending = null;
        if (plein) RC.achieve('plein');
        RC.lastRoulette.unshift(num); paintHist();
        RC.settle({ game: 'roulette', stake, payout, allIn: t.allIn, resultEl, label: payout > stake ? 'Gagné' : payout > 0 ? 'Gain partiel' : 'Perdu' });
      };
      pop.classList.add('open');
      await animateSpin(num); if (!ctx.alive) return;
      numEl.className = 'rl-num show ' + colorOf(num); numEl.textContent = num;
      RC.sfx.thump(); RC.buzz(30);
      await ctx.sleep(500); if (!ctx.alive) return;
      pending && pending();
      await ctx.sleep(1800); if (!ctx.alive) return;
      pop.classList.remove('open');
      busy = false; bb.lock(false);
      if (total() > RC.wallet.balance) { bets = {}; stack = []; }
      paintBets();
    }

    ctx.onLeave(() => { pending && pending(); });
    paintHist(); paintBets();
  },
});
})();
