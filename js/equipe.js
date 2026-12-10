// ===== Choix de l'équipe pour une partie en ligne (equipe.html?p=<id>) =====
(async () => {
  const $ = (s) => document.querySelector(s);
  const pid = param('p');
  const profil = sb ? await moi().catch(() => null) : null;
  if (!pid || !profil) { location.href = 'index.html'; return; }

  const lire = async () => (await sb.from('parties').select('*').eq('id', pid).maybeSingle()).data;
  let part = await lire();
  if (!part) { location.href = 'index.html'; return; }
  if (part.statut === 'en_cours' || part.statut === 'finie') { location.href = 'partie.html?p=' + pid; return; }
  if (part.statut === 'abandon') { toast('Cette partie a été annulée.', true); setTimeout(() => location.href = 'index.html', 2500); return; }

  const jeSuis1 = part.joueur1 === profil.id;
  const advId = jeSuis1 ? part.joueur2 : part.joueur1;
  $('#code-partie').textContent = part.code;
  if (advId) { const { data } = await sb.from('profils').select('pseudo').eq('id', advId).maybeSingle(); $('#adv').textContent = data ? data.pseudo : '?'; }

  const monType = () => jeSuis1 ? part.type1 : part.type2;
  const sonType = () => jeSuis1 ? part.type2 : part.type1;
  const majStatut = () => {
    const s = $('#statut-adv'), pret = !!sonType();
    s.textContent = pret ? 'équipe prête' : 'choisit son équipe'; s.classList.toggle('pret', pret);
  };
  majStatut();

  const MODES = { detente: 'Détente', draft: 'Draft', classe: 'Classé' };
  const mode = part.mode || 'detente';
  $('#mode-partie').textContent = (MODES[mode] || 'Détente') + (part.publique ? ' · publique' : ' · privée');
  const ecran = ChoixEquipe[mode === 'draft' ? 'draft' : 'ouvrir']($('#equipe'), {
    graine: pid + ':' + profil.id,
    bouton: 'Valider mon équipe',
    // les créatures choisies se posent sur la table, les 2 premières devant
    surChoix: (type, pris) => {
      document.querySelector('#eventail').innerHTML = pris.map((id, i) => `<img src="${imageDe(id)}" alt="" style="--i:${[-.5, .5, -1.7, 1.7][i]};${i > 1 ? 'opacity:.6;top:10px' : 'top:70px'}">`).join('');
    },
    valider: async ({ type, creatures, pioche }) => {
      await rpc('choisir_equipe', { p: pid, p_type: type, p_creatures: creatures, p_actives: creatures.slice(0, 2), p_pioche: pioche });
      Effets.son.victoire();
      ecran.aide('Équipe validée. En attente de ton adversaire…');
    },
  });

  // On attend que les deux équipes soient prêtes
  let fini = false;
  async function attendre() {
    while (!fini) {
      part = await lire() || part;
      majStatut();
      if (part.statut === 'en_cours') { fini = true; Effets.son.tour(); setTimeout(() => location.href = 'partie.html?p=' + pid, 700); return; }
      if (part.statut === 'abandon') { fini = true; toast('Ton adversaire a quitté la partie.', true); setTimeout(() => location.href = 'index.html', 2500); return; }
      await pause(1500);
    }
  }
  // Déjà validé (page rechargée) : on attend directement
  if (monType()) { if (ecran.bloquer) ecran.bloquer(); document.querySelectorAll('#equipe button').forEach(b => b.disabled = true); ecran.aide('Équipe validée. En attente de ton adversaire…'); }
  attendre();   // suit aussi l'adversaire pendant que je choisis
})();
