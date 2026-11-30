/* Royal Casino — navigation et écrans (accueil, stats, succès, réglages, blocage) */
(() => {
'use strict';
const RC = window.RC, S = RC.state;
const $ = RC.$;

/* ───────── contexte donné à chaque jeu ───────── */
function makeCtx(game) {
  const leaves = [], disposers = [];
  let alive = true;
  return {
    game,
    get alive() { return alive; },
    betBar(host, opts) { const b = RC.ui.betBar(host, { game: game.id, min: game.min, max: game.max, ...opts }); disposers.push(b.dispose); return b; },
    onLeave(fn) { leaves.push(fn); },
    onDispose(fn) { disposers.push(fn); },
    sleep(ms) { return new Promise((r) => setTimeout(r, ms)); },
    /** Boucle d'animation : fn(now) renvoie false pour s'arrêter. */
    raf(fn) {
      let id = 0, on = true;
      const loop = (t) => { if (!alive || !on) return; if (fn(t) !== false) id = requestAnimationFrame(loop); };
      id = requestAnimationFrame(loop);
      const stop = () => { on = false; cancelAnimationFrame(id); };
      disposers.push(stop); return stop;
    },
    _leave() {
      leaves.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
      alive = false;
      disposers.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    },
  };
}

/* ───────── éléments fixes ───────── */
const app = $('#app'), top = $('#topbar'), view = $('#view'), tabbar = $('#tabbar');
const ICON = {
  home: '<path d="M5 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M16.5 7.5l3.3 1-2.6 10.4-3-.8"/><path d="M9 9.5l1.7 2.6L9 15l-1.7-2.9z"/>',
  stats: '<path d="M5 20v-8M12 20V5M19 20v-5"/>',
  trophies: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.2 1 5.9L12 17l-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
};
const TABS = [['home', 'Jeux'], ['stats', 'Stats'], ['trophies', 'Succès'], ['settings', 'Réglages']];
tabbar.innerHTML = TABS.map(([id, l]) => `<button data-go="${id}" aria-label="${l}"><svg viewBox="0 0 24 24">${ICON[id]}</svg>${l}</button>`).join('');
tabbar.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) { RC.sfx.tap(); go(b.dataset.go, true); } });

/* ───────── bandeau de la session chanceuse (visible partout) ───────── */
const luckyBar = document.createElement('div');
luckyBar.id = 'lucky-bar'; luckyBar.hidden = true;
luckyBar.innerHTML = '<span>✦ Session chanceuse</span><b></b><i></i>';
app.insertBefore(luckyBar, view);
let luckyTimer = 0;
function paintLucky() {
  const rem = RC.luckyRemaining();
  if (rem <= 0) {
    if (!luckyBar.hidden) { luckyBar.hidden = true; RC.toast('Session chanceuse terminée'); RC.emit('lucky'); }
    clearInterval(luckyTimer); luckyTimer = 0; return;
  }
  luckyBar.hidden = false;
  $('b', luckyBar).textContent = Math.ceil(rem / 1000) + ' s';
  $('i', luckyBar).style.transform = 'scaleX(' + (rem / RC.LUCKY_MS) + ')';
}
RC.on('lucky', () => { if (RC.lucky() && !luckyTimer) luckyTimer = setInterval(paintLucky, 200); paintLucky(); });
if (RC.lucky()) { luckyTimer = setInterval(paintLucky, 200); paintLucky(); }

/* ───────── solde animé dans la barre ───────── */
let shown = S.balance, anim = 0;
function balEl() { return $('#bal b'); }
function paintBalance(v) { const e = balEl(); if (e) e.textContent = RC.fmt(v); }
RC.on('balance', () => {
  const from = shown, to = S.balance;
  cancelAnimationFrame(anim);
  const wrap = $('#bal');
  if (wrap && to > from) { wrap.classList.remove('bump'); void wrap.offsetWidth; wrap.classList.add('bump'); }
  if (from === to || RC.reducedMotion()) { shown = to; paintBalance(to); return; }
  const t0 = performance.now(), dur = Math.min(700, 250 + Math.abs(to - from) / 4);
  (function step(now) {
    const k = Math.max(0, Math.min(1, (now - t0) / dur)), e = 1 - Math.pow(1 - k, 3);
    shown = Math.round(from + (to - from) * e); paintBalance(shown);
    if (k < 1) anim = requestAnimationFrame(step); else { shown = to; paintBalance(to); }
  })(t0);
});

