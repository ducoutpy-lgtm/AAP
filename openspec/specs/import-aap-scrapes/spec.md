# import-aap-scrapes Specification

## Purpose
Charge les AAP produits par le scraping dans la base de données de l'application, de façon
rejouable et sans doublon, pour que l'application puisse les afficher.

## Requirements

### Requirement: Essai à blanc avant écriture

Le script d'import SHALL proposer un mode « essai à blanc » (`--dry-run`) qui lit les JSON scrapés, affiche le nombre
d'AAP lus, à importer et ignorés (avec la raison), et n'écrit rien dans la base. Note du 2026-11-29 (constat 1 de l'axe
documentation) : la commande du scénario citait l'option `--include-without-deadline`, qui n'existe plus.

#### Scenario: Essai à blanc

- **WHEN** Monsieur DUCOUT lance `python scripts/import_to_firestore.py --dry-run --include-expired`
- **THEN** le terminal affiche « AAP lus : » suivi d'un nombre supérieur à 0, et « a importer : » suivi d'un nombre
  supérieur à 0
- **AND** aucune clé Firebase n'est nécessaire et la base n'est pas modifiée

### Requirement: Import rejouable sans doublon

Le script SHALL écrire chaque AAP dans la collection `aap` sous un identifiant tiré de l'adresse de l'appel
(`identifiant(externalUrl)`), si bien qu'un second import ne crée aucun doublon, que deux moteurs qui reformulent le
même appel donnent un seul document, et que les compteurs existants (vues, candidatures) sont conservés. La signature
(titre, financeur, date de clôture) reste en attribut (`scrapeMetadata.signature`).

#### Scenario: Premier import

- **WHEN** Monsieur DUCOUT lance l'import réel sur une base vide (les émulateurs du PC, option `--projet demo-aap`)
- **THEN** le terminal affiche « Termine : N crees, 0 mis a jour » avec N supérieur à 0
- **AND** chaque document de la collection `aap` porte `source = "scraped"` et un identifiant qui commence par
  « scraped- »

#### Scenario: Second import identique

- **WHEN** Monsieur DUCOUT relance exactement la même commande
- **THEN** le terminal affiche « Termine : 0 crees, N mis a jour »
- **AND** le nombre de documents de la collection `aap` est inchangé

#### Scenario: Même appel lu par deux moteurs

