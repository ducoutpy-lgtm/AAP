# Brief pour Claude Code : changement `diagnostic-public`

Rédigé le 2026-11-27 pour Monsieur DUCOUT (ARCADIA SASU), à partir de l'analyse produit du même jour
(rapport : https://claude.ai/artifact/93NkPF5v77jjqZ6RS47EQY). Ce fichier est un cahier de demande, pas une
spécification : la spécification sera le changement OpenSpec que la séance écrira.

## 0. Comment utiliser ce fichier

Ouvrir Claude Code dans le dossier `AAP`, puis coller :

```
Lis CLAUDE.md, REPRISE.md, puis docs/BRIEF_DIAGNOSTIC_PUBLIC_2026-11-27.md.
Vérifie d'abord la section 9 du brief (points non vérifiés) et fais la tâche 1 (décompte) sans rien coder.
Montre-moi le résultat, puis lance /opsx:propose "diagnostic-public" avec les scénarios de la section 6.
N'écris aucun code avant mon accord sur la proposition.
```

Ne pas démarrer tant que la vague en cours de la troisième passe (`REPRISE.md`, entrée du 2026-11-27, 16 h 50)
n'est pas commitée : `git status` doit être propre.

## 1. But et hypothèse

But : qu'un visiteur voie la valeur du produit avant de créer un compte.

Constat lu dans le dépôt le 2026-11-27 :
- la recherche et les fiches exigent un compte (`app/src/App.tsx`, routes `/aap/search` et `/aap/:aapId` sous
  `ProtectedRoute`, décision du 2026-10-20) ;
- l'accueil n'affiche ni chiffre ni exemple d'appel (`app/src/pages/public/LandingPage.tsx`) ;
- après l'inscription, il faut un accueil et trois écrans avant de voir un appel
  (`app/src/pages/onboarding/ParcoursIntegrationPage.tsx`) ;
- 5 comptes et 0 retour de testeur au 2026-11-13 (`REPRISE.md`).

Hypothèse à tester : si un visiteur obtient, en trois réponses et sans compte, le nombre d'appels ouverts pour sa
structure et trois appels nommés, alors la part de visiteurs qui créent un compte et ouvrent une fiche le jour même
augmentera, car la preuve de valeur passe avant l'effort d'inscription.

## 2. Décisions de Monsieur DUCOUT (2026-11-27)

| Question | Réponse |
|---|---|
| Montrer trois titres d'appels sans compte | Oui |
| Mention « Gratuit pendant la période de test, sans carte bancaire. » à la place de « 14 jours d'essai » sur le diagnostic | Oui |
| Test à cinq personnes | Reporté (« on verra plus tard ») ; un testeur existe déjà |

La recherche complète et les fiches restent réservées aux comptes : la décision du 2026-10-20 n'est pas remise en cause.

## 3. Périmètre

Dans le changement :
- formulaire du diagnostic et bloc de résultat sur l'accueil ;
- document public `statistiquesPubliques/vitrine`, écrit par un script après la veille du lundi ;
- reprise des réponses à l'inscription, parcours d'intégration réduit à un écran dans ce cas, arrivée sur la
  recherche filtrée ;
- corrections de l'accueil (deux promesses inexactes, carte administrateur, bandeau de chiffres) ;
- compteur anonyme des diagnostics et sa ligne dans `/admin/testeurs`.

Hors du changement (ne pas commencer) :
- requalification des fiches et réglage des recommandations (question 29 b) ;
- ouverture de la recherche sans compte ;
- paiement, issue de fin d'essai ;
- pages publiques par région, rapport par établissement ;
- tout changement du schéma `AapNormalized` ou du type `AAP`.

## 4. Conception

```mermaid
flowchart LR
    V[Visiteur sans compte] --> F[Accueil : 3 réponses]
    F -->|1 lecture : statistiquesPubliques/vitrine| R[Résultat : décompte + 3 appels]
    R --> I[Inscription, réponses reprises]
    I --> P[Intégration : 1 écran]
    P --> L[Recherche filtrée : vos N appels]
    F -.->|création seule| D[(diagnostics : compteur anonyme)]
    S[Veille du lundi] -->|scripts/publier_vitrine.py| DOC[(statistiquesPubliques/vitrine)]
```

### 4.1 Parcours

1. Accueil : type d'établissement, statut, code postal ; bouton « Voir mes appels ».
2. Résultat sur la même page : nombre d'appels ouverts, échéances sous 30 jours, montants connus, trois cartes.
3. « Créer mon compte et voir les N appels » : les réponses sont gardées dans la mémoire de session du navigateur
   (`sessionStorage`), jamais dans l'adresse.
4. Inscription, puis un seul écran d'intégration : réponses reprises, nom de la structure, conditions générales.
   L'écran des offres n'est pas imposé dans ce cas.
5. Arrivée sur `/aap/search` avec les filtres du profil, et non sur le tableau de bord.

Sans diagnostic préalable, l'inscription et le parcours à trois écrans restent inchangés.

### 4.2 Règles métier

- Appel compté : publié, validé (`validation.statut == 'validee'`), non clos ; territoire égal à la région du visiteur
  ou `france` ; champ cohérent avec le type d'établissement ; destinataires compatibles avec le statut ou « tous ».
- Appel écarté : destinataires qui contredisent le statut ; appel national qui ne finance que de la recherche.
- Ces règles existent déjà dans `app/src/utils/recommandations.ts` (`evaluerAppel`, types `ProfilReco` et
  `AppelReco`). Les réutiliser ; ne pas en écrire une seconde version, ni en TypeScript ni en Python. Pourquoi :
  deux copies d'une règle divergent (cas déjà rencontré entre `recherche.ts` et `alertes.py`).
- Le diagnostic n'a pas d'« objets du projet » : ne pas appliquer le seuil de points tel quel sans le vérifier ;
  proposer dans `design.md` la règle exacte (critères fermés seulement) et la faire valider.
- Trois appels montrés : ceux de la région d'abord, puis les nationaux ; à rang égal, la clôture la plus proche ;
  une fiche sans date en dernier.
- Une lecture Firestore par diagnostic : le navigateur lit le seul document `statistiquesPubliques/vitrine` et calcule.
  Pourquoi : le quota gratuit (50 000 lectures par jour) a été épuisé le 2026-11-26 ; une page de recherche lit
  plusieurs centaines de documents.
- Aucun chiffre inventé : la ligne des montants n'apparaît que si trois appels au moins ont un montant connu, et elle
  dit sur combien d'appels elle porte.

### 4.3 Cas limites

| Cas | Comportement attendu |
|---|---|
| Aucun appel | Message « Aucun appel », bouton de création de compte conservé |
| Un à trois appels | Tous montrés, pas de bloc verrouillé |
| Code postal d'outre-mer (97, 98) ou corse (20) | Région déduite par `regionDepuisCodePostal` ; à vérifier (voir question 41 de `docs/A_VALIDER.md`) |
| Code postal invalide | Message d'erreur sous le champ, pas de calcul |
| Document `vitrine` publié depuis plus de dix jours | La date reste affichée ; la mention « mis à jour chaque lundi » disparaît |
| Lecture en échec ou quota épuisé | Message « Diagnostic indisponible », bouton de création de compte conservé |
| Visiteur déjà connecté | Le bouton ouvre la recherche filtrée |
| Type « autre » ou statut sans destinataire déduit | Compter les appels ouverts à toute structure, et le dire dans la raison |

### 4.4 Données

| Donnée | Contenu | Emplacement | RGPD |
|---|---|---|---|
| Liste compacte | Par appel ouvert : identifiant, titre, financeur, clôture, montant maximal, territoires, destinataires, champ ; date de publication du document | `statistiquesPubliques/vitrine` (lecture publique déjà permise par `app/firestore.rules`, écriture par la clé de service) | Aucune donnée personnelle |
| Compteur anonyme | Type, statut, région, nombre d'appels trouvés, jour | Nouvelle collection `diagnostics`, création seule, lecture par l'administrateur | Ni identifiant, ni code postal, ni adresse IP ; pas de cookie |
| Réponses du visiteur | Type, statut, code postal | `sessionStorage` | Effacées à la fermeture de l'onglet |
| Origine du compte | Marque « diagnostic » | À décider dans `design.md` : `users/{uid}` n'accepte du propriétaire que cinq champs (`app/firestore.rules`, règle de mise à jour) ; préférer un emplacement qui n'ouvre pas cette règle | Mention à ajouter à la page Confidentialité si un champ nouveau est conservé |

Référence RGPD : DPO = Monsieur DUCOUT ; AIPD reportée après le MVP. Mettre à jour `ConfidentialitePage.tsx` si le
compteur anonyme ou la marque d'origine le justifient, et le signaler dans le compte rendu.

## 5. Textes d'interface (à reprendre tels quels)

| Emplacement | Texte |
|---|---|
| Titre de l'accueil | Quels appels à projets pour votre établissement ? |
| Sous-titre | Trois réponses, vingt secondes, sans compte : nous vous montrons les appels ouverts en santé et médico-social qui concernent votre structure. |
| Bandeau de chiffres | {appels} appels ouverts · {financeurs} financeurs suivis · mis à jour le {date} |
| Champ 1 | Type d'établissement |
| Champ 2 | Statut de la structure |
| Champ 3 | Code postal de l'établissement |
| Aide du champ 3 | Il sert à trouver votre région. Il n'est pas enregistré. |
| Bouton | Voir mes appels |
| Titre du résultat | Pour votre structure ({type}, {région}) : {N} appels ouverts |
| Ligne échéances | {X} clôturent dans les 30 jours |
| Ligne montants | Jusqu'à {Y} euros annoncés (montant connu pour {k} appels sur {N}) |
| Ligne sans date | {S} sans date de clôture précisée par le financeur |
| Carte, raison | Pourquoi cet appel : {raison 1} ; {raison 2} |
| Carte, sans date | Date de clôture non précisée |
| Bloc verrouillé | Et {N moins 3} autres appels. Créez votre compte pour les voir tous et recevoir les nouveaux chaque lundi. |
| Bouton principal | Créer mon compte et voir les {N} appels |
| Lien secondaire | Déjà un compte ? Se connecter |
| Mention sous le bouton | Gratuit pendant la période de test, sans carte bancaire. |
| Source et fraîcheur | Chiffres du {date}. Source : sites officiels des financeurs, fiches contrôlées. |
| Aucun appel | Aucun appel ouvert ne correspond aujourd'hui à votre structure ({type}, {région}). La veille tourne chaque lundi : créez votre compte pour être prévenu dès qu'un appel paraît. |
| Un à trois appels | Créez votre compte pour ouvrir les fiches et recevoir les prochains appels chaque lundi. |
| Code postal invalide | Code postal à cinq chiffres attendu (exemple : 91000). |
| Diagnostic indisponible | Le diagnostic est momentanément indisponible. Vous pouvez créer votre compte : la recherche complète vous attend. |
| Intégration, réponses reprises | Nous avons repris vos réponses : {type}, {statut}, {région}. Il manque le nom de votre structure. |
| Première arrivée | Vos {N} appels. Vous recevrez les nouveaux chaque lundi par courriel ; réglage dans Mon profil. |
| Accueil, carte Alertes (correction) | Chaque lundi, un courriel avec les nouveaux appels qui correspondent à votre structure et à vos recherches sauvegardées. |
| Accueil, carte Candidature (correction) | Candidatez sur le site officiel du financeur et suivez tous vos dossiers au même endroit. |

Autres corrections de l'accueil :
- retirer la carte « J'administre la plateforme » du haut de page, lien « Administration » dans le pied de page ;
- garder la carte « Je finance des projets » sous le diagnostic ;
- le bandeau de chiffres lit `statistiquesPubliques/accueil` (déjà écrit par `scripts/publier_chiffres.py`) ou le
  document `vitrine` : une seule lecture au total si possible ;
- les mentions « 14 jours d'essai » du reste de l'accueil et de la page Tarifs : ne pas y toucher sans le demander
  (la décision ne porte que sur le diagnostic). `[À VALIDER — Monsieur DUCOUT]`

## 6. Scénarios à écrire dans la spec et à rejouer

- QUAND un visiteur sans compte choisit « EHPAD », un statut public et saisit 91000, ALORS la page affiche un nombre
  d'appels pour l'Île-de-France et au plus trois cartes, avec une seule lecture Firestore et aucune lecture de la
  collection `aap`.
- QUAND aucun appel ne correspond, ALORS le message « Aucun appel » s'affiche et le bouton de création de compte reste.
- QUAND le visiteur crée son compte après un diagnostic, ALORS l'intégration tient en un écran et le profil
  enregistré porte le type, le statut et la région donnés.
- QUAND un visiteur s'inscrit sans diagnostic, ALORS le parcours à trois écrans est inchangé.
- QUAND un appel est « Proposée », « à corriger », rejeté ou clos, ALORS il n'est ni dans le document `vitrine` ni
  dans le décompte.
- QUAND moins de trois appels ont un montant connu, ALORS la ligne des montants n'est pas affichée.
- QUAND un compte non administrateur tente de lire, modifier ou supprimer un document de `diagnostics`, ALORS la
  règle refuse ; QUAND un visiteur crée un document avec une clé hors liste, ALORS la règle refuse.
- QUAND la lecture du document `vitrine` échoue, ALORS le message « Diagnostic indisponible » s'affiche et l'accueil
  reste utilisable.

## 7. Tâches, dans l'ordre

Une modification à la fois : la faire, la prouver, la faire valider, puis la suivante.

| N° | Tâche | Priorité | Effort estimé | Preuve attendue |
|---|---|---|---|---|
| 1 | Compter, sur les fichiers locaux (sans balayer la collection `aap`), les appels ouverts par région et par statut | P0, avant tout code | 1 h | Tableau collé dans le compte rendu ; critère : résultat non vide pour 80 % des couples région et statut |
| 2 | `/opsx:propose "diagnostic-public"` : `proposal.md`, `specs/`, `design.md`, `tasks.md` | P0 | 1 h | Accord de Monsieur DUCOUT sur la proposition |
| 3 | Fonction pure `app/src/utils/diagnostic.ts`, qui réutilise `recommandations.ts` | P0 | 3 h | Tests Vitest en échec, puis verts |
| 4 | `scripts/publier_vitrine.py`, ajouté à `scraping/veille.cmd` à côté de `publier_chiffres.py` | P0 | 3 h | Tests pytest ; document lu sur l'émulateur ; taille du document mesurée |
| 5 | Composant du diagnostic et du résultat sur l'accueil, textes de la section 5 | P0 | 5 h | Tests Testing Library ; parcours sur l'émulateur |
| 6 | Reprise des réponses à l'inscription, intégration à un écran, arrivée sur la recherche filtrée | P0 | 3 h | Parcours complet joué avec un compte neuf sur l'émulateur |
| 7 | Corrections de l'accueil | P1 | 1 h | Lecture de la page |
| 8 | Collection `diagnostics` : règle, tests de règles, ligne dans `/admin/testeurs` | P1 | 3 h | `npm run test:rules` vert |
| 9 | Dix diagnostics types joués à l'écran : aucun appel hors sujet parmi les trois montrés | P0 | 1 h | Liste des dix cas et des appels montrés |
| 10 | Mise en ligne (hébergement, règles, premier document `vitrine`) | P0, sur accord écrit | 30 min | Nom du fichier servi, lecture du document |

Total estimé : environ 21 heures (estimation, non mesurée).

## 8. Règles du dépôt à respecter (rappel de `CLAUDE.md`)

- OpenSpec avant le code ; scénarios rejoués par la séance avec preuve visible avant de dire « ça marche ».
- Un test en échec avant chaque correction de comportement.
- Parcours connectés joués sur les émulateurs (`npm run emulateurs`, `npm run dev:emulateurs`, port 3001).
- `npm run lint`, `npm run build`, `npm test`, `npm run test:rules`, tests Python, `ruff` et `mypy` verts.
- Aucune mise en ligne, aucun déploiement de règles, aucune écriture sur le vrai projet sans le « oui » écrit de
  Monsieur DUCOUT.
- Aucune dépense d'API : ce changement n'appelle aucun modèle.
- Ne pas balayer la collection `aap` sans besoin (quota de lectures).
- Français, pas d'emojis dans les fichiers, « Monsieur DUCOUT » et « ARCADIA SASU » dans les livrables.
- Contraintes d'interface : `Button` (`primary`, `secondary`, `danger`, `ghost`), `Badge` (`primary`, `success`,
  `warning`, `error`, `gray`).
