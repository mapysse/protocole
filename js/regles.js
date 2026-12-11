// ===== Moteur de règles (repris tel quel de playtest.html) =====
// Dépend de js/cartes.js. Aucune interface ici : le plateau l'appelle via resolveTurn(g, programmes, io).
const CREATURES = Object.values(TYPES).flatMap(T => T.creatures);
const CAPS = Object.values(TYPES).flatMap(T => T.caps);
const CAP = Object.fromEntries(CAPS.map(c => [c.id, c]));
const CRE = Object.fromEntries(CREATURES.map(c => [c.id, c]));
const deckList = (t) => TYPES[t].caps.map(c => c.id).concat(TYPES[t].doublons);
const NO_TARGET = ['interception', 'ecran', 'ponte', 'pheromone', 'nuage', 'sonar', 'transfusion', 'spores', 'contrevent', 'boussole', 'bricabrac'];
// Colporteur (toujours) et Roulotte (quand elle est KO) : leurs capacités reviennent en main au lieu d'aller au cimetière
function dropCap(g, c, k, p) {
  if (c && !isLock(k) && (k.owner === undefined || g.players[k.owner] === p) && (c.def.id === 'colporteur' || (c.def.id === 'roulotte' && c.zone === 'dead'))) { p.hand.push(k); TR(g, c, c.def.id, 'attribut', `${k.cap.nom} revient en main`); if (g.tour && g.tour.L) g.tour.L(`    ${c.def.nom} : ${k.cap.nom} revient en main.`); return; }
  toGrave(g, k, p);
}
const capWorth = (cap) => 2 * cap.dmg + cap.init + (cap.discard ? 2 : 0);
// Changer de place : les deux créatures actives de pi échangent leurs emplacements ; leurs capacités gardent leur sens
function swapPlaces(g, pi, L, why) {
  const p = g.players[pi], T = g.tour;
  const [a, b] = p.active;
  if (!a || !b) { L(`    ${why} : il faut deux créatures actives pour changer de place.`); return false; }
  p.active = [b, a];
  L(`    ${why} : ${a.def.nom} et ${b.def.nom} changent de place.`);
  if (T) {
    for (const e of (T.getPending ? T.getPending() : []).concat(T.current ? [T.current] : [])) {
      if (e.pi !== pi) continue;
      const np = p.active.indexOf(e.actor); if (np < 0) continue;
      const face = e.targetPos === e.pos; e.pos = np; e.targetPos = face ? np : other(np);
    }
    const ic = T.interception[pi]; if (ic) { const np = p.active.findIndex(x => x && x.uid === ic.uid); if (np >= 0) ic.pos = np; }
    T.moved = T.moved || {}; T.moved[a.uid] = T.moved[b.uid] = 1;
  }
  for (const [c, pos] of [[b, 0], [a, 1]]) if (c.def.id === 'pelerin') {
    const foe = g.players[other(pi)].active[pos];
    if (foe && foe.zone === 'active') { TR(g, c, 'pelerin', 'attribut', `−1 PV pour ${foe.def.nom}`); tick(g, other(pi), foe, 1, 'Pèlerin', T, L); }
  }
  return true;
}
// Activation visible d'un effet ou d'un attribut : le plateau la montre (zoom) avant d'appliquer la suite.
// N'attend rien et ne tire aucun hasard : sans effet sur la synchro en ligne.
function TR(g, c, carte, kind, quoi, apres) {
  const t = g && g.tour; if (!t || !t.trig || !c) return;
  t.trig.push({ uid: c.uid, carte, kind, quoi, apres: apres === undefined ? !!t.coupFait : apres, kuid: kind === 'effet' && t.kuid ? t.kuid : null });
}
// Effets à condition : on ne les montre que quand la condition est remplie
const EFFET_SI = ['croise', 'execution', 'debord', 'curee', 'venin', 'halte', 'pince', 'harpon', 'etau', 'ancre', 'flash', 'eclos', 'emprise', 'devorer', 'fievre', 'spores'];
const isLock = (k) => !!(k && k.cap.lock);
const carries = (c, id) => !!c && ['G', 'D'].some(s => c.slots[s] && c.slots[s].cap.lock && (!id || c.slots[s].cap.id === id));
function toGrave(g, k, fallback) { const o = k.owner !== undefined ? g.players[k.owner] : fallback; o.grave.push(k); }
const RULES = { mainDepart: 3, piocheParTour: 1, maxTours: 60 };

let UID = 1;
function shuffle(a, rnd = Math.random) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// Une créature n'équipe que des capacités de son Type, ou Neutres
const peutEquiper = (cap, def) => !cap || !def || cap.cachee || def.cachee || cap.type === 'neutre' || cap.type === def.type;
// Type « principal » d'une équipe (couleurs, dos des cartes cachées) : le plus présent parmi les créatures
function typePrincipal(creatureIds) {
  const n = {}; creatureIds.forEach(id => { const t = CRE[id].type; n[t] = (n[t] || 0) + 1; });
  return Object.keys(n).sort((a, b) => n[b] - n[a] || creatureIds.findIndex(i => CRE[i].type === a) - creatureIds.findIndex(i => CRE[i].type === b))[0];
}
function newPlayer(name, isBot, creatureIds, type, pioche) {
  type = type || typePrincipal(creatureIds);
  return {
    name, isBot,
    creatures: creatureIds.map(id => ({ uid: UID++, def: CRE[id], dmg: 0, slots: { G: null, D: null }, zone: 'hand' })),
    active: [null, null],
    type, deck: shuffle((pioche || deckList(type)).map(id => ({ uid: UID++, cap: CAP[id] }))),
    hand: [], grave: [],
    gardesLast: [], // uids gardés au tour précédent
  };
}

function newGame(p0, p1) {
  const g = { players: [p0, p1], turn: 0, token: Math.random() < 0.5 ? 0 : 1, log: [], winner: null, over: false, stats: { dmgBy: {}, capUse: {}, capDmg: {} } };
  g.players.forEach((p, pi) => p.deck.forEach(k => k.owner = pi));
  for (const p of g.players) for (let i = 0; i < RULES.mainDepart; i++) draw(p);
  turnDraw(g);
  return g;
}
function draw(p) { if (p.deck.length) { const k = p.deck.pop(); p.hand.push(k); return k; } return null; }
// Pioche du début de tour (tour 1 compris)
function turnDraw(g) {
  for (const p of g.players) {
    p.fresh = [];
    for (let i = 0; i < RULES.piocheParTour; i++) { const k = draw(p); if (k) p.fresh.push(k.uid); }
  }
  const me = g.players[0];
  g.log.push(`Début du tour ${g.turn + 1} : chaque joueur pioche ${RULES.piocheParTour} capacité` + (me.fresh.length ? ` (${me.name} : ${me.fresh.map(u => me.hand.find(k => k.uid === u).cap.nom).join(', ')}).` : ` (${me.name} : pioche vide).`));
}
const other = i => 1 - i;
function remaining(c) { return c.def.pv - c.dmg; }
function reserve(p) { return p.creatures.filter(c => c.zone === 'hand' || c.zone === 'safe'); }
function alive(p) { return p.creatures.filter(c => c.zone !== 'dead'); }
function safeCount(p) { return p.creatures.filter(c => c.zone === 'safe').length; }
function place(p, c, pos) { c.zone = 'active'; p.active[pos] = c; }
// Entrée en cours de partie (remplacement après KO, Repli tactique, Switch)
function arrive(p, c, L, g) {
  if (c.def.id === 'vercable' && p.grave.length) { const k = p.grave[p.grave.length - 1]; TR(g, c, 'vercable', 'attribut', `reprend ${k.cap.nom}`); p.grave.pop(); p.hand.push(k); L(`    Ver-câble : ${p.name} reprend ${k.cap.nom} de son cimetière.`); }
}
function isLast(p, c) { return alive(p).length === 1 && alive(p)[0] === c; }

