# Tâches

Demande de Monsieur DUCOUT du 2026-11-27 (séance de pilotage, « je veux que tu reprennes les projets ») : troisième
passe sur les 27 points de la note du 2026-11-25. Chaque correction : test en échec d'abord. Aucune mise en ligne sans
son accord direct.

## 1. Sécurité

- [x] 1.1 (5, 6) Le financeur ne lit ni ne modifie un brouillon, statuts d'évaluation seulement ; requêtes du financeur
  filtrées sur les statuts d'une candidature envoyée, index composites ajoutés.
  (2026-11-27, codé avant l'écriture de ce changement, dans la même session : test de règles en échec avant, puis 88
  tests de règles et 288 de l'application, mise en forme, types et lint verts ; cinq requêtes du financeur filtrées par
  `STATUTS_ENVOYES` ; index `applications` (financeurId, status) et (aapId, financeurId, status) ajoutés par prudence,
  l'émulateur n'en exigeant pas. Parcours sur les émulateurs : « Candidatures reçues » 4, tableau de bord 4, candidatures
  d'un appel 2, statistiques 4, console sans erreur.)
- [x] 1.2 (4) En-têtes de sécurité dans `app/firebase.json`.
  (2026-11-27, `988e54f` : X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy ; politique de
  contenu en mode signalement (Report-Only), à imposer après un contrôle sur le vrai site ; test en échec avant. Non
  vérifié dans un navigateur : le serveur Vite n'envoie pas ces en-têtes, effet après mise en ligne.)
- [x] 1.3 (9) Mot de passe de 8 caractères au moins à l'inscription.
  (`b0406ed` ; la règle de Firebase Authentication reste à 6 caractères côté serveur : réglage de la console, non fait.)
- [x] 1.4 (10) Dépendances de développement vulnérables (vite, vitest).
  (`27e75c8` : Vite 6, Vitest 4 ; 0 alerte critique ; 8 alertes restent, hors vite et vitest (minimatch par
  @typescript-eslint 6, glob par sucrase) ; 309 tests et 88 tests de règles sous Vitest 4 verts.)
- [x] 1.5 (8) Essai de 14 jours : question à Monsieur DUCOUT.
  (2026-11-27, « L'imposer maintenant » : la garde d'abonnement envoie vers les offres un essai dont la date de fin est
  passée (administrateur exempté, essai sans date gardé ouvert) ; les règles ne comptent plus un tel essai comme actif ;
  la page des offres dit « Votre période d'essai s'est terminée le ... » et ne propose plus de continuer l'essai.
  Tests en échec avant (garde, règles, page des offres) ; 312 tests de l'application, 89 de règles ; parcours sur les
  émulateurs avec un essai fini la veille. En ligne, les comptes en essai de plus de 14 jours, comptes de test compris,
  perdront l'accès dès la mise en ligne ; le paiement n'est pas branché.)

## 2. Chaîne du lundi

- [x] 2.1 (2, 3) `veille.cmd` : dossier `logs` créé, codes d'erreur notés, bilan honnête.
  (`e21c1a7` : test statique en échec avant (3 sur 4) ; copie factice jouée par l'agent (codes notés, bilan juste).
  Limites : le code de sortie de la tâche Windows reste 0 ; `chaine_pdf_locale.cmd` a le même défaut du dossier logs.)
- [x] 2.2 (1) Preuve d'exécution complète (veille du 26/11, reprise du 27/11, rattrapage).
  (Lundi 30/11 : tâche planifiée lancée à 9 h 45 au démarrage du poste (`Get-ScheduledTaskInfo` : dernière exécution
  30/11/2026 09:45:20, résultat 0, prochaine 07/12/2026 08:00), toutes les étapes jusqu'à « Veille terminee le
  30/11/2026 12:18:26,30 » sans intervention, bilan de l'administrateur envoyé à 11 h 13 (`scraping/logs/veille.log`,
  lignes 2595 à 3610). Une étape en échec partiel, dite honnêtement : `veille_payante.py --reel` code 3, trois
  qualifications en délai dépassé, étapes suivantes jouées (import « à valider », tri). Constat noté le 1/12.)

## 3. Interface

- [x] 3.1 (11) Contraste des textes d'erreur et des textes gris.
  (2026-11-29 : `328d4a3`, puis après relecture adverse `0b3f23d` (toutes les familles de couleur contrôlées : verts et
  jaunes 700, textes clairs des bandeaux en blanc, coches décoratives masquées) et `b19ff50` (texte contrôlé contre
  le fond de sa chaîne de classes : 17 bandeaux d'erreur en rouge 700) ; test en échec avant chaque fois. Relecture
  approfondie : `e7a4e76` (fond de l'élément parent lu dans l'arbre JSX, 12 textes en gris 600), `12b273a` (étiquettes
  du calendrier et légende, texte blanc et fonds calculés contrôlés), `600f1f8` (textes indicatifs des champs en gris
  500), `632593a` (champs du budget nommés). Classe `.btn-danger` de `index.css` inutilisée (signalée, non touchée). Suites complètes et parcours sur les émulateurs à rejouer le 2026-11-30 (batterie, tests ciblés seulement le 29/11).)
- [x] 3.2 (12) Fenêtres natives `confirm()` et `prompt()` remplacées par une fenêtre de l'application.
  (`552c299` : 12 appels (10 confirm, 2 prompt) ; fenêtre accessible ; tests d'annulation renforcés après relecture,
  prouvés par une page volontairement fautive (1 échec). Recherches sauvegardées et suppression du compte sans test de
  page dédié ; non joué sur les émulateurs.)
- [x] 3.3 (13) Échec d'un favori annoncé à l'écran. (`b0406ed`, test en échec avant.)

## 4. Code

- [x] 4.1 (14) Types redéfinis dans les pages.
  (2026-11-29 : `52af518`, `07f0c3d`, `07f71ca` : un seul type `AapAvecId`, types partagés Notification et
  Application corrigés d'après les données réellement écrites ; type `AAP` inchangé. Suites complètes et parcours sur les émulateurs à rejouer le 2026-11-30 (batterie, tests ciblés seulement le 29/11).)
- [x] 4.2 (15) Fichiers trop longs (`ManageAAPsPage.tsx`, `echantillon.py`).
  (2026-11-29 : `6a700db` (echantillon.py en cinq modules, 1 058 -> 633 lignes, noms réexportés, 115 tests ciblés
  verts avant et après) ; `812b2d7`, `1eaeb4f` (ManageAAPsPage découpée dans `pages/admin/aaps/`, fonctions pures
  testées ; fenêtre « Qualifier », filtres et actions en masse sans test d'affichage). Suites complètes et parcours sur les émulateurs à rejouer le 2026-11-30 (batterie, tests ciblés seulement le 29/11).)
- [x] 4.3 (16) Règle `react-hooks/exhaustive-deps` rétablie ; `functions/` linté.
  (2026-11-29 : `1bebca4` (lint des fonctions serveur), `d588ec0`, `4b78c81`, `ba8388e`, `f6d8cd8`, `fcad5a2` (règle
  rétablie partout, chargements mémorisés, listes dérivées par useMemo). Lectures Firestore à compter lundi. Suites complètes et parcours sur les émulateurs à rejouer le 2026-11-30 (batterie, tests ciblés seulement le 29/11).)
- [x] 4.4 (17) Messages de journal en français.
  (2026-11-29 : `fcee3dc`, test en échec avant (40 messages anglais dans app/src). Restent les fonctions serveur
  (non déployées) : environ 5 messages anglais, à traduire quand elles seront déployées.)

## 5. Outillage et tests

- [x] 5.1 (18) Intégration continue et mesure de couverture.
  (`27e75c8` : `.github/workflows/ci.yml` ; `npm run test:couverture`. Lancé sur GitHub le 2026-11-29 à 9 h 47, après la
  poussée `4bfda73..de1d323` : application et règles vertes, Python en échec sur 2 tests faute de navigateur, voir
  `REPRISE.md`.)
- [x] 5.2 (19) mypy sur les scripts lancés par la veille. (`6bd3983` : 11 fichiers, « no issues found ».)
- [x] 5.3 (20) Pages rendues en test, avertissements `act()`, test du relais sans les vrais fichiers.
  (2026-11-27 : test du relais fait, `d373e57`, prouvé par mutant ; pages et `act()` restent pour la vague 2.)
  (2026-11-29 : `64044dc`, `26132f3`, `a2bd9fc`, `e0ea757`, `4c15d99` : formulaire de candidature, candidatures d'un
  appel, tableau de bord et statistiques de l'administrateur, statistiques du financeur. Trois défauts trouvés,
  corrigés ensuite avec leur test réactivé : `2babaf6` (mois des statistiques le 31, candidature du dernier jour),
  `2261007` (lecture en échec affichée « Appel introuvable »). Relecture adverse : conditions des requêtes vérifiées
  (`d08e433`, prouvé par mutant), statut « Complément demandé » nommé (`9d1c061`). Suites complètes et parcours sur les émulateurs à rejouer le 2026-11-30 (batterie, tests ciblés seulement le 29/11).)

## 6. Scripts de jonction

- [x] 6.1 (21) Écritures en base sur `--reel` seulement.
  (`9d84714` : 5 scripts, 15 tests en échec avant. `publier_chiffres.py` a `--reel` depuis `253b07b` (2026-11-27,
  `scraping/veille.cmd` le lance avec `--reel`). Restent sans `--reel` : `import_to_firestore.py` et `publier_couts.py`,
  lancés par la veille avec `--dry-run` en option : les changer modifierait la chaîne du lundi.)
- [x] 6.2 (22) Chemin Storage de l'import. (`6bd3983`, test en échec avant ; Storage inactif, non joué.)
- [x] 6.3 (23) Comptes de test exclus des chiffres publics. (`fef7174`, test avec faux Firestore.)

## 7. Documentation et clôture

- [x] 7.1 (24, 25) `CLAUDE.md` et `app/README.md` corrigés.
  (2026-11-27 : `CLAUDE.md` (`bd582b1`) ; `app/README.md` : nombre des tests de règles et de l'application, phase et date
  périmées.)
- [x] 7.2 (26) Changements OpenSpec terminés archivés ; spec de consultation corrigée.
  (2026-11-27 : les 9 changements dont toutes les cases étaient cochées archivés par `openspec archive --yes` et
  fusionnés dans `openspec/specs/` (16 spécifications) ; 4 d'entre eux mis au format exigé (en-tête « ADDED », phrase
  d'exigence tirée des scénarios, un scénario ajouté). Les changements qui gardent une case ouverte, le plus souvent la
  vérification de Monsieur DUCOUT, ne sont pas archivés : ce serait déclarer faite une vérification qu'il n'a pas
  faite. Spec `consultation-aap-scrapes` corrigée par ce changement (recherche et fiche réservées aux comptes connectés
  depuis le 2026-10-20), fusionnée à son archivage.)
- [x] 7.3 (27) Fichiers bureautiques de la racine ignorés par Git.
  (2026-11-27 : `/*.pptx`, `/*.xlsx`, `/*.pdf` dans `.gitignore` ; les 5 fichiers restent sur le poste.)
- [ ] 7.4 Relecture adverse, note indépendante, CHANGELOG, `REPRISE.md`.
  (2026-11-29, 13 h 30 : note indépendante sur cinq axes, chaque constat contre-vérifié (65 agents) : B-, 13,2 sur 20
  (application 12,5, sécurité 14, chaîne 13, documentation 12, tests 14,5) ; 57 constats confirmés dont 7 importants ;
  grille plus large que celle du 25/11 (lectures Firestore, accessibilité, pannes silencieuses, documentation). Détail :
  `notation_2026-11-29.json`. Les 15 points restants sont corrigés dans l'ordre, choix par défaut D10 à D15 ; les
  règles d'accès (points 3 et 11) lundi sur l'émulateur.)
