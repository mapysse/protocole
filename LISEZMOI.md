# Site du jeu (JDC)

Ouvrir `index.html` : accueil (pseudo, créer ou rejoindre une partie, entraînement contre le bot).
Il faut internet (Supabase). L'entraînement contre le bot marche même sans.

## Pages
- `index.html` : accueil, salon avec code à 5 lettres, parties en cours
- `equipe.html?p=…` : choix de l'équipe pour une partie en ligne
- `partie.html?p=…` : la partie en ligne ; `partie.html` seul = contre le bot

## Organisation
- `css/base.css` : polices, couleurs, boutons, petits messages (commun à toutes les pages)
- `css/plateau.css` : plateau, cartes, effets, fenêtres
- `css/pages.css` : accueil et page équipe
- `js/commun.js` : connexion Supabase (clé publique), pseudo, plein écran (touche F)
- `js/cartes.js` : toutes les cartes (stats, effets) + lien vers leur image
- `js/regles.js` : le moteur de règles (repris du playtest)
- `js/effets.js` : particules, tirs, nombres, sons
- `js/plateau.js` : affichage, glisser-déposer, animations de la résolution
- `js/synchro.js` : passer de l'état Supabase à la partie et inversement (cartes cachées, hasard commun)
- `js/en-ligne.js` : la partie en ligne (envoi des cartes, attente, choix, fin de tour, abandon)
- `js/choix-equipe.js` : l'écran de choix d'équipe (bot et en ligne)
- `js/accueil.js`, `js/equipe.js`, `js/partie.js` : une par page
- `images/` : cartes (cartes_V1) et plateau
- `font/` : KH Interference (titres, licence d'essai à remplacer avant la mise en ligne publique)
- `fonts/` : Formaxis, PP Fraktion

## Tester à 2 joueurs sur un seul ordi
Deux onglets = deux joueurs (la connexion est gardée par onglet).

Tests : `partie.html?auto` (équipe au hasard), `partie.html?autojeu` (le bot joue pour toi).
