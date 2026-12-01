# Feuille de route AAP Santé

Document de pilotage pour Monsieur DUCOUT (ARCADIA SASU). Mis à jour le 2026-11-29 (point 15 de la note indépendante
du jour), d'après le tableau d'avancement de `CLAUDE.md`, `CHANGELOG.md` et `REPRISE.md` ; précédente mise à jour le
2026-11-13, à la relance du projet. À relire à chaque reprise de session, avec `REPRISE.md`. Les huit grandes étapes
sont celles énoncées par Monsieur DUCOUT ; l'état est celui constaté dans le dépôt et dans la base, pas une estimation.
Point d'étape détaillé du 2026-11-13 : https://claude.ai/artifact/1JQWMY4bTGMf6P7Bkyt5nR (état réel, bilan du pilote,
freins, décisions à cocher).

```mermaid
flowchart LR
    classDef fait fill:#E1F5EE,stroke:#0F6E56,color:#085041
    classDef encours fill:#FAEEDA,stroke:#854F0B,color:#633806
    classDef afaire fill:#F1EFE8,stroke:#5F5E5A,color:#444441

    S1["1. Sources<br/>1 269 émetteurs"]:::encours
    S2["2. Pages des AAP<br/>256 sources relues le 26/11"]:::encours
    S3["3. Extraction<br/>modèle local d'abord"]:::encours
    S4["4. Veille<br/>lundi complet à prouver"]:::encours
    S5["5. Base<br/>vitrine : 298 appels ouverts"]:::encours
    S6["6. Consultation<br/>compte obligatoire"]:::fait
    S7["7. Espace candidat<br/>codé, à vérifier"]:::encours
    S8["8. Espace financeur<br/>démo 9/9 sur émulateurs"]:::encours

    S1 --> S2 --> S3 --> S4
    S4 --> S5 --> S6 --> S7 --> S8
```

Légende : vert = fait et vérifié par Monsieur DUCOUT, orange = écrit, en partie vérifié, gris = à faire.

Mesure du 2026-11-13 (deux mesures indépendantes, cahier des charges et code), non refaite depuis : environ 10 % du
produit complet fini et vérifié par Monsieur DUCOUT, environ 55 % écrit mais pas encore vérifié, environ 35 % pas
commencé. Note indépendante du 2026-11-29 : B-, 13,2 sur 20, 57 constats confirmés dont 7 importants
(`openspec/changes/troisieme-passe-niveau-a/notation_2026-11-29.json`). Corrigés en local le jour même, par des tests
ciblés : points 1, 2, 4 à 7, 9, 10, 12, 13, la documentation (15) et les parties sans règles ni poussée des points 11
et 14. Restent : le point 3 et la coupure des écritures d'un compte suspendu (point 11), sur l'émulateur le
2026-11-30 ; la poussée du point 14 (bouton de 19 h) ; le point 8, preuve d'un lundi complet, le 2026-11-30.

