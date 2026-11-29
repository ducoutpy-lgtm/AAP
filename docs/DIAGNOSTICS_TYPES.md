# Dix diagnostics types sur la vitrine du 29 novembre 2026

AAP Santé (ARCADIA SASU). Changement `diagnostic-public`, tâche 7.1, partie « contenu » (2026-11-29). La partie « à
l'écran sur l'émulateur » reste à faire. Les jugements ci-dessous sont ceux de la session ; Monsieur DUCOUT ne les a pas
encore relus.

## Méthode

- **Données** : `app/src/test/donnees/vitrine_2026-11-29.json`, copie du document public
  `statistiquesPubliques/vitrine` publié le 2026-11-29 à 9 h 54 (UTC) : 298 appels publiés, validés et non clos, 121
  financeurs. La tâche 7.3 note 291 appels et 119 financeurs pour la vitrine lue lors de la mise en ligne du même jour ;
  l'écart n'a pas été recherché.
- **Calcul** : `diagnostiquer()` de `app/src/utils/diagnostic.ts`, code actuel (règle `retenuPourLaStructure` /
  `evaluerAppel` en mode diagnostic, décision D1 de `openspec/changes/diagnostic-public/design.md`). Date figée au
  2026-11-29 à midi, pour que le résultat ne change pas au fil des clôtures. Le test
  `app/src/test/diagnosticsTypes.test.ts` refait le calcul et fixe les chiffres et les cartes de ce document.
- **Choix des dix cas** : types et statuts des listes `TYPES_ETABLISSEMENT` et `FORMES_JURIDIQUES` du parcours, dix
  régions différentes dont la Guadeloupe. Écart à l'exemple de la consigne : le centre de santé est placé à Toulouse
  (31) au lieu de Paris (75), et le SMR à Rouen (76) au lieu de Nice (06), pour ne pas compter deux fois
  l'Île-de-France et Provence-Alpes-Côte d'Azur.
- **Ce que montre une carte** (`DiagnosticAccueil.tsx`) : titre, financeur, date de clôture (ou « Date de clôture non
  précisée »), puis « Pourquoi cet appel : » suivi des **deux premières** raisons seulement.
- **Jugement** : à la lecture du titre, du financeur et des raisons ; pour trancher, la description et l'éligibilité
  extraites ont été relues dans les fichiers locaux `scraping/results/extraction_api.json`, `extraction_locale.json` et
  `extraction_veille_locale.json` (18 cartes rapprochées par l'adresse de l'appel, 12 par le titre ; aucune lecture de
  la base, aucune page officielle ouverte). Trois verdicts :
  - **pertinent** : la structure peut candidater et le sujet la concerne ;
  - **discutable** : elle ne peut candidater que sous condition, ou le sujet ne la touche que de loin ;
  - **hors sujet** : elle ne peut pas candidater, ou ce n'est pas un financement.

## Synthèse

| N° | Cas | Région | Appels | Sous 30 jours | Sans date | Ligne des montants | Pertinent / discutable / hors sujet |
|---|---|---|---|---|---|---|---|
| 1 | EHPAD public, 91000 | Île-de-France | 13 | 2 | 5 | absente (moins de 3 montants) | 1 / 1 / 1 |
| 2 | SSIAD associatif, 69003 | Auvergne-Rhône-Alpes | 16 | 2 | 9 | 160 000 euros (3 montants) | 0 / 1 / 2 |
| 3 | IME associatif, 13008 | Provence-Alpes-Côte d'Azur | 14 | 2 | 9 | absente | 0 / 2 / 1 |
| 4 | Centre de santé municipal (collectivité), 31000 | Occitanie | 33 | 6 | 19 | 30 450 000 euros (10) | 0 / 1 / 2 |
| 5 | ESAT associatif, 59000 | Hauts-de-France | 12 | 6 | 5 | absente | 0 / 0 / 3 |
| 6 | Clinique MCO privée lucrative, 33000 | Nouvelle-Aquitaine | 37 | 5 | 23 | 30 450 000 euros (10) | 2 / 0 / 1 |
| 7 | MSP, exercice coordonné, 35000 | Bretagne | 21 | 5 | 15 | 30 450 000 euros (5) | 1 / 0 / 2 |
| 8 | Centre hospitalier MCO public, 67000 | Grand Est | 51 | 6 | 34 | 30 450 000 euros (13) | 2 / 1 / 0 |
| 9 | SMR privé non lucratif (ESPIC), 76000 | Normandie | 44 | 9 | 24 | 30 450 000 euros (13) | 2 / 0 / 1 |
| 10 | Structure « autre », association, 97110 | Guadeloupe | 19 | 5 | 13 | 30 450 000 euros (4) | 0 / 1 / 2 |
| | **Total des cartes** | | | | | | **8 / 7 / 15** |

