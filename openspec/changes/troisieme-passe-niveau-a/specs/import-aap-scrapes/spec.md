## MODIFIED Requirements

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

## ADDED Requirements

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

## REMOVED Requirements

### Requirement: AAP clos et AAP sans date importés sur option

**Reason**: l'option `--include-without-deadline`, l'échéance fictive à un an et le compteur `sans_date_cloture`
n'existent plus : depuis le lot 0 (2026-10-14), une fiche sans date reçoit une échéance nulle, et depuis la décision
de Monsieur DUCOUT du 2026-10-14 au soir elle est importée sans option (141 échéances fictives remises à null par
`scripts/migrations_jouees/migrer_echeances.py`).

**Migration**: remplacée par l'exigence « AAP clos sur option, AAP sans date importés sans échéance » ; ne plus passer
`--include-without-deadline`.
