/* Blackjack — 6 jeux de cartes, le croupier reste sur tous les 17, blackjack payé 3 pour 2 */
(() => {
const RC = window.RC;
const SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

RC.registerGame({
  id: 'blackjack', name: 'Blackjack', tagline: 'Battez le croupier à 21', max: 20000,
  thumb: `<svg viewBox="0 0 160 120" fill="none">
    <g transform="rotate(-13 62 66)"><rect x="34" y="20" width="58" height="80" rx="8" fill="#f4ead2"/><text x="42" y="41" font-size="17" font-weight="700" fill="#03120c" font-family="Georgia,serif">A</text><text x="63" y="80" font-size="36" fill="#03120c" text-anchor="middle" font-family="Georgia,serif">♠</text></g>
    <g transform="rotate(11 100 66)"><rect x="70" y="18" width="58" height="80" rx="8" fill="#f4ead2" stroke="#d9b25a"/><text x="78" y="39" font-size="17" font-weight="700" fill="#b3262e" font-family="Georgia,serif">K</text><text x="99" y="78" font-size="36" fill="#b3262e" text-anchor="middle" font-family="Georgia,serif">♥</text></g></svg>`,

  mount(stage, controls, ctx) {
    stage.innerHTML = `
      <div class="bj-table">
        <div class="bj-seat"><div class="bj-label">Croupier <em class="bj-score" data-s="d"></em></div><div class="bj-hand" data-h="d"></div></div>
        <div class="bj-mid"><div class="result"></div><div class="bj-stake"></div></div>
        <div class="bj-seat"><div class="bj-hand" data-h="p"></div><div class="bj-label">Vous <em class="bj-score" data-s="p"></em></div></div>
      </div>`;
    controls.innerHTML = '<div class="bb"></div><div class="actions"></div>';
    const resultEl = RC.$('.result', stage), stakeEl = RC.$('.bj-stake', stage);
    const hands = { d: RC.$('[data-h=d]', stage), p: RC.$('[data-h=p]', stage) };
    const scores = { d: RC.$('[data-s=d]', stage), p: RC.$('[data-s=p]', stage) };
    const bbHost = RC.$('.bb', controls), actions = RC.$('.actions', controls);
    const bb = ctx.betBar(bbHost, {});

    let shoe = [], player = [], dealer = [], stake = 0, allIn = false, state = 'idle', holeHidden = false;

    const newShoe = () => { const s = []; for (let k = 0; k < 6; k++) for (const su of SUITS) for (const r of RANKS) s.push({ r, s: su }); return RC.shuffle(s); };
    const draw = () => shoe.pop();
    const cv = (c) => (c.r === 'A' ? 11 : 'JQK'.includes(c.r) || c.r === '10' ? 10 : +c.r);
    const take = (test) => { // session chanceuse : tire dans le sabot une carte qui vérifie `test`
      const ok = []; shoe.forEach((c, i) => { if (test(c)) ok.push(i); });
      return ok.length ? shoe.splice(RC.pick(ok), 1)[0] : null;
    };
    /** Carte pour `who` : tirage normal, ou truqué pendant la session chanceuse (le joueur ne saute jamais, le croupier perd). */
    const drawFor = (who) => {
      if (!RC.lucky()) return draw();
      let c = null;
      if (who === 'p') c = take((x) => val([...player, x]) <= 21);
      else {
        const p = val(player), nd = dealer.length;
        if (nd === 1) c = take((x) => val([...dealer, x]) <= 16) || take((x) => val([...dealer, x]) !== 21); // il devra tirer, jamais de blackjack
        else {
          c = take((x) => val([...dealer, x]) > 21)                       // idéal : il dépasse
            || take((x) => val([...dealer, x]) < 17)                       // sinon il continue de tirer
            || take((x) => val([...dealer, x]) < p);                       // sinon il finit sous le joueur
        }
      }
      return c || draw();
    };
    const val = (h) => {
      let t = 0, aces = 0;
      for (const c of h) { if (c.r === 'A') { aces++; t += 11; } else t += 'JQK'.includes(c.r) ? 10 : +c.r; }
      while (t > 21 && aces) { t -= 10; aces--; }
      return t;
    };
    const isBJ = (h) => h.length === 2 && val(h) === 21;

    function cardEl(c, hidden) {
      if (hidden) return RC.html('<div class="pc back deal"></div>');
      return RC.html(`<div class="pc deal ${c.s === '♥' || c.s === '♦' ? 'red' : ''}"><i>${c.r}</i><u>${c.s}</u><b>${c.s}</b></div>`);
    }
    function addCard(who, c, hidden = false) {
      hands[who].appendChild(cardEl(c, hidden));
      RC.sfx.card(); updateScores();
    }
    function updateScores() {
      scores.p.textContent = player.length ? val(player) : '';
      scores.d.textContent = dealer.length ? (holeHidden ? val([dealer[0]]) : val(dealer)) : '';
    }
    async function revealHole() {
      if (!holeHidden) return;
      holeHidden = false;
      const old = hands.d.children[1];
      if (old) { const el = cardEl(dealer[1], false); el.classList.remove('deal'); el.classList.add('flip'); old.replaceWith(el); RC.sfx.card(); }
      updateScores(); await ctx.sleep(380);
    }

    function setActions(mode) {
      bbHost.style.display = mode === 'deal' ? '' : 'none';
      if (mode === 'deal') {
        actions.innerHTML = '<button class="btn" data-a="deal">Distribuer</button>';
      } else if (mode === 'play') {
        const canDouble = player.length === 2 && RC.wallet.balance >= stake;
        actions.innerHTML = `<div class="bj-actions">
          <button class="btn ghost two-line" data-a="stand">Rester</button>
          <button class="btn two-line" data-a="hit">Tirer</button>
          <button class="btn ghost two-line" data-a="dbl" ${canDouble ? '' : 'disabled'}>Doubler<small>${RC.fmt(stake)}</small></button></div>`;
      } else actions.innerHTML = '<div class="bj-actions"><button class="btn ghost" disabled>…</button></div>';
    }

    async function deal() {
      if (state !== 'idle' && state !== 'done') return;
      const bet = bb.get(), t = RC.wallet.take(bet);
      if (!t) { bbHost.classList.remove('shake'); void bbHost.offsetWidth; bbHost.classList.add('shake'); RC.buzz(60); return; }
      stake = bet; allIn = t.allIn; state = 'dealing';
      if (shoe.length < 60) shoe = newShoe();
      resultEl.className = 'result'; hands.p.innerHTML = ''; hands.d.innerHTML = '';
      player = []; dealer = []; holeHidden = true; updateScores();
      stakeEl.textContent = 'Mise ' + RC.fmt(stake);
      setActions('wait');
      player.push(drawFor('p')); addCard('p', player[0]); await ctx.sleep(280); if (!ctx.alive) return;
      dealer.push(drawFor('d')); addCard('d', dealer[0]); await ctx.sleep(280); if (!ctx.alive) return;
      player.push(drawFor('p')); addCard('p', player[1]); await ctx.sleep(280); if (!ctx.alive) return;
      dealer.push(drawFor('d')); addCard('d', dealer[1], true); await ctx.sleep(350); if (!ctx.alive) return;
      if (isBJ(player) || isBJ(dealer)) { await revealHole(); if (!ctx.alive) return; finish(); return; }
      state = 'player'; setActions('play');
    }

    async function hit() {
      if (state !== 'player') return;
      state = 'busy'; setActions('wait');
      player.push(drawFor('p')); addCard('p', player[player.length - 1]);
      await ctx.sleep(400); if (!ctx.alive) return;
      const v = val(player);
      if (v > 21) { await revealHole(); if (!ctx.alive) return; finish(); return; }
      if (v === 21) { stand(); return; }
      state = 'player'; setActions('play');
    }

    async function stand() {
      if (state !== 'player' && state !== 'busy') return;
      state = 'dealer'; setActions('wait');
      await revealHole(); if (!ctx.alive) return;
      while (val(dealer) < 17) {
        await ctx.sleep(550); if (!ctx.alive) return;
        dealer.push(drawFor('d')); addCard('d', dealer[dealer.length - 1]);
      }
      await ctx.sleep(350); if (!ctx.alive) return;
      finish();
    }

    async function dbl() {
      if (state !== 'player' || player.length !== 2) return;
      if (!RC.wallet.extra(stake)) { RC.buzz(60); return; }
      stake *= 2; stakeEl.textContent = 'Mise ' + RC.fmt(stake);
      state = 'busy'; setActions('wait');
      player.push(drawFor('p')); addCard('p', player[2]);
      await ctx.sleep(500); if (!ctx.alive) return;
      if (val(player) > 21) { await revealHole(); if (!ctx.alive) return; finish(); return; }
      stand();
    }

    function outcome() {
      const p = val(player), d = val(dealer), pbj = isBJ(player), dbj = isBJ(dealer);
      if (pbj && dbj) return { payout: stake, label: 'Deux blackjacks' };
      if (pbj) return { payout: stake + Math.floor(stake * 1.5), label: 'Blackjack !' };
      if (dbj) return { payout: 0, label: 'Blackjack du croupier' };
      if (p > 21) return { payout: 0, label: 'Vous dépassez 21' };
      if (d > 21) return { payout: stake * 2, label: 'Le croupier dépasse' };
      if (p > d) return { payout: stake * 2, label: 'Vous gagnez' };
      if (p === d) return { payout: stake, label: 'Égalité' };
      return { payout: 0, label: 'Le croupier gagne' };
    }
    function finish() {
      if (state === 'done') return;
      const o = outcome();
      state = 'done';
      if (isBJ(player) && !isBJ(dealer)) RC.achieve('first_bj');
      RC.settle({ game: 'blackjack', stake, payout: o.payout, allIn, resultEl, label: o.label });
      stakeEl.textContent = '';
      setActions('deal');
    }

    actions.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      RC.sfx.tap();
      ({ deal, hit, stand, dbl })[b.dataset.a]();
    });

    // Quitter en cours de main : le croupier joue, la manche est réglée.
    ctx.onLeave(() => {
      if (state === 'dealing') { state = 'done'; RC.round({ game: 'blackjack', stake, payout: stake, allIn }); return; }
      if (state === 'player' || state === 'busy' || state === 'dealer') {
        holeHidden = false;
        while (val(dealer) < 17) dealer.push(drawFor('d'));
        const o = outcome(); state = 'done';
        RC.round({ game: 'blackjack', stake, payout: o.payout, allIn });
      }
    });

    setActions('deal');
  },
});
})();
