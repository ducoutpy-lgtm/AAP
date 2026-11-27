# Tasks

Décision de Monsieur DUCOUT du 2026-11-28 (question 56, « Un script, lancé par la veille ») : vaut accord sur ce
changement. Chaque comportement : un test en échec d'abord. Aucune écriture sur la base réelle par la session.

## 1. Script

- [ ] 1.1 Tests pytest de `scripts/purger_diagnostics.py` avec une doublure de Firestore (366 jours supprimée, 364 jours
  et hier gardées, essai à blanc sans suppression, « 0 ligne » sans erreur, lots de 400) : en échec, puis verts.
- [ ] 1.2 Passage sur l'émulateur : trois lignes semées (400 jours, 364 jours, aujourd'hui), essai à blanc puis `--reel` ;
  une seule ligne supprimée, constatée par lecture de la collection.

## 2. Veille et page

- [ ] 2.1 `scraping/veille.cmd` lance `purger_diagnostics.py --reel` après les chiffres publics, échec noté par `:echec` ;
  `scraping/README.md` décrit l'étape.
- [ ] 2.2 Page Confidentialité : suppression automatique chaque lundi au-delà d'un an, plus de suppression à la main ;
  test de page en échec, puis vert.

## 3. Vérifications

- [ ] 3.1 ruff, mypy (script ajouté à la liste), pytest, tests de l'application verts.
- [ ] 3.2 Vérification manuelle par Monsieur DUCOUT : lire la section « Durées de conservation » de la page
  Confidentialité, puis le journal de la veille du premier lundi après la mise en ligne (ligne « purge du compteur des
  diagnostics : 0 ligne »).
