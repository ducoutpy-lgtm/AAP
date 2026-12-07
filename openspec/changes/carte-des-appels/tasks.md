## 1. Contours des régions

- [ ] 1.1 Script `scripts/contours_regions.py` : lit les contours publics des régions (IGN Admin Express ou France
  GeoJSON, licence ouverte, source citée dans le fichier), simplifie, projette, place l'outre-mer en encarts et écrit
  `app/src/data/regions.svg.json`. Fait quand : le fichier contient les 18 identifiants de `REGIONS`, pèse moins de
  150 Ko, et un test vérifie la présence de chaque identifiant.

## 2. Comptage

- [ ] 2.1 Fonction pure `compterParRegion` (`app/src/utils/carte.ts`) : appels ouverts par région, appels nationaux à
  part, « non précisé » compté à part, détail trié par clôture, financeurs par région. Fait quand : tests écrits
  d'abord, en échec, puis verts (un appel sur deux régions, un appel national, un appel sans date, une région vide).

## 3. Page

- [ ] 3.1 Composant de carte SVG : régions focusables avec leur nom et leur nombre, teintes par classes, légende,
  encadré « Appels nationaux ». Fait quand : tests de rendu (nom accessible de chaque région, Entrée ouvre le détail).
- [ ] 3.2 Page `/carte` : lecture de la vitrine, états « en cours », « échec » avec « Réessayer », détail d'une région
  avec liens vers les fiches, date de mise à jour, mise en page téléphone. Fait quand : tests de la page (lecture en
  échec sans « 0 appel », clic sur une région, lien vers une fiche).
- [ ] 3.3 Liens « Carte des appels » dans le menu public et sur l'accueil, titre de l'onglet. Fait quand : test du lien.

## 4. Vérifications et documentation

- [ ] 4.1 Lint, mise en forme, types, suite de l'application, compilation. Fait quand : tout est vert.
- [ ] 4.2 Parcours joué par la session sur les émulateurs (port 3001, vitrine recopiée) : carte, couleurs, clic, clavier,
  téléphone, aucune requête vers un service tiers. Fait quand : compte rendu avec capture.
- [ ] 4.3 Documentation : `README.md` de l'application (route, fichier des contours, source et licence), `CHANGELOG.md`,
  page Confidentialité si un traitement change (aucun prévu). Fait quand : fichiers à jour.
- [ ] 4.4 Vérification par Monsieur DUCOUT, après mise en ligne sur son accord : il ouvre `/carte` sans compte, compare
  le nombre d'une région avec la recherche filtrée sur cette région, et clique sur une région puis sur un appel. Fait
  quand : son accord est noté.