// ----- options de programmation -----
function gardesDispo(p) { return 2 - p.gardesLast.length; }
function legalActions(g, pi, pos, already) {
  // already: actions déjà programmées pour l'autre emplacement (pour Switch unique et nb de Gardes)
  const p = g.players[pi], c = p.active[pos];
  if (!c) return [];
  const acts = [];
  for (const side of ['G', 'D']) if (c.slots[side]) acts.push({ type: 'order', side, target: c.slots[side].sens || 'face' }); // sens verrouillé à la pose
  const usedInHand = already && already.type === 'pose' ? already.card.uid : null;
  for (const card of p.hand) if (card.uid !== usedInHand && peutEquiper(card.cap, c.def) && !isLock(c.slots[card.cap.cote]) && !(card.cap.id === 'spores' && c.def.id === 'lamproie')) for (const t of (NO_TARGET.includes(card.cap.id) ? ['face'] : ['face', 'biais'])) acts.push({ type: 'pose', card, target: t });
  const gUsed = already && already.type === 'garde' ? 1 : 0;
  if (gardesDispo(p) - gUsed > 0 && !p.gardesLast.includes(c.uid)) acts.push({ type: 'garde' });
  const swUsed = already && already.type === 'switch';
  if (!swUsed && reserve(p).length > 0) {
    // il faut de la place en Zone safe, ou une remplaçante qui en sort
    if (safeCount(p) < 2 || p.creatures.some(x => x.zone === 'safe')) acts.push({ type: 'switch' });
  }
  acts.push({ type: 'pass' });
  return acts;
}

// ----- Initiative -----
function capOf(p, act) { return act.type === 'pose' ? act.card.cap : p.active[act.pos].slots[act.side]?.cap; }

