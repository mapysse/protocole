// ===== Synchro : passer de l'état Supabase à une partie du moteur, et inversement =====
// Pas de réseau ici : que des fonctions de calcul (testables sans navigateur).
//
// Principe : les deux écrans calculent le même tour avec les mêmes règles.
//  - joueur 0 = joueur1 de la partie, joueur 1 = joueur2, sur les deux écrans ;
//  - ce que l'on ne voit pas (main adverse, pioches, créatures adverses encore en main)
//    est remplacé par des cartes « ? » ;
//  - le hasard du tour vient d'une graine commune (partie + tour).

const Synchro = (() => {
  const CAP_CACHEE = { id: '?', nom: 'une carte', cote: 'G', dmg: 0, init: 0, cachee: true };
  const cre_cachee = (type) => ({ id: '?', nom: 'Créature cachée', type, pv: 1, vit: 0, cachee: true });

  let compteur = 0;   // numéros des cartes cachées (n'ont pas besoin d'être les mêmes sur les deux écrans)
  const uidCache = () => 900000 + (compteur++);
  const cachee = (pi) => ({ uid: uidCache(), cap: CAP_CACHEE, owner: pi });

  // Numéro commun d'une capacité posée : le même sur les deux écrans
  const uidPose = (tour, pi, pos) => 100000 + tour * 10 + pi * 2 + pos;

  // Hasard commun (mulberry32 sur une graine texte)
  function alea(graine) {
    let h = 1779033703;
    for (const ch of String(graine)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // ---------- Carte <-> JSON ----------
  const SANS = { cap: 1, def: 1, slots: 1 };
  function carteVersJson(k) {
    const o = { id: k.cap.id };
    for (const [c, v] of Object.entries(k)) if (!SANS[c]) o[c] = v;
    return o;
  }
  function carteDepuisJson(o) {
    const k = { ...o, cap: CAP[o.id] || CAP_CACHEE }; delete k.id;
    return k;
  }

  // ---------- État complet masqué (ce que les deux joueurs ont le droit de voir) ----------
  function masquer(g) {
    return {
      turn: g.turn, token: g.token, winner: g.winner, over: g.over,
      stats: JSON.parse(JSON.stringify(g.stats || {})),
      players: g.players.map(p => ({
        type: p.type,
        active: p.active.map(c => c ? c.uid : null),
        gardesLast: [...p.gardesLast],
        creatures: p.creatures.map(c => {
          const o = { id: c.zone === 'hand' ? '?' : c.def.id };
          for (const [k, v] of Object.entries(c)) if (!SANS[k]) o[k] = v;
          o.slots = { G: c.slots.G ? carteVersJson(c.slots.G) : null, D: c.slots.D ? carteVersJson(c.slots.D) : null };
          return o;
        }),
        main: p.hand.length,
        pioche: p.deck.length,
        cimetiere: p.grave.map(carteVersJson),
      })),
    };
  }

  // ---------- Construire la partie au début d'un tour ----------
  // partie : ligne « parties » (etat, tour, type1, type2) ; mienne : ligne « mains » du joueur ;
  // moi : 0 ou 1 ; noms : [pseudo joueur1, pseudo joueur2] ; avant : la partie du tour d'avant (pour garder les numéros des cartes)
  function construire(partie, mienne, moi, noms, avant) {
    const e = partie.etat || {};
    let g;
    if (e.snap) g = depuisSnap(e.snap, noms);
    else g = initiale(partie, noms);
    g.turn = partie.tour - 1;     // resolveTurn ajoute 1
    g.log = [];
    g.alea = alea(partie.id + ':' + partie.tour);

    // Ma main : les vraies cartes (on garde les numéros déjà connus)
    const p = g.players[moi];
    const libres = avant ? avant.players[moi].hand.filter(k => k.cap.id !== '?') : [];
    p.hand = (mienne.cartes || []).map(id => {
      const i = libres.findIndex(k => k.cap.id === id);
      if (i >= 0) return { ...libres.splice(i, 1)[0], cap: CAP[id], owner: moi };
      return { uid: 500000 + partie.tour * 100 + (compteur++ % 100), cap: CAP[id], owner: moi };
    });
    // Mes créatures encore en main : on remplit les « ? »
    const reste = [...(mienne.creatures || [])];
    const avantCre = avant ? new Map(avant.players[moi].creatures.map(c => [c.uid, c.def.id])) : new Map();
    const cachees = p.creatures.filter(c => c.def.id === '?');
    for (const c of cachees) { const id = avantCre.get(c.uid); const i = reste.indexOf(id); if (id && id !== '?' && i >= 0) { c.def = CRE[id]; reste.splice(i, 1); } }
    for (const c of cachees) if (c.def.id === '?') c.def = CRE[reste.shift()] || c.def;
    return g;
  }

  function depuisSnap(s, noms) {
    const g = { players: [], turn: s.turn, token: s.token, winner: s.winner, over: s.over, log: [], stats: JSON.parse(JSON.stringify(s.stats || {})) };
    s.players.forEach((sp, pi) => {
      const creatures = sp.creatures.map(o => {
        const c = { ...o, def: o.id === '?' ? cre_cachee(sp.type) : CRE[o.id], slots: { G: o.slots.G ? carteDepuisJson(o.slots.G) : null, D: o.slots.D ? carteDepuisJson(o.slots.D) : null } };
        delete c.id; return c;
      });
      g.players.push({
        name: noms[pi], isBot: false, type: sp.type, creatures,
        active: sp.active.map(u => u === null ? null : creatures.find(c => c.uid === u)),
        hand: Array.from({ length: sp.main }, () => cachee(pi)),
        deck: Array.from({ length: sp.pioche }, () => cachee(pi)),
        grave: sp.cimetiere.map(carteDepuisJson),
        gardesLast: [...sp.gardesLast], fresh: [],
      });
    });
    return g;
  }

  // Premier tour : on part de ce que choisir_equipe a rangé dans etat.j1 / etat.j2
  function initiale(partie, noms) {
    const e = partie.etat;
    const g = { players: [], turn: 0, token: alea(partie.id + ':jeton')() < 0.5 ? 0 : 1, winner: null, over: false, log: [], stats: { dmgBy: {}, capUse: {}, capDmg: {} } };
    [e.j1, e.j2].forEach((j, pi) => {
      const type = pi ? partie.type2 : partie.type1;
      const creatures = j.terrain.map((t, i) => ({ uid: (pi + 1) * 10 + i, def: CRE[t.creature], dmg: t.degats || 0, slots: { G: null, D: null }, zone: 'active' }));
      for (let i = 0; i < j.creatures_main_nb; i++) creatures.push({ uid: (pi + 1) * 10 + 2 + i, def: cre_cachee(type), dmg: 0, slots: { G: null, D: null }, zone: 'hand' });
      g.players.push({
        name: noms[pi], isBot: false, type, creatures,
        active: [creatures[0], creatures[1]],
        hand: Array.from({ length: j.main_nb }, () => cachee(pi)),
        deck: Array.from({ length: j.pioche_nb }, () => cachee(pi)),
        grave: [], gardesLast: [], fresh: [],
      });
    });
    return g;
  }

  // ---------- Actions <-> lignes « programmations » ----------
  function actionVersJson(a) {
    if (!a || a.type === 'pass') return { carte: 'rien' };
    if (a.type === 'order') return { carte: 'ordre', cote: a.side, cible: a.target };
    if (a.type === 'garde') return { carte: 'garde' };
    if (a.type === 'switch') return { carte: 'changement' };
    return { carte: a.card.cap.id, cible: a.target };
  }
  function actionDepuisJson(g, pi, pos, j, tour) {
    const c = g.players[pi].active[pos];
    if (!c) return null;
    const carte = (j && j.carte) || 'rien';
    if (carte === 'rien') return { type: 'pass' };
    if (carte === 'ordre') return { type: 'order', side: j.cote, target: (c.slots[j.cote] && c.slots[j.cote].sens) || j.cible || 'face' };
    if (carte === 'garde') return { type: 'garde' };
    if (carte === 'changement') return { type: 'switch' };
    return { type: 'pose', card: { uid: uidPose(tour, pi, pos), cap: CAP[carte], owner: pi }, target: j.cible || 'face' };
  }

  // Programmes des deux joueurs pour le tour.
  // mien : mon programme (objets du moteur, ou null après un rechargement) ; lignes : [json joueur 0, json joueur 1]
  function programmes(g, moi, mien, lignes, tour) {
    const progs = [0, 1].map(pi => [0, 1].map(pos => actionDepuisJson(g, pi, pos, lignes[pi][pos], tour)));
    // Mes capacités posées : on garde mes propres objets (le moteur les retire de ma main) avec leur numéro commun
    if (mien) [0, 1].forEach(pos => {
      const a = mien[pos], b = progs[moi][pos];
      if (a && a.type === 'pose' && b && b.type === 'pose' && a.card.cap.id === b.card.cap.id) { a.card.uid = b.card.uid; b.card = a.card; }
    });
    // Capacités posées par l'adversaire : elles sortent de sa main (une carte cachée en moins)
    const adv = 1 - moi, pa = g.players[adv];
    progs[adv].forEach(a => { if (a && a.type === 'pose') { const i = pa.hand.findIndex(k => k.cap.id === '?'); if (i >= 0) pa.hand.splice(i, 1); } });
    return progs;
  }

  // ---------- Bilan de mon tour (pour le serveur) ----------
  function photo(g, moi, progs) {
    const p = g.players[moi];
    const posees = new Set(progs[moi].filter(a => a && a.type === 'pose').map(a => a.card.uid));
    p.aPiocher = 0;
    return { main: new Set(p.hand.filter(k => !posees.has(k.uid)).map(k => k.uid)), enMain: p.creatures.filter(c => c.zone === 'hand').map(c => c.uid) };
  }
  function bilan(g, moi, avant) {
    const p = g.players[moi];
    return {
      rendues: p.hand.filter(k => k.cap.id !== '?' && !avant.main.has(k.uid)).map(k => k.cap.id),
      sorties: p.creatures.filter(c => avant.enMain.includes(c.uid) && c.zone !== 'hand').map(c => c.def.id),
      pioches: p.aPiocher || 0,
    };
  }

  return { CAP_CACHEE, alea, uidPose, masquer, construire, actionVersJson, actionDepuisJson, programmes, photo, bilan };
})();

if (typeof module !== 'undefined') module.exports = { Synchro };
