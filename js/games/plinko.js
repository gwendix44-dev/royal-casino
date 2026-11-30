/* Plinko — la bille rebondit sur 12 rangées de plots (retour théorique ≈ 99 %) */
(() => {
const RC = window.RC;
const ROWS = 12;
const TABLES = {
  low: [10, 3, 1.6, 1.4, 1.1, 1, 0.5, 1, 1.1, 1.4, 1.6, 3, 10],
  mid: [33, 11, 4, 2, 1.1, 0.6, 0.3, 0.6, 1.1, 2, 4, 11, 33],
  high: [170, 24, 8.1, 2, 0.7, 0.2, 0.2, 0.2, 0.7, 2, 8.1, 24, 170],
};
const NAMES = { low: 'Faible', mid: 'Moyen', high: 'Élevé' };
const slotColor = (m) => (m >= 100 ? '#e0505a' : m >= 10 ? '#e8923a' : m >= 2 ? '#d9b25a' : m >= 1 ? '#5f8a70' : '#5b2328');
const SEG = 150;
const label = (m) => (m >= 100 ? String(Math.round(m)) : m >= 10 ? String(Math.round(m * 10) / 10).replace('.', ',') : String(m).replace('.', ','));

RC.registerGame({
  id: 'plinko', name: 'Plinko', tagline: 'Laissez tomber la bille', max: 5000,
  thumb: `<svg viewBox="0 0 160 120" fill="none">${[0, 1, 2, 3, 4].map((r) => Array.from({ length: r + 2 }, (_, c) => `<circle cx="${80 + (c - (r + 1) / 2) * 24}" cy="${22 + r * 17}" r="3.4" fill="#f4ead2"/>`).join('')).join('')}
    <circle cx="92" cy="14" r="6.5" fill="#d9b25a" stroke="#fff4c8" stroke-width="1.2"/>
    <g font-family="Georgia,serif" font-size="10" font-weight="700" text-anchor="middle"><rect x="22" y="100" width="24" height="14" rx="4" fill="#e0505a"/><rect x="50" y="100" width="24" height="14" rx="4" fill="#d9b25a"/><rect x="78" y="100" width="24" height="14" rx="4" fill="#5f8a70"/><rect x="106" y="100" width="24" height="14" rx="4" fill="#d9b25a"/></g></svg>`,

  mount(stage, controls, ctx) {
    stage.innerHTML = `
      <div class="pl-hist"></div>
      <div class="pl-board"><canvas></canvas></div>
      <div class="result"></div>`;
    controls.innerHTML = '<div class="pills"></div><div class="bb"></div><button class="btn" data-a="drop">Lâcher la bille</button>';
    const board = RC.$('.pl-board', stage), canvas = RC.$('canvas', stage), g = canvas.getContext('2d');
    const histEl = RC.$('.pl-hist', stage), resultEl = RC.$('.result', stage);
    const pills = RC.$('.pills', controls), bbHost = RC.$('.bb', controls), btn = RC.$('[data-a=drop]', controls);
    const bb = ctx.betBar(bbHost, {});
    RC.lastPlinko ||= [];

    let risk = 'mid', balls = [], flashes = new Map();
    let W = 300, H = 300, dx = 24, dy = 22, cx = 150, topY = 20, dirty = true;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    function resize() {
      const r = board.getBoundingClientRect(); W = Math.max(220, r.width); H = Math.max(200, r.height);
      canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      dx = (W - 12) / 13; cx = W / 2; topY = 18; dy = Math.min(dx * 1.05, (H - topY - 6) / 12.9); dirty = true;
    }
    const ro = new ResizeObserver(resize); ro.observe(board); ctx.onDispose(() => ro.disconnect());

    const px = (ox) => cx + ox * dx, py = (ry) => topY + ry * dy;

    function draw(now) {
      g.clearRect(0, 0, W, H);
      const tbl = TABLES[risk], slotTop = py(11.85), slotH = dy;
      // cases
      for (let s = 0; s < 13; s++) {
        const x = px(s - 6) - dx / 2 + 1.5, w = dx - 3, m = tbl[s], f = flashes.get('s' + s);
        const k = f ? Math.max(0, 1 - (now - f) / 600) : 0;
        g.fillStyle = slotColor(m); g.globalAlpha = 0.82 + 0.18 * k;
        g.beginPath(); g.roundRect(x, slotTop + 3 * k, w, slotH, 5); g.fill(); g.globalAlpha = 1;
        g.fillStyle = m >= 1 && m < 10 ? '#03120c' : '#fff4e6'; g.font = `800 ${Math.max(8.5, Math.min(11, dx * 0.4))}px Figtree, sans-serif`; g.textAlign = 'center';
        g.fillText(label(m), x + w / 2, slotTop + slotH / 2 + 3.6 + 3 * k);
      }
      // plots
      for (let i = 0; i < ROWS; i++) for (let j = 0; j < i + 3; j++) {
        const x = px(j - (i + 2) / 2), y = py(i), f = flashes.get(i + ':' + j), k = f ? Math.max(0, 1 - (now - f) / 380) : 0;
        if (k) { g.fillStyle = `rgba(243,220,146,${0.35 * k})`; g.beginPath(); g.arc(x, y, 3 + 9 * k, 0, 6.283); g.fill(); }
        g.fillStyle = k ? '#fff4c8' : 'rgba(244,234,210,.85)'; g.beginPath(); g.arc(x, y, 2.6 + 1.2 * k, 0, 6.283); g.fill();
      }
      // billes
      const br = Math.max(5, dx * 0.21);
      for (const b of balls) {
        const [x, y] = b.pos;
        g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.arc(px(x) + 1.5, py(y) + 2.5, br, 0, 6.283); g.fill();
        const gr = g.createRadialGradient(px(x) - br * 0.3, py(y) - br * 0.35, 1, px(x), py(y), br);
        gr.addColorStop(0, '#fff4c8'); gr.addColorStop(0.55, '#e2b650'); gr.addColorStop(1, '#a97a22');
        g.fillStyle = gr; g.beginPath(); g.arc(px(x), py(y), br, 0, 6.283); g.fill();
      }
    }

    function makeBall(stake, allIn) {
      let dec = Array.from({ length: ROWS }, () => (RC.rand() < 0.5 ? 1 : 0));
      if (RC.lucky()) { // case gagnante (>×1), tirée selon la loi binomiale
        const C = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
        const w = TABLES[risk].map((m, s) => (m > 1 && m <= RC.LUCKY_MAXMULT ? C(ROWS, s) : 0)), tot = w.reduce((a, b) => a + b, 0);
        if (tot > 0) {
          let r = RC.rand() * tot, s = 0; while (s < ROWS && r >= w[s]) { r -= w[s]; s++; }
          dec = RC.shuffle(Array.from({ length: ROWS }, (_, i) => (i < s ? 1 : 0)));
        }
      }
      let k = 0; const path = [{ ox: 0, ry: -1.1 }];
      for (let i = 0; i < ROWS; i++) { path.push({ ox: k - i / 2, ry: i - 0.36, peg: [i, k + 1] }); k += dec[i]; }
      path.push({ ox: k - ROWS / 2, ry: 12.35, slot: k });
      return { stake, allIn, slot: k, path, t0: performance.now(), pos: [0, -1.1], idx: 0, risk, done: false };
    }
    function finish(b, silent) {
      if (b.done) return; b.done = true;
      const m = TABLES[b.risk][b.slot], payout = Math.floor(b.stake * m);
      if (b.slot === 0 || b.slot === ROWS) RC.achieve('plinko_max');
      if (silent) { RC.round({ game: 'plinko', stake: b.stake, payout, allIn: b.allIn }); return; }
      flashes.set('s' + b.slot, performance.now());
      RC.lastPlinko.unshift(m); paintHist();
      RC.settle({ game: 'plinko', stake: b.stake, payout, allIn: b.allIn, resultEl, label: RC.fmtMult(m) });
    }
    function paintHist() {
      histEl.innerHTML = RC.lastPlinko.slice(0, 7).map((m) => `<i style="--c:${slotColor(m)}">${RC.fmtMult(m)}</i>`).join('') || '<span>Vos dernières billes</span>';
    }

    function drop() {
      if (balls.length >= 12) return;
      const bet = bb.get(), t = RC.wallet.take(bet);
      if (!t) { bbHost.classList.remove('shake'); void bbHost.offsetWidth; bbHost.classList.add('shake'); RC.buzz(60); return; }
      balls.push(makeBall(bet, t.allIn)); RC.sfx.chip();
    }

    ctx.raf((now) => {
      if (!balls.length && !flashes.size && !dirty) return;
      for (const b of balls) {
        const el = Math.max(0, now - b.t0) / SEG, seg = Math.floor(el); // now peut précéder t0 d'une frame
        if (seg >= b.path.length - 1) { b.pos = [b.path[b.path.length - 1].ox, b.path[b.path.length - 1].ry]; if (!b.done) { RC.sfx.thump(); RC.buzz(15); finish(b); } continue; }
        // les rebonds sur les plots
        while (b.idx < seg + 1 && b.idx < b.path.length - 1) { b.idx++; const p = b.path[b.idx]; if (p.peg && b.idx > 0) { flashes.set(p.peg[0] + ':' + p.peg[1], now); RC.sfx.tick(); } }
        const u = el - seg, A = b.path[seg], B = b.path[seg + 1];
        const ease = u * u * 0.72 + u * 0.28;
        b.pos = [A.ox + (B.ox - A.ox) * u, A.ry + (B.ry - A.ry) * ease - 0.55 * u * (1 - u)];
      }
      balls = balls.filter((b) => !(b.done && now - b.t0 > (b.path.length - 1) * SEG + 450));
      for (const [k, t] of flashes) if (now - t > 650) flashes.delete(k);
      draw(now); dirty = false;
    });

    pills.innerHTML = Object.entries(NAMES).map(([k, n]) => `<button class="pill ${k === risk ? 'on' : ''}" data-r="${k}">${n}</button>`).join('');
    pills.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (!b) return; risk = b.dataset.r; RC.sfx.tap(); RC.$$('.pill', pills).forEach((x) => x.classList.toggle('on', x === b)); dirty = true; });
    btn.addEventListener('click', drop);

    ctx.onLeave(() => { balls.forEach((b) => finish(b, true)); balls = []; });
    paintHist(); resize();
  },
});
})();
