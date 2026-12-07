# Carte des appels ouverts

## Why

Un directeur d'établissement se demande d'abord « qu'est-ce qui est ouvert près de chez moi ? ». Aujourd'hui, la réponse
passe par des filtres et une liste. Une carte de France répond d'un coup d'oeil. Le concurrent généraliste La Colline
(lacolline.app, lu le 2026-12-07) met sa carte de l'intérêt général au premier plan ; AAP Santé n'en a jamais eu.

## What Changes

- Une page publique `/carte`, visible sans compte : une carte de France, régions et outre-mer, chaque région colorée
  selon le nombre d'appels ouverts qui la concernent.
- Un clic, ou la touche Entrée, sur une région ouvre à côté de la carte la liste de ses appels (titre, financeur,
  clôture) et la liste de ses financeurs, avec un lien vers chaque fiche.
- Les appels nationaux (« france ») ne colorent aucune région. Ils sont comptés à part, dans un encadré « Appels
  nationaux » ouvert sur toutes les régions.
- Un lien vers la carte dans le menu public et sur l'accueil.

Choix de la région plutôt que du département : les fiches ne portent leur territoire qu'à la région (champ
`territoriesEligible`, 18 régions et « france » dans la base du 2026-12-01). Descendre au département demanderait de
changer le type `AAP` et l'import. C'est hors du périmètre de ce changement et soumis à votre validation.

Hors périmètre :
- les points des organisations (fondations, associations) façon La Colline, qui demandent leurs adresses et leur
  conversion en coordonnées ;
- le zoom, le fond de carte et les rues ;
- le département ;
- les filtres de la carte (champ, type d'établissement).

## Capabilities

### New Capabilities
- `carte-des-appels` : carte publique des appels ouverts par région, avec la liste des appels et des financeurs d'une
  région.

### Modified Capabilities
(aucune)

## Impact

- Application : une page, un composant de carte, une fonction de comptage par région, des tests ; un fichier des
  contours des régions, produit une fois à partir des contours publics de l'IGN (Admin Express, licence ouverte).
- Données : lecture seule du document public `statistiquesPubliques/vitrine`, déjà publié chaque lundi et déjà lu par
  le diagnostic de l'accueil. Il porte pour chaque appel ouvert et validé son titre, son financeur, sa clôture et ses
  territoires. Une seule lecture Firestore par visite : le quota de 50 000 lectures par jour n'est pas menacé.
- Règles Firestore, import, chaîne du lundi : aucun changement.
- Une dépendance nouvelle, Leaflet 1.9.4 (bibliothèque de cartes libre et gratuite, environ 40 Ko), et le fond de
  carte gratuit « Plan IGN » de la Géoplateforme (service public français, sans clé), à la demande de Monsieur DUCOUT
  (2026-12-07) : une vraie carte avec zoom plutôt qu'un dessin fixe. Le navigateur du visiteur appelle les serveurs de
  l'IGN, en France : la page Confidentialité le mentionne.
- Coût : zéro euro (aucun modèle, aucune API payante). Temps estimé : une à deux journées de développement.
