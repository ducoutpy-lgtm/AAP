# Changelog

Toutes les modifications notables du dépôt AAP Santé sont documentées ici (format Keep a Changelog, en
français). Le journal propre au volet scraping reste dans `scraping/CHANGELOG.md`.

## [Non publié]

### Modifié (2026-12-07, changement OpenSpec `assouplir-tri-file`, décision de Monsieur DUCOUT)
- Tri de la file « à valider » : doute sur la seule date d'ouverture levé (date effacée à la publication), portails
  officiels non retenus pour « jamais contrôlée », mot de santé dans le titre qui lève « champ incertain » (jamais
  « hors champ »). Quatre tests en échec avant ; effet au tri du lundi suivant (file vide le 2026-12-07).

### Corrigé (2026-12-07, carte des appels)
- Rectangle blanc autour de la France en vue d'ensemble : la couche « Plan IGN v2 » n'existe qu'à partir du zoom 6 ;
  Leaflet demande désormais des images de zoom 6 au moins et les réduit (`minNativeZoom`), zoom minimal 5. Test en
  échec avant ; contrôlé sur les émulateurs (25 images de zoom 6, aucun blanc).

### Ajouté (2026-12-07, changement OpenSpec `carte-des-appels`, en ligne le 2026-12-07)
- Page publique `/carte` : carte interactive Leaflet sur le fond gratuit « Plan IGN » (Géoplateforme, sans clé), les
  18 régions colorées selon le nombre d'appels ouverts de la vitrine (une seule lecture Firestore), détail d'une région
  au clic ou au clavier (appels triés par clôture, financeurs), appels nationaux à part, boutons métropole et
  outre-mer, liste des régions accessible. Lien « Carte des appels » dans le menu public et sur l'accueil ; page
  Confidentialité complétée (fond de carte chargé depuis l'IGN).
- Contours des régions `app/public/data/regions.geojson` (88 Ko), produits par `scripts/contours_regions.py` depuis
  France GeoJSON (tracés IGN Admin Express, Licence Ouverte). Dépendance ajoutée : Leaflet 1.9.4.

### Mis en ligne (2026-12-01, 13 h 20 à 13 h 22, bouton unique, accord direct de Monsieur DUCOUT)
- Sauvegarde complète de `aap` (1 251) ; 175 fiches mises à jour « à valider » ; tri : 3 publiées, 46 laissées ;
  vitrine 295 appels ; site (`index-jZrHeNyz.js`) et règles Firestore en ligne ensemble ; 57 commits poussés
  (`a2aebe3..64a0925`).

### Corrigé (2026-12-01, relecture critique finale : 33 constats confirmés, deux tours de corrections relus)
- Règles d'accès : dates de la base typées ou imposées par le serveur (inscription, envoi d'une candidature, journal,
  retours, CGU, dates d'un appel) ; scores et points d'attention réservés au serveur ; CGU écrites une seule fois ;
  marque de suppression du compte (`comptesSupprimes`) ; candidatures d'un financeur supprimé marquées. Lecture
  tolérante des dates : une date illisible ne casse plus les pages d'administration.
- Application : retour de l'évaluation montré au candidat seulement avec une décision ou une demande de complément,
  texte d'aide exact ; brouillon d'un financeur hors de la file « à contrôler » ; fiche importée « supprimée » rejetée
  et archivée ; suppression du compte d'un financeur (appels clôturés, brouillons supprimés, candidats avertis, compte
  suspendu renvoyé au DPO) ; pièces : adresse quelconque refusée ; annonces aux lecteurs d'écran, champs de fichier
  accessibles au clavier ; page Confidentialité complétée.
- Import et tri : faux doublons (mots du financeur, références DG SANTE) sans perdre les vrais ; fusion des versions
  par date de collecte avant le filtre des appels clos ; corrections de l'administrateur protégées
  (`modifieeDansLApplicationLe`) et sauvegarde avant chaque import ; verdicts anciens écartés et annoncés ; `--douter`
  durable et appliqué avant les décisions ; chiffres publics limités aux appels validés ; adresses masquées dans les
  journaux de la veille.
- Chaque correction avec un test en échec avant ; choix par défaut D24 et D25 dans `docs/A_VALIDER.md` ; résultat de
  la relecture : `openspec/changes/troisieme-passe-niveau-a/relecture_finale_2026-12-01.json`.

### Corrigé (2026-11-30 après le bouton)
- Doublons : deux références d'appel DG SANTE différentes (« OA-g-26-27 », « HS-g-26-16 ») ne sont jamais un doublon ;
  le tri du bouton avait rejeté à tort l'appel EU4Health « organisation of conferences » (`c3ddecf`, test en échec
  avant). Fiche à restaurer en « à valider » (écriture soumise à accord).

### Mis en ligne (2026-11-30, 14 h 02 à 14 h 04, bouton unique, accord direct de Monsieur DUCOUT)
- Sauvegarde complète de la collection `aap` (1 192 documents) ; import « à valider » de 204 fiches qualifiées (51
  créées, 153 mises à jour) ; tri (13 doublons rejetés, 2 publiées, 51 laissées) ; nettoyage de 12 fiches « pas un
  financement » (8 relues laissées) ; vitrine republiée (296 appels, 125 financeurs) ; site (`index-CdQzSHqH.js`) et
  règles Firestore en ligne ; 45 commits poussés (`668e150..cae324f`), intégration continue verte (46424658744).

### Corrigé (2026-11-30, remarques du parcours à l'écran, `docs/PARCOURS_2026-11-30.md`)
- « Mes appels » du financeur : « Date de clôture » au lieu de « Deadline: » (`c7f2204`).
- `/admin/aaps` : la recherche et les filtres de statut, de validation et de financeur ont un nom accessible
  (`1f5eb8b`). Chacun avec un test en échec avant.
- Import global : les listes de relecture (`relecture_*.json`) sont ignorées comme les mesures d'exactitude ; l'essai à
  blanc va jusqu'au bout (3 025 fiches lues, 855 à importer, 335 publiées ; point 18 de la liste de lundi, `c33587d`).

### Sécurité (2026-11-30, règles Firestore, choix D22 à revoir)
- Brouillon de candidature : l'appel et la nature (suivi externe) sont figés, et son envoi est revérifié comme une
  création (appel ouvert, essai en cours, compte non suspendu) ; il changeait d'appel et s'envoyait après la clôture,
  après l'essai ou pendant une suspension (point 3 de la note du 29/11).
- Financeur suspendu : il n'évalue plus, ne modifie ni ne supprime plus ses appels (point 11).
- Suivi externe : l'identifiant « compte_appel » est réservé à son compte ; un autre compte l'occupait d'avance et
  bloquait le suivi (point 19 de la liste de lundi).
- Sept tests de règles, en échec avant la correction ; 103 tests Firestore verts ; neuf mutants des clauses ajoutées,
  tous détectés. Mise en ligne des règles au bouton du soir.
- Règles du stockage (choix D23, stockage inactif) : fin de l'essai prise en compte comme dans la base ; pièces de
  candidature réservées à un compte actif, 20 Mo au plus, formats du formulaire ; logos et avatars : images de 2 Mo au
  plus. Trois tests en échec avant, 7 tests Storage verts, six mutants détectés (point 16 de la liste de lundi).
- Relecture adverse des règles du 30/11 (aucun constat important) : type annoncé borné en plus de l'extension
  (bureautique « application/... » pour les pièces, PNG, JPEG, GIF ou WebP pour les logos et avatars, SVG refusé) ;
  test en échec avant, 8 tests Storage verts ; effets de D22 et D23 notés dans `docs/A_VALIDER.md`.

### Modifié (2026-11-29 soir, suites de la relecture adverse, choix par défaut D19, à revoir)
- Règle de sélection partagée : « autre » parmi les types cités n'est ignoré que si la fiche ne nomme qu'un seul type
  connu (piste 3 en lecture stricte, `1c2bbf0` : label Culture et Santé et référentiel NF environnement rendus aux
  hôpitaux, cas 6, 8 et 9 des dix diagnostics à 37, 51 et 44 appels, cartes inchangées) ; filtre « Adaptés à votre
  structure » : un compte indéterminé qui déclare la recherche dans ses objets retrouve les appels mixtes de recherche
  (piste 4, `a759892`).

### Corrigé (2026-11-29 soir, relecture adverse des commits du soir)
- Une MAS, un FAM ou un EAM garde les fiches que l'extraction range dans « autre » (piste 3, `17db427`) ; spec
  `consultation-aap-scrapes` : la recherche ne liste que les appels validés, sens rétabli après l'archivage de
  niveau-a (`f02b281`) ; page Statistiques du financeur : « N publiés » selon D20 (`41eacca`) ; note de la tâche 7.1
  du diagnostic public (`463e4b6`).

