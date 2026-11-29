# Proposal

## Why

Le 2026-11-29, la lecture de nuit par le modèle local a donné le même titre et la même date de clôture (« Appel à
projet : prévention des violences dès le plus jeune âge », 2027-02-24) à 31 pages différentes de
promotion-sante-occitanie.org (« accès au sport », « mécénat pour le handicap », « contre le racisme »...) : un encart
répété sur chaque page a été pris pour l'appel de la page. Aucune n'est publiée, mais 19 encombrent la file de Monsieur
DUCOUT et les vrais appels de ces pages ne sont pas extraits. Décisions de Monsieur DUCOUT du 2026-11-29 (séance de
pilotage) : « Oui, l'ajouter » (une correction qui écarte un même titre et une même date répétés sur plusieurs pages
d'un même site, test en échec d'abord sur les vraies pages) et « Oui, les archiver » (les 19 fiches de sa file).

## What Changes

- `scraping/filtres_pages.py` : fonction pure `encarts_repetes` qui reconnaît, dans un lot de fiches, un même titre et
  une même date de clôture sur au moins trois pages différentes d'un même site ; elle garde la page dont l'adresse
  reprend le titre (la vraie page de l'appel) et écarte les autres.
- `scripts/import_to_firestore.py` : ces fiches ne sont pas écrites (compteur « encart-repete »).
- `scripts/nettoyer_selection.py --base` : les fiches déjà en base reconnues ainsi sont archivées et rejetées (motif
  dit), sauf une fiche relue par Monsieur DUCOUT ; essai à blanc par défaut, sauvegarde avant écriture.

Pourquoi une règle fixe plutôt que le modèle : le cas se reconnaît sans coût à la répétition, et le modèle local ne le
voit pas page par page.

## Capabilities

### New Capabilities

Aucune.

### Modified Capabilities

- `import-aap-scrapes` : une exigence ajoutée (encart répété écarté).

## Hors périmètre

Extraction du vrai appel de chacune de ces pages (relecture locale à refaire, plus tard) ; relais pris pour financeur
(« Promotion Santé Occitanie » n'est pas un financeur de ces appels : changement à part) ; tri de la file.

## Impact

`scraping/filtres_pages.py`, `scripts/import_to_firestore.py`, `scripts/nettoyer_selection.py`, leurs tests, un
fichier de données de test tiré des vraies fiches ; `scraping/README.md`.

## Coût estimé

Zéro euro d'API. Base : une lecture de la collection `aap` par essai à blanc et par passage réel du nettoyage (environ
800 lectures), une écriture par fiche archivée. Environ 2 heures.