Changements OpenSpec au 2026-11-29 : 68 ouverts, aucun avec toutes ses cases cochées, donc aucun archivé (choix D15 :
un changement dont il ne reste que la vérification de Monsieur DUCOUT n'est pas archivé). 43 n'attendent plus que sa
vérification, 6 sa vérification et une mise en ligne sur son accord, 19 ont encore du travail (liste en fin de
document).

## État par étape (2026-11-29)

| Étape | Fait et vérifié par lui | Écrit, à vérifier | Pas commencé |
|---|---|---|---|
| 1. Sources | Registre des émetteurs (1 269, compte du 2026-11-29) | Fondations 365 / 664, conférences des financeurs 75 / 102, cancéropôles, pôles, gérontopôles ; 72 pages ciblées par les séances (`page_ciblee`) | Pages d'appels des 336 fondations ajoutées ; 299 fondations sans site (comptes du 2026-11-13) |
| 2. Pages des AAP | 257 pages jugées à l'écran le 2026-10-13 | Pages à un seul appel, sites en anglais, sites modernes ; pages anti-robot et « accès refusé » écartées à la collecte (2026-11-26) ; veille du 2026-11-26 : 256 sources relues, 22 en erreur ou sans lien lisible (`scraping/VEILLE.md`) | 927 sources sans page suivie ; 10 pages mortes (comptes du 2026-11-13) |
| 3. Extraction | Mesure des modèles gratuits (seuil non atteint) | Modèle local par défaut depuis le 2026-11-19 (extraction, contrôle et qualification de la veille, 20 textes par passage depuis le 2026-11-27) ; Haiku seulement sur sa demande ; PDF des conférences des financeurs lus par Haiku le 2026-11-16 (65 fiches nouvelles, 0,589 euro) ; chaîne locale des PDF commencée le 2026-11-20 (72 PDF sur 278) ; encart recopié écarté (2026-11-29) ; échecs du modèle comptés par la veille (2026-11-29) | Autres familles publiées en PDF (309 liens) ; lecture des PDF par la veille du lundi |
| 4. Veille | — | Lundi 16 novembre terminé sans intervention, bilan par courriel ; lundi 23 novembre coupé (poste arrêté à 10 h 13, aucun courriel) ; reprise du 26 novembre arrêtée pendant la qualification, rattrapée les 27 et 29 novembre ; corrections de la chaîne du lundi (22/11, 29/11) | Lundi 30 novembre complet après les corrections (tâche 2.2 de `troisieme-passe-niveau-a`, constat du 2026-12-01 : lancé à 9 h 45 au démarrage du poste, « Veille terminee » à 12 h 18 sans intervention, bilan envoyé, une étape en échec partiel dite honnêtement) ; réparation automatique des robots |
| 5. Base | Import, financeurs, territoires ; 339 verdicts du 2026-10-22 | Tri automatique de la file depuis le 2026-11-18 ; relecture du champ appliquée sur son accord le 2026-11-26 (445 fiches en ligne) ; hors champ écarté d'office et relais jamais financeur (2026-11-26) ; 17 fiches de l'encart archivées sur son accord (2026-11-29) ; vitrine du 2026-11-29 : 298 appels ouverts, 121 financeurs ; mesure d'exactitude sur 30 fiches (110 / 120, 0 date inventée, 2026-11-16) | Relecture de 10 fiches de la mesure par lui (`scraping/EXACTITUDE.md`) |
| 6. Consultation | Recherche et fiche d'appel | Appels clos masqués par défaut (en ligne le 2026-11-13), filtres, recherche guidée, favori (cœur), diagnostic de l'accueil (en ligne le 2026-11-29) ; fiches publiées lues une fois par session (2026-11-29, non en ligne) | Liste « Mes favoris » |
| 7. Espace candidat | Accès administrateur | Inscription, essai de 14 jours imposé (en ligne le 2026-11-29), profil, tableau de bord, candidature, candidature sur le site officiel et suivi, alertes des recherches, recommandations depuis le profil, textes réutilisables, messagerie par candidature (2026-11-27), export des données et suppression du compte ; candidature depuis un PDF (attend l'ouverture de la facturation Blaze) | Aide à la rédaction, paiement (Stripe non branché) |
| 8. Espace financeur | — | Page Financeurs, tableau de bord, candidatures reçues, saisie d'un appel validée par l'administrateur, bouton « Clôturer », avis visible du candidat ; démonstration 9 / 9 jouée par la session sur les émulateurs (2026-11-16) | Notation des candidatures par l'IA (fonctions serveur non déployées), travail en équipe |

## Plan de quatre semaines (accepté le 2026-11-13, sans testeurs)

| Semaine | Livraison | Critère vérifiable par Monsieur DUCOUT | État au 2026-11-29 |
|---|---|---|---|
| 1 (16 au 22 novembre) | Doublons corrigés et rejetés ; veille autonome ; appels clos masqués ; pages légales à jour ; feuille de route à jour | Le journal de la veille du 23 novembre va jusqu'à « Veille terminee » sans intervention et le bilan arrive par courriel | Livraisons faites. Critère atteint le 16 novembre, manqué le 23 novembre (poste arrêté à 10 h 13, veille coupée pendant la collecte) |
| 2 (23 au 29 novembre) | Recommandations depuis le profil, avec la raison ; lecture des appels en PDF (sur devis) ; fiches plus complètes | Sur 20 recommandations tirées au sort, au moins 18 jugées pertinentes | Recommandations codées ; critère non atteint (avis de la session : environ 4 sur 20 le 16 novembre, au mieux 12 sur 20 après le resserrement du 19 novembre, `docs/TIRAGE_RECOMMANDATIONS.md`). PDF des conférences lus ; chaîne locale des PDF commencée |
| 3 (30 novembre au 6 décembre) | Parcours candidat complet, documents réutilisables, alertes ; candidature depuis un PDF si Blaze est ouvert | Parcours joué en 20 minutes sans page vide ni erreur | En avance : parcours joué par la session avec un compte neuf (2026-11-16), textes réutilisables (2026-11-19), alertes des recherches (2026-11-16) ; candidature depuis un PDF en attente de la facturation ; critère à jouer par lui |
| 4 (7 au 13 décembre) | Espace financeur complet, droits RGPD, mesure d'exactitude sur 30 fiches, liste « prêt pour testeurs » | Démonstration financeur à 9 étapes sur 9 ; décision d'inviter ou non trois testeurs | En avance : démonstration 9 / 9 sur les émulateurs, export et suppression du compte, mesure d'exactitude, `docs/PRET_POUR_TESTEURS.md` (2026-11-16) ; démonstration à jouer par lui ; testeurs : « pas de test » pour le moment (2026-11-13) |

Méthode de vérification proposée : une séance guidée de 30 minutes par semaine, par parcours, préparée et jouée d'abord
par la session sur les émulateurs ; au plus trois chantiers en attente de sa vérification à la fois.

## Chantiers programmés

| Chantier | Inscrit le | Pourquoi | Ce qu'il faudra trancher |
|---|---|---|---|
| Pièces jointes des appels | 2026-10-23 | Copies retirées du site le 2026-11-13 (redéploiement vérifié) ; la fiche renvoie au document d'origine ; décision 23 du 2026-11-19 : textes réutilisables d'abord, pièces jointes à l'ouverture de Blaze | Rediffuser ou seulement lier ; stockage des fichiers (aux États-Unis, région US-CENTRAL1, vide) |
| Lecture des appels publiés en PDF | 2026-11-13 | 23 départements couverts ne publient l'appel qu'en PDF (estimation) ; conférences des financeurs lues le 2026-11-16 ; décision 33 du 2026-11-19 : la suite par le modèle local, à zéro euro | Bornes de lecture (question 18 de `docs/A_VALIDER.md`) |
| Troisième passe vers un A | 2026-11-27 | Note du 2026-11-29 : B-, 13,2 sur 20 | Règles d'accès des candidatures et des comptes suspendus (points 3 et 11), à jouer sur l'émulateur le 2026-11-30 puis à mettre en ligne sur son accord ; contradictions de `CLAUDE.md` proposées dans `REPRISE.md` (choix D15) |

## Chemin critique

La veille autonome (étape 4) alimente tout le reste ; elle doit tenir deux lundis de suite avant d'élargir les sources.
Au 2026-11-29, un seul lundi complet est prouvé (le 16 novembre) ; le 2026-12-01, un second (le 30 novembre, après
les corrections de la chaîne), mais pas deux lundis de suite (le 23 novembre a été coupé). Le développement de l'application (étapes 7 et 8)
avance en parallèle. Les vérifications de Monsieur DUCOUT sont le goulet : sans elles, aucun chantier n'est rangé.

## Décisions structurantes (rappel)

- Délégation permanente (2026-11-13) : 0,50 euro par semaine d'appels Haiku au plus, devis et plafond obligatoires,
  arrêt avant 4,50 euros de cumul ; commit et push en fin de changement. Depuis le 2026-11-18 (« oui ok change la phrase
  de délégation ») : une fiche que le contrôle du modèle juge bonne, sans doute, est publiée ; les doublons sûrs sont
  rejetés après sauvegarde ; seules les fiches douteuses vont dans sa file (`scripts/trier_file.py`, lancé par la veille). Tout le reste (dépense au-delà, mise en ligne, suppression, changement de schéma) sur son accord.
- Modèle local d'abord (2026-11-19, écrit dans `CLAUDE.md` le 2026-11-21) : tout traitement en lot non urgent tourne sur
  le modèle local (`qwen3:8b`), à zéro euro, même lent ; l'API payante (Haiku) n'est utilisée que s'il la demande, ou si
  le modèle local échoue à une mesure, chiffres à l'appui. `[À VALIDER — Monsieur DUCOUT : la délégation de 0,50 euro
  par semaine (ligne précédente) reste-t-elle ouverte sans demande de votre part ? Selon la ligne du 2026-11-13 de
  docs/A_VALIDER.md, elle ne prend effet qu'une fois écrite par vous dans CLAUDE.md, ce qui n'est pas le cas au
  2026-11-29.]`
- Recherche et fiches réservées aux comptes connectés depuis le 2026-10-20 (décision de Monsieur DUCOUT, vérifié dans
  `app/src/App.tsx` le 2026-11-29 ; la spécification `consultation-aap-scrapes` dit encore « sans compte », à mettre à
  jour selon son choix F du point d'étape).
- Pas de testeurs avant que la plateforme soit assez développée (2026-11-13).
- Chaque évolution passe par un changement OpenSpec, vérifié par Monsieur DUCOUT, puis archivé ; un changement dont il ne
  reste que sa vérification n'est pas archivé (choix D15 du 2026-11-29).

## Changements OpenSpec ouverts (relevé du 2026-11-29)

Relevé des cases de chaque `openspec/changes/*/tasks.md`, confirmé par `openspec list` ; aucune case cochée par ce
relevé.

- N'attendent plus que sa vérification (43) : `acces-administration`, `administration-controle`,
  `alertes-recherches-sauvegardees`, `appels-clos-masques`, `connecteur-funding-tenders`, `corrections-chaine-du-lundi`,
  `corrections-relecture`, `decouverte-mots-cles`, `decouverte-shadow-dom`, `doublons-appels-distincts`,
  `doublons-file-a-valider`, `doublons-numero-axe`, `emulateurs-parcours-connectes`, `export-donnees-personnelles`,
  `extraction-api-v4`, `famille-conferences-des-financeurs`, `familles-relais-regionaux`, `filtres-recherche`,
  `financeur-reel-des-relais`, `fraicheur-dates-collecte`, `liste-demarrage`, `lot-0-assainissement`,
  `mention-relecture-fiches`, `mentions-legales-decisions`, `mesure-exactitude-30-fiches`, `navigation-et-pages-publiques`,
  `organisation-donnees-validees`, `page-ciblee-par-la-session`, `pages-a-un-seul-appel`, `parcours-candidat-jour-1`,
  `parcours-integration`, `profil-et-edition-aap`, `purge-compteur-diagnostics`, `qualification-appels`,
  `recherche-guidee`, `rejet-des-doublons`, `rejeu-collecte-veille`, `suivi-couts-externes`, `suivi-testeurs`,
  `validation-manuelle-aap`, `veille-autonome`, `veille-modele-local`, `verification-assistee-haiku`.
- Sa vérification et une mise en ligne sur son accord, case non cochée même quand la mise en ligne a peut-être eu lieu
  (6) : `candidature-site-officiel`, `parcours-candidat-sans-impasse`, `publication-appel-financeur`,
  `recommandations-profil`, `regles-role-protege`, `suivi-candidature-externe`.
- Encore du travail de la session ou un geste de lui autre qu'une vérification (19) : `candidature-depuis-pdf`,
  `comparaison-moteurs-50-pages`, `connecteur-appelsprojetsrecherche`, `degel-application-complete`, `diagnostic-public`,
  `encart-repete`, `extraction-locale-globale`, `filtre-champ-sante`, `financeur-vendable`, `lecture-pdf-appels`,
  `lecture-pdf-locale`, `lectures-publier-couts`, `mise-en-ligne-testeurs`, `niveau-a`, `recherche-page-aap-par-source`,
  `registre-par-annuaires`, `suppression-compte`, `textes-reutilisables`, `troisieme-passe-niveau-a`.

## Historique des mises à jour

- 2026-11-29 : état par étape remis à jour (point 15 de la note du jour) ; colonne d'état ajoutée au plan de quatre
  semaines ; troisième passe ajoutée aux chantiers ; relevé des changements OpenSpec ouverts.
- 2026-11-13 : relance du projet ; état par étape remesuré, plan de quatre semaines, chantier PDF ajouté.
- 2026-10-13 (soir) : étape 2 repassée « à valider à la main » : les pages gardées n'avaient jamais été vues par un humain.
- 2026-10-13 : création.
