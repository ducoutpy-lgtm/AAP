# Spec : effacement du compte

## ADDED Requirements

### Requirement: Supprimer son compte

Un candidat connecté depuis moins de quatre minutes SHALL pouvoir supprimer son compte en confirmant « Supprimer mon
compte » : les données énumérées au scénario « candidat » SHALL disparaître, et ses candidatures envoyées à un
financeur inscrit SHALL rester avec `porteurId` « compte-supprime ». Au-delà, l'écran SHALL demander de se
reconnecter, sans rien supprimer. Les règles SHALL refuser qu'il change sur sa candidature envoyée autre chose que
`porteurId` vers « compte-supprime ».

#### Scenario: candidat
- **WHEN** le candidat de test, connecté depuis moins de quatre minutes, confirme « Supprimer mon compte »
- **THEN** son profil, ses recherches, ses favoris, ses notifications, ses candidatures aux appels importés, son document
  `users` et son compte de connexion disparaissent ; ses candidatures envoyées à un financeur inscrit restent avec
  `porteurId` « compte-supprime »

#### Scenario: connexion ancienne
- **WHEN** la dernière connexion date de plus de quatre minutes
- **THEN** rien n'est supprimé et l'écran demande de se reconnecter d'abord

#### Scenario: règles
- **WHEN** un candidat met à jour sa candidature envoyée en changeant autre chose que `porteurId` vers « compte-supprime »
- **THEN** l'émulateur refuse
