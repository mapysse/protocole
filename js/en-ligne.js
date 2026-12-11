// ===== Partie en ligne : brancher le plateau sur Supabase =====
// Les deux écrans calculent chaque tour avec les mêmes règles (voir synchro.js).
// Supabase garde : les mains et pioches (cachées), les cartes posées, les choix
// faits pendant un tour, et l'état du plateau après chaque tour.

const EnLigne = (() => {
  let pid, part, uid, MOI, noms, G, tourEnCours = 0, fini = false;
  const pretsAdv = new Set();

  // ---------- Attendre quelque chose (temps réel + vérification toutes les 2 s) ----------
  const reveils = new Set();
  const reveiller = () => { for (const r of [...reveils]) r(); reveils.clear(); };
  async function attendre(test) {
    for (;;) {
      if (fini) return new Promise(() => {});   // partie arrêtée : on n'avance plus
      const v = await test();
      if (v != null) return v;
      await Promise.race([pause(2000), new Promise(r => reveils.add(r))]);
    }
  }
  // Réessayer un appel réseau qui échoue (coupure, etc.)
  async function essayer(f, n = 5) {
    for (let i = 1; ; i++) {
      try { return await f(); }
      catch (e) { if (i >= n) throw e; console.warn(e); await pause(800 * i); }
    }
  }

  // ---------- Lectures ----------
  async function lirePartie() {
    const { data, error } = await sb.from('parties').select('*').eq('id', pid).maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  }
  async function lireMain() {
    const { data, error } = await sb.from('mains').select('cartes, creatures').eq('partie_id', pid).eq('joueur', uid).maybeSingle();
    if (error) throw new Error(error.message);
    return data || { cartes: [], creatures: [] };
  }
  // pi : le joueur (0 ou 1) à qui revient ce choix ; on ignore tout ce que l'autre aurait pu écrire à sa place
  async function lireChoix(t, n, pi) {
    const { data } = await sb.from('choix').select('valeur').eq('partie_id', pid).eq('tour', t).eq('n', n)
      .eq('joueur', [part.joueur1, part.joueur2][pi]).maybeSingle();
    return data ? data.valeur : null;
  }

  // ---------- Construire la partie du tour ----------
  async function construire(p) {
    const mienne = await lireMain();
    return Synchro.construire(p, mienne, MOI, noms, G);
  }

  // ---------- Le tour ----------
  async function envoyer(mien) {
    const t = part.tour; tourEnCours = t;
    try { await rpc('programmer', { p: pid, p_cartes: mien.map(Synchro.actionVersJson) }); }
    catch (e) { if (!/Déjà prêt/.test(e.message)) { erreur('Impossible d\'envoyer tes cartes : ' + e.message); return new Promise(() => {}); } }
    canal && canal.send({ type: 'broadcast', event: 'pret', payload: { tour: t, joueur: MOI } });
    const lignes = await attendre(async () => {
      const { data } = await sb.from('programmations').select('joueur, cartes').eq('partie_id', pid).eq('tour', t);
      if (!data || data.length < 2) return null;
      return [part.joueur1, part.joueur2].map(j => data.find(r => r.joueur === j).cartes);
    });
    return Synchro.programmes(G, MOI, mien, lignes, t);
  }

  let photo = null;
  function avantResolution(g) {
    // progs déjà connus par le moteur : on retrouve les capacités posées par leur numéro commun
    const posees = new Set([0, 1].map(pos => Synchro.uidPose(tourEnCours, MOI, pos)));
    const p = g.players[MOI];
    p.aPiocher = 0;
    photo = { main: new Set(p.hand.filter(k => !posees.has(k.uid)).map(k => k.uid)), enMain: p.creatures.filter(c => c.zone === 'hand').map(c => c.uid) };
    return photo;
  }

  async function apresResolution(g, avant) {
    const t = tourEnCours;
    const b = Synchro.bilan(g, MOI, avant);
    const snap = Synchro.masquer(g);
    await essayer(() => rpc('fin_tour_joueur', { p: pid, p_tour: t, p_rendues: b.rendues, p_sorties: b.sorties, p_pioches: b.pioches }));
    const gagnant = g.over ? (g.winner === -1 ? null : [part.joueur1, part.joueur2][g.winner]) : null;
    await essayer(() => rpc('enregistrer_tour', { p: pid, p_tour: t, p_etat: snap, p_evenements: g.log, p_gagnant: gagnant, p_fin: !!g.over }));
    if (g.over) { fini = true; return; }
    // On attend que le tour suivant soit ouvert, puis on repart de l'état enregistré
    part = await attendre(async () => { const p = await lirePartie(); return p && (p.tour > t || p.statut !== 'en_cours') ? p : null; });
    if (part.statut !== 'en_cours') { if (part.statut === 'abandon') finParAbandon(); else finParServeur(); return new Promise(() => {}); }
    if (part.etat.snap && JSON.stringify(part.etat.snap) !== JSON.stringify(snap)) console.warn('Les deux écrans ne sont pas d\'accord : on garde l\'état enregistré.');
    const neuf = await construire(part);
    Object.keys(G).forEach(k => delete G[k]);
    Object.assign(G, neuf);
  }

  // ---------- Choix pendant le tour ----------
  const choixDistant = (n, pi) => attendre(() => lireChoix(tourEnCours, n, pi));
  const choixDejaFait = (n) => lireChoix(tourEnCours, n, MOI);
  const envoyerChoix = (n, v) => essayer(() => rpc('faire_choix', { p: pid, p_tour: tourEnCours, p_n: n, p_valeur: v }));

  // ---------- Abandon ----------
  // La partie s'est arrêtée côté serveur pendant qu'on jouait (écrans en désaccord en Classé)
  function finParServeur() {
    if (fini) return; fini = true;
    G.over = true; G.winner = part.gagnant ? (part.gagnant === part.joueur1 ? 0 : 1) : -1;
    if (part.contestee) Plateau.finDePartie(null, 'PARTIE ANNULÉE');   // l'explication s'affiche sous les chiffres
    else Plateau.finDePartie();
  }
  function finParAbandon() {
    if (fini) return; fini = true;
    const gagne = part.gagnant === uid;
    G.over = true; G.winner = gagne ? MOI : 1 - MOI;
    Plateau.finDePartie(gagne ? 'Ton adversaire a abandonné. ' : 'Tu as abandonné. ');
  }
  function demanderAbandon() {
    const v = document.createElement('div'); v.className = 'voile';
    v.innerHTML = `<div class="boite"><h2>Abandonner ?</h2><p>La victoire ira à ton adversaire.</p>
      <div class="choix"><button class="btn" id="non">Continuer</button><button class="btn plein rouge" id="oui">Abandonner</button></div></div>`;
    document.body.appendChild(v);
    v.querySelector('#non').onclick = () => v.remove();
    v.querySelector('#oui').onclick = async () => {
      v.remove();
      try { await rpc('abandonner', { p: pid }); part = await lirePartie(); finParAbandon(); } catch (e) { toast(e.message, true); }
    };
  }

  function erreur(msg) {
    toast(msg + ' La page va se recharger.', true);
    setTimeout(() => location.reload(), 3500);
  }

  // ---------- Temps réel ----------
  let canal = null;
  function ecouter() {
    const f = `partie_id=eq.${pid}`;
    canal = sb.channel('partie:' + pid)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'parties', filter: `id=eq.${pid}` }, (e) => {
        reveiller();
        if (e.new && e.new.statut === 'abandon' && !fini) { part = { ...part, ...e.new }; finParAbandon(); }
        else if (e.new && e.new.statut === 'finie' && !fini) { part = { ...part, ...e.new }; finParServeur(); }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'programmations', filter: f }, reveiller)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'choix', filter: f }, reveiller)
      // Emotes de l'adversaire (js/emotes.js) : rien n'est enregistré, seulement relayé en direct
      .on('broadcast', { event: 'emote' }, ({ payload }) => {
        if (payload && payload.joueur !== MOI && typeof Emotes !== 'undefined') Emotes.recevoir(payload.id);
      })
      .on('broadcast', { event: 'pret' }, ({ payload }) => {
        if (payload.joueur === MOI) return;
        pretsAdv.add(payload.tour);
        if (payload.tour === part.tour) Plateau.adversairePret();
      })
      .subscribe();
    // filet de sécurité : l'abandon de l'adversaire même sans temps réel
    setInterval(async () => {
      if (fini) return;
      const p = await lirePartie().catch(() => null);
      if (p && p.statut === 'abandon') { part = p; finParAbandon(); }
      else if (p && p.statut === 'finie') { part = p; finParServeur(); }
    }, 6000);
  }

  // ---------- Fin de partie : résultat validé par le serveur, Elo, revanche ----------
  // Le serveur ne déclare le gagnant que quand les deux écrans ont envoyé le même résultat (script 12).
  const cote = () => MOI ? 'j2' : 'j1';
  async function resultatServeur(boite) {
    const debut = Date.now();
    let p = part;
    if (p.statut === 'en_cours') Bilan.ligne(boite, '<span class="tourne"></span>Vérification du résultat avec l\'écran de ton adversaire…', 'attente');
    for (let n = 0; p.statut === 'en_cours'; n++) {
      await pause(1500);
      // l'autre écran ne répond plus : au bout de 3 minutes, le serveur accepte le résultat seul
      if (Date.now() - debut > 185000 && n % 10 === 0) await rpc('valider_fin', { p: pid }).catch(() => null);
      p = (await lirePartie().catch(() => null)) || p;
      if (Date.now() - debut > 30000 && n === 20) Bilan.ligne(boite, '<span class="tourne"></span>Ton adversaire ne répond plus. Résultat validé automatiquement d\'ici 3 minutes.', 'attente');
    }
    part = p;
    if (p.contestee) {
      const h = boite.querySelector('h2'); h.textContent = 'PARTIE ANNULÉE';
      boite.classList.remove('victoire', 'defaite', 'egalite'); boite.classList.add('annulee');
      Bilan.ligne(boite, 'Les deux écrans n\'ont pas calculé le même résultat. Partie annulée : aucun point, aucun défi.', 'erreur');
    } else {
      let html = p.statut === 'abandon' ? '' : '<span class="ok">✓</span> Résultat validé par le serveur';
      if (p.mode === 'classe') {
        let d = p.etat && p.etat.elo ? p.etat.elo[cote()] : null;
        for (let i = 0; d == null && i < 6; i++) { await pause(800); p = (await lirePartie().catch(() => null)) || p; d = p.etat && p.etat.elo ? p.etat.elo[cote()] : null; }
        if (d != null) {
          const { data } = await sb.from('profils').select('elo').eq('id', uid).maybeSingle();
          const gm = p.etat.gemmes ? p.etat.gemmes[cote()] : 0;   // +5 gemmes pour une victoire (script 08)
          html += `${html ? '<br>' : ''}<b class="${d >= 0 ? 'plus' : 'moins'}">${d >= 0 ? '+' : ''}${d} Elo</b>${data ? ` · ${data.elo} au total` : ''}${gm ? ` · <b class="gemmes-gain">+${gm} gemmes</b>` : ''}`;
        }
      }
      Bilan.ligne(boite, html, 'valide');
    }
    surveillerRevanche(boite);
  }

  // Revanche : le premier qui clique propose, l'autre voit « Accepter la revanche »
  let maRevanche = null;
  async function revanche(boite, bouton) {
    if (maRevanche) {   // annuler ma proposition
      await rpc('abandonner', { p: maRevanche }).catch(() => {});
      maRevanche = null; bouton.textContent = 'Revanche'; bouton.classList.remove('attend'); return;
    }
    bouton.disabled = true;
    try {
      const id = await rpc('revanche', { p: pid });
      const { data } = await sb.from('parties').select('statut, joueur1').eq('id', id).maybeSingle();
      if (data && data.statut === 'equipes') { Effets.son.victoire(); location.href = 'equipe.html?p=' + id; return; }
      maRevanche = id; bouton.classList.add('attend');
      bouton.innerHTML = `<span class="tourne"></span>En attente de ${noms[1 - MOI]}… <small>annuler</small>`;
      for (;;) {
        await pause(1500);
        if (maRevanche !== id) return;
        const r = (await sb.from('parties').select('statut').eq('id', id).maybeSingle()).data;
        if (r && r.statut === 'equipes') { Effets.son.victoire(); location.href = 'equipe.html?p=' + id; return; }
        if (!r || r.statut === 'abandon') { maRevanche = null; bouton.textContent = 'Revanche'; bouton.classList.remove('attend'); return; }
      }
    } catch (e) { toast(/function|schema cache/.test(e.message) ? 'Lance d\'abord le script 12 dans Supabase.' : e.message, true); }
    finally { bouton.disabled = false; }
  }
  async function surveillerRevanche(boite) {
    const bouton = boite.querySelector('#revanche'); if (!bouton) return;
    for (let n = 0; n < 400 && document.body.contains(bouton); n++) {
      const p = await lirePartie().catch(() => null);
      if (p && p.revanche && !maRevanche) {
        const { data: r } = await sb.from('parties').select('joueur1, statut').eq('id', p.revanche).maybeSingle();
        const proposee = r && r.joueur1 !== uid && r.statut === 'attente';
        bouton.classList.toggle('propose', !!proposee);
        bouton.textContent = proposee ? 'Accepter la revanche' : 'Revanche';
        Bilan.ligne(boite, (boite.querySelector('.fin-verif').innerHTML.replace(/<span class="revanche-note">.*<\/span>/, '')) +
          (proposee ? `<span class="revanche-note"><br><b>${noms[1 - MOI]}</b> te propose une revanche.</span>` : ''), boite.querySelector('.fin-verif').className.replace('fin-verif', '').trim());
      }
      await pause(2000);
    }
  }

  // ---------- Lancement ----------
  async function lancer(id) {
    pid = id;
    const profil = sb ? await moi() : null;
    if (!profil) { location.href = 'index.html'; return; }
    uid = profil.id;
    part = await lirePartie();
    if (!part) { toast('Partie introuvable.', true); setTimeout(() => location.href = 'index.html', 2000); return; }
    if (part.statut === 'attente' || part.statut === 'equipes') { location.href = 'equipe.html?p=' + pid; return; }
    MOI = part.joueur1 === uid ? 0 : 1;
    const { data: profils } = await sb.from('profils').select('id, pseudo').in('id', [part.joueur1, part.joueur2]);
    noms = [part.joueur1, part.joueur2].map(j => pseudoSur((profils.find(p => p.id === j) || {}).pseudo) || 'Adversaire');

    // Effets de terrain équipés (boutique) : le mien de mon côté, celui de l'adversaire en face
    const effets = typeof Terrains !== 'undefined' ? await Terrains.effetsDe([part.joueur1, part.joueur2]).catch(() => ({})) : {};
    const terrains = [effets[part.joueur1] || null, effets[part.joueur2] || null];

    G = await construire(part);
    ecouter();
    if (typeof Emotes !== 'undefined') Emotes.brancher({
      nomAdv: noms[1 - MOI],
      envoyer: (id) => canal && canal.send({ type: 'broadcast', event: 'emote', payload: { id, joueur: MOI } }),
    });

    // Bouton Abandonner dans la colonne
    const ab = document.createElement('button'); ab.textContent = 'Abandon'; ab.onclick = () => { if (!fini) demanderAbandon(); };
    document.querySelector('.outils').prepend(ab);

    // Déjà prêt pour ce tour (page rechargée) ? On reprend où on en était.
    let reprise = null;
    if (part.statut === 'en_cours') {
      const { data } = await sb.from('programmations').select('joueur').eq('partie_id', pid).eq('tour', part.tour).eq('joueur', uid);
      if (data && data.length) reprise = (g, ctl) => ctl.pret();
    } else {
      fini = true;
      reprise = () => {
        fini = false;
        if (part.statut === 'abandon') finParAbandon(); else finParServeur();
      };
    }

    Plateau.demarrer(G, {
      moi: MOI, terrains,
      envoyer, choixDistant, choixDejaFait, envoyerChoix, avantResolution, apresResolution,
      preparerAdversaire: () => { if (pretsAdv.has(part.tour)) Plateau.adversairePret(); },
      reprise,
      autoMoi: param('autojeu') !== null,   // tests automatiques
      // Rejouer : même file d'attente (partie publique) ou l'accueil (partie privée)
      rejouer: () => location.href = part.publique ? 'index.html?chercher=' + part.mode : 'index.html',
      texteRejouer: part.publique ? 'Rejouer' : 'Nouvelle partie',
      accueil: 'index.html',
      revanche: (boite, bouton) => revanche(boite, bouton),
      apresFin: (boite) => resultatServeur(boite),
    });
  }

  return { lancer };
})();
