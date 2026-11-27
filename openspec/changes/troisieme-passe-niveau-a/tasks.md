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
- [ ] 1.2 (4) En-têtes de sécurité dans `app/firebase.json`.
- [ ] 1.3 (9) Mot de passe de 8 caractères au moins à l'inscription.
- [ ] 1.4 (10) Dépendances de développement vulnérables (vite, vitest).
- [ ] 1.5 (8) Essai de 14 jours : question à Monsieur DUCOUT.

## 2. Chaîne du lundi

- [ ] 2.1 (2, 3) `veille.cmd` : dossier `logs` créé, codes d'erreur notés, bilan honnête.
- [ ] 2.2 (1) Preuve d'exécution complète (veille du 26/11, reprise du 27/11, rattrapage).

## 3. Interface

- [ ] 3.1 (11) Contraste des textes d'erreur et des textes gris.
- [ ] 3.2 (12) Fenêtres natives `confirm()` et `prompt()` remplacées par une fenêtre de l'application.
- [ ] 3.3 (13) Échec d'un favori annoncé à l'écran.

## 4. Code

- [ ] 4.1 (14) Types redéfinis dans les pages.
- [ ] 4.2 (15) Fichiers trop longs (`ManageAAPsPage.tsx`, `echantillon.py`).
- [ ] 4.3 (16) Règle `react-hooks/exhaustive-deps` rétablie ; `functions/` linté.
- [ ] 4.4 (17) Messages de journal en français.

## 5. Outillage et tests

- [ ] 5.1 (18) Intégration continue et mesure de couverture.
- [ ] 5.2 (19) mypy sur les scripts lancés par la veille.
- [ ] 5.3 (20) Pages rendues en test, avertissements `act()`, test du relais sans les vrais fichiers.

## 6. Scripts de jonction

- [ ] 6.1 (21) Écritures en base sur `--reel` seulement.
- [ ] 6.2 (22) Chemin Storage de l'import.
- [ ] 6.3 (23) Comptes de test exclus des chiffres publics.

## 7. Documentation et clôture

- [ ] 7.1 (24, 25) `CLAUDE.md` et `app/README.md` corrigés.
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
