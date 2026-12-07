# Assouplir le tri de la file « à valider »

## Why

Le 2026-12-07, Monsieur DUCOUT relève que quatre fiches sur cinq de sa file « à valider » parlent de santé et ne
devraient pas lui être soumises. L'essai à blanc du tri le confirme : sur 26 fiches laissées, les motifs sont un modèle
jamais passé (17), un champ jugé incertain (9), un doute sur une date ou un montant (7), un hors champ (6). Trois de ces
motifs bloquent des fiches sûres. Sa décision : « Oui, les trois ».

## What Changes

- Un doute du contrôle portant sur la seule date d'ouverture ne bloque plus la fiche : elle est publiée et sa date
  d'ouverture, douteuse, est effacée (`startDate` et `qualification.dateOuverture` à vide).
- Une fiche d'un portail officiel aux données structurées (portail européen Funding & Tenders, appelsprojetsrecherche.fr)
  n'est plus retenue pour « jamais contrôlée ».
- Un mot de santé dans le titre (santé, soins, médical, médico-social, hôpital, patient, clinique, health, healthcare,
  medical, clinical) lève le motif « champ incertain ». Il ne lève jamais un « hors champ ».

Hors périmètre : les autres motifs (jamais qualifiée, hors champ, appel clos, doute sur un montant ou la date de clôture,
saisi par un financeur, doublon), qui restent inchangés.

## Capabilities

### New Capabilities
(aucune)

### Modified Capabilities
- `tri-file` : trois motifs de doute assouplis (date d'ouverture seule, portails officiels, mot de santé dans le titre).

## Impact

- `scripts/trier_file.py` (motifs de doute et écriture d'une fiche publiée) et ses tests. Aucune règle Firestore, aucun
  changement de l'application.
- Coût : zéro euro. Risque : « One Health » (santé environnementale) ou un appel de recherche dont le titre cite la
  santé sera publié sans regard humain ; les fiches classées hors champ restent bloquées.
