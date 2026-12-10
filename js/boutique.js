// ===== Boutique : acheter et équiper un effet de terrain (script 08 : acheter_effet, equiper_effet) =====
(() => {
  const $ = (s) => document.querySelector(s);
  let gemmes = null, possedes = new Set(), equipe = null, connecte = false, pret08 = true;
  const vues = {};   // effet → 'moi' ou 'adv' (aperçu affiché)

  async function charger() {
    const c = sb ? await compte().catch(() => null) : null;
    connecte = !!c;
    if (c) {
      const r = await sb.from('profils').select('gemmes, effet_terrain').eq('id', c.id).maybeSingle();
      if (r.error) { pret08 = false; const g = await sb.from('profils').select('gemmes').eq('id', c.id).maybeSingle(); gemmes = g.data ? g.data.gemmes : null; }
      else if (r.data) { gemmes = r.data.gemmes; equipe = r.data.effet_terrain; }
      else connecte = false;   // session sans pseudo
      const a = await sb.from('effets_achetes').select('effet');
      if (a.error) pret08 = false; else possedes = new Set(a.data.map(x => x.effet));
    }
    rendre();
  }

  // Petit tapis en perspective. vue 'moi' : mon écran (effet en bas) ; 'adv' : l'écran de l'adversaire (effet en haut, retourné)
  function apercu(e, vue) {
    const moi = vue === 'moi';
    const fente = '<i></i><i></i>';
    return `<div class="mini-scene"><div class="mini-tapis" style="--c-haut:${moi ? '#8A8A85' : e.c};--c-bas:${moi ? e.c : '#8A8A85'}">
      <div class="moitie haut">${moi ? '' : Terrains.html(e.id, 'adv')}<div class="fentes">${fente}</div></div>
      <div class="moitie bas">${moi ? Terrains.html(e.id, 'moi') : ''}<div class="fentes">${fente}</div></div>
    </div></div>
    <p class="legende-vue">${moi ? 'Sur ton écran : de ton côté, devant toi.' : 'Sur l\'écran de ton adversaire : en face de lui.'}</p>`;
  }

  function bouton(e) {
    if (possedes.has(e.id)) return equipe === e.id
      ? `<button class="btn equipe" data-retirer="${e.id}"><span class="coche"></span>Équipé</button>`
      : `<button class="btn plein" data-equiper="${e.id}">Équiper</button>`;
    const assez = gemmes != null && gemmes >= Terrains.PRIX;
    return `<button class="btn plein prix ${assez ? '' : 'trop-cher'}" data-acheter="${e.id}"><span class="gemme-ico"></span>${Terrains.PRIX}</button>`;
  }

  function rendre() {
    $('#solde b').textContent = gemmes != null ? gemmes : '–';
    $('#effets').innerHTML = `<h2>Effets de terrain</h2>` + (!connecte ? `<p class="avis">Choisis d'abord un pseudo sur la page <a href="profil.html">Profil</a> pour gagner et dépenser des gemmes.</p>` : '') +
      (connecte && !pret08 ? `<p class="avis">Lance le script <b>08_boutique.sql</b> dans Supabase pour ouvrir la boutique.</p>` : '') +
      `<div class="grille-effets">${Terrains.LISTE.map((e, i) => {
        const vue = vues[e.id] || 'moi';
        return `<article class="effet ${possedes.has(e.id) ? 'possede' : ''} ${equipe === e.id ? 'actif' : ''}" style="--c:${e.c};animation-delay:${i * .06}s">
          <div class="vues"><button data-vue="moi" data-e="${e.id}" class="${vue === 'moi' ? 'on' : ''}">Ton écran</button><button data-vue="adv" data-e="${e.id}" class="${vue === 'adv' ? 'on' : ''}">Écran adverse</button></div>
          <div class="apercu">${apercu(e, vue)}</div>
          <div class="effet-pied"><div><span class="famille">${TYPES[e.type].nom}</span><h3>${e.nom}</h3><p>${e.texte}</p></div>${bouton(e)}</div>
        </article>`;
      }).join('')}</div>`;
    brancher();
  }

  const occupe = async (btn, f) => {
    btn.disabled = true; btn.classList.add('charge');
    try { await f(); } catch (err) { Effets.son.erreur(); toast(/function|schema cache/i.test(err.message) ? 'Lance d\'abord le script 08 dans Supabase.' : err.message, true); }
    finally { btn.disabled = false; btn.classList.remove('charge'); }
  };

  function brancher() {
    document.querySelectorAll('[data-vue]').forEach(b => b.onclick = () => {
      const id = b.dataset.e, art = b.closest('.effet'); if (vues[id] === b.dataset.vue) return;
      vues[id] = b.dataset.vue; Effets.son.survol();
      art.querySelectorAll('[data-vue]').forEach(x => x.classList.toggle('on', x === b));
      art.querySelector('.apercu').innerHTML = apercu(Terrains.PAR_ID[id], b.dataset.vue);
    });
    document.querySelectorAll('[data-acheter]').forEach(b => b.onclick = () => occupe(b, async () => {
      if (!connecte) throw new Error('Choisis d\'abord un pseudo sur la page Profil.');
      if (gemmes == null || gemmes < Terrains.PRIX) throw new Error(`Il te faut ${Terrains.PRIX} gemmes (tu en as ${gemmes || 0}).`);
      const id = b.dataset.acheter;
      gemmes = await rpc('acheter_effet', { p_effet: id });
      possedes.add(id); equipe = id;
      Effets.son.victoire(); toast(`${Terrains.PAR_ID[id].nom} acheté et équipé.`);
      rendre();
      const carte = document.querySelector(`[data-retirer="${id}"]`); if (carte) carte.closest('.effet').classList.add('vient-achete');
    }));
    document.querySelectorAll('[data-equiper]').forEach(b => b.onclick = () => occupe(b, async () => {
      await rpc('equiper_effet', { p_effet: b.dataset.equiper }); equipe = b.dataset.equiper; Effets.son.pose(); toast(`${Terrains.PAR_ID[equipe].nom} équipé.`); rendre();
    }));
    document.querySelectorAll('[data-retirer]').forEach(b => b.onclick = () => occupe(b, async () => {
      await rpc('equiper_effet', { p_effet: null }); equipe = null; Effets.son.pose(); toast('Effet retiré : ton côté du tapis est nu.'); rendre();
    }));
  }

  charger();
})();
