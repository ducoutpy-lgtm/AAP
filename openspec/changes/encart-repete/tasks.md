# Tasks

Décisions de Monsieur DUCOUT du 2026-11-29 (séance de pilotage) : « Oui, l'ajouter » et « Oui, les archiver ». Batterie
faible jusqu'au 2026-11-30 : tests ciblés seulement ; vérification complète lundi.

## 1. Règle

- [x] 1.1 Données de test tirées des vraies fiches de promotion-sante-occitanie.org (adresse, titre, date) ; tests de
  `encarts_repetes` en échec, puis verts (31 fiches : une gardée ; deux pages seulement : rien d'écarté ; titres
  différents : rien d'écarté ; aucune adresse qui reprend le titre : tout écarté).
- [x] 1.2 Import : fiches de l'encart non écrites, compteur « encart-repete » ; test ciblé en échec, puis vert.
- [x] 1.3 Nettoyage de la base : archivage avec motif, fiches relues laissées ; test ciblé en échec, puis vert.
  (2026-11-29 : 7 tests en échec avant (5 de la règle, 1 de l'import, 1 du nettoyage), 19 existants verts ; après :
  38 tests ciblés verts, ruff et mypy de l'import verts. Sur les 40 vraies fiches du site, 30 écartées, la page
  `appel-a-projet-prevention-des-violences-des-le-plus-jeune...` gardée.)

- [x] 1.4 Relecture approfondie du 2026-11-29 : règle par version (`339623e`), rejet levé quand la page relue change
  (`a61e0ec`), groupe reconnu avec les fiches déjà archivées (`ecd83ba`, prouvé par mutant) ; tests en échec avant.

## 2. Base

- [x] 2.1 Essai à blanc du nettoyage sur la base ; liste montrée à Monsieur DUCOUT.
  (2026-11-29 : 1 181 fiches lues ; 17 à archiver, toutes de l'encart ; 7 fiches relues laissées, celles du 27/11.)
- [x] 2.2 Sur son accord direct : sauvegarde, puis archivage ; relance sans effet.
  (2026-11-29, bouton « Oui, archiver les 17 » dans la séance AAP : sauvegarde `selection_base_2026-11-29_1128.json`,
  « Écrit : 17 fiches » ; relance : « à modifier : 0 ».)

## 3. Vérifications

- [ ] 3.1 Lundi 2026-11-30, sur le chargeur d'origine : suite pytest complète, ruff, mypy ; `scraping/README.md`.
- [ ] 3.2 Vérification par Monsieur DUCOUT : les fiches de l'encart ont quitté sa file dans `/admin/aaps`.
