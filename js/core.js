/* Royal Casino — cœur : état, portefeuille, stats, succès, sons, utilitaires */
(() => {
'use strict';
const RC = (window.RC = {
  VERSION: '1.0.0',
  START: 5000,          // solde de départ, en centimes (50 €)
  MIN_BET: 10,          // plus petite mise, en centimes (0,10 €)
  LOCK_MS: 24 * 3600 * 1000,
  games: [],
});

/* Enregistrement des jeux (chaque jeu = un module qui s'appelle ici) */
RC.registerGame = (g) => { g.min ||= RC.MIN_BET; g.max ||= 10000; RC.games.push(g); };

/* ───────── utilitaires ───────── */
RC.$ = (s, r = document) => r.querySelector(s);
RC.$$ = (s, r = document) => [...r.querySelectorAll(s)];
RC.html = (str) => { const t = document.createElement('template'); t.innerHTML = str.trim(); return t.content.firstElementChild; };
RC.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
RC.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
RC.reducedMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Aléatoire équitable : crypto.getRandomValues, 53 bits */
const rbuf = new Uint32Array(2);
RC.rand = () => { crypto.getRandomValues(rbuf); return ((rbuf[0] >>> 5) * 67108864 + (rbuf[1] >>> 6)) / 9007199254740992; };
RC.randInt = (n) => Math.floor(RC.rand() * n);
RC.pick = (a) => a[RC.randInt(a.length)];
RC.shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = RC.randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* Argent (centimes → texte) */
const nf0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
RC.fmt = (c) => (Math.round(c) % 100 === 0 ? nf0 : nf2).format(Math.round(c) / 100);
RC.fmtMult = (m) => '×' + (Math.round(m * 100) % 100 === 0 ? Math.round(m).toString() : (Math.round(m * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 2 }));
RC.fmtClock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); const p = (n) => String(n).padStart(2, '0'); return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`; };

/* Petit bus d'événements */
const listeners = {};
RC.on = (e, fn) => { (listeners[e] ||= []).push(fn); return () => { listeners[e] = (listeners[e] || []).filter((f) => f !== fn); }; };
RC.emit = (e, ...a) => (listeners[e] || []).slice().forEach((f) => f(...a));

/* ───────── état + sauvegarde locale ───────── */
const KEY = 'royalcasino.v1';
const fresh = () => ({
  v: 1,
  balance: RC.START, lockedAt: null,
  best: RC.START, biggestWin: 0, totalWon: 0, totalLost: 0,
  played: 0, wins: 0, streak: 0, bestStreak: 0,
  perGame: {}, history: [{ t: Date.now(), b: RC.START }], ach: {},
  settings: { sound: true, haptics: true },
  luckyDay: '', luckyUntil: 0,
  createdAt: Date.now(),
});
let S;
try {
  const raw = JSON.parse(localStorage.getItem(KEY));
  S = raw && raw.v === 1 ? Object.assign(fresh(), raw, { settings: Object.assign(fresh().settings, raw.settings || {}) }) : fresh();
} catch (e) { S = fresh(); }
RC.state = S;

let saveT = 0;
function flush() { clearTimeout(saveT); saveT = 0; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* stockage plein ou bloqué */ } }
function save() { if (!saveT) saveT = setTimeout(flush, 200); }
RC.save = save;
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else RC.checkLock(); });

RC.resetAll = () => { try { localStorage.removeItem(KEY); } catch (e) {} const f = fresh(); for (const k of Object.keys(S)) delete S[k]; Object.assign(S, f); RC.lastBet = {}; flush(); RC.emit('balance'); RC.emit('lock'); RC.emit('reset'); };

/* ───────── portefeuille ───────── */
RC.pending = 0; // mises en cours (non réglées)
RC.wallet = {
  get balance() { return S.balance; },
  /** Retire une mise. Renvoie {allIn} ou null si impossible. */
  take(c) {
    c = Math.round(c);
    if (S.lockedAt || c <= 0 || c > S.balance) return null;
    if (RC.lucky() && c > RC.LUCKY_MAXBET) { RC.toast('Session chanceuse : mise limitée à ' + RC.fmt(RC.LUCKY_MAXBET)); return null; }
    const allIn = c === S.balance;
    S.balance -= c; RC.pending++;
    save(); RC.emit('balance');
    return { allIn };
  },
  /** Mise supplémentaire dans la même manche (doubler). */
  extra(c) {
    c = Math.round(c);
    if (c <= 0 || c > S.balance) return null;
    if (RC.lucky() && c > RC.LUCKY_MAXBET) return null;
    S.balance -= c; save(); RC.emit('balance'); return true;
  },
};

/* ───────── session chanceuse : 60 s, 1 fois par jour, toute manche gagnée ───────── */
RC.LUCKY_MS = 60 * 1000;
RC.LUCKY_MAXMULT = 2.5;   // gain maximal par manche : ×2,5 la mise
RC.LUCKY_MAXBET = 2000;   // mise maximale pendant la session : 20 €
const dayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
/** Session en cours (c'est elle qui truque les tirages). */
RC.lucky = () => Date.now() < (S.luckyUntil || 0);
/** Session en cours + 20 s de marge pour régler les manches commencées juste avant la fin : ni stats ni succès. */
RC.luckyScope = () => Date.now() < (S.luckyUntil || 0) + 20000;
RC.luckyRemaining = () => Math.max(0, (S.luckyUntil || 0) - Date.now());
RC.luckyAvailable = () => S.luckyDay !== dayKey() && !S.lockedAt;
RC.luckyUsedToday = () => S.luckyDay === dayKey();
RC.startLucky = () => {
  if (!RC.luckyAvailable()) return false;
  S.luckyDay = dayKey(); S.luckyUntil = Date.now() + RC.LUCKY_MS; save();
  RC.emit('lucky'); return true;
};

/* ───────── succès ───────── */
RC.ACH = [
  { id: 'first_win', g: '★', name: 'Premier gain', desc: 'Gagnez une manche.' },
  { id: 'first_bj', g: '♠', name: 'Blackjack !', desc: 'Faites un blackjack naturel.' },
  { id: 'bal100', g: '◆', name: 'Cent euros', desc: 'Atteignez un solde de 100 €.' },
  { id: 'bal500', g: '♛', name: 'Cinq cents', desc: 'Atteignez un solde de 500 €.' },
  { id: 'bal1000', g: '♚', name: 'Le millier', desc: 'Atteignez un solde de 1 000 €.' },
  { id: 'streak10', g: '✦', name: 'Série de 10', desc: 'Gagnez 10 manches d’affilée.' },
  { id: 'allin', g: '♦', name: 'Quitte ou double', desc: 'Gagnez une manche en jouant tout votre solde.' },
  { id: 'chicken10', g: '❖', name: 'Poule de luxe', desc: 'Atteignez la 10e voie avec la poule.' },
  { id: 'crash10', g: '✺', name: 'Décollage', desc: 'Encaissez un crash à ×10 ou plus.' },
  { id: 'mines_clear', g: '✧', name: 'Démineur', desc: 'Retournez toutes les cases sûres d’une grille de Mines.' },
  { id: 'plinko_max', g: '◉', name: 'Pile au bord', desc: 'Touchez la case maximale au Plinko.' },
  { id: 'all_games', g: '♣', name: 'Touche-à-tout', desc: 'Jouez au moins une fois à chaque jeu.' },
  { id: 'plein', g: '⑦', name: 'Plein !', desc: 'Gagnez un numéro plein à la roulette.' },
  { id: 'jackpot', g: '7', name: 'Jackpot', desc: 'Alignez trois 7 à la machine à sous.' },
  { id: 'coin5', g: '●', name: 'Pièce chanceuse', desc: 'Trouvez 5 fois de suite pile ou face.' },
  { id: 'dice_exact', g: '⚀', name: 'Œil de lynx', desc: 'Devinez la somme exacte aux dés.' },
];
const toastQueue = [];
let toasting = false;
RC.achieve = (id) => {
  if (S.ach[id] || RC.luckyScope()) return;
  const a = RC.ACH.find((x) => x.id === id);
  if (!a) return;
  S.ach[id] = Date.now(); save();
  toastQueue.push(a); if (!toasting) nextToast();
  RC.emit('achievement', a);
};
function nextToast() {
  const host = RC.$('#toasts');
  const a = toastQueue.shift();
  if (!a || !host) { toasting = false; return; }
  toasting = true;
  const el = RC.html(`<div class="toast"><span class="toast-g">${a.g}</span><span><small>Succès débloqué</small><b>${a.name}</b></span></div>`);
  host.appendChild(el);
  RC.sfx.win(); RC.buzz([30, 40, 30]);
  setTimeout(() => el.classList.add('out'), 2800);
  setTimeout(() => { el.remove(); nextToast(); }, 3200);
}
RC.toast = (text) => {
  const host = RC.$('#toasts'); if (!host) return;
  const el = RC.html(`<div class="toast plain"><b>${text}</b></div>`);
  host.appendChild(el);
  setTimeout(() => el.classList.add('out'), 2600);
  setTimeout(() => el.remove(), 3000);
};

/* ───────── manches, stats, blocage ───────── */
function checkBalanceAch() {
  if (S.balance > S.best) S.best = S.balance;
  if (S.balance >= 10000) RC.achieve('bal100');
  if (S.balance >= 50000) RC.achieve('bal500');
  if (S.balance >= 100000) RC.achieve('bal1000');
}

/** Enregistre la fin d'une manche : crédite le gain, met à jour stats et succès. */
RC.round = ({ game, stake, payout, allIn = false }) => {
  stake = Math.round(stake); payout = Math.max(0, Math.round(payout));
  RC.capped = false;
  if (RC.luckyScope() && payout > stake * RC.LUCKY_MAXMULT) { payout = Math.floor(stake * RC.LUCKY_MAXMULT); RC.capped = true; } // session chanceuse : gain plafonné
  RC.pending = Math.max(0, RC.pending - 1);
  if (payout > 0) S.balance += payout;
  const net = payout - stake;
  if (RC.luckyScope()) { // session chanceuse : seul le solde bouge
    save(); RC.emit('balance');
    setTimeout(() => RC.checkLock(), 1300);
    return net;
  }
  const pg = (S.perGame[game] ||= { p: 0, w: 0, net: 0, best: 0 });
  S.played++; pg.p++; pg.net += net;
  if (net > 0) {
    S.wins++; pg.w++; S.totalWon += net; S.streak++;
    if (S.streak > S.bestStreak) S.bestStreak = S.streak;
    if (net > S.biggestWin) S.biggestWin = net;
    if (net > pg.best) pg.best = net;
    RC.achieve('first_win');
    if (allIn) RC.achieve('allin');
    if (S.streak >= 10) RC.achieve('streak10');
  } else if (net < 0) { S.totalLost += -net; S.streak = 0; }
  S.history.push({ t: Date.now(), b: S.balance });
  if (S.history.length > 400) S.history = S.history.filter((_, i) => i % 2 === 0 || i > 300);
  if (RC.games.length && RC.games.every((g) => (S.perGame[g.id] || {}).p > 0)) RC.achieve('all_games');
  checkBalanceAch();
  save(); RC.emit('balance');
  setTimeout(() => RC.checkLock(), 1300);
  return net;
};

/** Règle une manche et affiche le résultat dans `resultEl`. */
RC.settle = ({ game, stake, payout, allIn, resultEl, label }) => {
  const net = RC.round({ game, stake, payout, allIn });
  if (resultEl) {
    resultEl.className = 'result show ' + (net > 0 ? 'win' : net < 0 ? 'lose' : 'push');
    const amt = net > 0 ? '+' + RC.fmt(net) : net < 0 ? '−' + RC.fmt(-net) : 'Mise rendue';
    if (RC.capped) label = (label ? label + ' · ' : '') + 'plafonné ' + RC.fmtMult(RC.LUCKY_MAXMULT);
    resultEl.innerHTML = `<span class="r-label">${label || (net > 0 ? 'Gagné' : net < 0 ? 'Perdu' : 'Égalité')}</span><span class="r-amt">${amt}</span>`;
  }
  if (net > 0) { RC.sfx.win(); RC.buzz([20, 40, 20]); if (payout >= stake * 5) RC.fx.coins(); }
  else if (net < 0) { RC.sfx.lose(); RC.buzz(40); }
  return net;
};

/** Plus de jetons → blocage jusqu'à minuit (heure locale), puis remise à 50 €. */
RC.isLocked = () => !!S.lockedAt;
RC.unlockAt = () => { const d = new Date(S.lockedAt); d.setHours(24, 0, 0, 0); return d.getTime(); };
RC.lockSpan = () => (S.lockedAt ? RC.unlockAt() - S.lockedAt : RC.LOCK_MS);
RC.lockRemaining = () => (S.lockedAt ? Math.max(0, RC.unlockAt() - Date.now()) : 0);
RC.checkLock = () => {
  if (S.lockedAt) {
    if (Date.now() >= RC.unlockAt()) {
      S.balance = RC.START; S.lockedAt = null; S.streak = 0;
      S.history.push({ t: Date.now(), b: S.balance });
      save(); RC.emit('balance'); RC.emit('lock');
      RC.toast('Solde rechargé : ' + RC.fmt(RC.START));
    }
    return;
  }
  if (S.balance < RC.MIN_BET && RC.pending === 0) {
    S.balance = 0; S.lockedAt = Date.now(); save();
    RC.emit('balance'); RC.emit('lock');
  }
};

/* ───────── son + vibrations ───────── */
let ac = null;
function actx() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function tone({ f = 440, t = 0.12, type = 'sine', v = 0.05, d = 0, slide = 0 }) {
  if (!S.settings.sound) return;
  const a = actx(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime + d;
  o.type = type; o.frequency.setValueAtTime(f, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t0 + t);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + t);
  o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + t + 0.03);
}
function noise({ t = 0.25, v = 0.08, d = 0, hp = 200 }) {
  if (!S.settings.sound) return;
  const a = actx(); if (!a) return;
  const n = Math.floor(a.sampleRate * t), b = a.createBuffer(1, n, a.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
  f.type = 'highpass'; f.frequency.value = hp; g.gain.value = v; s.buffer = b;
  s.connect(f); f.connect(g); g.connect(a.destination); s.start(a.currentTime + d);
}
RC.sfx = {
  tap() { tone({ f: 520, t: 0.05, type: 'triangle', v: 0.03 }); },
  chip() { tone({ f: 900, t: 0.04, type: 'square', v: 0.012 }); tone({ f: 640, t: 0.06, type: 'triangle', v: 0.02, d: 0.03 }); },
  card() { noise({ t: 0.07, v: 0.05, hp: 1800 }); },
  tick() { tone({ f: 1500, t: 0.025, type: 'square', v: 0.012 }); },
  step() { tone({ f: 380, t: 0.07, type: 'triangle', v: 0.035, slide: 180 }); },
  gem() { tone({ f: 880, t: 0.12, type: 'triangle', v: 0.04 }); tone({ f: 1320, t: 0.18, type: 'sine', v: 0.03, d: 0.06 }); },
  win() { [660, 830, 990, 1320].forEach((f, i) => tone({ f, t: 0.2, type: 'triangle', v: 0.045, d: i * 0.08 })); },
  lose() { tone({ f: 240, t: 0.32, type: 'sawtooth', v: 0.03, slide: -130 }); },
  boom() { noise({ t: 0.45, v: 0.12, hp: 90 }); tone({ f: 120, t: 0.4, type: 'sawtooth', v: 0.05, slide: -80 }); },
  thump() { tone({ f: 150, t: 0.12, type: 'sine', v: 0.06, slide: -70 }); },
};
RC.buzz = (p) => { if (S.settings.haptics && navigator.vibrate) try { navigator.vibrate(p); } catch (e) {} };
// iOS/Chrome : le son ne démarre qu'après un geste
addEventListener('pointerdown', () => { if (S.settings.sound) actx(); }, { once: true, passive: true });

/* ───────── effets ───────── */
RC.fx = {
  coins(n = 36) {
    if (RC.reducedMotion()) return;
    const c = document.createElement('canvas');
    c.className = 'fx-canvas'; c.width = innerWidth; c.height = innerHeight;
    document.body.appendChild(c);
    const g = c.getContext('2d');
    const ps = Array.from({ length: n }, () => ({
      x: c.width / 2 + (Math.random() - 0.5) * 80, y: c.height * 0.72,
      vx: (Math.random() - 0.5) * 9, vy: -(8 + Math.random() * 9), r: 3 + Math.random() * 4, rot: Math.random() * 6,
    }));
    let t0 = performance.now();
    (function frame(now) {
      const dt = Math.max(0, Math.min(2, (now - t0) / 16.7)); t0 = now;
      g.clearRect(0, 0, c.width, c.height);
      let alive = 0;
      for (const p of ps) {
        p.vy += 0.35 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += 0.2 * dt;
        if (p.y < c.height + 20) alive++;
        g.save(); g.translate(p.x, p.y); g.scale(Math.abs(Math.cos(p.rot)) * 0.8 + 0.2, 1);
        const gr = g.createRadialGradient(-1, -1, 0, 0, 0, p.r);
        gr.addColorStop(0, '#fff2bd'); gr.addColorStop(1, '#c79a35');
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, p.r, 0, 7); g.fill(); g.restore();
      }
      if (alive) requestAnimationFrame(frame); else c.remove();
    })(t0);
  },
};

/* ───────── composants UI partagés ───────── */
RC.ui = {};
RC.ui.logo = (size = 28) => `<svg class="logo-mark" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs><radialGradient id="lg${size}" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#f6e3a1"/><stop offset=".6" stop-color="#d9b25a"/><stop offset="1" stop-color="#9a7424"/></radialGradient></defs><circle cx="32" cy="32" r="30" fill="url(#lg${size})"/><g fill="#f4ead2">${[0,45,90,135,180,225,270,315].map((a)=>`<rect x="29" y="2.5" width="6" height="9" rx="1.5" transform="rotate(${a} 32 32)"/>`).join('')}</g><circle cx="32" cy="32" r="18.5" fill="#0a3a2b"/><circle cx="32" cy="32" r="16" fill="none" stroke="#d9b25a" stroke-width="1.2"/><text x="32" y="40" text-anchor="middle" font-size="22" fill="#f1d98f" font-family="serif">♠</text></svg>`;

/** Barre de mise : −/+ (½, ×2), jetons 1/5/10/25 et Tapis. */
RC.ui.betBar = (host, { game, min = RC.MIN_BET, max = 10000, label = 'Mise' }) => {
  RC.lastBet ||= {};
  let bet = RC.lastBet[game] || Math.max(min, 100);
  let locked = false;
  host.classList.add('betbar');
  host.innerHTML = `
    <div class="bet-row">
      <button class="step" data-a="half" aria-label="Diviser la mise par deux">½</button>
      <div class="bet-val"><small>${label}</small><b></b></div>
      <button class="step" data-a="dbl" aria-label="Doubler la mise">×2</button>
    </div>
    <div class="chips">
      ${[[100, 'c1'], [500, 'c5'], [1000, 'c10'], [2500, 'c25']].map(([v, c]) => `<button class="chip ${c}" data-v="${v}" aria-label="${v / 100} euros"><span>${v / 100}</span></button>`).join('')}
      <button class="allin" data-a="max">Tapis</button>
    </div>`;
  const val = host.querySelector('.bet-val b');
  const cap = () => Math.max(0, Math.min(max, RC.wallet.balance));
  const clampBet = (v) => { const c = cap(); if (c < min) return min; if (v >= c) return c; return RC.clamp(Math.round(v / 10) * 10, min, c); };
  function render() {
    bet = clampBet(bet); RC.lastBet[game] = bet;
    val.textContent = RC.fmt(bet);
    host.querySelectorAll('.chip').forEach((b) => { b.disabled = locked || +b.dataset.v > cap(); });
    host.querySelectorAll('.step,.allin').forEach((b) => { b.disabled = locked; });
    host.classList.toggle('is-locked', locked);
  }
  host.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    RC.sfx.chip();
    if (b.dataset.v) bet = +b.dataset.v;
    else if (b.dataset.a === 'half') bet = Math.max(min, Math.floor(bet / 2 / 10) * 10);
    else if (b.dataset.a === 'dbl') bet = bet * 2;
    else if (b.dataset.a === 'max') bet = cap();
    render();
  });
  const off = RC.on('balance', render);
  render();
  return { get: () => bet, set: (v) => { bet = v; render(); }, lock: (b) => { locked = b; render(); }, dispose: off };
};

})();
