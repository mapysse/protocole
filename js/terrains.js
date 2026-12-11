// ===== Effets de terrain : décor animé de mon côté du tapis (boutique, script 08) =====
// Chaque effet existe en deux versions :
//  - « moi » : sur mon écran, dans ma moitié du tapis (en bas), tourné vers moi ;
//  - « adv » : sur l'écran de l'adversaire, dans la moitié d'en face (en haut), retourné et plus discret.
// Dessin en SVG dans un repère 1300 × 370 (une moitié du tapis) : y = 0 au milieu du tapis, y = 370 au bord du joueur.

const Terrains = (() => {
  const PRIX = 50;
  const LISTE = [
    { id: 'grille',   type: 'protocole', nom: 'Grille tactique', c: '#A8E600', texte: 'Un quadrillage de visée, balayé sans fin par le scanner.' },
    { id: 'ruche',    type: 'essaim',    nom: 'Ruche vibrante',  c: '#9B7FD9', texte: 'Des alvéoles qui palpitent et une poussière d\'ailes en suspens.' },
    { id: 'fosse',    type: 'abysse',    nom: 'Fosse abyssale',  c: '#2F86CF', texte: 'L\'eau noire des grands fonds, ses reflets et ses bulles.' },
    { id: 'mycelium', type: 'parasite',  nom: 'Mycélium',        c: '#C93A4E', texte: 'Des veines rouges qui rampent vers le camp adverse.' },
    { id: 'dunes',    type: 'nomade',    nom: 'Vent des dunes',  c: '#E0A030', texte: 'Du sable qui ondule, porté par le vent de la route.' },
  ];
  const PAR_ID = Object.fromEntries(LISTE.map(e => [e.id, e]));
  const W = 1300, H = 370;
  let n = 0;   // identifiants uniques des dégradés et masques

  // Hasard fixe : le même dessin à chaque fois
  function alea(graine) { let a = graine >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const r1 = (x) => Math.round(x * 10) / 10;
  const anim = (dur, delai) => `style="animation-duration:${r1(dur)}s;animation-delay:${r1(-delai)}s"`;

  // Masque : fort près du joueur, s'efface vers le milieu du tapis
  const masque = (id, debut = .05, plein = .55) => `<linearGradient id="g${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="${debut}" stop-color="#fff" stop-opacity="0"/><stop offset="${plein}" stop-color="#fff" stop-opacity="1"/></linearGradient>
    <mask id="m${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#g${id})"/></mask>`;

  const DESSINS = {
    // Technicke : quadrillage, scanner, repères de visée
    grille(c, id, R) {
      let l = '';
      for (let x = 25; x < W; x += 50) l += `M${x} 0V${H}`;
      for (let y = 22; y < H; y += 44) l += `M0 ${y}H${W}`;
      let pts = '';
      for (let i = 0; i < 26; i++) { const x = 25 + 50 * Math.floor(R() * 26), y = 22 + 44 * Math.floor(2 + R() * 6); pts += `<circle class="t-clignote" cx="${x}" cy="${y}" r="4" fill="${c}" ${anim(1.6 + R() * 2.4, R() * 4)}/>`; }
      const coin = (x, y, sx, sy) => `M${x} ${y + sy * 46}V${y}H${x + sx * 46}`;
      return `<defs>${masque(id)}<linearGradient id="s${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity="0"/><stop offset=".85" stop-color="${c}" stop-opacity=".35"/><stop offset="1" stop-color="${c}" stop-opacity=".9"/></linearGradient></defs>
        <g mask="url(#m${id})">
          <path d="${l}" stroke="${c}" stroke-opacity=".2" stroke-width="1.5" fill="none"/>
          <path class="t-pulse" d="M0 ${H - 66}H${W}M0 ${H - 154}H${W}" stroke="${c}" stroke-opacity=".45" stroke-width="2" stroke-dasharray="14 10" fill="none"/>
          ${pts}
          <rect class="t-scan" x="0" y="0" width="${W}" height="70" fill="url(#s${id})"/>
          <path d="${coin(60, H - 40, 1, -1)}${coin(W - 60, H - 40, -1, -1)}${coin(60, 96, 1, 1)}${coin(W - 60, 96, -1, 1)}" stroke="${c}" stroke-width="4" fill="none" stroke-opacity=".8"/>
          <g class="t-vise" style="transform-origin:650px 250px"><circle cx="650" cy="250" r="64" stroke="${c}" stroke-opacity=".5" stroke-width="2" fill="none" stroke-dasharray="40 26"/>
            <path d="M650 170v34M650 296v34M570 250h34M696 250h34" stroke="${c}" stroke-opacity=".7" stroke-width="2.5"/></g>
        </g>`;
    },
    // Essaim : alvéoles qui palpitent, poussière d'ailes
    ruche(c, id, R) {
      const r = 34, h = Math.sqrt(3) * r;
      let d = '', pleines = '';
      for (let col = 0, x = 0; x < W + r; col++, x = col * 1.5 * r)
        for (let y = (col % 2) * h / 2; y < H + h; y += h) {
          const p = [0, 1, 2, 3, 4, 5].map(k => [x + r * Math.cos(k * Math.PI / 3), y + r * Math.sin(k * Math.PI / 3)].map(r1));
          const hex = 'M' + p.map(q => q.join(' ')).join('L') + 'Z';
          d += hex;
          if (y > 90 && R() < .11) pleines += `<path class="t-alveole" d="${hex}" fill="${c}" ${anim(2.2 + R() * 2.5, R() * 5)}/>`;
        }
      let poussiere = '';
      for (let i = 0; i < 26; i++) poussiere += `<ellipse class="t-flotte" cx="${r1(R() * W)}" cy="${r1(80 + R() * 280)}" rx="${r1(2 + R() * 3)}" ry="${r1(1.5 + R() * 2)}" fill="#e6dcff" ${anim(5 + R() * 6, R() * 10)}/>`;
      return `<defs>${masque(id)}</defs><g mask="url(#m${id})">
          <path class="t-respire" d="${d}" stroke="${c}" stroke-opacity=".32" stroke-width="2" fill="none"/>
          ${pleines}${poussiere}
        </g>`;
    },
    // Abysse : eau sombre, reflets qui ondulent, bulles qui montent
    fosse(c, id, R) {
      const vague = (y, a, per) => { let d = `M${-per} ${y}`; for (let x = -per; x < W + per; x += per) d += `q${per / 4} ${-a} ${per / 2} 0t${per / 2} 0`; return d; };
      let vagues = '';
      [[120, 10, 260], [190, 14, 320], [260, 12, 260], [330, 16, 320]].forEach(([y, a, per], i) =>
        vagues += `<path class="t-vague" d="${vague(y, a, per)}" stroke="${i % 2 ? '#8fd0ff' : c}" stroke-opacity="${.22 + i * .06}" stroke-width="${2 + i}" fill="none" style="--dx:${per}px;animation-duration:${7 + i * 2}s;${i % 2 ? 'animation-direction:reverse' : ''}"/>`);
      let bulles = '';
      for (let i = 0; i < 22; i++) bulles += `<circle class="t-bulle" cx="${r1(R() * W)}" cy="${H + 20}" r="${r1(3 + R() * 7)}" stroke="#bfe6ff" stroke-width="1.5" fill="#bfe6ff" fill-opacity=".12" ${anim(5 + R() * 6, R() * 11)}/>`;
      return `<defs>${masque(id, 0, .5)}<radialGradient id="f${id}" cx=".5" cy="1" r=".9"><stop offset="0" stop-color="#03101f" stop-opacity=".9"/><stop offset=".6" stop-color="${c}" stop-opacity=".18"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>
        <g mask="url(#m${id})"><rect width="${W}" height="${H}" fill="url(#f${id})"/>${vagues}${bulles}</g>`;
    },
    // Parasite : veines qui poussent depuis le bord du joueur
    mycelium(c, id, R) {
      let veines = '', noeuds = '';
      const branche = (x, y, ang, long, ep, prof) => {
        let d = `M${r1(x)} ${r1(y)}`;
        const pas = 4 + Math.floor(R() * 3);
        for (let i = 0; i < pas; i++) {
          ang += (R() - .5) * .7;
          const nx = x + Math.cos(ang) * long / pas, ny = y + Math.sin(ang) * long / pas;
          d += `Q${r1((x + nx) / 2 + (R() - .5) * 30)} ${r1((y + ny) / 2 + (R() - .5) * 30)} ${r1(nx)} ${r1(ny)}`;
          x = nx; y = ny;
          if (prof < 2 && R() < .35) branche(x, y, ang + (R() < .5 ? -1 : 1) * (.5 + R() * .6), long * .55, ep * .6, prof + 1);
        }
        veines += `<path class="t-veine" d="${d}" pathLength="1" stroke-width="${r1(ep)}" style="animation-delay:${r1(prof * .5 + R() * .4)}s"/>`;
        noeuds += `<circle class="t-pustule" cx="${r1(x)}" cy="${r1(y)}" r="${r1(2 + ep * .8)}" fill="${c}" ${anim(1.8 + R() * 1.6, R() * 3)}/>`;
      };
      for (let i = 0; i < 8; i++) branche(90 + i * 160 + (R() - .5) * 60, H + 10, -Math.PI / 2 + (R() - .5) * .9, 170 + R() * 110, 4 + R() * 2, 0);
      return `<defs>${masque(id, 0, .5)}<radialGradient id="f${id}" cx=".5" cy="1" r="1"><stop offset="0" stop-color="${c}" stop-opacity=".22"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>
        <g mask="url(#m${id})"><rect width="${W}" height="${H}" fill="url(#f${id})"/>
          <g class="t-battement" stroke="${c}" fill="none" stroke-linecap="round">${veines}</g>${noeuds}</g>`;
    },
    // Nomade : rides de sable qui glissent, rafales de vent, grains
    dunes(c, id, R) {
      let rides = '';
      for (let y = 70, i = 0; y < H + 20; y += 26, i++) {
        const per = 325, a = 6 + R() * 8;
        let d = `M${-per} ${y}`; for (let x = -per; x < W + per; x += per) d += `c${per / 3} ${-a * 2} ${per * 2 / 3} ${a * 2} ${per} 0`;
        rides += `<path class="t-ride" d="${d}" stroke="${c}" stroke-opacity="${r1(.12 + (y / H) * .3)}" stroke-width="${r1(1.5 + (y / H) * 2.5)}" fill="none" style="--dx:${per}px;animation-duration:${14 + (i % 3) * 4}s"/>`;
      }
      let vent = '';
      for (let i = 0; i < 12; i++) vent += `<path class="t-rafale" d="M0 ${r1(90 + R() * 270)}h${r1(90 + R() * 180)}" stroke="#ffe2a8" stroke-width="${r1(1.5 + R() * 2)}" stroke-linecap="round" ${anim(2.4 + R() * 2.4, R() * 5)}/>`;
      let grains = '';
      for (let i = 0; i < 34; i++) grains += `<circle class="t-grain" cx="0" cy="${r1(80 + R() * 290)}" r="${r1(1.5 + R() * 2.5)}" fill="${c}" ${anim(4 + R() * 5, R() * 9)}/>`;
      return `<defs>${masque(id)}</defs><g mask="url(#m${id})">${rides}${vent}${grains}</g>`;
    },
  };

  // Le décor d'un effet. cote : 'moi' (mon écran) ou 'adv' (écran de l'adversaire)
  function html(effet, cote = 'moi') {
    const e = PAR_ID[effet]; if (!e) return '';
    const id = 't' + (++n);
    const graine = [...effet].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 2654435761), 7);
    return `<div class="terrain terrain-${effet} ${cote}" style="--c:${e.c}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${DESSINS[effet](e.c, id, alea(graine))}</svg></div>`;
  }

  // ----- Supabase -----
  // Mon effet équipé (ou null)
  async function monEffet() {
    const c = typeof compte === 'function' ? await compte().catch(() => null) : null;
    if (!c) return null;
    const r = await sb.from('profils').select('effet_terrain').eq('id', c.id).maybeSingle();
    return r.error || !r.data ? null : (PAR_ID[r.data.effet_terrain] ? r.data.effet_terrain : null);
  }
  // Effets équipés de plusieurs joueurs : { id du joueur: effet }
  async function effetsDe(ids) {
    const r = await sb.from('profils').select('id, effet_terrain').in('id', ids);
    if (r.error || !r.data) return {};
    return Object.fromEntries(r.data.map(p => [p.id, PAR_ID[p.effet_terrain] ? p.effet_terrain : null]));
  }

  return { PRIX, LISTE, PAR_ID, html, monEffet, effetsDe };
})();