Les cas 7 et 10 sont des profils « indéterminés » (statut sans destinataire déduit, ou type « autre ») : seuls les
appels « ouverts à toute structure » y sont retenus.

## Détail par cas

Dates au format jour/mois/année. « Raisons affichées » : les deux raisons visibles sur la carte.

### 1. EHPAD public, Évry (91000), Île-de-France

13 appels, 2 clôturent dans les 30 jours, 5 sans date, pas de ligne des montants.

1. **Label Culture et Santé en Île-de-France 2027-2029**, ARS Île-de-France, clôture le 30/11/2026. Raisons
   affichées : « Appel de votre région (Île-de-France) ; Ouvert aux Établissements publics, votre statut ».
   **Pertinent** : le label est ouvert aux établissements sanitaires et médico-sociaux de la région, personnes âgées
   comprises, et la fiche cite l'EHPAD (troisième raison, non affichée).
2. **Création d'une unité d'enseignement élémentaire pour enfants avec troubles du spectre de l'autisme (UEEA) dans le
   département des Hauts-de-Seine**, ARS Île-de-France, clôture le 08/01/2027. Mêmes raisons affichées.
   **Hors sujet** : unité pour enfants autistes, par extension d'un établissement de l'enfance handicapée des
   Hauts-de-Seine ; gardée parce que la fiche cite « IME » et « autre », et que « autre » empêche l'exclusion par type.
3. **Création d'une résidence autonomie de 62 à 80 places**, Conseil départemental du Val-d'Oise, clôture le
   31/03/2027. Raisons affichées : « Appel de votre région (Île-de-France) ; Ouvert à toute structure ».
   **Discutable** : même public et même champ, mais autre catégorie d'établissement et appel du Val-d'Oise, auquel un
   EHPAD public de l'Essonne répond rarement.

### 2. SSIAD associatif, Lyon (69003), Auvergne-Rhône-Alpes

16 appels, 2 sous 30 jours, 9 sans date, « Jusqu'à 160 000 euros annoncés (montant connu pour 3 appels sur 16) ».

