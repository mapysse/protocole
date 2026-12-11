// ===== Profil : pseudo, avatar, compte (e-mail + mot de passe), statistiques =====
// Un invité (connexion anonyme) peut créer un compte : son pseudo, son avatar, ses decks et ses parties passent sur le compte
// (fonctions preparer_transfert / finir_transfert du script 04).
(() => {
  const $ = (s) => document.querySelector(s);
  const ICI = location.origin + location.pathname;   // retour des liens envoyés par e-mail
  let profil = null, cpt = null, recup = false;

  if (sb) sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') { recup = true; rendre(); } });

  const erreurLisible = (e) => {
    const m = (e && e.message) || String(e);
    if (/invalid login/i.test(m)) return 'E-mail ou mot de passe incorrect.';
    if (/already.*registered|already been registered|already exists/i.test(m)) return 'Cet e-mail a déjà un compte : connecte-toi plutôt.';
    if (/password.*(6|short|least)/i.test(m)) return 'Le mot de passe doit faire au moins 6 caractères.';
    if (/rate limit|security purposes/i.test(m)) return 'Trop d\'essais d\'affilée : attends une minute.';
    if (/not confirmed/i.test(m)) return 'Confirme d\'abord ton e-mail avec le lien reçu.';
    if (/not authorized|sending|smtp/i.test(m)) return 'Supabase ne peut pas envoyer d\'e-mail à cette adresse (voir le LISEZMOI : désactiver « Confirm email »).';
    if (/email.*invalid|invalid.*email/i.test(m)) return 'E-mail invalide.';
    return m;
  };
  const occupe = async (btn, f) => { btn.disabled = true; btn.classList.add('charge'); try { await f(); } catch (e) { Effets.son.erreur(); toast(erreurLisible(e), true); } finally { btn.disabled = false; btn.classList.remove('charge'); } };
  const emailOk = (e) => /^\S+@\S+\.\S+$/.test(e);

  // ----- Passage invité → compte -----
  const jetonInvite = async () => {
    if (!cpt || !cpt.anonyme) return localStorage.getItem('jdc-transfert');
    try { return await rpc('preparer_transfert'); } catch { return null; }
  };
  async function finirTransfert(jeton) {
    localStorage.removeItem('jdc-transfert');
    if (!jeton) return null;
    try { return await rpc('finir_transfert', { p_jeton: jeton }); } catch { return null; }
  }

  async function charger() {
    if (!sb) { $('#profil').innerHTML = '<p class="vide">Connexion à Supabase impossible.</p>'; return; }
    cpt = await compte();
    // retour du lien de confirmation par e-mail : on finit le passage invité → compte
    if (cpt && !cpt.anonyme && localStorage.getItem('jdc-transfert')) await finirTransfert(localStorage.getItem('jdc-transfert'));
    profil = cpt ? await moi().catch(() => null) : null;
    rendre(); Nav.majMoi();
  }

  // ----- En-tête : avatar, pseudo, statut, stats -----
  const avatarStyle = (id) => id && PAGES[id] ? `background-image:url(${imageDe(id)});--c:${COULEURS[CRE[id].type]}` : '--c:var(--or)';
  function entete() {
    const statut = !cpt ? 'Pas connecté' : cpt.anonyme ? 'Invité · ce navigateur seulement' : `Compte · ${cpt.email}`;
    return `<header class="profil-tete">
      <button class="grand-avatar" id="ouvrir-avatars" style="${avatarStyle(profil && profil.avatar)}" title="Changer d'avatar">${profil && profil.avatar ? '' : (profil ? profil.pseudo[0].toUpperCase() : '?')}<span>Changer</span></button>
      <div><h1>${profil ? profil.pseudo : 'Bienvenue'}</h1><p class="statut ${cpt && !cpt.anonyme ? 'ok' : ''}">${statut}</p></div>
      <div class="stats" id="stats"></div>
    </header>`;
  }

  // ----- Blocs -----
  const champPseudo = () => `<div class="ligne"><input id="nv-pseudo" maxlength="20" value="${profil ? profil.pseudo : ''}" placeholder="Ton pseudo"><button class="btn" id="sauver-pseudo">${profil ? 'Changer' : 'Entrer'}</button></div>`;
  const blocPseudo = () => `<section class="carte-verre"><h3>Pseudo</h3>${champPseudo()}
    <p class="petit" style="margin-top:14px">Clique sur ton avatar, en haut, pour choisir une créature.</p></section>`;

  const blocCreer = () => `<section class="carte-verre mise-en-avant"><h3>Crée ton compte</h3>
    <p>Pour retrouver ton pseudo, tes decks et tes parties sur n'importe quel ordinateur. Tout ce que tu as fait en invité passe sur ton compte.</p>
    <label>E-mail</label><input id="c-email" type="email" autocomplete="email" placeholder="toi@exemple.fr">
    <label>Mot de passe</label><input id="c-mdp" type="password" autocomplete="new-password" placeholder="6 caractères minimum">
    <p class="actions"><button class="btn plein" id="creer-compte">Créer mon compte</button></p></section>`;

  const blocConnexion = (titre = 'J\'ai déjà un compte') => `<section class="carte-verre"><h3>${titre}</h3>
    ${cpt && cpt.anonyme ? '<p class="petit">Tes decks d\'invité seront ajoutés à ton compte.</p>' : ''}
    <label>E-mail</label><input id="l-email" type="email" autocomplete="email">
    <label>Mot de passe</label><input id="l-mdp" type="password" autocomplete="current-password">
    <p class="actions"><button class="btn plein" id="connexion">Se connecter</button> <a href="#" id="oubli">Mot de passe oublié ?</a></p></section>`;

  const blocCompte = () => `<section class="carte-verre"><h3>Mon compte</h3>
    <p>Connecté avec <b>${cpt.email}</b>.</p>
    <label>Nouveau mot de passe</label><div class="ligne"><input id="m-mdp" type="password" autocomplete="new-password" placeholder="6 caractères minimum"><button class="btn" id="changer-mdp">Changer</button></div>
    <p class="actions"><button class="btn" id="deconnexion">Se déconnecter</button></p></section>`;

  const blocRecup = () => `<section class="carte-verre mise-en-avant"><h3>Nouveau mot de passe</h3>
    <input id="r-mdp" type="password" autocomplete="new-password" placeholder="6 caractères minimum">
    <p class="actions"><button class="btn plein" id="valider-recup">Enregistrer</button></p></section>`;

  function rendre() {
    let blocs = '';
    if (recup) blocs = blocRecup();
    else if (!cpt) blocs = blocConnexion('Se connecter') + `<section class="carte-verre"><h3>Pas encore de compte ?</h3><p>Commence en invité avec un pseudo : tu pourras créer ton compte ensuite sans rien perdre.</p>${champPseudo()}</section>`;
    else if (cpt.anonyme) blocs = blocPseudo() + blocCreer() + blocConnexion();
    else blocs = blocPseudo() + blocCompte();
    $('#profil').innerHTML = entete() + `<div class="avatars cache" id="avatars"></div>${cpt && profil ? blocHistorique() : ''}<div class="blocs">${blocs}</div>`;
    brancher(); stats(); historique();
  }

  async function stats() {
    const el = $('#stats'); if (!el || !cpt) return;
    let s = { jouees: 0, victoires: 0, egalites: 0 };
    try { const r = await rpc('mes_stats'); if (r && r[0]) s = r[0]; } catch { /* script 4 pas encore lancé */ }
    const nbDecks = (await Decks.mes().catch(() => [])).length;
    let e = null; try { e = (await sb.from('profils').select('elo').eq('id', cpt.id).maybeSingle()).data; } catch {}
    let gm = null; try { gm = (await sb.from('profils').select('gemmes').eq('id', cpt.id).maybeSingle()).data; } catch { /* script 7 pas encore lancé */ }
    const def = s.jouees - s.victoires - s.egalites, taux = s.jouees ? Math.round(100 * s.victoires / s.jouees) : 0;
    el.innerHTML = `<div class="anneau" style="--p:${taux}"><b>${taux}<small>%</small></b><span>victoires</span></div>
      <div class="chiffres"><div><b>${s.jouees}</b><small>parties</small></div><div><b class="v">${s.victoires}</b><small>gagnées</small></div><div><b class="d">${def}</b><small>perdues</small></div><div><b>${s.egalites}</b><small>égalités</small></div><div><b>${nbDecks}</b><small>decks</small></div>${e && e.elo != null ? `<div><b class="elo">${e.elo}</b><small>Elo</small></div>` : ''}${gm && gm.gemmes != null ? `<div><b class="gemmes">${gm.gemmes}</b><small>gemmes</small></div>` : ''}</div>`;
  }

  // ----- Historique des parties (script 12 : mes_parties, replay_partie) -----
  const blocHistorique = () => `<section class="carte-verre historique" id="historique">
    <header><h3>Historique</h3><div class="segment" id="hist-filtre"><button data-f="tout" class="on">Tout</button><button data-f="ligne">En ligne</button><button data-f="bot">Bot</button></div></header>
    <ul class="hist-liste" id="hist-liste"><li class="hist-vide"><span class="tourne"></span>Chargement…</li></ul>
    <div id="hist-bas"></div></section>`;
  let parties = [], filtre = 'tout', finListe = false;
  const E = (s) => Bilan.esc(s);
  function ligneHist(b) {
    const [lettre] = Bilan.RESULTATS[b.resultat] || ['?'];
    const avatarAdv = b.adv_avatar && PAGES[b.adv_avatar] ? `<i style="background-image:url(${imageDe(b.adv_avatar)})"></i>` : '';
    const mode = b.source === 'bot' ? (b.mode === 'draft' ? 'Bot · Draft' : 'Bot') : (Bilan.MODES[b.mode] || b.mode);
    const types = [b.type, b.adv_type].filter(Boolean).map(t => TYPES[t] ? TYPES[t].nom : t);
    const pastille = b.type && COULEURS[b.type] ? `<span class="hist-pt" style="--c:${COULEURS[b.type]}"></span>` : '';
    const elo = b.elo != null ? `<span class="elo ${b.elo >= 0 ? 'plus' : 'moins'}">${b.elo >= 0 ? '+' : ''}${b.elo}</span>` : '';
    const mvp = b.mvp && PAGES[b.mvp] ? `<span class="mvp" title="MVP : ${E(Bilan.nomCarte(b.mvp))}" style="background-image:url(${imageDe(b.mvp)});--c:${COULEURS[Bilan.typeDe(b.mvp)]}"></span>` : '';
    return `<li><button class="hist-ligne" data-id="${b.id}" ${b.replay ? '' : 'data-sans-replay'}>
      <span class="hist-res ${b.resultat}">${avatarAdv}<span>${lettre}</span></span>
      <span class="hist-txt"><span class="hist-nom"><b>${E(b.adv_nom || 'Adversaire')}</b>${elo}</span>
        <small>${pastille}${E(mode)} · ${b.tours} tour${b.tours > 1 ? 's' : ''}${b.abandon ? ' · abandon' : ''}${b.resultat === 'annulee' ? ' · annulée' : ''}</small>
        <small class="quand">${Bilan.quand(b.fini_le)}</small></span>
      <span class="hist-fin">${mvp}<span class="chevron">›</span></span></button></li>`;
  }
  function afficherHist() {
    const ul = $('#hist-liste'); if (!ul) return;
    const vues = parties.filter(b => filtre === 'tout' || b.source === filtre);
    ul.innerHTML = vues.length ? vues.map(ligneHist).join('')
      : `<li class="hist-vide">${parties.length ? 'Aucune partie de ce genre pour l\'instant.' : 'Pas encore de partie terminée. <a href="index.html">Lance-toi →</a>'}</li>`;
    $('#hist-bas').innerHTML = (!finListe && parties.length ? '<button class="btn hist-plus" id="hist-plus">Parties plus anciennes</button>' : '')
      + (estAdmin ? '<a class="lien-stats" href="stats.html">Stats par carte (équilibrage) →</a>' : '');
    ul.querySelectorAll('.hist-ligne').forEach(b => b.onclick = () => ouvrir(+b.dataset.id, b));
    const plus = $('#hist-plus'); if (plus) plus.onclick = () => occupe(plus, () => chargerHist(true));
  }
  let estAdmin = false;
  async function chargerHist(suite) {
    const avant = suite && parties.length ? parties[parties.length - 1].fini_le : null;
    const r = await rpc('mes_parties', { p_limite: 30, p_avant: avant });
    parties = suite ? parties.concat(r || []) : (r || []);
    finListe = !r || r.length < 30;
    afficherHist();
  }
  async function historique() {
    if (!$('#historique')) return;
    document.querySelectorAll('#hist-filtre button').forEach(b => b.onclick = () => {
      filtre = b.dataset.f; document.querySelectorAll('#hist-filtre button').forEach(x => x.classList.toggle('on', x === b)); afficherHist();
    });
    try { await chargerHist(false); }
    catch (e) {
      $('#hist-liste').innerHTML = `<li class="hist-vide">${/function|schema cache/.test(e.message) ? 'L\'historique arrive dès que le script 12 est lancé dans Supabase.' : E(e.message)}</li>`;
      return;
    }
    estAdmin = await rpc('est_admin').catch(() => false);
    afficherHist();
  }
  async function ouvrir(id, bouton) {
    bouton.disabled = true;
    try {
      const d = await rpc('replay_partie', { p_bilan: id });
      if (!d) throw new Error('Partie introuvable.');
      if (d.bilan && d.bilan.source === 'bot') d.noms = [profil.pseudo, 'Bot'];
      Bilan.ouvrirReplay(d, { fermer: () => bouton.focus() });
    } catch (e) { toast(e.message, true); }
    finally { bouton.disabled = false; }
  }

  function brancher() {
    const on = (id, f) => { const b = $('#' + id); if (b) b.onclick = (e) => { e.preventDefault(); occupe(b, f); }; };
    on('sauver-pseudo', async () => {
      const p = $('#nv-pseudo').value.trim(); if (p.length < 2) throw new Error('Au moins 2 caractères.');
      await seConnecter(p); Effets.son.pose(); toast('Pseudo enregistré.'); await charger();
    });
    on('creer-compte', async () => {
      const email = $('#c-email').value.trim(), mdp = $('#c-mdp').value;
      if (!emailOk(email)) throw new Error('E-mail invalide.');
      if (mdp.length < 6) throw new Error('Le mot de passe doit faire au moins 6 caractères.');
      const jeton = await jetonInvite();
      const { data, error } = await sb.auth.signUp({ email, password: mdp, options: { emailRedirectTo: ICI } });
      if (error) throw error;
      if (data.session) { await finirTransfert(jeton); Effets.son.victoire(); toast('Compte créé !'); await charger(); }
      else { if (jeton) localStorage.setItem('jdc-transfert', jeton); toast('Compte créé : ouvre le lien reçu par e-mail, puis connecte-toi ici.'); }
    });
    on('connexion', async () => {
      const jeton = await jetonInvite();
      const { error } = await sb.auth.signInWithPassword({ email: $('#l-email').value.trim(), password: $('#l-mdp').value });
      if (error) throw error;
      const t = await finirTransfert(jeton);
      Effets.son.victoire(); toast(t === 'decks' ? 'Connecté. Tes decks d\'invité ont été ajoutés.' : 'Connecté.'); await charger();
    });
    on('oubli', async () => {
      const email = (($('#l-email') || {}).value || '').trim();
      if (!emailOk(email)) throw new Error('Écris d\'abord ton e-mail juste au-dessus.');
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: ICI }); if (error) throw error;
      toast('E-mail envoyé : clique sur le lien pour choisir un nouveau mot de passe.');
    });
    on('valider-recup', async () => {
      const mdp = $('#r-mdp').value; if (mdp.length < 6) throw new Error('Le mot de passe doit faire au moins 6 caractères.');
      const { error } = await sb.auth.updateUser({ password: mdp }); if (error) throw error;
      recup = false; toast('Mot de passe changé.'); await charger();
    });
    on('changer-mdp', async () => {
      const mdp = $('#m-mdp').value; if (mdp.length < 6) throw new Error('Le mot de passe doit faire au moins 6 caractères.');
      const { error } = await sb.auth.updateUser({ password: mdp }); if (error) throw error; $('#m-mdp').value = ''; toast('Mot de passe changé.');
    });
    on('deconnexion', async () => { await sb.auth.signOut(); toast('Déconnecté.'); await charger(); });
    const pseudo = $('#nv-pseudo'); if (pseudo) pseudo.onkeydown = (e) => { if (e.key === 'Enter') $('#sauver-pseudo').click(); };
    ['c-mdp', 'l-mdp'].forEach(id => { const i = $('#' + id); if (i) i.onkeydown = (e) => { if (e.key === 'Enter') $(id === 'c-mdp' ? '#creer-compte' : '#connexion').click(); }; });

    // ----- Avatar : une créature au choix -----
    const ouvrir = $('#ouvrir-avatars'), grille = $('#avatars');
    ouvrir.onclick = () => {
      if (!profil) return toast('Choisis d\'abord un pseudo.', true);
      if (!grille.classList.contains('cache')) { grille.classList.add('cache'); return; }
      grille.innerHTML = `<h3>Choisis ton avatar</h3><div class="grille-avatars">${Object.entries(TYPES).flatMap(([t, T]) => T.creatures.map(c =>
        `<button data-a="${c.id}" class="${profil.avatar === c.id ? 'on' : ''}" style="background-image:url(${imageDe(c.id)});--c:${COULEURS[t]}" title="${c.nom}"></button>`)).join('')}</div>`;
      grille.classList.remove('cache');
      grille.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      grille.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
        const { error } = await sb.from('profils').update({ avatar: b.dataset.a }).eq('id', profil.id);
        if (error) return toast(/avatar/.test(error.message) ? 'Lance d\'abord le script 04 dans Supabase.' : error.message, true);
        profil.avatar = b.dataset.a; Effets.son.pose(); rendre(); Nav.majMoi();
      });
    };
  }

  charger();
})();