const balanceHtml = () => `<div class="balance" id="bal" aria-live="polite">${RC.ui.logo(26)}<b>${RC.fmt(shown = S.balance)}</b></div>`;
function renderTop(opts = {}) {
  if (opts.title) {
    top.innerHTML = `<button class="back" id="back" aria-label="Retour"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><div class="page-title">${opts.title}</div>${balanceHtml()}`;
    $('#back').onclick = () => { RC.sfx.tap(); if (history.state && history.state.app) history.back(); else go('home', true); };
  } else {
    top.innerHTML = `<div class="brand">${RC.ui.logo(34)}<b>Royal Casino</b></div>${balanceHtml()}`;
  }
}

/* ───────── fenêtres ───────── */
RC.ui.modal = (html) => {
  const m = RC.html(`<div class="modal"><div class="sheet">${html}</div></div>`);
  app.appendChild(m);
  m.addEventListener('click', (e) => { if (e.target === m) m.remove(); });
  return m;
};

/* ───────── routeur ───────── */
let leaveFn = null;
const parse = () => { const [name, arg] = (location.hash.replace(/^#\/?/, '') || 'home').split('/'); return { name, arg }; };
function go(path, replace) {
  const url = '#/' + path;
  if (replace) history.replaceState(history.state, '', url); else history.pushState({ app: 1 }, '', url);
  render();
}
RC.go = go;
addEventListener('popstate', render);

function render() {
  if (leaveFn) { leaveFn(); leaveFn = null; }
  document.body.classList.remove('in-game');
  let { name, arg } = parse();
  if (name === 'game') {
    const g = RC.games.find((x) => x.id === arg);
    if (!g) { go('home', true); return; }
    if (RC.isLocked()) { go('lock', true); return; }
    return renderGame(g);
  }
  if (name === 'lock' && !RC.isLocked()) { go('home', true); return; }
  if (!SCREENS[name]) name = 'home';
  renderTop();
  tabbar.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.go === name));
  view.innerHTML = '';
  const dispose = SCREENS[name]();
  if (typeof dispose === 'function') leaveFn = dispose;
  view.firstElementChild && view.firstElementChild.classList.add('screen-in');
}

function renderGame(g) {
  document.body.classList.add('in-game');
  renderTop({ title: g.name });
  view.innerHTML = '<div class="game screen-in"><div class="stage"></div><div class="controls"></div></div>';
  const ctx = makeCtx(g);
  leaveFn = () => ctx._leave();
  g.mount($('.stage', view), $('.controls', view), ctx);
}

RC.on('lock', () => {
  const { name } = parse();
  if (RC.isLocked()) { if (name !== 'lock') go('lock', true); }
  else if (name === 'lock') go('home', true);
});

/* ───────── écrans ───────── */
const SCREENS = {};

const luckyBanner = () => {
  if (RC.isLocked()) return '';
  if (RC.lucky()) return '<div class="lucky-card on"><b>✦ Session chanceuse en cours</b><span>Toutes vos manches sont gagnantes.</span></div>';
  if (RC.luckyAvailable()) return '<button class="lucky-card" data-lucky><b>✦ Session chanceuse</b><span>60 secondes, chaque manche gagnante · 1 fois par jour</span><em>Activer</em></button>';
  return '<div class="lucky-card used"><b>✦ Session chanceuse utilisée</b><span>Elle revient demain, dès minuit.</span></div>';
};

SCREENS.home = () => {
  const locked = RC.isLocked();
  view.innerHTML = `<div class="scroll">
    <div id="lucky-slot">${luckyBanner()}</div>
    ${locked ? `<button class="locked-banner" data-lock><div><b>Plus de jetons</b><br><span>Recharge à 50 € dans</span></div><em class="cd">${RC.fmtClock(RC.lockRemaining())}</em></button>` : ''}
    <div class="grid ${locked ? 'dim' : ''}">${RC.games.map((g) => `
      <button class="gcard" data-game="${g.id}"><div class="thumb">${g.thumb}</div><div class="info"><b>${g.name}</b><span>${g.tagline}</span></div></button>`).join('')}
    </div>
    <p class="fine">Argent virtuel uniquement — aucun gain réel.<br>Vos données restent sur cet appareil.</p>
  </div>`;
  view.addEventListener('click', onHome);
  const offLucky = RC.on('lucky', () => { const h = $('#lucky-slot'); if (h) h.innerHTML = luckyBanner(); });
  let t = 0;
  if (locked) t = setInterval(() => { const c = $('.cd'); if (c) c.textContent = RC.fmtClock(RC.lockRemaining()); RC.checkLock(); }, 1000);
  return () => { view.removeEventListener('click', onHome); clearInterval(t); offLucky(); };
};
function onHome(e) {
  if (e.target.closest('[data-lucky]')) {
    if (RC.startLucky()) { RC.sfx.win(); RC.buzz([30, 40, 30]); RC.toast('Session chanceuse : 60 s !'); } else RC.buzz(60);
    return;
  }
  if (e.target.closest('[data-lock]')) { RC.sfx.tap(); go('lock'); return; }
  const c = e.target.closest('[data-game]');
  if (!c) return;
  RC.sfx.tap();
  if (RC.isLocked()) { go('lock'); return; }
  go('game/' + c.dataset.game);
}

SCREENS.lock = () => {
  const R = 104, C = 2 * Math.PI * R;
  view.innerHTML = `<div class="lock">
    <h1>Plus de jetons</h1>
    <p>Votre solde est épuisé. Il sera remis à ${RC.fmt(RC.START)} automatiquement à minuit, dans :</p>
    <div class="ring"><svg viewBox="0 0 230 230"><circle cx="115" cy="115" r="${R}" fill="none" stroke="rgba(217,178,90,.18)" stroke-width="8"/><circle class="arc" cx="115" cy="115" r="${R}" fill="none" stroke="#d9b25a" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg>
      <div class="count"><div><b class="cd"></b><br><small>heures · minutes · secondes</small></div></div></div>
    <button class="btn ghost" data-go2="stats">Voir mes statistiques</button>
  </div>`;
  const upd = () => {
    const rem = RC.lockRemaining();
    $('.cd', view).textContent = RC.fmtClock(rem);
    $('.arc', view).style.strokeDashoffset = String(C * (1 - rem / RC.lockSpan()));
    RC.checkLock();
  };
  upd();
  const t = setInterval(upd, 1000);
  const click = (e) => { if (e.target.closest('[data-go2]')) go('stats', true); };
  view.addEventListener('click', click);
  return () => { clearInterval(t); view.removeEventListener('click', click); };
};

function chartSvg(hist) {
  const pts = hist.slice(-120);
  if (pts.length < 2) return '<p class="hint" style="padding:50px 0">Jouez quelques parties pour voir la courbe.</p>';
  const W = 340, H = 160, P = 12;
  const vals = pts.map((p) => p.b);
  let lo = Math.min(...vals, RC.START), hi = Math.max(...vals, RC.START);
  if (hi === lo) hi += 100;
  const pad = (hi - lo) * 0.08; lo = Math.max(0, lo - pad); hi += pad;
  const x = (i) => P + ((W - 2 * P) * i) / (pts.length - 1);
  const y = (v) => H - P - ((H - 2 * P) * (v - lo)) / (hi - lo);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.b).toFixed(1)}`).join('');
  const base = y(RC.START).toFixed(1), last = pts[pts.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Évolution du solde">
    <defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9b25a" stop-opacity=".4"/><stop offset="1" stop-color="#d9b25a" stop-opacity="0"/></linearGradient></defs>
    <line x1="${P}" x2="${W - P}" y1="${base}" y2="${base}" stroke="rgba(244,234,210,.28)" stroke-dasharray="3 5"/>
    <path d="${line}L${x(pts.length - 1)} ${H - P}L${x(0)} ${H - P}Z" fill="url(#cg)"/>
    <path d="${line}" fill="none" stroke="#f3dc92" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    <circle cx="${x(pts.length - 1)}" cy="${y(last.b)}" r="4" fill="#f3dc92"/></svg>`;
}

