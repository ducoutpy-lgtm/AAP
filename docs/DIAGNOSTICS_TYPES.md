# Dix diagnostics types sur la vitrine du 29 novembre 2026

AAP Santé (ARCADIA SASU). Changement `diagnostic-public`, tâche 7.1, partie « contenu » (2026-11-29). La partie « à
l'écran sur l'émulateur » reste à faire. Les jugements ci-dessous sont ceux de la session ; Monsieur DUCOUT ne les a pas
encore relus.

**Historique** : première version le 2026-11-29 (commit `17895d1`, règle d'avant les pistes) : 8 cartes pertinentes, 7
discutables, 15 hors sujet. Version actuelle (2026-11-29 au soir) : recalculée après les pistes 3, 4 et 7 appliquées
selon le choix par défaut D19 de `docs/A_VALIDER.md` (commits `135deb9`, `c759620`, `880af63`) : **9 pertinentes, 10
discutables, 11 hors sujet**. Lecture stricte de la piste 3 (relecture adverse du 29/11 au soir, choix par défaut D19,
à revoir) : les cas 6, 8 et 9 retrouvent leurs totaux de la première version, sans changement de cartes ni de décompte.

## Méthode

- **Données** : `app/src/test/donnees/vitrine_2026-11-29.json`, copie du document public
  `statistiquesPubliques/vitrine` publié le 2026-11-29 à 9 h 54 (UTC) : 298 appels publiés, validés et non clos, 121
  financeurs. La tâche 7.3 note 291 appels et 119 financeurs pour la vitrine lue lors de la mise en ligne du même jour :
  vitrine republiée après le tri de 10 h (écart expliqué le 2026-11-29, `REPRISE.md`).
- **Calcul** : `diagnostiquer()` de `app/src/utils/diagnostic.ts`, code après les pistes 3, 4 et 7 (règle
  `retenuPourLaStructure` / `evaluerAppel` en mode diagnostic, décision D1 de
  `openspec/changes/diagnostic-public/design.md`). Date figée au 2026-11-29 à midi, pour que le résultat ne change pas
  au fil des clôtures. Le test `app/src/test/diagnosticsTypes.test.ts` refait le calcul et fixe les chiffres et les
  cartes de ce document (ancienne valeur en commentaire pour chaque chiffre changé par une piste).
- **Choix des dix cas** : types et statuts des listes `TYPES_ETABLISSEMENT` et `FORMES_JURIDIQUES` du parcours, dix
  régions différentes dont la Guadeloupe. Écart à l'exemple de la consigne : le centre de santé est placé à Toulouse
  (31) au lieu de Paris (75), et le SMR à Rouen (76) au lieu de Nice (06), pour ne pas compter deux fois
  l'Île-de-France et Provence-Alpes-Côte d'Azur.
- **Ce que montre une carte** (`DiagnosticAccueil.tsx`) : titre, financeur, date de clôture (ou « Date de clôture non
  précisée »), puis « Pourquoi cet appel : » suivi des **deux premières** raisons seulement.
- **Jugement** : à la lecture du titre, du financeur et des raisons ; pour trancher, la description et l'éligibilité
  extraites ont été relues dans les fichiers locaux `scraping/results/extraction_api.json`, `extraction_locale.json`,
  `extraction_veille_locale.json` et, pour trois cartes de la Fondation de France, `fondation_de_france.json` (aucune
  lecture de la base, aucune page officielle ouverte). Trois verdicts :
  - **pertinent** : la structure peut candidater et le sujet la concerne ;
  - **discutable** : elle ne peut candidater que sous condition, ou le sujet ne la touche que de loin ;
  - **hors sujet** : elle ne peut pas candidater, ou ce n'est pas un financement.

## Pistes appliquées (choix D19 du 2026-11-29)

- **Piste 3, type « autre »** (`recommandations.ts`, `evaluerAppel`, règle partagée par le diagnostic, le filtre
  « Adaptés à votre structure » et les recommandations) : la mention « autre » parmi les types cités ne compte plus
  quand la fiche ne nomme qu'**un seul** type connu en plus de « autre » ; une fiche « IME, autre » est écartée pour un
  EHPAD, une fiche « autre » seule, ou avec un type non répertorié (« handicap »), reste. Deux limites ajoutées par la
  relecture adverse du 29/11 au soir (choix par défaut D19, à revoir) :
  - pour un FAM, une MAS ou un EAM, « autre » garde la fiche, comme avant la piste : la consigne de l'extraction ne sait
    les nommer que « autre », et l'appel de l'ARS Bretagne « MAS tous modes d'accueil, EAM accueil de jour », lu
    « SSIAD, autre », leur était retiré ;
  - lecture stricte : une fiche qui nomme plusieurs types connus et « autre » s'adresse plus largement et reste. La
    première lecture retirait à un hôpital MCO ou une HAD d'Île-de-France le « Label Culture et Santé en Île-de-France
    2027-2029 » (« SSR, EHPAD, IME, autre »), à un MCO, un SMR ou une HAD de Nouvelle-Aquitaine le « Référentiel NF
    environnement hébergement et restauration des établissements sanitaires et médico-sociaux » (« EHPAD, IME,
    autre »), et, dans le diagnostic et le filtre « Adaptés à votre structure » seulement (les recommandations
    écartent un appel national sans élément commun concret), à tout MCO ou SMR les deux appels nationaux de la
    Fondation de France « Aide aux soignants et aux aidants » et « Maladies psychiques », à une HAD le second. Effet de
    bord : un IME des Hauts-de-France retrouve « Appel à projets Axe 4 - Soutien aux proches aidants » (« EHPAD, SSIAD,
    autre »), jugé hors sujet pour l'ESAT de Lille (cas 5). Mesure sur la vitrine figée (11 types, 6 statuts, 19 codes
    postaux) : aucun appel perdu, cinq appels rendus, tous ceux-là.
  Les exclusions visées restent : UEEA des Hauts-de-Seine et « Programme ESMS Numérique » (« IME, autre ») pour un
  EHPAD ou un SSIAD, plateformes de répit et SAFEE (« EHPAD, autre ») pour un SSIAD ou un IME. Sur les dix cas : la
  lecture stricte rend aux cas 6, 8 et 9 les deux appels de la Fondation de France, sans changer leurs cartes (appels
  nationaux sans date, classés après ceux de la région).
