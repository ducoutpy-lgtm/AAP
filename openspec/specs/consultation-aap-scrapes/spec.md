# consultation-aap-scrapes Specification

## Purpose
Permet à un porteur de projet de voir et de consulter dans l'application les AAP issus du
scraping, exactement comme des AAP saisis à la main.

## Requirements

### Requirement: Les AAP scrapés apparaissent dans la recherche

La page « Rechercher des AAP » SHALL lister les AAP publiés et validés, scrapés ou saisis, avec titre et nom du
financeur, pour tout compte connecté. Depuis le 2026-10-20 (décision de Monsieur DUCOUT), la recherche demande un compte
connecté : un visiteur sans compte est renvoyé vers la connexion, puis ramené à la recherche (point 26 de la note du
2026-11-25 : la spec disait encore « sans être connecté »).

#### Scenario: Liste après import

- **WHEN** Monsieur DUCOUT, connecté, ouvre /aap/search après un import
- **THEN** la liste affiche des AAP dont le financeur est « ARS Île-de-France », « Fondation de France », « CNSA » ou « ARS Normandie »

#### Scenario: Recherche ouverte sans compte

- **WHEN** un visiteur non connecté ouvre /aap/search
- **THEN** la page de connexion s'affiche, et après connexion il revient sur la recherche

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

### Requirement: Consultation d'une fiche sans compte

Depuis le 2026-10-20 (décision de Monsieur DUCOUT), la fiche d'un AAP publié SHALL être réservée aux comptes connectés :
un visiteur sans compte qui l'ouvre est renvoyé vers la page de connexion, puis ramené sur la fiche. Les règles
Firestore gardent la lecture publique des appels publiés et validés (exigence « Lecture publique des AAP publiés dans
Firestore »).

#### Scenario: Fiche ouverte sans compte

- **WHEN** un visiteur non connecté ouvre l'adresse d'une fiche publiée
- **THEN** la page de connexion s'affiche, et après connexion il revient sur la même fiche

#### Scenario: Candidater sans compte

- **WHEN** un visiteur sans compte veut candidater à partir de l'adresse d'une fiche
- **THEN** la page de connexion s'affiche, et après connexion il revient sur la même fiche, où « Candidater » est disponible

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

### Requirement: Accès à la recherche depuis la page d'accueil

La page d'accueil SHALL proposer un lien « Voir les appels à projets » vers la recherche, visible
sans compte.

#### Scenario: Lien d'accueil

- **WHEN** Monsieur DUCOUT ouvre http://localhost:3000 sans être connecté
- **THEN** un lien « Voir les appels à projets » mène à la page de recherche
