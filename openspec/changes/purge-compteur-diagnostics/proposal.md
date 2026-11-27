# Proposal

## Why

La page Confidentialité promet de garder les lignes du compteur des diagnostics de l'accueil (collection `diagnostics`,
changement `diagnostic-public`, décision D7) un an au plus. Aucune suppression n'existe : la promesse reposait sur un
geste manuel annuel (constat C3 de la relecture du 2026-11-27). Décision de Monsieur DUCOUT du 2026-11-28 (question 56,
relayée par la séance de pilotage) : « Un script, lancé par la veille (Recommandé) », libellé lu : « La recherche du
lundi efface d'elle-même ce qui a plus d'un an. Vous n'avez rien à vous rappeler, et la promesse est tenue. »

## What Changes

- Nouveau script `scripts/purger_diagnostics.py` : supprime les lignes de `diagnostics` créées il y a plus de 365 jours.
  Essai à blanc par défaut (nombre de lignes concernées, rien d'effacé) ; `--reel` efface. Pourquoi un script Python
  `firebase-admin` : même outil que `publier_chiffres.py`, déjà lancé par la veille, et les règles Firestore interdisent
  toute suppression depuis l'application.
- `scraping/veille.cmd` lance ce script avec `--reel` chaque lundi, après les chiffres publics ; un échec est noté au
  journal comme les autres étapes.
- Page Confidentialité : la phrase « supprimées à la main par l'éditeur, une fois par an » devient une suppression
  automatique chaque lundi.

## Capabilities

### New Capabilities

- `conservation-compteur-diagnostics` : durée de conservation des lignes du compteur des diagnostics et leur
  suppression automatique par la veille.

### Modified Capabilities

Aucune : le contenu des lignes et leur écriture (changement `diagnostic-public`) ne changent pas.

## Hors périmètre

Durée de conservation du journal d'usage et des journaux de connexion (même promesse d'un an, sans suppression
automatique non plus : à traiter à part si Monsieur DUCOUT le demande) ; règles Firestore (inchangées : l'application ne
supprime rien) ; sauvegarde avant suppression (elle garderait les lignes au-delà de la durée promise).

## Impact

- Scripts : `scripts/purger_diagnostics.py` (nouveau), son test `scripts/tests/test_purger_diagnostics.py`.
- Chaîne du lundi : `scraping/veille.cmd`.
- Application : `app/src/pages/legal/ConfidentialitePage.tsx` et son test.
- Documentation : `scraping/README.md` (étapes de la veille), `CHANGELOG.md`.

## Coût estimé

Zéro euro d'API. Base : une lecture par ligne de plus d'un an (et une lecture au moins par passage, même sans ligne),
une suppression par ligne ; aucune ligne avant novembre 2027 (collection créée le 2026-11-27, pas encore en ligne).
Environ 2 heures de travail.
