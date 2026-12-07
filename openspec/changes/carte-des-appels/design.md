# Conception : carte des appels ouverts

## Contexte

- La vitrine publique `statistiquesPubliques/vitrine` est publiée chaque lundi par `scripts/publier_chiffres.py`
  (`scripts/vitrine.py`). Elle contient, pour chaque appel publié, validé et non clos : `id`, `titre`, `financeur`,
  `cloture`, `montantMax`, `territoires` (régions et « france », sans « non-precise »), destinataires, objets, types,
  champ. Au 2026-12-01 : 295 appels, environ 110 Ko. Le diagnostic de l'accueil la lit déjà
  (`app/src/components/diagnostic/DiagnosticAccueil.tsx`, type `Vitrine`).
- Les identifiants de régions de l'application sont dans `app/src/utils/territoires.ts` (`REGIONS`), les mêmes que ceux
  écrits par l'import (`scraping/territoires.py`, `scraping/sources/departements.json`).

## Décisions

1. **Région, pas département.** Les fiches ne portent que la région. Descendre au département changerait le type `AAP`,
   l'import et la lecture du territoire : hors périmètre, soumis à la validation de Monsieur DUCOUT.
2. **SVG dessiné dans la page, sans bibliothèque de carte.** Pour 18 régions colorées, une bibliothèque comme MapLibre
   ou Leaflet (plusieurs centaines de Ko) et un serveur de tuiles sont disproportionnés. Les tuiles OpenStreetMap
   feraient en plus appeler un service tiers par le navigateur de chaque visiteur (adresse IP transmise). Un SVG est
   léger, accessible (chaque région est un élément focusable avec un nom) et sans dépendance.
3. **Contours produits une fois, versionnés.** Un script Python lit les contours publics des régions (IGN Admin Express,
   licence ouverte ; repli : le GeoJSON public de France GeoJSON, également sous licence ouverte), les simplifie,
   les projette et écrit `app/src/data/regions.svg.json` (un tracé par identifiant de région). Les cinq régions
   d'outre-mer sont placées dans des encarts sous la métropole, comme sur les cartes officielles. Le fichier final
   doit rester sous 150 Ko. Pas de projection au moment de l'affichage : aucune dépendance de calcul géographique dans
   l'application.
4. **Comptage par fonction pure.** `compterParRegion(appels)` rend, par région, les appels ouverts qui la nomment, et à
   part les appels « france ». Testée sans navigateur.
5. **Teintes par classes.** Cinq classes de nombres (0, 1 à 4, 5 à 14, 15 à 29, 30 et plus), dans la teinte principale
   de l'application, avec un contraste suffisant pour le texte de la légende. Les bornes sont fixes pour rester
   lisibles d'une semaine à l'autre.
6. **Lecture.** Même lecture que le diagnostic (un `getDoc` de la vitrine), avec l'état « en cours », « lue » ou
   « échec » et « Réessayer ». Pas de lecture de la collection `aap`.

```mermaid
flowchart LR
    L[Chaîne du lundi] -->|publier_chiffres.py| V[(statistiquesPubliques/vitrine)]
    V -->|une lecture par visite| P[Page /carte]
    R[app/src/data/regions.svg.json] --> P
    P --> C[compterParRegion]
    C --> S[SVG colorée + légende]
    S -->|clic ou Entrée| D[Détail : appels et financeurs]
    D --> F[Fiche /aap/:id]
```

## Risques et limites

- Un appel qui nomme plusieurs régions colore chacune d'elles : la somme des régions dépasse le total. La page le dit
  sous la légende.
- La vitrine n'est mise à jour que le lundi : la carte montre la date de mise à jour, comme le bandeau de l'accueil.
- Les appels dont le territoire est « non précisé » n'apparaissent pas sur la carte. Leur nombre est indiqué sous la
  légende.
- Les appels d'un département sont rattachés à sa région par l'import : la carte ne distingue pas un appel du Finistère
  d'un appel de toute la Bretagne.