1. **Commission des financeurs – Appel à Manifestation d'Intérêt 2027**, Conseil départemental de Haute-Savoie,
   clôture le 16/12/2026. Raisons affichées : « Appel de votre région (Auvergne-Rhône-Alpes) ; Ouvert à toute
   structure ». **Hors sujet** : le thème convient (prévention de la perte d'autonomie des 60 ans et plus), mais les
   actions financées se déroulent en Haute-Savoie, hors de la zone d'intervention d'un SSIAD lyonnais.
2. **Désignation de 4 structures dites centres-expert chargées d'organiser et coordonner les parcours de rééducation et
   de réadaptation (PRR)**, ARS Auvergne-Rhône-Alpes, clôture le 02/02/2027. Raisons affichées : « Appel de votre
   région ; Ouvert aux Privé non lucratif (associations, fondations, ESPIC), votre statut ». **Hors sujet** : appel
   adressé aux CHU, pour des enfants polyhandicapés ; la qualification l'a classé médico-social et ouvert aux
   associations.
3. **Création de Plateformes d'accompagnement et de répit (PFR) en Auvergne-Rhône-Alpes**, ARS Auvergne-Rhône-Alpes,
   clôture le 05/02/2027. Mêmes raisons affichées. **Discutable** : même public (personnes âgées et aidants), mais le
   porteur doit disposer d'un accueil de jour, ce qu'un SSIAD seul n'a pas.

### 3. IME associatif, Marseille (13008), Provence-Alpes-Côte d'Azur

14 appels, 2 sous 30 jours, 9 sans date, pas de ligne des montants.

1. **Appel à Manifestation d'Intérêt : participez à l'expérimentation SAFEE portée par le Gérontopôle Sud**, financeur
   affiché « Financeur à préciser (relayé par Gérontopôle Sud) », clôture le 01/12/2026. Raisons affichées : « Appel de
   votre région (Provence-Alpes-Côte d'Azur) ; Ouvert aux Privé non lucratif (associations, fondations, ESPIC), votre
   statut ». **Hors sujet** : expérimentation pour des EHPAD dotés d'unités spécialisées et des services de
   psychiatrie ; gardée grâce à « autre » parmi les types cités (« EHPAD », « autre »).
2. **Création de places d'accueil de jour en Maison d'Accueil Spécialisé pour adultes en situation de handicap**, ARS
   Provence-Alpes-Côte d'Azur, clôture le 15/02/2027. Raisons affichées : « Appel de votre région ; Ouvert à toute
   structure ». **Discutable** : handicap et Bouches-du-Rhône, mais pour adultes ; concerne l'association gestionnaire
   si elle gère ou crée une MAS, pas l'IME lui-même.
3. **Création de places d'internat en Maison d'Accueil Spécialisé pour adultes en situation de handicap**, même
   financeur, même clôture, mêmes raisons. **Discutable**, pour la même raison.

### 4. Centre de santé municipal, Toulouse (31000), Occitanie

33 appels, 6 sous 30 jours, 19 sans date, « Jusqu'à 30 450 000 euros annoncés (montant connu pour 10 appels sur 33) ».

1. **Renouvellement de l'agrément des hydrogéologues agréés**, ARS Occitanie, clôture le 07/12/2026. Raisons
   affichées : « Appel de votre région (Occitanie) ; Ouvert à toute structure ». **Hors sujet** : agrément individuel de
   spécialistes de l'eau, pas un financement ; la fiche n'aurait pas dû être publiée.
2. **Appel à communication - 15e Congrès Francophone sur la Fragilité**, Gérontopôle Sud, clôture le 11/01/2027. Mêmes
   raisons affichées. **Hors sujet** : appel à communications scientifiques pour un congrès, sans financement.
3. **Financement de la santé numérique et des services liés au « prendre soin »**, Promotion Santé Occitanie, clôture
   le 31/12/2028. Raisons affichées : « Appel de votre région ; Ouvert aux Collectivités, votre statut ».
   **Discutable** : ouvert aux collectivités, sur la prévention par le numérique ; mais la fiche a été extraite par le
   modèle local d'une page de mots-clés du site (`/tag/internet-medias/`), et le financeur réel comme la date du
   31/12/2028 restent à vérifier.

### 5. ESAT associatif, Lille (59000), Hauts-de-France

12 appels, 6 sous 30 jours, 5 sans date, pas de ligne des montants.

1. **Appel à projets Axe 5 : actions collectives de prévention de la perte d'autonomie**, Pas-de-Calais – Conférence
   des financeurs (CFPPA), clôture le 30/11/2026. Raisons affichées : « Appel de votre région (Hauts-de-France) ;
   Ouvert aux Privé non lucratif (associations, fondations, ESPIC), votre statut ». **Hors sujet** : actions pour les
   60 ans et plus vivant à domicile, dans le Pas-de-Calais : ni le public ni le département d'un ESAT du Nord.
2. **Budget participatif - Département de la Somme**, Conseil départemental de la Somme, clôture le 30/11/2026.
   Raisons affichées : « Appel de votre région ; Ouvert à toute structure ». **Hors sujet** : budget citoyen réservé
   aux habitants et aux structures actives dans la Somme, hors du champ de la santé.
3. **Appel à projets Axe 4 - Soutien aux proches aidants**, Pas-de-Calais – CFPPA, clôture le 30/11/2026. Mêmes
   raisons que la carte 1. **Hors sujet** : aidants de personnes âgées, dans le Pas-de-Calais.

### 6. Clinique MCO privée lucrative, Bordeaux (33000), Nouvelle-Aquitaine

37 appels, 5 sous 30 jours, 23 sans date, « Jusqu'à 30 450 000 euros annoncés (montant connu pour 10 appels sur 37) ».
Les trois cartes sont sans date, alors que cinq appels retenus clôturent dans les 30 jours (nationaux, donc classés
après les appels de la région).

1. **Appel à projets création de 40 places de mise à l'abri pour femmes enceintes et mères isolées avec enfant de moins
   de trois ans**, Conseil départemental des Pyrénées-Atlantiques, sans date. Raison affichée : « Appel de votre région
   (Nouvelle-Aquitaine) » (seule raison). **Hors sujet** : hébergement social dans les Pyrénées-Atlantiques, publié le
   2 juin 2025 ; fiche sans destinataires ni champ, gardée par la règle parce que « non précisé » ne contredit rien.
2. **AAC 2025 - Prise en charge de l'endométriose en Nouvelle-Aquitaine - Comment devenir centre multidisciplinaire
   et/ou de chirurgie complexe ?**, ARS Nouvelle-Aquitaine, sans date. Raisons affichées : « Appel de votre région ;
   Ouvert aux Privé lucratif (entreprises, cliniques commerciales), votre statut ». **Pertinent** sur le fond (une
   clinique MCO peut devenir centre de chirurgie complexe) ; édition 2025 sans date de clôture, peut-être close.
3. **Appel à candidatures 2025 - « Engagement environnemental » Bloc opératoire durable**, ARS Nouvelle-Aquitaine, sans
   date. Mêmes raisons affichées. **Pertinent** : ouvert aux établissements publics ou privés autorisés en chirurgie ;
   même réserve sur l'édition 2025.

### 7. Maison de santé pluriprofessionnelle, exercice coordonné, Rennes (35000), Bretagne

21 appels (tous « ouverts à toute structure »), 5 sous 30 jours, 15 sans date, « Jusqu'à 30 450 000 euros annoncés
(montant connu pour 5 appels sur 21) ». Trois cartes sans date.

1. **EIT Health – Bureaux de transfert de technologie – Appel à projets pour le soutien à l'entrepreneuriat**, EIT
   Health (relayé par Biotech Santé Bretagne), sans date. Raisons affichées : « Appel de votre région (Bretagne) ;
   Ouvert à toute structure ». **Hors sujet** : consortium de bureaux de transfert de technologie pour aider des
   chercheurs à créer des entreprises.
2. **AMI Communauté Professionnelle Territoriale de Santé (CPTS)**, ARS Bretagne, sans date. Mêmes raisons affichées.
   **Pertinent** : adressé aux professionnels de santé de premier recours qui montent une CPTS ; AMI publié le
   6 avril 2022, sans doute permanent (non vérifié).
3. **Commission régionale de l'activité libérale : appel à candidature pour le représentant des usagers**, ARS
   Bretagne, sans date. Mêmes raisons affichées. **Hors sujet** : désignation d'un représentant des usagers dans une
   commission qui contrôle l'activité libérale des praticiens hospitaliers ; aucun financement.

### 8. Centre hospitalier MCO public, Strasbourg (67000), Grand Est

51 appels, 6 sous 30 jours, 34 sans date, « Jusqu'à 30 450 000 euros annoncés (montant connu pour 13 appels sur 51) ».
Trois cartes sans date.

1. **Renforcement de l'offre en psychiatrie périnatale, de l'enfant et de l'adolescent**, ARS Grand Est, sans date.
   Raisons affichées : « Appel de votre région (Grand Est) ; Ouvert aux Établissements publics, votre statut ».
   **Pertinent** pour un centre hospitalier doté d'une psychiatrie (public visé : établissements sanitaires) ; fonds
   « pour l'année 2026 », clôture à vérifier.
2. **Expérimentation « Réflexe Prévention » à destination des établissements de santé du Grand Est**, ARS Grand Est,
   sans date. Mêmes raisons affichées. **Pertinent** : sélection de 21 établissements de santé de la région.
3. **Fonds de Lutte Contre les Addictions (FLCA) | Appel à candidatures « Ecole de santé sans tabac » en Grand Est**,
   ARS Grand Est, sans date. Mêmes raisons affichées. **Discutable** : destiné aux écoles et instituts de formation des
   futurs professionnels de santé ; concerne le centre hospitalier seulement s'il en a un (IFSI, IFAS).

### 9. SMR privé non lucratif (ESPIC), Rouen (76000), Normandie

44 appels, 9 sous 30 jours, 24 sans date, « Jusqu'à 30 450 000 euros annoncés (montant connu pour 13 appels sur 44) ».

1. **Appel à manifestation d'intérêt : Projets Investissements sanitaires à horizon 2035**, ARS Normandie, clôture le
   23/12/2026. Raisons affichées : « Appel de votre région (Normandie) ; Ouvert aux Privé non lucratif (associations,
   fondations, ESPIC), votre statut ». **Pertinent** : investissement des établissements de santé.
2. **Appel à projet à destination des établissements sanitaires de Normandie : adaptation du bâti existant pour
   améliorer sa résilience face aux épisodes de fortes chaleurs**, ARS Normandie, clôture le 23/12/2026. Mêmes raisons
   affichées. **Pertinent** : établissements de santé de Normandie.
3. **Commission des usagers (CDU) des établissements de santé : désignation des Représentants des usagers (RU)**, ARS
   Normandie, sans date. Raisons affichées : « Appel de votre région ; Ouvert à toute structure ». **Hors sujet** :
   recrutement permanent de représentants des usagers (des personnes), pas un financement de l'établissement ; gardée
   parce que la fiche cite « SSR ».

### 10. Structure « autre », association, Pointe-à-Pitre (97110), Guadeloupe

19 appels (tous nationaux et « ouverts à toute structure »), 5 sous 30 jours, 13 sans date, « Jusqu'à 30 450 000 euros
annoncés (montant connu pour 4 appels sur 19) ». Le seul appel de la Guadeloupe dans la vitrine ne s'adresse pas à
« toute structure » et n'est donc pas retenu pour un profil indéterminé.

1. **Extension de l'Appel à Projets « Adoption des Innovations »**, Agence du numérique en santé (ANS), clôture le
   30/11/2026. Raisons affichées : « Appel national, ouvert à toutes les régions ; Ouvert à toute structure ».
   **Discutable** : le porteur doit être une structure experte des études d'usage (laboratoire d'usage, tiers-lieu)
   liée à une structure de santé ; possible pour certaines associations, pas pour la plupart.
2. **Technologies de rupture en cancérologie (TREK) - 2ème édition (TREK 2027)**, Inserm, clôture le 03/12/2026. Mêmes
   raisons affichées. **Hors sujet** : équipements de recherche en cancérologie, pour des équipes de recherche.
3. **Labellisation de réseaux d'excellence clinique pour lutter contre les cancers de mauvais pronostic (AAC
   LABREXCLI26)**, Institut national du cancer (INCa), clôture le 08/12/2026. Mêmes raisons affichées. **Hors sujet** :
   labellisation de réseaux hospitaliers de cancérologie.