- **Piste 4, profils indéterminés** (`diagnostic.ts`, `retenuPourLaStructure`) : pour un type « autre » ou un statut
  sans destinataire déduit, un appel dont les objets comptent « recherche et innovation » est écarté, même avec
  d'autres objets, sauf profil de recherche (type « recherche » ou statut laboratoire). Lecture retenue : celle de la
  piste 4 de la première version (« écarter les appels dont les objets comptent la recherche ou l'innovation ») ; le sens
  strict « recherche seule » du résumé de D19 était déjà appliqué par `evaluerAppel` à tout profil sans recherche depuis
  le 2026-11-13 et n'aurait rien changé. Effet fort : la MSP passe de 21 à 5 appels, la structure « autre » de 19 à 3 ;
  ne sont plus proposés l'appel ReSP-Ir (recherche en soins primaires), qui pouvait intéresser une MSP, ni, pour la
  structure « autre », l'appel de la CNSA « Expérimenter pour accompagner l'évolution de l'offre médico-sociale ».
  `[À VALIDER — Monsieur DUCOUT]` Relecture adverse du 29/11 au soir (choix par défaut D19, à revoir) : un compte qui
  a déclaré « recherche et innovation » dans les objets de son projet compte aussi comme profil de recherche dans le
  filtre « Adaptés à votre structure » ; il retrouve les appels mixtes qui comptent la recherche (mesure sur la vitrine
  figée : MSP de Rennes connectée avec ces objets, 21 appels dont ReSP-Ir, au lieu de 5 ; structure « autre » de
  Guadeloupe, 19 au lieu de 3). Les appels de recherche seule restent écartés du filtre : en mode diagnostic,
  `evaluerAppel` ignore les objets du projet (décision D1). Le diagnostic de l'accueil n'a pas d'objets : les dix cas
  ne changent pas. Conséquence : pour un tel compte, le filtre montre plus d'appels que le nombre annoncé par le
  diagnostic de l'accueil (l'égalité du constat C4 ne vaut plus pour lui), ce qui est voulu.
