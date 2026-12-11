// ===== Commun à toutes les pages : Supabase, connexion, plein écran =====
// Nécessite la librairie supabase-js chargée avant (balise <script> du CDN).

const SUPABASE_URL = 'https://onirrvkkhpuaixsztuyk.supabase.co';
const SUPABASE_CLE = 'sb_publishable_Uo6ZTrb4kxSLngtwc6u8BQ_iXXzGiOH';   // clé publique : elle peut être dans le site

// La session est gardée dans le navigateur (localStorage) : on reste connecté d'une visite à l'autre.
// Pour tester à 2 joueurs sur le même ordinateur : une fenêtre normale + une fenêtre de navigation privée.
const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_CLE, { auth: { storage: window.localStorage, persistSession: true, detectSessionInUrl: true } }) : null;

const param = (nom) => new URLSearchParams(location.search).get(nom);
const pause = (ms) => new Promise(r => setTimeout(r, ms));

// Pseudo affichable sans risque : on retire les caractères qui permettraient d'injecter du code dans la page
const pseudoSur = (p) => String(p == null ? '' : p).replace(/[<>&"'`]/g, '').slice(0, 20);

// Connexion invitée + profil. Renvoie { id, pseudo } ou null si pas encore de pseudo.
async function moi() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return null;
  let r = await sb.from('profils').select('id, pseudo, avatar').eq('id', session.user.id).maybeSingle();
  if (r.error) r = await sb.from('profils').select('id, pseudo').eq('id', session.user.id).maybeSingle();   // script 4 pas encore lancé
  if (r.data) r.data.pseudo = pseudoSur(r.data.pseudo);
  return r.data;
}
async function seConnecter(pseudo) {
  pseudo = pseudoSur(pseudo);
  let { data: { session } } = await sb.auth.getSession();
  if (!session) {
    const { data, error } = await sb.auth.signInAnonymously();
    if (error) throw error;
    session = data.session;
  }
  const { error } = await sb.from('profils').upsert({ id: session.user.id, pseudo });
  if (error) throw error;
  return { id: session.user.id, pseudo };
}
// Compte : { id, email, anonyme } ou null (pas de session)
async function compte() {
  if (!sb) return null;
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return null;
  const u = session.user;
  return { id: u.id, email: u.email || u.new_email || '', emailEnAttente: !!u.new_email && !u.email, anonyme: !!u.is_anonymous };
}
// Appel d'une fonction Supabase avec un message d'erreur lisible
async function rpc(nom, args) {
  const { data, error } = await sb.rpc(nom, args);
  if (error) throw new Error(error.message);
  return data;
}

// Plein écran : tout bouton [data-plein-ecran]
function basculerPleinEcran() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-plein-ecran]')) basculerPleinEcran(); });
document.addEventListener('fullscreenchange', () => document.querySelectorAll('[data-plein-ecran]').forEach(b => { b.classList.toggle('actif', !!document.fullscreenElement); if (!b.querySelector('svg')) b.textContent = document.fullscreenElement ? 'Quitter le plein écran' : 'Plein écran'; }));
document.addEventListener('keydown', (e) => { if (e.key === 'f' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) basculerPleinEcran(); });

// Petit message en bas de l'écran
function toast(txt, erreur = false) {
  const t = document.createElement('div'); t.className = 'toast' + (erreur ? ' erreur' : ''); t.textContent = txt;
  document.body.appendChild(t); setTimeout(() => t.remove(), 4000);
}

// ===== Parties guidées (onglet Défis) : faites ou pas, et leurs 25 gemmes =====
// Gardée dans ce navigateur, et sur le profil Supabase quand on a une session (script 07 : tuto_fini, gemmes, finir_tuto).
// Faite sans session : les gemmes sont données dès qu'un profil existe (au prochain chargement d'une page).
const CLE_TUTO = 'jdc_tuto_fini';
const GEMMES_TUTO = 25;   // par partie guidée (scripts 07 et 10)
async function tutoFait() {
  const local = !!localStorage.getItem(CLE_TUTO);
  const c = sb ? await compte().catch(() => null) : null;
  if (!c) return local;
  const r = await sb.from('profils').select('tuto_fini').eq('id', c.id).maybeSingle();
  if (r.error || !r.data) return local;           // script 07 pas lancé, ou pas encore de profil
  if (r.data.tuto_fini) { localStorage.setItem(CLE_TUTO, '1'); return true; }
  if (local) rpc('finir_tuto').catch(() => {});   // faite avant d'avoir un profil : on donne les gemmes maintenant
  return local;
}
// Partie guidée 2 (script 10 : tuto2_fini, finir_tuto2) : 25 gemmes aussi, une seule fois
const CLE_TUTO2 = 'jdc_tuto2_fini';
async function tuto2Fait() {
  const local = !!localStorage.getItem(CLE_TUTO2);
  const c = sb ? await compte().catch(() => null) : null;
  if (!c) return local;
  const r = await sb.from('profils').select('tuto2_fini').eq('id', c.id).maybeSingle();
  if (r.error || !r.data) return local;
  if (r.data.tuto2_fini) { localStorage.setItem(CLE_TUTO2, '1'); return true; }
  if (local) rpc('finir_tuto2').catch(() => {});
  return local;
}
async function marquerTuto2Fait() {
  localStorage.setItem(CLE_TUTO2, '1');
  const c = sb ? await compte().catch(() => null) : null;
  if (!c) return null;
  try { return await rpc('finir_tuto2'); } catch { return null; }
}
// Renvoie le total de gemmes du joueur, ou null sans profil
async function marquerTutoFait() {
  localStorage.setItem(CLE_TUTO, '1');
  const c = sb ? await compte().catch(() => null) : null;
  if (!c) return null;
  try { return await rpc('finir_tuto'); } catch { return null; }
}

// App installable (manifest.webmanifest + sw.js) : seulement en http(s), pas en file://
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