async function resolveTurn(g, programs, io) {
  // programs[pi][pos] = action
  const L = (s) => { g.log.push(s); io.log && io.log(s); if (tour) tour.buf.push(s); };
  let tour = null;
  const S = async (ev) => { if (io.step) { ev.text = tour.buf.join('\n'); ev.guarded = [...tour.guarded]; ev.reveal = tour.reveal; ev.done = Object.keys(tour.acted).map(Number); ev.trig = tour.trig; await io.step(ev); } tour.buf = []; tour.trig = []; tour.coupFait = false; };
  g.turn++;
  tour = { trig: [], coupFait: false, emprise: {}, buf: [], reveal: [[null, null], [null, null]], kos: [], flips: {}, touched: [new Set(), new Set()], initMod: {}, interception: [null, null], ecran: {}, guarded: new Set(), acted: {}, koTurn: [false, false], paralyzed: {}, splash: {}, ancre: {}, flash: {}, sonar: {}, plan: [[null, null], [null, null]] };
  g.tour = tour;
  L(`— Tour ${g.turn} —`);

  // Révélation : description
  for (let pi = 0; pi < 2; pi++) {
    const p = g.players[pi];
    for (let pos = 0; pos < 2; pos++) {
      const a = programs[pi][pos], c = p.active[pos];
      if (!c || !a) continue;
      a.pos = pos; a.actor = c;
      tour.reveal[pi][pos] = describe(p, a);
      L(`${p.name} · ${c.def.nom} : ${describe(p, a)}`);
    }
  }
  // Les Gardes du tour précédent reviennent
  for (const p of g.players) p.gardesLast = [];

  // Pose des nouvelles capacités
  for (let pi = 0; pi < 2; pi++) {
    const p = g.players[pi];
    for (let pos = 0; pos < 2; pos++) {
      const a = programs[pi][pos]; if (!a || a.type !== 'pose') continue;
      const c = p.active[pos]; const side = a.card.cap.cote;
      p.hand = p.hand.filter(x => x.uid !== a.card.uid);
      if (isLock(c.slots[side]) || (!a.card.cap.cachee && !peutEquiper(a.card.cap, c.def))) { p.hand.push(a.card); a.type = 'pass'; continue; }
      if (c.slots[side]) dropCap(g, c, c.slots[side], p);
      c.slots[side] = a.card; a.side = side; a.card.sens = a.target || 'face'; // le sens choisi à la pose est verrouillé
    }
  }
  // Les ordres utilisent le sens verrouillé de la capacité posée
  for (let pi = 0; pi < 2; pi++) for (let pos = 0; pos < 2; pos++) { const a = programs[pi][pos], c = g.players[pi].active[pos]; if (a && a.type === 'order' && c && c.slots[a.side]) a.target = c.slots[a.side].sens || 'face'; }
  await S({ type: 'reveal' });
  // 1. Switch
  for (let pi = 0; pi < 2; pi++) {
    const p = g.players[pi];
    for (let pos = 0; pos < 2; pos++) {
      const a = programs[pi][pos]; if (!a || a.type !== 'switch') continue;
      const c = p.active[pos]; if (!c) continue;
      // Pince adverse visant cet emplacement : elle frappe avant la sortie, +1 dégât
      for (let op = 0, oi = other(pi); op < 2 && !g.over; op++) {
        const b = programs[oi][op], q = g.players[oi];
        if (!b || (b.type !== 'order' && b.type !== 'pose') || b.pinceDone) continue;
        const ac = q.active[op]; if (!ac || ac !== b.actor) continue;
        const card = ac.slots[b.side]; if (!card || card.cap.id !== 'pince') continue;
        const tp = b.target === 'face' ? op : other(op);
        if (tp !== pos || p.active[pos] !== c) continue;
        b.pinceDone = true;
        const e = { pi: oi, pos: op, actor: ac, card, cap: card.cap, targetPos: tp, avantSwitch: true };
        tour.target = null; tour.kos = []; tour.dmg = null;
        await act(g, e, tour, io, L, 'Switch');
        tour.acted[ac.uid] = e;
        await S({ type: 'act', actor: ac.uid, target: tour.target, dmg: tour.dmg, kos: tour.kos });
        checkWin(g, L);
      }
      if (g.over || p.active[pos] !== c) continue;
      await retreat(g, pi, pos, io, L, 'Switch');
      await S({ type: 'switch' });
    }
  }
  // 2. Gardes
  for (let pi = 0; pi < 2; pi++) {
    const p = g.players[pi];
    for (let pos = 0; pos < 2; pos++) {
      const a = programs[pi][pos]; if (!a || a.type !== 'garde') continue;
      const c = p.active[pos]; if (!c || c !== a.actor) continue;
      tour.guarded.add(c.uid); p.gardesLast.push(c.uid);
      const mate = p.active[other(pos)];
      if (mate && mate.def.id === 'medic' && c.dmg > 0) { TR(g, mate, 'medic', 'attribut', `+1 PV pour ${c.def.nom}`); c.dmg--; L(`  Medic retire 1 jeton à ${c.def.nom}.`); }
      const ech = g.players[other(pi)].active.find(x => x && x.def.id === 'echassier');
      if (ech && c.zone === 'active') {
        TR(g, ech, 'echassier', 'attribut', `${c.def.nom} perd 1 PV, une capacité part au cimetière`);
        tick(g, pi, c, 1, 'Échassier', tour, L);
        const opts = ['G', 'D'].filter(s => ech.slots[s] && !isLock(ech.slots[s])).map(s => ech.slots[s]);
        if (opts.length) {
          const k = opts.length === 1 ? opts[0] : await io.choose(other(pi), 'capacite', opts, 'Échassier : quelle capacité part au cimetière ?', { lose: true });
          const s = ['G', 'D'].find(x => ech.slots[x] === k); ech.slots[s] = null; toGrave(g, k, g.players[other(pi)]);
          L(`    Échassier : ${k.cap.nom} part au cimetière.`);
        }
        checkWin(g, L);
      }
    }
  }
  if (tour.guarded.size) await S({ type: 'garde' });
  // 3. Capacités
  let pending = [];
  tour.getPending = () => pending;
  for (let pi = 0; pi < 2; pi++) for (let pos = 0; pos < 2; pos++) {
    const a = programs[pi][pos];
    if (!a || (a.type !== 'order' && a.type !== 'pose') || a.pinceDone) continue;
    const p = g.players[pi];
    if (p.active[pos] !== a.actor) continue;
    const card = a.actor.slots[a.side];
    if (!card) { L(`  ${a.actor.def.nom} n'a pas de capacité à ${a.side === 'G' ? 'gauche' : 'droite'}.`); continue; }
    pending.push({ pi, pos, actor: a.actor, card, cap: card.cap, targetPos: a.target === 'face' ? pos : other(pos) });
  }
  // Phalène : change de cible après la révélation
  for (const e of pending) if (e.actor.def.id === 'phalene' && !NO_TARGET.includes(e.cap.id)) {
    const q = g.players[other(e.pi)];
    const opts = q.active.filter(Boolean);
    if (opts.length < 2) continue;
    const ch = await io.choose(e.pi, 'cible', opts, `Phalène (${e.cap.nom}) : quelle cible ?`, { phalene: e, tour });
    const np = q.active.indexOf(ch);
    if (np >= 0 && np !== e.targetPos) { TR(g, e.actor, 'phalene', 'attribut', `change de cible : ${ch.def.nom}`); e.targetPos = np; L(`  Phalène change de cible : ${ch.def.nom}.`); }
  }
  // Désignation : la capacité alliée vise la même cible ce tour
  for (const e of pending) if (e.cap.id === 'designation') for (const o of pending) if (o !== e && o.pi === e.pi && !NO_TARGET.includes(o.cap.id) && o.targetPos !== e.targetPos) { o.targetPos = e.targetPos; L(`  Désignation : ${o.actor.def.nom} vise la même cible que ${e.actor.def.nom}.`); }
  for (const e of pending) tour.plan[e.pi][e.pos] = NO_TARGET.includes(e.cap.id) ? null : e.targetPos;
  const initOf = (e) => {
    const p = g.players[e.pi];
    let v = e.actor.def.vit + e.cap.init + (tour.initMod[e.actor.uid] || 0);
    if (e.actor.def.id === 'sentinelle' && e.cap.dmg === 0) v += 3;
    if (e.actor.def.id === 'dz' && isLast(p, e.actor)) v += 1;
    if (e.actor.def.id === 'libellule') { const pl = tour.plan[e.pi], mine = pl[e.pos], mate = pl[other(e.pos)]; if (mine !== null && mate !== null && mine !== mate) v += 1; }
    return v;
  };
  let forced = null;
  while (pending.length && !g.over) {
    // acteurs encore en place
    pending = pending.filter(e => g.players[e.pi].active[e.pos] === e.actor && e.actor.zone === 'active');
    for (const e of pending.filter(e => tour.paralyzed[e.actor.uid])) L(`  ${e.actor.def.nom} est paralysée et n'agit pas.`);
    pending = pending.filter(e => !tour.paralyzed[e.actor.uid]);
    if (!pending.length) break;
    let next = null;
    if (forced && pending.includes(forced)) next = forced;
    forced = null;
    if (!next) {
      const echoWaits = (e) => e.actor.def.id === 'echo' && pending.some(o => o !== e && o.pi === e.pi && o.targetPos === e.targetPos);
      const cand = pending.filter(e => !echoWaits(e));
      let pool = cand.length ? cand : pending;
      const free = pool.filter(e => !tour.ancre[e.actor.uid]);
      if (free.length) pool = free;
      const top = Math.max(...pool.map(initOf));
      let tied = pool.filter(e => initOf(e) === top);
      if (tied.some(e => e.pi === 0) && tied.some(e => e.pi === 1)) {
        if (tour.flips[top] === undefined) { tour.flips[top] = (g.alea || Math.random)() < 0.5 ? 0 : 1; L(`  Égalité à ${top} d'Initiative : pile ou face, ${g.players[tour.flips[top]].name} agit en premier.`); }
        tied = tied.filter(e => e.pi === tour.flips[top]);
      }
      tied.sort((a, b) => a.pos - b.pos);
      next = tied[0];
    }
    pending = pending.filter(e => e !== next);
    tour.target = null; tour.kos = []; tour.dmg = null;
    tour.current = next;
    await act(g, next, tour, io, L, initOf(next));
    tour.current = null;
    tour.acted[next.actor.uid] = next;
    await S({ type: 'act', actor: next.actor.uid, target: tour.target, dmg: tour.dmg, kos: tour.kos });
    // Relève d'Écho
    const echo = pending.find(e => e.pi === next.pi && e.actor.def.id === 'echo' && e.targetPos === next.targetPos);
    if (echo) { forced = echo; TR(g, echo.actor, 'echo', 'attribut', 'agit juste après son alliée'); }
    checkWin(g, L);
  }
  // Fin de tour : Peste, Cordyceps, Couveuse
  if (!g.over) {
    for (let pi = 0; pi < 2; pi++) for (const c of [...g.players[pi].active]) {
      if (!c || c.zone !== 'active') continue;
      const n = ['G', 'D'].filter(s => c.slots[s] && c.slots[s].cap.id === 'peste').length;
      if (n) { TR(g, c, 'peste', 'effet', `−${n} PV pour ${c.def.nom}`); tick(g, pi, c, n, 'Peste', tour, L); }
    }
    for (let pi = 0; pi < 2; pi++) if (g.players[pi].active.some(c => c && c.def.id === 'cordyceps')) {
      for (const c of [...g.players[other(pi)].active]) if (c && c.zone === 'active' && carries(c)) { TR(g, g.players[pi].active.find(x => x && x.def.id === 'cordyceps'), 'cordyceps', 'attribut', `−1 PV pour ${c.def.nom}`); tick(g, other(pi), c, 1, 'Cordyceps', tour, L); }
    }
    for (let pi = 0; pi < 2; pi++) for (const c of g.players[pi].active) if (c && c.def.id === 'couveuse' && c.dmg > 0 && ['G', 'D'].some(s => c.slots[s] && c.slots[s].cap.id === 'germination')) { TR(g, c, 'couveuse', 'attribut', '+1 PV (Germination)'); c.dmg--; L(`  Couveuse : +1 PV (Germination).`); }
    if (tour.trig.length) await S({ type: 'fin' });
    checkWin(g, L);
  }
  // Fin de tour : remplacer les KO
  for (let pi = 0; pi < 2 && !g.over; pi++) {
    const p = g.players[pi];
    for (let pos = 0; pos < 2; pos++) if (!p.active[pos] && reserve(p).length) {
      const opts = reserve(p);
      const c = await io.choose(pi, 'remplacement', opts, `Choisis la créature qui remplace l'emplacement ${pos === 0 ? 'gauche' : 'droit'}`);
      place(p, c, pos); L(`  ${p.name} fait entrer ${c.def.nom}.`); arrive(p, c, L, g);
      await S({ type: 'enter', target: c.uid });
    }
  }
  checkWin(g, L);
  if (!g.over && g.turn >= RULES.maxTours) { g.over = true; g.winner = -1; L('Partie arrêtée : limite de tours atteinte.'); }
  g.token = other(g.token);
  if (!g.over) { turnDraw(g); if (io.log) io.log(g.log[g.log.length - 1]); }
}

