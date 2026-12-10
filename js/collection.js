// ===== Collection : raretés, cartes possédées, packs, échanges, brillants =====
// Rareté = place de la carte dans sa famille : plus elle est loin dans la liste, plus elle est rare.
// Le tirage des packs, les échanges et les brillants se font côté Supabase (script 06), jamais dans le navigateur.

const RARETES = [
  { k: 'commune',    nom: 'Commune',     c: '#c9c3b5', poids: 100 },
  { k: 'peu',        nom: 'Peu commune', c: '#6fd08a', poids: 55 },
  { k: 'rare',       nom: 'Rare',        c: '#5aa9ff', poids: 28 },
  { k: 'epique',     nom: 'Épique',      c: '#bb7dff', poids: 12 },
  { k: 'legendaire', nom: 'Légendaire',  c: '#f0cf8e', poids: 4 },
];
const PACK = { cartes: 5, heures: 6, echange: 5 };   // 5 exemplaires en trop pour un échange ou un brillant

// Rang de rareté (0 à 4) selon la place dans la famille. null = carte de base (garde, ordres…)
const RANG_CREATURE = [0, 1, 2, 2, 3, 4];                          // 6 créatures par famille
const RANG_CAPACITE = [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4];  // 14 capacités par famille
function rarete(id) {
  const c = CRE[id], k = CAP[id];
  if (!c && !k) return null;
  const T = TYPES[(c || k).type]; if (!T) return null;
  const liste = c ? T.creatures : T.caps, table = c ? RANG_CREATURE : RANG_CAPACITE;
  const i = liste.findIndex(x => x.id === id);
  if (i < 0) return null;
  return table[Math.min(i, table.length - 1)] ?? Math.min(4, Math.floor(i * 5 / liste.length));
}
const toutesCartesCollection = () => Object.keys(TYPES).flatMap(t => [...TYPES[t].creatures.map(c => c.id), ...TYPES[t].caps.map(k => k.id)]);

const Collection = {
  pret: false,          // true quand la collection du joueur est chargée
  cartes: {},           // id -> { n, brillant }
  dernierPack: null,    // Date du dernier pack ouvert (null = jamais)
  _promesse: null,

  async charger(forcer = false) {
    if (Collection._promesse && !forcer) return Collection._promesse;
    Collection._promesse = (async () => {
      if (!sb) { Collection.pret = false; return Collection; }
      const { data: { session } } = await sb.auth.getSession();
      if (!session) { Collection.pret = false; return Collection; }
      const [col, pro] = await Promise.all([
        sb.from('collection').select('carte, n, brillant'),
        sb.from('profils').select('dernier_pack').eq('id', session.user.id).maybeSingle(),
      ]);
      if (col.error) { Collection.pret = false; Collection.erreur = col.error.message; return Collection; }
      Collection.cartes = {};
      (col.data || []).forEach(r => Collection.cartes[r.carte] = { n: r.n, brillant: !!r.brillant });
      Collection.dernierPack = pro.data && pro.data.dernier_pack ? new Date(pro.data.dernier_pack) : null;
      Collection.pret = true;
      return Collection;
    })();
    return Collection._promesse;
  },

  n(id) { return Collection.cartes[id] ? Collection.cartes[id].n : 0; },
  // Carte de base (garde, ordres) : toujours possédée. Sans collection chargée : on ne bloque rien.
  possede(id) { return !Collection.pret || rarete(id) === null || Collection.n(id) > 0; },
  brillant(id) { return !!(Collection.cartes[id] && Collection.cartes[id].brillant); },
  enTrop(id) { return Math.max(0, Collection.n(id) - 1); },

  prochainPack() {
    if (!Collection.dernierPack) return new Date(0);
    return new Date(Collection.dernierPack.getTime() + PACK.heures * 3600e3);
  },
  packDispo() { return Collection.pret && Date.now() >= Collection.prochainPack().getTime(); },

  // Cartes que je ne possède pas, de la même rareté (ou la plus proche s'il n'en reste aucune)
  ciblesEchange(id) {
    const r = rarete(id), manquantes = toutesCartesCollection().filter(x => Collection.n(x) === 0);
    for (const d of [0, 1, 2, 3, 4]) {
      const l = manquantes.filter(x => Math.abs(rarete(x) - r) === d);
      if (l.length) return l;
    }
    return [];
  },

  async ouvrirPack() {
    const r = await rpc('ouvrir_pack');
    await Collection.charger(true);
    return r;
  },
  async echanger(donne, voulue) { const r = await rpc('echanger_carte', { p_donne: donne, p_voulue: voulue }); await Collection.charger(true); return r; },
  async rendreBrillante(id) { const r = await rpc('rendre_brillante', { p_carte: id }); await Collection.charger(true); return r; },

  // Progression : { total, possedees, parRarete: [{nom, c, total, possedees}] }
  progression() {
    const l = toutesCartesCollection();
    return {
      total: l.length, possedees: l.filter(x => Collection.n(x) > 0).length,
      brillantes: l.filter(x => Collection.brillant(x)).length,
      parRarete: RARETES.map((R, i) => { const g = l.filter(x => rarete(x) === i); return { ...R, total: g.length, possedees: g.filter(x => Collection.n(x) > 0).length }; }),
    };
  },
};

// Petite gemme de rareté (classeur, éditeur, ouverture)
function gemmeRarete(id, avecNom = false) {
  const r = rarete(id); if (r === null) return '';
  const R = RARETES[r];
  return `<span class="gemme r-${R.k}" style="--r:${R.c}" title="${R.nom}"><i></i>${avecNom ? R.nom : ''}</span>`;
}

// Durée lisible : 5 h 12 min, 3 min 20 s
function dureeLisible(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : m ? `${m} min ${String(sec).padStart(2, '0')} s` : `${sec} s`;
}
