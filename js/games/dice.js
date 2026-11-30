/* Dés — deux dés, on parie sur la somme (retour théorique 96 %) */
(() => {
const RC = window.RC;
const FACES = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const ways = (n) => 6 - Math.abs(7 - n);
const fl = (x) => Math.floor(x * 100) / 100;
const M = { over: fl(0.96 * 36 / 15), under: fl(0.96 * 36 / 15), even: fl(0.96 * 36 / 18), odd: fl(0.96 * 36 / 18) };
const exactMult = (n) => fl(0.96 * 36 / ways(n));
const dieSvg = (x, y, v, rot) => `<g transform="rotate(${rot} ${x + 26} ${y + 26})"><rect x="${x}" y="${y}" width="52" height="52" rx="10" fill="#f4ead2"/>${FACES[v].map((i) => `<circle cx="${x + 13 + (i % 3) * 13}" cy="${y + 13 + Math.floor(i / 3) * 13}" r="4.2" fill="#03120c"/>`).join('')}</g>`;

RC.registerGame({
  id: 'dice', name: 'Dés', tagline: 'Pariez sur la somme de deux dés', max: 20000,
  thumb: `<svg viewBox="0 0 160 120">${dieSvg(24, 36, 5, -14)}${dieSvg(84, 40, 3, 12)}</svg>`,

  mount(stage, controls, ctx) {
    stage.innerHTML = `
      <div class="dc-dice"><div class="die" data-d="0"></div><div class="die" data-d="1"></div></div>
      <div class="dc-sum">&nbsp;</div>
      <div class="result"></div>
      <div class="dc-opts">
        <button class="dc-opt" data-t="over"><b>Plus de 7</b><span>${RC.fmtMult(M.over)}</span></button>
        <button class="dc-opt" data-t="under"><b>Moins de 7</b><span>${RC.fmtMult(M.under)}</span></button>
        <button class="dc-opt" data-t="even"><b>Pair</b><span>${RC.fmtMult(M.even)}</span></button>
        <button class="dc-opt" data-t="odd"><b>Impair</b><span>${RC.fmtMult(M.odd)}</span></button>
        <button class="dc-opt wide" data-t="exact"><b>Somme exacte</b><span>jusqu’à ${RC.fmtMult(exactMult(2))}</span></button>
      </div>
      <div class="dc-exact">${Array.from({ length: 11 }, (_, i) => i + 2).map((n) => `<button data-n="${n}"><b>${n}</b><span>${RC.fmtMult(exactMult(n))}</span></button>`).join('')}</div>`;
    controls.innerHTML = '<div class="bb"></div><button class="btn" data-a="roll">Lancer les dés</button>';
    const dice = RC.$$('.die', stage), sumEl = RC.$('.dc-sum', stage), resultEl = RC.$('.result', stage);
    const exactBox = RC.$('.dc-exact', stage), bbHost = RC.$('.bb', controls), rollBtn = RC.$('[data-a=roll]', controls);
    const bb = ctx.betBar(bbHost, {});

    let sel = { t: 'over', n: 7 }, busy = false, pending = null;
    const face = (el, v) => { el.innerHTML = FACES[v].map((i) => `<i style="grid-area:${Math.floor(i / 3) + 1}/${(i % 3) + 1}"></i>`).join(''); };
    face(dice[0], 4); face(dice[1], 3);

    function paint() {
      RC.$$('.dc-opt', stage).forEach((b) => b.classList.toggle('on', b.dataset.t === sel.t));
      exactBox.classList.toggle('open', sel.t === 'exact');
      RC.$$('button', exactBox).forEach((b) => b.classList.toggle('on', sel.t === 'exact' && +b.dataset.n === sel.n));
    }
    const multFor = () => (sel.t === 'exact' ? exactMult(sel.n) : M[sel.t]);
    const wins = (s) => (sel.t === 'over' ? s > 7 : sel.t === 'under' ? s < 7 : sel.t === 'even' ? s % 2 === 0 : sel.t === 'odd' ? s % 2 === 1 : s === sel.n);

    stage.addEventListener('click', (e) => {
      if (busy) return;
      const o = e.target.closest('.dc-opt'), n = e.target.closest('.dc-exact button');
      if (o) { sel.t = o.dataset.t; RC.sfx.tap(); paint(); }
      else if (n) { sel = { t: 'exact', n: +n.dataset.n }; RC.sfx.tap(); paint(); }
    });

    async function roll() {
      if (busy) return;
      const bet = bb.get(), t = RC.wallet.take(bet);
      if (!t) { bbHost.classList.remove('shake'); void bbHost.offsetWidth; bbHost.classList.add('shake'); RC.buzz(60); return; }
      busy = true; bb.lock(true); rollBtn.disabled = true; resultEl.className = 'result'; sumEl.innerHTML = '&nbsp;';
      let a = 1 + RC.randInt(6), b = 1 + RC.randInt(6);
      if (RC.lucky()) { const ok = []; for (let x = 1; x <= 6; x++) for (let y = 1; y <= 6; y++) if (wins(x + y)) ok.push([x, y]); if (ok.length) [a, b] = RC.pick(ok); }
      const sum = a + b;
      const mult = multFor(), win = wins(sum), choice = { ...sel };
      pending = () => {
        pending = null;
        const payout = win ? Math.floor(bet * mult) : 0;
        if (win && choice.t === 'exact') RC.achieve('dice_exact');
        RC.settle({ game: 'dice', stake: bet, payout, allIn: t.allIn, resultEl, label: win ? 'Somme ' + sum + ' · ' + RC.fmtMult(mult) : 'Somme ' + sum });
      };
      dice.forEach((d) => d.classList.add('roll'));
      for (let i = 0; i < 11; i++) {
        face(dice[0], 1 + RC.randInt(6)); face(dice[1], 1 + RC.randInt(6)); RC.sfx.tick();
        await ctx.sleep(70 + i * 9); if (!ctx.alive) return;
      }
      face(dice[0], a); face(dice[1], b);
      dice.forEach((d) => d.classList.remove('roll'));
      RC.sfx.thump(); RC.buzz(25);
      sumEl.textContent = a + ' + ' + b + ' = ' + sum;
      await ctx.sleep(260); if (!ctx.alive) return;
      pending && pending();
      busy = false; bb.lock(false); rollBtn.disabled = false;
    }
    rollBtn.addEventListener('click', () => { RC.sfx.tap(); roll(); });
    ctx.onLeave(() => { pending && pending(); });
    paint();
  },
});
})();
