// ===== Choix de l'équipe : un deck, puis les 2 créatures de départ =====
// Utilisé contre le bot (partie.html) et en ligne (equipe.html).
//   ChoixEquipe.ouvrir(element, { titre, texte, bouton, valider: ({ type, creatures, pioche }) => … })

const ChoixEquipe = {
  // Zoom à gauche au survol d'une créature ou d'une carte de la pioche
  zoom(id) {
    let z = document.querySelector('.zoom-equipe');
    if (!z) { z = document.createElement('div'); z.className = 'zoom-equipe'; document.body.appendChild(z); }
    clearTimeout(z._t);
    if (!id) { z._t = setTimeout(() => z.classList.remove('on'), 250); return; }
    const c = CRE[id], k = CAP[id];
    const stats = c
      ? `<div class="ze-stats"><span class="ze-pv">${c.pv}<small>PV</small></span><span class="ze-vit">${c.vit}<small>vitesse</small></span></div><div class="ze-texte"><small>Attribut</small>${c.attr}</div>`
      : `<div class="ze-stats"><span class="ze-dmg">${k.dmg}<small>${k.dmg > 1 ? 'dégâts' : 'dégât'}</small></span><span class="ze-vit">${k.init > 0 ? '+' : ''}${k.init}<small>vitesse</small></span><span class="ze-cote">${k.cote === 'G' ? '◀ gauche' : 'droite ▶'}</span></div>${k.effet ? `<div class="ze-texte"><small>Effet</small>${k.effet}</div>` : ''}`;
    z.innerHTML = `<img src="${imageDe(id)}" alt=""><div class="ze-infos"><b>${(c || k).nom}</b>${stats}</div>`;
    z.classList.add('on');
  },
  // Écran de choix : un deck (les miens + decks de départ), puis les 2 créatures de départ
  //   ChoixEquipe.ouvrir(element, { titre, texte, bouton, retour, surChoix(type, pris), valider: ({ type, creatures, pioche, deck }) => … })
  ouvrir(el, o) {
    let decks = [], deck = null, pris = [], bloque = false;
    const typesDe = (d) => Decks.types(d);
    const rendre = () => {
      if (!deck) { el.innerHTML = `<div class="boite equipe"><h2>${o.titre || 'Ton deck'}</h2><p class="attente">Chargement de tes decks<span class="points"><i>.</i><i>.</i><i>.</i></span></p></div>`; return; }
      const tp = Decks.typePrincipal(deck);
      el.innerHTML = `${o.retour ? `<a class="btn retour-menu" href="${o.retour}">← Menu principal</a>` : ''}<div class="boite equipe"><h2>${o.titre || 'Ton deck'}</h2>
        <p>${o.texte || 'Choisis un deck, puis les 2 créatures qui commencent sur le terrain.'}</p>
        <div class="decks-choix">${decks.map(d => { const ok = Decks.jouable(d); return `<button class="deck-tuile ${d === deck ? 'on' : ''}" data-d="${d.id}" ${ok ? '' : 'disabled title="Deck incomplet"'} style="--c:${COULEURS[Decks.typePrincipal(d)] || 'var(--or)'}">
          <span class="dt-eventail">${d.creatures.slice(0, 4).map((id, i) => `<img src="${imageDe(id)}" alt="" style="--i:${i - 1.5}">`).join('')}</span>
          <span class="dt-nom">${d.nom}</span><span class="dt-types">${typesDe(d).map(t => `<b style="--c:${COULEURS[t]}"></b>`).join('')}<em>${d.base ? 'Départ' : ok ? 'Mon deck' : 'Incomplet'}</em></span></button>`; }).join('')}
          <a class="deck-tuile modifier" href="decks.html${deck && !deck.base ? '?deck=' + deck.id : ''}"><span>✎</span>Créer ou modifier<br>mes decks</a></div>
        ${typesDe(deck).filter(t => TYPES[t].arch).map(t => `<div class="archetype" style="--c:${COULEURS[t]}"><b>${TYPES[t].nom} · ${TYPES[t].arch.titre}</b><span>${TYPES[t].arch.texte}</span></div>`).join('')}
        <div class="choix">${deck.creatures.map(id => { const i = pris.indexOf(id); return `<div class="option ${i >= 0 ? 'pris' : ''}" data-c="${id}" style="--c:${COULEURS[CRE[id].type]}">
          ${i >= 0 ? `<div class="num">${i + 1}</div>` : ''}<img src="${imageDe(id)}" alt="${CRE[id].nom}"><div class="etiquette">${i >= 0 ? (i === 0 ? 'Sur le terrain · gauche' : 'Sur le terrain · droite') : 'En main'}</div></div>`; }).join('')}</div>
        <div class="pioche-apercu"><span>Ta pioche (${deck.capacites.length} cartes)</span>${[...deck.capacites].sort((a, b) => (CAP[a].type > CAP[b].type) - (CAP[a].type < CAP[b].type) || CAP[a].nom.localeCompare(CAP[b].nom)).map(id => `<img src="${imageDe(id)}" alt="" data-k="${id}">`).join('')}</div>
        <p class="actions"><button class="btn" id="hasard">Au hasard</button> &nbsp; <button class="btn plein" id="go" ${pris.length === 2 && !bloque ? '' : 'disabled'}>${o.bouton || 'Valider'}</button></p>
        <p class="aide-equipe" id="aide-equipe">${o.aide || (pris.length < 2 ? 'Clique sur 2 créatures : elles commencent sur le terrain, les 2 autres restent en main.' : '')}</p></div>`;
      el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { if (bloque) return; deck = decks.find(d => String(d.id) === b.dataset.d); pris = []; Effets.son.retourne(); rendre(); });
      el.querySelectorAll('[data-c]').forEach(d => d.onclick = () => {
        if (bloque) return;
        const id = d.dataset.c, i = pris.indexOf(id);
        if (i >= 0) pris.splice(i, 1); else if (pris.length < 2) pris.push(id); else { pris.shift(); pris.push(id); }
        Effets.son.pose(); rendre();
      });
      el.querySelectorAll('[data-c], [data-k]').forEach(d => { d.onmouseenter = () => ChoixEquipe.zoom(d.dataset.c || d.dataset.k); d.onmouseleave = () => ChoixEquipe.zoom(null); });
      ChoixEquipe.zoom(null);
      if (o.surChoix) o.surChoix(tp, [...pris, ...deck.creatures.filter(id => !pris.includes(id))].slice(0, pris.length ? 4 : 0));
      el.querySelector('#hasard').onclick = () => { if (bloque) return; pris = shuffle([...deck.creatures]).slice(0, 2); Effets.son.retourne(); rendre(); };
      el.querySelector('#go').onclick = async () => {
        bloque = true; rendre(); ChoixEquipe.zoom(null);
        const creatures = [...pris, ...deck.creatures.filter(id => !pris.includes(id))];
        Decks.dernier(deck.id);
        try { await o.valider({ type: tp, creatures, pioche: [...deck.capacites], deck }); }
        catch (e) { bloque = false; rendre(); if (typeof toast === 'function') toast(e.message, true); }
      };
    };
    rendre();
    Decks.tous().then(l => {
      decks = l.filter(d => d.creatures.every(id => CRE[id]) && d.capacites.every(id => CAP[id]));
      const der = Decks.dernier();
      deck = decks.find(d => String(d.id) === der && Decks.jouable(d)) || decks.find(d => Decks.jouable(d));
      rendre();
    });
    return { aide: (t) => { o.aide = t; const a = el.querySelector('#aide-equipe'); if (a) a.textContent = t; } };
  },

  // ===== Draft : 3 decks au hasard, 1 minute pour en choisir un et ses 2 créatures de départ =====
  //   ChoixEquipe.draft(element, { graine, retour, bouton, surChoix(type, pris), valider: ({ type, creatures, pioche, deck }) => … })
  draft(el, o) {
    const decks = Decks.draft(o.graine || Math.random());
    const DUREE = 60;
    let choisi = null, pris = [], bloque = false, fin = Date.now() + DUREE * 1000, t = null;
    const cle = 'jdc-draft-' + (o.graine || '');
    // en ligne : la minute continue même si on recharge la page
    if (o.graine) try { const m = JSON.parse(sessionStorage.getItem(cle) || 'null'); if (m) fin = m; else sessionStorage.setItem(cle, JSON.stringify(fin)); } catch {}
    const rendre = () => {
      el.innerHTML = `${o.retour ? `<a class="btn retour-menu" href="${o.retour}">← Menu principal</a>` : ''}<div class="boite equipe draft">
        <div class="draft-tete"><div><h2>Draft</h2><p>Choisis un des 3 decks, puis tes 2 créatures de départ.</p></div>
          <div class="draft-chrono"><svg viewBox="0 0 64 64"><circle class="piste" cx="32" cy="32" r="28"/><circle class="reste" cx="32" cy="32" r="28"/></svg><b id="draft-s">60</b></div></div>
        <div class="draft-decks">${decks.map((d, n) => `<div class="draft-deck ${choisi === n ? 'on' : choisi !== null ? 'autre' : ''}" data-n="${n}" style="--c:${COULEURS[Decks.typePrincipal(d)]};--i:${n}">
          <div class="dd-tete"><b>${d.nom}</b><span>${Decks.types(d).map(t2 => `<i style="--c:${COULEURS[t2]}">${TYPES[t2].nom}</i>`).join('')}</span></div>
          <div class="dd-cres">${d.creatures.map(id => { const k = choisi === n ? pris.indexOf(id) : -1; return `<div class="dd-cre ${k >= 0 ? 'pris' : ''}" data-c="${id}" style="--c:${COULEURS[CRE[id].type]}">${k >= 0 ? `<span class="num">${k + 1}</span>` : ''}<img src="${imageDe(id)}" alt=""></div>`; }).join('')}</div>
          <div class="dd-caps">${[...d.capacites].sort((a, b) => (CAP[a].type > CAP[b].type) - (CAP[a].type < CAP[b].type) || CAP[a].nom.localeCompare(CAP[b].nom)).map(id => `<img src="${imageDe(id)}" alt="" data-k="${id}">`).join('')}</div>
          <button class="btn ${choisi === n ? 'plein' : ''} dd-choisir">${choisi === n ? (pris.length < 2 ? `Clique sur ${2 - pris.length} créature${pris.length ? '' : 's'}` : 'Deck choisi') : 'Choisir ce deck'}</button></div>`).join('')}</div>
        <p class="actions"><button class="btn" id="hasard">Créatures au hasard</button> &nbsp; <button class="btn plein" id="go" ${choisi !== null && pris.length === 2 && !bloque ? '' : 'disabled'}>${o.bouton || 'Valider'}</button></p>
        <p class="aide-equipe" id="aide-equipe">${o.aide || 'À la fin de la minute, la partie se lance avec ton choix (ou au hasard).'}</p></div>`;
      el.querySelectorAll('.draft-deck').forEach(d => d.onclick = (e) => {
        if (bloque) return;
        const n = +d.dataset.n, c = e.target.closest('[data-c]');
        if (choisi !== n) { choisi = n; pris = []; Effets.son.retourne(); }
        if (c) { const id = c.dataset.c, k = pris.indexOf(id); if (k >= 0) pris.splice(k, 1); else { if (pris.length >= 2) pris.shift(); pris.push(id); } Effets.son.pose(); }
        rendre();
      });
      el.querySelectorAll('[data-c], [data-k]').forEach(d => { d.onmouseenter = () => ChoixEquipe.zoom(d.dataset.c || d.dataset.k); d.onmouseleave = () => ChoixEquipe.zoom(null); });
      el.querySelector('#hasard').onclick = () => { if (bloque) return; if (choisi === null) choisi = Math.floor(Math.random() * 3); pris = shuffle([...decks[choisi].creatures]).slice(0, 2); Effets.son.retourne(); rendre(); };
      el.querySelector('#go').onclick = () => valider();
      if (o.surChoix && choisi !== null) o.surChoix(Decks.typePrincipal(decks[choisi]), [...pris, ...decks[choisi].creatures.filter(id => !pris.includes(id))]);
      tic();
    };
    const tic = () => {
      const reste = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
      const b = el.querySelector('#draft-s'); if (b) b.textContent = bloque ? '✓' : reste;
      const r = el.querySelector('.draft-chrono'); if (r) { r.style.setProperty('--p', bloque ? 0 : reste / DUREE); r.classList.toggle('urgent', !bloque && reste <= 10); }
    };
    const valider = async (auto) => {
      if (bloque) return;
      if (choisi === null) choisi = Math.floor(Math.random() * 3);
      const d = decks[choisi];
      while (pris.length < 2) { const r = shuffle(d.creatures.filter(id => !pris.includes(id)))[0]; pris.push(r); }
      bloque = true; clearInterval(t); rendre(); ChoixEquipe.zoom(null);
      if (auto) Effets.son.erreur(); else Effets.son.victoire();
      try { await o.valider({ type: Decks.typePrincipal(d), creatures: [...pris, ...d.creatures.filter(id => !pris.includes(id))], pioche: [...d.capacites], deck: d }); }
      catch (e) { bloque = false; rendre(); if (typeof toast === 'function') toast(e.message, true); }
    };
    rendre();
    t = setInterval(() => { tic(); if (Date.now() >= fin) valider(true); }, 250);
    return { aide: (txt) => { o.aide = txt; const a = el.querySelector('#aide-equipe'); if (a) a.textContent = txt; }, bloquer: () => { bloque = true; clearInterval(t); rendre(); } };
  },
};
