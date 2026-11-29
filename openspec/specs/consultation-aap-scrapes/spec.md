# consultation-aap-scrapes Specification

## Purpose
Permet à un porteur de projet de voir et de consulter dans l'application les AAP issus du
scraping, exactement comme des AAP saisis à la main.

## Requirements

### Requirement: Les AAP scrapés apparaissent dans la recherche

La page « Rechercher des AAP » SHALL lister, pour un compte connecté, les AAP publiés et validés (`validation.statut`
vaut `validee`), scrapés ou saisis, avec titre et nom du financeur ; un appel publié sans bloc de validation n'y figure
pas. Depuis le 2026-10-20 (décision de Monsieur DUCOUT), un visiteur sans compte SHALL être mené à la page de connexion
au lieu de la liste.

#### Scenario: Liste après import

- **WHEN** Monsieur DUCOUT, connecté, ouvre http://localhost:3000/aap/search après un import
- **THEN** la liste affiche des AAP publiés et validés, dont le financeur est par exemple « ARS Île-de-France », « Fondation de France », « CNSA » ou « ARS Normandie »

#### Scenario: Recherche ouverte sans compte

- **WHEN** Monsieur DUCOUT, non connecté, ouvre http://localhost:3000/aap/search
- **THEN** la page de connexion s'affiche, sans la liste des AAP

#### Scenario: Recherche par mot

- **WHEN** il tape « Dentobus » dans le champ de recherche
- **THEN** seuls les AAP dont le titre, la description ou le financeur contient « Dentobus » restent affichés

### Requirement: La fiche d'un AAP scrapé est complète

La fiche d'un AAP scrapé SHALL afficher la description, la date de clôture, les critères
d'éligibilité et un lien vers la page d'origine chez le financeur.

#### Scenario: Ouverture d'une fiche

- **WHEN** Monsieur DUCOUT clique sur l'AAP « Contrat d'Allocation d'Études - Campagne 2026 » (ARS Île-de-France)
- **THEN** la fiche affiche la date de clôture 16/10/2026 et la liste des critères d'éligibilité
- **AND** le lien vers la source ouvre la page iledefrance.ars.sante.fr correspondante dans un nouvel onglet

### Requirement: Un AAP clos est signalé comme tel

Un AAP dont la date de clôture est passée SHALL afficher la mention « Clôturé » dans la liste et
dans la fiche, à la place d'un nombre de jours restants négatif.

#### Scenario: AAP clos dans la liste

- **WHEN** la liste affiche un AAP dont la clôture est antérieure à aujourd'hui
- **THEN** la carte porte la mention « Clôturé » et aucun nombre de jours négatif n'apparaît

#### Scenario: AAP ouvert

- **WHEN** la liste affiche un AAP dont la clôture est dans 7 jours
- **THEN** la carte affiche « 7 jours restants » comme aujourd'hui

### Requirement: Les pièces jointes d'un AAP scrapé sont consultables

La fiche d'un AAP scrapé SHALL afficher une section « Pièces jointes » listant chaque document
collecté (nom de fichier et lien ouvert dans un nouvel onglet) ; le lien SHALL servir, dans l'ordre,
la copie hébergée par la plateforme si elle existe, sinon la copie locale quand l'application tourne
sur le poste de Monsieur DUCOUT, sinon le fichier d'origine chez le financeur.
La liste de recherche SHALL indiquer le nombre de pièces jointes de chaque AAP.

#### Scenario: Fiche avec pièces jointes disponibles en local

- **WHEN** Monsieur DUCOUT, connecté avec son compte porteur, ouvre la fiche de l'AAP « Contrat d'Allocation d'Études - Campagne 2026 » (ARS Île-de-France)
- **THEN** une section « Pièces jointes » liste 5 documents (fichiers .docx)
- **AND** cliquer sur l'un d'eux ouvre ou télécharge le fichier dans un nouvel onglet, sans message « Forbidden »

#### Scenario: Document absent du disque

- **WHEN** la fiche affiche un document que le scraping n'a pas téléchargé localement (16 cas sur 109)
- **THEN** le lien pointe vers le fichier d'origine chez le financeur

#### Scenario: Fiche sans pièce jointe

- **WHEN** Monsieur DUCOUT ouvre la fiche d'un AAP scrapé sans document collecté
- **THEN** la section « Pièces jointes » n'apparaît pas

#### Scenario: Compteur dans la liste

- **WHEN** la liste de recherche affiche un AAP ayant des pièces jointes
- **THEN** la carte porte une indication « N pièce(s) jointe(s) »
- **AND** une carte sans pièce jointe ne porte aucune indication

### Requirement: Consultation d'une fiche par un compte connecté