### Modifié (2026-11-29 soir, formats OpenSpec, documentation seulement)
- Specs de 18 changements mises au format des deltas sans en changer le sens (en-tête « ## ADDED Requirements »,
  scénario WHEN / THEN ajouté à 6 exigences qui n'en avaient pas, phrase SHALL tirée des scénarios pour
  `suppression-compte` et `textes-reutilisables`, spec de `lecture-pdf-locale` créée depuis sa proposition et ses
  tâches ; `8cdf65e`) : `openspec validate --changes` passe de 50 valides et 18 en échec à 68 valides (67 après
  l'archivage) ; changement
  `niveau-a` (39 tâches sur 39) archivé, spec `consultation-aap-scrapes` fusionnée (`9f0493c`), `openspec validate
  --specs` : 17 valides ; aucun autre changement archivé (D15).

### Corrigé (2026-11-29 soir, état des appels côté financeur, choix par défaut D20, à revoir)
- Tableau de bord du financeur et « Mes appels » : « Publié » seulement pour un appel publié et validé (seuls appels
  listés dans la recherche des candidats) ; sinon « En attente de contrôle » avec la phrase « Visible des candidats
  après le contrôle de l'administrateur. », ou « À corriger » avec le commentaire de l'administrateur ; compteur du
  tableau de bord et filtre « Publiés » alignés (fonction pure `presentationEtatAppel`, `a17e6ea`, `2991449`).
- Tableau de bord du financeur : « Prochaine échéance » ne retient plus un appel publié en attente de contrôle ou à
  corriger, invisible des candidats ; même règle que « Publié » (`resumeFinanceur`, `bdb07f1`). Les autres indicateurs
  de la page ont été relus : aucun ne compte un appel non contrôlé comme visible.

### Modifié (2026-11-29 soir, pistes des dix diagnostics types, choix par défaut D19)
- Règle de sélection partagée (diagnostic, filtre « Adaptés à votre structure », recommandations) : « autre » parmi les
  types cités n'empêche plus l'exclusion par un type connu (piste 3, `135deb9`) ; pour un profil indéterminé, appels
  dont les objets comptent la recherche écartés, sauf profil de recherche (piste 4, lecture large à valider,
  `c759620`) ; raison « Ouvert à votre statut : privé non lucratif (...) » au lieu de « Ouvert aux Privé non lucratif
  (...), votre statut » (piste 7, `880af63`). Dix diagnostics recalculés (`3ca1786`) : 9 cartes pertinentes, 10
  discutables, 11 hors sujet sur 30 (8 / 7 / 15 avant). Piste 1 préparée, non exécutée (`d99e36b`) : 13 fiches qui ne
  sont pas des financements listées dans `scraping/sources/fiches_non_financement.json`, rejetées par
  `scripts/nettoyer_selection.py --base` (motif « pas un financement ») au bouton groupé du 30/11.

### Ajouté (2026-11-29 soir, diagnostic public, tâche 7.1, partie contenu)
- Dix diagnostics types calculés sur la vitrine figée du 29/11 (`app/src/test/diagnosticsTypes.test.ts`, propriétés de
  D1 vérifiées) et jugés dans `docs/DIAGNOSTICS_TYPES.md` : 8 cartes pertinentes, 7 discutables, 15 hors sujet sur 30 ;
  critère « aucun hors sujet » non atteint, pistes à décider ; partie à l'écran sur l'émulateur à faire.

### Corrigé (2026-11-29 soir, relecture adverse des corrections de l'après-midi : 12 constats confirmés)
- Régression de l'après-midi (2 constats importants) : une fiche ou une candidature refusée par les règles (archivée,
  « Proposée », d'un autre compte) s'affichait comme une panne de connexion avec un « Réessayer » sans fin ; elle dit
  de nouveau « AAP non trouvé », « Candidature introuvable » ou « pas le vôtre » (`fafdc6f`, `25cec42`).
- Copie des fiches publiées vidée après un verdict ou une modification faits dans le même onglet (`7e1ef10`) ; fenêtre
  de suppression du compte annoncée à quatre minutes, même marge partout (`c0282d8`) ; « Aller au contenu » sans
  entrée d'historique (`7420e62`) ; annonces identiques remplacées, plus empilées (`dfde2af`) ; collecte d'un lien
  partagé entre deux sources (`87d95b1`) ; mesures d'exactitude ignorées aussi par le classement du champ
  (`0b71df0`) ; `VEILLE.md` réécrit après l'extraction du jour (`199c704`).
- Restent : suivi externe à identifiant prévisible (règle d'accès, lundi) ; choix D17 et D18.

### Corrigé (2026-11-29 fin d'après-midi, passe de complétude de la note indépendante)
- Les 57 constats confirmés de la note du 29/11 classés d'après le code : 24 déjà corrigés, 25 corrigés par cette passe
  (tests ciblés en échec avant), 3 relevant des règles d'accès (lundi, sur l'émulateur), 3 de décisions (D12, D15,
  D16), 2 restes traités ensuite (import global à blanc arrêté par `exactitude_tirage.json`, `64d7eb5`).
- Entrées manquantes du 2026-11-27 au soir : arrivée sur la recherche filtrée après une inscription issue du diagnostic
  (`utils/finDuParcours.ts`, test en échec avant, `a8550b9`) ; filtre « Adaptés à votre structure », mêmes critères
  que le diagnostic (`pourMaStructure`, décision « Mêmes filtres à l'arrivée », `dd76e58`).

### Corrigé (2026-11-29 après-midi, points restants de la note indépendante du jour, B- 13,2 sur 20 ; tests ciblés seulement : batterie)
- Quota de lectures (points 1 et 2, choix D10) : verdict de modération appliqué en mémoire, sans relire la collection
  `aap` ; compteurs de l'administration par `getCountFromServer` ; page Appels externes en lectures bornées, cumul par
  agrégats ; fiches publiées lues une fois par session du navigateur, copie partagée par la recherche, le tableau de
  bord du candidat et les recommandations.
- Chaîne du lundi (points 4 à 6, choix D11) : la veille garde le champ, le contrôle et la qualification des fiches du
  portail appelsprojetsrecherche.fr ; fichier de résultats des deux connecteurs écrit de façon atomique ; code de sortie
  3 quand des appels au modèle échouent, textes en échec comptés sans arrêter la veille ; avertissement au journal avant
  d'écarter un texte pour toujours ; échecs de collecte mémorisés par source et listés dans `scraping/VEILLE.md` ; une
  fiche classée hors champ par la qualification après son premier import n'est plus publiée par le tri ; courriel du
  lundi plus envoyé à un compte suspendu.
- Lecture en échec (point 7) : profil du compte, fiche d'un appel, détail d'une candidature, évaluation, modification
  d'un appel, messagerie et profil de structure disent l'erreur avec « Réessayer », au lieu du parcours d'intégration ou
  d'un « introuvable ».
- Compte (points 9 à 11, choix D12) : connexion récente revérifiée juste avant l'effacement du compte ; suivi d'une
  candidature déposée sur le site officiel avec accès vérifié, échec dit, sans doublon ; un compte rétabli retrouve son
  statut d'abonnement d'avant la suspension.
- RGPD (point 12, choix D13) : marques de vue et trace de l'essai ajoutées à l'export des données ; page
  Confidentialité : courriel du lundi sur intérêt légitime, traitements réels et durées de conservation ; alertes
  gardées cochées par défaut.
- Accessibilité (point 13) : filtres de la recherche, champs de candidature et d'évaluation et boutons à icône seule
  nommés ; plus de bouton dans un lien ; bandeaux d'erreur annoncés (`role="alert"`) ; titre de l'onglet par adresse et
  focus sur le contenu au changement de page.
- Tests et outillage (point 14, choix D14) : envoi d'une candidature, gardes de rôle et leur câblage, conditions des
  requêtes du candidat et du financeur testés ; types des tests de règles contrôlés (`npm run typecheck:rules`) ; mypy
  étendu au contrôle et à la qualification ; pytest, ruff et mypy épinglés ; fonctions serveur dans l'intégration
  continue.
- Documentation (point 15, choix D15) : section « Ouvertes » de `docs/A_VALIDER.md` réduite aux questions sans réponse
  (18, 19) et aux gestes à sa charge (5, 9), D1 à D15 gardés ; `docs/FEUILLE_DE_ROUTE.md` à l'état du 2026-11-29 ;
  `app/README.md` corrigé (React Router 7, Firebase 12, messagerie, Blaze, API, nombres de tests) ; contradictions de
  `CLAUDE.md` proposées dans `REPRISE.md`, sans toucher `CLAUDE.md`. Aucun changement OpenSpec archivé : aucun n'a
  toutes ses cases cochées.
- Restent pour le 2026-11-30 : point 3 et coupure des écritures d'un compte suspendu (règles, sur l'émulateur), point 8
  (preuve d'un lundi complet), suites complètes des tests. Rien n'est poussé ni mis en ligne depuis `de1d323`.

### Modifié (2026-11-29, vague 2 de la troisième passe, tests ciblés seulement : batterie)
- Code : règle `react-hooks/exhaustive-deps` rétablie partout ; types partagés uniques (`AapAvecId`, Notification,
  Application) ; page de contrôle des appels découpée (`pages/admin/aaps/`) ; `scraping/echantillon.py` en cinq
  modules ; messages du journal en français ; fonctions serveur lintées.
- Contraste : toutes les couleurs de texte contrôlées contre leur fond par un test ; erreurs, bandeaux, verts et
  jaunes foncés d'une teinte.
- Tests : cinq pages rendues (formulaire de candidature, candidatures d'un appel, tableau de bord et statistiques de
  l'administrateur, statistiques du financeur), conditions des requêtes du financeur vérifiées.
- Corrigé : mois des statistiques du financeur (le 31, et le dernier jour du mois) ; formulaire de candidature
  (« Appel introuvable » au lieu d'une erreur de lecture) ; statut « Complément demandé » sans libellé ; budget
  détaillé des données d'émulateur ; intégration continue (navigateur des tests Python). Relecture adverse : aucun
  constat important. Suites complètes et parcours sur les émulateurs le 2026-11-30.
- Relecture approfondie (six angles, chaque constat contre-vérifié, 10 confirmés, tous corrigés) : pièce non déposée
  dite au financeur, sans bouton de téléchargement vide (important) ; page de contrôle des appels qui ne plante plus sur
  un statut, une validation ou une qualification inattendus ; contraste contrôlé contre le fond de l'élément parent
  (12 textes en gris 600), étiquettes du calendrier, textes indicatifs des champs ; champs du budget nommés ; encart
  répété appliqué par version de fiche et rejet levé à la relecture ; trois tests renforcés (prouvés par mutants).

### Ajouté (2026-11-29, changement `encart-repete`, décisions « Oui, l'ajouter » et « Oui, archiver les 17 »)
- Un même titre et une même date sur au moins trois pages d'un même site sont reconnus comme un encart recopié par le
  modèle : l'import ne les écrit pas, le nettoyage de la base les archive ; seule la page dont l'adresse reprend le
  titre est gardée (`filtres_pages.encarts_repetes`). Tests en échec avant, sur les vraies fiches de Promotion Santé
  Occitanie (30 écartées sur 31). Base : 17 fiches de l'encart archivées sur son accord direct, sauvegarde
  `selection_base_2026-11-29_1128.json`. Suite complète des tests à rejouer lundi (batterie).

### Mis en ligne (2026-11-29, accord direct de Monsieur DUCOUT, « Oui, et prolonger les 3 »)
- Traces d'essai des 5 comptes existants posées (`scripts/poser_traces_essai.py`) ; essais terminés des 3 comptes de
  test prolongés jusqu'au 2026-12-29 (`scripts/prolonger_essais.py`, sauvegarde dans `scripts/sauvegardes/`).
- 47 commits poussés (`4bfda73..de1d323`) ; index Firestore, puis règles et hébergement en une commande :
  https://aapi-11bc3.web.app sert `assets/index-DJCRucjc.js`. En ligne : diagnostic de l'accueil et vitrine (291
  appels publiés, validés et non clos), essai de 14 jours imposé et borné par la trace, corrections C2 à C10, purge du
  compteur (lancée par la veille dès le 2026-11-30), page Confidentialité à jour.
- Lecture de nuit importée et triée (accord « Oui, import et tri ») : 78 fiches créées et 24 mises à jour en file « à
  valider », 7 publiées, 9 rejetées comme doublons, 24 laissées ; sauvegardes dans `scripts/sauvegardes/` ; vitrine
  republiée (298 appels).

### Ajouté (2026-11-28, changement `purge-compteur-diagnostics`, question 56 « Un script, lancé par la veille »)
- `scripts/purger_diagnostics.py` supprime les lignes du compteur des diagnostics de l'accueil créées il y a plus de
  365 jours, en ne lisant que celles-là ; essai à blanc par défaut, `--reel` supprime ; lancé par `veille.cmd` chaque
  lundi après les chiffres publics. Page Confidentialité : suppression automatique chaque lundi au-delà d'un an (au lieu
  d'un geste à la main). Tests en échec avant ; passage sur l'émulateur (une ligne de 400 jours supprimée, celles de
  364 jours et du jour gardées). Question 55 « La garder » : la page dit que la trace de l'essai ne contient ni nom ni
  adresse. Non mis en ligne.

### Corrigé (2026-11-27 soir, relecture du diagnostic public, décision « Ce soir »)
- C2, essai de 14 jours contournable : la création du document `users` acceptait n'importe quelle fin d'essai, ou
  aucune (essai sans fin), et effacer puis recréer son document redonnait 14 jours. Nouvelle trace `essais/{uid}` (date
  du serveur au premier document du compte, ni modifiée ni effacée par le compte) ; la règle n'accepte plus qu'une fin
  égale à cette date plus 14 jours (`services/essaiService.ts`, `AuthContext`). Tests en échec avant (13), 100 tests de
  règles et 377 de l'application verts ; joué sur les émulateurs (inscription, puis boucle effacer et recréer refusée).
  Non mis en ligne.
- C4, nombre du diagnostic différent de la liste filtrée pour le type « Autre » ou un statut sans destinataire : le
  diagnostic ne comptait que les appels ouverts à toute structure, le filtre « Adaptés à votre structure » gardait les
  autres. Une seule fonction de sélection pour les deux (`retenuPourLaStructure`, `utils/diagnostic.ts`) ; test en
  échec avant sur les deux cas, 381 tests de l'application verts.
- C5, filtre « Adaptés à votre structure » effacé sans le dire : tout autre filtre réécrivait l'adresse sans lui. Il est
  désormais gardé ; « Effacer tout » et « Réinitialiser » le retirent avec les autres. Test en échec avant, 382 tests
  verts.
- C6, « Enregistrer cette recherche » muet à l'arrivée après un diagnostic (seul le filtre « Adaptés à votre
  structure », qui n'entre pas dans les alertes du lundi) : la page dit pourquoi rien n'est enregistré et quoi ajouter ;
  avec d'autres filtres, la recherche s'enregistre sans lui et le message le dit. Tests en échec avant, 384 verts ;
  joué sur les émulateurs (une seule recherche enregistrée, « territory=ile-de-france »).
- Constats mineurs : C7, le message de première arrivée disparaît quand on retire « Adaptés à votre structure » ; C3,
  page Confidentialité exacte (compteur « sans identifiant » et non « anonyme », date d'enregistrement du profil et non
  du diagnostic, suppression du compteur à la main tant qu'elle n'est pas automatisée, trace de l'essai gardée après
  la suppression du compte). Tests en échec avant. Questions 55 et 56 ouvertes dans `docs/A_VALIDER.md`.
- C8 : avec « Adaptés à votre structure », un profil illisible (lecture en échec, profil absent, compte qui n'est pas
  candidat) laissait « Aucun AAP trouvé » ; la page dit « Profil de structure illisible » et comment voir les appels,
  et « Lecture de votre profil… » pendant la lecture. Tests en échec avant, 387 tests verts.
- C10 : un candidat déjà connecté qui fait le diagnostic de l'accueil arrive sur la recherche « Adaptés à votre
  structure » (même règle que le diagnostic), et non plus sur la recherche réduite à la seule région. Test en échec
  avant, 389 tests verts.
- C9 : la fin du parcours d'intégration remplace son entrée dans l'historique ; un retour arrière ne rouvre plus le
  parcours d'un profil déjà complet. Test en échec avant, 390 tests verts.
- Relecture adverse de C2 (2026-11-28) : les comptes créés avant la correction n'avaient pas de trace d'essai et
  pouvaient encore effacer puis recréer leur document pour 14 jours de plus. `scripts/poser_traces_essai.py` pose leur
  trace, datée de leur création, sans réécrire une trace existante ; essai à blanc par défaut. Testé (8 tests) et joué
  sur l'émulateur ; pas encore lancé sur le vrai projet (avant la mise en ligne des règles, sur accord).

### Ajouté (2026-11-27, changement `diagnostic-public`, accepté par Monsieur DUCOUT)
- Accueil : diagnostic sans compte (type d'établissement, statut, code postal) et son résultat (nombre d'appels
  ouverts, échéances, montants connus, trois cartes avec leur raison), à partir du seul document public
  `statistiquesPubliques/vitrine`, écrit par `publier_chiffres.py` chaque lundi ; compteur anonyme `diagnostics` et sa
  ligne dans `/admin/testeurs` ; inscription après un diagnostic en un écran ; page Confidentialité. Défaut connu :
  l'arrivée après l'inscription se fait sur le tableau de bord, pas sur la recherche filtrée (tâche 6.2).

### Modifié (2026-11-27, troisième passe du plan niveau A)
- Essai de 14 jours imposé (décision « L'imposer maintenant ») ; veille robuste (dossier logs, codes d'erreur) ; scripts
  d'écriture sur `--reel` ; mypy étendu ; comptes de test hors des chiffres publics ; Vite 6 et Vitest 4, couverture,
  intégration continue (non lancée) ; en-têtes de sécurité (politique de contenu en signalement) ; mot de passe de 8
  caractères ; fenêtre de confirmation de l'application ; le financeur ne lit ni ne modifie un brouillon de candidature ;
  9 changements OpenSpec archivés. Rien n'est mis en ligne depuis le 2026-11-27, 15 h 50.

### Mis en ligne (2026-11-27, sur l'accord de Monsieur DUCOUT, « Oui, mets en ligne »)
- 21 commits envoyés sur GitHub (`5c7bfe4..4bfda73`). Index Firestore (dont `vues.uid`, portée groupe), règles
  Firestore (« released rules firestore.rules ») et hébergement mis en ligne : https://aapi-11bc3.web.app sert
  `assets/index-xsBlYJbR.js`, identique à la compilation. Sans compte : conversations et messages refusés (403), appels
  publiés et validés lisibles. En ligne : une vue par compte, messagerie, `firebase` 12 et `react-router-dom` 7, marques
  et messages effacés avec le compte.

### Ajouté (2026-11-27, changement `securite-vues-messagerie`, question 50 « construire »)
- Messagerie : une conversation par candidature envoyée, entre le candidat et le financeur, ouverte par « Écrire au
  financeur » (détail de la candidature) ou « Écrire au candidat » (évaluation) ; messages de 1 à 5 000 caractères,
  marque « Non lu » pour le destinataire ; Messagerie rendue au menu ; conversations ajoutées à l'export des données
  personnelles. Règles : deux participants seulement, compte actif, date du serveur, ni tiers ni usurpation. Règles à
  mettre en ligne après accord. Question 54 (« Effacer ») : à la suppression d'un compte, ses messages envoyés sont
  effacés et l'aperçu de ses conversations vidé ; page Confidentialité et confirmation de suppression mises à jour.

### Sécurité (2026-11-27, changement `securite-vues-messagerie`, question 53 « oui »)
- Mises à niveau majeures : `firebase` 12.19.0 (10 avant), `react-router-dom` 7.18.5 (6 avant),
  `@firebase/rules-unit-testing` 5.0.2 ; `@grpc/grpc-js` forcé en 1.13.7 (`overrides`). `npm audit --omit=dev` : 13
  failles (5 élevées) avant, 0 après. Aucun changement de code ; tests, règles, compilation et parcours des trois rôles
  sur les émulateurs verts. Mise en ligne de l'hébergement après accord.

### Modifié (2026-11-27, changement `lectures-publier-couts`, décision 5b « Oui, le nouveau seulement »)
- `scripts/publier_couts.py` ne relit plus la collection `coutsIa` à chaque veille (8 512 lectures le 26/11) : une liste
  locale des lignes déjà recopiées (`scraping/logs/couts_publies.txt`) suffit ; `--relire-base` la reconstruit. Premier
  passage (une dernière lecture complète) à la veille du 30/11.

### Corrigé (2026-11-26, changement `securite-vues-messagerie`, question 52 « oui »)
- Compteur de vues : une vue par compte et par appel. La première ouverture d'une fiche écrit, dans la même écriture,
  la vue et une marque propre au compte (`aap/{id}/vues/{uid}`, date seule) ; les règles refusent une vue sans marque
  ou en double, et le financeur auteur ne fixe plus lui-même son compteur. Le refus attendu d'une seconde ouverture
  n'est plus signalé comme une erreur. Règles à mettre en ligne après accord. Depuis le 2026-11-27 (décision « Effacer
  avec le compte ») : « Supprimer mon compte » efface aussi ses marques de vue (index `vues.uid` à mettre en ligne).

### Corrigé (2026-11-26, changement `selection-des-appels`, « Oui, corrige »)
- Pages bloquées : la collecte relit un écran anti-robot après 8 secondes et n'enregistre plus une page qui reste
  bloquée ; l'extraction met de côté un texte bloqué déjà collecté (`_bloquees/`) sans appeler le modèle. 63 textes
  concernés relevés (dont 37 écrans Cloudflare de La Réunion, du ministère de l'Enseignement supérieur et de la Somme
  trouvés par la contre-vérification ; 9 du Grand Est, qui avaient donné 9 fiches, dont une en ligne).
- Marchés publics : plateforme d'achat public ou deux marques de consultation refusées avant le modèle ; l'import ignore
  ces fiches (7 fiches de la Métropole Aix-Marseille dans les résultats locaux).
- Import : appel hors champ du modèle rejeté et archivé d'office, il n'entre plus dans la file « à corriger » ; un relais
  n'est plus affiché comme financeur (« France 2030 (État) » pour la Première Usine relayée par Medicen, financeur
  nommé après « financé par », sinon « Financeur à préciser (relayé par ...) », statut inchangé ; sur 195 fiches de
  relais : 25 retrouvent leur financeur, 34 « à préciser ») ; corrections de la relecture du 2026-11-26
  (`scraping/sources/corrections_fiches.json`, 11 fiches) conservées à chaque import.
- Administration : valider une fiche hors champ, seule ou dans une sélection, demande une confirmation qui le dit.
- Consigne du modèle version 5. Script `scripts/nettoyer_selection.py` (essai à blanc par défaut) pour l'existant.

### Mis en ligne (2026-11-26, sur l'accord de Monsieur DUCOUT, « Oui, envoie et mets en ligne »)
- 60 commits du plan niveau A envoyés sur GitHub (`82bade3..5c7bfe4`). Règles Firestore publiées (« released rules
  firestore.rules ») et hébergement mis en ligne : https://aapi-11bc3.web.app sert `assets/index-C6x4fVWp.js`, identique
  à la compilation. Contrôle sans compte par l'interface publique de Firestore : lecture des appels publiés acceptée
  (200, 3 documents), lecture des brouillons refusée (403, PERMISSION_DENIED). La faille P0 « un financeur inscrit
  publie sans contrôle » est fermée en ligne par la règle testée sur l'émulateur (non rejouée avec un vrai compte).

### Corrigé (2026-11-25, relecture indépendante du plan niveau A)
- Relecture en cinq angles (application, sécurité, chaîne du lundi, documentation, tests) par des agents distincts, chaque
  constat contre-vérifié : 47 confirmés, 7 réfutés ; note indépendante B-. Corrigés en deux passes (14 commits), chacune
  contre-vérifiée, avec un test en échec avant chaque correction de comportement.
- Application : la connexion redirige même quand le gabarit recrée la page ; vue et journal seulement sur une fiche
  lisible ; case « courriel du lundi » juste après un aller-retour ; dates de clôture affichées en UTC (plus de veille
  outre-mer), heure retirée du calendrier ; territoires d'outre-mer dans le formulaire d'appel ; corbeille des
  notifications qui supprime en base ; l'administrateur qui publie un brouillon depuis la modification le valide ;
  échappement CSV complet ; derniers liens passés par `lienSur` ; lecture de profil périmée ignorée ; plus aucun emoji.
- Règles Firestore : vue sur un appel publié et visible seulement ; favori lié au compte ; candidature sur un appel
  visible (suivi externe envoyé d'emblée sur une fiche importée clôturée) ; bloc `scrapeMetadata` refusé au financeur.
- Courriel du lundi et chaîne : thématique tirée des secteurs réservée aux appels saisis à la main ; bilan de
  l'administrateur sur sept jours ; pas de courriel vide lors d'une relance dans la journée ; filtre des liens linéaire et
  limité aux extensions connues ; compte à l'adresse illisible noté au journal ; tri qui ne publie ni n'archive un appel
  de financeur et compte la clôture en jours ; « 7.6 millions » lu 7,6 millions ; ancien contrôle effacé à la fusion ;
  échec retiré de `.errors.json` à la réussite ; fichiers coupés (accent compris) signalés sans arrêter la veille.
- Chiffres au 2026-11-25 : 254 tests de l'application, 61 tests de règles (57 Firestore, 4 Storage), 297 tests Python ;
  lint, types, mise en forme, ruff, mypy et spec valides. Choix à confirmer : `docs/A_VALIDER.md`, questions 44 à 53.

### Modifié et corrigé (2026-11-24 et 25, plan niveau A, changement `niveau-a`)
- Sécurité (24/11) : courriel du lundi envoyé à l'adresse de connexion vérifiée ; un compte ne modifie que ses champs de
  parcours et naît en essai ; un appel saisi par un financeur n'est visible qu'après validation de l'administrateur ;
  formulaire de contact borné, liens `javascript:` et `data:` refusés, messagerie limitée au champ « lu » ; sept
  dépendances inutilisées retirées (vulnérabilités de production : 20 dont 2 critiques, puis 13 dont aucune critique).
- Chaîne du lundi (24/11) : courriels en tête de `veille.cmd`, heure par étape ; textes en échec essayés trois fois au plus ;
  journal des coûts à chemin fixe ; chaîne des PDF qui rend ses échecs ; import qui préserve compteurs et corrections,
  montants en millions ; nouveaux scripts d'écriture à blanc par défaut, plusieurs anciens écrivent encore sans
  option (liste dans `scraping/README.md`, détail : `scraping/CHANGELOG.md`).
- Application (25/11) : connexion qui attend le profil puis mène au tableau de bord du rôle ; « Se souvenir de moi »
  réel ; fiche hors de la recherche introuvable par son adresse directe ; compteur de vues ; favori enregistré ; clôture
  en jours du calendrier (outre-mer compris) ; thématique des appels de financeur ; bouton « Clôturer » et avis du
  financeur ; régions d'outre-mer et case « courriel du lundi » dans Mon profil ; saisie d'un appel contrôlée ; exports
  CSV échappés ; erreurs de lecture avec « Réessayer » ; bandeaux au lieu des fenêtres d'alerte ; page 404 ; menu sur
  téléphone ; clavier et fenêtre modale accessibles ; Stripe chargé au paiement seulement, pages chargées à la demande ;
  écran Abonnement « Paiement bientôt disponible ». Retirés : `/admin/paiements` et `/admin/parametres` (gabarits vides).
- Outillage (25/11) : `pyproject.toml` (pytest, ruff, mypy), `requirements-dev.txt`, Prettier et commandes `typecheck`,
  `format:check` ; mise en forme seule dans `58f627e` ; test de la reprise sur erreur de l'API ; documentation mise à
  jour (README, `app/README.md`, `scraping/README.md` : tâches planifiées, conventions des scripts, tests).
- Non fait : 1.5 (mises à niveau majeures de `firebase` et `react-router-dom`). Commits locaux, non poussés ; règles
  Firestore (vues, favoris, appels de financeurs) et hébergement à mettre en ligne après accord.

### Corrigé (2026-11-22, chaîne du lundi)
- Neuf défauts de la chaîne automatique du lundi corrigés : courriels avant le modèle local, extraction bornée, tri qui
  ne republie plus une fiche archivée, import qui ne réécrit plus une fiche validée, courriel sans doublon ni oubli,
  bilan administrateur isolé, désabonnement réel, doublons plus prudents, journal au fil de l'eau. Détail :
  `scraping/CHANGELOG.md`, changement `corrections-chaine-du-lundi`. Aucun déploiement de l'application nécessaire.

### Modifié (2026-11-21, veille par le modèle local)
- La veille du lundi n'appelle plus l'API payante : extraction, contrôle et qualification par le modèle local, reportés
  sur batterie (changement `veille-modele-local`, détail dans `scraping/CHANGELOG.md`). Première preuve attendue : le
  journal de la veille du lundi 23 novembre.

### Mis en ligne (2026-11-21, sur l'accord de Monsieur DUCOUT)
- https://aapi-11bc3.web.app sert `assets/index-DaDo9GnV.js` : corrections du changement `corrections-relecture`, tests
  des pages, étiquettes des champs, retour avec filtres après la connexion. Règles Firestore bornées publiées (« released
  rules firestore.rules »). Contrôle : lecture sans compte de trois appels publiés réussie, lecture d'un brouillon refusée
  (403). Règle « modèle local d'abord » commitée dans `CLAUDE.md`.

### Corrigé (2026-11-20 et 21, changement `corrections-relecture`)
Relecture de toute l'application par six relecteurs, puis double vérification de chaque signalement : 21 défauts
confirmés, 8 écartés. Chaque correction a eu un test en échec avant, ou a été reproduite sur les émulateurs. En ligne le
2026-11-21.
- Mon profil n'efface plus les textes réutilisables ; la fenêtre « Préciser mon profil » n'efface plus le site, la
  présentation ni les objets déjà saisis.
- La page des candidatures d'un appel n'est plus vide pour le financeur : sa requête était refusée par les règles.
- L'administrateur ouvre « Modifier » sur une fiche (il était renvoyé sur `/admin`). Une date de clôture vide donne une
  échéance nulle, au lieu de l'erreur « Invalid time value ».
- Plus de candidature sur un appel clos : le bouton disparaît et le formulaire affiche « Cet appel est clôturé ».
- L'écran « Cette page a rencontré une erreur » disparaît au changement de page.
- La validation groupée de `/admin/aaps` ne republie plus les fiches rejetées, archivées ou clôturées ; elle annonce le
  nombre de fiches ignorées, et « Annuler » sur le motif arrête le rejet groupé.
- Règles Firestore bornées (43 tests) :
  - le financeur n'écrit que l'évaluation d'une candidature ;
  - une candidature naît en brouillon ou envoyée, sans évaluation, adressée au financeur de son appel ;
  - l'auteur d'un appel ne touche ni au verdict de relecture ni à la source, et ne republie pas un appel archivé ou clos.
- Défauts mineurs :
  - le détail d'une candidature suivie hors de l'application ne dit plus que le financeur a reçu le dossier ;
  - une pièce non déposée s'affiche sans lien ;
  - « Retour à la recherche » garde les filtres ;
  - le calendrier ne montre que les fiches visibles, et aucun appel clos n'y est classé urgent ;
  - l'appel qui clôt aujourd'hui reste la prochaine échéance du financeur ;
  - la suppression du compte ne dépend plus de l'horloge du poste ;
  - « Modifier » est proposé sur un appel publié dans « Mes appels ».
- Questions nées de la relecture : 35 à 41 de `docs/A_VALIDER.md`.

### Corrigé (2026-11-20, lien de recherche partagé)
- Connexion : retour sur la page demandée avec ses filtres. Un lien de recherche partagé (`/aap/search?q=…`) ouvert
  sans compte revenait, après la connexion, sur la recherche sans filtres. Test en échec avant la correction
  (`auth.test.tsx`), rejoué sur les émulateurs (« 3 appels à projets » pour `q=handicap`). Pas en ligne.

### Corrigé (2026-11-20, accessibilité)
- Champs de formulaire (`Input`, `Select`, `Textarea`) : l'étiquette est reliée à son champ. Un lecteur d'écran annonce
  le nom du champ et un clic sur l'étiquette y place le curseur, ce qui n'était le cas sur aucun formulaire. 4 tests
  (`champs.test.tsx`), vérifié dans le navigateur sur la page Contact. Inscription testée (`auth.test.tsx`, 4 tests) :
  rôle venu du lien de l'accueil, mots de passe différents ou trop courts. Pas en ligne.

### Tests (2026-11-20)
- Pages publiques et légales (`app/src/pages/public/public.test.tsx`, 12 tests) : titre affiché, aucun lien interne vers
  une route absente de `App.tsx` ; menus des trois rôles contrôlés de même (`menus.test.ts`). Lecture des routes dans
  `app/src/test/routes.ts`. Toutes les adresses écrites dans le code (environ 175 : liens, redirections, menus, liste
  de démarrage) confrontées aux routes (`app/src/test/liens.test.ts`) : aucune morte.

### Modifié (2026-11-20, simplification)
- Recherche `/aap/search` : la liste affichée est calculée à chaque changement de filtres (`resultatsRecherche`,
  `utils/recherche.ts`, 3 tests) au lieu d'être recopiée dans un état par un effet, qui laissait un rendu avec l'ancienne
  liste. Même résultat vérifié sur les émulateurs, avant et après, sur quatre recherches. Pas en ligne.

### Mis en ligne (2026-11-20, 20 h 20, sur l'accord de Monsieur DUCOUT)
- https://aapi-11bc3.web.app sert `assets/index-BHWkCLGZ.js` : textes réutilisables, recommandations plus strictes,
  suppression du compte. Règles Firestore publiées (« released rules firestore.rules ») : suppression du compte et
  champs figés. Contrôle : lecture sans compte de trois appels publiés réussie, lecture d'un brouillon refusée (403).
- Procédure (`docs/MISE_EN_LIGNE.md`) : contournement d'une connexion IPv6 en panne, qui fait échouer `firebase deploy`
  par « Timed out ».

### Sécurité (2026-11-20)
- Règles Firestore : un compte ne peut plus transférer à un autre compte un appel, une candidature ou un message par une
  mise à jour (fonction `figes`), 41 tests de règles verts. En ligne le 2026-11-20.

### Ajouté (2026-11-19, question 25)
- Suppression du compte en libre-service (changement `suppression-compte`) : bouton dans Mon profil (connexion récente
  exigée), profil, recherches, favoris, notifications, candidatures aux appels importés et compte effacés ; candidatures
  reçues par un financeur inscrit gardées avec « compte-supprime » ; règles Firestore des candidatures adaptées (38
  tests) ; `scripts/anonymiser_journal.py` pour le journal. Joué sur les émulateurs. Règles et hébergement à mettre en
  ligne sur accord.

### Ajouté (2026-11-19, question 23 (b))
- Textes réutilisables (changement `textes-reutilisables`) : présentation de la structure, références, moyens humains et
  matériels enregistrés dans Mon profil, ajoutés d'un clic au résumé d'une candidature ; sans stockage de fichiers.
  Joué sur les émulateurs. Pas en ligne.

### Modifié (2026-11-19, question 29 (a))
- Recommandations plus strictes : pas de point « votre statut » pour un appel ouvert à toute structure ou aux équipes de
  recherche ; un appel national n'est plus recommandé sur le seul champ ; un appel Horizon Europe n'est recommandé qu'à
  une structure de recherche. Tirage : au mieux 12 pertinentes sur 20 (environ 4 avant) ; la suite passe par une
  requalification des fiches par le modèle local. Pas en ligne.

### Ajouté (2026-11-18, décision de Monsieur DUCOUT « tu dois me proposer uniquement les fiches où il y a un doute »)
- Tri automatique de la file « à valider » (changement `tri-automatique-file`, `scripts/trier_file.py`) : doublons
  rejetés après sauvegarde, fiches contrôlées sans doute publiées, fiches douteuses laissées avec leur motif (visible
  dans `/admin/aaps`). Premier passage : 23 rejetées, 83 publiées, 61 restent (au lieu de 167) ; 450 fiches visibles.
  Lancé ensuite par la veille du lundi après l'import. Doublons : nouvelle règle « même financeur, même édition, une
  date manquante » (cas Béatrice Denys).
- Mis en ligne le 2026-11-18 (« OUI après ») : hébergement, version `index-DhLlUBUZ.js` (FAQ, réglage Firestore,
  retrait de la conversion d'avril).

### Modifié (2026-11-18)
- Recherches sauvegardées : conversion des recherches d'avril retirée de l'application et du courriel (lecture de la
  vraie base le 2026-11-18 : aucune recherche sauvegardée ; la page qui produisait l'ancien format n'existe plus).
- FAQ : la réponse sur les alertes décrit le courriel du lundi (plus de choix de fréquence ni d'alerte dans
  l'application) ; plus de promesse d'échange avec un financeur (messagerie retirée). Vérifié à l'écran, pas en ligne.
- `scraping/exactitude.py --rapport` garde le texte écrit à la main après un repère (il l'effaçait).
- Question 33 : lecture des PDF par la veille du lundi, environ 1 euro la première fois, au-delà du seuil de 4,50 euros.
- Firestore initialisé avec `ignoreUndefinedProperties` : un champ vide est omis au lieu de faire échouer l'écriture
  (cause des pannes du 13 et du 16 novembre) ; l'aide `sansIndefinis` est retirée. Rejoué sur les émulateurs (publication
  d'un appel avec des champs vides). Pas en ligne.

### Nettoyé (2026-11-17, /simplify sur le code de la séance, quatre relectures : réutilisation, simplification, efficacité, niveau)
- `scraping/alertes.py` : règle « fiches nouvelles et visibles » et tri par clôture écrits une fois (`_nouvelles_visibles`,
  `_par_cloture`), lecture des recherches d'avril réunie (`depuis_ancienne_recherche`), branche morte et paramètre
  inutilisé retirés ; `scripts/exporter_fiches_visibles.py` réutilise `alertes.visible` ; `scraping/exactitude.py`
  réutilise `champ.DANS_LE_CHAMP` et compte plus simplement ; `veille.cmd` et `veille_payante.lancer` : `PYTHONUTF8=1`
  pour toute la chaîne.
- Application : lectures de l'export lancées ensemble, date du fichier par `date-fns`, paramètre `nom` inutile retiré de
  `rechercheAEnregistrer`, vérification redondante retirée de `filtrerAppels`, état de l'export de Mon profil réduit.
  Comportement inchangé : 117 tests, pytest 173, rapport d'exactitude et export identiques avant et après. Rien de mis
  en ligne.

### Mis en ligne (2026-11-16, après accord « Oui, mets en ligne »)
- Hébergement et règles du stockage (`firebase deploy --only hosting,storage --project aapi-11bc3`, version
  `index-BB_FScPX.js`) : alertes des recherches sauvegardées, téléchargement des données, publication d'un appel par un
  financeur, premier clic sur « Candidater », règles du stockage durcies. Avant : relecture à plusieurs agents des
  modifications du jour, 11 constats confirmés et corrigés (changement `corrections-relecture-16-novembre` : montants
  illisibles qui arrêtaient le courriel du lundi, candidat en erreur isolé, recherches d'avril vides, double clic,
  doublons de recherches, messages, liens retirés des noms). Règles Firestore corrigées et testées, déployées le même
  jour sur accord (« Oui, déploie les règles », question 31).

### Corrigé (2026-11-16, semaine 3, parcours candidat joué en entier)
- Premier clic sur « Candidater à cet AAP » d'un compte neuf (changement `premier-clic-candidater`) : le candidat était
  renvoyé au tableau de bord (passage par `/admin`), le profil relu après la coche de la liste « Démarrer » ayant perdu
  son rôle ; la relecture complète désormais le profil connu (`app/src/contexts/profil.ts`). La page de détail d'une
  candidature ne promet plus d'alerte automatique. Parcours complet joué sur les émulateurs avec un compte neuf, sans
  erreur. `npm test` 115 verts. Mise en ligne sur accord.
- Cloche « Alertes » de la barre du haut retirée (page toujours vide tant que les fonctions serveur ne sont pas
  déployées), comme l'entrée du menu le 2026-11-13.

### Corrigé (2026-11-16, semaine 4)
- Publication d'un appel par un financeur (changement `publication-appel-financeur`) : « Publier l'AAP » échouait
  toujours (champs facultatifs vides écrits à `undefined`, refusés par Firestore) ; les champs vides sont désormais
  omis à la création et supprimés à la modification (`app/src/utils/firestore.ts`). Démonstration financeur jouée
  9 étapes sur 9 sur les émulateurs. `npm test` 113 verts. Mise en ligne sur accord.

### Mesuré (2026-11-16, semaine 4)
- Exactitude des fiches du pilote (changement `mesure-exactitude-30-fiches`, `scraping/exactitude.py`) : 30 fiches tirées
  (graine fixe), comparées à leur texte source : 110 champs justes sur 120 (91,7 %), aucune date inventée, seuil du pilote
  atteint ; financeur juste dans 24 fiches sur 30, les 6 écarts sont des relais (Lyonbiopôle, Gérontopôle Sud). Rapport
  `scraping/EXACTITUDE.md` ; dix fiches à relire par Monsieur DUCOUT.

### Sécurité (2026-11-16)
- Règles du stockage (changement `regles-stockage-durcies`) : documents des appels en lecture seule depuis
  l'application (tout compte en essai pouvait écrire, tout compte connecté supprimer) ; ancien dossier
  `uploads/application-documents` fermé ; pièces de candidature à leur seul auteur, désormais testées. Quatre tests sur
  l'émulateur du stockage, `npm run test:rules` lance Firestore et Storage (34 verts). Déploiement sur accord.

### Ajouté (2026-11-16, semaine 4 du plan)
- Droits RGPD : « Télécharger mes données » sur `/profil` (changement `export-donnees-personnelles`) produit un fichier
  JSON des données que le compte lit (compte de connexion, profil, candidatures, recherches, favoris, notifications,
  messages, paiements, appels d'un financeur), dates en ISO 8601, partie illisible notée « nonLue » ; journal des
  actions, retours de test et messages du formulaire de contact restent sur demande au DPO ; phrase ajoutée à la page
  Confidentialité. Aucune règle modifiée. `npm test` 111 verts ; joué sur les émulateurs. Suppression du compte en
  libre-service : question 25. Mise en ligne sur accord.

### Ajouté (2026-11-16, semaine 3 du plan)
- Alertes des recherches sauvegardées (changement `alertes-recherches-sauvegardees`) : bouton « Enregistrer cette
  recherche » sur `/aap/search` (candidat connecté, au moins un filtre) ; la recherche garde l'adresse de la page, donc
  « Lancer » rouvre les mêmes résultats ; page `/recherches-sauvegardees` réécrite (étiquettes, Lancer, « Alerte chaque
  lundi » active ou arrêtée, suppression), l'ancienne fenêtre de création (secteurs et régions d'avril que la recherche
  ne lisait pas) retirée, une recherche d'avril affiche ses critères non repris ; le courriel du lundi contient une
  section par recherche dont l'alerte est active. Filtrage commun `filtrerAppels` (`app/src/utils/recherche.ts`) et sa
  copie Python (`scraping/alertes.py`, `correspond`), rejoués sur les mêmes 17 cas
  (`app/src/utils/cas_filtres_recherche.json`). `npm test` 108 verts, pytest 163 verts ; joué sur les émulateurs.
  Mise en ligne sur accord.

### Corrigé (2026-11-13, nuit, semaine 3 du plan)
- Parcours candidat sans impasse (changement `parcours-candidat-sans-impasse`) : une candidature part même si le
  stockage refuse la pièce (pièce notée « non déposée ») ; Messagerie et Alertes retirées du menu tant que rien ne les
  alimente ; une recherche sauvegardée avec le seul nom s'enregistre, et une erreur s'affiche si l'écriture échoue.
  84 tests verts ; joué sur les émulateurs. Mise en ligne sur accord.

### Ajouté (2026-11-13, semaine 2 du plan)
- Recommandations depuis le profil (changement `recommandations-profil`) : `app/src/utils/recommandations.ts` compare
  chaque appel ouvert et contrôlé à la région, au statut, au type d'établissement, aux projets et au champ du candidat,
  écarte ce qui contredit le profil, et donne pour chaque appel ses raisons et ses réserves ; page `/recommandations`
  réécrite (fin du score en pourcentage, du budget inventé et de « Infinity jours »). Joué sur les émulateurs : 14 appels
  pour un EHPAD associatif d'Île-de-France, contre 42 avant les règles de domaine. Semis des émulateurs corrigé
  (`territoriesEligible`). Mise en ligne sur accord.

### Mis en ligne (2026-11-13, soir, « Oui, les trois »)
- 43 doublons rejetés en base après sauvegarde (`scripts/sauvegardes/doublons_2026-11-13_1744.json`) : 363 appels
  publiés, 109 fiches dans la file « à valider ».
- Hébergement redéployé : pages légales selon ses décisions (date de mise à jour au 13 novembre), appels clos masqués
  par défaut ; version servie vérifiée.
- Veille du lundi lancée sans fenêtre (`scraping/veille_cachee.vbs`, action de la tâche planifiée remplacée) ;
  prochain passage le lundi 16 novembre à 8 h.

### Corrigé (2026-11-13, fin d'après-midi)
- Faux doublons (changement `doublons-appels-distincts`, « Oui, corrige-les ») : la règle approximative du rapport ne
  rapproche plus deux régions différentes, deux pages d'un même site, ni deux objets chiffrés différents. Rapport :
  39 groupes, 43 fiches à rejeter (28 dans la file, 15 publiées) contre 63 ; les 22 fiches encore rapprochées par cette
  règle relues sur leurs pages, toutes le même appel. Rejet en base (`scripts/rejeter_doublons.py --reel`) en attente
  de l'accord de Monsieur DUCOUT.

### Modifié (2026-11-13)
- Recherche : appels clos masqués par défaut, option « Tous, clôturés compris » (changement `appels-clos-masques`,
  semaine 1 du plan) ; joué sur les émulateurs (8 appels par défaut, 10 avec les clos, 2 clos). Mise en ligne sur accord.
- Pages légales selon ses décisions (changement `mentions-legales-decisions`) : plus aucune mention « À VALIDER » ;
  tarifs provisoires sans paiement ouvert pendant le test ; aucun outil de mesure d'audience ; emplacement vérifié écrit
  (base dans l'Union européenne, comptes de connexion et fichiers déposés aux États-Unis). Tests, lint et compilation
  verts ; mise en ligne sur son accord.

### Corrigé (2026-11-13, questions 3 ter et 7 de `docs/A_VALIDER.md`, « Oui, les deux »)
- Rapport des doublons : deux appels d'axes, de lots ou de volets de numéros différents ne sont plus rapprochés
  (changement `doublons-numero-axe`, `scripts/doublons.py`) ; l'« Axe 3 » du Pas-de-Calais n'est plus proposé au rejet.
  `docs/DOUBLONS.md` régénéré en lecture seule : 48 groupes, 63 fiches proposées au rejet (30 dans la file « à valider »,
  33 publiées).
- Ancien test en échec `test_six_orthographes_un_financeur_nom_extrait_conserve` : nom vraiment inconnu du registre.
  Suites vertes : `scripts/tests` 40, `scraping/tests` 150.
- Réponses du 2026-11-13 aux questions ouvertes reportées dans `docs/A_VALIDER.md`.

### Modifié (2026-10-23, décisions de Monsieur DUCOUT après la relecture du journal des décisions)
- Pièces jointes retirées du site en ligne : `documents/**` exclu de l'hébergement (`app/firebase.json`, changement
  `pieces-jointes-hors-ligne`) ; la fiche renvoyait déjà au document d'origine ; effet au prochain déploiement.
- ANAP gardée en rubrique confirmée (décision tracée au registre).
- Commandes payantes lancées avec `--plafond` = cumul + devis accepté (CLAUDE.md, `scraping/README.md`).
- Feuille de route : section « Chantiers programmés » (pièces jointes, pages à un seul appel).

### Ajouté (2026-10-23)
- Version claude.ai du skill `show-me-your-work`, nommée `show-me-your-work-web` (claude.ai refuse le mot « claude » dans
  un nom de skill) : `outils/show-me-your-work-web/` et son ZIP à importer (demande de Monsieur DUCOUT) : journal des décisions audité contre la conversation, relecture par un autre
  modèle préparée sous forme de bloc à coller dans une nouvelle conversation ; script et modèle repris sans modification.
- Skill `show-me-your-work` (`.claude/skills/show-me-your-work/`, demande de Monsieur DUCOUT) : journal des décisions
  (une ligne par décision : quoi, pourquoi, preuve, résultat), audité contre l'historique de la session puis relu par un
  autre modèle Claude. Copié depuis github.com/lifeofladi/pstack en version figée (commit 6f50d7f, licence MIT), lu avant
  copie (aucune commande réseau), traduit et adapté à Claude Code ; journaux locaux dans `.audit/`, ignoré par Git.
  Commande : `/show-me-your-work`.

### Modifié
- Mise en ligne (2026-10-22, par Monsieur DUCOUT) : application publiée sur https://aapi-11bc3.web.app (Firebase
  Hosting), règles Firestore (dont `statistiquesPubliques`, `retours`) et Storage déployées ; 121 pièces jointes publiques
  des appels servies avec le site.
- Pages légales (2026-10-22) : éditeur complété par Monsieur DUCOUT (siège 7 rue Montespan 91000 Évry-Courcouronnes,
  SIREN 102 024 460, SIRET du siège, capital 1 000 euros, contact@arcadiaco.fr) ; siège, SIREN et SIRET contrôlés dans
  l'annuaire public des entreprises, capital non contrôlé (absent de l'annuaire) ; hébergeur Firebase Hosting (Google Cloud EMEA Limited) et région Firestore eur3 (Belgique et Pays-Bas)
  à la place de Netlify et des mentions à valider (le 2026-10-23 : la région eur3 ne vaut que pour la base de données,
  emplacement des comptes et des fichiers remis « à valider »). Restent à valider : grille tarifaire et résiliation, clause relue par
  un conseil, durées de conservation, outil de mesure d'audience.

### Ajouté
- Jour 7 du plan MVP (2026-10-21, changement `mise-en-ligne-testeurs`) : formulaire « Donner mon avis » (`/retour`,
  collection `retours`, règle Firestore création par l'auteur et lecture administrateur, entrée Support du menu qui
  transmet la page d'où l'on vient), section « Retours des testeurs » en tête de `/admin/testeurs` (et clé manquante
  de la liste des comptes corrigée), `docs/MISE_EN_LIGNE.md` (Firebase Hosting, vérifications, commandes pour
  Monsieur DUCOUT, invitation des trois premiers testeurs). Lint, build, 71 tests Vitest, 28 tests de règles ;
  scénarios joués sur les émulateurs. Reste à Monsieur DUCOUT : champs d'entreprise de `editeur.ts`, déploiement.
- Jour 6 du plan MVP (2026-10-21, changement `financeur-vendable`) : page publique `/financeurs` (bénéfices tenus,
  chiffres réels du document `statistiquesPubliques/accueil` écrit par `scripts/publier_chiffres.py` à la fin de la
  veille, tarif lu dans `config/stripe.ts`), tableau de bord financeur réel (appels, candidatures par statut, vues,
  dernières candidatures, prochaine échéance), page `/candidatures-recues` en colonnes, entrée de menu, liens cassés
  corrigés, nombre de candidatures compté dans « Mes appels », statut « présélectionnée » ajouté au type, accueil sans
  promesses non tenues et sans montants recopiés ; `scripts/semer_emulateurs.py` sème trois appels et quatre
  candidatures pour le financeur de test ; `docs/DEMO_FINANCEUR.md`. Lint, build, 68 tests Vitest, 26 tests de règles.
  Règle Firestore `statistiquesPubliques` (lecture publique) à déployer sur accord.
- Suivi des appels externes (2026-10-21, changement `suivi-couts-externes`, demande de Monsieur DUCOUT) :
  `scripts/publier_couts.py` recopie le journal `scraping/logs/extraction_costs.jsonl` dans la collection `coutsIa`
  (une ligne par appel au modèle, sans doublon, appelé par `veille.cmd`), page `/admin/couts-ia` « Appels externes »
  (cumul total et du mois face au plafond de 5 euros, coût par étape, par modèle, par semaine, coût par appel
  qualifié, derniers appels filtrables), entrée de menu et bouton du tableau de bord ; `utils/couts.ts` testé.
  Jour 5 joué sur les émulateurs : lecture du dossier de test réussie pour 0,0009 euro ; la fonction serveur écrit
  désormais ses lignes de coût dans la même forme (API modulaire `firebase-admin/firestore`, qui corrige l'erreur
  INTERNAL de l'émulateur).
- `scraping/configurer_courriel.cmd` (2026-10-21) : assistant de configuration de la boîte d'envoi Zoho. Règles
  Firestore `journal` et `messagesContact` déployées le 2026-10-21 sur accord.
- Jour 4 du plan MVP (2026-10-21, changement `suivi-testeurs`) : journal des actions écrit par l'application
  (connexion, recherche et ses filtres, fiche ouverte, recherche sauvegardée, candidature envoyée, appel publié ;
  dédoublonnage de cinq secondes, administrateur exclu), page `/admin/testeurs` (résumé par compte, dernières actions,
  chiffres de la semaine), entrée de menu et bouton du tableau de bord, règle Firestore `journal` (création par le
  compte lui-même, lecture par l'administrateur) testée ; déploiement de la règle après accord. 61 tests Vitest, 25
  tests de règles.
- Jour 3 du plan MVP (2026-10-20 soir, changement `alertes-courriel`) : `scraping/courriel.py` (envoi SMTP par la boîte
  Zoho d'ARCADIA, écriture à blanc dans `logs/courriels/`), `scraping/alertes.py` (bilan hebdomadaire de
  l'administrateur, appels de la semaine pour chaque candidat selon sa région et sa famille de structure), appel
  ajouté à `veille.cmd` ; 119 tests scraping ; boîte d'envoi à renseigner par Monsieur DUCOUT.
- Jour 2 du plan MVP (2026-10-20 soir, changement `qualification-appels`) : qualification des appels par le modèle
  (`scraping/qualifier_fiches.py`, choix fermés : destinataires, type d'appel, objets, date d'ouverture, pièces, champ),
  import (bloc `qualification`, `startDate`, pièces attendues, brouillon si hors champ, qualification manuelle protégée),
  filtres « À qui s'adresse l'appel » et « Type d'appel », fiche enrichie, fenêtre « Qualifier » en administration.
  Devis 303 fiches 0,087 euro accepté et lancé.
- Émulateurs Firebase (2026-10-20, « oui émulateurs », changement `emulateurs-parcours-connectes`) : mode
  `npm run dev:emulateurs` (port 3001, `.env.emulateurs` sans secret, projet `demo-aap`), `app/emulateurs_dev.cmd`,
  `scripts/semer_emulateurs.py` (trois comptes de test, 85 appels), option `--projet` de l'import ; le parcours
  candidat complet a été joué par la session (candidature avec pièce déposée). Garde-fou d'affichage sur toutes les
  pages (plus d'écran blanc), garde d'abonnement durcie, page des offres pour un administrateur.
- Jour 1 du plan MVP (2026-10-20, changement `parcours-candidat-jour-1`) : fiche d'appel en trois cases (montant,
  dates, territoire en clair) avec « À qui s'adresse cet appel » ; tableau de bord candidat réel (appels de sa région
  ou nationaux, échéances sous 30 jours, candidatures, recherches) ; page de détail d'une candidature
  (`/candidature/:id`) ; « Mes candidatures » en cinq colonnes par étape. 51 tests Vitest.

### Modifié
- Firebase (2026-10-20 soir, accord de Monsieur DUCOUT) : règles Storage déployées (dossier des pièces de candidature
  `uploads/applications/<compte>/`) ; compte ducout@hotmail.fr passé administrateur (`scripts/creer_admin.py`) ;
  document utilisateur orphelin supprimé après sauvegarde (`scripts/sauvegardes/users_orphelin_rBf4lsNS_2026-10-20.json`).

### Corrigé
- Administration (2026-10-20 soir, retour de Monsieur DUCOUT pendant le tri) : la liste des financeurs ne propose
  que ceux des fiches déjà filtrées, avec leur nombre.
- Financeurs (2026-10-20 soir, second retour) : familles d'organismes hors registre fusionnées (Bpifrance, DREETS,
  DRAAF, FSE+, État, ministères, préfectures, villes, régions, départements, délégations de la Fondation de France),
  nom de l'émetteur quand le nom extrait est générique ; ré-import : 146 -> 112 financeurs sur les fiches à contrôler.
- Application (2026-10-20 soir, premier parcours du jour 1 par Monsieur DUCOUT) : mentions « contrôlée par le modèle »
  réservées à l'administrateur, le candidat voit « Mise à jour le » ; « À qui s'adresse cet appel » lit les familles de
  structures dans les critères quand la fiche n'a pas de types structurés ; formulaire de candidature réduit à trois
  étapes (projet, montant, pièces avec le dossier de l'appel) ; règle Storage ajoutée pour le dossier des pièces de
  candidature (`uploads/applications/<compte>/`), déploiement après accord. 52 tests.
### Corrigé
- Application (2026-10-20, second parcours de Monsieur DUCOUT) : « Mes candidatures » restait vide après l'envoi (la
  requête triée par `submittedAt` exigeait un index composite absent) : tri en mémoire, erreur affichée, bandeau de
  confirmation « Candidature envoyée à <financeur> » ; l'étape Documents bloque l'envoi quand l'appel exige des pièces ;
  le raccourci du bureau ouvre l'accueil ; la recherche et les fiches demandent un compte (décision du jour, remplace la
  consultation sans compte du 2026-10-13 : liens « Voir les appels » retirés, carte « J'administre la plateforme » à la
  place de la consultation libre, FAQ et CGU mises à jour) ; « Candidat » remplace « Porteur de projet » dans les
  écrans ; Déconnexion aussi sous Paramètres ; publics accueillis facultatifs ; la recherche d'un candidat part de la
  région de son profil ; administration : filtre par financeur, cases à cocher, validation ou rejet en masse.
- Veille (2026-10-20, 13 h, accord de Monsieur DUCOUT) : 129 textes nouveaux extraits par Haiku (54 fiches, 0,084 euro), 17 contrôlées (0,009 euro), import 43 créées ; cumul Haiku 2,107 euros.
- Données (2026-10-20, accord de Monsieur DUCOUT) : 34 fiches publiées sans contrôle repassées en brouillon
  (sauvegarde `depublication_2026-10-20_1101.json`) ; ré-import appliquant la fusion des financeurs (546 mises à jour,
  69 noms distincts).

### Ajouté
- Application, retours de Monsieur DUCOUT du 2026-10-20 (après-midi) : gabarit commun à toutes les pages (en-tête
  public avec logo vers l'accueil et bouton Retour, barre latérale repliable par rôle façon helloDarwin, barre haute,
  pied de page avec liens réels, remontée en haut à chaque page ; changement `navigation-et-pages-publiques`), accueil
  avec choix du profil en trois cartes, pages Fonctionnalités, Tarifs, FAQ, À propos, Contact (collection
  `messagesContact`, règle écrite, non déployée) ; administration : compteurs candidats / financeurs / abonnements /
  appels publiés, carte « Fiches à contrôler », boutons « Valider et publier », « Rejeter », « Modifier » (changement
  `administration-controle`) ; recherche publique limitée aux fiches contrôlées, filtres Source et Relecture retirés ;
  import : une fiche sans validation entre en brouillon ; `scripts/depublier_non_controlees.py` (essai à blanc : 34
  fiches) ; rattachement des financeurs étendu (cofinanceur, parenthèse, « Département du X » : 86 -> 69 noms distincts
  à l'essai à blanc de l'import). 45 tests Vitest, 31 tests d'import, tests scraping verts.
- Application, transposition du parcours helloDarwin (2026-10-20, points 1 à 3 validés par Monsieur DUCOUT) :
  parcours d'intégration à trois écrans après l'inscription (accueil avec CGU et choix du rôle pour un compte
  Google, structure, détails du secteur santé, offres à trois colonnes ; changement `parcours-integration`), liste de
  démarrage « Démarrer (n/4) » sur les tableaux de bord avec fenêtre « Préciser mon profil » (changement
  `liste-demarrage`), recherche guidée : compteur avec montants annoncés, étiquettes des filtres actifs, statut à
  quatre valeurs, filtres dans l'adresse de la page et « Copier le lien », « Initialiser à mon profil », onglet
  « Consultées », appels nationaux inclus dans un territoire (changement `recherche-guidee`). Profil porteur enrichi
  (forme juridique du secteur, type d'établissement FINESS, taille, budget, publics, objets de projet, année
  d'ouverture, rayon d'action). 39 tests Vitest, lint et build verts ; vérification par Monsieur DUCOUT en attente.
- Application : page « Mon profil » (`/profil`, compte et formulaire de profil pré-rempli) et modification d'un appel
  par son auteur (`/aap/:id/edit`), changement `profil-et-edition-aap` (2026-10-20) ; conversions appel / profil ->
  formulaire testées par Vitest (18 tests).
- Lot 2, veille hebdomadaire automatique (2026-10-20) : tâche planifiée Windows le lundi à 8 h (`veille.cmd auto`,
  journal `scraping/logs/veille.log`), garde-fou « une page relue une fois par jour au plus ».
- Lot 2, rejeu de la collecte et veille (changement `rejeu-collecte-veille`, 2026-10-20) : `scraping/rejeu.py`
  (relecture des pages validées, liens nouveaux et disparus, marquage des fiches, `VEILLE.md`), `scraping/veille.cmd`,
  `scripts/perimer_fiches.py` (fiche absente de sa page depuis deux rejeux -> « à corriger », jamais un verdict humain),
  `derniereVueLe` d'après le rejeu et `absences` à l'import.
- Lot 2, dates de collecte (changement `fraicheur-dates-collecte`, instruction 10, 2026-10-19) : en-tête daté des textes
  collectés, `collecte_le` dans les fiches (2 047 fiches datées), `scrapeMetadata.collecteLe` et `derniereVueLe` à
  l'import (537 documents mis à jour). Correction au passage : un verdict humain atteint désormais un document existant
  (les six premiers verdicts de Monsieur DUCOUT, du 2026-10-19 à 16 h 15, sont dans la base).
- Nom affiché « AAP Santé » (2026-10-19, décision de Monsieur DUCOUT, nom provisoire) à la place de « AAP Platform » ;
  raccourci « AAP Sante » sur son bureau (`app/lancer_application.cmd` : serveur local puis navigateur sur la recherche) ;
  règles Firestore du dégel déployées sur `aapi-11bc3` après accord ; connexion Google activée par lui dans la console.
- Dégel de l'application complète (changement `degel-application-complete`, 2026-10-19, décision de Monsieur DUCOUT :
  « on le lance ») : routes d'avril rétablies (inscription, profil, abonnement, porteur, financeur, messagerie,
  notifications, calendrier, statistiques), lint et compilation sur tout le code (26 `any` typés, dates de clôture
  nulles gérées, `utils/dates.ts`), règles Firestore des modules rouvertes et testées (23 tests émulateur), pages
  légales rédigées (`src/pages/legal/`, onze champs d'entreprise à valider), `npm test` (12 tests Vitest et Testing
  Library). Fonctions serveur non déployées (Blaze en cours d'activation par Monsieur DUCOUT).
- V4, extraction par l'API (changement `extraction-api-v4`, 2026-10-19, décision de Monsieur DUCOUT : V3 locale figée
  sous l'étiquette `v3-local`, V4 avec `claude-haiku-5-5`, devis écrit avant tout appel) : `extraction_locale.py --moteur
  api` avec devis, plafond, reprise ; passage de 1 808 textes en 2 h 30 pour 1,33 euro (856 fiches, 951 refus), contrôle
  Haiku des 218 fiches ouvertes dans le champ (0,13 euro), import (54 créées, 483 mises à jour), décision du modèle (14
  fiches), 4 appels hors champ retirés, valeurs API reportées sur 183 fiches validées par le modèle (`scripts/reporter_valeurs_api.py`). Base au 2026-10-19, 13 h 20 : 623 documents, 289 publiées (257 validées par le modèle, 28 proposées, 8 à corriger ; moteur api 207, connecteurs 37, local 48), 44 archivées, 290 brouillons ; « 289 AAP disponibles » sur /aap/search.
- Mention de relecture sur les fiches (changement `mention-relecture-fiches`, 2026-10-19, instruction 11) : « Relue par
  Monsieur DUCOUT », « Contrôlée par le modèle » ou « Non relue : informations extraites automatiquement » dans la liste
  et la fiche, date « Informations extraites le ... » (`scrapeMetadata.extraitLe` écrit par l'import, posé au prochain
  ré-import), lien « Annonce officielle » en évidence, filtre « Relecture » (231 fiches relues ou contrôlées sur 270 le
  2026-10-19). Remplace le badge « À vérifier ».
- Contrôle des fiches par le modèle (changement `verification-assistee-haiku`, 2026-10-15, accord de Monsieur DUCOUT) :
  `scraping/verification.py` relit chaque fiche publiable à côté de sa page avec `claude-haiku-5-5` et donne un verdict
  par champ ; 283 fiches contrôlées pour 0,15 euro, 129 sans doute, 74 douteuses sur une date, un montant, le financeur,
  le titre ou le territoire, 80 sur la seule description ; l'outil de validation présente les fiches douteuses en
  premier avec la valeur lue sur la page ; l'import reporte le résumé dans `scrapeMetadata.verification` ; rapport
  `scraping/VERIFICATION.md`. Le même jour à midi, sur décision de Monsieur DUCOUT (« j'ai payé pour qu'il le fasse à ma
  place »), le contrôle vaut relecture : l'import écrit la décision du modèle dans `validation` (validée, rejetée et
  archivée, ou à corriger ; un verdict humain l'emporte), applique ses corrections de dates et de montants ;
  `scripts/appliquer_controle.py` fait de même pour les fiches déjà en base (essai à blanc : 231 validées, 39 rejetées,
  8 à corriger sur 278, exécution réelle à 12 h 31 sur son accord, sauvegarde `controle_2026-10-15_1231.json`) ; base :
  270 publiées dont 231 validées par le modèle, 39 archivées, 38 badges « à vérifier » contre 307 ; l'outil de validation
  ne présente plus que les 6 fiches restantes.
- Accès à l'administration (changement `acces-administration`, 2026-10-15, demande de Monsieur DUCOUT : « le lien
  /admin ne fonctionne pas ») : script `scripts/creer_admin.py` (compte Firebase Auth créé sans mot de passe ou
  retrouvé, profil `users` avec le rôle admin, essai à blanc, idempotent) et page `/reset-password` « Mot de passe
  oublié » (e-mail de réinitialisation Firebase), dont le lien existait sur la page de connexion mais menait à la 404.
  Constat : aucun compte admin n'existait, fournisseur Google désactivé.
- Suivi de la validation dans `/admin/aaps` (changement `acces-administration` 2.1, 2026-10-19, instruction 12) :
  compteurs cliquables et filtre par `validation.statut`, badge, relecteur, date et commentaire sur chaque fiche. Base
  au 2026-10-19 : proposée 54, à corriger 245, validée 231, rejetée 39 (569 documents).

### Modifié
- Question du champ dans la chaîne d'extraction (changement `filtre-champ-sante` 5.1, 2026-10-19) : les fiches
  nouvelles, extraites en local ou par l'API, portent leur champ (santé, médico-social, hors champ, incertain) dès
  leur production, consigne version 4 ; le classement rétroactif `champ.py --classer` ne sert plus qu'en rattrapage.
- Fin du passage global d'extraction locale (2026-10-15, 7 h 40 : 2 178 textes, 1 086 fiches, 1 070 pages refusées,
  22 échecs, 28,6 h, 0 euro) puis classement du champ des 1 086 fiches par `claude-haiku-5-5` sur l'accord de Monsieur
  DUCOUT (santé 312, médico-social 209, hors champ 513, incertain 52 ; 0,23 euro réel), ré-import (120 fiches créées,
  409 mises à jour) et retrait des 147 appels hors champ publiés (`scripts/migrer_champ.py`, sauvegarde). Base : 308
  fiches publiées (santé 172, médico-social 106, incertain 29), 261 brouillons dont 258 hors champ. Rapport du champ
  par source : `scraping/CHAMP.md`.
- Nettoyage de la base (changement `nettoyage-financeurs-territoires`, 2026-10-14 au soir, constat de Monsieur DUCOUT :
  « base sale », filtres incohérents) : l'import écrit la source réelle de chaque fiche (émetteur du registre, nom et
  fichier d'origine dans `scrapeMetadata`), un nom de financeur canonique (table `scraping/sources/financeurs.json`
  construite depuis le registre, nom lu par l'IA conservé) et un territoire déduit du texte puis de l'émetteur
  (`scraping/sources/departements.json`, 101 départements, outre-mer, anciennes régions, grandes villes), « france »
  réservé aux appels nationaux et « non-precise » sinon ; filtre Source ajouté à la recherche, filtre Financeur sur le
  nom canonique ; rapport des fiches publiées en double `scripts/doublons.py`. Essai à blanc : 149 financeurs
  distincts pour 390 fiches publiées (203 pour 420 dans la base le soir), 101 territoires « france » au lieu de 243,
  3 non précisés. Ré-import réel fait le 2026-10-14 à 23 h 15 sur son accord : 415 fiches publiées, 151 financeurs
  distincts contre 201, les 18 ARS à une entrée chacune, territoire « National » 108 contre 234, 3 « non précisé »,
  plus aucune source « extraction_locale » ; 5 groupes de fiches en double (10 fiches) listés par `scripts/doublons.py`,
  à trancher à la main. Les 10 fiches publiées classées hors
  champ ont été repassées en brouillon (`scripts/migrer_champ.py`, sauvegarde dans `scripts/sauvegardes/`), sur sa
  décision (« oui tu les retires »).
- Recherche des AAP (changement `filtres-recherche`, 2026-10-14 au soir) : filtres Territoire (libellés des identifiants
  réellement présents), Thématique (santé, médico-social, non classée, d'après le champ classé) et Financeur construits
  à partir des fiches chargées ; le filtre budget n'écarte plus les fiches sans montant connu. Import réel du soir :
  420 AAP publiés, dont les fiches sans date de clôture (décision de Monsieur DUCOUT).
- Filtre du champ santé et médico-social (changement `filtre-champ-sante`, instruction 26 du rapport de critique,
  2026-10-14 au soir) : chaque fiche reçoit un champ (`sante`, `medico-social`, `hors-champ`, `incertain`) par une
  question fermée au modèle (`scraping/champ.py`, définition décidée par Monsieur DUCOUT), l'import met les fiches
  hors champ en brouillon à corriger, le verdict « hors champ » de la validation quotidienne rejette la fiche, et les
  fiches sans date de clôture sont désormais publiées avec « Date de clôture non précisée » au lieu d'entrer en
  brouillon (décision de Monsieur DUCOUT). L'import ignore les fichiers de la comparaison des moteurs.
- Comparaison de deux moteurs sur 50 pages (changement `comparaison-moteurs-50-pages`, 2026-10-14) :
  `scraping/comparaison.py`, premier tirage de collectivités jugé et rapporté, second tirage chez les financeurs de
  la santé.
- Lot 0 d'assainissement (changement `lot-0-assainissement`, 2026-10-14, rapport de critique validé par Monsieur
  DUCOUT) : routage de l'application réduit au MVP de consultation (inscription fermée, modules gelés sans
  modification), `validation.statut` seule source de la fiabilité d'une fiche (étiquette `a-verifier` dérivée, `par`),
  liste blanche des champs de l'import, `deadline` nulle pour les fiches sans date (type `AAP` nullable, bloc
  `validation` dans le type), règles Firestore du MVP (actions admin, collections gelées en écriture interdite),
  verdicts des pages et des liens versionnés dans `scraping/sources/`, mesure d'un modèle API sur l'échantillon
  sous plafond. Verdicts migrés et règles déployées le 2026-10-14 après accord de Monsieur DUCOUT ; 141 échéances
  fictives passées à `null` par Monsieur DUCOUT le 2026-10-14 ; mesure API `claude-haiku-5-5` faite le 2026-10-14 après
  accord (45 textes lus par adresse, 19 justes et 1 fabriquée sur 20 comparées, seuil 20/2 manqué d'une fiche, coût
  réel 0,03 euro, `scraping/ECHANTILLON.md`).
- Organisation des données validées (changement `organisation-donnees-validees`, 2026-10-14, suite à
  `docs/AUDIT_DONNEES_2026-10-14.md`) : identifiant Firestore dérivé de l'adresse de l'appel (341 documents
  migrés), décisions humaines (`status`, `validation`) jamais réécrites par l'import, verdicts de
  `scraping/sources/verdicts_fiches.json` appliqués, fiches sans date en brouillon, adresse validée distincte
  de l'adresse d'origine dans le registre. Schéma des flux : `docs/FLUX_DONNEES.md`.

### Ajouté
- Lot 0 : configuration ESLint de l'application, tests des règles Firestore sur l'émulateur (`npm run test:rules`,
  JDK 21), cinq tests de l'audit sur un faux Firestore (`scripts/tests/`), `scripts/migrer_echeances.py`, options
  `--migrer-verdicts` et `--appliquer-pages --dry-run` de `validation.py`, moteur `api` de `echantillon.py`.
- Extraction locale globale (changement `extraction-locale-globale`, 2026-10-13 soir) : `scraping/extraction_locale.py`
  extrait avec `qwen3:8b` les pages des 242 rubriques validées (2 395 adresses web uniques), fiches marquées
  « à vérifier » ; l'import pose l'étiquette `a-verifier` et l'application affiche le badge « À vérifier ».
- Verdicts de Monsieur DUCOUT sur les 257 pages reportés au registre (`validation.py --appliquer-pages`, changement
  `recherche-page-aap-par-source`), 50 adresses corrigées et redécouvertes (`decouverte.py --garder-depart`) ; vague 1 des
  fondations terminée (365 / 664, 1 198 sources) ; famille PLIE ajoutée à l'inventaire.
- Registre : vague 1 poursuivie par la recherche web de la session (203 fondations, 100 sites inscrits), 1 123 sources,
  couverture 298 / 664 ; agrégateur Fimeco Walter Allinial ajouté (deux pages) ; veille URIOPSS PACA-Corse exploitée
  (10 financeurs ajoutés, 1 133 sources).
- Registre : 172 fondations de la vague 1 créées (1 022 sources), couverture mesurée 191 / 664 en tête de `REGISTRE_SOURCES.md` ;
  recherche des sites par l'API Tavily (clés du projet Scrapling, limite de plan atteinte après 191).
- Changement OpenSpec `registre-par-annuaires` (2026-10-13) : familles d'émetteurs adossées à des annuaires de référence avec taux de
  couverture ; première vague = 664 fondations reconnues d'utilité publique et d'entreprise à domaine santé-social, extraites du
  Registre national des fonds et fondations (`scraping/annuaires.py`, `scraping/sources/annuaires/`).
- Registre : source UDAF de l'Essonne ajoutée (848 sources) ; famille UDAF (96 sites listés par l'UNAF) à étudier.
- Outil de validation manuelle des pages et des liens dans le navigateur de Monsieur DUCOUT (changement OpenSpec
  `validation-manuelle-aap`, 2026-10-13, vérification 2.1 par Monsieur DUCOUT en attente) ; brouillon de changement
  `recherche-page-aap-par-source` (recherche web de la page des appels de chaque source). Règle « Preuve avant
  affirmation » ajoutée dans `CLAUDE.md`. Feuille de route : étape 2 repassée « à valider à la main ».
- Second tour d'extraction par le modèle local (changement OpenSpec `extraction-ollama-second-tour`, 2026-10-13, en
  attente de la décision de Monsieur DUCOUT) : question fermée avant extraction, contrôle des formats, contrôle
  automatique contre les fiches de référence, seuil de décision. Résultat : mistral 7b 15 fiches justes sur 23 et
  13 fabriquées ; qwen3:8b 16 sur 21 et 1 fabriquée ; seuil (20 et 2) non atteint. Détail dans `scraping/ECHANTILLON.md`.
- Consultation des AAP sans compte (changement OpenSpec `consultation-aap-sans-compte`, 2026-10-13) : règle Firestore
  « lecture publique des AAP publiés » déployée sur `aapi-11bc3`, routes « Rechercher des AAP » et fiche sorties de la
  zone protégée, lien « Voir les appels à projets » sur l'accueil ; « Candidater » et favori renvoient vers la
  connexion sans compte. Les appels à projets sont des informations publiques ; le compte ne sert qu'aux actions.
- Relecture manuelle de la qualification (changement OpenSpec `relecture-qualification`, 2026-10-12) : fichier versionné
  `scraping/sources/relecture_qualification.json` appliqué par `qualification.py` par-dessus les verdicts du modèle (verdict
  du modèle conservé, section « Relecture manuelle » dans `QUALIFICATION.md`). 60 pages relues sans IA ; bilan : 155 rubriques
  confirmées (127 avant), 88 hors santé, 6 sans AAP, 20 à vérifier.
- Extraction sur échantillon (`extraction-echantillon-aap`, 2026-10-12) : extraction Ollama terminée (41 fiches sur 45 en une
  heure environ, dont trois délais dépassés de dix minutes), contrôle des fiches et rapport `scraping/ECHANTILLON.md`
  (Ollama 9 fiches justes sur 41, session 24 sur 24, API estimée 99 euros pour 3 748 liens) ; 6 fiches validées importées
  dans Firestore (95 AAP scrapés en base).
- `scripts/import_to_firestore.py` : l'import global ignore les fichiers `echantillon_*.json` et `controle_*.json`
  (import de l'échantillon seulement par `--source`), pour ne jamais verser en base des fiches non contrôlées.
- Qualification des sources (changement OpenSpec `qualification-des-sources`, 2026-10-12) : 270 rubriques relues par
  le modèle local, 127 confirmées comme publiant des appels à projets santé ; verdict dans le registre et `scraping/QUALIFICATION.md`.
- Échantillon d'extraction (`extraction-echantillon-aap`, en attente) : 24 fiches produites par la session, coût API estimé.
- `REPRISE.md` à la racine : résumé du projet et consigne de reprise pour chaque nouvelle session.
- Robot de découverte des rubriques appels à projets (changement OpenSpec `decouverte-rubriques-aap`,
  2026-10-09) : 847 sources explorées sans IA, 268 rubriques trouvées, 3744 liens d'AAP gardés en local
  pour l'extraction à venir. Rapport `scraping/DECOUVERTE.md`.
- Registre des sources, seconde extension (changement OpenSpec `registre-des-sources-2`, 2026-10-09) : 847
  sources, 657 pages vérifiées ; caisses et services de l'État locaux, IHU, GIRCI, Europe régionale, fédérations,
  plateformes de dépôt, sur la liste de Monsieur DUCOUT.
- Registre des sources (changement OpenSpec `registre-des-sources`, 2026-10-09) : 334 émetteurs d'AAP
  inventoriés dans `scraping/sources/registre.json` (régions, départements et grandes villes via l'annuaire
  officiel de l'administration), 304 pages vérifiées, outil `scraping/registre.py`,
  vue `scraping/REGISTRE_SOURCES.md`. Aucune dépense.
- Pièces jointes des AAP scrapés (changement OpenSpec `pieces-jointes-aap`, 2026-10-09) : section
  « Pièces jointes » sur la fiche et compteur « N pièces jointes » sur les cartes de la recherche ;
  champ optionnel `scrapeMetadata` déclaré sur le type `AAP`. Les fichiers déjà téléchargés par le
  scraping (93 sur 109) sont servis depuis le PC en développement (`app/public/documents` ->
  `scraping/downloads`, lien de jonction ignoré par Git), car les ARS refusent l'accès direct
  (« Forbidden ») ; les autres gardent leur lien d'origine. Envoi vers Firebase Storage codé mais
  désactivé (`--vers-storage`, nécessite le forfait Blaze : compte de facturation fermé).
- Démo de bout en bout (changement OpenSpec `demo-aap-scrapes-visibles`, 2026-10-09) : 89 AAP scrapés
  importés dans Firestore et visibles dans l'application ; procédure de rejeu dans le README (section 4).
- `app/src/utils/deadline.ts` : helper partagé « jours restants » ; mention « Clôturé » dans la liste et la
  fiche d'un AAP dont la date de clôture est passée.
- `scripts/import_to_firestore.py` : fusion des doublons entre sources avant écriture ; dépendances fixées
  (`google-cloud-firestore`, `grpcio` 1.74.0).

### Corrigé
- `app/src/pages/porteur/SearchAapPage.tsx` : la recherche par mot ne filtrait jamais (condition sur le
  financeur toujours vraie, parenthèse manquante).

### Connu, non corrigé (hors périmètre de la démo)
- À l'inscription, un message d'erreur s'affiche après la création réussie du compte (étape d'envoi de
  l'e-mail de vérification) ; la page de connexion ne redirige pas quand l'utilisateur est déjà connecté.
- `npm run lint` ne peut pas tourner : aucune configuration ESLint dans `app/`.