SCREENS.stats = () => {
  const net = S.totalWon - S.totalLost, rate = S.played ? Math.round((S.wins / S.played) * 100) : 0;
  const sign = (c) => (c > 0 ? `<span class="pos">+${RC.fmt(c)}</span>` : c < 0 ? `<span class="neg">−${RC.fmt(-c)}</span>` : RC.fmt(0));
  const rows = RC.games.map((g) => {
    const p = S.perGame[g.id] || { p: 0, w: 0, net: 0 };
    return `<tr><td>${g.name}</td><td>${p.p}</td><td>${p.p ? Math.round((p.w / p.p) * 100) + ' %' : '—'}</td><td>${sign(p.net)}</td></tr>`;
  }).join('');
  view.innerHTML = `<div class="scroll">
    <div class="h2">Statistiques</div>
    <div class="tiles">
      <div class="tile hero"><small>Bilan net</small><b>${sign(net)}</b></div>
      <div class="tile"><small>Meilleur solde</small><b>${RC.fmt(S.best)}</b></div>
      <div class="tile"><small>Plus gros gain</small><b>${RC.fmt(S.biggestWin)}</b></div>
      <div class="tile"><small>Gains totaux</small><b>${RC.fmt(S.totalWon)}</b></div>
      <div class="tile"><small>Pertes totales</small><b>${RC.fmt(S.totalLost)}</b></div>
      <div class="tile"><small>Parties jouées</small><b>${S.played}</b></div>
      <div class="tile"><small>Taux de victoire</small><b>${rate} %</b></div>
      <div class="tile"><small>Meilleure série</small><b>${S.bestStreak}</b></div>
      <div class="tile"><small>Série en cours</small><b>${S.streak}</b></div>
    </div>
    <div class="h2">Évolution du solde</div>
    <div class="chart">${chartSvg(S.history)}<div class="cap"><span>${S.history.length > 120 ? '120 dernières manches' : 'Depuis le début'}</span><span>${RC.fmt(S.balance)}</span></div></div>
    <div class="h2">Par jeu</div>
    <div class="panel"><table class="table"><thead><tr><th>Jeu</th><th>Parties</th><th>Victoires</th><th>Bilan</th></tr></thead><tbody>${rows}</tbody></table></div>
  </div>`;
};

