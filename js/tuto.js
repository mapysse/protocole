// ===== Partie guidée (onglet Défis) =====
// partie.html?tuto : une partie contre le bot, avec une bulle qui explique quoi poser.
//   Tour 1 : poser une capacité, choisir le sens (en face / en biais)
//   Tour 2 : Garde et Ordre
//   Tour 3 : Changement
//   Ensuite : partie libre jusqu'à la fin. La fin de partie marque la partie guidée comme faite.
// Dépend de regles.js, plateau.js, commun.js (marquerTutoFait).

const PartieGuidee = (() => {
  const $ = (s) => document.querySelector(s);
  let G = null, inf = null, med = null, progBot = null, attenteBot = null, lecon = null;

  // Met ces capacités sur le dessus de la pioche, dans cet ordre (la première est piochée en premier)
  function ordonner(p, ids) {
    const dessus = [];
    for (const id of ids) { const i = p.deck.findIndex(k => k.cap.id === id); if (i >= 0) dessus.push(p.deck.splice(i, 1)[0]); }
    p.deck.push(...dessus.reverse());
  }
  const posDe = (c) => c && c.zone === 'active' ? G.players[0].active.indexOf(c) : -1;
  const capDe = (k) => G.players[0].hand.find(x => x.cap.id === k);

  // ---------- Le bot : aux tours 1 et 2, il vise exprès certaines créatures ----------
  function viser(pos, cible, deja) {
    const p = G.players[1], c = p.active[pos]; if (!c) return null;
    const cap = (a) => a.type === 'pose' ? a.card.cap : c.slots[a.side].cap;
    const vers = (a) => (a.target || 'face') === 'face' ? pos : 1 - pos;
    const ok = legalActions(G, 1, pos, deja).filter(a => (a.type === 'order' || a.type === 'pose') && cap(a).dmg > 0 && !NO_TARGET.includes(cap(a).id) && vers(a) === cible);
    ok.sort((a, b) => cap(b).dmg - cap(a).dmg || (a.type === 'order' ? -1 : 1));
    return ok[0] || null;
  }
  function programmeBot(g) {
    const auto = botProgram(g, 1);
    if (g.turn === 0) { const a = viser(0, 0, null); const b = viser(1, 1, a); return [a || auto[0], b || auto[1]]; }
    if (g.turn === 1) { const a = viser(0, 0, null); const b = viser(1, 0, a); return [a || auto[0], b || auto[1]]; }
    return auto;
  }

  // ---------- Fenêtre entre deux tours ----------
  function fenetre(titre, html, bouton) {
    return new Promise(res => {
      const v = document.createElement('div'); v.className = 'voile tuto-voile';
      v.innerHTML = `<div class="boite tuto-boite"><small>Partie guidée</small><h2>${titre}</h2><div class="tuto-texte">${html}</div><div class="choix"><button class="btn plein">${bouton || 'Continuer'}</button></div></div>`;
      document.body.appendChild(v);
      v.querySelector('button').onclick = () => { v.remove(); res(); };
    });
  }

  // ---------- Les leçons de chaque tour ----------
  // etapes : { txt, ok(plan), cle (pièce à faire briller), slot (emplacement à faire briller), refus }
  function leconDuTour(t) {
    const pI = posDe(inf), pM = posDe(med);
    const pose = (pl, id, sens) => pl && pl.action.type === 'pose' && pl.action.card.cap.id === id && (!sens || pl.action.target === sens);
    if (t === 1) {
      const crosse = capDe('crosse'), salve = capDe('salve');
      if (pI < 0 || pM < 0 || !crosse || !salve) return null;
      return { titre: 'Tour 1 · Poser et viser', etapes: [
        { txt: `Glisse <b>Coup de crosse</b> sur l'emplacement sous <b>Infanterie</b>, ta créature de gauche.`, ok: (p) => pose(p[pI], 'crosse'), cle: 'k' + crosse.uid, slot: pI, refus: 'Pose Coup de crosse sous Infanterie.' },
        { txt: `Glisse <b>Salve</b> sous <b>Medic</b> et vise <b>en biais</b> : lâche-la côté intérieur, ou clique sur la flèche ⟳ de la carte posée.`, ok: (p) => pose(p[pM], 'salve', 'biais'), cle: 'k' + salve.uid, slot: pM, refus: 'Pose Salve sous Medic, en biais (flèche ⟳ pour tourner la carte).' },
        { txt: `Tes deux attaques visent Libellule. Clique sur <b>Prêt</b>.`, pret: true },
      ], astuce: 'Survole une carte pour lire ses dégâts et sa Vitesse.' };
    }
    if (t === 2) {
      if (pI < 0 || pM < 0 || !med.slots.D) return null;
      return { titre: 'Tour 2 · Garde et Ordre', etapes: [
        { txt: `Infanterie est blessée et le bot va encore la viser. Pose une <b>Garde</b> sur elle : elle ne subit rien ce tour, mais n'agit pas.`, ok: (p) => p[pI] && p[pI].action.type === 'garde', cle: 'ob0garde', slot: pI, refus: 'Pose une Garde sur Infanterie.' },
        { txt: `Pour Medic, pose l'<b>Ordre</b> « Capacité active 2 · créature ${pM + 1} » : Medic réutilise Salve, déjà posée, sans dépenser de carte.`, ok: (p) => p[pM] && p[pM].action.type === 'order' && p[pM].action.side === 'D', cle: `ob0ordre_${pM + 1}D`, slot: pM, refus: 'Pose l\'Ordre de droite sur Medic pour réutiliser Salve.' },
        { txt: `Clique sur <b>Prêt</b>.`, pret: true },
      ], astuce: 'Bonus : l\'Attribut de Medic rend 1 PV à sa voisine sous Garde.' };
    }
    if (t === 3) {
      if (pI < 0 || pM < 0) return null;
      return { titre: 'Tour 3 · Changement', etapes: [
        { txt: `Pose le <b>Changement</b> sur Infanterie : elle part à l'abri en Zone safe, avec ses dégâts. Tu choisiras sa remplaçante à la révélation.`, ok: (p) => p[pI] && p[pI].action.type === 'switch', cle: 'ob0changement', slot: pI, refus: 'Pose le Changement sur Infanterie.' },
        { txt: `Pour Medic, pose la carte de ton choix.`, ok: (p) => !!p[pM], slot: pM, refus: 'Pose une carte pour Medic.' },
        { txt: `Clique sur <b>Prêt</b>.`, pret: true },
      ], astuce: 'La remplaçante n\'agit pas ce tour-ci. Pas de Garde deux tours de suite sur la même créature.' };
    }
    return { titre: 'Partie libre', libre: true, etapes: [
      { txt: `Mets KO les 4 créatures du bot. Pose une carte par créature, puis <b>Prêt</b>.` },
    ], astuce: 'Initiative = Vitesse de la créature + bonus de la capacité. La plus haute agit en premier.' };
  }

  async function avantTour(g) {
    const t = g.turn + 1;
    if (t === 1) await fenetre('Bienvenue', `<p>Un duel <b>2 créatures contre 2</b>. À chaque tour, tu poses en secret une carte pour chacune de tes créatures, le bot aussi.</p><p>Puis tout se révèle et se résout dans l'ordre d'<b>Initiative</b>. Gagne en mettant KO toutes les créatures adverses.</p>`, 'C\'est parti');
    else if (t === 2) await fenetre('Bien joué', `<p>Les capacités posées <b>restent sous la créature</b> : l'adversaire voit ce qu'elle peut faire, pas ce qu'elle va faire.</p><p>Ce tour : se protéger et réutiliser une capacité.</p>`);
    else if (t === 3) await fenetre(G.players[1].creatures.some(c => c.def.id === 'libellule' && c.zone === 'dead') ? 'Libellule est KO' : 'Encore un outil', `<p>Une créature KO est remplacée par une créature de la main ou de la Zone safe.</p><p>Dernier outil : le <b>Changement</b>, pour mettre une créature blessée à l'abri.</p>`);
    else if (t === 4) await fenetre('À toi de jouer', `<p>Tu connais l'essentiel : <b>poser</b>, le <b>sens</b>, l'<b>Ordre</b>, la <b>Garde</b> et le <b>Changement</b>.</p><p>Finis la partie contre le bot. Le chrono de 60 s revient.</p>`, 'Jouer');
    lecon = leconDuTour(t);
  }

  // ---------- La bulle ----------
  function bulle(plan, phase) {
    let b = $('#tuto-bulle');
    if (!b) { b = document.createElement('div'); b.id = 'tuto-bulle'; $('#scene').appendChild(b); }
    document.querySelectorAll('.tuto-cible').forEach(e => e.classList.remove('tuto-cible'));
    if (!lecon) { b.classList.remove('on'); return; }
    let courante = -1;
    const lignes = lecon.etapes.map((e, i) => {
      const fait = e.ok ? e.ok(plan) : (e.pret ? phase !== 'programmation' : false);
      if (!fait && courante < 0 && !lecon.libre) courante = i;
      return `<li class="${fait ? 'fait' : ''} ${courante === i ? 'courante' : ''}"><i></i><span>${e.txt}</span></li>`;
    });
    b.innerHTML = `<div class="tuto-tete"><small>Partie guidée</small><a href="defis.html" title="Quitter la partie guidée">Quitter</a></div>
      <h3>${lecon.titre}</h3><ol>${lignes.join('')}</ol>${lecon.astuce ? `<p class="tuto-astuce">${lecon.astuce}</p>` : ''}`;
    b.classList.add('on');
    if (phase !== 'programmation' || courante < 0) return;
    const e = lecon.etapes[courante];
    if (e.cle) { const d = document.querySelector(`.piece[data-key="${e.cle}"]`); if (d) d.classList.add('tuto-cible'); }
    if (e.slot !== undefined && !e.pret) { const s = document.querySelector(`.emplacement[data-slot="${e.slot}"]`); if (s) s.classList.add('tuto-cible'); }
    if (e.pret) $('#pret').classList.add('tuto-cible');
  }
  function verifier(plan) {
    if (!lecon || lecon.libre) return null;
    const e = lecon.etapes.find(x => x.ok && !x.ok(plan));
    return e ? e.refus : null;
  }

  function lancer() {
    const dejaFait = !!localStorage.getItem(CLE_TUTO);   // les gemmes ne se gagnent qu'une fois
    const moi = newPlayer('Toi', false, ['infanterie', 'medic', 'sentinelle', 'echo'], 'protocole');
    ordonner(moi, ['crosse', 'salve', 'rafale', 'obus', 'ecran', 'croise']);
    const bot = newPlayer('Bot', true, ['libellule', 'vercable', 'chrysalide', 'frelon'], 'essaim');
    ordonner(bot, ['plongeon', 'mandibules', 'piqure', 'dard', 'nuee', 'debord']);
    G = newGame(moi, bot);
    [inf, med] = moi.creatures;
    place(moi, inf, 0); place(moi, med, 1);
    place(bot, bot.creatures[0], 0); place(bot, bot.creatures[1], 1);
    Plateau.demarrer(G, {
      avantTour,
      sansChrono: (g) => g.turn < 3,
      verifier,
      surMaj: bulle,
      preparerAdversaire: (g) => {
        progBot = null;
        attenteBot = new Promise(r => setTimeout(() => { progBot = programmeBot(g); Plateau.adversairePret(); r(progBot); }, 900 + Math.random() * 900));
      },
      envoyer: async (mien) => [mien, await attenteBot],
      choixAdversaire: async (pi, kind, options, msg, ctx) => botChoose(G, pi, kind, options, ctx),
      ouiNonAdversaire: async (pi, msg, ctx) => botYesNo(G, pi, ctx),
      messageFin: 'Partie guidée terminée ! ',
      texteRejouer: 'Retour aux Défis',
      rejouer: () => location.href = 'defis.html',
      apresFin: (boite) => {
        lecon = null; bulle([null, null], 'fin');
        boite.querySelector('p').insertAdjacentHTML('afterend', `<div class="tuto-gain">${dejaFait ? 'Récompense déjà reçue' : `<b><span class="gemme-ico"></span>+${GEMMES_TUTO} gemmes</b>`}<small></small></div>`);
        marquerTutoFait().then(total => {
          const sm = boite.querySelector('.tuto-gain small'); if (!sm || dejaFait) return;
          sm.textContent = total != null ? `Tu as maintenant ${total} gemmes.` : 'Elles arrivent sur ton profil dès que tu as un pseudo.';
        });
        boite.querySelector('.choix').insertAdjacentHTML('beforeend', '<a class="btn" href="index.html">Jouer une vraie partie</a>');
      },
    });
  }

  return { lancer };
})();
