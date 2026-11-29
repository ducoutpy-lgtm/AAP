# Spec Delta

## ADDED Requirements

### Requirement: Encart répété écarté

Une fiche dont le titre et la date de clôture se répètent à l'identique sur au moins trois pages différentes d'un même
site SHALL être écartée de l'import, et SHALL être archivée et rejetée par le nettoyage si elle est déjà en base, sauf la
page dont l'adresse reprend les mots du titre, qui est gardée. Une fiche relue par Monsieur DUCOUT SHALL n'être jamais
modifiée par le nettoyage.

#### Scenario: Encart de Promotion Santé Occitanie

- **WHEN** l'import lit les 31 fiches de promotion-sante-occitanie.org titrées « Appel à projet : prévention des
  violences dès le plus jeune âge » avec la même date de clôture, dont une seule a une adresse qui reprend ce titre
- **THEN** seule cette fiche est importée, les 30 autres sont comptées « encart-repete » et ne sont pas écrites

#### Scenario: Appels distincts d'un même site

- **WHEN** un site publie trois appels de titres différents, ou deux pages seulement partagent un titre et une date
- **THEN** aucune de ces fiches n'est écartée par cette règle

#### Scenario: Deux versions d'une même page

- **WHEN** une adresse de l'encart a aussi une version extraite par l'API avec son vrai titre (« Mécénat pour le handicap
  2027 »)
- **THEN** seule la version au titre de l'encart est écartée ; la version au vrai titre est importée

#### Scenario: Page relue après le rejet

- **WHEN** une fiche archivée « encart répété » est relue et sa nouvelle version n'a plus le titre ni la date de l'encart
- **THEN** l'import lève le rejet et la fiche repart dans la file « à valider » ; si la relecture reprend le même encart,
  le rejet reste

#### Scenario: Nettoyage de la base

- **WHEN** Monsieur DUCOUT lance `python scripts/nettoyer_selection.py --base` sans option d'écriture
- **THEN** le script liste les fiches qu'il archiverait pour encart répété, avec leur titre et leur adresse, sans rien
  écrire ; avec `--reel`, il sauvegarde ces fiches puis les archive avec le motif « encart répété », et les fiches
  relues par Monsieur DUCOUT sont listées sans être touchées