- Compte rendu terminé par « Vérifié : ... » et « Non vérifié ou supposé : ... ».

## 9. Points non vérifiés, à contrôler par la séance avant de coder

Le rapport du 2026-11-27 a été écrit à la lecture du code, sans jouer l'application ni lire la base.

1. `evaluerAppel` donne-t-elle un résultat utilisable avec un profil sans `objetsProjet` ? Sinon, quelle règle fermée
   proposer ?
2. `regionDepuisCodePostal` traite-t-elle les codes 97, 98 et 20 ?
3. Le script du lundi peut-il produire la liste compacte sans relire toute la base ? `alertes.py --candidats` lit déjà
   les fiches visibles : réutiliser cette lecture si possible.
4. Taille réelle du document `vitrine` (limite Firestore : 1 Mo ; estimation 110 Ko pour 450 appels).
5. La règle `match /statistiquesPubliques/{docId}` couvre-t-elle bien un nouveau document sans modification ?
6. Où marquer l'origine « diagnostic » sans ouvrir la règle de mise à jour de `users` ?
7. Le quota d'écritures gratuit suffit-il au compteur anonyme, et comment borner un abus (clés et valeurs fermées) ?
8. Un outil de mesure d'audience existe-t-il sur le site ? Aucun n'a été vu ; non vérifié.
9. Nombre d'appels ouverts aujourd'hui : 450 fiches visibles au 2026-11-18 d'après `REPRISE.md`, non relu depuis.

## 10. Mesures à rendre lisibles dans `/admin/testeurs`

| Indicateur | Source | Seuil proposé |
|---|---|---|
| Taux d'activation : diagnostics suivis d'un compte créé et d'une fiche ouverte dans les 24 heures | `diagnostics`, marque d'origine, journal (action « fiche ») | 15 % |
| Comptes créés après un résultat non vide | `diagnostics`, marque d'origine | 20 % |
| Part des diagnostics sans résultat | `diagnostics` | moins de 15 % |

Seuils proposés par l'analyse, non validés. `[À VALIDER — Monsieur DUCOUT]`
Le test à cinq personnes est reporté ; un testeur existe déjà. Ne préparer ni envoi ni invitation dans ce changement.

## 11. Compte rendu attendu en fin de changement

- Ce qui est fait, avec la commande et son résultat pour chaque preuve.
- Ce qui reste à la charge de Monsieur DUCOUT (vérification à l'écran, accord de mise en ligne).
- Les écarts à ce brief, chacun avec sa raison.
- Les lignes « Vérifié : ... » et « Non vérifié ou supposé : ... ».
