// ===== Lancement de la page de partie =====
//   partie.html?p=<id>  → partie en ligne (voir en-ligne.js)
//   partie.html         → entraînement contre le bot
//   partie.html?auto / ?autojeu → tests automatiques contre le bot

(() => {
  if (param('p')) { EnLigne.lancer(param('p')); return; }

  let progBot = null, attenteBot = null;

  function ecranEquipe() {
    const v = document.createElement('div'); v.className = 'voile'; v.id = 'equipe';
    document.body.appendChild(v);
    ChoixEquipe.ouvrir(v, { bouton: 'Jouer contre le bot', retour: 'index.html', valider: ({ type, creatures }) => { v.remove(); lancer(type, creatures); } });
  }

  function lancer(type, pris) {
    const typesBot = Object.keys(TYPES).filter(t => t !== type);
    const tBot = typesBot[Math.floor(Math.random() * typesBot.length)];
    const moi = newPlayer('Toi', false, pris, type);
    const bot = newPlayer('Bot', true, botSetup(TYPES[tBot].creatures.map(c => c.id)), tBot);
    const g = newGame(moi, bot);
    pris.slice(0, 2).forEach((id, i) => place(moi, moi.creatures.find(c => c.def.id === id), i));
    const st = shuffle([...bot.creatures]).slice(0, 2); place(bot, st[0], 0); place(bot, st[1], 1);
    Plateau.demarrer(g, {
      // le bot réfléchit un peu, puis pose ses cartes (on les voit face cachée)
      preparerAdversaire: (g) => {
        progBot = null;
        attenteBot = new Promise(r => setTimeout(() => { progBot = botProgram(g, 1); Plateau.adversairePret(); r(progBot); }, 900 + Math.random() * 1600));
      },
      envoyer: async (mien) => [mien, await attenteBot],
      choixAdversaire: async (pi, kind, options, msg, ctx) => botChoose(g, pi, kind, options, ctx),
      ouiNonAdversaire: async (pi, msg, ctx) => botYesNo(g, pi, ctx),
      autoMoi: location.search.includes('autojeu'),
      rejouer: () => location.href = 'partie.html',
    });
  }

  if (location.search.includes('auto')) { const t = 'essaim'; lancer(t, shuffle(TYPES[t].creatures.map(c => c.id)).slice(0, 4)); }
  else ecranEquipe();
})();