## Bilan

**Résultat : 8 cartes pertinentes, 7 discutables, 15 hors sujet sur 30.** Le critère de la tâche 7.1 (« aucun hors
sujet ») n'est pas atteint par le contenu actuel. Un seul cas n'a aucune carte hors sujet (le centre hospitalier de
Strasbourg : deux pertinentes, une discutable) ; l'ESAT de Lille n'a que des cartes hors sujet.

**La règle fait ce que dit D1** : les quatre propriétés vérifiées par le test (territoire, destinataires, champ, appel
non clos) et l'ordre « région d'abord » tiennent pour les 30 cartes. Aucun défaut du code par rapport à la décision D1
n'a été trouvé ; les cartes hors sujet viennent des limites de la règle et de la qualité des fiches. Aucune correction
n'a donc été faite : chacune des pistes ci-dessous change la règle ou les données et demande une décision.

### Causes des 15 cartes hors sujet

| Cause | Cartes | Exemples |
|---|---|---|
| Appel d'un conseil départemental ou d'une conférence des financeurs d'un **autre département** de la même région : la règle ne connaît que la région | 5 | CFPPA de Haute-Savoie pour un SSIAD lyonnais ; deux appels du Pas-de-Calais et le budget participatif de la Somme pour un ESAT du Nord ; mise à l'abri des Pyrénées-Atlantiques pour une clinique bordelaise |
| **Pas un financement** : agrément, désignation de représentants des usagers, appel à communications | 4 | hydrogéologues (Occitanie), congrès de la fragilité, représentant des usagers de la CRAL (Bretagne), CDU (Normandie) |
| Appels de **recherche ou d'innovation** « ouverts à toute structure », seuls retenus pour un profil indéterminé | 3 | EIT Health (MSP de Rennes) ; TREK et LABREXCLI26 (structure « autre » de Guadeloupe) |
| Type « **autre** » parmi les types cités, qui empêche l'exclusion par type d'établissement | 2 | UEEA (« IME », « autre ») pour un EHPAD ; SAFEE (« EHPAD », « autre ») pour un IME |
| **Qualification erronée** | 1 | centres-expert PRR, adressés aux CHU, classés médico-social et ouverts aux associations |

