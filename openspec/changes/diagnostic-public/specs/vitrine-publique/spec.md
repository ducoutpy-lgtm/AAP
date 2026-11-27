# Spec Delta

## Purpose

Publier chaque semaine, dans un document public unique, la liste compacte des appels ouverts et contrôlés, pour que
l'accueil et le diagnostic montrent des chiffres vrais sans lire les fiches une à une.

## ADDED Requirements

### Requirement: Contenu de la vitrine

Le document public `statistiquesPubliques/vitrine` SHALL contenir, pour chaque appel publié, validé et non clos : son
identifiant, son titre, son financeur, sa date de clôture (ou son absence), son montant maximal connu, ses territoires,
ses destinataires, ses objets, les types d'établissement qu'il cite et son champ (santé, médico-social), ainsi que le
nombre de financeurs distincts et la date de publication du document. Il ne SHALL contenir aucune donnée personnelle.
Un appel « Proposée », « à corriger », rejeté, archivé ou clos ne SHALL pas y figurer.

#### Scenario: Appel non contrôlé

- **WHEN** un appel publié est encore « Proposée » ou « à corriger », ou a été rejeté, ou sa date de clôture est
  passée
- **THEN** il n'est pas dans le document de la vitrine, et il n'est donc compté par aucun diagnostic

#### Scenario: Taille du document

- **WHEN** la vitrine est publiée avec tous les appels ouverts
- **THEN** le compte rendu de la publication donne le nombre d'appels et la taille du document, qui reste sous la
  limite de Firestore (1 Mo)

### Requirement: Publication après la veille

La vitrine SHALL être réécrite chaque lundi par la chaîne de la veille, à partir de la lecture des fiches que la chaîne
fait déjà, sans lecture de plus. Une publication à blanc SHALL être possible sans rien écrire.

#### Scenario: Essai à blanc

- **WHEN** la session lance la publication sans option d'écriture
- **THEN** le script annonce le nombre d'appels et la taille du document, sans rien écrire

#### Scenario: Date de fraîcheur

- **WHEN** le document a été publié il y a plus de dix jours
- **THEN** l'accueil affiche toujours la date du document, mais plus la mention « mis à jour chaque lundi »
