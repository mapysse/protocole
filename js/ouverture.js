// ===== Page Ouverture : un pack de 5 cartes toutes les 6 h =====
(() => {
  const $ = (s) => document.querySelector(s);
  const pack = $('#pack'), etat = $('#etat');
  let minuteur = null, enCours = false;

  // Chances par carte, calculées depuis les poids de collection.js
  const somme = RARETES.reduce((s, r) => s + r.poids, 0);
  $('#chances').innerHTML = RARETES.map(r => {
    const p = r.poids / somme * 100;
    return `<div class="chance" style="--r:${r.c}"><span class="gemme" style="--r:${r.c}"><i></i></span><span>${r.nom}</span><i class="chance-barre"><i style="width:${Math.max(3, p * 1.8)}%"></i></i><b>${p < 10 ? p.toFixed(1).replace('.', ',') : Math.round(p)} %</b></div>`;
  }).join('');

  function majProgression() {
    const el = $('#progression');
    if (!Collection.pret) { el.innerHTML = '<p class="ouv-note">Connecte-toi pour avoir une collection.</p>'; return; }
    const p = Collection.progression();
    el.innerHTML = `<div class="prog-total"><b>${p.possedees}</b><span>/ ${p.total} cartes</span>${p.brillantes ? `<em>✦ ${p.brillantes}</em>` : ''}</div>
      <div class="prog-barres">${p.parRarete.map(r => `<div class="prog-r" style="--r:${r.c}"><i style="width:${r.total ? r.possedees / r.total * 100 : 0}%"></i><span>${r.nom}</span><b>${r.possedees}/${r.total}</b></div>`).join('')}</div>`;
  }

  // ----- État : pack prêt, ou compte à rebours -----
  function rendreEtat() {
    clearInterval(minuteur);
    if (!Collection.pret) return;
    if (Collection.packDispo()) {
      pack.classList.add('pret'); pack.classList.remove('dort');
      etat.innerHTML = `<p class="ouv-titre">Ton pack est prêt</p><button class="btn plein gros" id="ouvrir">Ouvrir le pack</button>`;
      $('#ouvrir').onclick = ouvrir;
      pack.onclick = ouvrir;   // on peut aussi toucher le pack lui-même
      return;
    }
    pack.classList.remove('pret'); pack.classList.add('dort'); pack.onclick = null;
    const fin = Collection.prochainPack().getTime(), duree = PACK.heures * 3600e3;
    etat.innerHTML = `<div class="anneau-pack"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="fond-anneau"/><circle cx="60" cy="60" r="52" class="plein-anneau" id="arc"/></svg>
        <div><small>Prochain pack dans</small><b id="reste"></b></div></div>
      <p class="ouv-note centre">Reviens à <b>${new Date(fin).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</b>${new Date(fin).toDateString() !== new Date().toDateString() ? ' demain' : ''}.</p>`;
    const tic = () => {
      const reste = fin - Date.now();
      if (reste <= 0) { clearInterval(minuteur); Effets.son.victoire(); rendreEtat(); return; }
      $('#reste').textContent = dureeLisible(reste);
      $('#arc').style.strokeDashoffset = (2 * Math.PI * 52) * (reste / duree);
    };
    tic(); minuteur = setInterval(tic, 1000);
  }

  // ----- Ouvrir -----
  async function ouvrir() {
    if (enCours) return; enCours = true;
    const b = $('#ouvrir'); if (!b) { enCours = false; return; }
    b.disabled = true; b.textContent = 'Ouverture…';
    pack.classList.add('tremble');
    const attente = new Promise(r => setTimeout(r, 1100));
    let cartes;
    try { [cartes] = await Promise.all([Collection.ouvrirPack(), attente]); }
    catch (e) {
      pack.classList.remove('tremble'); enCours = false; Effets.son.erreur();
      toast(/ouvrir_pack|schema cache|function/.test(e.message) ? 'Lance d\'abord le script 06 dans Supabase.' : e.message, true);
      await Collection.charger(true).catch(() => {}); rendreEtat(); return;
    }
    // déchirure
    pack.classList.remove('tremble'); pack.classList.add('dechire');
    const r = pack.getBoundingClientRect();
    Effets.son.impact(2); Effets.eclats(r.left + r.width / 2, r.top + r.height * .18, '#fff3d4', 40, 1.6);
    Effets.onde(r.left + r.width / 2, r.top + r.height * .18, '#f0cf8e');
    // éclair blanc : un calque par-dessus (un filtre sur tout le body fait planter Safari sur iPhone, faute de mémoire)
    const flash = document.createElement('div'); flash.className = 'flash-ouverture'; document.body.appendChild(flash);
    flash.animate([{ opacity: .55 }, { opacity: 0 }], { duration: 450, easing: 'ease-out' }).onfinish = () => flash.remove();
    await new Promise(r => setTimeout(r, 650));
    reveler(cartes);
    enCours = false;
  }

  // ----- Révélation : 5 cartes face cachée, la plus rare en dernier -----
  function reveler(cartes) {
    const ordre = [...cartes].sort((a, b) => a.rang - b.rang);
    const rev = $('#revelation'), zone = $('#rev-cartes');
    const meilleur = Math.max(...ordre.map(c => c.rang));
    rev.style.setProperty('--best', RARETES[meilleur].c);
    zone.innerHTML = ordre.map((c, i) => {
      const R = RARETES[c.rang], f = ficheCarte(c.carte);
      return `<div class="rev-carte" data-i="${i}" data-rang="${c.rang}" style="--r:${R.c};--i:${i};--c:${COULEURS[f.type]}">
        <div class="rev-inner">
          <div class="rev-dos"><i class="pack-holo"></i><i class="rev-aura"></i></div>
          <div class="rev-face"><img src="${imageDe(c.carte)}" alt="${f.nom}"><i class="reflet"></i></div>
        </div>
        <div class="rev-info"><span class="gemme" style="--r:${R.c}"><i></i>${R.nom}</span>${c.nouveau ? '<em class="rev-nouveau">Nouvelle !</em>' : `<em class="rev-double">×${c.n}</em>`}</div>
      </div>`;
    }).join('');
    $('#tout-retourner').hidden = false; $('#vers-classeur').hidden = true; $('#fermer-rev').hidden = true;
    $('#rev-aide').textContent = 'Clique sur les cartes pour les retourner';
    // Téléphone : les cartes arrivent en pile, une à la fois en grand ; à la fin elles s'étalent en grille
    const pile = matchMedia('(max-width: 760px)').matches;
    rev.classList.toggle('pile', pile); rev.classList.remove('etale');
    rev.classList.remove('cache', 'fini'); requestAnimationFrame(() => rev.classList.add('on'));
    document.documentElement.classList.add('revelation-ouverte');
    Effets.son.retourne();

    const cartesEl = [...zone.querySelectorAll('.rev-carte')];
    let etaleTimer = null;
    const etaler = () => { clearTimeout(etaleTimer); rev.classList.add('etale'); cartesEl.forEach(e => e.classList.remove('rangee')); };
    const majPile = () => {   // profondeur de chaque carte dans la pile (0 = devant)
      const k = cartesEl.findIndex(e => !e.classList.contains('rangee'));
      cartesEl.forEach((e, j) => e.style.setProperty('--d', j - k));
      if (rev.classList.contains('fini') || k < 0) return;
      $('#rev-aide').textContent = `${cartesEl[k].classList.contains('vue') ? (k === cartesEl.length - 1 ? 'Touche pour tout voir' : 'Touche pour la suivante') : 'Touche la carte pour la retourner'} · ${k + 1} / ${cartesEl.length}`;
    };
    const toucher = (el) => {
      if (!pile || rev.classList.contains('etale')) return retourner(el);
      const k = cartesEl.findIndex(e => !e.classList.contains('rangee'));
      if (cartesEl[k] !== el) return;                         // seule la carte de devant répond
      if (!el.classList.contains('vue')) { retourner(el); majPile(); return; }
      if (k === cartesEl.length - 1) return etaler();         // la dernière : on étale tout
      el.classList.add('rangee'); Effets.son.retourne(); majPile();
    };
    const retourner = (el) => {
      if (el.classList.contains('vue')) { Loupe.ouvrir(ordre[+el.dataset.i].carte, ordre.map(c => c.carte)); return; }
      el.classList.add('vue');
      const c = ordre[+el.dataset.i], R = RARETES[c.rang], rc = el.getBoundingClientRect();
      const x = rc.left + rc.width / 2, y = rc.top + rc.height / 2;
      Effets.son.retourne();
      setTimeout(() => {
        Effets.eclats(x, y, R.c, 10 + c.rang * 14, .8 + c.rang * .35);
        if (c.rang >= 2) Effets.onde(x, y, R.c);
        if (c.rang >= 3) { Effets.son.victoire(); rev.animate([{ background: `color-mix(in srgb, ${R.c} 30%, transparent)` }, { background: 'transparent' }], { duration: 700 }); }
        if (c.rang === 4) { el.classList.add('legendaire'); setTimeout(() => Effets.eclats(x, y, '#ffffff', 40, 2.2), 180); }
      }, 260);
      if (cartesEl.every(e => e.classList.contains('vue'))) {
        rev.classList.add('fini');
        const nouvelles = ordre.filter(c => c.nouveau).length;
        $('#rev-aide').textContent = nouvelles ? `${nouvelles} nouvelle${nouvelles > 1 ? 's' : ''} carte${nouvelles > 1 ? 's' : ''} dans ton classeur !` : 'Que des doubles : garde-les pour les échanges et les brillants.';
        $('#tout-retourner').hidden = true; $('#vers-classeur').hidden = false; $('#fermer-rev').hidden = false;
        if (pile && !rev.classList.contains('etale')) etaleTimer = setTimeout(etaler, 1600);
      }
    };
    if (pile) { $('#rev-aide').textContent = ''; majPile(); }
    cartesEl.forEach(el => {
      el.onclick = () => toucher(el);
      el.onpointermove = (e) => { if (e.pointerType === 'touch') return; const r = el.getBoundingClientRect(); el.style.setProperty('--rx', ((e.clientY - r.top) / r.height - .5) * -14 + 'deg'); el.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 14 + 'deg'); };
      el.onpointerleave = () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); };
    });
    $('#tout-retourner').onclick = () => {
      if (pile) etaler();
      cartesEl.filter(e => !e.classList.contains('vue')).forEach((e, k) => setTimeout(() => retourner(e), (pile ? 350 : 0) + k * 380));
    };
  }

  $('#fermer-rev').onclick = () => {
    const rev = $('#revelation'); rev.classList.remove('on'); document.documentElement.classList.remove('revelation-ouverte');
    setTimeout(() => { rev.classList.add('cache'); pack.classList.remove('dechire'); }, 350);
    majProgression(); rendreEtat(); Nav.majPack && Nav.majPack();
  };

  // ----- Démarrage -----
  (async () => {
    if (!sb) { etat.innerHTML = '<p class="ouv-note centre">Connexion à Supabase impossible.</p>'; return; }
    const p = await moi().catch(() => null);
    if (!p) { pack.classList.add('dort'); etat.innerHTML = '<p class="ouv-titre">Choisis d\'abord un pseudo</p><a class="btn plein" href="index.html">Commencer</a>'; majProgression(); return; }
    await Collection.charger().catch(() => {});
    if (!Collection.pret) {
      pack.classList.add('dort');
      etat.innerHTML = `<p class="ouv-note centre">${/collection|schema cache|dernier_pack/.test(Collection.erreur || '') ? 'Lance d\'abord le script 06 dans Supabase.' : 'Impossible de charger ta collection.'}</p>`;
      majProgression(); return;
    }
    majProgression(); rendreEtat();
  })();
})();