async function retreat(g, pi, pos, io, L, why) {
  const p = g.players[pi], c = p.active[pos];
  const opts = reserve(p).filter(x => x !== c);
  if (!opts.length) { L(`  ${c.def.nom} ne peut pas sortir : aucune remplaçante.`); return false; }
  const fromSafeOnly = safeCount(p) >= 2;
  const choices = fromSafeOnly ? opts.filter(x => x.zone === 'safe') : opts;
  if (!choices.length) return false;
  const r = await io.choose(pi, 'remplacement', choices, `${why} : qui remplace ${c.def.nom} ?`);
  for (const s of ['G', 'D']) if (c.slots[s]) { if (isLock(c.slots[s])) toGrave(g, c.slots[s], p); else p.hand.push(c.slots[s]); c.slots[s] = null; }
  c.zone = 'safe'; p.active[pos] = null;
  place(p, r, pos);
  L(`  ${c.def.nom} passe en Zone safe (${why}), ${r.def.nom} entre.`);
  if (c.def.id === 'bathyscaphe' && c.dmg > 0) { const n = Math.min(2, c.dmg); TR(g, c, 'bathyscaphe', 'attribut', `perd ${n} jeton${n > 1 ? 's' : ''}`); c.dmg -= n; L(`    Bathyscaphe perd ${n} jeton${n > 1 ? 's' : ''}.`); }
  const tr = p.active[other(pos)];
  if (tr && tr.def.id === 'treuil' && tr.dmg > 0) { TR(g, tr, 'treuil', 'attribut', 'perd 1 jeton'); tr.dmg--; L('    Treuil perd 1 jeton.'); }
  arrive(p, r, L, g);
  return true;
}

