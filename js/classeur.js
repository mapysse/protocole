// ===== Classeur : toutes les cartes, filtres, loupe =====
const BASE_CARTES = [
  { id: 'garde', nom: 'Garde', texte: 'Les capacités qui visent cette créature ce tour sont bloquées. Pas de Garde deux tours de suite sur la même créature.' },
  { id: 'changement', nom: 'Changement', texte: 'Échange une créature du terrain avec une créature de ta main. Un seul par tour.' },
  { id: 'ordre_1G', nom: 'Ordre 1 · gauche', texte: 'La créature 1 utilise sa capacité de gauche.' },
  { id: 'ordre_1D', nom: 'Ordre 1 · droite', texte: 'La créature 1 utilise sa capacité de droite.' },
  { id: 'ordre_2G', nom: 'Ordre 2 · gauche', texte: 'La créature 2 utilise sa capacité de gauche.' },
  { id: 'ordre_2D', nom: 'Ordre 2 · droite', texte: 'La créature 2 utilise sa capacité de droite.' },
];

// Fiche d'une carte (partagée avec l'éditeur de decks)
function ficheCarte(id) {
  const c = CRE[id], k = CAP[id], b = BASE_CARTES.find(x => x.id === id);
  if (b) return { id, nom: b.nom, type: 'neutre', cat: 'Carte de base', stats: [], texte: b.texte, label: 'Règle', note: 'Toujours dans ta main, dans tous les decks.' };
  const T = TYPES[(c || k).type], tn = T ? T.nom : 'Neutre';
  if (c) return { id, nom: c.nom, type: c.type, cat: 'Créature', stats: [[c.pv, 'PV', 'pv'], [c.vit, 'Vitesse', 'vit']], texte: c.attr, label: 'Attribut',
    note: `Équipe les capacités <b style="color:${COULEURS[c.type]}">${tn}</b> et Neutres.` };
  return { id, nom: k.nom, type: k.type, cat: 'Capacité', stats: [[k.dmg, k.dmg > 1 ? 'Dégâts' : 'Dégât', 'dmg'], [(k.init > 0 ? '+' : '') + k.init, 'Vitesse', 'vit'], [k.cote === 'G' ? '◀' : '▶', k.cote === 'G' ? 'Gauche' : 'Droite', 'cote']],
    texte: k.effet, label: 'Effet', note: k.type === 'neutre' ? 'Neutre : toutes les créatures peuvent l\'équiper.' : `Seules les créatures <b style="color:${COULEURS[k.type]}">${tn}</b> peuvent l'équiper.` };
}

