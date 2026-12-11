// ===== Page Decks : liste + éditeur =====
(() => {
  const $ = (s) => document.querySelector(s);
  const types = Object.keys(TYPES);
  let mes = [], deck = null, sale = false;                 // sale = modifié depuis la dernière sauvegarde
  const filtre = { type: 'tous', cat: 'creature', q: '' };
  const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const nb = (id) => deck.capacites.filter(x => x === id).length;

  // ---------- Liste des decks ----------
  function rendreListe() {
    const ligne = (d) => {
      const ok = Decks.jouable(d);
      return `<button class="deck-ligne ${deck && deck.id === d.id ? 'on' : ''}" data-d="${d.id}">
        <span class="mini-cres">${d.creatures.slice(0, 4).map(id => `<i style="background-image:url(${imageDe(id)});--c:${COULEURS[CRE[id].type]}"></i>`).join('')}</span>
        <span class="dl-nom">${d.nom}</span>
        <span class="dl-types">${Decks.types(d).map(t => `<b style="--c:${COULEURS[t]}" title="${TYPES[t].nom}"></b>`).join('')}<em class="${ok ? 'ok' : 'ko'}">${ok ? 'Jouable' : 'Incomplet'}</em></span></button>`;
    };
    $('#liste-decks').innerHTML = `<button class="btn plein nouveau" id="nouveau">+ Nouveau deck</button>
      <h4>Mes decks <span>${mes.length}</span></h4>${mes.length ? mes.map(ligne).join('') : '<p class="vide-liste">Aucun deck pour l\'instant. Crée le tien, ou pars d\'un deck de départ.</p>'}
      <h4>Decks de départ</h4>${Decks.base().map(ligne).join('')}`;
    $('#nouveau').onclick = () => quitterSi(() => ouvrir({ id: null, nom: 'Nouveau deck', creatures: [], capacites: [] }));
    document.querySelectorAll('[data-d]').forEach(b => b.onclick = () => quitterSi(() => {
      const d = [...mes, ...Decks.base()].find(x => String(x.id) === b.dataset.d);
      ouvrir(JSON.parse(JSON.stringify(d)));
    }));
  }
  // Modifications non enregistrées : un premier clic prévient, le second quitte sans enregistrer
  let prevenu = 0;
  const quitterSi = (f) => {
    if (sale && Date.now() - prevenu > 4000) { prevenu = Date.now(); Effets.son.erreur(); toast('Deck pas enregistré : clique encore pour quitter sans enregistrer.', true); return; }
    prevenu = 0; f();
  };

  function ouvrir(d) { deck = d; sale = false; rendreListe(); rendreDeck(); rendreCollection(); Effets.son.retourne(); }

  // ---------- Téléphone : barre du deck ouvert, collée en bas de l'écran ----------
  // Montre où en est le deck pendant qu'on parcourt les cartes, et saute entre le deck et les cartes.
  function majBarre() {
    let b = $('#deck-barre');
    if (!b) {
      b = document.createElement('div'); b.id = 'deck-barre'; document.body.appendChild(b);
      b.onclick = (e) => {
        const v = e.target.closest('[data-vers]'); if (!v) return;
        const cible = $(v.dataset.vers), haut = cible.getBoundingClientRect().top + scrollY - 70;
        scrollTo({ top: haut, behavior: 'smooth' });
      };
    }
    document.body.classList.toggle('deck-ouvert', !!deck);
    if (!deck) { b.innerHTML = ''; return; }
    const nc = deck.creatures.length, nk = deck.capacites.length, ok = Decks.problemes(deck).length === 0;
    b.innerHTML = `<button data-vers="#deck" class="db-deck"><b>${deck.nom.replace(/[<>&]/g, "")}</b><span><em class="${nc === DECK.creatures ? 'ok' : ''}">${nc}/${DECK.creatures}</em> créatures · <em class="${nk === DECK.capacites ? 'ok' : ''}">${nk}/${DECK.capacites}</em> capacités${sale ? ' · <i>non enregistré</i>' : ok ? ' · <u>jouable</u>' : ''}</span></button>
      <button class="btn" data-vers=".collection">Cartes</button>`;
  }

  // ---------- Le deck ouvert ----------
  function rendreDeck() {
    const el = $('#deck');
    majBarre();
    if (!deck) { el.innerHTML = '<p class="vide">Choisis un deck à gauche.</p>'; return; }
    const permis = Decks.typesPermis(deck);
    const pb = Decks.problemes(deck);
    const caps = [...new Set(deck.capacites)].sort((a, b) => types.indexOf(CAP[a].type) - types.indexOf(CAP[b].type) || CAP[a].nom.localeCompare(CAP[b].nom));
    const jauge = (n, max) => `<span class="jauge ${n === max ? 'plein' : n > max ? 'trop' : ''}"><i style="width:${Math.min(100, n / max * 100)}%"></i></span>`;
    el.innerHTML = `
      <div class="deck-tete">
        <input id="nom-deck" maxlength="30" value="${deck.nom.replace(/"/g, '&quot;')}" ${deck.base ? 'disabled' : ''}>
        <div class="deck-actions">
          ${deck.base ? '<button class="btn plein" id="copier">Copier pour modifier</button>' : `<button class="btn plein" id="sauver" ${sale ? '' : 'disabled'}>${sale ? 'Enregistrer' : 'Enregistré'}</button>
          ${deck.id ? '<button class="btn icone" id="dupliquer" title="Dupliquer">⧉</button><button class="btn icone danger" id="supprimer" title="Supprimer">🗑</button>' : ''}`}
        </div>
      </div>
      <div class="sous-titre-deck"><span>Créatures</span><b>${deck.creatures.length} / ${DECK.creatures}</b>${jauge(deck.creatures.length, DECK.creatures)}</div>
      <div class="emplacements-cre">${[0, 1, 2, 3].map(i => { const id = deck.creatures[i]; return id
        ? `<button class="cre-pose" data-retire-c="${id}" style="--c:${COULEURS[CRE[id].type]}" title="Retirer ${CRE[id].nom}"><img src="${imageDe(id)}" alt=""><span>${CRE[id].nom}</span><i>✕</i></button>`
        : `<div class="cre-vide">${i + 1}</div>`; }).join('')}</div>
      <div class="sous-titre-deck"><span>Capacités</span><b>${deck.capacites.length} / ${DECK.capacites}</b>${jauge(deck.capacites.length, DECK.capacites)}</div>
      <div class="liste-caps">${caps.length ? caps.map(id => { const k = CAP[id], n = nb(id), hors = !permis.has(k.type);
        return `<div class="cap-ligne ${hors ? 'hors' : ''}" style="--c:${COULEURS[k.type]}" data-survol="${id}">
          <b class="pt"></b><span class="cn">${k.nom}</span><span class="cs">${k.cote === 'G' ? '◀' : '▶'}</span><span class="cd">${k.dmg}</span>
          <span class="cx"><button data-moins="${id}">−</button><em>×${n}</em><button data-plus="${id}" ${n >= DECK.max || hors || deck.capacites.length >= DECK.capacites ? 'disabled' : ''}>+</button></span></div>`; }).join('')
        : '<p class="vide-liste">Clique sur des capacités dans la collection pour les ajouter.</p>'}</div>
      ${deck.base ? '' : `<div class="deck-outils"><button class="btn" id="completer" ${deck.creatures.length && deck.capacites.length < DECK.capacites ? '' : 'disabled'}>Compléter au hasard</button><button class="btn" id="vider" ${deck.capacites.length ? '' : 'disabled'}>Vider les capacités</button></div>`}
      <div class="verdict ${pb.length ? 'ko' : 'ok'}">${pb.length ? `<b>À régler avant de jouer</b><ul>${pb.map(p => `<li>${p}</li>`).join('')}</ul>` : '<b>Deck jouable</b><span>Les capacités ne s\'équipent que sur une créature de leur Type, ou n\'importe où pour les Neutres.</span>'}</div>`;

    const modif = () => { sale = true; rendreDeck(); rendreCollection(); };
    const nom = $('#nom-deck'); nom.oninput = () => { deck.nom = nom.value; if (!sale) { sale = true; const b = $('#sauver'); if (b) { b.disabled = false; b.textContent = 'Enregistrer'; } } };
    el.querySelectorAll('[data-retire-c]').forEach(b => b.onclick = () => { deck.creatures = deck.creatures.filter(x => x !== b.dataset.retireC); if (!deck.base) { Effets.son.pose(); modif(); } });
    el.querySelectorAll('[data-moins]').forEach(b => b.onclick = () => { if (deck.base) return; const i = deck.capacites.lastIndexOf(b.dataset.moins); deck.capacites.splice(i, 1); Effets.son.pose(); modif(); });
    el.querySelectorAll('[data-plus]').forEach(b => b.onclick = () => { if (deck.base) return; ajouter(b.dataset.plus); });
    el.querySelectorAll('[data-survol]').forEach(d => { d.onmouseenter = () => ChoixEquipe.zoom(d.dataset.survol); d.onmouseleave = () => ChoixEquipe.zoom(null); });
    el.querySelectorAll('.cre-pose').forEach(d => { d.onmouseenter = () => ChoixEquipe.zoom(d.dataset.retireC); d.onmouseleave = () => ChoixEquipe.zoom(null); });
    if (deck.base) el.querySelectorAll('.cap-ligne button, .cre-pose i').forEach(b => b.remove());
    const on = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; };
    on('sauver', sauver);
    on('copier', () => { deck = { ...JSON.parse(JSON.stringify(deck)), id: null, base: false, nom: deck.nom.replace('Départ', 'Mon') }; sale = true; rendreListe(); rendreDeck(); rendreCollection(); toast('Copie créée : modifie-la puis enregistre.'); });
    on('dupliquer', () => { deck = { ...JSON.parse(JSON.stringify(deck)), id: null, nom: (deck.nom + ' (copie)').slice(0, 30) }; sale = true; rendreListe(); rendreDeck(); });
    on('supprimer', async () => {
      const b = $('#supprimer');
      if (!b.classList.contains('sur')) { b.classList.add('sur'); b.textContent = 'Sûr ?'; setTimeout(() => { if (b.isConnected) { b.classList.remove('sur'); b.textContent = '🗑'; } }, 2500); return; }
      try { await Decks.supprimer(deck.id); toast('Deck supprimé.'); mes = await Decks.mes(); deck = null; sale = false; rendreListe(); rendreDeck(); rendreCollection(); } catch (e) { toast(e.message, true); }
    });
    on('completer', () => {
      const ok = Decks.typesPermis(deck);
      const pool = types.filter(t => ok.has(t)).flatMap(t => TYPES[t].caps.map(k => k.id)).concat(TYPES.neutre ? TYPES.neutre.caps.map(k => k.id) : []).filter(id => Collection.possede(id));
      if (!pool.length) { Effets.son.erreur(); return toast('Aucune capacité compatible dans ta collection pour l\'instant.', true); }
      let essais = 400;
      while (deck.capacites.length < DECK.capacites && essais--) { const id = pool[Math.floor(Math.random() * pool.length)]; if (nb(id) < DECK.max) deck.capacites.push(id); }
      Effets.son.retourne(); modif();
    });
    on('vider', () => { deck.capacites = []; Effets.son.pose(); modif(); });
  }

  function ajouter(id) {
    if (!deck || deck.base) { if (deck && deck.base) toast('Deck de départ : clique sur « Copier pour modifier ».', true); return; }
    const retrait = CRE[id] && deck.creatures.includes(id);
    if (!retrait && !Collection.possede(id)) { Effets.son.erreur(); return toast(`Tu n'as pas encore ${(CRE[id] || CAP[id]).nom}. Ouvre des packs dans Ouverture pour l'obtenir.`, true); }
    if (CRE[id]) {
      if (deck.creatures.includes(id)) { deck.creatures = deck.creatures.filter(x => x !== id); }
      else if (deck.creatures.length >= DECK.creatures) { Effets.son.erreur(); return toast(`${DECK.creatures} créatures maximum : retire-en une d'abord.`, true); }
      else deck.creatures.push(id);
    } else {
      const k = CAP[id];
      if (!Decks.typesPermis(deck).has(k.type)) { Effets.son.erreur(); return toast(`Ajoute d'abord une créature ${TYPES[k.type].nom} pour équiper ${k.nom}.`, true); }
      if (nb(id) >= DECK.max) { Effets.son.erreur(); return toast(`${DECK.max} exemplaires maximum.`, true); }
      if (deck.capacites.length >= DECK.capacites) { Effets.son.erreur(); return toast(`${DECK.capacites} capacités maximum.`, true); }
      deck.capacites.push(id);
    }
    Effets.son.pose(); sale = true; rendreDeck(); rendreCollection();
    const v = document.querySelector(`#collection .vignette[data-id="${id}"]`); if (v) { v.classList.remove('ajout'); void v.offsetWidth; v.classList.add('ajout'); }
  }

  async function sauver() {
    const b = $('#sauver'); b.disabled = true; b.textContent = 'Enregistrement…';
    try {
      const r = await Decks.sauver(deck); deck.id = r.id; sale = false;
      mes = await Decks.mes(); Effets.son.victoire(); toast(Decks.jouable(deck) ? 'Deck enregistré.' : 'Deck enregistré (pas encore jouable).');
      rendreListe(); rendreDeck();
    } catch (e) { toast(/decks/.test(e.message) ? 'Lance d\'abord le script 04 dans Supabase.' : e.message, true); b.disabled = false; b.textContent = 'Enregistrer'; }
  }

  // ---------- Collection ----------
  $('#col-types').innerHTML = [['tous', 'Tous', 'var(--or)'], ...types.map(t => [t, TYPES[t].nom, COULEURS[t]])]
    .map(([k, n, c]) => `<button data-t="${k}" style="--c:${c}" class="${k === filtre.type ? 'on' : ''}"><i></i>${n}</button>`).join('');
  $('#col-types').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; filtre.type = b.dataset.t; document.querySelectorAll('#col-types button').forEach(x => x.classList.toggle('on', x === b)); rendreCollection(); };
  $('#col-cat').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; filtre.cat = b.dataset.c; document.querySelectorAll('#col-cat button').forEach(x => x.classList.toggle('on', x === b)); rendreCollection(); };
  $('#col-q').oninput = (e) => { filtre.q = e.target.value; rendreCollection(); };

  function rendreCollection() {
    const q = norm(filtre.q);
    const permis = deck ? Decks.typesPermis(deck) : new Set();
    const liste = types.filter(t => filtre.type === 'tous' || filtre.type === t).flatMap(t =>
      (filtre.cat === 'creature' ? TYPES[t].creatures : TYPES[t].caps).map(x => x.id))
      .filter(id => !q || norm((CRE[id] || CAP[id]).nom + ' ' + ((CRE[id] || {}).attr || (CAP[id] || {}).effet || '')).includes(q));
    $('#collection').innerHTML = liste.length ? `<div class="grille">${liste.map(id => {
      const dans = CRE[id] ? (deck && deck.creatures.includes(id) ? 1 : 0) : (deck ? nb(id) : 0);
      const bloque = deck && CAP[id] && !permis.has(CAP[id].type);
      return vignette(id, `data-n="${dans}"`).replace('class="vignette"', `class="vignette ${dans ? 'dans' : ''} ${bloque ? 'bloque' : ''}"`)
        .replace('</div><span class="v-nom">', `</div>${dans ? `<span class="v-nb">${CRE[id] ? '✓' : '×' + dans}</span>` : ''}${bloque ? `<span class="v-bloque">Aucune créature ${TYPES[CAP[id].type].nom}</span>` : ''}<button class="v-loupe" title="Voir en grand"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg></button><span class="v-nom">`);
    }).join('')}</div>` : '<p class="vide">Aucune carte ne correspond.</p>';
    $('#collection').querySelectorAll('.vignette').forEach(v => {
      inclinable(v);
      v.onclick = (e) => { if (e.target.closest('.v-loupe')) { Loupe.ouvrir(v.dataset.id, liste); return; } ajouter(v.dataset.id); };
    });
    const manque = Collection.pret ? liste.filter(id => !Collection.possede(id)).length : 0;
    $('#col-info').textContent = (filtre.cat === 'creature' ? 'Clique pour ajouter ou retirer une créature.' : 'Clique pour ajouter une capacité (2 exemplaires max).')
      + (manque ? ` Les cartes grisées ne sont pas encore à toi (${manque}).` : '');
  }

  window.addEventListener('beforeunload', (e) => { if (sale) { e.preventDefault(); e.returnValue = ''; } });

  (async () => {
    await Collection.charger().catch(() => {});
    mes = await Decks.mes().catch(() => []);
    rendreListe();
    const d = param('deck'); const choisi = d && [...mes, ...Decks.base()].find(x => String(x.id) === d);
    ouvrir(JSON.parse(JSON.stringify(choisi || mes[0] || Decks.base()[0])));
  })();
})();
