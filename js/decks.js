// ===== Decks : règles, decks de départ, sauvegarde =====
// Un deck = 4 créatures (de n'importe quels Types) + 20 capacités (2 exemplaires max).
// Chaque capacité doit être Neutre, ou du Type d'une des 4 créatures.
// En combat, une créature n'équipe que des capacités de son Type, ou Neutres (voir peutEquiper dans regles.js).

const DECK = { creatures: 4, capacites: 20, max: 2 };

const Decks = {
  // Decks de départ : un par Type, les 4 premières créatures + la pioche classique
  base() {
    return Object.entries(TYPES).filter(([, T]) => T.creatures.length >= 4).map(([t, T]) => ({
      id: 'base-' + t, base: true, nom: 'Départ ' + T.nom,
      creatures: T.creatures.slice(0, 4).map(c => c.id), capacites: deckList(t),
    }));
  },

  // Types que le deck peut équiper (ceux de ses créatures, plus Neutre)
  typesPermis(d) { return new Set([...d.creatures.map(id => CRE[id] && CRE[id].type), 'neutre']); },

  // Liste des problèmes (vide = deck jouable)
  problemes(d) {
    const pb = [];
    const cres = new Set(d.creatures);
    if (d.creatures.length !== DECK.creatures || cres.size !== d.creatures.length) pb.push(`Il faut ${DECK.creatures} créatures différentes (${d.creatures.length}/${DECK.creatures}).`);
    if (d.capacites.length !== DECK.capacites) pb.push(`Il faut ${DECK.capacites} capacités (${d.capacites.length}/${DECK.capacites}).`);
    const n = {}; d.capacites.forEach(id => n[id] = (n[id] || 0) + 1);
    const trop = Object.keys(n).filter(id => n[id] > DECK.max);
    if (trop.length) pb.push(`${DECK.max} exemplaires maximum : ${trop.map(id => CAP[id].nom).join(', ')}.`);
    const ok = Decks.typesPermis(d);
    const hors = [...new Set(d.capacites.filter(id => !ok.has(CAP[id].type)))];
    if (hors.length) pb.push(`Aucune créature ne peut équiper : ${hors.map(id => CAP[id].nom).join(', ')}.`);
    // Hors decks de départ et Draft : seulement des cartes de ma collection
    if (!d.base && !d.draft && typeof Collection !== 'undefined' && Collection.pret && !Decks.estDeBase(d)) {
      const manque = [...new Set([...d.creatures, ...d.capacites])].filter(id => !Collection.possede(id));
      if (manque.length) pb.push(`Cartes pas encore dans ta collection : ${manque.map(id => (CRE[id] || CAP[id]).nom).join(', ')}.`);
    }
    return pb;
  },
  // Même contenu qu'un deck de départ (une copie non modifiée reste jouable)
  estDeBase(d) { return !!Decks.idDeBase(d); },
  // Id du deck de départ au contenu identique (« base-protocole »…), sinon null. Sert aux défis.
  idDeBase(d) {
    if (!d || !d.creatures || !d.capacites) return null;
    const cle = (x) => [...x.creatures].sort().join() + '|' + [...x.capacites].sort().join();
    const b = Decks.base().find(b => cle(b) === cle(d));
    return b ? b.id : null;
  },
  jouable(d) { return Decks.problemes(d).length === 0; },
  typePrincipal(d) { return typePrincipal(d.creatures); },
  types(d) { return [...new Set(d.creatures.map(id => CRE[id].type))]; },

  // ----- Sauvegarde : Supabase si connecté, sinon dans ce navigateur -----
  async _uid() { if (!sb) return null; const { data: { session } } = await sb.auth.getSession(); return session ? session.user.id : null; },
  _local() { try { return JSON.parse(localStorage.getItem('jdc-decks') || '[]'); } catch { return []; } },
  _ecrireLocal(l) { localStorage.setItem('jdc-decks', JSON.stringify(l)); },

  async mes() {
    const uid = await Decks._uid();
    if (!uid) return Decks._local();
    const { data, error } = await sb.from('decks').select('id, nom, creatures, capacites, maj_le').order('maj_le', { ascending: false });
    if (error) throw new Error(error.message);
    return data || [];
  },
  async tous() {
    if (typeof Collection !== 'undefined') await Collection.charger().catch(() => {});
    const mes = await Decks.mes().catch(() => []); return [...mes, ...Decks.base()];
  },

  async sauver(d) {
    const propre = { nom: (d.nom || 'Mon deck').slice(0, 30), creatures: [...d.creatures], capacites: [...d.capacites] };
    const uid = await Decks._uid();
    if (!uid) {
      const l = Decks._local(); const id = d.id && !d.base ? d.id : 'local-' + Date.now().toString(36);
      const i = l.findIndex(x => x.id === id); const r = { ...propre, id, maj_le: new Date().toISOString() };
      if (i >= 0) l[i] = r; else l.unshift(r); Decks._ecrireLocal(l); return r;
    }
    if (d.id && !d.base && !String(d.id).startsWith('local-')) {
      const { data, error } = await sb.from('decks').update({ ...propre, maj_le: new Date().toISOString() }).eq('id', d.id).select().maybeSingle();
      if (error) throw new Error(error.message); return data;
    }
    const { data, error } = await sb.from('decks').insert(propre).select().maybeSingle();
    if (error) throw new Error(error.message); return data;
  },
  async supprimer(id) {
    const uid = await Decks._uid();
    if (!uid || String(id).startsWith('local-')) { Decks._ecrireLocal(Decks._local().filter(x => x.id !== id)); return; }
    const { error } = await sb.from('decks').delete().eq('id', id);
    if (error) throw new Error(error.message);
  },

  // ----- Draft : decks tirés au hasard (mêmes règles que l'éditeur) -----
  // rnd : fonction de hasard (graine fixe = mêmes decks si on recharge la page)
  hasard(graine) {
    let h = 1779033703 ^ String(graine).length;
    for (const ch of String(graine)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
    return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  },
  aleatoire(rnd = Math.random, nom = 'Deck') {
    const types = Object.keys(TYPES).filter(t => TYPES[t].creatures.length);
    const melange = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    // 1 Type (1 fois sur 3), sinon 2 Types : 2+2 ou 3+1 créatures
    const [t1, t2] = melange(types);
    const repartition = rnd() < 1 / 3 ? [[t1, 4]] : rnd() < .6 ? [[t1, 2], [t2, 2]] : [[t1, 3], [t2, 1]];
    const creatures = repartition.flatMap(([t, n]) => melange(TYPES[t].creatures.map(c => c.id)).slice(0, n));
    const pool = [...new Set(repartition.map(([t]) => t))].flatMap(t => TYPES[t].caps.map(k => k.id)).concat(TYPES.neutre ? TYPES.neutre.caps.map(k => k.id) : []);
    const capacites = [];
    for (let essais = 0; capacites.length < DECK.capacites && essais < 2000; essais++) {
      const id = pool[Math.floor(rnd() * pool.length)];
      if (capacites.filter(x => x === id).length < DECK.max) capacites.push(id);
    }
    return { id: 'draft-' + nom, nom, draft: true, creatures, capacites };
  },
  draft(graine) {
    const rnd = Decks.hasard(graine);
    return ['A', 'B', 'C'].map(l => Decks.aleatoire(rnd, 'Draft ' + l));
  },

  // Dernier deck utilisé (pré-sélectionné en combat)
  dernier(id) { if (id) localStorage.setItem('jdc-dernier-deck', id); return localStorage.getItem('jdc-dernier-deck'); },
};
