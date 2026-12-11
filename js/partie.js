// ===== Lancement de la page de partie =====
//   partie.html?p=<id>  → partie en ligne (voir en-ligne.js)
//   partie.html         → entraînement contre le bot
//   partie.html?auto / ?autojeu → tests automatiques contre le bot

(() => {
  if (param('p')) { EnLigne.lancer(param('p')); return; }
  if (location.search.includes('tuto')) { PartieGuidee.lancer(param('tuto') === '2' ? 2 : param('tuto') === '0' ? 0 : 1); return; }

  let progBot = null, attenteBot = null;

  function ecranEquipe() {
    const v = document.createElement('div'); v.className = 'voile'; v.id = 'equipe';
    document.body.appendChild(v);
    const o = { bouton: 'Jouer contre le bot', retour: 'index.html', valider: ({ type, creatures, pioche }) => { v.remove(); lancer(type, creatures, pioche); } };
    if (param('mode') === 'draft') ChoixEquipe.draft(v, o); else ChoixEquipe.ouvrir(v, o);
  }

  async function lancer(type, pris, pioche) {
    // Défi « gagner avec chaque deck de départ » : ce deck en est-il un ?
    const deckBase = typeof Decks !== 'undefined' && pioche ? Decks.idDeBase({ creatures: pris, capacites: pioche }) : null;
    const monEffet = typeof Terrains !== 'undefined' && sb ? await Terrains.monEffet().catch(() => null) : null;
    // le bot prend un deck de départ d'un autre Type, avec 4 créatures au hasard de ce Type
    const typesBot = Object.keys(TYPES).filter(t => t !== type && TYPES[t].creatures.length >= 4);
    const tBot = typesBot[Math.floor(Math.random() * typesBot.length)];
    const moi = newPlayer('Toi', false, pris, type, pioche);
    const bot = newPlayer('Bot', true, botSetup(TYPES[tBot].creatures.map(c => c.id)), tBot);
    const g = newGame(moi, bot);
    pris.slice(0, 2).forEach((id, i) => place(moi, moi.creatures.find(c => c.def.id === id), i));
    const st = shuffle([...bot.creatures]).slice(0, 2); place(bot, st[0], 0); place(bot, st[1], 1);
    Plateau.demarrer(g, {
      terrains: [monEffet, null],
      // le bot réfléchit un peu, puis pose ses cartes (on les voit face cachée)
      preparerAdversaire: (g) => {
        progBot = null;
        attenteBot = new Promise(r => setTimeout(() => { progBot = botProgram(g, 1); Plateau.adversairePret(); r(progBot); }, 900 + Math.random() * 1600));
      },
      envoyer: async (mien) => [mien, await attenteBot],
      choixAdversaire: async (pi, kind, options, msg, ctx) => botChoose(g, pi, kind, options, ctx),
      ouiNonAdversaire: async (pi, msg, ctx) => botYesNo(g, pi, ctx),
      autoMoi: location.search.includes('autojeu'),
      rejouer: () => location.href = 'partie.html' + (param('mode') === 'draft' ? '?mode=draft' : ''),
      apresFin: (boite) => {
        if (g.winner !== 0 || !deckBase || !sb) return;
        sb.rpc('defi_bot', { p_deck: deckBase }).then(({ data }) => {
          if (data !== true) return;   // déjà réussi, pas de compte, ou script 11 pas lancé
          const nom = Decks.base().find(b => b.id === deckBase)?.nom || 'ce deck';
          boite.querySelector('p').insertAdjacentHTML('afterend', `<a class="defi-reussi" href="defis.html#defis-decks"><b>Défi réussi</b> : une victoire avec ${nom} contre le bot. Réclame tes <span class="gemme-ico"></span>5 gemmes dans Défis →</a>`);
        });
      },
    });
  }

  if (location.search.includes('auto')) { const t = 'essaim'; lancer(t, shuffle(TYPES[t].creatures.map(c => c.id)).slice(0, 4)); }
  else ecranEquipe();
})();