### Autres constats

- **Ligne des montants** : le « Jusqu'à 30 450 000 euros annoncés » de six cas sur dix vient d'un seul appel, le
  partenariat transnational de recherche THCS 2027 (DGOS, page de l'ANR), appel à au moins trois partenaires de trois
  pays. La fiche extraite donne de 2 750 000 à 30 450 000 euros : cela ressemble à une enveloppe d'ensemble plutôt qu'à
  une aide par projet (non vérifié sur la page), et l'appel ne concerne ni un centre de santé ni une clinique.
- **Cartes sans date** : 10 cartes sur 30 sont sans date de clôture. Dans trois cas (clinique, MSP, centre
  hospitalier), les trois cartes sont sans date alors que 5 ou 6 appels retenus clôturent dans les 30 jours : la région
  passe avant la date (choix D1), et une fiche sans date de la région passe avant un appel national daté.
- **Fraîcheur** : deux cartes pertinentes sont des éditions « 2025 » sans date (Nouvelle-Aquitaine), une autre un AMI
  publié en 2022 (CPTS Bretagne), une autre une fiche publiée en juin 2025 ; elles sont peut-être closes (non vérifié).
- **Libellés des raisons** : « Ouvert aux Privé non lucratif (associations, fondations, ESPIC), votre statut » et
  « Ouvert aux Établissements publics, votre statut » se lisent mal (accord et majuscule). La raison la plus forte,
  « Cite votre type d'établissement (EHPAD) », est la troisième de la carte 1 du cas 1 et n'est pas affichée (deux
  raisons seulement).
- **Financeur affiché** : « Financeur à préciser (relayé par Gérontopôle Sud) » sur une carte de l'accueil.
- **Ampleur dans la vitrine** (relevés par mots des titres et des noms de financeurs, non exhaustifs) : au moins 13
  fiches de la vitrine sont des désignations de représentants, des agréments ou des appels à communications ; 38
  viennent d'un conseil départemental ou d'une conférence des financeurs.

### Pistes (aucune appliquée)

1. **Fiches qui ne sont pas des financements** : les rejeter dans `/admin/aaps` (identifiants `scraped-1a62b24759175a4f`,
   `3f480d0fd9c7468a`, `4b2d29f1a3498bb0`, `75f6402b634ca2ce`, `880bf7db0cd832b6`, `8971175309364ead`,
   `8b9106bd9dd7cfeb`, `9a1ed65c7fc4e18a`, `a130a1642422cb10`, `c279c0c339a898f8`, `dacce5df9b73d269`,
   `e17f9fc8688e0109`, `e76a5436455d0847`, préfixe `scraped-` omis après le premier), puis ajouter une valeur « hors
   financement » à la qualification. Sans code ; retire 4 des 15 cartes hors sujet, les cartes qui les remplaceraient
   n'ont pas été calculées. `[À VALIDER — Monsieur DUCOUT]`
2. **Département** : garder le département des appels départementaux (conseils départementaux, conférences des
   financeurs) dans la fiche et la vitrine, et le comparer aux deux premiers chiffres du code postal. Touche l'import, le
   format de la vitrine et peut-être le type `AAP` ; retirerait les 5 cartes de la première cause.
   `[À VALIDER — Monsieur DUCOUT]`
3. **Type « autre »** : ne plus en tenir compte quand la fiche cite au moins un type connu (EHPAD, IME, MCO...) ; une
   fiche « IME, autre » serait alors écartée pour un EHPAD. Effet sur les totaux non mesuré.
   `[À VALIDER — Monsieur DUCOUT]`
4. **Profils indéterminés** : pour une MSP ou une structure « autre », écarter les appels dont les objets comptent la
   recherche ou l'innovation, ou déduire un statut de l'exercice coordonné (choix déjà marqué « à valider » dans
   `recommandations.ts`). `[À VALIDER — Monsieur DUCOUT]`
5. **Ordre des cartes** : lire « une fiche sans date en dernier » de la spec pour l'ensemble des cartes (appels datés
   d'abord, la région en premier parmi eux), au lieu de la placer en dernier au sein de son rang ; s'écarte de la
   lecture actuelle de D1. `[À VALIDER — Monsieur DUCOUT]`
6. **Montants** : ne pas compter les appels européens ou transnationaux dans le « Jusqu'à », ou dire « enveloppe
   totale de l'appel ». `[À VALIDER — Monsieur DUCOUT]`
7. **Libellés** : « Ouvert à votre statut (privé non lucratif) » ; la raison « Cite votre type d'établissement »
   affichée en premier quand elle existe. Changement d'affichage seulement.

### Ce qui reste pour la tâche 7.1

- Jouer les dix cas à l'écran sur l'émulateur et comparer les cartes affichées à ce document (prévu le 2026-11-30).
- Décider des pistes ; le critère « aucun hors sujet » ne peut être atteint sans au moins les pistes 1 à 4.

Vérifié : les dix diagnostics calculés par `diagnostiquer()` du code actuel sur la vitrine figée du 2026-11-29, date
figée au 2026-11-29 (`npx vitest run src/test/diagnosticsTypes.test.ts src/utils/diagnostic.test.ts` : 2 fichiers, 30
tests verts) ; les quatre propriétés de D1 et l'ordre « région d'abord » pour les 30 cartes ; les chiffres, les
cartes et les deux raisons affichées de ce document, tirés du même calcul ; la description et l'éligibilité extraites
des 30 cartes, relues dans les fichiers locaux d'extraction ; la vitrine figée inchangée par sa mise en forme (contenu
comparé avant et après).
Non vérifié ou supposé : les jugements (lecture de la session, ni relus par Monsieur DUCOUT ni par un professionnel du
secteur) ; 12 cartes rapprochées des fichiers d'extraction par le titre seulement ; les pages officielles, non
ouvertes (éditions 2025, AMI de 2022 et dates peut-être closes) ; l'écart entre 291 et 298 appels ; la nature du montant de
30 450 000 euros ; l'effet des pistes ; l'affichage à l'écran (émulateur, prévu le 2026-11-30) ; les relevés « au moins 13 » et « 38 », faits par mots
des titres et des financeurs.