// Loupe : grande carte inclinable + fiche. liste = ids pour naviguer avec ← →
const Loupe = {
  ouvrir(id, liste = [id], extra) {
    let v = document.querySelector('.loupe');
    if (!v) { v = document.createElement('div'); v.className = 'loupe'; document.body.appendChild(v); }
    let i = Math.max(0, liste.indexOf(id));
    const rendre = (sens = 0) => {
      const f = ficheCarte(liste[i]);
      v.style.setProperty('--c', COULEURS[f.type] || 'var(--or)');
      v.innerHTML = `<div class="loupe-fond"></div>
        <button class="loupe-nav prec" aria-label="Précédente" ${liste.length < 2 ? 'hidden' : ''}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button>
        <div class="loupe-corps ${sens ? (sens > 0 ? 'de-droite' : 'de-gauche') : ''}">
          <div class="loupe-carte"><div class="tilt"><img src="${imageDe(f.id)}" alt=""><i class="reflet"></i>${typeof Collection !== 'undefined' && Collection.brillant(f.id) ? '<i class="holo"></i>' : ''}</div></div>
          <div class="loupe-fiche">
            <span class="pastille">${f.cat} · ${TYPES[f.type] ? TYPES[f.type].nom : 'Neutre'}</span>${typeof gemmeRarete === 'function' ? gemmeRarete(f.id, true) : ''}
            <h2>${f.nom}</h2>
            ${f.stats.length ? `<div class="loupe-stats">${f.stats.map(([v2, t, c]) => `<div class="s-${c}"><b>${v2}</b><small>${t}</small></div>`).join('')}</div>` : ''}
            ${f.texte ? `<div class="loupe-texte"><small>${f.label}</small>${f.texte}</div>` : `<div class="loupe-texte vide"><small>${f.label}</small>Aucun</div>`}
            <p class="loupe-note">${f.note}</p>
            ${extra ? extra(f.id) : ''}
            <p class="loupe-aide">${liste.length > 1 ? `${i + 1} / ${liste.length} · ← → pour naviguer · ` : ''}Échap pour fermer</p>
            <p class="loupe-aide-tactile">${liste.length > 1 ? 'Glisse la carte pour passer à la suivante' : ''}</p>
          </div>
        </div>
        <button class="loupe-nav suiv" aria-label="Suivante" ${liste.length < 2 ? 'hidden' : ''}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button>
        ${liste.length > 1 ? `<span class="loupe-compteur">${i + 1} / ${liste.length}</span>` : ''}
        <button class="loupe-fermer" aria-label="Fermer"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
      v.querySelector('.loupe-fond').onclick = fermer; v.querySelector('.loupe-fermer').onclick = fermer;
      v.querySelector('.prec').onclick = () => aller(-1); v.querySelector('.suiv').onclick = () => aller(1);
      inclinable(v.querySelector('.loupe-carte'), 14);
      if (liste.length > 1) glisser(v.querySelector('.loupe-carte'), aller);
      if (Loupe.surRendu) Loupe.surRendu(v, f.id);
    };
    const aller = (d) => { i = (i + d + liste.length) % liste.length; Effets.son.retourne(); rendre(d); };
    const touche = (e) => { if (e.key === 'Escape') fermer(); if (e.key === 'ArrowRight') aller(1); if (e.key === 'ArrowLeft') aller(-1); };
    const fermer = () => { v.classList.remove('on'); document.documentElement.classList.remove('loupe-ouverte'); document.removeEventListener('keydown', touche); setTimeout(() => { if (!v.classList.contains('on')) v.innerHTML = ''; }, 300); };
    document.addEventListener('keydown', touche);
    rendre(); requestAnimationFrame(() => v.classList.add('on'));
    document.documentElement.classList.add('loupe-ouverte');   // la page derrière ne défile plus (téléphone)
    Effets.son.retourne();
    return { rafraichir: () => rendre() };
  },
};

// Glisser du doigt à gauche ou à droite sur la carte : carte suivante ou précédente
function glisser(el, aller) {
  let x0 = null, y0 = 0;
  el.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) aller(dx < 0 ? 1 : -1);
  }, { passive: true });
}

// Inclinaison 3D + reflet qui suit la souris (pas au doigt : sur téléphone la carte doit rester droite)
function inclinable(el, fort = 10) {
  const t = el.querySelector('.tilt') || el;
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    t.style.transform = `perspective(900px) rotateY(${(x - .5) * fort}deg) rotateX(${(.5 - y) * fort}deg) scale(1.02)`;
    t.style.setProperty('--gx', x * 100 + '%'); t.style.setProperty('--gy', y * 100 + '%');
  });
  el.addEventListener('pointerleave', () => { t.style.transform = ''; });
}

// Vignette de carte (classeur, éditeur)
function vignette(id, attrs = '') {
  const f = ficheCarte(id);
  const col = typeof Collection !== 'undefined' && Collection.pret && rarete(id) !== null;
  const etat = col ? `${Collection.brillant(id) ? ' data-brillant' : ''}${Collection.possede(id) ? '' : ' data-manque'}` : '';
  const n = col ? Collection.n(id) : 0;
  return `<div class="vignette" data-id="${id}" style="--c:${COULEURS[f.type] || 'var(--or)'}"${etat} ${attrs}><div class="tilt"><img src="${imageDe(id)}" alt="${f.nom}" loading="lazy"><i class="reflet"></i>${col && Collection.brillant(id) ? '<i class="holo"></i>' : ''}</div>${typeof gemmeRarete === 'function' ? gemmeRarete(id) : ''}${col && n > 1 ? `<span class="v-ex" title="${n} exemplaires">${n}</span>` : ''}${col && !n ? '<span class="v-cadenas"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></span>' : ''}<span class="v-nom">${f.nom}</span></div>`;
}

// ----- Page Classeur -----
if (document.body.dataset.page === 'classeur') (() => {
  const $ = (s) => document.querySelector(s);
  const etat = { type: 'tous', cat: 'tout', q: '', tri: 'type', miennes: false };
  const types = Object.keys(TYPES);
  const toutes = () => [
    ...types.flatMap(t => TYPES[t].creatures.map(c => ({ id: c.id, type: t, cat: 'creature', nom: c.nom, dmg: -1, vit: c.vit, pv: c.pv, txt: c.attr }))),
    ...types.flatMap(t => TYPES[t].caps.map(k => ({ id: k.id, type: t, cat: 'capacite', nom: k.nom, dmg: k.dmg, vit: k.init, txt: k.effet }))),
    ...BASE_CARTES.map(b => ({ id: b.id, type: 'base', cat: 'base', nom: b.nom, dmg: -1, vit: -9, txt: b.texte })),
  ];
  const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  $('#filtres-types').innerHTML = [['tous', 'Tous', 'var(--or)'], ...types.map(t => [t, TYPES[t].nom, COULEURS[t]]), ['base', 'Base', 'var(--doux)']]
    .map(([k, n, c]) => `<button data-t="${k}" style="--c:${c}" class="${k === etat.type ? 'on' : ''}"><i></i>${n}</button>`).join('');

  function rendre() {
    const q = norm(etat.q);
    let l = toutes().filter(x => (etat.type === 'tous' || x.type === etat.type) && (etat.cat === 'tout' || x.cat === etat.cat) && (!q || norm(x.nom + ' ' + x.txt).includes(q))
      && (!etat.miennes || Collection.possede(x.id)));
    if (etat.tri === 'rarete') l.sort((a, b) => (rarete(b.id) ?? -1) - (rarete(a.id) ?? -1) || a.nom.localeCompare(b.nom));
    majProgression();
    if (etat.tri === 'dmg') l.sort((a, b) => b.dmg - a.dmg || a.nom.localeCompare(b.nom));
    if (etat.tri === 'vit') l.sort((a, b) => b.vit - a.vit || a.nom.localeCompare(b.nom));
    if (etat.tri === 'nom') l.sort((a, b) => a.nom.localeCompare(b.nom));
    $('#compte').textContent = `${l.length} carte${l.length > 1 ? 's' : ''}`;
    const ids = l.map(x => x.id);
    let html = '';
    if (etat.tri === 'type') {
      for (const t of [...types, 'base']) {
        const g = l.filter(x => x.type === t); if (!g.length) continue;
        const T = TYPES[t];
        html += `<section class="famille" style="--c:${COULEURS[t] || 'var(--doux)'}"><header><h2>${T ? T.nom : 'Cartes de base'}</h2>${T && T.arch ? `<span>${T.arch.titre}</span>` : '<span>Toujours en main</span>'}<em>${g.length}</em></header>
          <div class="grille">${g.map(x => vignette(x.id)).join('')}</div></section>`;
      }
    } else html = `<div class="grille">${l.map(x => vignette(x.id)).join('')}</div>`;
    $('#cartes').innerHTML = html || '<p class="vide">Aucune carte ne correspond.</p>';
    $('#cartes').querySelectorAll('.vignette').forEach((v, n) => {
      v.style.setProperty('--d', Math.min(n, 30) * 18 + 'ms');
      inclinable(v);
      v.onclick = () => { loupe = Loupe.ouvrir(v.dataset.id, ids, actionsCollection); };
    });
  }

  // ----- Ma collection : progression, échanges, brillants -----
  let loupe = null;
  function majProgression() {
    const el = $('#progression'); if (!el) return;
    if (!Collection.pret) { el.innerHTML = sb ? '' : ''; el.hidden = true; return; }
    const p = Collection.progression(); el.hidden = false;
    el.innerHTML = `<div class="prog-total"><b>${p.possedees}</b><span>/ ${p.total} cartes</span>${p.brillantes ? `<em>✦ ${p.brillantes} brillante${p.brillantes > 1 ? 's' : ''}</em>` : ''}</div>
      <div class="prog-barres">${p.parRarete.map(r => `<div class="prog-r" style="--r:${r.c}" title="${r.nom} : ${r.possedees} / ${r.total}"><i style="width:${r.total ? r.possedees / r.total * 100 : 0}%"></i><span>${r.nom}</span><b>${r.possedees}/${r.total}</b></div>`).join('')}</div>`;
  }
  function actionsCollection(id) {
    if (!Collection.pret || rarete(id) === null) return '';
    const n = Collection.n(id), trop = Collection.enTrop(id), assez = trop >= PACK.echange, br = Collection.brillant(id);
    const cibles = assez ? Collection.ciblesEchange(id) : [];
    return `<div class="loupe-col">
      <div class="lc-tete"><b>${n ? `${n} exemplaire${n > 1 ? 's' : ''}` : 'Pas encore à toi'}</b>${br ? '<span class="lc-br">✦ Brillante</span>' : ''}</div>
      ${n ? `<div class="lc-jauge"><i style="width:${Math.min(100, trop / PACK.echange * 100)}%"></i><span>${Math.min(trop, PACK.echange)} / ${PACK.echange} en trop</span></div>
      <div class="lc-actions">
        <button class="btn" data-act="echange" ${assez && cibles.length ? '' : 'disabled'}>⇄ Échanger (5)</button>
        <button class="btn plein" data-act="brillant" ${assez && !br ? '' : 'disabled'}>✦ Rendre brillante (5)</button>
      </div>
      <p class="lc-aide">${br ? 'Cette carte brille déjà.' : assez ? 'Tu gardes toujours au moins 1 exemplaire.' : `Encore ${PACK.echange - trop} exemplaire${PACK.echange - trop > 1 ? 's' : ''} en trop pour échanger ou faire briller.`}</p>
      <div class="lc-cibles" hidden><small>Choisis la carte que tu veux (${RARETES[rarete(cibles[0] || id)].nom.toLowerCase()}) :</small><div>${cibles.map(c => `<button class="lc-cible" data-cible="${c}" title="${(CRE[c] || CAP[c]).nom}" style="background-image:url(${imageDe(c)})"></button>`).join('')}</div></div>`
      : '<p class="lc-aide">Ouvre des packs dans l\'onglet Ouverture pour l\'obtenir.</p>'}
    </div>`;
  }
  Loupe.surRendu = (v, id) => {
    const b = (k) => v.querySelector(`[data-act="${k}"]`);
    if (b('echange')) b('echange').onclick = () => { const c = v.querySelector('.lc-cibles'); c.hidden = !c.hidden; Effets.son.retourne(); };
    v.querySelectorAll('.lc-cible').forEach(x => x.onclick = async () => {
      if (!x.classList.contains('sur')) { v.querySelectorAll('.lc-cible').forEach(y => y.classList.remove('sur')); x.classList.add('sur'); toast(`Clique encore pour échanger 5 ${(CRE[id] || CAP[id]).nom} contre ${(CRE[x.dataset.cible] || CAP[x.dataset.cible]).nom}.`); return; }
      try { await Collection.echanger(id, x.dataset.cible); Effets.son.victoire(); toast(`${(CRE[x.dataset.cible] || CAP[x.dataset.cible]).nom} rejoint ta collection !`); rendre(); loupe && loupe.rafraichir(); }
      catch (e) { Effets.son.erreur(); toast(e.message, true); }
    });
    if (b('brillant')) b('brillant').onclick = async () => {
      const x = b('brillant');
      if (!x.classList.contains('sur')) { x.classList.add('sur'); x.textContent = 'Sûr ? 5 exemplaires'; return; }
      try { await Collection.rendreBrillante(id); Effets.son.victoire(); v.querySelector('.loupe-carte').classList.add('eclat'); toast('Ta carte brille !'); rendre(); setTimeout(() => loupe && loupe.rafraichir(), 650); }
      catch (e) { Effets.son.erreur(); toast(e.message, true); }
    };
  };
  $('#filtres-types').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; etat.type = b.dataset.t; document.querySelectorAll('#filtres-types button').forEach(x => x.classList.toggle('on', x === b)); rendre(); };
  $('#filtres-cat').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; etat.cat = b.dataset.c; document.querySelectorAll('#filtres-cat button').forEach(x => x.classList.toggle('on', x === b)); rendre(); };
  $('#recherche').oninput = (e) => { etat.q = e.target.value; rendre(); };
  $('#tri').onchange = (e) => { etat.tri = e.target.value; rendre(); };
  $('#miennes').onchange = (e) => { etat.miennes = e.target.checked; rendre(); };
  rendre();
  Collection.charger().then(() => { $('#bascule-miennes').hidden = !Collection.pret; rendre(); }).catch(() => {});
})();
