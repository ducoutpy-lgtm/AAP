## 1. Règles du tri

- [x] 1.1 Tests de `motifs_de_doute` et de l'écriture d'une fiche publiée, en échec d'abord : date d'ouverture seule,
  portail officiel jamais contrôlé, mot de santé dans le titre (et hors champ inchangé). Fait quand : tests en échec
  avant, verts après.
- [x] 1.2 `scripts/trier_file.py` : les trois règles, et l'effacement de la date d'ouverture douteuse à la publication.
  Fait quand : tests verts, ruff et mypy verts.

## 2. Mesure et documentation

- [x] 2.1 Essai à blanc du tri sur la vraie base (lecture seule) : nombre de fiches libérées par règle. Fait quand :
  chiffres notés dans REPRISE.
  (2026-12-07 : file vide, les 26 fiches ayant été validées par Monsieur DUCOUT le jour même ; estimation sur leur liste
  relevée avant : 4 libérées par la date d'ouverture seule, 3 par les portails officiels, 0 par le mot de santé, ces
  fiches ayant aussi « jamais qualifiée » ou « jamais contrôlée » ; effet réel au tri du lundi suivant.)
- [x] 2.2 Documentation : `scraping/README.md` (règles du tri), `CHANGELOG.md`. Fait quand : fichiers à jour.
- [ ] 2.3 Vérification par Monsieur DUCOUT après le tri réel (bouton ou veille du lundi) : la file ne contient plus ces
  fiches. Fait quand : son accord est noté.
