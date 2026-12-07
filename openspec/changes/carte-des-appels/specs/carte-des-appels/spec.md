## ADDED Requirements

### Requirement: Carte publique des appels ouverts par région

L'application SHALL offrir une page `/carte`, visible sans compte, qui montre une carte de France avec ses régions de
métropole et d'outre-mer. Chaque région SHALL être colorée selon le nombre d'appels ouverts de la vitrine publique dont
les territoires la nomment, avec une légende des teintes. Une région sans appel SHALL rester dans la teinte la plus
claire et afficher « 0 appel ».

#### Scenario: Ouverture sans compte

- **WHEN** un visiteur non connecté ouvre l'adresse `/carte`
- **THEN** il voit la carte de France avec toutes les régions, outre-mer compris, et une légende des teintes, sans
  avoir à se connecter

#### Scenario: Couleur selon le nombre d'appels

- **WHEN** la vitrine compte 44 appels ouverts en Île-de-France et 5 en Guadeloupe
- **THEN** l'Île-de-France est plus foncée que la Guadeloupe, et le survol ou le focus de chaque région affiche son nom
  et son nombre d'appels

#### Scenario: Nombres cohérents avec la recherche

- **WHEN** Monsieur DUCOUT compare le nombre affiché pour une région avec la recherche filtrée sur cette région
  (appels ouverts seulement)
- **THEN** les deux nombres sont égaux, appels nationaux exclus

### Requirement: Appels nationaux comptés à part

Les appels dont le territoire est « france » SHALL ne colorer aucune région. Leur nombre SHALL être affiché dans un
encadré « Appels nationaux » à côté de la carte, et leur liste SHALL s'ouvrir d'un clic sur cet encadré.

#### Scenario: Encadré des appels nationaux

- **WHEN** la vitrine compte des appels dont le territoire est « france »
- **THEN** l'encadré « Appels nationaux » affiche leur nombre, et un clic ouvre leur liste ; aucune région n'est
  colorée par eux

### Requirement: Détail d'une région

Un clic sur une région, ou la touche Entrée quand elle a le focus, SHALL ouvrir à côté de la carte (sous la carte sur un
téléphone) la liste de ses appels ouverts, triés par date de clôture (les appels sans date en dernier), avec leur titre,
leur financeur et leur clôture, chacun lié à sa fiche, ainsi que la liste de ses financeurs avec leur nombre d'appels.

#### Scenario: Clic sur une région

- **WHEN** un visiteur clique sur la Bretagne
- **THEN** la liste des appels ouverts de Bretagne s'affiche avec leur titre, leur financeur et leur date de clôture,
  la plus proche en premier, et la liste des financeurs de la région

#### Scenario: Lien vers la fiche

- **WHEN** le visiteur clique sur un appel de la liste
- **THEN** la fiche de cet appel s'ouvre

#### Scenario: Utilisation au clavier

- **WHEN** un visiteur passe d'une région à l'autre avec la touche Tab puis appuie sur Entrée
- **THEN** chaque région prend le focus de façon visible, et Entrée ouvre son détail comme un clic

### Requirement: Une seule lecture de la base par visite

La page SHALL lire uniquement le document public `statistiquesPubliques/vitrine`, une fois par visite, et SHALL
afficher un message avec « Réessayer » si cette lecture échoue, sans carte vide présentée comme « 0 appel » partout.

#### Scenario: Lecture en échec

- **WHEN** la lecture de la vitrine échoue (réseau coupé ou quota épuisé)
- **THEN** la page affiche un message d'erreur et un bouton « Réessayer », et aucune région n'affiche « 0 appel »

#### Scenario: Pas de service tiers

- **WHEN** Monsieur DUCOUT ouvre la carte avec l'onglet Réseau des outils du navigateur
- **THEN** aucune requête ne part vers un service de cartes ou de tuiles : seule la vitrine est lue sur Firestore

### Requirement: Accès à la carte depuis le site

Le menu public et la page d'accueil SHALL proposer un lien « Carte des appels » vers `/carte`.

#### Scenario: Lien depuis l'accueil

- **WHEN** un visiteur est sur la page d'accueil
- **THEN** il trouve un lien « Carte des appels » qui ouvre la carte
