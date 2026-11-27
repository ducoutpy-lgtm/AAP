# Spec Delta

## Purpose

Tenir la durée de conservation promise par la page Confidentialité pour le compteur des diagnostics de l'accueil, sans
geste à se rappeler.

## ADDED Requirements

### Requirement: Suppression des lignes de plus d'un an

Chaque passage de la veille du lundi SHALL supprimer les lignes de la collection `diagnostics` dont la date de création
(`creeLe`) remonte à plus de 365 jours, et elles seules. Une ligne plus récente SHALL rester intacte.

#### Scenario: Ligne de plus d'un an

- **WHEN** la veille du lundi passe et qu'une ligne du compteur a été créée il y a 366 jours
- **THEN** cette ligne n'est plus dans la collection après le passage, et le journal de la veille dit combien de lignes
  ont été supprimées

#### Scenario: Ligne récente

- **WHEN** la veille du lundi passe et qu'une ligne a été créée il y a 364 jours, ou hier
- **THEN** cette ligne est toujours dans la collection après le passage

#### Scenario: Aucune ligne ancienne

- **WHEN** aucune ligne n'a plus d'un an
- **THEN** le script annonce « 0 ligne » et la veille ne note aucun échec

### Requirement: Essai à blanc par défaut

Le script SHALL n'effacer rien sans l'option `--reel` ; sans elle, il SHALL annoncer le nombre de lignes qu'il
supprimerait.

#### Scenario: Lancement sans option

- **WHEN** Monsieur DUCOUT lance `python scripts/purger_diagnostics.py` sans option
- **THEN** le script affiche le nombre de lignes de plus d'un an et « Essai à blanc : rien n'a été supprimé », et la
  collection est inchangée

### Requirement: Promesse de la page Confidentialité

La page Confidentialité SHALL dire que les lignes du compteur des diagnostics sont supprimées automatiquement chaque
lundi une fois passé un an, et SHALL ne plus parler d'une suppression à la main.

#### Scenario: Lecture de la page

- **WHEN** un visiteur ouvre la page Confidentialité, section « Durées de conservation »
- **THEN** il lit que le compteur des diagnostics est gardé un an et supprimé automatiquement chaque lundi au-delà, sans
  mention d'une suppression à la main