SCREENS.trophies = () => {
  const n = Object.keys(S.ach).length;
  const fmtDate = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  view.innerHTML = `<div class="scroll">
    <div class="ach-sum"><b>${n} / ${RC.ACH.length}</b><span>succès débloqués</span></div>
    <div class="ach-grid">${RC.ACH.map((a) => {
      const t = S.ach[a.id];
      return `<div class="ach ${t ? '' : 'off'}"><div class="medal">${a.g}</div><b>${a.name}</b><span>${a.desc}</span>${t ? `<time>Débloqué le ${fmtDate(t)}</time>` : ''}</div>`;
    }).join('')}</div>
  </div>`;
};

SCREENS.settings = () => {
  const sw = (k) => `<button class="switch" role="switch" data-k="${k}" aria-checked="${S.settings[k]}"></button>`;
  view.innerHTML = `<div class="scroll">
    <div class="h2">Réglages</div>
    <div class="panel">
      <div class="set-row"><div><b>Sons</b><small>Jetons, cartes, gains</small></div>${sw('sound')}</div>
      <div class="set-row"><div><b>Vibrations</b><small>Retour tactile sur les gains et les pertes</small></div>${sw('haptics')}</div>
    </div>
    <div class="h2">Données</div>
    <div class="panel"><div class="set-row"><div><b>Tout réinitialiser</b><small>Solde, statistiques et succès</small></div><button class="btn red small" data-reset>Effacer</button></div></div>
    <div class="h2">À propos</div>
    <div class="panel"><div class="set-row"><div><b>Royal Casino</b><small>Version ${RC.VERSION} · fonctionne hors connexion</small></div>${RC.ui.logo(38)}</div></div>
    <p class="fine">Argent virtuel uniquement. Aucun gain réel, aucune donnée envoyée en ligne.</p>
  </div>`;
  const click = (e) => {
    const s = e.target.closest('.switch');
    if (s) {
      const k = s.dataset.k; S.settings[k] = !S.settings[k]; RC.save();
      s.setAttribute('aria-checked', S.settings[k]);
      if (k === 'sound') RC.sfx.chip(); if (k === 'haptics') RC.buzz(40);
      return;
    }
    if (e.target.closest('[data-reset]')) confirmReset();
  };
  view.addEventListener('click', click);
  return () => view.removeEventListener('click', click);
};

function confirmReset() {
  const m = RC.ui.modal(`<h2>Tout effacer ?</h2><p>Votre solde, vos statistiques et vos succès seront supprimés.</p>
    <div class="row"><button class="btn ghost" data-x="no">Annuler</button><button class="btn" data-x="next">Continuer</button></div>`);
  m.addEventListener('click', (e) => {
    const x = e.target.closest('[data-x]'); if (!x) return;
    if (x.dataset.x === 'no') { m.remove(); return; }
    if (x.dataset.x === 'next') {
      m.querySelector('.sheet').innerHTML = `<h2>Dernière confirmation</h2><p>Cette action est définitive. Le solde repartira à ${RC.fmt(RC.START)}.</p>
        <div class="row"><button class="btn ghost" data-x="no">Annuler</button><button class="btn red" data-x="yes">Oui, tout effacer</button></div>`;
      return;
    }
    if (x.dataset.x === 'yes') { m.remove(); RC.resetAll(); RC.toast('Données réinitialisées'); go('home', true); }
  });
}

/* ───────── démarrage ───────── */
RC.checkLock();
if (!location.hash) history.replaceState(null, '', '#/home');
render();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
})();
