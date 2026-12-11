// ===== Bilan d'une partie : MVP, chiffres, écran de fin, replay du journal =====
// Partagé par la partie (écran de fin), le Profil (historique + replay) et stats.html.
// Même règle que le serveur (script 12) : le MVP est la créature qui a fait perdre le plus de PV.

const Bilan = (() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nomCarte = (id) => (typeof CRE !== 'undefined' && CRE[id] ? CRE[id].nom : typeof CAP !== 'undefined' && CAP[id] ? CAP[id].nom : id) || '';
  const typeDe = (id) => (typeof CRE !== 'undefined' && CRE[id] ? CRE[id].type : typeof CAP !== 'undefined' && CAP[id] ? CAP[id].type : null);
  const MODES = { detente: 'Détente', draft: 'Draft', classe: 'Classé', bot: 'Contre le bot' };

  // ---------- Calculs sur un état (partie du moteur ou état enregistré) ----------
  const idsDe = (pl) => (pl.creatures || []).map(c => c.def ? c.def.id : c.id).filter(id => id && id !== '?');
  function degats(etat, pi) {
    const d = (etat.stats && etat.stats.dmgBy) || {};
    return idsDe(etat.players[pi]).reduce((s, id) => s + (d[id] || 0), 0);
  }
  function mvp(etat, pi) {
    const d = (etat.stats && etat.stats.dmgBy) || {};
    let best = null;
    for (const id of idsDe(etat.players[pi]).sort()) if ((d[id] || 0) > 0 && (!best || d[id] > d[best])) best = id;
    return best ? { id: best, degats: d[best] } : null;
  }
  const kos = (etat, pi) => (etat.players[pi].creatures || []).filter(c => c.zone === 'dead').length;
  function resume(etat, pi) {
    const m = mvp(etat, pi);
    return { tours: etat.turn || 0, degats: degats(etat, pi), subis: degats(etat, 1 - pi), ko: kos(etat, 1 - pi), perdus: kos(etat, pi), mvp: m ? m.id : null, mvpDegats: m ? m.degats : 0 };
  }

  // ---------- Écran de fin de partie ----------
  // opts : messageFin, titreFin, texteRejouer, rejouer(), revanche() (bouton Revanche), accueil (lien)
  function ecranFin(G, MOI, opts) {
    const gagne = G.winner === MOI, nul = G.winner === -1;
    const r = resume(G, MOI);
    const classe = opts.titreFin ? 'annulee' : nul ? 'egalite' : gagne ? 'victoire' : 'defaite';
    const titre = opts.titreFin || (nul ? 'ÉGALITÉ' : gagne ? 'VICTOIRE' : 'DÉFAITE');
    const carte = r.mvp ? `<figure class="fin-mvp" style="--c:${COULEURS[typeDe(r.mvp)] || 'var(--or)'}">
        <img src="${imageDe(r.mvp)}" alt="${esc(nomCarte(r.mvp))}"><figcaption><small>MVP</small><b>${esc(nomCarte(r.mvp))}</b><span>${r.mvpDegats} PV infligés</span></figcaption></figure>` : '';
    const v = document.createElement('div'); v.className = 'voile voile-fin';
    v.innerHTML = `<div class="boite fin fin2 ${classe}${carte ? '' : ' sans-mvp'}">
      ${carte}
      <div class="fin-texte">
        <h2>${titre}</h2>
        <p>${opts.messageFin || ''}${G.turn} tour${G.turn > 1 ? 's' : ''} joué${G.turn > 1 ? 's' : ''}.</p>
        <div class="fin-chiffres">
          <div><b>${r.degats}</b><small>PV infligés</small></div>
          <div><b>${r.subis}</b><small>PV subis</small></div>
          <div><b>${r.ko}</b><small>KO</small></div>
        </div>
        <div class="fin-verif" hidden></div>
        <div class="choix">
          ${opts.revanche ? '<button class="btn plein" id="revanche">Revanche</button>' : ''}
          <button class="btn ${opts.revanche ? '' : 'plein'}" id="rejouer">${opts.texteRejouer || 'Rejouer'}</button>
          ${opts.accueil ? `<a class="btn discret" href="${opts.accueil}">Menu</a>` : ''}
        </div>
      </div></div>`;
    return v;
  }
  // Ligne d'état sous les chiffres (vérification, Elo, revanche…)
  function ligne(boite, html, cls = '') {
    const el = boite.querySelector('.fin-verif'); if (!el) return;
    el.hidden = !html; el.className = 'fin-verif ' + cls; el.innerHTML = html || '';
  }

  // ---------- Dates ----------
  function quand(iso) {
    const d = new Date(iso), s = (Date.now() - d) / 1000;
    if (s < 60) return 'à l\'instant';
    if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
    if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
    if (s < 86400 * 2) return 'hier';
    if (s < 86400 * 7) return `il y a ${Math.floor(s / 86400)} jours`;
    return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  }
  const RESULTATS = { victoire: ['V', 'Victoire'], defaite: ['D', 'Défaite'], egalite: ['=', 'Égalité'], annulee: ['×', 'Annulée'] };

  // ---------- Replay : plateau tour par tour + journal ----------
  // donnees : réponse de replay_partie { bilan, moi, noms, tours: [{ tour, lignes, etat }] }
  function jeton(c, actif) {
    if (!c) return '<div class="rp-c vide">Vide</div>';
    const id = c.id, def = id && id !== '?' && CRE[id];
    const pv = def ? def.pv : 0, reste = def ? Math.max(0, pv - (c.dmg || 0)) : 0;
    const etat = c.zone === 'dead' ? 'ko' : c.zone === 'safe' ? 'safe' : c.zone === 'hand' ? 'main' : 'actif';
    const coul = def ? COULEURS[def.type] : 'var(--doux)';
    return `<div class="rp-c ${etat}${actif ? ' grand' : ''}" style="--c:${coul}">
      <i style="${def ? `background-image:url(${imageDe(id)})` : ''}">${def ? '' : '?'}</i>
      <b>${def ? esc(def.nom) : 'Réserve'}</b>
      ${def && etat !== 'main' ? `<span class="pv"><em style="width:${pv ? 100 * reste / pv : 0}%"></em></span><small>${etat === 'ko' ? 'KO' : `${reste}/${pv} PV`}${etat === 'safe' ? ' · safe' : ''}</small>` : `<small>${etat === 'main' ? 'en main' : ''}</small>`}
    </div>`;
  }
  function camp(pl, nom, cote) {
    if (!pl) return '';
    const actives = (pl.active || []).map(u => pl.creatures.find(c => c.uid === u) || null);
    const autres = pl.creatures.filter(c => !(pl.active || []).includes(c.uid));
    return `<div class="rp-camp ${cote}"><header><b>${esc(nom)}</b><small>${pl.main != null ? `${pl.main} en main · ${pl.pioche} en pioche` : ''}</small></header>
      <div class="rp-actives">${actives.map(c => jeton(c, true)).join('')}</div>
      <div class="rp-reserve">${autres.map(c => jeton(c, false)).join('')}</div></div>`;
  }
  function ligneJournal(s) {
    const t = esc(s);
    const cls = /^—/.test(s) ? 'titre' : /\bKO\b/.test(s) ? 'ko' : /^\s{2,}/.test(s) ? 'sous' : /^Début du tour/.test(s) ? 'pioche' : '';
    return `<li class="${cls}">${t.replace(/(\d+ dégâts?|\d+\/\d+ PV|KO !)/g, '<b>$1</b>')}</li>`;
  }

  function ouvrirReplay(donnees, opts = {}) {
    const b = donnees.bilan, MOI = donnees.moi || 0, ADV = 1 - MOI;
    const noms = donnees.noms || ['Joueur 1', 'Joueur 2'];
    const tours = (donnees.tours || []).filter(t => t && (t.lignes || t.etat));
    const [lettre, mot] = RESULTATS[b.resultat] || ['?', b.resultat];
    const v = document.createElement('div'); v.className = 'replay-voile';
    v.innerHTML = `<div class="replay" role="dialog" aria-label="Replay de la partie">
      <header class="rp-tete ${b.resultat}">
        <button class="rp-fermer" aria-label="Fermer">×</button>
        <div><small>${esc(MODES[b.mode] || b.mode || '')} · ${quand(b.fini_le)}</small>
          <h2><span class="rp-res">${mot}</span> contre ${esc(noms[ADV] || b.adv_nom || 'Bot')}</h2></div>
      </header>
      <div class="rp-defile">
        <section class="rp-resume">
          ${b.mvp ? `<figure class="rp-mvp" style="--c:${COULEURS[typeDe(b.mvp)] || 'var(--or)'}"><img src="${imageDe(b.mvp)}" alt=""><figcaption><small>MVP</small><b>${esc(nomCarte(b.mvp))}</b></figcaption></figure>` : ''}
          <div class="rp-chiffres">
            <div><b>${b.tours}</b><small>tours</small></div>
            <div><b>${b.degats ?? '–'}</b><small>PV infligés</small></div>
            <div><b>${b.degats_subis ?? '–'}</b><small>PV subis</small></div>
            ${b.elo != null ? `<div><b class="${b.elo >= 0 ? 'plus' : 'moins'}">${b.elo >= 0 ? '+' : ''}${b.elo}</b><small>Elo</small></div>` : ''}
          </div>
          ${b.abandon ? `<p class="rp-note">Partie finie par abandon.</p>` : ''}
          ${b.resultat === 'annulee' ? `<p class="rp-note">Les deux écrans n'étaient pas d'accord sur le résultat : partie annulée, sans Elo.</p>` : ''}
        </section>
        ${tours.length ? `<section class="rp-lecteur">
          <div class="rp-nav">
            <button class="rp-prec" aria-label="Tour précédent">‹</button>
            <div class="rp-curseur"><b class="rp-num"></b><input type="range" min="0" max="${tours.length - 1}" value="0" aria-label="Tour"></div>
            <button class="rp-suiv" aria-label="Tour suivant">›</button>
            <button class="rp-lire" aria-label="Lecture">▶</button>
          </div>
          <div class="rp-plateau"></div>
          <ol class="rp-journal"></ol>
        </section>` : `<p class="vide">Pas de journal enregistré pour cette partie.</p>`}
      </div></div>`;
    document.body.appendChild(v);
    document.body.classList.add('replay-ouvert');
    requestAnimationFrame(() => v.classList.add('on'));

    let i = 0, minuteur = null;
    const $ = (s) => v.querySelector(s);
    function montrer(n) {
      i = Math.max(0, Math.min(tours.length - 1, n));
      const t = tours[i];
      $('.rp-num').textContent = `Tour ${t.tour} / ${tours[tours.length - 1].tour}`;
      $('input[type=range]').value = i;
      $('.rp-prec').disabled = i === 0; $('.rp-suiv').disabled = i === tours.length - 1;
      $('.rp-plateau').innerHTML = t.etat && t.etat.players ? camp(t.etat.players[ADV], noms[ADV] || 'Adversaire', 'haut') + camp(t.etat.players[MOI], noms[MOI] === 'Toi' ? 'Toi' : `${noms[MOI]} (toi)`, 'bas')
        : '<p class="vide petit">Plateau non enregistré pour ce tour (partie jouée avant la mise à jour).</p>';
      const lignes = (t.lignes || []).filter(s => typeof s === 'string' && !/^Début du tour/.test(s));
      $('.rp-journal').innerHTML = lignes.map(ligneJournal).join('') || '<li class="sous">Rien à signaler.</li>';
    }
    function lecture(on) {
      clearInterval(minuteur); minuteur = null;
      const b = $('.rp-lire'); if (!b) return;   // partie sans journal : pas de lecteur (sinon la croix ne fermait rien)
      b.textContent = on ? '❚❚' : '▶'; b.classList.toggle('on', !!on);
      if (!on) return;
      if (i >= tours.length - 1) montrer(0);
      minuteur = setInterval(() => { if (i >= tours.length - 1) return lecture(false); montrer(i + 1); }, 2600);
    }
    function fermer() { lecture(false); v.classList.remove('on'); document.body.classList.remove('replay-ouvert'); setTimeout(() => v.remove(), 250); removeEventListener('keydown', clavier); if (opts.fermer) opts.fermer(); }
    function clavier(e) { if (e.key === 'Escape') fermer(); if (!tours.length) return; if (e.key === 'ArrowLeft') montrer(i - 1); if (e.key === 'ArrowRight') montrer(i + 1); }
    $('.rp-fermer').onclick = fermer;
    v.addEventListener('click', (e) => { if (e.target === v) fermer(); });
    addEventListener('keydown', clavier);
    if (tours.length) {
      $('.rp-prec').onclick = () => { lecture(false); montrer(i - 1); };
      $('.rp-suiv').onclick = () => { lecture(false); montrer(i + 1); };
      $('.rp-lire').onclick = () => lecture(!minuteur);
      $('input[type=range]').oninput = (e) => { lecture(false); montrer(+e.target.value); };
      montrer(0);
    }
    return { fermer };
  }

  return { resume, mvp, degats, ecranFin, ligne, quand, RESULTATS, MODES, ouvrirReplay, nomCarte, typeDe, esc };
})();
