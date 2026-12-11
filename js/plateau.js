// ===== Plateau : affichage, glisser-déposer, animations de la résolution =====
// Dépend de cartes.js, regles.js, effets.js.
// La partie elle-même (contre le bot pour l'instant, en ligne plus tard) est dans partie.js :
// elle appelle Plateau.demarrer(g, options).

const Plateau = (() => {
  let MOI = 0, ADV = 1;
  const V = (pi) => pi === MOI ? 0 : 1;   // 0 = en bas (moi), 1 = en haut (adversaire)
  const $ = (s) => document.querySelector(s);

  // ---------- Disposition ----------
  // Le terrain est un tapis vu en perspective : ses coordonnées (« sol ») sont projetées à l'écran.
  // La main, les cartes obligatoires et l'interface restent à plat (coordonnées de l'écran 1600 × 900).
  const T = { CRE: [136, 190], CAP: [104, 146], SLOT: [120, 168], SAFE: [100, 140], RES: [84, 118], PILE: [100, 140], MAIN: [128, 180], OBL: [84, 118] };
  const L = {
    cre:   [[[760, 575], [1080, 575]], [[760, 245], [1080, 245]]],
    capY:  [690, 130], capDX: 58,
    slot:  [[[545, 575], [1295, 575]], [[545, 245], [1295, 245]]],
    safe:  [[[335, 530], [445, 530]], [[335, 290], [445, 290]]],
    res:   [[[335, 690], [445, 690]], [[335, 130], [445, 130]]],
    grave: [[1440, 530], [1440, 290]],
    pioche:[[1440, 690], [1440, 130]],
    main:  [[920, 858], [920, 6]],     // à plat
    obl:   [372, 852],                 // à plat
    tapis: [890, 410, 1300, 740],      // centre x, centre y, largeur, hauteur (sol)
  };
  // Caméra : inclinaison du tapis
  const VUE = { a: 34, D: 1500, xc: 920, y0: 410 };
  const MVUE = new DOMMatrix(`perspective(${VUE.D}px) rotateX(${VUE.a}deg)`);
  function ecran(x, y) { const p = MVUE.transformPoint(new DOMPoint(x - VUE.xc, y - VUE.y0, 0)); return [VUE.xc + p.x / p.w, VUE.y0 + p.y / p.w, 1 / p.w]; }
  // Transformation CSS d'une carte (origine en haut à gauche)
  function tf(x, y, w, h, rot = 0, sc = 1, sol = false) {
    const autour = `translate(${w / 2}px, ${h / 2}px) rotate(${rot}deg) scale(${sc}) translate(${-w / 2}px, ${-h / 2}px)`;
    if (!sol) return `translate(${x - w / 2}px, ${y - h / 2}px) ${autour}`;
    return `translate(${VUE.xc}px, ${VUE.y0}px) perspective(${VUE.D}px) rotateX(${VUE.a}deg) translate(${x - VUE.xc - w / 2}px, ${y - VUE.y0 - h / 2}px) ${autour}`;
  }
  const ecranDe = (s) => s.sol ? ecran(s.x, s.y).slice(0, 2) : [s.x, s.y];
  const OBLIG = [
    { id: 'ordre_1G', type: 'order', pos: 0, side: 'G', nom: 'Capacité active 1 · créature 1' },
    { id: 'ordre_1D', type: 'order', pos: 0, side: 'D', nom: 'Capacité active 2 · créature 1' },
    { id: 'ordre_2G', type: 'order', pos: 1, side: 'G', nom: 'Capacité active 1 · créature 2' },
    { id: 'ordre_2D', type: 'order', pos: 1, side: 'D', nom: 'Capacité active 2 · créature 2' },
    { id: 'garde', type: 'garde', nom: 'Garde' },
    { id: 'garde_b', type: 'garde', nom: 'Garde' },
    { id: 'changement', type: 'switch', nom: 'Changement' },
  ];

  // ---------- État de l'écran ----------
  let G = null, opts = {};
  let plan = [null, null];          // plan[pos] = { ref, action }   ref = 'ob:<id>' ou 'k:<uid>'
  let planAdv = [null, null];       // cartes posées par l'adversaire (affichées face cachée)
  let phase = 'attente';            // 'programmation' | 'resolution' | 'fin' | 'attente'
  let choisie = null;               // carte sélectionnée au clic
  let reveles = false;              // les cartes jouées sont retournées
  const pieces = new Map();         // clé → élément
  const dmgVu = new Map();          // uid créature → jetons déjà affichés

  // ---------- Outils ----------
  const coul = (pi) => COULEURS[G.players[pi].type];
  const surPlateau = (k) => G.players.some(p => p.active.some(c => c && (c.slots.G === k || c.slots.D === k)) || p.grave.includes(k));
  const capOfRef = (ref) => { if (!ref || !ref.startsWith('k:')) return null; const uid = +ref.slice(2); return G.players[MOI].hand.find(k => k.uid === uid); };
  const oblig = (id) => OBLIG.find(o => o.id === id);
  function sceneXY(ev) {
    const r = $('#scene').getBoundingClientRect(), s = r.width / 1600;
    return [(ev.clientX - r.left) / s, (ev.clientY - r.top) / s];
  }
  function ecrireJournal(txt, cls = '') {
    for (const l of String(txt).split('\n')) { if (!l.trim()) continue; const p = document.createElement('p'); if (cls || /^— Tour/.test(l)) p.className = cls || 'tour'; p.textContent = l.trim(); $('#journal').appendChild(p); }
    $('#journal').scrollTop = 1e9;
  }
  function legende(txt) {
    const s = $('#legende span'); if (!txt) { s.classList.remove('on'); return; }
    s.textContent = txt; s.classList.add('on');
  }
  function aide(txt) { $('#aide').textContent = txt || ''; }

  // ---------- Pièces (cartes affichées) ----------
  function creerPiece(key) {
    const d = document.createElement('div');
    d.className = 'piece';
    d.innerHTML = `<div class="tilt"><div class="face"><img alt=""></div><div class="dos"><div class="dos-carte"></div></div><div class="reflet"></div></div>`;
    d.dataset.key = key;
    d.addEventListener('mousemove', inclinaison);
    d.addEventListener('mouseleave', () => { if (ordreSurvol === d._spec?.ref) { ordreSurvol = null; marquerOrdres(); } zoomQuitte(); montrerCiblesTheoriques(null); d.style.removeProperty('--rx'); d.style.removeProperty('--ry'); if (d._leve) { d._leve = false; appliquer(d, d._spec, false); } });
    d.addEventListener('mouseenter', () => { if (d._spec?.ref?.startsWith('ob:')) { ordreSurvol = d._spec.ref; marquerOrdres(); } if (G && phase !== 'resolution') montrerCiblesTheoriques(d.dataset.key); if (d._spec?.img && !d._spec.cachee) { montrerZoom(d._spec.img, d._spec.envers, d.dataset.key); Effets.son.survol(); } if (d._spec?.leve) { d._leve = true; appliquer(d, d._spec, true); } });
    d.addEventListener('pointerdown', (e) => debutGlisse(e, d));
    $('#cartes').appendChild(d);
    pieces.set(key, d);
    return d;
  }
  function inclinaison(e) {
    const d = e.currentTarget; if (!d._spec || d._spec.cachee || d.classList.contains('glisse')) return;
    const r = d.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    d.style.setProperty('--ry', ((x - .5) * 22) + 'deg'); d.style.setProperty('--rx', ((.5 - y) * 22) + 'deg');
    d.style.setProperty('--gx', x * 100 + '%'); d.style.setProperty('--gy', y * 100 + '%');
  }
  function transformDe(s, leve) {
    let { x, y, w, h, rot = 0, sc = 1 } = s;
    if (leve && s.leve) { y = s.leve.y; sc = s.leve.sc; rot = 0; }
    return tf(x, y, w, h, rot, sc, !!s.sol);
  }
  function appliquer(d, s, leve = d._leve) {
    d.style.width = s.w + 'px'; d.style.height = s.h + 'px';
    d.style.transform = transformDe(s, leve);
    d.style.zIndex = leve && s.leve ? 500 : (s.z || 1);
  }
  // Met une pièce à jour ; si elle est nouvelle, elle part de `depuis`
  function poser(s) {
    let d = pieces.get(s.key), neuve = false;
    if (!d) { d = creerPiece(s.key); neuve = true; }
    d._vue = true;
    const img = d.querySelector('.face img');
    if (s.img && img.getAttribute('src') !== s.img) img.src = s.img;
    d.classList.toggle('cachee', !!s.cachee);
    d.classList.toggle('interactive', !!s.interactive);
    d.classList.toggle('zoomable', !!s.img && !s.cachee);
    d.classList.toggle('indispo', !!s.indispo);
    d.classList.toggle('rot180', Math.abs((s.rot || 0) % 360) === 180);
    d.classList.toggle('choisie', choisie === s.ref && !!s.ref);
    d.querySelector('.face img').style.rotate = '';
    // HUD : PV, Garde, boutons
    d.querySelectorAll('.pv,.badge-garde,.mini-btn,.sceau').forEach(x => x.remove());
    if (s.hud) d.insertAdjacentHTML('beforeend', s.hud);
    (s.boutons || []).forEach(b => { const btn = document.createElement('button'); btn.className = 'mini-btn'; btn.innerHTML = b.icone; btn.title = b.titre; Object.assign(btn.style, b.style); btn.onpointerdown = (e) => e.stopPropagation(); btn.onclick = (e) => { e.stopPropagation(); b.action(); }; d.appendChild(btn); });
    d._spec = s;
    if (neuve) {
      const dep = s.depuis || { x: s.x, y: s.y, sol: s.sol };
      d.classList.add('sans-transition');
      appliquer(d, { ...s, x: dep.x, y: dep.y, sol: dep.sol !== undefined ? dep.sol : s.sol, sc: (s.sc || 1) * (s.depuis ? 1 : .85) });
      d.style.opacity = s.depuis ? 1 : 0;
      void d.offsetWidth;
      d.classList.remove('sans-transition');
      d.style.opacity = 1;
    }
    appliquer(d, s);
    return d;
  }

  // ---------- Construction de la vue à partir de l'état du jeu ----------
  function vueCarteCap(k, pi) { return { img: imageDe(k.cap.id), ref: 'k:' + k.uid }; }
  function hudPV(c) {
    const r = Math.max(0, remaining(c)), pct = 100 * r / c.def.pv;
    return `<div class="pv ${r <= 2 ? 'bas' : ''}">${r}<span style="opacity:.5;font-weight:400">/${c.def.pv}</span><span class="barre"><i style="width:${pct}%;background-position:${-54 + 54 * pct / 100}px 0"></i></span></div>`;
  }
  function specs() {
    const out = [];
    for (const pi of [MOI, ADV]) {
      const p = G.players[pi], adv = pi === ADV;
      const garde = G.tour && phase === 'resolution' ? G.tour.guarded : new Set();
      // Créatures actives et leurs capacités (l'adversaire est assis en face : sa gauche est à ma droite)
      p.active.forEach((c, pos) => {
        if (!c) return;
        const [x, y] = L.cre[V(pi)][pos];
        out.push({ key: 'c' + c.uid, img: imageDe(c.def.id), x, y, w: T.CRE[0], h: T.CRE[1], z: 20, depuis: null, sol: true,
          hud: hudPV(c) + (garde.has(c.uid) ? '<div class="badge-garde"></div>' : '') });
        for (const side of ['G', 'D']) {
          const k = c.slots[side]; if (!k) continue;
          const envers = (adv ? 1 : 0) ^ (k.sens === 'biais' ? 1 : 0);
          out.push({ key: 'k' + k.uid, ...vueCarteCap(k, pi), envers: !!envers, x: x + (side === 'G' ? -1 : 1) * (adv ? -1 : 1) * L.capDX, y: L.capY[V(pi)], w: T.CAP[0], h: T.CAP[1], rot: envers ? 180 : 0, z: 10, sol: true });
        }
      });
      // Zone safe
      p.creatures.filter(c => c.zone === 'safe').forEach((c, i) => {
        const [x, y] = L.safe[V(pi)][i];
        out.push({ key: 'c' + c.uid, img: imageDe(c.def.id), x, y, w: T.SAFE[0], h: T.SAFE[1], z: 5, hud: hudPV(c), sol: true });
      });
      // Créatures encore en main (cachées chez l'adversaire)
      p.creatures.filter(c => c.zone === 'hand').forEach((c, i) => {
        const [x, y] = L.res[V(pi)][i] || L.res[V(pi)][1];
        out.push({ key: 'c' + c.uid, img: imageDe(c.def.id), cachee: adv, x, y, w: T.RES[0], h: T.RES[1], z: 5 + i, sol: true });
      });
      // Cimetière (défausse) : les 3 dernières cartes
      p.grave.slice(-3).forEach((k, i, a) => {
        const [x, y] = L.grave[V(pi)];
        out.push({ key: 'k' + k.uid, img: imageDe(k.cap.id), x: x + (i - a.length + 1) * 2, y: y + (i - a.length + 1) * 2, w: T.PILE[0], h: T.PILE[1], rot: adv ? 180 : 0, z: 30 + i, sol: true });
      });
      // Pioche : un petit tas de dos
      const nb = Math.min(5, Math.ceil(p.deck.length / 4));
      for (let i = 0; i < nb; i++) { const [x, y] = L.pioche[V(pi)]; out.push({ key: `pioche${pi}-${i}`, cachee: true, x: x - i * 2, y: y - i * 3, w: T.PILE[0], h: T.PILE[1], z: 30 + i, sol: true }); }
      // Main de capacités
      const enMain = p.hand.filter(k => !(pi === MOI && plan.some(pl => pl && pl.ref === 'k:' + k.uid)) && !(adv && planAdv.some(pl => pl && pl.k === k)));
      const n = enMain.length, [mx0, my0] = L.main[V(pi)];
      // téléphone : pas de survol pour lever la main, on la montre donc en entier, un peu plus grande
      const tel = !adv && document.body.classList.contains('petit-ecran'), my = tel ? 796 : my0, mx = tel ? 990 : mx0, scMain = tel ? 1.08 : 1;
      const esp = adv ? Math.min(60, 380 / Math.max(1, n)) : Math.min(104, 620 / Math.max(1, n));
      enMain.forEach((k, i) => {
        const m = i - (n - 1) / 2;
        const s = { key: 'k' + k.uid, x: mx + m * esp, y: my + (adv ? -1 : 1) * m * m * 2.6, w: T.MAIN[0], h: T.MAIN[1], rot: (adv ? -1 : 1) * m * 3.6 + (adv ? 180 : 0), z: 100 + i,
          sc: adv ? .62 : scMain, depuis: { x: L.pioche[V(pi)][0], y: L.pioche[V(pi)][1], sol: true } };
        if (adv) Object.assign(s, { img: imageDe(k.cap.id), cachee: true });
        else Object.assign(s, vueCarteCap(k, pi), { interactive: phase === 'programmation', leve: tel ? { y: 700, sc: 1.5 } : { y: 760, sc: 1.3 } });
        out.push(s);
      });
    }
    // Mes cartes obligatoires (éventail en bas à gauche) et celles posées
    const pm = G.players[MOI];
    const gardesLibres = gardesDispo(pm);
    let gardeVue = 0;
    OBLIG.forEach((o, i) => {
      const pos = plan.findIndex(pl => pl && pl.ref === 'ob:' + o.id);
      if (pos >= 0) return;
      let indispo = false;
      if (o.type === 'garde') { gardeVue++; indispo = gardeVue > gardesLibres - plan.filter(pl => pl && pl.action.type === 'garde').length + (0); }
      if (o.type === 'order') { const c = pm.active[o.pos]; indispo = !c || !c.slots[o.side]; }
      if (o.type === 'switch') indispo = !reserve(pm).length;
      const m = i - 3, tel = document.body.classList.contains('petit-ecran');
      out.push({ key: 'ob' + MOI + o.id, img: imageDe(o.id), ref: 'ob:' + o.id, x: L.obl[0] + (tel ? 150 : 0) + m * (tel ? 42 : 38), y: (tel ? 800 : L.obl[1]) + m * m * (tel ? 1.2 : 2), w: T.OBL[0], h: T.OBL[1], rot: m * 4.5, z: 200 + i,
        sc: tel ? 1.18 : 1, interactive: phase === 'programmation', indispo, leve: tel ? { y: 720, sc: 1.9 } : { y: 770, sc: 1.5 } });
    });
    // Cartes jouées (emplacements « carte jouée »)
    plan.forEach((pl, pos) => {
      if (!pl) return;
      const [x, y] = L.slot[0][pos];
      const k = capOfRef(pl.ref), o = pl.ref.startsWith('ob:') ? oblig(pl.ref.slice(3)) : null;
      if (!k && !o) return;   // capacité déjà posée sous la créature
      const key = k ? 'k' + k.uid : 'ob' + MOI + o.id;
      const envers = k && pl.action.target === 'biais';
      const boutons = [];
      if (phase === 'programmation') {
        boutons.push({ icone: '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M4 4 L12 12 M12 4 L4 12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>', titre: 'Reprendre la carte', style: { top: '-12px', right: '-12px' }, action: () => { plan[pos] = null; Effets.son.pose(); maj(); } });
        if (k && !NO_TARGET.includes(k.cap.id)) boutons.push({ icone: '<svg viewBox="0 0 16 16" width="15" height="15"><path d="M12.6 6.2 A5 5 0 1 0 13 9.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M13.8 2.6 L13.2 6.8 L9.1 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>', titre: 'Changer le sens (la cible)', style: { bottom: '-12px', right: '-12px' }, action: () => tournerSens(pos) });
      }
      out.push({ key, img: imageDe(k ? k.cap.id : o.id), ref: pl.ref, envers, x, y, w: T.SLOT[0], h: T.SLOT[1], rot: envers ? 180 : 0, z: 60, sol: true,
        interactive: phase === 'programmation', boutons, hud: reveles ? '' : '<div class="sceau">Cachée</div>' });
    });
    planAdv.forEach((pl, pos) => {
      if (!pl) return;
      if (pl.k && surPlateau(pl.k)) return;   // déjà posée sous la créature
      const [x, y] = L.slot[1][pos];
      const img = pl.k ? imageDe(pl.k.cap.id) : pl.ob ? imageDe(pl.ob) : '';
      const envers = pl.k ? pl.sens !== 'biais' : true;   // vue depuis mon côté
      out.push({ key: pl.k ? 'k' + pl.k.uid : pl.ob ? 'ob' + ADV + pl.ob : 'advslot' + pos, img, envers, x, y, w: T.SLOT[0], h: T.SLOT[1], rot: envers ? 180 : 0, z: 60, cachee: !reveles, sol: true,
        depuis: pl.depuisSlot ? { x, y, sol: true } : { x: L.main[1][0], y: L.main[1][1], sol: false } });
    });
    return out;
  }

  // Applique la vue : déplace, crée, retire
  function maj() {
    if (!G) return;
    pieces.forEach(d => d._vue = false);
    for (const s of specs()) poser(s);
    pieces.forEach((d, key) => {
      if (d._vue) return;
      pieces.delete(key);
      d.style.opacity = 0; d.style.pointerEvents = 'none';
      setTimeout(() => d.remove(), 600);
    });
    dessinerFleches();
    marquerOrdres();
    majColonne();
    majZoomChoisie();
    if (opts.surMaj) opts.surMaj(plan, phase, G);
    // Soins / dégâts qui n'ont pas déjà été montrés
    for (const p of G.players) for (const c of p.creatures) {
      const avant = dmgVu.get(c.uid);
      if (avant !== undefined && c.zone !== 'dead' && c.dmg !== avant) {
        const d = pieces.get('c' + c.uid);
        if (d && d._spec) {
          const [ex, ey] = ecranDe(d._spec);
          if (c.dmg < avant) { Effets.nombre(ex, ey - 20, '+' + (avant - c.dmg), 'soin'); Effets.eclats(ex, ey, '#7be3a6', 14, .6); Effets.son.soin(); }
          else { Effets.nombre(ex, ey - 20, '−' + (c.dmg - avant)); d.classList.remove('touchee'); void d.offsetWidth; d.classList.add('touchee'); Effets.son.impact(1); }
        }
      }
      dmgVu.set(c.uid, c.dmg);
    }
  }

  // ---------- Flèches de ciblage de mes cartes jouées (+ étiquette : dégâts, effet, attribut) ----------
  const echap = (t) => String(t || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function dessinerFleches() {
    const svg = $('#fleches'); svg.innerHTML = '';
    let etiq = $('#ciblages');
    if (!etiq) { etiq = document.createElement('div'); etiq.id = 'ciblages'; $('#scene').appendChild(etiq); }
    etiq.innerHTML = '';
    if (phase !== 'programmation') return;
    const col = coul(MOI);
        plan.forEach((pl, pos) => {
      if (!pl) return;
      const a = pl.action, moi = G.players[MOI].active[pos];
      let cap = null, target = a.target;
      if (a.type === 'pose') cap = a.card.cap;
      else if (a.type === 'order') { cap = moi && moi.slots[a.side] ? moi.slots[a.side].cap : null; target = moi && moi.slots[a.side] ? moi.slots[a.side].sens || 'face' : 'face'; }
      if (!cap || !moi) return;
      const sansCible = NO_TARGET.includes(cap.id);
      const tpos = target === 'face' ? pos : 1 - pos;
      const cible = sansCible ? null : G.players[ADV].active[tpos];
      const [x1, y1] = L.cre[0][pos];
      const P0 = ecran(x1, y1 - T.CRE[1] / 2 + 14);
      // étiquettes entre mes deux créatures (coordonnées écran)
      // au-dessus de ma carte jouée, côté extérieur
      const [sxj, syj, kj] = ecran(...L.slot[0][pos]);
      const lx = sxj + (pos ? -20 : 20), ly = syj - T.SLOT[1] / 2 * kj - 62;
      if (!sansCible) {
        const [x2, y2] = L.cre[1][tpos];
        const P2 = ecran(x2, y2);
        const C = x1 === x2 ? [P0[0] + 110 * (pos ? 1 : -1), (P0[1] + P2[1]) / 2] : [(P0[0] + P2[0]) / 2, (P0[1] + P2[1]) / 2 - 50];
        const B = (t) => [0, 1].map(k => (1 - t) ** 2 * P0[k] + 2 * (1 - t) * t * C[k] + t * t * P2[k]);
        const D = (t) => [0, 1].map(k => 2 * (1 - t) * (C[k] - P0[k]) + 2 * t * (P2[k] - C[k]));
        const d = `M${P0[0]} ${P0[1]} Q${C[0]} ${C[1]} ${P2[0]} ${P2[1]}`;
        const [hx, hy] = B(.8), [dx, dy] = D(.8), ang = Math.atan2(dy, dx) * 180 / Math.PI;
        svg.insertAdjacentHTML('beforeend', `
          <defs><linearGradient id="grad${pos}" gradientUnits="userSpaceOnUse" x1="${P0[0]}" y1="${P0[1]}" x2="${P2[0]}" y2="${P2[1]}">
            <stop offset="0" stop-color="${col}" stop-opacity=".25"/><stop offset=".55" stop-color="${col}"/><stop offset="1" stop-color="#ffb08a"/></linearGradient></defs>
          <path class="halo" d="${d}" style="stroke:${col}"/>
          <path class="trait" d="${d}" style="stroke:url(#grad${pos})"/>
          <path class="flux" d="${d}"/>
          <g transform="translate(${hx} ${hy}) rotate(${ang})"><path class="pointe" d="M-12 -11 L6 0 L-12 11 L-7 0 Z"/></g>
          <g class="viseur" transform="translate(${P2[0]} ${P2[1]})">
            <circle r="26"/><circle class="anneau" r="26"/>
            <path d="M0 -36 V-20 M0 20 V36 M-36 0 H-20 M20 0 H36"/>
          </g>`);
      }
      const deg = cap.dmg || 0;
      const lignes = [];
      if (cap.effet) lignes.push(`<div class="ligne"><b>Effet</b> ${echap(cap.effet)}</div>`);
      if (moi.def.attr) lignes.push(`<div class="ligne"><b>Attribut</b> ${echap(moi.def.attr)}</div>`);
      etiq.insertAdjacentHTML('beforeend', `<div class="ciblage" style="--c:${col};left:${lx}px;top:${ly}px">
        ${deg ? `<div class="degats">−${deg}<small>dégât${deg > 1 ? 's' : ''}</small></div>` : ''}
        <div class="corps"><div class="tete"><span class="nom">${echap(cap.nom)}</span><span class="vers">${echap(moi.def.nom)} ${sansCible ? '· sans cible' : '→ ' + (cible ? echap(cible.def.nom) : 'vide')}</span></div>${lignes.join('')}</div></div>`);
    });
  }

  // ---------- Ordre : la capacité déjà posée qu'il va réactiver ----------
  // Survolé, glissé ou choisi : la capacité visée brille et une étiquette dit ce qu'elle refera.
  // Posé : la capacité garde un liseré doré pendant la programmation. Emplacement vide : il passe en rouge.
  let ordreSurvol = null;
  function marquerOrdres() {
    document.querySelectorAll('.piece.ordonnee, .piece.ordonnee-vif').forEach(d => d.classList.remove('ordonnee', 'ordonnee-vif'));
    document.querySelectorAll('.emplacement.ordre-vide').forEach(e => { e.classList.remove('ordre-vide'); e.querySelector('span').textContent = ''; });
    let etq = $('#ordre-guide');
    if (etq) etq.classList.remove('on', 'vide');
    if (!G || phase !== 'programmation') return;
    const pm = G.players[MOI], estOrdre = (r) => r && r.startsWith('ob:') && oblig(r.slice(3))?.type === 'order';
    const vif = [gl && gl.bouge ? gl.s.ref : null, ordreSurvol, choisie].find(estOrdre) || null;
    const refs = new Set(plan.filter(pl => pl && estOrdre(pl.ref)).map(pl => pl.ref));
    if (vif) refs.add(vif);
    refs.forEach(ref => {
      const o = oblig(ref.slice(3)), c = pm.active[o.pos], k = c && c.slots[o.side], fort = ref === vif;
      const d = k && pieces.get('k' + k.uid);
      if (d) d.classList.add(fort ? 'ordonnee-vif' : 'ordonnee');
      if (!fort) return;
      if (!etq) { etq = document.createElement('div'); etq.id = 'ordre-guide'; $('#scene').appendChild(etq); }
      const [x, y, kk] = ecran(L.cre[0][o.pos][0] + (o.side === 'G' ? -1 : 1) * L.capDX, L.capY[0]);
      etq.style.left = x + 'px'; etq.style.top = (y + T.CAP[1] / 2 * kk + 10) + 'px';
      if (d) {
        const sens = NO_TARGET.includes(k.cap.id) ? 'sans cible' : (k.sens || 'face') === 'face' ? 'en face' : 'en biais';
        etq.innerHTML = `<b>↻ ${echap(k.cap.nom)}</b><small>${sens}</small>`;
      } else {
        const e = document.querySelector(`.emplacement[data-capa="${o.pos}${o.side}"]`);
        if (e) { e.classList.add('ordre-vide'); e.querySelector('span').textContent = 'Vide'; }
        etq.innerHTML = `<b>Rien à réactiver</b><small>${c ? `aucune capacité ${o.side === 'G' ? 'à gauche' : 'à droite'} sous ${echap(c.def.nom)}` : `pas de créature ${o.pos + 1}`}</small>`;
        etq.classList.add('vide');
      }
      etq.classList.add('on');
    });
  }

  // ---------- Colonne de droite ----------
  // Ce que ferait une créature avec ses capacités (posées, ou que je viens de poser ce tour)
  function infosCreature(uid) {
    const pi = G.players.findIndex(p => p.creatures.some(c => c.uid === uid));
    if (pi < 0) return '';
    const p = G.players[pi], q = G.players[1 - pi], c = p.creatures.find(x => x.uid === uid);
    const pv = Math.max(0, remaining(c)), ratio = pv / c.def.pv;
    const etat = ratio > .6 ? 'ok' : ratio > .3 ? 'moyen' : 'bas';
    let html = `<div class="zpv ${etat}"><b>${pv}</b><span>/${c.def.pv} PV</span><i style="--r:${ratio}"></i></div>`;
    const pos = p.active.indexOf(c);
    const slots = { G: c.slots.G, D: c.slots.D };
    // ma capacité posée ce tour (pas encore sous la créature)
    if (pi === MOI && pos >= 0 && phase === 'programmation' && plan[pos] && plan[pos].action.type === 'pose') { const a = plan[pos].action; slots[a.card.cap.cote] = Object.assign({}, a.card, { sens: a.target, nouvelle: true }); }
    const lignes = [];
    for (const side of ['G', 'D']) {
      const k = slots[side]; if (!k) continue;
      const cap = k.cap, mods = [];
      const sens = NO_TARGET.includes(cap.id) ? null : (k.sens || 'face');
      const tg = pos >= 0 && sens ? q.active[sens === 'face' ? pos : 1 - pos] : null;
      let vit = c.def.vit + cap.init;
      if (c.def.id === 'sentinelle' && cap.dmg === 0) vit += 3;
      if (c.def.id === 'dz' && isLast(p, c)) vit += 1;
      let dmg = cap.dmg;
      if (cap.dmg >= 1) {
        if (c.def.id === 'dz' && isLast(p, c)) { dmg += 2; mods.push('Directive Zéro +2'); }
        if (c.def.id === 'foreuse') { dmg += 1; mods.push('Foreuse +1'); }
        if (c.def.id === 'infanterie' && cap.dmg >= 2 && sens === 'biais') { dmg += 1; mods.push('Infanterie +1'); }
        if (c.def.id === 'kyste' && c.dmg > 0) { dmg += c.dmg; mods.push(`Kyste +${c.dmg}`); }
      }
      if (tg) {
        if (cap.id === 'devorer' && carries(tg)) { dmg += 2; mods.push('Dévorer +2'); }
        if (cap.id === 'eclos' && carries(tg, 'peste')) { dmg += 3; mods.push('Éclosion +3'); }
        if (cap.id === 'execution' && tg.dmg >= 4) { dmg += 2; mods.push('Exécution +2'); }
        if (cap.id === 'harpon' && sens === 'biais') { dmg += 1; mods.push('Harpon +1'); }
        if (tg.def.id === 'scaphandre' && dmg >= 3) { dmg -= 1; mods.push('Scaphandre −1'); }
      }
      const vise = cap.dmg >= 1 || tg ? (tg ? `sur <b>${tg.def.nom}</b>` : (sens ? 'emplacement vide' : '')) : '';
      lignes.push(`<div class="zcap"><div class="znom"><span class="zcote">${side === 'G' ? '◀' : '▶'}</span>${cap.nom}${k.nouvelle ? ' <em>posée</em>' : ''}</div>
        <div class="zstats"><span class="zdmg" title="Dégâts">${dmg}<small>${dmg > 1 ? 'dégâts' : 'dégât'}</small></span><span class="zvit" title="Vitesse">${vit}<small>vitesse</small></span>${vise ? `<span class="zcible">${vise}${sens ? ` · ${sens === 'face' ? 'en face' : 'en biais'}` : ''}</span>` : ''}</div>
        ${mods.length ? `<div class="zmods">${mods.join(' · ')}</div>` : ''}</div>`);
    }
    html += lignes.length ? `<div class="zcaps">${lignes.join('')}</div>` : `<div class="zcaps"><div class="zcap vide">Vitesse de base <b>${c.def.vit}</b> · aucune capacité posée</div></div>`;
    return html;
  }
  // Survol d'une créature adverse (ou d'une de ses capacités) : qui ses capacités viseraient, en l'état
  function montrerCiblesTheoriques(cle) {
    document.querySelectorAll('.piece.visee-th').forEach(d => { d.classList.remove('visee-th'); const t = d.querySelector('.tag-visee'); if (t) t.remove(); });
    if (!cle || !G) return;
    const q = G.players[ADV], moi = G.players[MOI];
    let porteur = null, seule = null;
    if (cle[0] === 'c') porteur = q.active.find(c => c && c.uid === +cle.slice(1));
    else if (cle[0] === 'k') for (const c of q.active) if (c) for (const sd of ['G', 'D']) if (c.slots[sd] && c.slots[sd].uid === +cle.slice(1)) { porteur = c; seule = sd; }
    if (!porteur) return;
    const pos = q.active.indexOf(porteur), parCible = new Map();
    for (const sd of seule ? [seule] : ['G', 'D']) {
      const k = porteur.slots[sd]; if (!k || NO_TARGET.includes(k.cap.id)) continue;
      const t = moi.active[(k.sens || 'face') === 'face' ? pos : 1 - pos]; if (!t) continue;
      if (!parCible.has(t.uid)) parCible.set(t.uid, []);
      parCible.get(t.uid).push(k.cap.nom);
    }
    parCible.forEach((noms, uid) => {
      const d = pieces.get('c' + uid); if (!d) return;
      d.classList.add('visee-th');
      d.querySelector('.tilt').insertAdjacentHTML('beforeend', `<div class="tag-visee">Visée par ${noms.join(' / ')}</div>`);
    });
  }
  // Fiche d'une capacité (lisible même quand la carte est à l'envers sur le plateau)
  function infosCapa(uid) {
    let k = null, porteur = null;
    for (const p of G.players) {
      k = k || p.hand.find(x => x.uid === uid) || p.grave.find(x => x.uid === uid);
      for (const c of p.creatures) for (const sd of ['G', 'D']) if (c.slots[sd] && c.slots[sd].uid === uid) { k = c.slots[sd]; porteur = c; }
    }
    if (!k) { const pl = plan.find(x => x && x.ref === 'k:' + uid); if (pl) k = pl.action.card; }
    if (!k) return '';
    const cap = k.cap, sens = NO_TARGET.includes(cap.id) ? null : (k.sens || null);
    return `<div class="zcaps"><div class="zcap"><div class="znom"><span class="zcote">${cap.cote === 'G' ? '◀' : '▶'}</span>${cap.nom}</div>
      <div class="zstats"><span class="zdmg">${cap.dmg}<small>${cap.dmg > 1 ? 'dégâts' : 'dégât'}</small></span><span class="zvit">${cap.init > 0 ? '+' : ''}${cap.init}<small>vitesse</small></span>
      <span class="zcible">${cap.cote === 'G' ? 'côté gauche' : 'côté droit'}${porteur ? ` · sous <b>${porteur.def.nom}</b>` : ''}${porteur && sens ? ` · ${sens === 'face' ? 'en face' : 'en biais'}` : ''}${porteur && !sens ? ' · sans cible' : ''}</span></div>
      ${cap.effet ? `<div class="zeffet"><small>Effet</small>${cap.effet}</div>` : ''}</div></div>`;
  }
  function montrerZoom(img, envers, cle) {
    const z = $('#zoom');
    envers = false;   // dans le zoom, la carte est toujours à l'endroit
    if (cle && cle[0] === 'k' && G) {
      const fiche = infosCapa(+cle.slice(1));
      z.classList.remove('active', 'epingle'); z.classList.toggle('infos', !!fiche);
      z.innerHTML = `<img src="${img}" alt="">` + fiche; z.classList.add('on'); clearTimeout(z._t); /* reste affiché tant que la souris est sur la carte */
      return;
    }
    const infos = cle && cle[0] === 'c' && G ? infosCreature(+cle.slice(1)) : '';
    z.classList.remove('active'); z.classList.toggle('infos', !!infos);
    z.innerHTML = (infos ? `<div class="zhaut">${infos.split('</div>')[0]}</div>` : '') + `<img src="${img}" class="${envers ? 'envers' : ''}" alt="">` + (infos ? infos.slice(infos.indexOf('</div>') + 6) : ''); z.classList.add('on'); z.classList.remove('epingle'); clearTimeout(z._t); /* reste affiché tant que la souris est sur la carte */ }
  // Une carte choisie au clic reste dans le zoom tant qu'elle n'est pas posée
  let zoomRef = null;
  // la souris quitte la carte : le zoom part peu après (sauf si elle passe sur une autre carte)
  function zoomQuitte() { const z = $('#zoom'); if (z.classList.contains('active')) return; clearTimeout(z._t); z._t = setTimeout(zoomRetour, 250); }
  function zoomRetour() { const z = $('#zoom'); if (choisie) zoomChoisie(); else z.classList.remove('on', 'epingle'); }
  function zoomChoisie() {
    let spec = null; pieces.forEach(d => { if (d._spec && d._spec.ref === choisie && !spec) spec = d._spec; });
    if (!spec) return;
    const z = $('#zoom'); clearTimeout(z._t);
    z.classList.remove('active', 'infos');
    z.innerHTML = `<div class="zepingle">Carte choisie · clique sur un emplacement</div><img src="${spec.img}" alt="">`;
    z.classList.add('on', 'epingle');
  }
  function majZoomChoisie() {
    if (choisie === zoomRef) return;
    zoomRef = choisie;
    if (choisie) zoomChoisie();
    else { guide(null); $('#scene').classList.remove('en-glisse'); const z = $('#zoom'); if (z.classList.contains('epingle')) z.classList.remove('on', 'epingle'); }
  }
  function majColonne() {
    const plaque = (pi) => {
      const p = G.players[pi], vivantes = alive(p).length;
      const pips = [0, 1, 2, 3].map(i => `<i class="${i < vivantes ? 'vie' : ''}"></i>`).join('');
      return `<div class="avatar" style="--c:${coul(pi)}"><span>${p.name.slice(0, 1).toUpperCase()}</span></div>
        <div class="identite"><b>${p.name}</b><small style="color:${coul(pi)}">${TYPES[p.type].nom}</small>
          <div class="pips" title="Créatures en vie">${pips}</div></div>
        <div class="compteurs"><span title="Cartes en main">Main <b>${p.hand.length}</b></span><span title="Pioche">Pioche <b>${p.deck.length}</b></span></div>`;
    };
    $('#plaque-adv').innerHTML = plaque(ADV);
    $('#plaque-moi').innerHTML = plaque(MOI);
    const pret = $('#pret');
    if (phase === 'programmation') {
      const manque = [0, 1].filter(pos => G.players[MOI].active[pos] && !plan[pos] && legalActions(G, MOI, pos, null).some(a => a.type !== 'pass'));
      pret.disabled = manque.length > 0;
      pret.classList.toggle('pulse', !manque.length);
      pret.innerHTML = '<i class="eclat"></i><span>Prêt</span>';
      aide(manque.length ? (manque.length === 2 ? 'Pose une carte pour chacune de tes créatures.' : 'Pose une carte pour ta créature ' + (manque[0] === 0 ? 'de gauche.' : 'de droite.')) : 'Tout est posé !');
    } else { pret.disabled = true; pret.classList.remove('pulse'); pret.innerHTML = '<i class="eclat"></i><span>' + (phase === 'resolution' ? 'Combat' : '…') + '</span>'; }
  }

  // ---------- Programmation : quelle action pour cette carte sur cet emplacement ? ----------
  function actionPour(ref, pos, sens) {
    const p = G.players[MOI];
    if (!p.active[pos]) return null;
    const autre = plan[1 - pos] && plan[1 - pos].ref !== ref ? plan[1 - pos].action : null;
    const acts = legalActions(G, MOI, pos, autre);
    if (ref.startsWith('ob:')) {
      const o = oblig(ref.slice(3));
      if (o.type === 'order') return o.pos === pos ? acts.find(a => a.type === 'order' && a.side === o.side) || null : null;
      if (o.type === 'garde') {
        const autresGardes = plan.filter((pl, i) => i !== pos && pl && pl.action.type === 'garde').length;
        if (gardesDispo(p) - autresGardes <= 0) return null;
        return acts.find(a => a.type === 'garde') || null;
      }
      return acts.find(a => a.type === o.type) || null;
    }
    const uid = +ref.slice(2);
    return acts.find(a => a.type === 'pose' && a.card.uid === uid && a.target === (sens || 'face')) || null;
  }
  function raisonRefus(ref, pos) {
    const p = G.players[MOI], c = p.active[pos];
    if (!c) return 'Pas de créature à cet emplacement.';
    if (ref.startsWith('ob:')) {
      const o = oblig(ref.slice(3));
      if (o.type === 'order' && o.pos !== pos) return `Cet ordre commande la créature ${o.pos + 1}.`;
      if (o.type === 'order') return `${c.def.nom} n'a pas de capacité ${o.side === 'G' ? '1 (gauche)' : '2 (droite)'}.`;
      if (o.type === 'garde') return p.gardesLast.includes(c.uid) ? 'Pas de Garde deux tours de suite sur la même créature.' : 'Plus de Garde disponible ce tour.';
      if (o.type === 'switch') return 'Changement impossible (1 seul par tour, et il faut une remplaçante).';
    }
    const k = capOfRef(ref);
    if (k && !peutEquiper(k.cap, c.def)) return `${c.def.nom} ne peut équiper que des capacités ${TYPES[c.def.type] ? TYPES[c.def.type].nom : ''} ou Neutres.`;
    if (k && c.slots[k.cap.cote] && isLock(c.slots[k.cap.cote])) return 'Cet emplacement porte une carte qui ne peut pas être remplacée.';
    return 'Cette carte ne peut pas aller ici.';
  }
  function placer(ref, pos, sensChoisi) {
    const ancien = plan.findIndex(pl => pl && pl.ref === ref);
    const sens = sensChoisi || (ancien >= 0 && plan[ancien].action.target) || 'face';
    const action = actionPour(ref, pos, sens) || actionPour(ref, pos, 'face');
    if (!action) { Effets.son.erreur(); aide(raisonRefus(ref, pos)); flashRefus(pos); return false; }
    if (ancien >= 0 && ancien !== pos) plan[ancien] = null;
    plan[pos] = { ref, action };
    choisie = null;
    Effets.son.pose();
    maj();
    return true;
  }
  function tournerSens(pos) {
    const pl = plan[pos]; if (!pl) return;
    const sens = pl.action.target === 'biais' ? 'face' : 'biais';
    const a = actionPour(pl.ref, pos, sens);
    if (a) { pl.action = a; Effets.son.retourne(); maj(); }
  }
  function flashRefus(pos) {
    const e = document.querySelector(`.emplacement[data-slot="${pos}"]`); if (!e) return;
    e.classList.add('cible-non'); setTimeout(() => e.classList.remove('cible-non'), 500);
  }

  // ---------- Glisser-déposer ----------
  let gl = null, clicSens = null;
  // Carte choisie au clic : le même guide apparaît en survolant les emplacements
  document.addEventListener('pointermove', (e) => {
    if (!choisie || gl || phase !== 'programmation' || !G) return;
    const [x, y] = sceneXY(e);
    const pos = slotSous(x, y);
    clicSens = guide(choisie, pos, x);
    $('#scene').classList.toggle('en-glisse', pos >= 0);
  });
  function debutGlisse(e, d) {
    const s = d._spec;
    if (phase !== 'programmation' || !s || !s.interactive || !s.ref || e.button !== 0) return;
    e.preventDefault();
    const [x, y] = sceneXY(e);
    gl = { d, s, x0: x, y0: y, bouge: false };
    window.addEventListener('pointermove', glisse);
    window.addEventListener('pointerup', finGlisse, { once: true });
    window.addEventListener('pointercancel', finGlisse, { once: true });
  }
  function slotSous(x, y) {
    for (const pos of [0, 1]) { const [sx, sy, k] = ecran(...L.slot[0][pos]); if (Math.abs(x - sx) < 85 * k && Math.abs(y - sy) < 95 * k) return pos; }
    for (const pos of [0, 1]) { const [sx, sy, k] = ecran(...L.cre[0][pos]); if (Math.abs(x - sx) < 75 * k && Math.abs(y - sy) < 95 * k) return pos; }
    return -1;
  }
  function surligner(ref, survol = -1) {
    document.querySelectorAll('.emplacement[data-slot]').forEach(e => {
      const pos = +e.dataset.slot;
      e.classList.remove('cible-ok', 'cible-non', 'survol');
      if (!ref) return;
      const ok = !!(actionPour(ref, pos, 'face') || actionPour(ref, pos, 'biais'));
      e.classList.add(ok ? 'cible-ok' : 'cible-non');
      if (pos === survol) e.classList.add('survol');
    });
  }
  // Pendant qu'on glisse une capacité : où elle va se poser sous la créature, et dans quel sens elle vise
  function sensSous(pos, x) {
    const [sx] = ecran(...L.slot[0][pos]);
    const droite = x >= sx;
    return (pos === 0) === droite ? 'biais' : 'face';
  }
  function guide(ref, pos, x) {
    let g = $('#pose-guide');
    document.querySelectorAll('.emplacement.va-prendre').forEach(e => { e.classList.remove('va-prendre'); e.querySelector('span').textContent = ''; });
    document.querySelectorAll('.piece.remplacee, .piece.visee').forEach(d => d.classList.remove('remplacee', 'visee'));
    if (!ref || !ref.startsWith('k:') || pos < 0 || !G.players[MOI].active[pos]) { if (g) g.classList.remove('on'); return null; }
    const k = capOfRef(ref), c = G.players[MOI].active[pos];
    if (!k) { if (g) g.classList.remove('on'); return null; }
    const sansCible = NO_TARGET.includes(k.cap.id);
    const okF = !!actionPour(ref, pos, 'face'), okB = !sansCible && !!actionPour(ref, pos, 'biais');
    if (!okF && !okB) {
      // capacité d'un autre Type : on dit pourquoi, au-dessus de la créature
      if (!peutEquiper(k.cap, c.def)) {
        if (!g) { g = document.createElement('div'); g.id = 'pose-guide'; $('#scene').appendChild(g); }
        const [sx, sy, kk] = ecran(...L.slot[0][pos]);
        g.style.left = sx + 'px'; g.style.top = (sy - T.SLOT[1] / 2 * kk - 14) + 'px';
        g.innerHTML = `<div class="pills"><span class="non-type" style="--c:${COULEURS[c.def.type]}">Type incompatible</span></div><small>${c.def.nom} n'équipe que ${TYPES[c.def.type] ? TYPES[c.def.type].nom : ''} ou Neutre</small>`;
        g.classList.add('on');
      } else if (g) g.classList.remove('on');
      return null;
    }
    let sens = sansCible ? 'face' : sensSous(pos, x);
    if (sens === 'biais' && !okB) sens = 'face'; else if (sens === 'face' && !okF) sens = 'biais';
    // l'emplacement de capacité qu'elle va prendre sous la créature
    const capa = document.querySelector(`.emplacement[data-capa="${pos}${k.cap.cote}"]`);
    if (capa) { capa.classList.add('va-prendre'); capa.querySelector('span').textContent = k.cap.cote === 'G' ? 'Gauche' : 'Droite'; }
    const deja = c.slots[k.cap.cote];
    if (deja && deja.uid !== k.uid) { const d = pieces.get('k' + deja.uid); if (d) d.classList.add('remplacee'); }
    // la créature adverse visée
    if (!sansCible) { const t = G.players[ADV].active[sens === 'face' ? pos : 1 - pos]; if (t) { const d = pieces.get('c' + t.uid); if (d) d.classList.add('visee'); } }
    // les deux choix de sens au-dessus de l'emplacement
    if (!g) { g = document.createElement('div'); g.id = 'pose-guide'; $('#scene').appendChild(g); }
    const [sx, sy, kk] = ecran(...L.slot[0][pos]);
    g.style.left = sx + 'px'; g.style.top = (sy - T.SLOT[1] / 2 * kk - 14) + 'px';
    const fl = (s2) => s2 === 'face' ? '↑' : (pos === 0 ? '↗' : '↖');
    const pill = (s2, ok) => `<span class="${s2 === sens ? 'on' : ''} ${ok ? '' : 'non'}"><b>${fl(s2)}</b>${s2 === 'face' ? 'En face' : 'En biais'}</span>`;
    const remp = deja && deja.uid !== k.uid ? `<em>remplace ${deja.cap.nom}</em>` : '';
    g.innerHTML = sansCible ? `<div class="pills"><span class="on">Sans cible</span></div><small>Va à ${k.cap.cote === 'G' ? 'gauche' : 'droite'} sous ${c.def.nom}</small>${remp}`
      : `<div class="pills">${pos === 0 ? pill('face', okF) + pill('biais', okB) : pill('biais', okB) + pill('face', okF)}</div><small>Va à ${k.cap.cote === 'G' ? 'gauche' : 'droite'} sous ${c.def.nom}</small>${remp}`;
    g.classList.add('on');
    return sens;
  }
  function glisse(e) {
    if (!gl) return;
    const [x, y] = sceneXY(e);
    if (!gl.bouge && Math.hypot(x - gl.x0, y - gl.y0) < (e.pointerType === 'touch' ? 30 : 6)) return;   // au doigt : un toucher bouge toujours un peu
    if (!gl.bouge) { gl.bouge = true; $('#scene').classList.add('en-glisse'); gl.d.classList.add('glisse'); gl.d._leve = false; surligner(gl.s.ref); marquerOrdres(); }
    gl.d.style.transform = tf(x, y - (e.pointerType === 'touch' ? 110 : 0), gl.s.w, gl.s.h, (x - gl.x0) * .02, 1.1, false);   // au doigt : la carte reste visible au-dessus du doigt
    const pos = slotSous(x, y);
    surligner(gl.s.ref, pos);
    gl.sens = guide(gl.s.ref, pos, x);
  }
  function finGlisse(e) {
    window.removeEventListener('pointermove', glisse);
    window.removeEventListener('pointerup', finGlisse); window.removeEventListener('pointercancel', finGlisse);
    if (!gl) return;
    const { d, s, bouge, sens } = gl; gl = null;
    d.classList.remove('glisse'); $('#scene').classList.remove('en-glisse');
    surligner(null); guide(null); marquerOrdres();
    if (!bouge) { // simple clic : sélection
      if (s.ref && plan.some(pl => pl && pl.ref === s.ref)) return;
      choisie = choisie === s.ref ? null : s.ref;
      if (choisie) surligner(choisie);
      maj(); return;
    }
    const [x, y] = sceneXY(e);
    const pos = slotSous(x, y);
    if (pos < 0 || !placer(s.ref, pos, sens || undefined)) {
      if (pos < 0 && plan.some(pl => pl && pl.ref === s.ref)) { plan = plan.map(pl => pl && pl.ref === s.ref ? null : pl); Effets.son.pose(); }
      maj();
    }
  }

  // ---------- Décor fixe : emplacements dessinés ----------
  // Effet de terrain équipé par chaque joueur (boutique) : opts.terrains = [effet du joueur 0, effet du joueur 1]
  const terrain = (pi, cote) => typeof Terrains !== 'undefined' && opts.terrains ? Terrains.html(opts.terrains[pi], cote) : '';
  function decor() {
    const z = $('#emplacements'); z.innerHTML = '';
    const [tx, ty, tw, th] = L.tapis;
    z.insertAdjacentHTML('beforeend', `<div id="tapis" style="width:${tw}px;height:${th}px;transform:${tf(tx, ty, tw, th, 0, 1, true)};--c-moi:${coul(MOI)};--c-adv:${coul(ADV)}"><div class="moitie adv">${terrain(ADV, 'adv')}</div><div class="moitie moi">${terrain(MOI, 'moi')}</div></div>`);
    const box = (x, y, [w, h], txt, cls = '', attrs = '') => z.insertAdjacentHTML('beforeend',
      `<div class="emplacement ${cls}" ${attrs} style="width:${w}px;height:${h}px;transform:${tf(x, y, w, h, 0, 1, true)}"><span>${txt}</span></div>`);
    for (const pi of [MOI, ADV]) {
      const adv = pi === ADV, hc = adv ? 'haut' : '';
      [0, 1].forEach(pos => {
        const [x, y] = L.cre[V(pi)][pos];
        box(x, y, T.CRE, '', 'creature ' + hc);
        box(x - L.capDX, L.capY[V(pi)], T.CAP, '', 'capa ' + hc, adv ? '' : `data-capa="${pos}G"`);
        box(x + L.capDX, L.capY[V(pi)], T.CAP, '', 'capa ' + hc, adv ? '' : `data-capa="${pos}D"`);
        const [sx, sy] = L.slot[V(pi)][pos];
        box(sx, sy, T.SLOT, adv ? '' : 'Pose ta carte ici', 'jouee ' + hc, adv ? '' : `data-slot="${pos}"`);
        const [zx, zy] = L.safe[V(pi)][pos];
        box(zx, zy, T.SAFE, 'Zone safe', 'zone-safe ' + hc);
      });
      box(...L.grave[V(pi)], T.PILE, 'Cimetière', 'defausse ' + hc);
      [0, 1].forEach(i => box(...L.res[V(pi)][i], T.RES, '', 'reserve ' + hc));
      box(...L.pioche[V(pi)], T.PILE, 'Pioche', 'pioche ' + hc);
    }
    // clic sur un emplacement avec une carte sélectionnée
    z.querySelectorAll('[data-slot]').forEach(e => e.addEventListener('click', (ev) => { if (choisie && phase === 'programmation') { if (ev.pointerType === 'touch' || !clicSens) clicSens = guide(choisie, +e.dataset.slot, sceneXY(ev)[0]); placer(choisie, +e.dataset.slot, clicSens || undefined); surligner(null); } }));
  }

  // ---------- Fenêtre de choix (remplaçante, Bric-à-brac, Phalène…) ----------
  function fenetreChoix(titre, options, imgDe, etiquette) {
    return new Promise(res => {
      const v = document.createElement('div'); v.className = 'voile';
      v.innerHTML = `<div class="boite"><h2>${titre}</h2><p>Clique sur une carte.</p><div class="choix">${options.map((o, i) =>
        `<div class="option" data-i="${i}"><img src="${imgDe(o)}" alt="">${etiquette ? `<div class="etiquette">${etiquette(o)}</div>` : ''}</div>`).join('')}</div></div>`;
      document.body.appendChild(v);
      // le zoom de gauche passe dans la fenêtre : survoler une carte l'affiche avec ses infos
      const z = $('#zoom'), maison = z.parentNode;
      v.appendChild(z); z.classList.add('dans-voile'); z.classList.remove('on');
      v.querySelectorAll('.option').forEach(el => el.onmouseenter = () => {
        const o = options[+el.dataset.i];
        montrerZoom(imgDe(o), false, o && o.def ? 'c' + o.uid : o && o.cap ? 'k' + o.uid : null);
        Effets.son.survol();
      });
      v.querySelectorAll('.option').forEach(el => el.onmouseleave = zoomQuitte);
      v.querySelectorAll('.option').forEach(el => el.onclick = () => { Effets.son.pose(); z.classList.remove('on', 'dans-voile'); maison.appendChild(z); v.remove(); res(options[+el.dataset.i]); });
    });
  }
  function fenetreOuiNon(titre) {
    return new Promise(res => {
      const v = document.createElement('div'); v.className = 'voile';
      v.innerHTML = `<div class="boite"><h2>${titre}</h2><p></p><div class="choix"><button class="btn plein" data-v="1">Oui</button><button class="btn" data-v="0">Non</button></div></div>`;
      document.body.appendChild(v);
      v.querySelectorAll('button').forEach(b => b.onclick = () => { v.remove(); res(b.dataset.v === '1'); });
    });
  }
  // Chaque choix du tour a un numéro (le même chez les deux joueurs) : en ligne, il est transmis à l'autre.
  let nChoix = 0;
  function revelerOption(options, v) {
    const o = options[v.i];
    if (o && o.def && o.def.id === '?' && v.id && CRE[v.id]) o.def = CRE[v.id];   // créature cachée révélée par son propriétaire
    return o;
  }
  async function choix(pi, kind, options, msg, ctx, ouiNon) {
    const n = nChoix++;
    if (opts.choixDistant) {
      if (pi !== MOI) { legende(`${G.players[pi].name} choisit…`); const v = await opts.choixDistant(n, pi); legende(''); return ouiNon ? !!v.oui : revelerOption(options, v); }
      const deja = opts.choixDejaFait ? await opts.choixDejaFait(n) : null;
      if (deja) return ouiNon ? !!deja.oui : revelerOption(options, deja);
    } else if (pi !== MOI || opts.autoMoi) {
      return ouiNon ? opts.ouiNonAdversaire(pi, msg, ctx) : opts.choixAdversaire(pi, kind, options, msg, ctx);
    }
    let r;
    if (opts.autoMoi) r = ouiNon ? botYesNo(G, pi, ctx) : botChoose(G, pi, kind, options, ctx);   // tests automatiques
    else if (ouiNon) r = await fenetreOuiNon(msg);
    else if (options.length === 1) r = options[0];
    else if (kind === 'capacite') r = await fenetreChoix(msg, options, k => imageDe(k.cap.id));
    else r = await fenetreChoix(msg, options, c => imageDe(c.def.id), c => kind === 'cible' ? `${Math.max(0, remaining(c))}/${c.def.pv} PV` : (c.zone === 'safe' ? 'Zone safe' : 'Main') + ` · ${Math.max(0, remaining(c))}/${c.def.pv} PV`);
    if (opts.envoyerChoix) await opts.envoyerChoix(n, ouiNon ? { oui: r } : { i: options.indexOf(r), id: r.def ? r.def.id : r.cap ? r.cap.id : null });
    return r;
  }
  const io = {
    log: (s) => ecrireJournal(s),
    choose: (pi, kind, options, msg, ctx) => choix(pi, kind, options, msg, ctx, false),
    yesno: (pi, msg, ctx) => choix(pi, 'ouinon', null, msg, ctx, true),
    step: async (ev) => animerEtape(ev),
  };

  // ---------- Animation de chaque étape de la résolution ----------
  const centre = (key) => { const d = pieces.get(key); return d && d._spec ? ecranDe(d._spec) : null; };
  // Un effet ou un attribut s'active : la carte s'illumine, puis elle passe en grand à gauche avec ce qu'elle fait
  async function activation(t) {
    const cle = t.kuid && pieces.get('k' + t.kuid) ? 'k' + t.kuid : 'c' + t.uid;
    const d = pieces.get(cle);
    const pi = G.players.findIndex(p => p.creatures.some(c => c.uid === t.uid));
    const col = pi >= 0 ? coul(pi) : '#e9c27a';
    if (d) { d.style.setProperty('--c', col); d.classList.remove('s-active'); void d.offsetWidth; d.classList.add('s-active'); d.style.zIndex = 450; }
    const p = centre(cle);
    if (p) { Effets.onde(p[0], p[1], col); Effets.eclats(p[0], p[1], col, 22, .8); }
    Effets.son.retourne();
    await Effets.attendre(550);
    const nom = t.kind === 'attribut' ? (CRE[t.carte] || {}).nom : (CAP[t.carte] || {}).nom;
    const z = $('#zoom');
    clearTimeout(z._t);
    z.innerHTML = `<img src="${imageDe(t.carte)}" alt=""><div class="activation" style="--c:${col}"><small>${t.kind === 'attribut' ? 'Attribut' : 'Effet'} · ${nom || ''}</small><b>${t.quoi}</b></div>`;
    z.classList.remove('on', 'active', 'infos'); void z.offsetWidth; z.classList.add('on', 'active');
    Effets.son.soin();
    await Effets.attendre(1150);
    if (d) { d.classList.remove('s-active'); d.style.zIndex = ''; }
    z._t = setTimeout(() => z.classList.remove('on', 'active'), 900);
  }
  async function animerEtape(ev) {
    const trig = ev.trig || [];
    if (ev.type !== 'act') for (const t of trig) await activation(t);
    const lignes = (ev.text || '').split('\n').map(s => s.trim()).filter(Boolean);
    if (ev.type === 'act') {
      const acteur = pieces.get('c' + ev.actor);
      const pi = G.players.findIndex(p => p.creatures.some(c => c.uid === ev.actor));
      const col = COULEURS[G.players[pi].type];
      if (acteur) { acteur.style.setProperty('--c', col); acteur.classList.add('acteur'); acteur.style.zIndex = 400; }
      await Effets.attendre(380);
      for (const t of trig.filter(t => !t.apres)) await activation(t);
      legende(lignes[0] || '');
      const a = centre('c' + ev.actor), cible = ev.target ? centre('c' + ev.target) : null;
      if (a && cible) {
        await Effets.tir(a[0], a[1] + (pi === MOI ? -40 : 40), cible[0], cible[1], col);
        const dc = pieces.get('c' + ev.target);
        Effets.onde(cible[0], cible[1], col);
        if (ev.dmg > 0) {
          Effets.eclair(cible[0], cible[1]);
          Effets.eclats(cible[0], cible[1], col, 12 + ev.dmg * 8, .8 + ev.dmg * .25);
          Effets.nombre(cible[0], cible[1] - 30, '−' + ev.dmg);
          Effets.son.impact(ev.dmg);
          if (ev.dmg >= 3) Effets.secouer();
          if (dc) { dc.classList.remove('touchee'); void dc.offsetWidth; dc.classList.add('touchee'); }
        } else if (ev.dmg === 0) Effets.nombre(cible[0], cible[1] - 30, '0', 'zero');
        const c = G.players.flatMap(p => p.creatures).find(x => x.uid === ev.target);
        if (c) dmgVu.set(c.uid, c.dmg);
      }
      // KO
      for (const ko of ev.kos || []) {
        const d = pieces.get('c' + ko.uid), p = centre('c' + ko.uid);
        if (p) { Effets.eclats(p[0], p[1], '#ffffff', 50, 1.8); Effets.eclats(p[0], p[1], COULEURS[ko.def.type], 40, 1.4); Effets.onde(p[0], p[1], '#fff'); }
        Effets.son.ko(); Effets.secouer(true);
        if (d) { d.classList.add('ko'); pieces.delete('c' + ko.uid); setTimeout(() => d.remove(), 1500); }
        if (p) Effets.nombre(p[0], p[1], 'KO');
        dmgVu.delete(ko.uid);
      }
      for (const t of trig.filter(t => t.apres)) await activation(t);
      await Effets.attendre(ev.kos && ev.kos.length ? 900 : 520);
      if (acteur) { acteur.classList.remove('acteur'); }
      maj();
      await Effets.attendre(350);
      legende('');
      return;
    }
    if (ev.type === 'reveal') { maj(); await Effets.attendre(800); return; }
    if (ev.type === 'garde') { legende('Gardes'); Effets.son.garde(); maj(); await Effets.attendre(800); legende(''); return; }
    if (ev.type === 'switch') { legende(lignes[0] || 'Changement'); Effets.son.pose(); maj(); await Effets.attendre(900); legende(''); return; }
    if (ev.type === 'enter') { legende(lignes[0] || ''); Effets.son.pose(); maj(); await Effets.attendre(800); legende(''); return; }
    maj(); await Effets.attendre(400);
  }

  // ---------- Déroulé d'un tour ----------
  function depuisAction(a, pos) {
    if (!a || a.type === 'pass') return null;
    if (a.type === 'pose') return { k: a.card, sens: a.target, depuisSlot: true };
    const ob = a.type === 'order' ? `ordre_${pos + 1}${a.side}` : a.type === 'garde' ? (pos ? 'garde_b' : 'garde') : 'changement';
    return { ob, depuisSlot: true };
  }
  // L'adversaire a posé ses cartes (prog = son programme si on le connaît, sinon des dos)
  function adversairePret(prog) {
    [0, 1].forEach(pos => { planAdv[pos] = G.players[ADV].active[pos] ? (prog ? depuisAction(prog[pos], pos) : { inconnu: true }) : null; if (planAdv[pos]) planAdv[pos].depuisSlot = false; });
    if (phase === 'programmation') { Effets.son.pose(); maj(); aide('L\'adversaire a posé ses cartes.'); setTimeout(majColonne, 1500); }
  }

  async function nouveauTour() {
    plan = [null, null]; planAdv = [null, null]; reveles = false; choisie = null;
    if (opts.avantTour) await opts.avantTour(G);
    phase = 'programmation';
    maj();
    await Effets.bandeau(`TOUR ${G.turn + 1}`, coul(MOI));
    const sansChrono = typeof opts.sansChrono === 'function' ? opts.sansChrono(G) : !!opts.sansChrono;
    if (phase === 'programmation' && !sansChrono) lancerChrono();
    if (opts.preparerAdversaire) opts.preparerAdversaire(G);
    if (opts.autoMoi) setTimeout(pret, 2500);
  }

  // ---------- Chrono de 1 min 40 autour du bouton Prêt (indicatif : rien n'est joué à ta place) ----------
  const CHRONO_MS = 100000;
  let chrono = null;
  function lancerChrono() {
    arreterChrono();
    const a = $('#action');
    if (!$('#anneau-chrono')) a.insertAdjacentHTML('afterbegin', `<svg id="anneau-chrono" viewBox="0 0 186 186"><circle class="piste" cx="93" cy="93" r="86"/><circle class="reste" cx="93" cy="93" r="86"/></svg>`);
    void a.offsetWidth; a.classList.add('chrono');
    chrono = [
      setTimeout(() => { if (phase !== 'programmation') return; a.classList.add('chrono-alerte'); rappel('Plus que 30 secondes !'); Effets.son.garde(); }, CHRONO_MS - 30000),
      setTimeout(() => decompte(15), CHRONO_MS - 15000),
    ];
  }
  // 15 dernières secondes : gros compte à rebours, puis Prêt automatique (ce qui n'est pas posé passe)
  function decompte(n) {
    if (phase !== 'programmation' || !chrono) return;
    const a = $('#action');
    a.classList.add('chrono-fin');
    let d = a.querySelector('.decompte');
    if (!d) { a.insertAdjacentHTML('beforeend', '<div class="decompte"></div>'); d = a.querySelector('.decompte'); }
    if (n <= 0) { d.remove(); tempsEcoule(); return; }
    d.textContent = n; d.classList.remove('tic'); void d.offsetWidth; d.classList.add('tic');
    if (n <= 5) Effets.son.survol();
    chrono.push(setTimeout(() => decompte(n - 1), 1000));
  }
  function tempsEcoule() {
    if (phase !== 'programmation') return;
    if (gl) { window.removeEventListener('pointermove', glisse); gl.d.classList.remove('glisse'); gl = null; $('#scene').classList.remove('en-glisse'); guide(null); surligner(null); }
    Effets.son.erreur();
    aide('Temps écoulé !');
    pret();
  }
  function arreterChrono() {
    if (chrono) chrono.forEach(clearTimeout);
    const d = $('#action .decompte'); if (d) d.remove();
    chrono = null;
    $('#action').classList.remove('chrono', 'chrono-alerte', 'chrono-fin');
    const r = $('#action .rappel'); if (r) r.remove();
  }
  function rappel(txt) {
    const a = $('#action'); const old = a.querySelector('.rappel'); if (old) old.remove();
    a.insertAdjacentHTML('beforeend', `<div class="rappel">${txt}</div>`);
    const r = a.querySelector('.rappel'); setTimeout(() => { r.classList.add('sort'); setTimeout(() => r.remove(), 400); }, 3500);
  }

  async function pret() {
    if (phase !== 'programmation') return;
    // partie guidée : la carte attendue n'est pas posée
    if (opts.verifier && !opts.autoMoi) { const m = opts.verifier(plan, G); if (m) { Effets.son.erreur(); aide(m); return; } }
    arreterChrono();
    phase = 'resolution';
    choisie = null;
    const mien = opts.autoMoi ? botProgram(G, MOI) : [0, 1].map(pos => G.players[MOI].active[pos] ? (plan[pos] ? plan[pos].action : { type: 'pass' }) : null);
    maj();
    aide('En attente de l\'adversaire…');
    const progs = await opts.envoyer(mien);   // [programme du joueur 0, programme du joueur 1]
    // en ligne, mes capacités posées changent de numéro : on suit la carte
    plan.forEach(pl => {
      if (!pl || !pl.ref.startsWith('k:') || !pl.action.card) return;
      const neuf = 'k:' + pl.action.card.uid;
      if (neuf !== pl.ref) { const d = pieces.get('k' + pl.ref.slice(2)); if (d) { pieces.delete('k' + pl.ref.slice(2)); pieces.set('k' + pl.action.card.uid, d); d.dataset.key = 'k' + pl.action.card.uid; } pl.ref = neuf; }
    });
    planAdv = [0, 1].map(pos => depuisAction(progs[ADV][pos], pos));
    reveles = false;
    maj();
    await Effets.attendre(300);
    // Révélation simultanée
    await Effets.bandeau('RÉVÉLATION', '#ffffff');
    reveles = true;
    document.querySelectorAll('.piece').forEach(d => d.classList.add('retourne'));
    Effets.son.retourne();
    maj();
    await Effets.attendre(900);
    document.querySelectorAll('.piece.retourne').forEach(d => d.classList.remove('retourne'));
    aide('');
    nChoix = 0;
    const avant = opts.avantResolution ? opts.avantResolution(G) : null;
    try { await resolveTurn(G, progs, io); }
    finally { if (opts.apresCalcul) opts.apresCalcul(G); }
    plan = [null, null]; planAdv = [null, null]; reveles = false;
    phase = G.over ? 'fin' : 'attente';
    maj();
    if (opts.apresResolution) { aide('Synchronisation…'); await opts.apresResolution(G, avant); aide(''); }
    await Effets.attendre(400);
    if (G.over) return finDePartie();
    nouveauTour();
  }

  function finDePartie() {
    arreterChrono();
    const gagne = G.winner === MOI && !opts.titreFin;
    if (gagne) Effets.son.victoire();
    // écran de fin : résultat, carte MVP, chiffres, Revanche / Rejouer (js/bilan.js)
    const v = Bilan.ecranFin(G, MOI, opts);
    document.body.appendChild(v);
    v.querySelector('#rejouer').onclick = () => opts.rejouer ? opts.rejouer() : location.reload();
    const rv = v.querySelector('#revanche'); if (rv) rv.onclick = () => opts.revanche(v.querySelector('.boite'), rv);
    if (opts.apresFin) opts.apresFin(v.querySelector('.boite'));
    if (typeof Emotes !== 'undefined' && Emotes.actif()) Emotes.ecranFin(v.querySelector('.boite'));   // GG, Bien joué, Merci
    if (gagne) { const t = setInterval(() => Effets.eclats(200 + Math.random() * 1000, 100 + Math.random() * 500, Object.values(COULEURS)[Math.floor(Math.random() * 5)], 30, 1.5), 300); setTimeout(() => clearInterval(t), 4000); }
  }

  // ---------- Mise à l'échelle ----------
  function echelle() {
    // taille réelle de l'écran (sur téléphone, innerWidth peut être faussé par ce qui dépasse)
    const vv = window.visualViewport, w = vv ? vv.width : document.documentElement.clientWidth, h = vv ? vv.height : document.documentElement.clientHeight;
    const s = Math.min(w / 1600, h / 900);
    $('#scene').style.transform = `translate(-50%, -50%) scale(${s})`;
    const avant = document.body.classList.contains('petit-ecran');
    document.body.classList.toggle('petit-ecran', s < .62);   // téléphone : textes et boutons du plateau agrandis (css/mobile.css)
    if (G && avant !== (s < .62)) maj();
  }

  function demarrer(g, options) {
    G = g; opts = options;
    MOI = options.moi || 0; ADV = 1 - MOI;
    decor(); echelle(); addEventListener('resize', echelle);
    if (window.visualViewport) visualViewport.addEventListener('resize', echelle);
    $('#pret').onclick = pret;
    $('#son').onclick = () => { $('#son').classList.toggle('coupe', Effets.basculerSon()); };
    $('#son').classList.toggle('coupe', Effets.estMuet());
    $('#vitesse').onclick = () => { Effets.vitesse = Effets.vitesse === 1 ? .5 : Effets.vitesse === .5 ? 2 : 1; $('#vitesse').querySelector('b').textContent = { 1: '×1', .5: '×2', 2: '×½' }[Effets.vitesse]; };
    $('#zoom').innerHTML = '';
    if ($('#btn-journal')) $('#btn-journal').onclick = () => $('#tiroir').classList.toggle('ouvert');
    G.players.forEach(p => p.creatures.forEach(c => dmgVu.set(c.uid, c.dmg)));
    ecrireJournal(`${G.players[MOI].name} (${TYPES[G.players[MOI].type].nom}) contre ${G.players[ADV].name} (${TYPES[G.players[ADV].type].nom}).`, 'tour');
    if (opts.reprise) opts.reprise(G, { pret: () => { phase = 'programmation'; return pret(); } }); else nouveauTour();
  }

  return { demarrer, echelle, adversairePret, maj: () => maj(), finDePartie: (msg, titre) => { phase = 'fin'; if (msg) opts.messageFin = msg; if (titre) opts.titreFin = titre; const z = $('#zoom'); if (z && z.closest('.voile')) { z.classList.remove('on', 'dans-voile'); $('#scene').appendChild(z); } document.querySelectorAll('.voile').forEach(v => v.remove()); finDePartie(); }, journal: ecrireJournal, nouveauTour: () => nouveauTour(), lignesTour: () => (G.log || []) };
})();
