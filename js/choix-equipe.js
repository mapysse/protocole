// ===== Choix de l'équipe : Type, puis 4 créatures (les 2 premières commencent) =====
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
  ouvrir(el, o) {
    let type = o.type || 'essaim', pris = [], bloque = false;
    const rendre = () => {
      const cres = TYPES[type].creatures;
      el.innerHTML = `${o.retour ? `<a class="btn retour-menu" href="${o.retour}">← Menu principal</a>` : ''}<div class="boite equipe"><h2>${o.titre || 'Ton équipe'}</h2>
        <p>${o.texte || 'Choisis ton Type, puis 4 créatures. Les 2 premières commencent sur le terrain.'}</p>
        <div class="types">${Object.entries(TYPES).map(([k, T]) => `<button data-t="${k}" class="${k === type ? 'on' : ''}" style="--c:${COULEURS[k]}">${T.nom}</button>`).join('')}</div>
        ${TYPES[type].arch ? `<div class="archetype" style="--c:${COULEURS[type]}"><b>${TYPES[type].arch.titre}</b><span>${TYPES[type].arch.texte}</span></div>` : ''}
        <div class="choix">${cres.map(c => { const i = pris.indexOf(c.id); return `<div class="option ${i >= 0 ? 'pris' : ''}" data-c="${c.id}">
          ${i >= 0 ? `<div class="num">${i + 1}</div>` : ''}<img src="${imageDe(c.id)}" alt="${c.nom}"><div class="etiquette">${i >= 0 ? (i < 2 ? 'Sur le terrain' : 'En main') : ''}</div></div>`; }).join('')}</div>
        <div class="pioche-apercu"><span>Ta pioche (20 cartes)</span>${deckList(type).map(id => `<img src="${imageDe(id)}" alt="" data-k="${id}">`).join('')}</div>
        <p class="actions"><button class="btn" id="hasard">Au hasard</button> &nbsp; <button class="btn plein" id="go" ${pris.length === 4 && !bloque ? '' : 'disabled'}>${o.bouton || 'Valider'}</button></p>
        <p class="aide-equipe" id="aide-equipe">${o.aide || ''}</p></div>`;
      el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { if (bloque) return; type = b.dataset.t; pris = []; Effets.son.pose(); rendre(); });
      el.querySelectorAll('[data-c]').forEach(d => d.onclick = () => {
        if (bloque) return;
        const id = d.dataset.c, i = pris.indexOf(id);
        if (i >= 0) pris.splice(i, 1); else if (pris.length < 4) pris.push(id);
        Effets.son.pose(); rendre();
      });
      el.querySelectorAll('[data-c], [data-k]').forEach(d => { d.onmouseenter = () => ChoixEquipe.zoom(d.dataset.c || d.dataset.k); d.onmouseleave = () => ChoixEquipe.zoom(null); });
      ChoixEquipe.zoom(null);
      if (o.surChoix) o.surChoix(type, [...pris]);
      el.querySelector('#hasard').onclick = () => { if (bloque) return; pris = shuffle(cres.map(c => c.id)).slice(0, 4); Effets.son.retourne(); rendre(); };
      el.querySelector('#go').onclick = async () => {
        bloque = true; rendre(); ChoixEquipe.zoom(null);
        try { await o.valider({ type, creatures: [...pris], pioche: deckList(type) }); }
        catch (e) { bloque = false; rendre(); if (typeof toast === 'function') toast(e.message, true); }
      };
    };
    rendre();
    return { aide: (t) => { o.aide = t; const a = el.querySelector('#aide-equipe'); if (a) a.textContent = t; } };
  },
};
