/* Machine à sous — 3 rouleaux, une ligne (retour théorique ≈ 96,6 %) */
(() => {
const RC = window.RC;
const CELL = 76;
const SYM = {
  C: { w: 0.30, tri: 5, html: '<span class="sy club">♣</span>' },
  D: { w: 0.24, tri: 8, html: '<span class="sy dia">♦</span>' },
  H: { w: 0.20, tri: 12, html: '<span class="sy hea">♥</span>' },
  S: { w: 0.15, tri: 25, html: '<span class="sy sta">★</span>' },
  B: { w: 0.08, tri: 60, html: '<span class="sy bar">BAR</span>' },
  7: { w: 0.03, tri: 200, html: '<span class="sy sev">7</span>' },
};
const KEYS = Object.keys(SYM);
const TWO_C = 1.5, ONE_C = 0.5;
function spinSym() { let r = RC.rand(), acc = 0; for (const k of KEYS) { acc += SYM[k].w; if (r < acc) return k; } return 'C'; }
const rnd = () => RC.pick(KEYS);

function evaluate(res) {
  if (res[0] === res[1] && res[1] === res[2]) return { mult: SYM[res[0]].tri, label: 'Trois ' + (res[0] === 'B' ? 'BAR' : res[0] === '7' ? '7' : { C: '♣', D: '♦', H: '♥', S: '★' }[res[0]]), hit: [0, 1, 2], tri: res[0] };
  const cs = res.map((s, i) => (s === 'C' ? i : -1)).filter((i) => i >= 0);
  if (cs.length === 2) return { mult: TWO_C, label: 'Deux ♣', hit: cs };
  if (cs.length === 1) return { mult: ONE_C, label: 'Un ♣', hit: cs };
  return { mult: 0, label: 'Perdu', hit: [] };
}

RC.registerGame({
  id: 'slots', name: 'Machine à sous', tagline: 'Alignez trois symboles', max: 5000,
  thumb: `<svg viewBox="0 0 160 120" fill="none"><rect x="14" y="26" width="132" height="68" rx="12" fill="#0a1a13" stroke="#d9b25a" stroke-width="2.5"/>
    <rect x="22" y="34" width="38" height="52" rx="6" fill="#f4ead2"/><rect x="61" y="34" width="38" height="52" rx="6" fill="#f4ead2"/><rect x="100" y="34" width="38" height="52" rx="6" fill="#f4ead2"/>
    <g font-family="Georgia,serif" font-weight="700" text-anchor="middle"><text x="41" y="73" font-size="34" fill="#b3262e">7</text><text x="80" y="73" font-size="34" fill="#b3262e">7</text><text x="119" y="73" font-size="34" fill="#b3262e">7</text></g>
    <path d="M18 60h124" stroke="#d9b25a" stroke-width="1.5" stroke-dasharray="4 4"/><circle cx="152" cy="52" r="5" fill="#b3262e"/><path d="M152 52v26" stroke="#d9b25a" stroke-width="3"/></svg>`,

  mount(stage, controls, ctx) {
    stage.innerHTML = `
      <div class="sl-machine">
        <div class="sl-win"><div class="sl-reel" data-r="0"><div class="strip"></div></div><div class="sl-reel" data-r="1"><div class="strip"></div></div><div class="sl-reel" data-r="2"><div class="strip"></div></div><div class="sl-line"></div></div>
      </div>
      <div class="result"></div>
      <div class="sl-pay">
        <div><span>${SYM.C.html}${SYM.C.html}${SYM.C.html}</span><b>×${SYM.C.tri}</b></div>
        <div><span>${SYM.D.html}${SYM.D.html}${SYM.D.html}</span><b>×${SYM.D.tri}</b></div>
        <div><span>${SYM.H.html}${SYM.H.html}${SYM.H.html}</span><b>×${SYM.H.tri}</b></div>
        <div><span>${SYM.S.html}${SYM.S.html}${SYM.S.html}</span><b>×${SYM.S.tri}</b></div>
        <div><span>${SYM.B.html}${SYM.B.html}${SYM.B.html}</span><b>×${SYM.B.tri}</b></div>
        <div><span>${SYM[7].html}${SYM[7].html}${SYM[7].html}</span><b>×${SYM[7].tri}</b></div>
        <div class="wide"><span>2 × ${SYM.C.html} <i>n’importe où</i></span><b>${RC.fmtMult(TWO_C)}</b></div>
        <div class="wide"><span>1 × ${SYM.C.html} <i>n’importe où</i></span><b>${RC.fmtMult(ONE_C)}</b></div>
      </div>`;
    controls.innerHTML = '<div class="bb"></div><button class="btn" data-a="spin">Lancer</button>';
    const reels = RC.$$('.sl-reel', stage), strips = RC.$$('.strip', stage), resultEl = RC.$('.result', stage);
    const bbHost = RC.$('.bb', controls), btn = RC.$('[data-a=spin]', controls);
    const bb = ctx.betBar(bbHost, {});

    let view = [[rnd(), rnd(), rnd()], [rnd(), rnd(), rnd()], [rnd(), rnd(), rnd()]];
    let busy = false, pending = null;
    const cellHtml = (k) => `<div class="cell">${SYM[k].html}</div>`;
    const showStatic = () => strips.forEach((s, i) => { s.style.transition = 'none'; s.style.transform = 'translateY(0)'; s.innerHTML = view[i].map(cellHtml).join(''); });
    showStatic();

    async function spin() {
      if (busy) return;
      const bet = bb.get(), t = RC.wallet.take(bet);
      if (!t) { bbHost.classList.remove('shake'); void bbHost.offsetWidth; bbHost.classList.add('shake'); RC.buzz(60); return; }
      busy = true; bb.lock(true); btn.disabled = true; resultEl.className = 'result';
      reels.forEach((r) => r.classList.remove('hit'));
      RC.$$('.cell.win', stage).forEach((c) => c.classList.remove('win'));
      let res = [spinSym(), spinSym(), spinSym()];
      if (RC.lucky()) { const o = RC.pick(['D', 'H', 'S', 'B', '7']), pos = RC.randInt(3); res = ['C', 'C', 'C']; res[pos] = o; } // deux ♣ : ×1,5
      const ev = evaluate(res);
      pending = () => {
        pending = null;
        if (ev.tri === '7') { RC.achieve('jackpot'); RC.fx.coins(70); }
        RC.settle({ game: 'slots', stake: bet, payout: Math.floor(bet * ev.mult), allIn: t.allIn, resultEl, label: ev.mult ? ev.label + ' · ' + RC.fmtMult(ev.mult) : 'Perdu' });
      };
      const durs = [1100, 1500, 1900];
      strips.forEach((s, i) => {
        const extra = 14 + i * 6, cells = [...view[i]];
        for (let k = 0; k < extra; k++) cells.push(rnd());
        const fin = [rnd(), res[i], rnd()]; cells.push(...fin);
        s.style.transition = 'none'; s.style.transform = 'translateY(0)'; s.innerHTML = cells.map(cellHtml).join('');
        void s.offsetWidth;
        s.style.transition = `transform ${durs[i]}ms cubic-bezier(.16,.72,.2,1.02)`;
        s.style.transform = `translateY(-${(cells.length - 3) * CELL}px)`;
        view[i] = fin;
        setTimeout(() => { if (ctx.alive) { RC.sfx.thump(); RC.buzz(12); } }, durs[i]);
      });
      const ticker = setInterval(() => RC.sfx.tick(), 90);
      ctx.onDispose(() => clearInterval(ticker));
      await ctx.sleep(durs[2] + 150); clearInterval(ticker); if (!ctx.alive) return;
      showStatic();
      ev.hit.forEach((i) => { reels[i].querySelectorAll('.cell')[1].classList.add('win'); });
      pending && pending();
      busy = false; bb.lock(false); btn.disabled = false;
    }
    btn.addEventListener('click', () => { RC.sfx.tap(); spin(); });
    ctx.onLeave(() => { pending && pending(); });
  },
});
})();
