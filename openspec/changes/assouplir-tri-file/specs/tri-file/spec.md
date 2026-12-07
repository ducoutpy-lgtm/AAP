## ADDED Requirements

### Requirement: Doutes levés par le tri

Le tri SHALL ne pas retenir une fiche pour un doute du contrôle portant sur la seule date d'ouverture, et SHALL effacer
cette date à la publication. Il SHALL ne pas retenir pour « jamais contrôlée » une fiche du portail européen Funding &
Tenders ou d'appelsprojetsrecherche.fr. Il SHALL lever le motif « champ incertain » quand le titre contient un mot de
santé (santé, soins, médical, médico-social, hôpital, patient, clinique, health, healthcare, medical, clinical), sans jamais
lever un « hors champ ».

#### Scenario: Doute sur la seule date d'ouverture

- **WHEN** une fiche contrôlée, dans le champ, n'a qu'un doute du contrôle sur sa date d'ouverture
- **THEN** l'essai à blanc du tri l'annonce « publier », et après `--reel` elle est publiée sans date d'ouverture

#### Scenario: Portail officiel

- **WHEN** une fiche du portail européen, qualifiée et dans le champ, n'a jamais été contrôlée par le modèle
- **THEN** le tri l'annonce « publier »

#### Scenario: Mot de santé dans le titre

- **WHEN** une fiche qualifiée et contrôlée sans doute, au champ « incertain », s'intitule « Réseaux d'excellence
  clinique pour lutter contre les cancers »
- **THEN** le tri l'annonce « publier » ; la même fiche classée « hors champ » reste « À relire : hors champ »

#### Scenario: Vérification par Monsieur DUCOUT

- **WHEN** Monsieur DUCOUT ouvre `/admin/aaps` après le tri suivant
- **THEN** la file « Proposée » ne contient plus les fiches de santé retenues pour ces trois seuls motifs