async function act(g, e, tour, io, L, init) {
  const cap = e.cap, me = e.actor;
  const card = e.card;
  if (cap.id === 'migration') { e.migre = true; }
  tour.hitOK = false; tour.coupFait = false; tour.kuid = card ? card.uid : null;
  tour.TRE = (apres) => TR(g, me, cap.id, 'effet', cap.effet.replace(/\s*\(Signature\)/, ''), apres);
  if (cap.effet && !EFFET_SI.includes(cap.id)) tour.TRE(false);
  if (me.def.id === 'sentinelle' && cap.dmg === 0) TR(g, me, 'sentinelle', 'attribut', '+3 de Vitesse', false);
  await actCore(g, e, tour, io, L, init);
  tour.kuid = null;
  if (g.over) return;
  if ((cap.id === 'enjambee' || cap.id === 'ressort') && me.zone === 'active') swapPlaces(g, e.pi, L, cap.nom);
  if (cap.id === 'remorque' && tour.hitOK) swapPlaces(g, other(e.pi), L, cap.nom);
  if (me.def.id === 'moulin' && me.zone === 'active') {
    let n = 0; for (const s of ['G', 'D']) { const k = me.slots[s]; if (k && !NO_TARGET.includes(k.cap.id)) { k.sens = k.sens === 'biais' ? 'face' : 'biais'; n++; } }
    if (n) { TR(g, me, 'moulin', 'attribut', 'ses capacités changent de sens', true); L(`    Moulin : ses capacités changent de sens.`); }
  }
  checkWin(g, L);
}
async function actCore(g, e, tour, io, L, init) {
  const p = g.players[e.pi], q = g.players[other(e.pi)];
  const cap = e.cap, me = e.actor;
  const S = g.stats;
  tour.L = L;
  S.capUse[cap.id] = (S.capUse[cap.id] || 0) + 1;
  if (cap.discard && me.slots[cap.cote] === e.card) { me.slots[cap.cote] = null; dropCap(g, me, e.card, p); }
  let line = `  [${init}] ${me.def.nom} utilise ${cap.nom}`;
  const mate = p.active[other(e.pos)];
  // effets sans cible adverse
  if (cap.id === 'interception') { tour.interception[e.pi] = { uid: me.uid, pos: e.pos }; L(line + ' : protège son allié.'); return; }
  if (cap.id === 'ecran') { if (mate) tour.ecran[mate.uid] = 1; L(line + (mate ? ` : écran sur ${mate.def.nom}.` : '.')); return; }
  if (cap.id === 'ponte') { draw(p); draw(p); p.aPiocher = (p.aPiocher || 0) + 2; L(line + ' : pioche 2 capacités.'); return; }
  if (cap.id === 'pheromone') { if (mate) tour.splash[mate.uid] = 1; L(line + (mate ? ` : la prochaine capacité de ${mate.def.nom} touche aussi l'autre adversaire.` : '.')); return; }
  if (cap.id === 'nuage') { for (const o of q.active) if (o) tour.initMod[o.uid] = (tour.initMod[o.uid] || 0) - 2; L(line + ' : les deux créatures adverses perdent 2 de Vitesse.'); return; }
  if (cap.id === 'sonar') { if (mate) tour.sonar[mate.uid] = 1; L(line + (mate ? ` : la capacité de ${mate.def.nom} inflige +2 dégâts si sa cible a déjà agi.` : '.')); return; }
  if (cap.id === 'spores') { L(line + ' : sans effet.'); return; }
  if (cap.id === 'contrevent') { L(line + '.'); swapPlaces(g, e.pi, L, 'Contre-vent'); return; }
  if (cap.id === 'bricabrac') {
    const opts = p.grave.filter(k => k.owner === undefined || g.players[k.owner] === p);
    if (!opts.length) { L(line + ' : cimetière vide.'); return; }
    const k = opts.length === 1 ? opts[0] : await io.choose(e.pi, 'capacite', opts, 'Bric-à-brac : quelle capacité reprendre ?', {});
    p.grave = p.grave.filter(x => x !== k); p.hand.push(k); L(line + ` : ${p.name} reprend ${k.cap.nom}.`); return;
  }
  if (cap.id === 'migration') { L(line + ' :'); swapPlaces(g, e.pi, L, 'Migration'); swapPlaces(g, other(e.pi), L, 'Migration'); line = `    ${me.def.nom} attaque`; }
  if (cap.id === 'transfusion') { const h = [me, mate].filter(x => x && x.dmg > 0); h.forEach(x => x.dmg--); L(line + ` : +1 PV pour ${h.length ? h.map(x => x.def.nom).join(' et ') : 'personne (PV au maximum)'}.`); return; }
  if (cap.id === 'siphon' && me.dmg > 0) { me.dmg--; line += ' (le lanceur perd 1 jeton)'; }
  if (cap.id === 'ronger' && me.dmg > 0) { me.dmg--; line += ' (+1 PV pour le lanceur)'; }
  if (tour.emprise[me.uid]) {
    delete tour.emprise[me.uid];
    const ally = p.active[other(e.pos)];
    if (!ally) { L(line + ' : sous Emprise, mais sa créature alliée est absente.'); return; }
    if (tour.guarded.has(ally.uid)) { L(line + ` : sous Emprise, vise ${ally.def.nom}, bloquée par la Garde.`); return; }
    const r = hit(g, other(e.pi), ally, cap.dmg, cap, me);
    if (r.pos >= 0) tour.kos.push({ uid: ally.uid, def: ally.def, pi: e.pi, pos: r.pos });
    L(line + ` : sous Emprise, frappe ${ally.def.nom} : ${r.dealt} dégât${r.dealt > 1 ? 's' : ''} → ${Math.max(0, remaining(ally))}/${ally.def.pv} PV` + (ally.zone === 'dead' ? ' — KO !' : ''));
    if (ally.zone === 'dead') afterKO(g, other(e.pi), ally, tour, L);
    return;
  }
  if (cap.id === 'injection' && mate) tour.initMod[mate.uid] = (tour.initMod[mate.uid] || 0) + 1;
  if (cap.id === 'butinage' && mate && mate.dmg > 0) { mate.dmg--; line += ` (soigne 1 jeton à ${mate.def.nom})`; }
  // cible
  let tpos = e.targetPos;
  if (cap.id === 'boussole') { const qa = q.active; const r0 = qa[e.pos] ? remaining(qa[e.pos]) : -1, r1 = qa[other(e.pos)] ? remaining(qa[other(e.pos)]) : -1; tpos = r1 > r0 ? other(e.pos) : e.pos; }
  const ic = tour.interception[other(e.pi)];
  if (ic && tpos !== ic.pos && q.active[ic.pos] && q.active[ic.pos].uid === ic.uid) { tpos = ic.pos; line += ' (interceptée)'; }
  const target = q.active[tpos];
  const useSplash = tour.splash[me.uid]; delete tour.splash[me.uid];
  if (!target) { L(line + ' : emplacement vide, sans effet.'); return; }
  line += ` sur ${target.def.nom}`;
  tour.target = target.uid;
  if (cap.id === 'brouillage') { tour.initMod[target.uid] = (tour.initMod[target.uid] || 0) - 3; L(line + ' : −3 d\'Initiative.'); sporesJump(g, e, target, L); return; }
  const ignoreGarde = cap.id === 'verrou' || cap.id === 'purge';
  if (tour.guarded.has(target.uid) && !ignoreGarde) { L(line + ' : bloquée par la Garde.'); return; }
  tour.hitOK = true;
  if (cap.id === 'venin' || cap.id === 'halte') {
    if (tour.acted[target.uid]) L(line + ' : la cible a déjà agi, sans effet.');
    else { tour.TRE(false); tour.paralyzed[target.uid] = 1; L(line + ' : paralysée, elle n\'agira pas ce tour.'); }
    if (useSplash) splash(g, e, tour, L, q.active[other(tpos)], 1, 'Phéromone');
    sporesJump(g, e, target, L);
    return;
  }
  if (cap.id === 'peste') {
    const cote = cap.cote;   // « du même côté » : le côté imprimé sur la carte (droit)
    const old = target.slots[cote];
    if (isLock(old)) { L(line + ' : la cible porte déjà une carte qui ne peut être remplacée.'); return; }
    if (me.slots[cote] === e.card) me.slots[cote] = null;
    if (old) dropCap(g, target, old, q);
    target.slots[cote] = e.card;
    L(line + ` : la Peste passe sur ${target.def.nom}` + (old ? ` (${old.cap.nom} au cimetière).` : '.'));
    sporesJump(g, e, target, L);
    return;
  }
  let dmg = cap.dmg;
  const notes = [];
  if (cap.dmg >= 1) {
    const mk = mate && mate.def.id === 'marqueur' ? tour.acted[mate.uid] : null;
    if (mk && mk.targetPos === e.targetPos) { TR(g, mate, 'marqueur', 'attribut', '+1 dégât'); dmg += 1; notes.push('Soutien +1'); }
    if (me.def.id === 'dz' && isLast(p, me)) { TR(g, me, 'dz', 'attribut', '+2 dégâts'); dmg += 2; notes.push('Directive Zéro +2'); }
    if (me.def.id === 'frelon' && tour.koTurn[e.pi]) { TR(g, me, 'frelon', 'attribut', '+2 dégâts'); dmg += 2; notes.push('Frelon +2'); }
    if (me.def.id === 'foreuse') { TR(g, me, 'foreuse', 'attribut', '+1 dégât, puis 1 de recul'); dmg += 1; notes.push('Foreuse +1'); }
    if (me.def.id === 'infanterie' && cap.dmg >= 2 && tpos !== e.pos) { TR(g, me, 'infanterie', 'attribut', '+1 dégât en biais'); dmg += 1; notes.push('Infanterie +1 en biais'); }
    if (me.def.id === 'kyste' && me.dmg > 0) { TR(g, me, 'kyste', 'attribut', `+${me.dmg} dégât${me.dmg > 1 ? 's' : ''}`); dmg += me.dmg; notes.push(`Kyste +${me.dmg}`); }
  }
  if (cap.id === 'devorer' && carries(target)) { tour.TRE(false); dmg += 2; notes.push('Dévorer +2'); }
  let pesteEclose = false;
  if (cap.id === 'eclos' && carries(target, 'peste')) { tour.TRE(false); dmg += 3; notes.push('Éclosion +3'); pesteEclose = true; }
  if (cap.id === 'croise' && tour.touched[e.pi].has(target.uid)) { tour.TRE(false); dmg += 1; notes.push('Tir croisé +1'); }
  if (cap.id === 'execution' && target.dmg >= 4) { tour.TRE(false); dmg += 2; notes.push('Exécution +2'); }
  if (cap.id === 'curee' && tour.koTurn[e.pi]) { tour.TRE(false); dmg += 1; notes.push('Curée +1'); }
  if (cap.id === 'pince' && e.avantSwitch) { tour.TRE(false); dmg += 1; notes.push('Pince +1 avant le Switch'); }
  if (cap.id === 'harpon' && tpos !== e.pos) { tour.TRE(false); dmg += 1; notes.push('Harpon +1'); }
  if (cap.id === 'etau' && tour.acted[target.uid]) { tour.TRE(false); dmg += 2; notes.push('Étau +2'); }
  if (cap.id === 'fosse') { const n = Object.keys(tour.acted).length; if (n) { dmg += n; notes.push(`Fosse +${n}`); } }
  if (tour.sonar[me.uid] && cap.dmg >= 1) { delete tour.sonar[me.uid]; if (tour.acted[target.uid]) { dmg += 2; notes.push('Sonar +2'); } }
  if (tour.flash[me.uid] && dmg > 0) { dmg -= 1; notes.push('Flash −1'); }
  if (tour.ecran[target.uid] && dmg > 0) { dmg -= 1; delete tour.ecran[target.uid]; notes.push('Écran −1'); }
  dmg = Math.max(0, dmg);
  const before = remaining(target);
  const other2 = q.active[other(tpos)];
  { const r = hit(g, e.pi, target, dmg, cap, me); tour.coupFait = true; tour.dmg = r.dealt; if (r.mue) notes.push('Mue : garde 1 PV'); if (r.pos >= 0) tour.kos.push({ uid: target.uid, def: target.def, pi: other(e.pi), pos: r.pos }); }
  tour.touched[e.pi].add(target.uid);
  L(line + ` : ${tour.dmg} dégât${tour.dmg > 1 ? 's' : ''}${notes.length ? ' (' + notes.join(', ') + ')' : ''} → ${Math.max(0, remaining(target))}/${target.def.pv} PV` + (target.zone === 'dead' ? ' — KO !' : ''));
  if (target.zone === 'dead') afterKO(g, e.pi, target, tour, L);
  if (cap.id === 'ancre' && target.zone !== 'dead' && !tour.acted[target.uid]) { tour.TRE(true); tour.ancre[target.uid] = 1; L(`    ${target.def.nom} agira après toutes les autres capacités.`); }
  if (pesteEclose && target.zone !== 'dead') { const s = ['G', 'D'].find(x => target.slots[x] && target.slots[x].cap.id === 'peste'); if (s) { toGrave(g, target.slots[s], q); target.slots[s] = null; L(`    La Peste de ${target.def.nom} part au cimetière.`); } }
  if (cap.id === 'emprise' && target.zone !== 'dead' && carries(target) && !tour.acted[target.uid]) { tour.TRE(true); tour.emprise[target.uid] = 1; L(`    ${target.def.nom} est sous Emprise : sa capacité visera sa créature alliée.`); }
  if (cap.id === 'fievre' && target.zone !== 'dead' && carries(target) && !tour.acted[target.uid]) { tour.TRE(true); tour.flash[target.uid] = 1; L(`    ${target.def.nom} : sa capacité inflige 1 dégât de moins ce tour.`); }
  if (cap.id === 'flash' && target.zone !== 'dead' && !tour.acted[target.uid]) { tour.TRE(true); tour.flash[target.uid] = 1; L(`    ${target.def.nom} : sa capacité inflige 1 dégât de moins ce tour.`); }
  if (cap.id === 'poudre' && target.zone !== 'dead') { tour.initMod[target.uid] = (tour.initMod[target.uid] || 0) - 2; L(`    ${target.def.nom} : −2 d'Initiative ce tour.`); }
  if (cap.id === 'balayage') splash(g, e, tour, L, other2, 1, 'Balayage');
  if (cap.id === 'nuee') splash(g, e, tour, L, other2, 1, 'Nuée');
  if (cap.id === 'tempete') splash(g, e, tour, L, other2, 2, 'Tempête d\'élytres');
  if (cap.id === 'debord' && target.zone === 'dead' && dmg > before) tour.TRE(true), splash(g, e, tour, L, other2, dmg - before, 'Débordement');
  if (useSplash) splash(g, e, tour, L, other2, 1, 'Phéromone');
  if (cap.id === 'saignee' && mate && mate.zone === 'active') {
    const r = hit(g, other(e.pi), mate, 1, { id: 'recul' }, mate);
    L(`    Saignée : −1 PV pour ${mate.def.nom} → ${Math.max(0, remaining(mate))}/${mate.def.pv} PV` + (mate.zone === 'dead' ? ' — KO !' : ''));
    if (r.pos >= 0) { tour.kos.push({ uid: mate.uid, def: mate.def, pi: e.pi, pos: r.pos }); afterKO(g, other(e.pi), mate, tour, L); }
  }
  sporesJump(g, e, target, L);
  const recul = (cap.recul || 0) + (cap.id === 'saignee' ? 1 : 0) + (me.def.id === 'foreuse' && tour.dmg >= 1 ? 1 : 0);
  if (recul && me.zone === 'active') {
    const r = hit(g, other(e.pi), me, recul, { id: 'recul' }, me);
    L(`    Recul : ${me.def.nom} subit ${r.dealt} dégât${r.dealt > 1 ? 's' : ''} → ${Math.max(0, remaining(me))}/${me.def.pv} PV` + (me.zone === 'dead' ? ' — KO !' : ''));
    if (r.pos >= 0) { tour.kos.push({ uid: me.uid, def: me.def, pi: e.pi, pos: r.pos }); afterKO(g, other(e.pi), me, tour, L); }
  }
  if (cap.id === 'repli' && me.zone === 'active') await retreat(g, e.pi, e.pos, io, L, 'Repli tactique');
  if (cap.id === 'remontee') {
    const m = p.active[other(e.pos)];
    if (m && reserve(p).length && await io.yesno(e.pi, `Remontée : envoyer ${m.def.nom} en Zone safe ?`, { mate: m })) await retreat(g, e.pi, other(e.pos), io, L, 'Remontée');
  }
}

