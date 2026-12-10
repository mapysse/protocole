// ===== Classement du mode Classé : tous les joueurs (script 09 : classement_complet) =====
(() => {
  const $ = (s) => document.querySelector(s);
  const RANGS = [[1400, 'Légende', '#e9c27a'], [1250, 'Diamant', '#9fdcff'], [1125, 'Or', '#f0cf8e'], [1000, 'Argent', '#c9ced6'], [0, 'Bronze', '#c98b5a']];
  const palier = (elo) => RANGS.find(([m]) => elo >= m);
  const echapper = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let joueurs = [], monId = null, invite = false;

  const avatar = (j, cls = '') => {
    const id = j.avatar && PAGES[j.avatar] ? j.avatar : null;
    return `<span class="cl-avatar ${cls}" style="${id ? `background-image:url(${imageDe(id)});--c:${COULEURS[CRE[id].type]}` : '--c:var(--or)'}">${id ? '' : echapper(j.pseudo[0].toUpperCase())}</span>`;
  };
  const taux = (j) => j.classees ? Math.round(100 * j.victoires / j.classees) : 0;

  function podium() {
    const top = joueurs.filter(j => j.rang && j.rang <= 3).slice(0, 3);
    if (!top.length) { $('#podium').innerHTML = ''; return; }
    const ordre = [top[1], top[0], top[2]].filter(Boolean);
    $('#podium').innerHTML = ordre.map(j => `<div class="marche m${j.rang} ${j.id === monId ? 'moi' : ''}">
        ${avatar(j, 'grand')}<b class="cl-pseudo">${echapper(j.pseudo)}</b>
        <span class="cl-elo">${j.elo}<small> Elo</small></span>
        <div class="socle"><span>${j.rang}</span></div>
      </div>`).join('');
  }

  function ligne(j) {
    const [, nom, c] = palier(j.elo);
    return `<div class="cl-ligne ${j.id === monId ? 'moi' : ''} ${j.rang ? '' : 'sans-rang'}" ${j.id === monId ? 'id="ma-ligne"' : ''}>
      <span class="cl-rang">${j.rang || '–'}</span>
      ${avatar(j)}
      <span class="cl-nom"><b>${echapper(j.pseudo)}</b>${j.id === monId ? '<i>toi</i>' : ''}</span>
      <span class="cl-palier" style="--p:${c}">${j.rang ? nom : 'Pas classé'}</span>
      <span class="cl-chiffre">${j.classees}<small>parties</small></span>
      <span class="cl-chiffre">${j.classees ? taux(j) + '%' : '–'}<small>victoires</small></span>
      <span class="cl-chiffre elo">${j.elo}<small>Elo</small></span>
    </div>`;
  }

  function liste() {
    const q = $('#cherche').value.trim().toLowerCase();
    const vus = q ? joueurs.filter(j => j.pseudo.toLowerCase().includes(q)) : joueurs;
    const classes = vus.filter(j => j.rang), autres = vus.filter(j => !j.rang);
    $('#compte').textContent = `${joueurs.filter(j => j.rang).length} classés · ${joueurs.length} joueurs`;
    $('#liste').innerHTML = !vus.length ? '<p class="vide">Personne à ce nom.</p>'
      : classes.map(ligne).join('') + (autres.length ? `<h3 class="cl-sep">Pas encore de partie classée</h3>${autres.map(ligne).join('')}` : '');
  }

  function maPlace() {
    const j = joueurs.find(x => x.id === monId);
    if (!j) { $('#ma-place').innerHTML = invite ? '<a class="ma-place" href="profil.html"><span>Tu joues en invité : <b>crée ton compte</b> sur la page Profil pour apparaître au classement.</span></a>' : ''; return; }
    const [, nom, c] = palier(j.elo), nb = joueurs.filter(x => x.rang).length;
    $('#ma-place').innerHTML = `<button class="ma-place" id="aller">${avatar(j)}<span>${j.rang ? `Tu es <b>${j.rang}<sup>${j.rang === 1 ? 'er' : 'e'}</sup></b> sur ${nb}` : 'Joue une partie classée pour entrer au classement'}</span>
      <span class="cl-palier" style="--p:${c}">${nom}</span><span class="cl-elo">${j.elo}<small> Elo</small></span></button>`;
    $('#aller').onclick = () => { $('#cherche').value = ''; liste(); const l = $('#ma-ligne'); if (l) { l.scrollIntoView({ behavior: 'smooth', block: 'center' }); l.classList.remove('flash'); void l.offsetWidth; l.classList.add('flash'); } };
  }

  async function charger() {
    if (!sb) { $('#liste').innerHTML = '<p class="vide">Connexion à Supabase impossible.</p>'; return; }
    const c = await compte().catch(() => null);
    if (!c) { $('#liste').innerHTML = '<p class="vide">Choisis d\'abord un pseudo sur la page <a href="profil.html">Profil</a> pour voir le classement.</p>'; return; }
    monId = c.id; invite = !!c.anonyme;
    try { joueurs = (await rpc('classement_complet')) || []; }
    catch (e) { $('#liste').innerHTML = `<p class="vide">${/function|schema cache/i.test(e.message) ? 'Lance d\'abord le script 09 dans Supabase.' : echapper(e.message)}</p>`; return; }
    maPlace(); podium(); liste();
  }

  $('#cherche').oninput = liste;
  charger();
})();
