# Site du jeu (Protocole)

Ouvrir `index.html` : accueil (pseudo, créer ou rejoindre une partie, entraînement contre le bot).
Il faut internet (Supabase). L'entraînement contre le bot marche même sans.

## Pages
- `index.html` : accueil (Jouer), salon avec code à 5 lettres, parties en cours
- `classeur.html` : toutes les cartes, filtres, grande carte au clic
- `decks.html` : mes decks + éditeur (4 créatures, 20 capacités, 2 exemplaires max)
- `ouverture.html` : un pack de 5 cartes toutes les 6 h, avec l'animation d'ouverture
- `defis.html` : les règles en 1 minute (`partie.html?tuto=0`, visite du plateau sans jouer), parties guidées 1 (`partie.html?tuto`, les bases, +25 gemmes) et 2 (`partie.html?tuto=2`, les cartes de base, +25 gemmes, script SQL 10), code dans `js/tuto.js` ; chacune s'arrête dès ses objectifs atteints
- `boutique.html` : effets de terrain à 50 gemmes (catalogue et dessins dans `js/terrains.js`, styles dans `css/terrains.css`, script SQL 08)
- `classement.html` : classement du mode Classé, tous les joueurs (script SQL 09)
- `profil.html` : pseudo, avatar, compte (e-mail + mot de passe), statistiques, **historique des parties** (replay tour par tour du journal, script SQL 12)
- `stats.html` : stats par carte pour l'équilibrage (taux de victoire, nombre de fois jouée), réservée aux admins (table `admins` du script 12) ; lien en bas de l'historique du Profil
- `equipe.html?p=…` : choix de l'équipe pour une partie en ligne
- `rejoindre.html?code=ABCDE` : lien d'invitation à partager (bouton « Copier le lien d'invitation » du salon). Il renvoie vers `index.html?code=ABCDE`, qui rejoint la partie (après le pseudo si besoin). Il porte les balises d'aperçu Discord (image `images/apercu/apercu-invitation.jpg`) ; `index.html` a les siennes (`images/apercu/apercu.jpg`). Pour refaire les images : 1200 × 630, même nom.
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
- `js/choix-equipe.js` : l'écran de choix du deck et des 2 créatures de départ (bot et en ligne)
- `js/decks.js` : règles des decks, decks de départ, sauvegarde (Supabase, ou ce navigateur sans connexion)
- `js/nav.js` : barre Jouer · Classeur · Decks · Ouverture · Profil
- `js/collection.js` : raretés (place de la carte dans sa famille), cartes possédées, packs, échanges, brillants. Pour changer la rareté d'une carte : `RANG_CREATURE` / `RANG_CAPACITE`, et la table `raretes` du script 06
- `js/classeur.js`, `js/editeur.js`, `js/profil.js` : une par page
- `css/app.css` : Classeur, Decks, Profil, barre de navigation
- `css/mobile.css` : téléphone et tablette (chargé en dernier partout) ; le plateau se joue en paysage, textes agrandis quand l'écran est petit (classe `petit-ecran`)
- `js/accueil.js`, `js/equipe.js`, `js/partie.js` : une par page (`index.html?chercher=classe` relance une recherche, utilisé par « Rejouer »)
- `js/bilan.js` : MVP et chiffres d'une partie, écran de fin (Revanche, Rejouer), replay du journal ; `js/stats.js` : page stats ; `css/historique.css` : leurs styles

## Emotes (`js/emotes.js`, `css/emotes.css`)
8 réactions (Salut, Bonne chance, Bien joué, Merci, Wow, Oups, Hmm, GG). Bulle dorée sur ma plaque, ou toucher ma plaque, ou touche T (1 à 8 pour envoyer). GG / Bien joué / Merci aussi sur l'écran de fin.
En ligne : broadcast sur le canal temps réel de la partie (rien en base, pas de script SQL), seuls les identifiants de la liste passent. Anti-spam : 2,5 s entre deux envois, 4 reçues max en 10 s.
Couper celles de l'adversaire : interrupteur dans le panneau des emotes ou dans le menu Pause (gardé dans le navigateur, `jdc-emotes-coupees`). Contre le bot, il répond parfois.

## Fin de partie en ligne : résultat vérifié par le serveur (script 12)
Chaque écran envoie à chaque tour une empreinte du plateau. Le serveur ne déclare le gagnant (et ne donne Elo, gemmes et défis) que si les deux écrans sont d'accord. Désaccord en Classé : partie annulée, sans Elo, signalée dans `stats.html`. Si l'autre écran ne répond plus à la fin, le résultat est accepté au bout de 3 minutes.
- `images/` : cartes (cartes_V1) et plateau
- `font/` : KH Interference (titres, licence d'essai à remplacer avant la mise en ligne publique)
- `fonts/` : Formaxis, PP Fraktion

## Tester à 2 joueurs sur un seul ordi
La connexion est gardée dans le navigateur : une fenêtre normale + une fenêtre de navigation privée = deux joueurs.

## Règle d'équipement
Une créature n'équipe que les capacités de son Type, ou Neutres (fonction `peutEquiper` dans `js/regles.js`).
Pour ajouter les Neutres : un Type `neutre` dans `js/cartes.js` (créatures et capacités), il sera accepté partout.

Tests : `partie.html?auto` (équipe au hasard), `partie.html?autojeu` (le bot joue pour toi).
