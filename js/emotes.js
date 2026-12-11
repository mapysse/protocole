// ===== Emotes : petites réactions envoyées à l'adversaire pendant la partie =====
// En ligne, elles passent par le canal temps réel de la partie (broadcast Supabase, rien n'est enregistré en base).
// Seuls les identifiants de la liste ci-dessous circulent : impossible d'envoyer un texte libre.
// Ouvrir : toucher sa plaque (en bas à gauche) ou la bulle posée dessus. Touche T sur ordinateur.
// Couper celles de l'adversaire : interrupteur dans le panneau, ou dans le menu Pause (gardé dans ce navigateur).
const Emotes = (() => {
  const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const LISTE = [
    { id: 'salut',   txt: 'Salut\u202f!',       ico: I('<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11V5a1.5 1.5 0 0 1 3 0v6M14 11V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-.5a5.5 5.5 0 0 1-4.6-2.5L3.6 14a1.5 1.5 0 0 1 2.4-1.8L8 14.5"/>') },
    { id: 'chance',  txt: 'Bonne chance',  ico: I('<path d="M12 3.5l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.4 6.9 19.1l1-5.6-4.1-4 5.7-.8z"/>') },
    { id: 'bien',    txt: 'Bien joué',     ico: I('<path d="M7 11v9H4v-9zM7 11l4-7.5c1.4 0 2.3 1.2 2 2.6L12.3 10H18a2 2 0 0 1 2 2.3l-1.1 6A2 2 0 0 1 17 20H7"/>') },
    { id: 'merci',   txt: 'Merci',         ico: I('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>') },
    { id: 'wow',     txt: 'Wow\u202f!',         ico: I('<path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5M5.3 5.3l3.2 3.2M15.5 15.5l3.2 3.2M18.7 5.3l-3.2 3.2M8.5 15.5l-3.2 3.2"/>') },
    { id: 'oups',    txt: 'Oups…',         ico: I('<circle cx="12" cy="12" r="8.5"/><path d="M9 10h.01M15 10h.01M9.5 15.5c1.5-1 3.5-1 5 0"/><path d="M18.5 4.5c.8 1.2 1 2.3.3 3"/>') },
    { id: 'hmm',     txt: 'Hmm…',          ico: I('<circle cx="12" cy="12" r="8.5"/><path d="M9 10h.01M15 10h.01M9 15h6"/>') },
    { id: 'gg',      txt: 'GG',            ico: I('<path d="M7 4h10v3a5 5 0 0 1-10 0zM7 5H4v1.5A3.5 3.5 0 0 0 7.5 10M17 5h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 12v4M8.5 20h7M10 16h4l.5 4h-5z"/>') },
  ];
  const PAR_ID = Object.fromEntries(LISTE.map(e => [e.id, e]));
  const RAPIDES = ['gg', 'bien', 'merci'];   // sur l'écran de fin
  const CLE = 'jdc-emotes-coupees';
  const ATTENTE = 2500;                       // entre deux envois (anti-spam)

  let opts = null, ouvert = false, dernierEnvoi = 0;
  const recues = [];                          // horodatages des emotes reçues (on en ignore au-delà de 4 en 10 s)
  const coupees = () => localStorage.getItem(CLE) === '1';
  const $ = (s) => document.querySelector(s);
  const actif = () => !!opts;

  function couper(oui = !coupees()) {
    localStorage.setItem(CLE, oui ? '1' : '0');
    document.body.classList.toggle('emotes-coupees', oui);
    if (oui) document.querySelectorAll('.emote-bulle.adv').forEach(b => b.remove());
    majPanneau();
    return oui;
  }

  // ---------- Placement (le plateau est mis à l'échelle : on suit les plaques à l'écran) ----------
  function placer() {
    if (!opts) return;
    const pm = $('#plaque-moi'), b = $('#emote-btn'), p = $('#emotes');
    if (!pm || !b) return;
    const r = pm.getBoundingClientRect();
    b.style.left = (r.right - b.offsetWidth * .55) + 'px';
    b.style.top = (r.top - b.offsetHeight * .45) + 'px';
    if (p) { p.style.left = Math.max(8, r.left) + 'px'; p.style.bottom = (innerHeight - r.top + 14) + 'px'; p.style.setProperty('--fl', Math.max(18, r.left + r.height / 2 - Math.max(8, r.left)) + 'px'); }
    document.querySelectorAll('.emote-bulle').forEach(placerBulle);
  }
  function placerBulle(el) {
    const adv = el.classList.contains('adv');
    const pl = $(adv ? '#plaque-adv' : '#plaque-moi'); if (!pl) return;
    const r = pl.getBoundingClientRect(), centre = r.left + r.height / 2;   // l'avatar est au début de la plaque
    const g = Math.max(8, Math.min(innerWidth - el.offsetWidth - 8, centre - 34));
    el.style.left = g + 'px';
    el.style.setProperty('--fl', (centre - g) + 'px');
    if (adv) { el.style.top = (r.bottom + 12) + 'px'; el.style.bottom = ''; }
    else { el.style.bottom = (innerHeight - r.top + 14) + 'px'; el.style.top = ''; }
  }

  // ---------- Bulles ----------
  function bulle(id, adv) {
    const e = PAR_ID[id]; if (!e) return;
    document.querySelectorAll(`.emote-bulle.${adv ? 'adv' : 'moi'}`).forEach(b => b.remove());
    const el = document.createElement('div');
    el.className = `emote-bulle ${adv ? 'adv' : 'moi'}`;
    el.setAttribute('role', 'status');
    el.innerHTML = `${e.ico}<span>${e.txt}</span>`;
    if (adv && opts && opts.nomAdv) el.setAttribute('aria-label', `${opts.nomAdv} : ${e.txt}`);
    document.body.appendChild(el);
    placerBulle(el);
    setTimeout(() => { el.classList.add('sort'); setTimeout(() => el.remove(), 350); }, 2900);
  }

  // ---------- Envoyer / recevoir ----------
  function envoyer(id) {
    if (!opts || !PAR_ID[id]) return;
    const reste = ATTENTE - (Date.now() - dernierEnvoi);
    if (reste > 0) return;
    dernierEnvoi = Date.now();
    try { opts.envoyer(id); } catch (e) { console.warn(e); }
    bulle(id, false);
    Effets.son.emote?.();
    fermer();
    document.body.classList.add('emotes-attente');
    document.querySelectorAll('.fin-emotes button').forEach(b => b.disabled = true);
    setTimeout(() => { document.body.classList.remove('emotes-attente'); document.querySelectorAll('.fin-emotes button').forEach(b => b.disabled = false); }, ATTENTE);
  }
  function recevoir(id) {
    if (!opts || !PAR_ID[id] || coupees()) return;
    const t = Date.now();
    while (recues.length && t - recues[0] > 10000) recues.shift();
    if (recues.length >= 4) return;
    recues.push(t);
    bulle(id, true);
    Effets.son.emote?.(true);
  }

  // ---------- Panneau ----------
  function majPanneau() {
    const i = $('#emotes .emotes-voir .mp-bascule'); if (i) i.classList.toggle('on', !coupees());
    const s = $('#emotes .emotes-voir small'); if (s) s.textContent = coupees() ? 'Masquées' : 'Affichées';
  }
  function ouvrir() {
    if (!opts || ouvert) return;
    if (document.querySelector('.voile:not(.voile-fin)') || $('#menu-pause.on')) return;
    ouvert = true;
    const p = $('#emotes'); p.classList.add('on'); placer();
    Effets.son.survol();
  }
  function fermer() { ouvert = false; const p = $('#emotes'); if (p) p.classList.remove('on'); }
  const basculer = () => ouvert ? fermer() : ouvrir();

  function monter() {
    document.body.insertAdjacentHTML('beforeend', `
      <button id="emote-btn" type="button" title="Emotes (T)" aria-label="Envoyer une emote">${I('<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4.5 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/>')}</button>
      <div id="emotes" role="dialog" aria-label="Emotes">
        <div class="emotes-grille">${LISTE.map((e, i) => `<button type="button" data-emote="${e.id}" title="${e.txt}${i < 8 ? ' (' + (i + 1) + ')' : ''}">${e.ico}<span>${e.txt}</span></button>`).join('')}</div>
        <button type="button" class="emotes-voir"><span><b>Emotes de l'adversaire</b><small></small></span><i class="mp-bascule"></i></button>
      </div>`);
    $('#emote-btn').onclick = (e) => { e.stopPropagation(); basculer(); };
    $('#emotes').addEventListener('click', (e) => {
      e.stopPropagation();
      const b = e.target.closest('[data-emote]'); if (b) return envoyer(b.dataset.emote);
      if (e.target.closest('.emotes-voir')) { couper(); Effets.son.pose(); }
    });
    // toucher sa propre plaque ouvre aussi le panneau
    const pm = $('#plaque-moi'); if (pm) { pm.classList.add('cliquable'); pm.addEventListener('click', (e) => { e.stopPropagation(); basculer(); }); }
    document.addEventListener('pointerdown', (e) => { if (ouvert && !e.target.closest('#emotes, #emote-btn, #plaque-moi')) fermer(); });
    // Échap ferme le panneau avant le menu Pause ; T l'ouvre ; 1 à 8 envoient quand il est ouvert
    document.addEventListener('keydown', (e) => {
      if (/INPUT|TEXTAREA/.test(document.activeElement.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape' && ouvert) { fermer(); e.stopImmediatePropagation(); return; }
      if (e.key === 't' || e.key === 'T') { basculer(); return; }
      if (ouvert && /^[1-8]$/.test(e.key)) envoyer(LISTE[+e.key - 1].id);
    }, true);
    addEventListener('resize', placer);
    if (window.visualViewport) visualViewport.addEventListener('resize', placer);
    if (window.ResizeObserver && pm) new ResizeObserver(placer).observe(pm);
    setInterval(placer, 1000);   // le plateau change d'échelle (rotation du téléphone, plein écran)
    majPanneau(); placer();
  }

  // Écran de fin : GG, Bien joué, Merci en un geste
  function ecranFin(boite) {
    if (!opts || !boite || boite.querySelector('.fin-emotes')) return;
    const choix = boite.querySelector('.choix'); if (!choix) return;
    choix.insertAdjacentHTML('beforebegin', `<div class="fin-emotes">${RAPIDES.map(id => `<button type="button" data-emote="${id}">${PAR_ID[id].ico}<span>${PAR_ID[id].txt}</span></button>`).join('')}</div>`);
    boite.querySelector('.fin-emotes').onclick = (e) => { const b = e.target.closest('[data-emote]'); if (b) envoyer(b.dataset.emote); };
  }

  // o : { envoyer(id), nomAdv }
  function brancher(o) {
    if (opts) return;
    opts = o;
    document.body.classList.add('emotes-actives');
    document.body.classList.toggle('emotes-coupees', coupees());
    monter();
  }

  return { brancher, recevoir, envoyer, couper, coupees, actif, ecranFin, LISTE, ouvrir, fermer };
})();
