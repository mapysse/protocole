// ===== Parties guidées (onglet Défis) =====
// partie.html?tuto=0  : les règles en rapide, visite du plateau sans jouer (terrain, cartes, objectif).
// partie.html?tuto    : partie guidée 1, les bases (poser, viser, gauche / droite, Vitesse). 2 tours. +25 gemmes la première fois.
// partie.html?tuto=2  : partie guidée 2, les cartes de base (Ordre, Garde, Changement). 3 tours. +25 gemmes la première fois.
// Chaque partie guidée se termine dès que ses objectifs sont atteints : pas de partie libre ensuite.
// Dépend de regles.js, plateau.js, commun.js (marquerTutoFait, marquerTuto2Fait).

const PartieGuidee = (() => {
  const $ = (s) => document.querySelector(s);
  let G = null, inf = null, med = null, progBot = null, attenteBot = null, lecon = null, N = 1;
  const DERNIER_TOUR = { 1: 2, 2: 3 };   // la partie s'arrête après ce tour

  // Met ces capacités sur le dessus de la pioche, dans cet ordre (la première est piochée en premier)
  function ordonner(p, ids) {
    const dessus = [];
    for (const id of ids) { const i = p.deck.findIndex(k => k.cap.id === id); if (i >= 0) dessus.push(p.deck.splice(i, 1)[0]); }
    p.deck.push(...dessus.reverse());
  }
  const posDe = (c) => c && c.zone === 'active' ? G.players[0].active.indexOf(c) : -1;
  const capDe = (k) => G.players[0].hand.find(x => x.cap.id === k);

  // ---------- Le bot : à certains tours, il vise exprès certaines créatures ----------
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
    const cibles = N === 1 ? { 0: [0, 1] } : { 1: [0, 0] };   // tour (0 = premier) → [cible du bot 1, cible du bot 2]
    const c = cibles[g.turn]; if (!c) return auto;
    const a = viser(0, c[0], null); const b = viser(1, c[1], a);
    return [a || auto[0], b || auto[1]];
  }

  // ---------- Fenêtre entre deux tours ----------
  function fenetre(titre, html, bouton) {
    return new Promise(res => {
      const v = document.createElement('div'); v.className = 'voile tuto-voile';
      v.innerHTML = `<div class="boite tuto-boite"><small>Partie guidée ${N}</small><h2>${titre}</h2><div class="tuto-texte">${html}</div><div class="choix"><button class="btn plein">${bouton || 'Continuer'}</button></div></div>`;
      document.body.appendChild(v);
      v.querySelector('button').onclick = () => { v.remove(); res(); };
    });
  }

  // ---------- Les leçons ----------
  // etapes : { txt, ok(plan), cle (pièce à faire briller), slot (emplacement à faire briller), refus }
  const pose = (pl, id, sens) => pl && pl.action.type === 'pose' && pl.action.card.cap.id === id && (!sens || pl.action.target === sens);
  const ordre = (pl, cote) => pl && pl.action.type === 'order' && pl.action.side === cote;
  const pret = (txt = 'Clique sur <b>Prêt</b>.') => ({ txt, pret: true });

  const LECONS = {
    1: (t, pI, pM) => {
      if (t === 1) {
        const crosse = capDe('crosse'), salve = capDe('salve');
        if (!crosse || !salve) return null;
        return { titre: 'Tour 1 · Poser et viser', etapes: [
          { txt: `Glisse <b>Coup de crosse</b> sur l'emplacement sous <b>Infanterie</b>, ta créature de gauche.`, ok: (p) => pose(p[pI], 'crosse'), cle: 'k' + crosse.uid, slot: pI, refus: 'Pose Coup de crosse sous Infanterie.' },
          { txt: `Glisse <b>Salve</b> sous <b>Medic</b> et vise <b>en biais</b> : lâche-la côté intérieur, ou touche la flèche ⟳ de la carte posée.`, ok: (p) => pose(p[pM], 'salve', 'biais'), cle: 'k' + salve.uid, slot: pM, refus: 'Pose Salve sous Medic, en biais (flèche ⟳ pour tourner la carte).' },
          pret('Tes deux attaques visent Libellule. Clique sur <b>Prêt</b>.'),
        ], astuce: 'Survole ou touche une carte pour lire ses dégâts et sa Vitesse.' };
      }
      if (t === 2) {
        const obus = capDe('obus'), rafale = capDe('rafale');
        if (!obus || !rafale) return null;
        return { titre: 'Tour 2 · Gauche, droite et Vitesse', etapes: [
          { txt: `Chaque créature a deux places : ◀ gauche et ▶ droite. Glisse <b>Obus perforant</b> ▶ sous <b>Infanterie</b> : 3 dégâts, mais −3 de Vitesse, elle agira tard.`, ok: (p) => pose(p[pI], 'obus'), cle: 'k' + obus.uid, slot: pI, refus: 'Pose Obus perforant sous Infanterie.' },
          { txt: `Glisse <b>Rafale</b> ◀ sous <b>Medic</b> : 1 seul dégât, mais +2 de Vitesse, elle frappe la première.`, ok: (p) => pose(p[pM], 'rafale'), cle: 'k' + rafale.uid, slot: pM, refus: 'Pose Rafale sous Medic.' },
          pret('Regarde l\'ordre d\'action à la révélation. Clique sur <b>Prêt</b>.'),
        ], astuce: 'Initiative = Vitesse de la créature + bonus de la capacité. La plus haute agit en premier.' };
      }
      return null;
    },
    2: (t, pI, pM) => {
      if (t === 1) return { titre: 'Tour 1 · L\'Ordre', etapes: [
        { txt: `Pose l'Ordre <b>« créature ${pI + 1} · gauche »</b> sur <b>Infanterie</b> : elle réutilise Coup de crosse, déjà posée à sa gauche, sans dépenser de capacité.`, ok: (p) => ordre(p[pI], 'G'), cle: `ob0ordre_${pI + 1}G`, slot: pI, refus: 'Pose l\'Ordre de gauche sur Infanterie.' },
        { txt: `Pour <b>Medic</b>, pose l'Ordre <b>« créature ${pM + 1} · droite »</b> : elle réutilise Salve.`, ok: (p) => ordre(p[pM], 'D'), cle: `ob0ordre_${pM + 1}D`, slot: pM, refus: 'Pose l\'Ordre de droite sur Medic.' },
        pret(),
      ], astuce: 'Un Ordre vise comme la capacité a été posée : en face ou en biais. Il revient en main après le tour.' };
      if (t === 2) return { titre: 'Tour 2 · La Garde', etapes: [
        { txt: `Le bot va viser <b>Infanterie</b> avec ses deux créatures. Pose une <b>Garde</b> sur elle : elle ne subit rien ce tour, mais n'agit pas.`, ok: (p) => p[pI] && p[pI].action.type === 'garde', cle: 'ob0garde', slot: pI, refus: 'Pose une Garde sur Infanterie.' },
        { txt: `Pour <b>Medic</b>, pose l'Ordre <b>« créature ${pM + 1} · gauche »</b> : Rafale, rapide.`, ok: (p) => ordre(p[pM], 'G'), cle: `ob0ordre_${pM + 1}G`, slot: pM, refus: 'Pose l\'Ordre de gauche sur Medic.' },
        pret(),
      ], astuce: 'Tu as 2 Gardes, mais jamais deux tours de suite sur la même créature. Bonus : Medic rend 1 PV à sa voisine sous Garde.' };
      if (t === 3) return { titre: 'Tour 3 · Le Changement', etapes: [
        { txt: `Pose le <b>Changement</b> sur <b>Infanterie</b> : elle part à l'abri en Zone safe, avec ses dégâts. Tu choisiras sa remplaçante à la révélation.`, ok: (p) => p[pI] && p[pI].action.type === 'switch', cle: 'ob0changement', slot: pI, refus: 'Pose le Changement sur Infanterie.' },
        { txt: `Pour <b>Medic</b>, pose la carte de ton choix.`, ok: (p) => !!p[pM], slot: pM, refus: 'Pose une carte pour Medic.' },
        pret(),
      ], astuce: 'La remplaçante n\'agit pas ce tour-ci. Un seul Changement par tour.' };
      return null;
    },
  };
  function leconDuTour(t) {
    const pI = posDe(inf), pM = posDe(med);
    if (pI < 0 || pM < 0) return null;
    return LECONS[N](t, pI, pM);
  }

  const INTROS = {
    1: {
      1: ['Bienvenue', `<p>Un duel <b>2 créatures contre 2</b>. À chaque tour, tu poses en secret une carte pour chacune de tes créatures, le bot aussi.</p><p>Puis tout se révèle et se résout dans l'ordre d'<b>Initiative</b>. On gagne en mettant KO toutes les créatures adverses.</p>`, 'C\'est parti'],
      2: ['Bien joué', `<p>Les capacités posées <b>restent sous la créature</b> : l'adversaire voit ce qu'elle peut faire, pas ce qu'elle va faire.</p><p>Ce tour : les deux places sous une créature, et la <b>Vitesse</b>.</p>`],
    },
    2: {
      1: ['Les cartes de base', `<p>En plus de tes capacités, tu as toujours <b>7 cartes de base</b> en main : <b>4 Ordres</b>, <b>2 Gardes</b> et <b>1 Changement</b>. Elles ne partent jamais à la défausse.</p><p>Tes créatures ont déjà deux capacités posées chacune. À toi de les utiliser.</p>`, 'C\'est parti'],
      2: ['Bien joué', `<p>L'Ordre fait rejouer une capacité posée, sans dépenser de carte.</p><p>Ce tour : se <b>protéger</b>.</p>`],
      3: ['Dernier outil', `<p>Une créature trop blessée peut quitter le terrain pour revenir plus tard : c'est le <b>Changement</b>.</p>`],
    },
  };
  // ---------- Partie guidée 0 : visite du plateau, sans jouer ----------
  const sel = {
    tapisMoi: () => ['#tapis .moitie.moi'],
    mesCre: () => G.players[0].active.filter(Boolean).map(c => `.piece[data-key="c${c.uid}"]`),
    uneCre: () => [`.piece[data-key="c${G.players[0].active[0].uid}"]`],
    reserve: () => G.players[0].creatures.filter(c => c.zone === 'hand').map(c => `.piece[data-key="c${c.uid}"]`),
    places: () => ['.emplacement.capa:not(.haut)'],
    slots: () => ['.emplacement[data-slot]'],
    main: () => G.players[0].hand.map(k => `.piece[data-key="k${k.uid}"]`),
    base: () => ['.piece[data-key^="ob0"]'],
    zones: () => ['.emplacement.zone-safe:not(.haut)', '.emplacement.pioche:not(.haut)', '.emplacement.defausse:not(.haut)'],
    pret: () => ['#pret'],
    adv: () => ['#plaque-adv', ...G.players[1].active.filter(Boolean).map(c => `.piece[data-key="c${c.uid}"]`)],
  };
  const VISITE = [
    { titre: 'Bienvenue', txt: `<p>JDC est un duel de cartes : <b>2 créatures contre 2</b>. Voici le plateau en une minute, sans rien jouer.</p>` },
    { titre: 'Le terrain', cible: 'tapisMoi', txt: `<p>En bas, <b>ta moitié</b> du tapis. En haut, celle de ton adversaire : la même, à l'envers.</p>` },
    { titre: 'Tes créatures', cible: 'mesCre', txt: `<p>Deux créatures se battent sur le terrain. Leurs <b>PV</b> sont sous la carte : à 0, elle est KO.</p>` },
    { titre: 'Une créature', cible: 'uneCre', txt: `<p>Chaque créature a des <b>PV</b>, une <b>Vitesse</b>, une famille et un <b>Attribut</b>, un pouvoir permanent. Touche ou survole une carte pour la lire en grand.</p>` },
    { titre: 'Les remplaçantes', cible: 'reserve', txt: `<p>Tes <b>2 autres créatures</b> attendent en main. Elles remplacent une créature KO ou qui se met à l'abri.</p>` },
    { titre: 'Les places', cible: 'places', txt: `<p>Sous chaque créature, deux places : <b>◀ gauche</b> et <b>▶ droite</b>. Une capacité posée y reste et peut resservir.</p>` },
    { titre: 'La carte du tour', cible: 'slots', txt: `<p>À chaque tour, tu poses ici <b>une carte par créature</b>, en secret. L'adversaire fait pareil.</p>` },
    { titre: 'Tes capacités', cible: 'main', txt: `<p>Les <b>capacités</b> : des dégâts, un bonus de Vitesse et un côté (◀ ou ▶). Ton deck en compte 20, tu en pioches une à chaque tour.</p>` },
    { titre: 'Les cartes de base', cible: 'base', txt: `<p>Toujours en main : <b>4 Ordres</b> (rejouer une capacité posée), <b>2 Gardes</b> (se protéger) et <b>1 Changement</b> (mettre une créature à l'abri).</p>` },
    { titre: 'Zone safe, pioche, défausse', cible: 'zones', txt: `<p>La <b>Zone safe</b> abrite les créatures retirées du combat. À côté, ta <b>pioche</b> et ta <b>défausse</b>.</p>` },
    { titre: 'Un tour', cible: 'pret', txt: `<p>Tu poses tes cartes, puis <b>Prêt</b>. Tout se révèle, et l'<b>Initiative</b> décide qui agit en premier : Vitesse de la créature + bonus de la capacité.</p>` },
    { titre: 'L\'objectif', cible: 'adv', txt: `<p>Mets <b>KO les 4 créatures</b> de ton adversaire. S'il n'en a plus, tu as gagné.</p>` },
  ];
  function visite() {
    document.getElementById('scene').classList.add('visite');
    let b = $('#tuto-bulle');
    if (!b) { b = document.createElement('div'); b.id = 'tuto-bulle'; $('#scene').appendChild(b); }
    b.classList.add('visite');
    const montrer = (i) => {
      document.querySelectorAll('.tuto-cible').forEach(e => e.classList.remove('tuto-cible'));
      if (i >= VISITE.length) return fin();
      const e = VISITE[i];
      if (e.cible) sel[e.cible]().forEach(q => document.querySelectorAll(q).forEach(x => x.classList.add('tuto-cible')));
      b.innerHTML = `<div class="tuto-tete"><small>Les règles · ${i + 1}/${VISITE.length}</small><a href="defis.html">Quitter</a></div>
        <h3>${e.titre}</h3><div class="tuto-texte">${e.txt}</div>
        <div class="visite-nav">${i ? '<button class="btn" id="v-prec">←</button>' : ''}<button class="btn plein" id="v-suiv">${i === VISITE.length - 1 ? 'Terminer' : 'Suivant'}</button></div>`;
      b.classList.add('on');
      b.querySelector('#v-suiv').onclick = () => { Effets.son.pose(); montrer(i + 1); };
      if (i) b.querySelector('#v-prec').onclick = () => montrer(i - 1);
    };
    const fin = () => {
      b.classList.remove('on');
      localStorage.setItem('jdc_tuto0_fini', '1');
      const v = document.createElement('div'); v.className = 'voile tuto-voile';
      v.innerHTML = `<div class="boite tuto-boite"><small>Les règles</small><h2>C'est tout !</h2><div class="tuto-texte"><p>Tu connais le terrain, les cartes et l'objectif. Passe à la pratique avec la partie guidée 1.</p></div>
        <div class="choix"><a class="btn plein" href="partie.html?tuto">Partie guidée 1</a><a class="btn" href="defis.html">Retour aux Défis</a></div></div>`;
      document.body.appendChild(v);
    };
    montrer(0);
  }

  async function avantTour(g) {
    if (N === 0) { Plateau.maj(); setTimeout(visite, 500); return new Promise(() => {}); }   // pas de partie : on reste sur le plateau
    const t = g.turn + 1, i = INTROS[N][t];
    if (i) await fenetre(...i);
    lecon = leconDuTour(t);
  }
  // Objectifs atteints : la partie s'arrête là
  async function apresResolution(g) {
    if (g.over || g.turn < DERNIER_TOUR[N]) return;
    g.over = true; g.winner = 0;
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
      if (!fait && courante < 0) courante = i;
      return `<li class="${fait ? 'fait' : ''} ${courante === i ? 'courante' : ''}"><i></i><span>${e.txt}</span></li>`;
    });
    b.innerHTML = `<div class="tuto-tete"><small>Partie guidée ${N} · tour ${G.turn + 1}/${DERNIER_TOUR[N]}</small><a href="defis.html" title="Quitter la partie guidée">Quitter</a></div>
      <h3>${lecon.titre}</h3><ol>${lignes.join('')}</ol>${lecon.astuce ? `<p class="tuto-astuce">${lecon.astuce}</p>` : ''}`;
    b.classList.add('on');
    if (phase !== 'programmation' || courante < 0) return;
    const e = lecon.etapes[courante];
    if (e.cle) { const d = document.querySelector(`.piece[data-key="${e.cle}"]`); if (d) d.classList.add('tuto-cible'); }
    if (e.slot !== undefined && !e.pret) { const s = document.querySelector(`.emplacement[data-slot="${e.slot}"]`); if (s) s.classList.add('tuto-cible'); }
    if (e.pret) $('#pret').classList.add('tuto-cible');
  }
  function verifier(plan) {
    if (!lecon) return null;
    const e = lecon.etapes.find(x => x.ok && !x.ok(plan));
    return e ? e.refus : null;
  }

  function lancer(n = 1) {
    N = n === 2 ? 2 : n === 0 ? 0 : 1;
    const moi = newPlayer('Toi', false, ['infanterie', 'medic', 'sentinelle', 'echo'], 'protocole');
    ordonner(moi, ['crosse', 'salve', 'rafale', 'obus', 'ecran', 'croise']);
    const bot = newPlayer('Bot', true, ['libellule', 'vercable', 'chrysalide', 'frelon'], 'essaim');
    ordonner(bot, ['plongeon', 'mandibules', 'piqure', 'dard', 'nuee', 'debord']);
    G = newGame(moi, bot);
    [inf, med] = moi.creatures;
    place(moi, inf, 0); place(moi, med, 1);
    place(bot, bot.creatures[0], 0); place(bot, bot.creatures[1], 1);
    if (N === 2) {
      // Partie guidée 2 : les capacités sont déjà posées, il ne reste que les cartes de base en main
      const poser = (c, id) => { const i = moi.hand.findIndex(k => k.cap.id === id); if (i < 0) return; const k = moi.hand.splice(i, 1)[0]; k.sens = 'face'; c.slots[k.cap.cote] = k; };
      poser(inf, 'crosse'); poser(inf, 'obus'); poser(med, 'salve'); poser(med, 'rafale');
    }
    const dejaFait = N === 0 ? true : N === 1 ? !!localStorage.getItem(CLE_TUTO) : !!localStorage.getItem(CLE_TUTO2);   // les gemmes ne se gagnent qu'une fois
    Plateau.demarrer(G, {
      avantTour, apresResolution,
      sansChrono: true,
      verifier,
      surMaj: bulle,
      preparerAdversaire: (g) => {
        progBot = null;
        attenteBot = new Promise(r => setTimeout(() => { progBot = programmeBot(g); Plateau.adversairePret(); r(progBot); }, 900 + Math.random() * 900));
      },
      envoyer: async (mien) => [mien, await attenteBot],
      choixAdversaire: async (pi, kind, options, msg, ctx) => botChoose(G, pi, kind, options, ctx),
      ouiNonAdversaire: async (pi, msg, ctx) => botYesNo(G, pi, ctx),
      messageFin: `Partie guidée ${N} terminée : objectifs atteints ! `,
      texteRejouer: 'Retour aux Défis',
      rejouer: () => location.href = 'defis.html',
      apresFin: (boite) => {
        lecon = null; bulle([null, null], 'fin');
        const ch = boite.querySelector('.choix');
        boite.querySelector('p').insertAdjacentHTML('afterend', `<div class="tuto-gain">${dejaFait ? 'Récompense déjà reçue' : `<b><span class="gemme-ico"></span>+${GEMMES_TUTO} gemmes</b>`}<small></small></div>`);
        (N === 1 ? marquerTutoFait() : marquerTuto2Fait()).then(total => {
          const sm = boite.querySelector('.tuto-gain small'); if (!sm || dejaFait) return;
          sm.textContent = total != null ? `Tu as maintenant ${total} gemmes.` : 'Elles arrivent sur ton profil dès que tu as un pseudo.';
        });
        if (N === 1) {
          ch.insertAdjacentHTML('afterbegin', '<a class="btn plein" href="partie.html?tuto=2">Partie guidée 2 : les cartes de base</a>');
          ch.querySelector('#rejouer').classList.remove('plein');
        } else ch.insertAdjacentHTML('beforeend', '<a class="btn" href="index.html">Jouer une vraie partie</a>');
      },
    });
  }

  return { lancer };
})();
