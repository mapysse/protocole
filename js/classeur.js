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
          <div class="loupe-carte"><div class="tilt"><img src="${imageDe(f.id)}" alt=""><i class="reflet"></i></div></div>
          <div class="loupe-fiche">
            <span class="pastille">${f.cat} · ${TYPES[f.type] ? TYPES[f.type].nom : 'Neutre'}</span>
            <h2>${f.nom}</h2>
            ${f.stats.length ? `<div class="loupe-stats">${f.stats.map(([v2, t, c]) => `<div class="s-${c}"><b>${v2}</b><small>${t}</small></div>`).join('')}</div>` : ''}
            ${f.texte ? `<div class="loupe-texte"><small>${f.label}</small>${f.texte}</div>` : `<div class="loupe-texte vide"><small>${f.label}</small>Aucun</div>`}
            <p class="loupe-note">${f.note}</p>
            ${extra ? extra(f.id) : ''}
            <p class="loupe-aide">${liste.length > 1 ? `${i + 1} / ${liste.length} · ← → pour naviguer · ` : ''}Échap pour fermer</p>
          </div>
        </div>
        <button class="loupe-nav suiv" aria-label="Suivante" ${liste.length < 2 ? 'hidden' : ''}><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button>
        <button class="loupe-fermer" aria-label="Fermer"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
      v.querySelector('.loupe-fond').onclick = fermer; v.querySelector('.loupe-fermer').onclick = fermer;
      v.querySelector('.prec').onclick = () => aller(-1); v.querySelector('.suiv').onclick = () => aller(1);
      inclinable(v.querySelector('.loupe-carte'), 14);
      if (Loupe.surRendu) Loupe.surRendu(v, f.id);
    };
    const aller = (d) => { i = (i + d + liste.length) % liste.length; Effets.son.retourne(); rendre(d); };
    const touche = (e) => { if (e.key === 'Escape') fermer(); if (e.key === 'ArrowRight') aller(1); if (e.key === 'ArrowLeft') aller(-1); };
    const fermer = () => { v.classList.remove('on'); document.removeEventListener('keydown', touche); setTimeout(() => { if (!v.classList.contains('on')) v.innerHTML = ''; }, 300); };
    document.addEventListener('keydown', touche);
    rendre(); requestAnimationFrame(() => v.classList.add('on'));
    Effets.son.retourne();
    return { rafraichir: () => rendre() };
  },
};

// Inclinaison 3D + reflet qui suit la souris
function inclinable(el, fort = 10) {
  const t = el.querySelector('.tilt') || el;
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    t.style.transform = `perspective(900px) rotateY(${(x - .5) * fort}deg) rotateX(${(.5 - y) * fort}deg) scale(1.02)`;
    t.style.setProperty('--gx', x * 100 + '%'); t.style.setProperty('--gy', y * 100 + '%');
  });
  el.addEventListener('pointerleave', () => { t.style.transform = ''; });
}

// Vignette de carte (classeur, éditeur)
function vignette(id, attrs = '') {
  const f = ficheCarte(id);
  return `<div class="vignette" data-id="${id}" style="--c:${COULEURS[f.type] || 'var(--or)'}" ${attrs}><div class="tilt"><img src="${imageDe(id)}" alt="${f.nom}" loading="lazy"><i class="reflet"></i></div><span class="v-nom">${f.nom}</span></div>`;
}

// ----- Page Classeur -----
if (document.body.dataset.page === 'classeur') (() => {
  const $ = (s) => document.querySelector(s);
  const etat = { type: 'tous', cat: 'tout', q: '', tri: 'type' };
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
    let l = toutes().filter(x => (etat.type === 'tous' || x.type === etat.type) && (etat.cat === 'tout' || x.cat === etat.cat) && (!q || norm(x.nom + ' ' + x.txt).includes(q)));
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
      v.onclick = () => Loupe.ouvrir(v.dataset.id, ids);
    });
  }
  $('#filtres-types').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; etat.type = b.dataset.t; document.querySelectorAll('#filtres-types button').forEach(x => x.classList.toggle('on', x === b)); rendre(); };
  $('#filtres-cat').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; etat.cat = b.dataset.c; document.querySelectorAll('#filtres-cat button').forEach(x => x.classList.toggle('on', x === b)); rendre(); };
  $('#recherche').oninput = (e) => { etat.q = e.target.value; rendre(); };
  $('#tri').onchange = (e) => { etat.tri = e.target.value; rendre(); };
  rendre();
})();
