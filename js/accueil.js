// ===== Accueil : pseudo, créer / rejoindre une partie, parties en cours =====
(() => {
  const $ = (s) => document.querySelector(s);
  let profil = null;

  // Éventail de cartes en fond
  // 5 cartes tirées au hasard (créatures et capacités) à chaque visite
  const ids = Object.values(TYPES).flatMap(T => [...T.creatures, ...T.caps].map(c => c.id)).filter(id => PAGES[id])
    .sort(() => Math.random() - .5).slice(0, 5);
  $('#eventail').innerHTML = ids.map((id, i) => `<img src="${imageDe(id)}" alt="" style="--i:${i - 2}">`).join('');
  document.querySelectorAll('[data-carte]').forEach(im => { if (PAGES[im.dataset.carte]) im.src = imageDe(im.dataset.carte); else im.remove(); });

  // ----- Onglets Match public / Match privé -----
  function onglet(nom, anime = true) {
    document.querySelectorAll('.onglet').forEach(b => b.classList.toggle('actif', b.dataset.onglet === nom));
    document.querySelectorAll('.jouer-panneau').forEach(p => {
      const ok = p.dataset.panneau === nom;
      p.classList.toggle('cache', !ok);
      if (ok && anime) { p.classList.remove('entre'); void p.offsetWidth; p.classList.add('entre'); }
    });
    const b = document.querySelector(`.onglet[data-onglet="${nom}"]`), c = document.querySelector('.onglet-curseur');
    if (b && c && b.offsetWidth) { c.style.width = b.offsetWidth + 'px'; c.style.transform = `translateX(${b.offsetLeft}px)`; }
    try { localStorage.setItem('jdc-onglet', nom); } catch {}
  }
  document.querySelectorAll('.onglet').forEach(b => b.onclick = () => { if (!b.classList.contains('actif')) { onglet(b.dataset.onglet); Effets.son?.pose?.(); } });
  const ongletDepart = () => onglet(param('code') ? 'prive' : (localStorage.getItem('jdc-onglet') || 'public'), false);
  addEventListener('resize', () => onglet(document.querySelector('.onglet.actif')?.dataset.onglet || 'public', false));

  const montrer = (id) => { ['#etape-pseudo', '#etape-menu'].forEach(s => $(s).classList.toggle('cache', s !== id)); if (id === '#etape-menu') requestAnimationFrame(ongletDepart); };

  async function demarrer() {
    if (!sb) { toast('Connexion à Supabase impossible (pas d\'internet ?). L\'entraînement contre le bot marche quand même.', true); montrer('#etape-menu'); return; }
    profil = await moi().catch(() => null);
    if (!profil) {
      // arrivé par un lien d'invitation : on le dit, la partie sera rejointe dès le pseudo choisi
      const c = (param('code') || '').toUpperCase();
      if (/^[A-Z0-9]{5}$/.test(c)) { $('#bv-code').textContent = c; $('#bv-invitation').classList.remove('cache'); }
      montrer('#etape-pseudo'); $('#c-pseudo').focus(); return;
    }
    if ($('#nom')) $('#nom').textContent = profil.pseudo;
    afficherElo();
    montrer('#etape-menu');
    // Code dans le lien (index.html?code=ABCDE) : on rejoint directement
    if (param('code')) { $('#code').value = param('code').toUpperCase().slice(0, 5); history.replaceState(null, '', location.pathname); rejoindre(); }
    // « Rejouer » depuis la fin d'une partie publique : on relance la recherche dans le même mode
    else if (param('chercher')) { const b = document.querySelector(`[data-public="${param('chercher')}"]`); history.replaceState(null, '', location.pathname); if (b) b.click(); }
    listerParties();
  }

  // ----- Arrivée : créer un compte (mis en avant), se connecter, ou jouer en invité -----
  const formBv = (k) => {
    document.querySelectorAll('.bv-form').forEach(f => f.classList.toggle('cache', f.dataset.form !== k));
    document.querySelectorAll('[data-bv]').forEach(b => b.classList.toggle('on', b.dataset.bv === k));
    $('.bv-onglets').classList.toggle('cache', k === 'pseudo');
    $('#bv-invite').innerHTML = k === 'pseudo' ? '<span>←</span> créer un compte plutôt' : 'ou jouer en invité, sans compte <span>→</span>';
    const f = document.querySelector(`.bv-form[data-form="${k}"]`); f.classList.remove('entre'); void f.offsetWidth; f.classList.add('entre');
    const i = f.querySelector('input'); if (i) i.focus();
  };
  document.querySelectorAll('[data-bv]').forEach(b => b.onclick = () => formBv(b.dataset.bv));
  $('#bv-invite').onclick = () => formBv($('.bv-form[data-form="pseudo"]').classList.contains('cache') ? 'pseudo' : 'creer');
  const occupe = (f, oui) => { const b = f.querySelector('button[type=submit]'); b.disabled = oui; };

  $('.bv-form[data-form="creer"]').onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    const pseudo = $('#c-pseudo').value.trim(), email = $('#c-email').value.trim(), mdp = $('#c-mdp').value;
    if (pseudo.length < 2) return toast('Pseudo : au moins 2 caractères.', true);
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast('E-mail invalide.', true);
    if (mdp.length < 6) return toast('Mot de passe : 6 caractères minimum.', true);
    occupe(f, true);
    try {
      const { data, error } = await sb.auth.signUp({ email, password: mdp, options: { emailRedirectTo: location.href.replace(/index\.html.*$|\?.*$/, '') + 'profil.html' } });
      if (error) throw error;
      if (!data.session) { toast('Compte créé : ouvre le lien reçu par e-mail, puis connecte-toi.'); formBv('connexion'); $('#l-email').value = email; return; }
      profil = await seConnecter(pseudo); Effets.son.victoire(); Nav.majMoi(); toast('Bienvenue ' + pseudo + ' !'); demarrer();
    } catch (err) { Effets.son.erreur(); toast(/registered|already/i.test(err.message) ? 'Cet e-mail a déjà un compte : connecte-toi.' : err.message, true); }
    finally { occupe(f, false); }
  };
  $('.bv-form[data-form="connexion"]').onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    occupe(f, true);
    try {
      const { error } = await sb.auth.signInWithPassword({ email: $('#l-email').value.trim(), password: $('#l-mdp').value });
      if (error) throw error;
      profil = await moi().catch(() => null);
      if (!profil) { $('#bv-pseudo-intro').textContent = 'Dernière étape : choisis ton pseudo.'; formBv('pseudo'); return; }
      Effets.son.victoire(); Nav.majMoi(); demarrer();
    } catch (err) { Effets.son.erreur(); toast(/invalid/i.test(err.message) ? 'E-mail ou mot de passe incorrect.' : err.message, true); }
    finally { occupe(f, false); }
  };
  $('.bv-form[data-form="pseudo"]').onsubmit = async (e) => {
    e.preventDefault();
    const p = $('#pseudo').value.trim();
    if (p.length < 2) return toast('Au moins 2 caractères.', true);
    try { profil = await seConnecter(p); Effets.son.pose(); Nav.majMoi(); demarrer(); }
    catch (err) { toast(err.message, true); }
  };

  // ----- Salon : partie privée (code) ou publique (recherche automatique) -----
  const MODES = { detente: 'Détente', draft: 'Draft', classe: 'Classé' };
  let attente = null, partieCreee = null, debut = 0;
  function attendre(pid, publique, mode) {
    partieCreee = pid; debut = Date.now();
    $('#mode-salon').textContent = `${MODES[mode]} · partie ${publique ? 'publique' : 'privée'}`;
    $('#salon-prive').classList.toggle('cache', publique);
    $('#salon-public').classList.toggle('cache', !publique);
    $('#texte-attente').firstChild.textContent = publique ? 'Recherche d\'un adversaire' : 'En attente d\'un adversaire';
    $('#salon').classList.remove('cache'); Effets.son.tour();
    let n = 0;
    clearInterval(attente);
    attente = setInterval(async () => {
      const s = Math.floor((Date.now() - debut) / 1000); $('#chrono-file').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      if (++n % 3) return;                                   // on interroge le serveur toutes les 1,5 s
      const { data } = await sb.from('parties').select('statut').eq('id', partieCreee).maybeSingle();
      if (data && data.statut === 'equipes') { clearInterval(attente); Effets.son.victoire(); $('#texte-attente').firstChild.textContent = 'Adversaire trouvé !'; setTimeout(() => location.href = 'equipe.html?p=' + partieCreee, 700); }
      else if (publique && n % 12 === 0) rpc('toujours_la', { p: partieCreee }).catch(() => {});
    }, 500);
  }
  document.querySelectorAll('[data-prive]').forEach(b => b.onclick = async () => {
    try {
      const [r] = await rpc('creer_partie', { p_mode: b.dataset.prive });
      $('#gros-code').innerHTML = [...r.code].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('');
      attendre(r.id, false, b.dataset.prive);
    } catch (e) { toast(/function|schema cache/.test(e.message) ? 'Lance d\'abord le script 05 dans Supabase.' : e.message, true); }
  });
  document.querySelectorAll('[data-public]').forEach(b => b.onclick = async () => {
    try {
      const id = await rpc('chercher_partie', { p_mode: b.dataset.public });
      const { data } = await sb.from('parties').select('statut').eq('id', id).maybeSingle();
      if (data && data.statut === 'equipes') { Effets.son.victoire(); location.href = 'equipe.html?p=' + id; return; }
      attendre(id, true, b.dataset.public);
    } catch (e) { toast(/function|schema cache/.test(e.message) ? 'Lance d\'abord le script 05 dans Supabase.' : e.message, true); }
  });
  // Invitation : un lien qui ouvre directement la partie (rejoindre.html?code=… renvoie vers index.html?code=…)
  // rejoindre.html porte les balises d'aperçu (Discord, WhatsApp, iMessage…).
  const lienInvitation = (code) => new URL('rejoindre.html?code=' + code, location.href.split('?')[0]).href;
  const copier = async (txt, msg) => { try { await navigator.clipboard.writeText(txt); toast(msg); } catch { toast(txt); } };
  $('#copier').onclick = () => copier($('#gros-code').textContent, 'Code copié : ' + $('#gros-code').textContent);
  $('#gros-code').onclick = () => $('#copier').click();
  $('#copier-lien').onclick = () => copier(lienInvitation($('#gros-code').textContent), 'Lien copié : colle-le dans Discord ou envoie-le à ton ami.');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    $('#partager').classList.remove('cache');
    $('#partager').onclick = () => { const code = $('#gros-code').textContent; navigator.share({ title: 'Protocole', text: `Rejoins ma partie de Protocole (code ${code}) :`, url: lienInvitation(code) }).catch(() => {}); };
  }
  $('#annuler').onclick = async (e) => {
    e.preventDefault(); clearInterval(attente);
    $('#salon').classList.add('cache');
    if (partieCreee) await rpc('abandonner', { p: partieCreee }).catch(() => {});
    partieCreee = null; listerParties();
  };

  // ----- Rejoindre avec un code -----
  async function rejoindre() {
    const code = $('#code').value.trim().toUpperCase();
    if (code.length !== 5) return toast('Le code fait 5 caractères.', true);
    try { const id = await rpc('rejoindre_partie', { p_code: code }); Effets.son.victoire(); location.href = 'equipe.html?p=' + id; }
    catch (e) { Effets.son.erreur(); toast(e.message, true); }
  }
  $('#rejoindre').onclick = rejoindre;
  $('#code').oninput = () => { $('#code').value = $('#code').value.toUpperCase(); };
  $('#code').onkeydown = (e) => { if (e.key === 'Enter') rejoindre(); };

  // ----- Parties en cours -----
  async function listerParties() {
    const { data } = await sb.from('parties').select('*')
      .in('statut', ['attente', 'equipes', 'en_cours']).order('maj_le', { ascending: false });
    const liste = (data || []).filter(p => p.joueur2);   // un salon sans adversaire ne sert à rien ici
    $('#en-cours').classList.toggle('cache', !liste.length);
    if (!liste.length) return;
    const autres = liste.map(p => p.joueur1 === profil.id ? p.joueur2 : p.joueur1);
    const { data: profils } = await sb.from('profils').select('id, pseudo').in('id', autres);
    const nom = (id) => pseudoSur(((profils || []).find(x => x.id === id) || {}).pseudo) || '?';
    $('#liste').innerHTML = liste.map(p => {
      const adv = p.joueur1 === profil.id ? p.joueur2 : p.joueur1;
      const etat = (MODES[p.mode] ? MODES[p.mode] + ' · ' : '') + (p.statut === 'en_cours' ? `Tour ${p.tour}` : 'Choix des équipes');
      const lien = p.statut === 'en_cours' ? 'partie.html?p=' + p.id : 'equipe.html?p=' + p.id;
      return `<a class="partie" href="${lien}"><span>contre <b>${nom(adv)}</b></span><span class="etat">${etat}</span><span class="go">Reprendre →</span></a>`;
    }).join('');
  }

  // ----- Elo (mode Classé) -----
  const RANGS = [[1400, 'Légende'], [1250, 'Diamant'], [1125, 'Or'], [1000, 'Argent'], [0, 'Bronze']];
  async function afficherElo() {
    const { data, error } = await sb.from('profils').select('elo, classees').eq('id', profil.id).maybeSingle();
    if (error || !data || data.elo == null) return;
    const rang = RANGS.find(([m]) => data.elo >= m)[1];
    $('#mon-elo').innerHTML = `<b>${data.elo}</b> Elo · ${rang}${data.classees ? ` · ${data.classees} partie${data.classees > 1 ? 's' : ''}` : ''}`;
  }

  demarrer();
})();
