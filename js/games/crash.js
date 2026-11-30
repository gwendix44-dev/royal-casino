/* Crash — le multiplicateur monte, encaissez avant l'explosion (retour théorique 96 %) */
(() => {
const RC = window.RC;
const mAt = (t) => 1 + 0.1 * t + 0.0125 * t * t;
const tAt = (m) => (-0.1 + Math.sqrt(0.01 + 0.05 * (m - 1))) / 0.025;
const fl2 = (x) => Math.floor(x * 100) / 100;
const fmtX = (m) => m.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '×';
const AUTOS = [0, 1.5, 2, 3, 5, 10];

RC.registerGame({
  id: 'crash', name: 'Crash', tagline: 'Encaissez avant l’explosion', max: 20000,
  thumb: `<svg viewBox="0 0 160 120" fill="none"><defs><linearGradient id="crg" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#d9b25a" stop-opacity="0"/><stop offset="1" stop-color="#d9b25a" stop-opacity=".45"/></linearGradient></defs>
    <path d="M14 98C60 96 96 82 128 30L128 98Z" fill="url(#crg)"/><path d="M14 98C60 96 96 82 128 30" stroke="#f3dc92" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="128" cy="30" r="6" fill="#f3dc92"/><circle cx="128" cy="30" r="12" stroke="#f3dc92" stroke-opacity=".4"/><text x="22" y="40" font-size="22" font-family="Georgia,serif" font-weight="700" fill="#f4ead2">×12</text></svg>`,

  mount(stage, controls, ctx) {
    stage.innerHTML = `
      <div class="cr-hist"></div>
      <div class="cr-board"><canvas></canvas><div class="cr-mult">1,00×</div><div class="cr-sub">Placez votre mise</div></div>
      <div class="result"></div>`;
    controls.innerHTML = `
      <div class="cr-auto"><small>Encaissement auto</small><div class="pills"></div></div>
      <div class="bb"></div><div class="actions"></div>`;
    const board = RC.$('.cr-board', stage), canvas = RC.$('canvas', stage), g = canvas.getContext('2d');
    const multEl = RC.$('.cr-mult', stage), subEl = RC.$('.cr-sub', stage), histEl = RC.$('.cr-hist', stage), resultEl = RC.$('.result', stage);
    const autoBox = RC.$('.cr-auto .pills', controls), bbHost = RC.$('.bb', controls), actions = RC.$('.actions', controls);
    const bb = ctx.betBar(bbHost, {});
    RC.lastCrash ||= [];

    let auto = 0, state = 'idle', stake = 0, allIn = false, crashAt = 1, tt = 0, m = 1, cashedAt = 0, settled = false, scale = 1, boom = 0;
    let W = 300, H = 200;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    function resize() {
      const r = board.getBoundingClientRect(); W = Math.max(200, r.width); H = Math.max(140, r.height);
      canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; g.setTransform(dpr, 0, 0, dpr, 0, 0); draw();
    }
    const ro = new ResizeObserver(resize); ro.observe(board); ctx.onDispose(() => ro.disconnect());

    function crashPoint() { if (RC.lucky()) return 1000; const u = RC.rand(); return Math.min(1000, Math.max(1, fl2(0.96 / (1 - u)))); }

    function paintHist() {
      histEl.innerHTML = RC.lastCrash.slice(0, 8).map((c) => `<i class="${c >= 10 ? 'hi' : c >= 2 ? 'mid' : 'lo'}">${fmtX(c)}</i>`).join('') || '<span>Derniers crashs</span>';
    }
    function paintAuto() {
      autoBox.innerHTML = AUTOS.map((a) => `<button class="pill ${a === auto ? 'on' : ''}" data-a="${a}" ${state === 'running' ? 'disabled' : ''}>${a ? '×' + String(a).replace('.', ',') : 'Off'}</button>`).join('');
    }
    function setActions(mode) {
      const idle = mode === 'idle';
      bbHost.style.display = idle ? '' : 'none'; autoBox.parentElement.style.display = idle ? '' : 'none';
      if (idle) actions.innerHTML = '<button class="btn" data-a="go">Décoller</button>';
      else if (mode === 'run') actions.innerHTML = `<button class="btn cr-cash" data-a="cash"><span>Encaisser</span><small class="cr-pot">${RC.fmt(Math.floor(stake * fl2(m)))}</small></button>`;
      else actions.innerHTML = '<button class="btn ghost" disabled>…</button>';
    }

    /* dessin */
    function draw() {
      g.clearRect(0, 0, W, H);
      const padL = 30, padB = 22, padT = 14, padR = 16, iw = W - padL - padR, ih = H - padT - padB;
      const crashed = state === 'crashed' && !cashedAt || (state === 'crashed');
      const xMax = Math.max(7, tt * 1.12), yMax = Math.max(2, m * 1.25), ly = Math.log(yMax);
      const X = (t) => padL + (t / xMax) * iw, Y = (v) => padT + ih - (Math.log(v) / ly) * ih;
      g.font = '600 10.5px Figtree, sans-serif'; g.textAlign = 'right'; g.fillStyle = 'rgba(244,234,210,.45)'; g.strokeStyle = 'rgba(244,234,210,.09)'; g.lineWidth = 1;
      for (const v of [1, 1.5, 2, 3, 5, 10, 20, 50, 100, 200, 500]) { if (v > yMax) break; const y = Y(v); g.beginPath(); g.moveTo(padL, y); g.lineTo(W - padR, y); g.stroke(); g.fillText(String(v).replace('.', ',') + '×', padL - 6, y + 3.5); }
      if (state === 'idle') return;
      const stepN = 70, pts = [];
      for (let i = 0; i <= stepN; i++) { const s = (tt * i) / stepN; pts.push([X(s), Y(mAt(s))]); }
      const col = state === 'crashed' && !cashedAt ? '#ff6b73' : '#f3dc92';
      const gr = g.createLinearGradient(0, padT, 0, padT + ih);
      gr.addColorStop(0, state === 'crashed' && !cashedAt ? 'rgba(255,107,115,.35)' : 'rgba(217,178,90,.4)'); gr.addColorStop(1, 'rgba(217,178,90,0)');
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineTo(pts[pts.length - 1][0], padT + ih); g.lineTo(pts[0][0], padT + ih); g.closePath(); g.fillStyle = gr; g.fill();
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = col; g.lineWidth = 3.2; g.lineJoin = 'round'; g.lineCap = 'round'; g.shadowColor = col; g.shadowBlur = 12; g.stroke(); g.shadowBlur = 0;
      const [hx, hy] = pts[pts.length - 1];
      if (state === 'crashed' && boom) {
        const k = Math.min(1, (performance.now() - boom) / 700);
        for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, d = 6 + k * 34 * (0.6 + (i % 3) * 0.25); g.fillStyle = `rgba(255,${120 + (i % 3) * 40},110,${1 - k})`; g.beginPath(); g.arc(hx + Math.cos(a) * d, hy + Math.sin(a) * d, 3 * (1 - k) + 0.5, 0, 6.283); g.fill(); }
      } else if (state === 'running' || !cashedAt) {
        g.fillStyle = col; g.beginPath(); g.arc(hx, hy, 5.5, 0, 6.283); g.fill();
        g.strokeStyle = 'rgba(243,220,146,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(hx, hy, 11 + 2 * Math.sin(performance.now() / 160), 0, 6.283); g.stroke();
      }
      if (cashedAt) { // repère de l'encaissement
        const ct = tAt(cashedAt), cx = X(Math.min(ct, tt)), cy = Y(Math.min(cashedAt, m));
        g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 5, 0, 6.283); g.fill(); g.strokeStyle = '#d9b25a'; g.lineWidth = 2.5; g.stroke();
      }
    }
    function paintMult() {
      multEl.textContent = fmtX(fl2(m));
      multEl.className = 'cr-mult ' + (state === 'crashed' && !cashedAt ? 'dead' : m >= 10 ? 'hot' : m >= 2 ? 'warm' : '');
    }

    /* manche */
    function start() {
      if (state !== 'idle') return;
      const bet = bb.get(), t = RC.wallet.take(bet);
      if (!t) { bbHost.classList.remove('shake'); void bbHost.offsetWidth; bbHost.classList.add('shake'); RC.buzz(60); return; }
      stake = bet; allIn = t.allIn; crashAt = crashPoint(); tt = 0; m = 1; cashedAt = 0; settled = false; scale = 1; boom = 0;
      resultEl.className = 'result'; board.classList.remove('boom');
      state = 'running'; paintAuto(); setActions('run'); subEl.textContent = 'En vol…'; paintMult();
      let last = performance.now();
      RC.sfx.step();
      ctx.raf((now) => {
        const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
        if (cashedAt && scale === 1) scale = Math.max(6, (tAt(crashAt) - tt) / 2.2);
        tt += dt * scale; m = mAt(tt);
        if (m >= crashAt) { m = crashAt; tt = tAt(crashAt); explode(); return false; }
        if (!cashedAt && auto && m >= auto) { m = auto; cash(); }
        else if (!cashedAt && RC.lucky() && m >= 2.3) cash(); // plafond de la session
        paintMult(); draw();
        if (!cashedAt) { const p = RC.$('.cr-pot', actions); if (p) p.textContent = RC.fmt(Math.floor(stake * fl2(m))); }
        if (Math.floor(tt * 4) !== Math.floor((tt - dt * scale) * 4) && !cashedAt) RC.sfx.tick();
      });
    }
    function cash() {
      if (state !== 'running' || cashedAt || settled) return;
      const mm = fl2(m); cashedAt = mm; settled = true;
      if (mm >= 10) RC.achieve('crash10');
      RC.settle({ game: 'crash', stake, payout: Math.floor(stake * mm), allIn, resultEl, label: 'Encaissé à ' + fmtX(mm) });
      subEl.textContent = 'Encaissé — la fusée continue…'; setActions('wait');
    }
    function explode() {
      state = 'crashed'; boom = performance.now();
      RC.lastCrash.unshift(crashAt); paintHist();
      paintMult(); board.classList.add('boom');
      if (!cashedAt && !settled) {
        settled = true;
        RC.sfx.boom(); RC.buzz([80, 40, 120]);
        RC.settle({ game: 'crash', stake, payout: 0, allIn, resultEl, label: 'Crash à ' + fmtX(crashAt) });
        subEl.textContent = 'Crash !';
      } else subEl.textContent = 'Crash à ' + fmtX(crashAt);
      setActions('wait');
      const t0 = performance.now();
      ctx.raf((now) => { draw(); return now - t0 < 800; });
      ctx.sleep(1900).then(() => {
        if (!ctx.alive) return;
        state = 'idle'; tt = 0; m = 1; cashedAt = 0; board.classList.remove('boom'); multEl.className = 'cr-mult'; multEl.textContent = '1,00×'; subEl.textContent = 'Placez votre mise';
        paintAuto(); setActions('idle'); bb.lock(false); draw();
      });
    }

    autoBox.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; auto = +b.dataset.a; RC.sfx.tap(); paintAuto(); });
    actions.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; RC.sfx.tap(); if (b.dataset.a === 'go') start(); else cash(); });

    ctx.onLeave(() => {
      if (state === 'running' && !settled) { settled = true; RC.round({ game: 'crash', stake, payout: Math.floor(stake * fl2(m)), allIn }); }
    });

    paintHist(); paintAuto(); setActions('idle'); resize();
  },
});
})();