- **WHEN** deux fichiers de résultats portent le même appel sous la même adresse (à la casse du domaine, au fragment
  « # » ou à la barre finale près), avec des titres reformulés
- **THEN** l'essai à blanc compte un doublon fusionné (« dont 1 doublons fusionnes ») et l'import écrit un seul
  document

### Requirement: AAP clos sur option, AAP sans date importés sans échéance

Le script SHALL ignorer par défaut les AAP dont la clôture est passée et SHALL les importer avec `--include-expired`.
Un AAP sans date de clôture SHALL être importé sans option, avec une échéance nulle (aucune date inventée) et
l'étiquette `sans-date-cloture`. L'essai à blanc SHALL compter par raison les fiches ignorées. Une fiche hors champ
sans verdict humain SHALL être rejetée et archivée d'office.

#### Scenario: Sans option

- **WHEN** Monsieur DUCOUT lance l'essai à blanc sans option
- **THEN** la ligne « ignores » affiche les compteurs « incomplet », « expire », « marche-public », « page-bloquee » et
  « encart-repete »

#### Scenario: Avec l'option des appels clos

- **WHEN** Monsieur DUCOUT lance l'essai à blanc avec `--include-expired`
- **THEN** le compteur « expire » vaut 0

#### Scenario: Fiche sans date de clôture

- **WHEN** l'import lit une fiche sans date de clôture
- **THEN** le document porte une échéance nulle et l'étiquette `sans-date-cloture`, et la fiche affiche « Date de
  clôture non précisée » dans l'application

#### Scenario: Fiche hors champ

- **WHEN** l'import lit une fiche classée hors champ par le modèle ou par la qualification, sans verdict de Monsieur
  DUCOUT
- **THEN** le document est archivé, sa validation est « rejetee » avec le commentaire « hors champ (modèle), écartée
  d'office » ou « hors champ (qualification), écartée d'office », et la fiche figure sous le filtre « Rejetée » de
  `/admin/aaps`

#### Scenario: Ancienne option refusée

- **WHEN** Monsieur DUCOUT lance l'essai à blanc avec l'ancienne option `--include-without-deadline`
- **THEN** le script refuse l'option inconnue (« unrecognized arguments ») et n'écrit rien

### Requirement: Secrets jamais versionnés

Le script SHALL lire la clé de compte de service dans `scripts/serviceAccountKey.json`, fichier
exclu de Git, et SHALL s'arrêter avec un message clair si le fichier est absent.

#### Scenario: Clé absente

- **WHEN** l'import réel est lancé sans fichier `scripts/serviceAccountKey.json`
- **THEN** le script affiche « Clé de compte de service introuvable » et n'écrit rien

#### Scenario: Protection Git

- **WHEN** Monsieur DUCOUT lance `git status` après avoir déposé la clé et `app/.env`
- **THEN** ni `serviceAccountKey.json` ni `app/.env` n'apparaissent dans les fichiers à commiter

### Requirement: Source réelle de chaque fiche

L'import SHALL écrire dans `scrapeMetadata.source` l'identifiant d'émetteur du registre porté par la fiche quand il
existe, et son nom dans `scrapeMetadata.sourceNom` ; le nom du fichier d'origine SHALL rester disponible dans
`scrapeMetadata.fichier`.

#### Scenario: Fiche du passage local

- **WHEN** l'import lit une fiche produite par le passage local pour l'émetteur `ars-normandie`
- **THEN** la fiche enregistrée porte `scrapeMetadata.source = ars-normandie`, `sourceNom = ARS Normandie` et
  `fichier = extraction_locale`

### Requirement: Financeur canonique

L'import SHALL remplacer le nom de financeur extrait par le nom canonique de `scraping/sources/financeurs.json` quand
le nom extrait ou l'émetteur de la fiche correspond à un alias, SHALL conserver le nom extrait dans
`scrapeMetadata.financeurExtrait`, et SHALL laisser le nom extrait tel quel sinon.

#### Scenario: Six orthographes, un financeur

- **WHEN** six fiches de l'ARS Île-de-France portent six orthographes du financeur
- **THEN** les six fiches enregistrées portent `financeurName = ARS Île-de-France`, et le filtre Financeur de
  l'application ne propose qu'une entrée pour cette ARS

### Requirement: Territoire déduit, jamais « france » par défaut

L'import SHALL reconnaître les régions et les départements dans le territoire extrait (département -> région),
SHALL déduire le territoire de l'émetteur quand la fiche n'en dit rien (ARS, conseil régional, conseil
départemental, ville), SHALL réserver `france` aux appels nationaux explicites et SHALL écrire `non-precise` sinon.

#### Scenario: Appel d'une ARS sans territoire extrait

- **WHEN** une fiche de l'ARS Normandie ne précise aucun territoire
- **THEN** elle porte `territoriesEligible = [normandie]` et le filtre « Normandie » la renvoie

#### Scenario: Territoire inconnu

- **WHEN** le territoire extrait n'est ni une région, ni un département, ni une mention nationale, et l'émetteur
  n'est pas territorial
- **THEN** la fiche porte `non-precise` et l'application affiche « Territoire non précisé »

### Requirement: Rapport des doublons

L'outil SHALL produire la liste des fiches publiées dont le titre normalisé et le financeur canonique sont
identiques, pour décision humaine, sans fusion automatique.

#### Scenario: Deux fiches pour un même appel

- **WHEN** le rapport est lancé après le ré-import
- **THEN** il liste chaque groupe de doublons avec les adresses, et Monsieur DUCOUT décide dans la validation
  quotidienne laquelle garder