function sporesJump(g, e, target, L) {
  const me = e.actor;
  if (!target || me.def.id === 'lamproie' || me.zone !== 'active') return;
  const s = ['G', 'D'].find(x => target.slots[x] && target.slots[x].cap.id === 'spores');
  if (!s) return;
  const side = e.card.cap.cote;
  const cur = me.slots[side];
  if (isLock(cur) && cur !== e.card) return;
  const sp = target.slots[s]; target.slots[s] = null;
  if (g.tour && g.tour.trig) g.tour.trig.push({ uid: target.uid, carte: 'spores', kind: 'effet', quoi: `Spores quitte ${target.def.nom} et passe sous ${me.def.nom}`, apres: true, kuid: sp.uid });
  if (cur) dropCap(g, me, cur, g.players[e.pi]);
  me.slots[side] = sp;
  L(`    Spores quitte ${target.def.nom} et remplace ${cur ? cur.cap.nom : 'l\'emplacement vide'} sous ${me.def.nom}.`);
}
function tick(g, pi, c, n, label, tour, L) {
  // pi : propriétaire de c
  const r = hit(g, other(pi), c, n, { id: 'tick' }, c);
  L(`  ${label} : −${n} PV pour ${c.def.nom} → ${Math.max(0, remaining(c))}/${c.def.pv} PV` + (c.zone === 'dead' ? ' — KO !' : ''));
  if (r.pos >= 0) afterKO(g, other(pi), c, tour, L);
}
function splash(g, e, tour, L, o, n, label) {
  const q = g.players[other(e.pi)];
  if (!o || o.zone !== 'active') return;
  if (tour.guarded.has(o.uid)) { L(`    ${label} sur ${o.def.nom} : bloqué par la Garde.`); return; }
  const r = hit(g, e.pi, o, n, e.cap, e.actor);
  if (r.pos >= 0) tour.kos.push({ uid: o.uid, def: o.def, pi: other(e.pi), pos: r.pos });
  tour.touched[e.pi].add(o.uid);
  L(`    ${label} touche ${o.def.nom} : ${r.dealt} dégât${r.dealt > 1 ? 's' : ''}${r.mue ? ' (Mue : garde 1 PV)' : ''} → ${Math.max(0, remaining(o))}/${o.def.pv} PV` + (o.zone === 'dead' ? ' — KO !' : ''));
  if (o.zone === 'dead') afterKO(g, e.pi, o, tour, L);
}

