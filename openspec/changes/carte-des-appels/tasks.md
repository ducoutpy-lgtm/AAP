## 1. Contours des régions

- [x] 1.1 Script `scripts/contours_regions.py` : lit les contours publics des régions (IGN Admin Express via France
  GeoJSON, source citée dans le fichier), simplifie et écrit `app/public/data/regions.geojson`. Fait quand : le fichier
  contient les 18 identifiants de région, pèse moins de 150 Ko, et un test vérifie la présence de chaque identifiant.
- [x] 1.2 Dépendance Leaflet 1.9.4 (et ses types) ajoutée à l'application. Fait quand : installée, compilation verte.

## 2. Comptage

- [x] 2.1 Fonction pure `compterParRegion` (`app/src/utils/carte.ts`) : appels ouverts par région, appels nationaux à
  part, « non précisé » compté à part, détail trié par clôture, financeurs par région. Fait quand : tests écrits
  d'abord, en échec, puis verts (un appel sur deux régions, un appel national, un appel sans date, une région vide).

## 3. Page

- [x] 3.1 Composant de carte Leaflet : fond Plan IGN avec sa mention, régions colorées par classes et focusables avec
  leur nom et leur nombre, légende, boutons métropole et outre-mer, encadré « Appels nationaux ». Fait quand : tests de
  rendu (nom accessible de chaque région, Entrée ouvre le détail).
  (2026-12-07 : jsdom ne dessine pas de carte Leaflet ; la liste des 18 régions, accessible au clavier, est testée
  dans `cartePage.test.tsx`, et le tracé de chaque région (nom, focus, Entrée) a été contrôlé à l'écran, tâche 4.2.)
- [x] 3.2 Page `/carte` : lecture de la vitrine, états « en cours », « échec » avec « Réessayer », détail d'une région
  avec liens vers les fiches, date de mise à jour, mise en page téléphone. Fait quand : tests de la page (lecture en
  échec sans « 0 appel », clic sur une région, lien vers une fiche).
- [x] 3.3 Liens « Carte des appels » dans le menu public et sur l'accueil, titre de l'onglet. Fait quand : test du lien.

## 4. Vérifications et documentation

- [x] 4.1 Lint, mise en forme, types, suite de l'application, compilation. Fait quand : tout est vert.
- [x] 4.2 Parcours joué par la session sur les émulateurs (port 3001, vitrine recopiée) : carte, couleurs, clic, clavier,
  téléphone, aucune requête vers un service tiers. Fait quand : compte rendu avec capture.
  (2026-12-07, vitrine réelle du jour : 18 régions colorées, Bretagne 15 appels au clic, Normandie au clavier (Tab,
  Entrée), Martinique centrée sur téléphone ; adresses appelées : application, émulateur, `data.geopf.fr` et la police
  Google déjà chargée par l'application.)
- [x] 4.3 Documentation : `README.md` de l'application (route, fichier des contours, source et licence), `CHANGELOG.md`,
  page Confidentialité (fond de carte chargé depuis les serveurs de l'IGN). Fait quand : fichiers à jour.
- [ ] 4.4 Vérification par Monsieur DUCOUT, après mise en ligne sur son accord : il ouvre `/carte` sans compte, compare
  le nombre d'une région avec la recherche filtrée sur cette région, et clique sur une région puis sur un appel. Fait
  quand : son accord est noté.