- **Piste 7, libellés** : « Ouvert aux Privé non lucratif (associations, fondations, ESPIC), votre statut » devient
  « Ouvert à votre statut : privé non lucratif (associations, fondations, ESPIC) » (de même pour les autres statuts).
  La seconde moitié de la piste (raison « Cite votre type d'établissement » affichée en premier) n'est pas faite.

## Synthèse

| N° | Cas | Région | Appels | Sous 30 jours | Sans date | Ligne des montants | Pertinent / discutable / hors sujet |
|---|---|---|---|---|---|---|---|
| 1 | EHPAD public, 91000 | Île-de-France | 12 (13) | 2 | 5 | absente (moins de 3 montants) | 1 / 2 / 0 (1 / 1 / 1) |
| 2 | SSIAD associatif, 69003 | Auvergne-Rhône-Alpes | 15 (16) | 2 | 9 | absente (160 000 euros avant) | 0 / 0 / 3 (0 / 1 / 2) |
| 3 | IME associatif, 13008 | Provence-Alpes-Côte d'Azur | 13 (14) | 1 (2) | 9 | absente | 0 / 3 / 0 (0 / 2 / 1) |
| 4 | Centre de santé municipal (collectivité), 31000 | Occitanie | 33 | 6 | 19 | 30 450 000 euros (10) | 0 / 1 / 2 |
| 5 | ESAT associatif, 59000 | Hauts-de-France | 12 | 6 | 5 | absente | 0 / 0 / 3 |
| 6 | Clinique MCO privée lucrative, 33000 | Nouvelle-Aquitaine | 37 | 5 | 23 | 30 450 000 euros (10) | 2 / 0 / 1 |
| 7 | MSP, exercice coordonné, 35000 | Bretagne | 5 (21) | 0 (5) | 5 (15) | absente (30 450 000 euros avant) | 2 / 0 / 1 (1 / 0 / 2) |
| 8 | Centre hospitalier MCO public, 67000 | Grand Est | 51 | 6 | 34 | 30 450 000 euros (13) | 2 / 1 / 0 |
| 9 | SMR privé non lucratif (ESPIC), 76000 | Normandie | 44 | 9 | 24 | 30 450 000 euros (13) | 2 / 0 / 1 |
| 10 | Structure « autre », association, 97110 | Guadeloupe | 3 (19) | 0 (5) | 3 (13) | absente (30 450 000 euros avant) | 0 / 3 / 0 (0 / 1 / 2) |
| | **Total des cartes** | | | | | | **9 / 10 / 11** (8 / 7 / 15) |

Entre parenthèses : valeur de la première version, quand elle a changé. Les cas 7 et 10 sont des profils
« indéterminés » (statut sans destinataire déduit, ou type « autre ») : seuls les appels « ouverts à toute structure »
y sont retenus, et depuis la piste 4 sans les appels dont les objets comptent la recherche.

Appels écartés par les pistes, par cas : piste 3 : cas 1 (UEEA des Hauts-de-Seine), 2 (plateformes de répit), 3
(SAFEE) ; piste 4 : 16 appels de recherche pour chacun des cas 7 et 10. La piste 7 ne change que le texte des raisons.
Les cas 6, 8 et 9 avaient perdu par la première lecture de la piste 3 « Aide aux soignants et aux aidants » et
« Maladies psychiques » (Fondation de France, « EHPAD, SSIAD, HAD, IME, autre » et « SSIAD, IME, autre ») ; la lecture
stricte les leur rend.

## Détail par cas

Dates au format jour/mois/année. « Raisons affichées » : les deux raisons visibles sur la carte. Une carte écartée par
une piste est rappelée en fin de cas, avec son jugement de la première version.

### 1. EHPAD public, Évry (91000), Île-de-France

12 appels, 2 clôturent dans les 30 jours, 5 sans date, pas de ligne des montants.

1. **Label Culture et Santé en Île-de-France 2027-2029**, ARS Île-de-France, clôture le 30/11/2026. Raisons
   affichées : « Appel de votre région (Île-de-France) ; Ouvert à votre statut : établissements publics ».
   **Pertinent** : le label est ouvert aux établissements sanitaires et médico-sociaux de la région, personnes âgées
   comprises, et la fiche cite l'EHPAD (troisième raison, non affichée).
2. **Création d'une résidence autonomie de 62 à 80 places**, Conseil départemental du Val-d'Oise, clôture le
   31/03/2027. Raisons affichées : « Appel de votre région (Île-de-France) ; Ouvert à toute structure ».
   **Discutable** : même public et même champ, mais autre catégorie d'établissement et appel du Val-d'Oise, auquel un
   EHPAD public de l'Essonne répond rarement.
3. (nouvelle) **Création d'un EHPAD de 100 places avec PASA, avec possibilité d'une résidence autonomie associée dans
   le Val-d'Oise**, ARS Île-de-France, clôture le 31/03/2027. Raisons affichées : « Appel de votre région
   (Île-de-France) ; Ouvert à votre statut : établissements publics ». **Discutable** : même catégorie et ouvert aux
   organismes publics gestionnaires d'établissements médico-sociaux, mais création d'un EHPAD neuf dans le Val-d'Oise,
   à laquelle un EHPAD public de l'Essonne ne répond que s'il y porte un projet.

Écartée par la piste 3 : **Création d'une unité d'enseignement élémentaire pour enfants avec troubles du spectre de
l'autisme (UEEA) dans le département des Hauts-de-Seine** (« IME, autre »), jugée hors sujet.

### 2. SSIAD associatif, Lyon (69003), Auvergne-Rhône-Alpes

15 appels, 2 sous 30 jours, 9 sans date, pas de ligne des montants (« Jusqu'à 160 000 euros annoncés » dans la première
version : l'un des trois montants connus était celui des plateformes de répit, écartées).

1. **Commission des financeurs – Appel à Manifestation d'Intérêt 2027**, Conseil départemental de Haute-Savoie,
   clôture le 16/12/2026. Raisons affichées : « Appel de votre région (Auvergne-Rhône-Alpes) ; Ouvert à toute
   structure ». **Hors sujet** : le thème convient (prévention de la perte d'autonomie des 60 ans et plus), mais les
   actions financées se déroulent en Haute-Savoie, hors de la zone d'intervention d'un SSIAD lyonnais.
2. **Désignation de 4 structures dites centres-expert chargées d'organiser et coordonner les parcours de rééducation et
   de réadaptation (PRR)**, ARS Auvergne-Rhône-Alpes, clôture le 02/02/2027. Raisons affichées : « Appel de votre
   région ; Ouvert à votre statut : privé non lucratif (associations, fondations, ESPIC) ». **Hors sujet** : appel
   adressé aux CHU, pour des enfants polyhandicapés ; la qualification l'a classé médico-social et ouvert aux
   associations.
3. (nouvelle) **Fonds de Transition Juste - recherche, développement, innovation (biotechnologies) – Technologies
   stratégiques pour l'Europe**, Lyonbiopôle Auvergne-Rhône-Alpes, clôture le 31/12/2027. Raison affichée : « Appel de
   votre région (Auvergne-Rhône-Alpes) » (seule raison). **Hors sujet** : subvention européenne (FEDER, FTJ) à des
   projets de recherche et développement d'entreprises de biotechnologies, 150 000 euros de projet au minimum ; fiche
   sans destinataires, objets ni champ, gardée parce que rien ne la contredit.

Écartée par la piste 3 : **Création de Plateformes d'accompagnement et de répit (PFR) en Auvergne-Rhône-Alpes**
(« EHPAD, autre »), jugée discutable (le porteur doit disposer d'un accueil de jour).

### 3. IME associatif, Marseille (13008), Provence-Alpes-Côte d'Azur

13 appels, 1 sous 30 jours, 9 sans date, pas de ligne des montants.

1. **Création de places d'accueil de jour en Maison d'Accueil Spécialisé pour adultes en situation de handicap**, ARS
   Provence-Alpes-Côte d'Azur, clôture le 15/02/2027. Raisons affichées : « Appel de votre région (Provence-Alpes-Côte
   d'Azur) ; Ouvert à toute structure ». **Discutable** : handicap et Bouches-du-Rhône, mais pour adultes ; concerne
   l'association gestionnaire si elle gère ou crée une MAS, pas l'IME lui-même.
2. **Création de places d'internat en Maison d'Accueil Spécialisé pour adultes en situation de handicap**, même
   financeur, même clôture, mêmes raisons. **Discutable**, pour la même raison.
3. (nouvelle) **Création d'une unité d'enseignement élémentaire autisme (UEEA) en Vaucluse pour la rentrée scolaire
   2027**, ARS Provence-Alpes-Côte d'Azur, sans date. Mêmes raisons affichées. **Discutable** : même public (enfants
   avec troubles du spectre de l'autisme ou du développement intellectuel) et un dispositif qu'un établissement de
   l'enfance handicapée porte souvent, mais en Vaucluse ; concerne l'association gestionnaire si elle y gère un
   établissement ou un service.

Écartée par la piste 3 : **Appel à Manifestation d'Intérêt : participez à l'expérimentation SAFEE portée par le
Gérontopôle Sud** (« EHPAD, autre »), jugée hors sujet (expérimentation pour des EHPAD et des services de psychiatrie).

### 4. Centre de santé municipal, Toulouse (31000), Occitanie

33 appels, 6 sous 30 jours, 19 sans date, « Jusqu'à 30 450 000 euros annoncés (montant connu pour 10 appels sur 33) ».
Inchangé par les pistes, sauf le libellé de la troisième carte.

1. **Renouvellement de l'agrément des hydrogéologues agréés**, ARS Occitanie, clôture le 07/12/2026. Raisons
   affichées : « Appel de votre région (Occitanie) ; Ouvert à toute structure ». **Hors sujet** : agrément individuel de
   spécialistes de l'eau, pas un financement ; la fiche n'aurait pas dû être publiée (piste 1).
2. **Appel à communication - 15e Congrès Francophone sur la Fragilité**, Gérontopôle Sud, clôture le 11/01/2027. Mêmes
   raisons affichées. **Hors sujet** : appel à communications scientifiques pour un congrès, sans financement (piste 1).
3. **Financement de la santé numérique et des services liés au « prendre soin »**, Promotion Santé Occitanie, clôture
   le 31/12/2028. Raisons affichées : « Appel de votre région ; Ouvert à votre statut : collectivités ».
   **Discutable** : ouvert aux collectivités, sur la prévention par le numérique ; mais la fiche a été extraite par le
   modèle local d'une page de mots-clés du site (`/tag/internet-medias/`), et le financeur réel comme la date du
   31/12/2028 restent à vérifier.

### 5. ESAT associatif, Lille (59000), Hauts-de-France

12 appels, 6 sous 30 jours, 5 sans date, pas de ligne des montants. Inchangé, sauf les libellés.

1. **Appel à projets Axe 5 : actions collectives de prévention de la perte d'autonomie**, Pas-de-Calais – Conférence
   des financeurs (CFPPA), clôture le 30/11/2026. Raisons affichées : « Appel de votre région (Hauts-de-France) ;
   Ouvert à votre statut : privé non lucratif (associations, fondations, ESPIC) ». **Hors sujet** : actions pour les
   60 ans et plus vivant à domicile, dans le Pas-de-Calais : ni le public ni le département d'un ESAT du Nord.
2. **Budget participatif - Département de la Somme**, Conseil départemental de la Somme, clôture le 30/11/2026.
   Raisons affichées : « Appel de votre région ; Ouvert à toute structure ». **Hors sujet** : budget citoyen réservé
   aux habitants et aux structures actives dans la Somme, hors du champ de la santé.
3. **Appel à projets Axe 4 - Soutien aux proches aidants**, Pas-de-Calais – CFPPA, clôture le 30/11/2026. Mêmes
   raisons que la carte 1. **Hors sujet** : aidants de personnes âgées, dans le Pas-de-Calais.

### 6. Clinique MCO privée lucrative, Bordeaux (33000), Nouvelle-Aquitaine

37 appels, 5 sous 30 jours, 23 sans date, « Jusqu'à 30 450 000 euros annoncés (montant connu pour 10 appels sur 37) ».
Les trois cartes sont sans date, alors que cinq appels retenus clôturent dans les 30 jours (nationaux, donc classés
après les appels de la région). Mêmes cartes que la première version.

1. **Appel à projets création de 40 places de mise à l'abri pour femmes enceintes et mères isolées avec enfant de moins
   de trois ans**, Conseil départemental des Pyrénées-Atlantiques, sans date. Raison affichée : « Appel de votre région
   (Nouvelle-Aquitaine) » (seule raison). **Hors sujet** : hébergement social dans les Pyrénées-Atlantiques, publié le
   2 juin 2025 ; fiche sans destinataires ni champ, gardée par la règle parce que « non précisé » ne contredit rien.
2. **AAC 2025 - Prise en charge de l'endométriose en Nouvelle-Aquitaine - Comment devenir centre multidisciplinaire
   et/ou de chirurgie complexe ?**, ARS Nouvelle-Aquitaine, sans date. Raisons affichées : « Appel de votre région ;
   Ouvert à votre statut : privé lucratif (entreprises, cliniques commerciales) ». **Pertinent** sur le fond (une
   clinique MCO peut devenir centre de chirurgie complexe) ; édition 2025 sans date de clôture, peut-être close.
3. **Appel à candidatures 2025 - « Engagement environnemental » Bloc opératoire durable**, ARS Nouvelle-Aquitaine, sans
   date. Mêmes raisons affichées. **Pertinent** : ouvert aux établissements publics ou privés autorisés en chirurgie ;
   même réserve sur l'édition 2025.

« Aide aux soignants et aux aidants » et « Maladies psychiques » (Fondation de France, sans date), écartés par la
première lecture de la piste 3, sont de nouveau comptés depuis la lecture stricte, sans carte.

### 7. Maison de santé pluriprofessionnelle, exercice coordonné, Rennes (35000), Bretagne

5 appels (tous « ouverts à toute structure », sans objet de recherche), aucun sous 30 jours, 5 sans date, pas de ligne
des montants. Trois cartes sans date.

1. **AMI Communauté Professionnelle Territoriale de Santé (CPTS)**, ARS Bretagne, sans date. Raisons affichées :
   « Appel de votre région (Bretagne) ; Ouvert à toute structure ». **Pertinent** : adressé aux professionnels de santé
   de premier recours qui montent une CPTS ; AMI publié le 6 avril 2022, sans doute permanent (non vérifié).
2. **Commission régionale de l'activité libérale : appel à candidature pour le représentant des usagers**, ARS
   Bretagne, sans date. Mêmes raisons affichées. **Hors sujet** : désignation d'un représentant des usagers dans une
   commission qui contrôle l'activité libérale des praticiens hospitaliers ; aucun financement (piste 1).
3. (nouvelle) **Aide aux soignants et aux aidants, poursuivons notre soutien !**, Fondation de France, sans date.
   Raisons affichées : « Appel national, ouvert à toutes les régions ; Ouvert à toute structure ». **Pertinent** sur le
   fond : soutien aux équipes soignantes (épuisement, organisation du travail, compétences), ouvert aux professionnels
   de santé et aux structures de soins ; mais le texte a été écrit pendant la crise sanitaire (« le confinement ») et
   n'a pas de date de clôture : peut-être clos (non vérifié).

Écartée par la piste 4 : **EIT Health – Bureaux de transfert de technologie – Appel à projets pour le soutien à
l'entrepreneuriat** (objets « formation, recherche et innovation »), jugée hors sujet. Avec elle, 15 autres appels de
recherche (THCS, Health Data Hub, bourses, ReSP-Ir...).

### 8. Centre hospitalier MCO public, Strasbourg (67000), Grand Est

51 appels, 6 sous 30 jours, 34 sans date, « Jusqu'à 30 450 000 euros annoncés (montant connu pour 13 appels sur 51) ».
Trois cartes sans date, les mêmes que la première version.

1. **Renforcement de l'offre en psychiatrie périnatale, de l'enfant et de l'adolescent**, ARS Grand Est, sans date.
   Raisons affichées : « Appel de votre région (Grand Est) ; Ouvert à votre statut : établissements publics ».
   **Pertinent** pour un centre hospitalier doté d'une psychiatrie (public visé : établissements sanitaires) ; fonds
   « pour l'année 2026 », clôture à vérifier.
2. **Expérimentation « Réflexe Prévention » à destination des établissements de santé du Grand Est**, ARS Grand Est,
   sans date. Mêmes raisons affichées. **Pertinent** : sélection de 21 établissements de santé de la région.
3. **Fonds de Lutte Contre les Addictions (FLCA) | Appel à candidatures « Ecole de santé sans tabac » en Grand Est**,
   ARS Grand Est, sans date. Mêmes raisons affichées. **Discutable** : destiné aux écoles et instituts de formation des
   futurs professionnels de santé ; concerne le centre hospitalier seulement s'il en a un (IFSI, IFAS).

### 9. SMR privé non lucratif (ESPIC), Rouen (76000), Normandie

44 appels, 9 sous 30 jours, 24 sans date, « Jusqu'à 30 450 000 euros annoncés (montant connu pour 13 appels sur 44) ».
Mêmes cartes que la première version.

1. **Appel à manifestation d'intérêt : Projets Investissements sanitaires à horizon 2035**, ARS Normandie, clôture le
   23/12/2026. Raisons affichées : « Appel de votre région (Normandie) ; Ouvert à votre statut : privé non lucratif
   (associations, fondations, ESPIC) ». **Pertinent** : investissement des établissements de santé.
2. **Appel à projet à destination des établissements sanitaires de Normandie : adaptation du bâti existant pour
   améliorer sa résilience face aux épisodes de fortes chaleurs**, ARS Normandie, clôture le 23/12/2026. Mêmes raisons
   affichées. **Pertinent** : établissements de santé de Normandie.
3. **Commission des usagers (CDU) des établissements de santé : désignation des Représentants des usagers (RU)**, ARS
   Normandie, sans date. Raisons affichées : « Appel de votre région ; Ouvert à toute structure ». **Hors sujet** :
   recrutement permanent de représentants des usagers (des personnes), pas un financement de l'établissement ; gardée
   parce que la fiche cite « SSR » (piste 1).

### 10. Structure « autre », association, Pointe-à-Pitre (97110), Guadeloupe

3 appels (tous nationaux, de la Fondation de France, « ouverts à toute structure » et sans date), aucun sous 30 jours,
pas de ligne des montants. Le seul appel de la Guadeloupe dans la vitrine ne s'adresse pas à « toute structure » et
n'est donc pas retenu pour un profil indéterminé.

1. (nouvelle) **Aide aux soignants et aux aidants, poursuivons notre soutien !**, Fondation de France, sans date.
   Raisons affichées : « Appel national, ouvert à toutes les régions ; Ouvert à toute structure ». **Discutable** :
   ouvert aux structures qui interviennent auprès de personnes malades, handicapées ou vulnérables et aux aidants ;
   possible pour une association de ce secteur, pas pour toutes ; même réserve de fraîcheur que pour la MSP.
2. (nouvelle) **Humanisation des soins : accueillir et accompagner dans les lieux de soins**, Fondation de France, sans
   date. Mêmes raisons affichées. **Discutable** : équipes soignantes, patients et aidants des lieux de soins ; possible
   pour une association de patients ou d'aidants, pas pour la plupart.
3. (nouvelle) **Maladies psychiques : accès aux soins et vie sociale**, Fondation de France, sans date. Mêmes raisons
   affichées. **Discutable** : projets de repérage, de logement, d'emploi et de répit, souvent portés par des
   associations ; concerne une association de la santé mentale, rien ne dit que c'est le cas de celle-ci.

Écartées par la piste 4 : **Extension de l'Appel à Projets « Adoption des Innovations »** (ANS, jugée discutable),
**Technologies de rupture en cancérologie (TREK)** et **Labellisation de réseaux d'excellence clinique (AAC
LABREXCLI26)** (jugées hors sujet), avec 13 autres appels de recherche, dont ReSP-Ir et l'expérimentation de la CNSA
sur l'offre médico-sociale.

## Bilan

**Résultat : 9 cartes pertinentes, 10 discutables, 11 hors sujet sur 30** (8 / 7 / 15 dans la première version). Le
critère de la tâche 7.1 (« aucun hors sujet ») n'est toujours pas atteint. Quatre cas n'ont aucune carte hors sujet
(EHPAD d'Évry, IME de Marseille, centre hospitalier de Strasbourg, structure « autre » de Guadeloupe) ; le SSIAD de Lyon
et l'ESAT de Lille n'ont que des cartes hors sujet.

**La règle fait ce que disent D1 et les pistes** : les propriétés vérifiées par le test (territoire, destinataires,
champ, appel non clos, et pour un profil indéterminé aucun objet de recherche) et l'ordre « région d'abord » tiennent
pour les 30 cartes.

### Causes des 11 cartes hors sujet

| Cause | Cartes | Exemples |
|---|---|---|
| Appel d'un conseil départemental ou d'une conférence des financeurs d'un **autre département** de la même région : la règle ne connaît que la région (piste 2, laissée) | 5 | CFPPA de Haute-Savoie pour un SSIAD lyonnais ; deux appels du Pas-de-Calais et le budget participatif de la Somme pour un ESAT du Nord ; mise à l'abri des Pyrénées-Atlantiques pour une clinique bordelaise |
| **Pas un financement** : agrément, désignation de représentants des usagers, appel à communications (piste 1, demain) | 4 | hydrogéologues (Occitanie), congrès de la fragilité, représentant des usagers de la CRAL (Bretagne), CDU (Normandie) |
| **Qualification erronée** | 1 | centres-expert PRR, adressés aux CHU, classés médico-social et ouverts aux associations |
| Fiche **non qualifiée** (ni destinataires, ni objets, ni champ) : rien ne la contredit | 1 | Fonds de Transition Juste en biotechnologies (Lyonbiopôle) pour un SSIAD |

Les causes « appels de recherche pour un profil indéterminé » (3 cartes) et « type autre » (2 cartes) de la première
version ont disparu avec les pistes 4 et 3.

### Effet attendu de la piste 1 (simulation, rien d'écrit)

Calcul refait sur la vitrine figée sans les 13 fiches de `scraping/sources/fiches_non_financement.json` : les quatre
cartes « pas un financement » sont remplacées. Centre de santé de Toulouse : 31 appels, 5 sous 30 jours ; la fiche de
Promotion Santé Occitanie passe en tête, suivie de « Adoption des Innovations » (ANS, **discutable** : le porteur doit
être une structure experte des études d'usage liée à une structure de santé) et de TREK (Inserm, **hors sujet** :
équipements de recherche en cancérologie). MSP de Rennes : 4 appels ; « Aide aux soignants et aux aidants » passe en
deuxième place et « Humanisation des soins » (Fondation de France, **pertinent** sur le fond pour une équipe
pluriprofessionnelle, même réserve de fraîcheur) en troisième. SMR de Rouen : 42 appels (40 avant la lecture stricte
de la piste 3) ; la carte 3 devient « Adoption des Innovations » (**discutable**). Centre hospitalier : 50 appels (48
avant), mêmes cartes.
Décompte attendu après la piste 1 : **10 pertinentes, 12 discutables, 8 hors sujet**. Ce n'est qu'une estimation : la
base de demain aura changé (veille du lundi, tri, nouvelles fiches).

### Autres constats

- **Appels de recherche pour un profil déterminé** : la piste 4 ne vaut que pour les profils indéterminés ; un appel de
  recherche avec un autre objet (TREK : « équipement, recherche ») reste proposé à un centre de santé municipal ou à un
  SMR quand il est « ouvert à toute structure » (vu dans la simulation de la piste 1). Étendre la piste 4 aux appels
  nationaux de tout profil sans recherche serait la suite logique. `[À VALIDER — Monsieur DUCOUT]`
- **Ligne des montants** : le « Jusqu'à 30 450 000 euros annoncés » de quatre cas sur dix (six dans la première version)
  vient d'un seul appel, le partenariat transnational de recherche THCS 2027 (DGOS, page de l'ANR), appel à au moins
  trois partenaires de trois pays. La fiche extraite donne de 2 750 000 à 30 450 000 euros : cela ressemble à une
  enveloppe d'ensemble plutôt qu'à une aide par projet (non vérifié sur la page), et l'appel ne concerne ni un centre de
  santé ni une clinique (piste 6, laissée).
- **Cartes sans date** : 14 cartes sur 30 sont sans date de clôture (10 dans la première version). Pour la clinique et
  le centre hospitalier, les trois cartes sont sans date alors que 5 ou 6 appels retenus clôturent dans les 30 jours :
  la région passe avant la date (choix D1, piste 5 laissée). Pour la MSP et la structure « autre », aucun appel retenu
  n'a de date.
- **Fraîcheur** : deux cartes pertinentes sont des éditions « 2025 » sans date (Nouvelle-Aquitaine), une autre un AMI
  publié en 2022 (CPTS Bretagne), une autre un appel de la Fondation de France écrit pendant la crise sanitaire (« Aide
  aux soignants et aux aidants »), une autre une fiche publiée en juin 2025 ; elles sont peut-être closes (non vérifié).
- **Libellés des raisons** : corrigés (piste 7). La raison la plus forte, « Cite votre type d'établissement (EHPAD) »,
  est toujours la troisième de la carte 1 du cas 1 et n'est pas affichée (deux raisons seulement).
- **Financeur affiché** : « Financeur à préciser (relayé par Gérontopôle Sud) » n'apparaît plus sur les cartes de ces
  dix cas (SAFEE écartée par la piste 3) ; la fiche reste dans la vitrine.
- **Ampleur dans la vitrine** (relevés par mots des titres et des noms de financeurs, non exhaustifs) : au moins 13
  fiches de la vitrine sont des désignations de représentants, des agréments ou des appels à communications ; 38
  viennent d'un conseil départemental ou d'une conférence des financeurs.

### Pistes

1. **Fiches qui ne sont pas des financements** : préparée, à jouer le 2026-11-30 dans le bouton groupé. Les 13 fiches
   (`scraped-1a62b24759175a4f`, `3f480d0fd9c7468a`, `4b2d29f1a3498bb0`, `75f6402b634ca2ce`, `880bf7db0cd832b6`,
   `8971175309364ead`, `8b9106bd9dd7cfeb`, `9a1ed65c7fc4e18a`, `a130a1642422cb10`, `c279c0c339a898f8`,
   `dacce5df9b73d269`, `e17f9fc8688e0109`, `e76a5436455d0847`, préfixe `scraped-` omis après le premier) sont listées
   avec leur raison dans `scraping/sources/fiches_non_financement.json` ; `scripts/nettoyer_selection.py --base` les
   rejette et les archive (motif « pas un financement »), essai à blanc puis `--reel` avec sauvegarde, fiche relue par
   Monsieur DUCOUT jamais touchée. Reste à ajouter une valeur « hors financement » à la qualification.
   `[À VALIDER — Monsieur DUCOUT]`
2. **Département** : laissée en l'état (D19). Garder le département des appels départementaux dans la fiche et la
   vitrine, et le comparer aux deux premiers chiffres du code postal ; retirerait les 5 cartes de la première cause.
3. **Type « autre »** : appliquée.
4. **Profils indéterminés** : appliquée, lecture large (voir plus haut). `[À VALIDER — Monsieur DUCOUT]`
5. **Ordre des cartes** : laissée en l'état (décision D1 « la région d'abord »).
6. **Montants** : laissée en l'état.
7. **Libellés** : appliquée pour le texte ; l'ordre des raisons (« Cite votre type d'établissement » en premier) n'est
   pas fait. `[À VALIDER — Monsieur DUCOUT]`

### Ce qui reste pour la tâche 7.1

- Jouer les dix cas à l'écran sur l'émulateur et comparer les cartes affichées à ce document (prévu le 2026-11-30).
- Le critère « aucun hors sujet » demande encore la piste 1 (4 cartes, demain), la piste 2 (5 cartes) et la reprise de
  deux fiches (centres-expert PRR, Fonds de Transition Juste).

Vérifié : les dix diagnostics calculés par `diagnostiquer()` du code après les pistes 3, 4 et 7 sur la vitrine figée du
2026-11-29, date figée au 2026-11-29 (`npx vitest run src/test/diagnosticsTypes.test.ts src/utils/diagnostic.test.ts
src/utils/recommandations.test.ts src/pages/porteur/premiereArrivee.test.tsx src/pages/public/accueil.test.tsx` : 5 fichiers, 81 tests verts
après la lecture stricte de la piste 3 et les objets du compte dans la piste 4) ;
les propriétés de D1 et de la piste 4 et l'ordre « région d'abord » pour les 30 cartes ; les chiffres, les cartes et les
deux raisons affichées de ce document, tirés du même calcul ; les appels écartés par chaque piste (calcul comparé à
l'ancienne règle) ; la simulation de la piste 1 (même calcul, sans les 13 fiches) ; la description et l'éligibilité
extraites des 6 fiches des 7 cartes nouvelles, relues dans les fichiers locaux (3 par l'adresse de l'appel, 3 par le
titre).
Non vérifié ou supposé : les jugements (lecture de la session, ni relus par Monsieur DUCOUT ni par un professionnel du
secteur) ; 12 cartes de la première version rapprochées des fichiers d'extraction par le titre seulement ; les pages
officielles, non ouvertes (éditions 2025, AMI de 2022, appel de la crise sanitaire, dates peut-être closes) ; la nature
du montant de 30 450 000 euros ; l'effet réel de la piste 1 sur la base de demain ; l'affichage à l'écran (émulateur,
prévu le 2026-11-30) ; les relevés « au moins 13 » et « 38 », faits par mots des titres et des financeurs.