// KO d'une créature du joueur other(pi), causé par pi
function afterKO(g, pi, dead, tour, L) {
  tour.koTurn[other(pi)] = true;
  if (dead.def.id === 'larve') {
    TR(g, dead, 'larve', 'attribut', 'éclot : 1 dégât à chaque créature adverse', true);
    const foes = g.players[pi].active.filter(Boolean);
    for (const c of foes) {
      if (tour.guarded.has(c.uid)) { L(`    Larve-mère : ${c.def.nom} est sous Garde.`); continue; }
      const r = hit(g, other(pi), c, 1, { id: 'eclosion' }, dead);
      if (r.pos >= 0) tour.kos.push({ uid: c.uid, def: c.def, pi, pos: r.pos });
      L(`    Larve-mère éclot : 1 dégât à ${c.def.nom}${r.mue ? ' (Mue : garde 1 PV)' : ''} → ${Math.max(0, remaining(c))}/${c.def.pv} PV` + (c.zone === 'dead' ? ' — KO !' : ''));
      if (c.zone === 'dead') afterKO(g, other(pi), c, tour, L);
    }
  }
}

function hit(g, pi, target, dmg, cap, src) {
  const S = g.stats;
  let mue = false;
  if (target.def.id === 'scaphandre' && cap.id !== 'eclosion' && dmg >= 3) { dmg -= 1; TR(g, target, 'scaphandre', 'attribut', '−1 dégât subi'); }
  if (target.def.id === 'chrysalide' && cap.id !== 'tick' && target.dmg === 0 && dmg >= target.def.pv) { dmg = target.def.pv - 1; mue = true; TR(g, target, 'chrysalide', 'attribut', 'Mue : garde 1 PV'); }
  S.dmgBy[src.def.id] = (S.dmgBy[src.def.id] || 0) + dmg;
  S.capDmg[cap.id] = (S.capDmg[cap.id] || 0) + dmg;
  target.dmg += dmg;
  if (target.def.id === 'pustule' && dmg > 0 && src !== target && src.zone === 'active' && !['recul', 'tick', 'eclosion', 'pustule'].includes(cap.id)) {
    const owner = g.players[pi];
    if (owner.creatures.includes(src)) {
      TR(g, target, 'pustule', 'attribut', `−1 PV pour ${src.def.nom}`, true);
      const r = hit(g, other(pi), src, 1, { id: 'pustule' }, target);
      const T = g.tour;
      if (T && T.L) T.L(`    Pustule : −1 PV pour ${src.def.nom} → ${Math.max(0, remaining(src))}/${src.def.pv} PV` + (src.zone === 'dead' ? ' — KO !' : ''));
      if (r.pos >= 0 && T) { T.kos.push({ uid: src.uid, def: src.def, pi, pos: r.pos }); afterKO(g, other(pi), src, T, T.L); }
    }
  }
  if (target.dmg >= target.def.pv && target.zone !== 'dead') {
    const q = g.players[other(pi)];
    target.zone = 'dead';
    const pos = q.active.indexOf(target); if (pos >= 0) q.active[pos] = null;
    for (const s of ['G', 'D']) if (target.slots[s]) { dropCap(g, target, target.slots[s], q); target.slots[s] = null; }
    if (src.def.id === 'leviathan' && cap.id !== 'eclosion' && src.zone === 'active' && src.dmg > 0) { TR(g, src, 'leviathan', 'attribut', 'perd tous ses jetons', true); src.dmg = 0; if (g.tour && g.tour.L) g.tour.L('    Léviathan perd tous ses jetons.'); }
    return { pos, dealt: dmg, mue };
  }
  return { pos: -1, dealt: dmg, mue };
}

function checkWin(g, L) {
  if (g.over) return;
  const dead = g.players.map(p => alive(p).length === 0);
  if (dead[0] && dead[1]) { g.over = true; g.winner = -1; L('Égalité : les deux joueurs n\'ont plus de créature.'); }
  else if (dead[0] || dead[1]) { g.over = true; g.winner = dead[0] ? 1 : 0; L(`${g.players[g.winner].name} gagne la partie !`); }
}

function describe(p, a) {
  const t = a.target === 'face' ? 'en face' : 'en biais';
  switch (a.type) {
    case 'order': { const c = p.active[a.pos]; const cap = c && c.slots[a.side] ? c.slots[a.side].cap.nom : '—'; return `Ordre ${a.side === 'G' ? 'Gauche' : 'Droite'} (${cap}), ${t}`; }
    case 'pose': return `pose ${a.card.cap.nom}, ${t}`;
    case 'garde': return 'Garde';
    case 'switch': return 'Switch';
    default: return 'rien';
  }
}

