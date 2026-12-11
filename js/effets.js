// ===== Effets visuels et sonores du plateau =====
// Tout est en coordonnées de la scène (1600 × 900).

const Effets = (() => {
  const couche = () => document.getElementById('effets');
  const attendre = (ms) => new Promise(r => setTimeout(r, ms * Effets.vitesse));
  const el = (cls, style = {}) => { const d = document.createElement('div'); d.className = cls; Object.assign(d.style, style); couche().appendChild(d); return d; };

  // --- Sons synthétisés (aucun fichier à charger) ---
  let ctx = null, muet = localStorage.getItem('jdc-muet') === '1';
  const audio = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());
  function bip({ f = 440, f2 = f, d = .12, type = 'sine', v = .12, bruit = false }) {
    if (muet) return;
    try {
      const a = audio(), t = a.currentTime, g = a.createGain();
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); g.connect(a.destination);
      if (bruit) {
        const b = a.createBuffer(1, a.sampleRate * d, a.sampleRate), x = b.getChannelData(0);
        for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length);
        const s = a.createBufferSource(), fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = f;
        s.buffer = b; s.connect(fl); fl.connect(g); s.start(t);
      } else {
        const o = a.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); o.connect(g); o.start(t); o.stop(t + d);
      }
    } catch (e) { /* pas de son, tant pis */ }
  }
  const son = {
    pose: () => bip({ f: 1800, d: .06, bruit: true, v: .18 }),
    survol: () => bip({ f: 2400, d: .025, bruit: true, v: .04 }),
    retourne: () => { bip({ f: 3000, d: .09, bruit: true, v: .14 }); bip({ f: 660, f2: 990, d: .12, type: 'triangle', v: .05 }); },
    tir: () => bip({ f: 900, f2: 200, d: .18, type: 'sawtooth', v: .05 }),
    impact: (n = 1) => { bip({ f: 500 + n * 150, d: .25, bruit: true, v: .22 }); bip({ f: 140, f2: 50, d: .25, type: 'sine', v: .25 }); },
    ko: () => { bip({ f: 300, d: .7, bruit: true, v: .3 }); bip({ f: 90, f2: 30, d: .8, type: 'sine', v: .35 }); },
    garde: () => bip({ f: 520, f2: 1040, d: .35, type: 'triangle', v: .08 }),
    soin: () => bip({ f: 700, f2: 1400, d: .3, type: 'sine', v: .08 }),
    tour: () => { bip({ f: 220, f2: 440, d: .4, type: 'triangle', v: .08 }); },
    victoire: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => bip({ f, d: .35, type: 'triangle', v: .1 }), i * 130)),
    erreur: () => bip({ f: 180, f2: 120, d: .18, type: 'square', v: .05 }),
    // emote : petit « pop » (plus grave quand elle vient de l'adversaire)
    emote: (adv) => { bip({ f: adv ? 620 : 880, f2: adv ? 930 : 1320, d: .13, type: 'sine', v: .07 }); bip({ f: 2600, d: .03, bruit: true, v: .05 }); },
  };
  function basculerSon() { muet = !muet; localStorage.setItem('jdc-muet', muet ? '1' : '0'); return muet; }

  // --- Particules ---
  const calme = () => document.body.classList.contains('calme');   // « Réduire les animations » (menu pause)
  function eclats(x, y, couleur, n = 22, force = 1) {
    if (calme()) n = Math.min(n, 4);
    for (let i = 0; i < n; i++) {
      const p = el('particule', { left: x + 'px', top: y + 'px', '--c': couleur });
      const a = Math.random() * Math.PI * 2, v = (60 + Math.random() * 140) * force, s = .5 + Math.random() * 1.4;
      p.animate([{ transform: `translate(0,0) scale(${s}) rotate(0)`, opacity: 1 },
                 { transform: `translate(${Math.cos(a) * v}px, ${Math.sin(a) * v + 40}px) scale(0) rotate(${Math.random() * 540}deg)`, opacity: 0 }],
                { duration: (500 + Math.random() * 500) * Effets.vitesse, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => p.remove();
    }
  }
  function onde(x, y, couleur) { const o = el('onde', { left: x + 'px', top: y + 'px', '--c': couleur }); setTimeout(() => o.remove(), 700); }
  function eclair(x, y) { const e = el('eclair', { '--x': x + 'px', '--y': y + 'px' }); setTimeout(() => e.remove(), 400); }

  function nombre(x, y, texte, genre = '') {
    const n = el('nombre ' + genre, { left: x + 'px', top: y + 'px' }); n.textContent = texte;
    setTimeout(() => n.remove(), 1400 * Effets.vitesse);
  }

  // Un tir lumineux de (x1,y1) à (x2,y2)
  async function tir(x1, y1, x2, y2, couleur) {
    son.tir();
    const p = el('projectile', { left: x1 + 'px', top: y1 + 'px', '--c': couleur });
    const d = Math.hypot(x2 - x1, y2 - y1), ang = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
    const tr = el('trainee', { left: x1 + 'px', top: y1 - 2 + 'px', width: '0px', '--c': couleur, rotate: ang + 'deg' });
    const duree = Math.max(260, d * .7) * Effets.vitesse;
    p.animate([{ transform: 'translate(0,0) scale(.6)' }, { transform: `translate(${x2 - x1}px, ${y2 - y1}px) scale(1.3)` }], { duration: duree, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' });
    tr.animate([{ width: '0px', opacity: .9 }, { width: d + 'px', opacity: .9, offset: .85 }, { width: d + 'px', opacity: 0 }], { duration: duree * 1.25, fill: 'forwards' });
    await new Promise(r => setTimeout(r, duree));
    p.remove(); setTimeout(() => tr.remove(), duree * .3);
  }

  function secouer(fort = false) {
    if (calme()) return;
    const s = document.getElementById('scene'); s.classList.remove('secoue'); void s.offsetWidth; s.classList.add('secoue');
    if (fort) s.animate([{ filter: 'brightness(1.6)' }, { filter: 'none' }], { duration: 250 });
  }

  function bandeau(texte, couleur) {
    const b = document.createElement('div'); b.className = 'bandeau'; b.innerHTML = `<div style="--c:${couleur}">${texte}</div>`;
    document.getElementById('scene').appendChild(b); setTimeout(() => b.remove(), 1600 * Effets.vitesse);
    son.tour();
    return attendre(1100);
  }

  return { vitesse: 1, attendre, son, basculerSon, estMuet: () => muet, eclats, onde, eclair, nombre, tir, secouer, bandeau };
})();
