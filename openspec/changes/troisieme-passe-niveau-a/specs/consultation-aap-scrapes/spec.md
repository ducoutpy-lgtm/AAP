## MODIFIED Requirements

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
