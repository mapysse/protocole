// ===== Barre de navigation flottante en bas : Jouer · Classeur · Decks · Ouverture · Boutique · Défis · Classement · Profil · Règles =====
// <nav id="nav" data-page="classeur"></nav> dans la page, puis ce script.
const Nav = {
  icones: {
    jouer: '<path d="M7 4.5v15l12-7.5z"/>',
    classeur: '<rect x="3.5" y="4" width="7" height="10" rx="1.5"/><rect x="13.5" y="4" width="7" height="10" rx="1.5"/><path d="M3.5 18h17M3.5 21h17"/>',
    ouverture: '<path d="M6 3.5h12l-1 3H7z"/><rect x="5" y="6.5" width="14" height="14" rx="2"/><path d="M12 10.5l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.3-2.4 1.3.5-2.6-1.9-1.8 2.6-.4z"/>',
    boutique: '<path d="M4 9.5h16l-1.2 10a1.5 1.5 0 0 1-1.5 1.3H6.7a1.5 1.5 0 0 1-1.5-1.3z"/><path d="M8.5 9.5V7a3.5 3.5 0 0 1 7 0v2.5"/>',
    defis: '<path d="M7 4h10v4.5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5v1.5A3 3 0 0 0 7.4 10.5M17 6h2.5v1.5a3 3 0 0 1-2.9 3"/><path d="M12 13.5V17M8.5 20.5h7l-.8-3.5H9.3z"/>',
    regles: '<path d="M4.5 5.5A2 2 0 0 1 6.5 3.5H19v14H6.5a2 2 0 0 0-2 2z"/><path d="M4.5 19.5a2 2 0 0 0 2 2H19v-4"/><path d="M9 8h6M9 11.5h4"/>',
    classement: '<path d="M4 20.5h16"/><rect x="9" y="6" width="6" height="14.5" rx="1"/><rect x="3.5" y="11" width="5.5" height="9.5" rx="1"/><rect x="15" y="13.5" width="5.5" height="7" rx="1"/>',
    decks: '<rect x="7" y="3.5" width="11" height="15" rx="2"/><path d="M4 7v11.5a2 2 0 0 0 2 2h9"/>',
  },
  async monter() {
    const el = document.getElementById('nav'); if (!el) return;
    const page = el.dataset.page;
    const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${Nav.icones[k]}</svg>`;
    const liens = [['jouer', 'index.html', 'Jouer'], ['classeur', 'classeur.html', 'Classeur'], ['decks', 'decks.html', 'Decks'], ['ouverture', 'ouverture.html', 'Ouverture'], ['boutique', 'boutique.html', 'Boutique'], ['defis', 'defis.html', 'Défis'], ['classement', 'classement.html', 'Classement']];
    el.className = 'dock';
    el.innerHTML = `<i class="dock-curseur"></i>
      ${liens.map(([k, h, t]) => `<a href="${h}" class="${k === page ? 'on' : ''}" data-k="${k}">${svg(k)}<span>${t}</span></a>`).join('')}
      <a href="profil.html" class="dock-moi ${page === 'profil' ? 'on' : ''}" data-k="profil"><span class="nav-avatar"></span><span class="nav-nom">Profil</span></a>
      <a href="regles.html" class="${page === 'regles' ? 'on' : ''}" data-k="regles">${svg('regles')}<span>Règles</span></a>`;
    // pastille dorée qui glisse sous l'onglet survolé
    const cur = el.querySelector('.dock-curseur'), actif = el.querySelector('a.on');
    const viser = (a) => { if (!a) { cur.style.opacity = 0; return; } cur.style.opacity = 1; cur.style.left = a.offsetLeft + 'px'; cur.style.width = a.offsetWidth + 'px'; el.querySelectorAll('a').forEach(x => x.classList.toggle('vise', x === a)); };
    requestAnimationFrame(() => viser(actif));
    if (document.fonts) document.fonts.ready.then(() => viser(actif));
    addEventListener('resize', () => viser(actif));
    el.querySelectorAll('a').forEach(a => a.onmouseenter = () => viser(a));
    el.onmouseleave = () => viser(actif);
    // petit rebond au clic
    el.querySelectorAll('a').forEach(a => a.addEventListener('pointerdown', () => { a.classList.remove('tape'); void a.offsetWidth; a.classList.add('tape'); }));
    document.body.classList.add('avec-dock');
    Nav.menuMobile(el, page, liens);
    Nav.majMoi();
    Nav.majPack();
    Nav.majDefis();
  },
  // Sur téléphone : barre du haut avec un bouton ☰ qui déroule le menu
  menuMobile(el, page, liens) {
    const noms = Object.fromEntries(liens.map(([k, , t]) => [k, t])); noms.profil = 'Profil'; noms.regles = 'Règles';
    const barre = document.createElement('div');
    barre.id = 'barre-mobile';
    barre.innerHTML = `<a href="index.html" class="bm-logo">Protocole</a><span class="bm-page">${noms[page] || ''}</span>
      <button type="button" class="bm-bouton" aria-label="Menu" aria-expanded="false"><i></i><i></i><i></i></button>`;
    document.body.appendChild(barre);
    const voile = document.createElement('div'); voile.id = 'menu-voile'; document.body.appendChild(voile);
    const btn = barre.querySelector('.bm-bouton');
    const basculer = (o) => { document.body.classList.toggle('menu-ouvert', o); btn.setAttribute('aria-expanded', o); };
    btn.onclick = () => basculer(!document.body.classList.contains('menu-ouvert'));
    voile.onclick = () => basculer(false);
    el.querySelectorAll('a').forEach(a => a.addEventListener('click', () => basculer(false)));
    addEventListener('keydown', (e) => { if (e.key === 'Escape') basculer(false); });
    // la pastille (pack prêt, partie guidée) se voit aussi sur le bouton
    const pastille = () => btn.classList.toggle('pack-pret', !!el.querySelector('a.pack-pret'));
    new MutationObserver(pastille).observe(el, { subtree: true, attributes: true, attributeFilter: ['class'] });
  },
  // Pastille sur Défis tant que la partie guidée n'est pas faite, ou qu'une récompense attend d'être réclamée
  async majDefis() {
    const a = document.querySelector('.dock a[data-k="defis"]'); if (!a || typeof tutoFait !== 'function') return;
    const fait = await tutoFait().catch(() => true);
    let aReclamer = 0;
    if (sb) { const { data } = await sb.from('defis').select('cle').is('reclame_le', null).then(r => r, () => ({})); aReclamer = (data || []).length; }
    a.classList.toggle('pack-pret', !fait || aReclamer > 0);
    a.title = !fait ? 'Partie guidée à faire' : aReclamer ? `${aReclamer} récompense${aReclamer > 1 ? 's' : ''} à réclamer` : '';
  },
  // Pastille sur Ouverture quand un pack attend
  async majPack() {
    const a = document.querySelector('.dock a[data-k="ouverture"]'); if (!a || typeof Collection === 'undefined' || !sb) return;
    await Collection.charger().catch(() => {});
    a.classList.toggle('pack-pret', Collection.packDispo());
    a.title = Collection.packDispo() ? 'Un pack t\'attend !' : '';
    clearTimeout(Nav._t);
    if (Collection.pret && !Collection.packDispo()) Nav._t = setTimeout(() => Nav.majPack(), Math.min(2 ** 31 - 1, Collection.prochainPack() - Date.now() + 1000));
  },
  async majMoi() {
    const chip = document.querySelector('.dock-moi'); if (!chip) return;
    const p = sb ? await moi().catch(() => null) : null;
    const c = sb ? await compte().catch(() => null) : null;
    chip.querySelector('.nav-nom').textContent = p ? p.pseudo : 'Profil';
    chip.title = p ? (c && c.anonyme ? 'Invité' : 'Mon profil') : 'Se connecter';
    const av = chip.querySelector('.nav-avatar');
    const id = p && p.avatar && PAGES[p.avatar] ? p.avatar : null;
    av.style.backgroundImage = id ? `url(${imageDe(id)})` : '';
    av.textContent = id ? '' : (p ? p.pseudo[0].toUpperCase() : '?');
    av.style.setProperty('--c', id ? COULEURS[CRE[id].type] : 'var(--or)');
  },
};
Nav.monter();
