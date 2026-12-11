// ===== Stats par carte (équilibrage) : réservé aux admins (script 12 : table admins, stats_cartes, stats_resume) =====
// « Dans le deck » : parties où la carte était dans le deck du joueur. « Jouée » : capacité posée / créature entrée sur le terrain.
(() => {
  const $ = (s) => document.querySelector(s);
  const E = (s) => Bilan.esc(s);
  const PEU = 10;   // en dessous de 10 parties, le taux ne veut pas dire grand-chose
  const f = { source: 'ligne', mode: '', jours: '', tri: 'taux', type: 'tout' };
  let lignes = [], resume = null;

  const pct = (v, n) => n ? Math.round(100 * v / n) : null;
  const toutes = () => Object.entries(TYPES).flatMap(([t, T]) => [...T.creatures.map(c => ({ ...c, type: t, cat: 'Créature' })), ...T.caps.map(c => ({ ...c, type: t, cat: 'Capacité' }))]);

  async function charger() {
    $('#st-contenu').innerHTML = '<p class="vide"><span class="tourne"></span>Chargement…</p>';
    const args = { p_source: f.source, p_mode: f.source === 'bot' ? null : (f.mode || null), p_jours: f.jours ? +f.jours : null };
    try {
      [lignes, resume] = await Promise.all([rpc('stats_cartes', args), rpc('stats_resume', args)]);
    } catch (e) {
      $('#st-contenu').innerHTML = `<p class="vide">${/admin/i.test(e.message) ? 'Cette page est réservée aux admins (table <b>admins</b> du script 12).'
        : /function|schema cache/.test(e.message) ? 'Lance d\'abord le script 12 dans Supabase.' : E(e.message)}</p>`;
      return;
    }
    rendre();
  }

  function rendre() {
    const r = resume || {};
    const par = Object.fromEntries((lignes || []).map(l => [l.carte, l]));
    let cartes = toutes().map(c => ({ c, s: par[c.id] || { parties: 0, victoires: 0, jouee: 0, parties_jouee: 0, victoires_jouee: 0 } }))
      .filter(x => f.type === 'tout' || x.c.type === f.type);
    const cle = { taux: x => (x.s.parties >= PEU ? 1e6 : 0) + (pct(x.s.victoires, x.s.parties) ?? -1), parties: x => x.s.parties, jouee: x => x.s.jouee, quand: x => (x.s.parties_jouee >= PEU ? 1e6 : 0) + (pct(x.s.victoires_jouee, x.s.parties_jouee) ?? -1) }[f.tri];
    cartes.sort((a, b) => cle(b) - cle(a) || a.c.nom.localeCompare(b.c.nom));

    const types = (r.types || []);
    const alerte = f.source === 'ligne' && ((r.contestations || []).length || r.desaccords)
      ? `<p class="st-alerte"><b>À surveiller</b> : ${r.annulees || 0} partie${r.annulees > 1 ? 's' : ''} annulée${r.annulees > 1 ? 's' : ''} (écrans en désaccord)${r.desaccords ? ` et ${r.desaccords} tour${r.desaccords > 1 ? 's' : ''} en désaccord hors Classé` : ''}.
         ${(r.contestations || []).length ? `Joueurs concernés : ${r.contestations.map(x => `${E(x.pseudo)} (${x.n})`).join(', ')}. Un même nom qui revient souvent peut signaler un tricheur.` : ''}</p>` : '';
    $('#st-contenu').innerHTML = `
      <div class="st-tuiles">
        <div class="st-tuile"><b>${r.parties || 0}</b><small>parties comptées</small></div>
        <div class="st-tuile"><b>${r.tours_moyen ?? '–'}</b><small>tours en moyenne</small></div>
        <div class="st-tuile"><b>${r.abandons || 0}</b><small>abandons</small></div>
        <div class="st-tuile"><b>${r.egalites || 0}</b><small>égalités</small></div>
      </div>
      ${alerte}
      ${types.length ? `<div class="st-types">${types.map(t => `<div class="st-type" style="--c:${COULEURS[t.type] || 'var(--doux)'}"><header><b>${TYPES[t.type] ? TYPES[t.type].nom : E(t.type)}</b><span>${pct(t.victoires, t.parties)}%</span></header><small>${t.parties} partie${t.parties > 1 ? 's' : ''} jouée${t.parties > 1 ? 's' : ''} avec</small></div>`).join('')}</div>` : ''}
      <div class="puces" id="f-type" style="margin-bottom:14px">${[['tout', 'Toutes', 'var(--or)'], ...Object.keys(TYPES).map(t => [t, TYPES[t].nom, COULEURS[t]])].map(([v, n, c]) => `<button data-v="${v}" class="${f.type === v ? 'on' : ''}" style="--c:${c}">${n}</button>`).join('')}</div>
      <div class="st-tri">Trier : <div class="segment" id="f-tri-m">${[['taux', 'Victoire'], ['parties', 'Parties'], ['jouee', 'Jouée']].map(([v, n]) => `<button data-v="${v}" class="${f.tri === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      <div class="st-entete"><span>Carte</span>
        <button data-tri="taux" class="${f.tri === 'taux' ? 'on' : ''}">Victoires quand dans le deck ↓</button>
        <button data-tri="parties" class="st-n ${f.tri === 'parties' ? 'on' : ''}">Parties ↓</button>
        <button data-tri="jouee" class="st-n ${f.tri === 'jouee' ? 'on' : ''}">Jouée ↓</button>
        <button data-tri="quand" class="st-n ${f.tri === 'quand' ? 'on' : ''}">Victoires si jouée ↓</button></div>
      <ul class="st-liste">${cartes.map(({ c, s }) => {
        const t = pct(s.victoires, s.parties), tj = pct(s.victoires_jouee, s.parties_jouee);
        return `<li class="st-ligne ${s.parties < PEU ? 'peu' : ''}" title="${E(c.nom)} : ${s.victoires} victoire${s.victoires > 1 ? 's' : ''} sur ${s.parties} partie${s.parties > 1 ? 's' : ''}">
          <div class="st-carte" style="--c:${COULEURS[c.type]}"><img src="${imageDe(c.id)}" alt="" loading="lazy"><div><b>${E(c.nom)}</b><small>${c.cat} · ${TYPES[c.type].nom}</small></div></div>
          <div class="st-barre"><span class="piste"><em style="width:${t ?? 0}%"></em></span><span>${t == null ? '–' : t + '%'}</span></div>
          <div class="st-n parties">${s.parties}<small>partie${s.parties > 1 ? 's' : ''}</small><small class="mobile">jouée ${s.jouee}×</small></div>
          <div class="st-n jouee">${s.jouee}×<small>${s.parties_jouee} partie${s.parties_jouee > 1 ? 's' : ''}</small></div>
          <div class="st-n quand">${tj == null ? '–' : tj + '%'}<small>sur ${s.parties_jouee}</small></div>
        </li>`;
      }).join('')}</ul>
      <p class="petit" style="color:var(--doux);margin-top:16px">Barre : part des parties gagnées quand la carte était dans le deck (trait = 50 %). En grisé : moins de ${PEU} parties.
        ${f.source === 'bot' ? 'Contre le bot, les chiffres viennent du navigateur des joueurs (30 dernières parties de chacun).' : 'En ligne, tout est compté par le serveur ; les parties annulées et les abandons avant le 3e tour ne comptent pas.'}</p>`;
    document.querySelectorAll('#f-type button').forEach(b => b.onclick = () => { f.type = b.dataset.v; rendre(); });
    document.querySelectorAll('[data-tri], #f-tri-m button').forEach(b => b.onclick = () => { f.tri = b.dataset.tri || b.dataset.v; rendre(); });
  }

  document.querySelectorAll('#f-source button').forEach(b => b.onclick = () => {
    f.source = b.dataset.v; document.querySelectorAll('#f-source button').forEach(x => x.classList.toggle('on', x === b));
    $('#f-mode').disabled = f.source === 'bot'; charger();
  });
  $('#f-mode').onchange = (e) => { f.mode = e.target.value; charger(); };
  $('#f-jours').onchange = (e) => { f.jours = e.target.value; charger(); };
  if (!sb) $('#st-contenu').innerHTML = '<p class="vide">Connexion à Supabase impossible.</p>'; else charger();
})();
