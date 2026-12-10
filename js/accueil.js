// ===== Accueil : pseudo, créer / rejoindre une partie, parties en cours =====
(() => {
  const $ = (s) => document.querySelector(s);
  let profil = null;

  // Éventail de cartes en fond (une créature par famille)
  const ids = Object.values(TYPES).map(T => T.creatures[0].id);
  $('#eventail').innerHTML = ids.map((id, i) => `<img src="${imageDe(id)}" alt="" style="--i:${i - 2}">`).join('');
  document.querySelectorAll('[data-carte]').forEach(im => { if (PAGES[im.dataset.carte]) im.src = imageDe(im.dataset.carte); else im.remove(); });

  const montrer = (id) => ['#etape-pseudo', '#etape-menu'].forEach(s => $(s).classList.toggle('cache', s !== id));

  async function demarrer() {
    if (!sb) { toast('Connexion à Supabase impossible (pas d\'internet ?). L\'entraînement contre le bot marche quand même.', true); montrer('#etape-menu'); return; }
    profil = await moi().catch(() => null);
    if (!profil) { montrer('#etape-pseudo'); $('#pseudo').focus(); return; }
    $('#nom').textContent = profil.pseudo;
    montrer('#etape-menu');
    // Code dans le lien (index.html?code=ABCDE) : on rejoint directement
    if (param('code')) { $('#code').value = param('code'); rejoindre(); }
    listerParties();
  }

  // ----- Pseudo -----
  $('#entrer').onclick = async () => {
    const p = $('#pseudo').value.trim();
    if (p.length < 2) return toast('Au moins 2 caractères.', true);
    try { profil = await seConnecter(p); Effets.son.pose(); demarrer(); }
    catch (e) { toast(e.message, true); }
  };
  $('#pseudo').onkeydown = (e) => { if (e.key === 'Enter') $('#entrer').click(); };
  $('#changer').onclick = (e) => { e.preventDefault(); $('#pseudo').value = profil ? profil.pseudo : ''; montrer('#etape-pseudo'); $('#pseudo').focus(); };

  // ----- Créer : on affiche le code et on attend -----
  let attente = null, partieCreee = null;
  $('#creer').onclick = async () => {
    try {
      const [r] = await rpc('creer_partie');
      partieCreee = r.id;
      $('#gros-code').innerHTML = [...r.code].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('');
      $('#salon').classList.remove('cache'); Effets.son.tour();
      attente = setInterval(async () => {
        const { data } = await sb.from('parties').select('statut').eq('id', partieCreee).maybeSingle();
        if (data && data.statut === 'equipes') { clearInterval(attente); Effets.son.victoire(); setTimeout(() => location.href = 'equipe.html?p=' + partieCreee, 600); }
      }, 1500);
    } catch (e) { toast(e.message, true); }
  };
  $('#copier').onclick = async () => {
    const code = $('#gros-code').textContent;
    try { await navigator.clipboard.writeText(code); toast('Code copié : ' + code); } catch { toast(code); }
  };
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
    const { data } = await sb.from('parties').select('id, code, statut, tour, joueur1, joueur2, type1, type2, maj_le')
      .in('statut', ['attente', 'equipes', 'en_cours']).order('maj_le', { ascending: false });
    const liste = (data || []).filter(p => p.joueur2);   // un salon sans adversaire ne sert à rien ici
    $('#en-cours').classList.toggle('cache', !liste.length);
    if (!liste.length) return;
    const autres = liste.map(p => p.joueur1 === profil.id ? p.joueur2 : p.joueur1);
    const { data: profils } = await sb.from('profils').select('id, pseudo').in('id', autres);
    const nom = (id) => ((profils || []).find(x => x.id === id) || {}).pseudo || '?';
    $('#liste').innerHTML = liste.map(p => {
      const adv = p.joueur1 === profil.id ? p.joueur2 : p.joueur1;
      const etat = p.statut === 'en_cours' ? `Tour ${p.tour}` : 'Choix des équipes';
      const lien = p.statut === 'en_cours' ? 'partie.html?p=' + p.id : 'equipe.html?p=' + p.id;
      return `<a class="partie" href="${lien}"><span>contre <b>${nom(adv)}</b></span><span class="etat">${etat}</span><span class="go">Reprendre →</span></a>`;
    }).join('');
  }

  demarrer();
})();
