// ===== Menu pause de la partie (bouton en haut à gauche, ou touche Échap) =====
// Règles, son, vitesse des animations, animations réduites, plein écran, journal, quitter / abandonner.
// En ligne, le jeu ne s'arrête pas pour autant : le chrono du tour reste indicatif, rien n'est joué à ta place.
const MenuPause = (() => {
  const $ = (s) => document.querySelector(s);
  const VITESSES = [[2, 'Lente'], [1, 'Normale'], [.5, 'Rapide']];   // Effets.vitesse multiplie la durée des animations

  // Réglages gardés dans ce navigateur
  const v = parseFloat(localStorage.getItem('jdc-vitesse'));
  if (VITESSES.some(([x]) => x === v)) Effets.vitesse = v;
  const calme = () => localStorage.getItem('jdc-calme') === '1';
  document.body.classList.toggle('calme', calme());

  let ouvert = false;
  const enLigne = () => !!param('p');

  function majBoutonsPlateau() {
    const s = $('#son'); if (s) s.classList.toggle('coupe', Effets.estMuet());
    const b = $('#vitesse b'); if (b) b.textContent = { 1: '×1', .5: '×2', 2: '×½' }[Effets.vitesse];
  }

  const bascule = (id, on, titre, detail) => `<button class="mp-ligne" id="${id}"><span><b>${titre}</b><small>${detail}</small></span><i class="mp-bascule ${on ? 'on' : ''}"></i></button>`;

  function rendre() {
    const p = $('#menu-pause');
    p.innerHTML = `<div class="mp-boite" role="dialog" aria-label="Pause">
      <div class="mp-tete"><h2>Pause</h2><button class="mp-x" id="mp-fermer" title="Reprendre (Échap)">✕</button></div>
      ${enLigne() ? '<p class="mp-note">La partie continue pendant que ce menu est ouvert.</p>' : ''}
      <button class="btn plein mp-reprendre" id="mp-reprendre">Reprendre</button>
      <div class="mp-groupe">
        <button class="mp-ligne" id="mp-regles"><span><b>Règles du jeu</b><small>Tout ce qu'il faut savoir, sans quitter la partie</small></span><i class="mp-fl">→</i></button>
        <button class="mp-ligne" id="mp-journal"><span><b>Journal de la partie</b><small>Tout ce qui s'est passé, tour par tour</small></span><i class="mp-fl">→</i></button>
      </div>
      <div class="mp-groupe">
        ${bascule('mp-son', !Effets.estMuet(), 'Son', Effets.estMuet() ? 'Coupé' : 'Activé')}
        ${bascule('mp-calme', calme(), 'Réduire les animations', 'Moins de particules et de secousses, décor du tapis figé')}
        ${typeof Emotes !== 'undefined' && Emotes.actif() ? bascule('mp-emotes', !Emotes.coupees(), 'Emotes de l\'adversaire', Emotes.coupees() ? 'Masquées' : 'Affichées (T ou ta plaque pour en envoyer)') : ''}
        <div class="mp-ligne fixe"><span><b>Vitesse des animations</b><small>Pour la résolution des tours</small></span>
          <span class="mp-segments">${VITESSES.map(([x, t]) => `<button data-vitesse="${x}" class="${Effets.vitesse === x ? 'on' : ''}">${t}</button>`).join('')}</span></div>
        ${bascule('mp-plein', !!document.fullscreenElement, 'Plein écran', 'Touche F')}
      </div>
      <div class="mp-groupe">
        ${enLigne()
          ? '<button class="mp-ligne danger" id="mp-quitter"><span><b>Abandonner</b><small>La victoire ira à ton adversaire</small></span></button>'
          : '<button class="mp-ligne danger" id="mp-quitter"><span><b>Quitter la partie</b><small>Retour à l\'accueil</small></span></button>'}
      </div>
    </div>
    <div class="mp-regles" id="mp-panneau-regles"><div class="mp-regles-tete"><button class="btn" id="mp-retour">← Retour</button><b>Règles</b></div><iframe title="Règles" loading="lazy"></iframe></div>`;
    brancher();
  }

  function brancher() {
    const on = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; };
    on('mp-fermer', fermer); on('mp-reprendre', fermer);
    on('mp-regles', () => {
      const r = $('#mp-panneau-regles'), f = r.querySelector('iframe');
      if (!f.src) f.src = 'regles.html?integre';
      r.classList.add('on');
    });
    on('mp-retour', () => $('#mp-panneau-regles').classList.remove('on'));
    on('mp-journal', () => { fermer(); const t = $('#tiroir'); if (t) t.classList.add('ouvert'); });
    on('mp-son', () => { Effets.basculerSon(); majBoutonsPlateau(); rendre(); Effets.son.pose(); });
    on('mp-calme', () => { localStorage.setItem('jdc-calme', calme() ? '0' : '1'); document.body.classList.toggle('calme', calme()); rendre(); });
    on('mp-emotes', () => { Emotes.couper(); rendre(); Effets.son.pose(); });
    on('mp-plein', () => { basculerPleinEcran(); setTimeout(rendre, 300); });
    on('mp-quitter', () => {
      if (enLigne()) { const ab = [...document.querySelectorAll('.outils button')].find(b => b.textContent.trim() === 'Abandon'); fermer(); if (ab) ab.click(); }
      else location.href = 'index.html';
    });
    document.querySelectorAll('[data-vitesse]').forEach(b => b.onclick = () => {
      Effets.vitesse = parseFloat(b.dataset.vitesse); localStorage.setItem('jdc-vitesse', b.dataset.vitesse); majBoutonsPlateau(); rendre();
    });
  }

  function ouvrir() { ouvert = true; rendre(); $('#menu-pause').classList.add('on'); Effets.son.survol(); }
  function fermer() { ouvert = false; $('#menu-pause').classList.remove('on'); }
  const basculer = () => ouvert ? fermer() : ouvrir();

  // Bouton dans les outils + fenêtre
  const outils = $('.outils');
  if (outils) {
    outils.insertAdjacentHTML('afterbegin', `<button id="btn-pause" title="Pause (Échap)"><svg viewBox="0 0 20 20"><path d="M7 4.5v11M13 4.5v11"/></svg></button>`);
    $('#btn-pause').onclick = basculer;
  }
  document.body.insertAdjacentHTML('beforeend', '<div id="menu-pause"></div>');
  $('#menu-pause').addEventListener('click', (e) => { if (e.target.id === 'menu-pause') fermer(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    const r = $('#mp-panneau-regles');
    if (ouvert && r && r.classList.contains('on')) r.classList.remove('on'); else basculer();
  });
  // Les boutons Son et Vitesse du plateau passent dans le menu : on garde les réglages en phase
  majBoutonsPlateau();

  // Téléphone : au premier toucher, plein écran et paysage (Android). Sur iPhone, installer l'app sur l'écran d'accueil fait le même effet.
  if (matchMedia('(pointer: coarse)').matches) document.addEventListener('pointerdown', function une() {
    document.removeEventListener('pointerdown', une);
    const el = document.documentElement;
    if (document.fullscreenElement || !el.requestFullscreen) return;
    el.requestFullscreen({ navigationUI: 'hide' }).then(() => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); }).catch(() => {});
  });

  return { ouvrir, fermer };
})();