// ===== Bot =====
function botScore(g, pi, pos, a) {
  const p = g.players[pi], q = g.players[other(pi)], c = p.active[pos];
  const rnd = Math.random() * 1.2;
  const tgtOf = (t) => q.active[t === 'face' ? pos : other(pos)];
  const capVal = (cap, t) => {
    if (cap.id === 'interception') { const m = p.active[other(pos)]; return m ? (remaining(m) <= 3 ? 2.2 : 0.8) : 0; }
    if (cap.id === 'ecran') { const m = p.active[other(pos)]; return m ? (remaining(m) <= 3 ? 1.8 : 0.7) : 0; }
    if (cap.id === 'ponte') return p.hand.length <= 1 ? 1.6 : 0.6;
    if (cap.id === 'pheromone') { const m = p.active[other(pos)]; return m ? 1.3 : 0; }
    if (cap.id === 'nuage') return 1.0;
    if (cap.id === 'sonar') { const m = p.active[other(pos)]; return m ? 1.2 : 0; }
    if (cap.id === 'transfusion') { const m = p.active[other(pos)]; return (c.dmg > 0 ? 0.7 : 0) + (m && m.dmg > 0 ? 0.7 : 0); }
    const mateN = p.active[other(pos)];
    const swapV = () => mateN ? 0.3 + ([c, mateN].some(x => x.def.id === 'pelerin') ? 0.8 : 0) + ([c, mateN].some(x => remaining(x) <= 2) ? 0.5 : 0) : -0.5;
    if (cap.id === 'contrevent') return 0.3 + swapV();
    if (cap.id === 'bricabrac') { const gr = p.grave.filter(k => k.owner === undefined || g.players[k.owner] === p); return gr.length ? 0.6 + 0.2 * Math.max(...gr.map(k => capWorth(k.cap))) : -1; }
    if (cap.id === 'boussole') { const ts = q.active.filter(Boolean); if (!ts.length) return 0; const tb = ts.sort((x, y) => remaining(y) - remaining(x))[0]; return 1 + 0.2 + (1 >= remaining(tb) ? 2.5 : 0); }
    if (cap.id === 'spores') return c.slots.D && c.slots.D.cap.id === 'spores' ? -2 : 1.1 + (remaining(c) >= 4 ? 0.4 : 0);
    const tg = tgtOf(t); if (!tg) return 0;
    if (cap.id === 'brouillage') return 0.9;
    if (cap.id === 'venin' || cap.id === 'halte') return 1.2 + (tg.def.vit <= 3 ? 0.6 : 0);
    if (cap.id === 'peste') { const s = cap.cote; return isLock(tg.slots[s]) ? -1 : (c.slots[s] && c.slots[s].cap.id === 'peste' ? 2.4 : 1.7) + (tg.slots[s] ? 0.3 : 0); }
    if (cap.id === 'fievre') return carries(tg) ? 1.3 : 0.2;
    let d = cap.dmg;
    if (c.def.id === 'dz' && isLast(p, c) && d > 0) d += 2;
    if (cap.id === 'execution' && tg.dmg >= 4) d += 2;
    if (cap.id === 'balayage' || cap.id === 'nuee') d += 0.8;
    if (cap.id === 'tempete') d += 1.6;
    if (cap.id === 'debord') d += 0.3;
    if (cap.id === 'poudre') d += 0.3;
    if (cap.id === 'harpon' && t === 'biais') d += 1;
    if (cap.id === 'pince' && tg.dmg > 0 && reserve(q).length) d += 0.4;
    if (cap.id === 'etau') d += 1;
    if (cap.id === 'fosse') d += 1.8;
    if (cap.id === 'ancre' || cap.id === 'flash') d += 0.4;
    if (cap.id === 'siphon' && c.dmg > 0) d += 0.9;
    if (cap.id === 'remontee') { const m = p.active[other(pos)]; if (m && remaining(m) <= 3 && reserve(p).length) d += 1; }
    if (cap.id === 'butinage') { const m = p.active[other(pos)]; if (m && m.dmg > 0) d += 0.9; }
    if (c.def.id === 'foreuse' && cap.dmg >= 1) d += 1;
    if (c.def.id === 'infanterie' && cap.dmg >= 2 && t === 'biais') d += 1;
    if (cap.id === 'designation' && p.active[other(pos)]) d += 0.8;
    if (c.def.id === 'kyste' && cap.dmg >= 1) d += c.dmg;
    if (cap.id === 'devorer' && carries(tg)) d += 2;
    if (cap.id === 'eclos' && carries(tg, 'peste')) d += 3;
    if (cap.id === 'emprise' && carries(tg)) d += 1.5;
    if (cap.id === 'ronger' && c.dmg > 0) d += 0.9;
    if (cap.id === 'saignee') { const m = p.active[other(pos)]; if (m) { d -= 0.6; if (remaining(m) <= 1) d -= 3; } }
    if (tg.def.id === 'pustule' && d >= 1) d -= 0.6;
    if (cap.id === 'enjambee' || cap.id === 'ressort') d += swapV();
    if (cap.id === 'migration') d += swapV() + 0.4;
    if (cap.id === 'remorque') d += 0.3;
    if (cap.id === 'elan' && c.def.id !== 'colporteur') d -= 0.3;
    if (carries(tg, 'spores') && c.def.id !== 'lamproie') d -= 1.5;
    const rc = (cap.recul || 0) + (cap.id === 'saignee' ? 1 : 0) + (c.def.id === 'foreuse' && cap.dmg >= 1 ? 1 : 0) + (tg.def.id === 'pustule' && cap.dmg >= 1 ? 1 : 0);
    if (rc) { d -= 0.6 * rc; if (remaining(c) <= rc) d -= 3; }
    let v = d + (cap.init > 0 ? 0.2 * cap.init : 0);
    if (d >= remaining(tg)) v += 2.5;
    v += (tg.def.pv - remaining(tg)) * 0.1;
    if (p.gardesLast.length < 2) v *= 0.9; // l'adversaire peut garder
    return v;
  };
  switch (a.type) {
    case 'order': return (c.slots[a.side].cap.id === 'spores' ? -3 : capVal(c.slots[a.side].cap, a.target)) + rnd;
    case 'pose': {
      const cap = a.card.cap; const old = c.slots[cap.cote];
      return capVal(cap, a.target) + (old ? -0.3 - 0.3 * old.cap.dmg : 0.6) + rnd;
    }
    case 'garde': return (remaining(c) <= 2 ? 2.6 : remaining(c) <= 3 ? 1.4 : 0.2) - (q.active.some(x => x && x.def.id === 'echassier') ? (remaining(c) <= 1 ? 9 : 0.6) : 0) + rnd;
    case 'switch': {
      const best = Math.max(...reserve(p).map(remaining));
      const heal = (c.def.id === 'bathyscaphe' && c.dmg >= 2 ? 1 : 0) + (p.active[other(pos)] && p.active[other(pos)].def.id === 'treuil' && p.active[other(pos)].dmg > 0 ? 0.5 : 0);
      return (remaining(c) <= 2 && best > remaining(c) + 1 ? 2.4 : -1) + heal + rnd;
    }
    default: return -0.5;
  }
}
function botProgram(g, pi) {
  const p = g.players[pi];
  const prog = [null, null];
  for (const pos of shuffle([0, 1])) {
    if (!p.active[pos]) continue;
    const acts = legalActions(g, pi, pos, prog[other(pos)]);
    let best = null, bs = -Infinity;
    for (const a of acts) { const s = botScore(g, pi, pos, a); if (s > bs) { bs = s; best = a; } }
    prog[pos] = best;
  }
  return prog;
}
function botChoose(g, pi, kind, opts, ctx) {
  if (kind === 'capacite') return [...opts].sort((a, b) => ctx.lose ? capWorth(a.cap) - capWorth(b.cap) : capWorth(b.cap) - capWorth(a.cap))[0];
  if (kind === 'cible') {
    const t = ctx.tour, cap = ctx.phalene.cap;
    const sc = (c) => (t.guarded.has(c.uid) ? -10 : 0) + (cap.dmg >= remaining(c) ? 5 : 0) - remaining(c) * 0.3 + (cap.id === 'venin' ? c.def.vit * 0.5 : 0) + Math.random() * 0.2;
    return [...opts].sort((a, b) => sc(b) - sc(a))[0];
  }
  return [...opts].sort((a, b) => remaining(b) - remaining(a) || (a.zone === 'safe' ? -1 : 1))[0];
}
function botYesNo(g, pi, ctx) { const m = ctx.mate; return remaining(m) <= 3 || (m.def.id === 'bathyscaphe' && m.dmg >= 2); }
function botSetup(ids) { return shuffle([...ids]).slice(0, 4); }

// ===== Simulation =====
async function simulate(n, onProgress, ta = 'protocole', tb = 'protocole') {
  const res = { games: 0, wins: [0, 0], draws: 0, turns: 0, cre: {}, capUse: {}, capDmg: {}, dmgBy: {} };
  for (const c of CREATURES) res.cre[c.id] = { played: 0, won: 0, ko: 0 };
  res.types = [ta, tb];
  for (let k = 0; k < n; k++) {
    const ids = (t) => TYPES[t].creatures.map(c => c.id);
    const a = botSetup(ids(ta)), b = botSetup(ids(tb));
    const g = newGame(newPlayer('Bot A', true, a, ta), newPlayer('Bot B', true, b, tb));
    for (let pi = 0; pi < 2; pi++) { const p = g.players[pi]; const st = shuffle([...p.creatures]).slice(0, 2); place(p, st[0], 0); place(p, st[1], 1); }
    const io = { choose: async (pi, kind, opts, msg, ctx) => botChoose(g, pi, kind, opts, ctx), yesno: async (pi, msg, ctx) => botYesNo(g, pi, ctx) };
    while (!g.over) await resolveTurn(g, [botProgram(g, 0), botProgram(g, 1)], io);
    res.games++; res.turns += g.turn;
    if (g.winner === -1) res.draws++; else res.wins[g.winner]++;
    g.players.forEach((p, pi) => p.creatures.forEach(c => {
      const r = res.cre[c.def.id]; r.played++; if (g.winner === pi) r.won++; if (c.zone === 'dead') r.ko++;
    }));
    for (const key of ['capUse', 'capDmg', 'dmgBy']) for (const [id, v] of Object.entries(g.stats[key])) res[key][id] = (res[key][id] || 0) + v;
    if (onProgress && k % 50 === 0) await onProgress(k);
  }
  return res;
}


