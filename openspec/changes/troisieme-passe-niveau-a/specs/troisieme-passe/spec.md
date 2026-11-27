## ADDED Requirements

### Requirement: Candidatures protégées du financeur

Le financeur d'un appel SHALL ne lire ni modifier une candidature en brouillon, et SHALL ne pouvoir donner à une
candidature envoyée qu'un statut d'évaluation (en examen, complément demandé, présélectionnée, acceptée, refusée).

#### Scenario: Brouillon

- **WHEN** le financeur lit ou modifie un brouillon de candidature à son appel
- **THEN** Firestore refuse

#### Scenario: Retour en arrière

- **WHEN** le financeur remet une candidature en brouillon, ou en « envoyée » après l'avoir mise en examen
- **THEN** Firestore refuse ; une évaluation enregistrée sans changer de statut reste acceptée

### Requirement: Veille robuste

`veille.cmd` SHALL créer son dossier de journaux s'il manque, noter le code de chaque étape en échec et finir par un
bilan qui dit si une étape a échoué.

#### Scenario: Poste neuf

- **WHEN** la veille démarre sans dossier `scraping/logs`
- **THEN** le dossier est créé et le journal écrit

#### Scenario: Étape en échec

- **WHEN** une étape de la veille rend un code d'erreur
- **THEN** le journal le note et le bilan final ne dit pas « terminée » sans réserve

### Requirement: En-têtes de sécurité

L'hébergement SHALL envoyer des en-têtes de sécurité (empêcher l'affichage dans un cadre tiers, la détection de type,
limiter le référent) et une politique de sécurité du contenu compatible avec Firebase et la connexion Google.

#### Scenario: Page servie

- **WHEN** un navigateur charge une page de l'application
- **THEN** la réponse porte ces en-têtes

### Requirement: Écritures en base sur option explicite

Tout script qui écrit dans la base SHALL ne le faire qu'avec une option explicite (`--reel`) ; sans elle, il SHALL
décrire ce qu'il écrirait.

#### Scenario: Lancement sans option

- **WHEN** la session lance un script d'écriture sans `--reel`
- **THEN** rien n'est écrit et le script annonce un essai à blanc
