# Royal Casino

Appli web installable (PWA) de mini-jeux de casino en **argent virtuel**, pour mobile, en portrait, **100 % hors connexion**.
Aucun compte, aucun serveur : tout est stocké sur l'appareil (`localStorage`).

## Jeux (version 1.0)

| Jeu | Principe | Retour théorique |
|---|---|---|
| Blackjack | 6 jeux, le croupier reste sur 17, blackjack payé 3 pour 2, doubler | ≈ 99 % |
| La poule | Traverser voie par voie, 3 difficultés, encaisser à tout moment | 96 % |
| Dés | Deux dés : plus/moins de 7, pair/impair, somme exacte | 96 % |
| Roulette | Européenne (un seul 0), mises multiples | 97,3 % |
| Machine à sous | 3 rouleaux, une ligne | 96,6 % |
| Pile ou face | Série de lancers, ×1,96 à chaque bon choix | 98 % |
| Crash | Multiplicateur en direct, encaissement auto possible | 96 % |
| Mines | Grille 5×5, 1 à 12 mines | 96 % |
| Plinko | 12 rangées, 3 niveaux de risque | ≈ 99 % |

## Règles d'argent

- Solde de départ : **50 €** virtuels.
- Si le solde tombe sous 0,10 € : écran « Plus de jetons » avec compte à rebours jusqu'à **minuit** (heure locale), puis remise à 50 €. L'heure de la perte est enregistrée : le compte à rebours continue appli fermée.
- Mises : de 0,10 € jusqu'à 200 € (blackjack, dés, crash), 100 € (poule, roulette par jeton, pile ou face, mines), 50 € (plinko, machine à sous).
- Quitter un jeu en pleine manche règle la manche (encaissement ou mise rendue selon le jeu) : on ne perd jamais une mise par un faux mouvement.

## Structure

```
index.html            page unique
css/styles.css        styles communs
css/games.css         styles des jeux
js/core.js            état, portefeuille, stats, succès, sons, composants
js/app.js             navigation, accueil, stats, succès, réglages, blocage jusqu'à minuit
js/games/*.js         un fichier par jeu
sw.js                 service worker (hors connexion)
manifest.webmanifest  installation sur l'écran d'accueil
```

## Ajouter un jeu

Créer `js/games/monjeu.js`, l'ajouter dans `index.html` et dans la liste `ASSETS` de `sw.js` (et changer `CACHE`), puis :

```js
RC.registerGame({
  id: 'monjeu', name: 'Mon jeu', tagline: 'Une phrase', min: 10, max: 10000,
  thumb: '<svg viewBox="0 0 160 120">…</svg>',
  mount(stage, controls, ctx) {
    const bb = ctx.betBar(controls, {});            // barre de mise
    const t = RC.wallet.take(bb.get());             // retire la mise (null si impossible)
    // … jouer …
    RC.settle({ game: 'monjeu', stake, payout, allIn: t.allIn, resultEl }); // règle la manche
    ctx.onLeave(() => { /* régler la manche si on quitte en cours */ });
  },
});
```

## Tester en local

```bash
python3 -m http.server 8000   # puis ouvrir http://localhost:8000
```

## Publier sur GitHub Pages

Dépôt `royal-casino` → *Settings → Pages* → branche `main`, dossier `/ (root)`.
Ouvrir l'adresse sur le téléphone, puis « Ajouter à l'écran d'accueil ». À chaque nouvelle version, changer `CACHE` dans `sw.js`.

*Argent virtuel uniquement. Aucun gain réel.*