Depuis le 2026-10-20 (décision de Monsieur DUCOUT), la recherche et la fiche d'un AAP publié SHALL demander un compte
connecté. Un visiteur sans compte qui ouvre l'adresse d'une fiche ou d'une recherche SHALL être mené à la page de
connexion, puis ramené sur la page demandée, filtres compris. Les actions « Candidater » et « favori » SHALL être
réservées aux comptes connectés ; le favori SHALL être enregistré pour le compte et signalé par un cœur plein.

#### Scenario: Fiche ouverte sans compte

- **WHEN** Monsieur DUCOUT, non connecté, ouvre l'adresse d'une fiche
- **THEN** la page de connexion s'affiche, et après connexion il revient sur la même fiche

#### Scenario: Candidater sans compte

- **WHEN** il ouvre sans être connecté l'adresse du formulaire de candidature d'un appel publié, visible et ouvert
  (`/aap/<identifiant>/candidater`, lien gardé ou partagé)
- **THEN** la page de connexion s'affiche, et après connexion avec un compte candidat il revient sur ce formulaire

#### Scenario: Recherche partagée ouverte sans compte

- **WHEN** Monsieur DUCOUT, non connecté, ouvre le lien d'une recherche avec des filtres (par exemple
  `/aap/search?territory=normandie`)
- **THEN** la page de connexion s'affiche, et après connexion il revient sur la même recherche, filtres compris

#### Scenario: Favori

- **WHEN** un candidat connecté clique sur le cœur « Ajouter aux favoris » d'une fiche
- **THEN** le bouton devient « Retirer des favoris » et l'appel est enregistré dans ses favoris

### Requirement: Lecture publique des AAP publiés dans Firestore

Les règles Firestore (question 49 du 2026-11-26) SHALL autoriser sans authentification la lecture par son adresse d'un
appel `published` ou `closed` dont le bloc `validation` est absent ou `validee`, et SHALL limiter les listes à ces
appels quand `validation.statut` vaut `validee`. Tout autre appel SHALL n'être lisible que par l'administrateur et par
le financeur auteur ; l'écriture est inchangée (note du 2026-11-29, point 2).

#### Scenario: Brouillon protégé

- **WHEN** un visiteur non connecté tente de lire un AAP dont le statut n'est ni `published` ni `closed`
- **THEN** Firestore refuse la lecture

#### Scenario: Appel publié encore Proposée refusé à un visiteur

- **WHEN** un visiteur non connecté tente de lire, par son adresse ou par une liste, un AAP publié dont `validation.statut` vaut `proposee`
- **THEN** Firestore refuse la lecture

#### Scenario: Appel publié et validé lisible de tous

- **WHEN** un visiteur non connecté lit par son adresse un AAP publié dont `validation.statut` vaut `validee`
- **THEN** Firestore rend le document

#### Scenario: Appel publié sans bloc de validation

- **WHEN** un visiteur non connecté lit un AAP publié sans bloc `validation`
- **THEN** la lecture par son adresse réussit, et une requête de liste filtrée sur `validation.statut == 'validee'` ne le rend pas

### Requirement: Une fiche hors de la recherche est fermée par son adresse directe

La fiche d'un appel SHALL n'être affichée à un candidat que si l'appel est publié ou clôturé et visible du public
(fiche validée, ou saisie à la main sans bloc de validation). L'administrateur et le financeur auteur SHALL la lire
quel que soit son statut, pour l'aperçu. Le formulaire de candidature SHALL suivre la même règle, et une candidature
SHALL n'être possible que sur un appel publié, visible et non clos.

#### Scenario: Fiche proposée ouverte par un candidat

- **WHEN** un candidat ouvre l'adresse d'une fiche publiée mais encore « proposée »
- **THEN** la page affiche « AAP non trouvé », sans le contenu de la fiche ni bouton de candidature

#### Scenario: Aperçu par l'auteur

- **WHEN** le financeur auteur ouvre l'adresse de son appel proposé
- **THEN** la fiche s'affiche

### Requirement: La clôture se compte en jours du calendrier

Le nombre de jours avant la clôture SHALL être la différence entre le jour de clôture enregistré (minuit UTC, un jour du
calendrier) et la date du jour du visiteur. Un appel SHALL rester ouvert tout son dernier jour, en métropole comme
outre-mer. L'import et le courriel du lundi SHALL appliquer la même règle (décision 38 de Monsieur DUCOUT, 2026-11-24).

#### Scenario: Dernier jour en Martinique

- **WHEN** un candidat de Martinique ouvre, le 1er décembre à 20 h, un appel qui clôt le 1er décembre
- **THEN** la fiche compte 0 jour et n'affiche pas « Clôturé »

#### Scenario: Lendemain de la clôture

- **WHEN** il ouvre la même fiche le 2 décembre à 0 h 30
- **THEN** la fiche affiche « Clôturé »
