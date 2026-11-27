# Design

## Context

La collection `diagnostics` (changement `diagnostic-public`, décision D7) reçoit une ligne par diagnostic calculé :
`type`, `statut`, `region`, `trouves`, `creeLe` (date du serveur). Les règles Firestore interdisent toute modification
ou suppression depuis l'application ; seul le SDK d'administration (clé de service, `scripts/serviceAccountKey.json`)
peut effacer. La veille du lundi (`scraping/veille.cmd`, tâche planifiée Windows) lance déjà `publier_chiffres.py` avec
ce SDK. Quota gratuit de Firestore : 50 000 lectures et 20 000 suppressions par jour (lectures épuisées le 2026-11-26).

## Goals / Non-Goals

**Goals :** tenir la promesse d'un an sans geste manuel ; ne lire que les lignes à supprimer ; essai à blanc par défaut.

**Non-Goals :** autres durées de conservation (journal d'usage, journaux de connexion) ; archivage des lignes.

## Decisions

### D1. Requête bornée par la date

`collection("diagnostics").where("creeLe", "<", limite)` : Firestore ne rend (et ne facture) que les lignes à
supprimer, plus une lecture au moins par requête. Pourquoi : lire toute la collection chaque lundi coûterait une lecture
par diagnostic jamais fait. L'index d'un seul champ sur `creeLe` est créé d'office par Firestore.

### D2. Limite = maintenant moins 365 jours, en temps universel

Une ligne est supprimée si `creeLe` est strictement antérieure à cette limite. Passage hebdomadaire : une ligne est
gardée entre 365 et 372 jours. La page dit « supprimées chaque lundi une fois passé un an », ce qui reste exact.
Alternative écartée : même date de l'année précédente (années bissextiles), sans gain pour la promesse.

### D3. Suppression par lots de 400

Un lot Firestore accepte 500 écritures au plus ; 400 laisse de la marge. Pourquoi des lots : une suppression par appel
serait lente au-delà de quelques centaines de lignes.

### D4. Essai à blanc par défaut, `--reel` dans la veille, sans sauvegarde

Même règle que les autres scripts d'écriture (point 21 de la troisième passe du plan niveau A). Pas de sauvegarde : elle
garderait les lignes au-delà de la durée promise, contre le but du changement. Le nombre de lignes supprimées est écrit
au journal de la veille.

```mermaid
flowchart LR
    V[veille.cmd, lundi] --> P[publier_chiffres.py --reel]
    P --> D[purger_diagnostics.py --reel]
    D -->|where creeLe < maintenant - 365 j| F[(diagnostics)]
    D -->|suppression par lots de 400| F
    D --> J[journal de la veille : n lignes supprimées]
```

### D5. Code de retour

0 si le passage aboutit, même sans ligne à supprimer ; non nul en cas d'erreur (clé absente, réseau) : la veille le note
par `:echec` et continue.

## Risks / Trade-offs

- [Collection absente du projet en ligne tant que le diagnostic n'est pas mis en ligne] → la requête rend zéro ligne, sans
  erreur (le SDK d'administration ne dépend pas des règles).
- [Champ `creeLe` absent ou d'un autre type sur une ligne] → impossible par la règle de création (D7 de
  `diagnostic-public` : `creeLe == request.time`) ; une telle ligne n'est pas rendue par la requête et reste. Accepté.

## Migration Plan

Aucune migration : le script s'ajoute à la veille. Premier passage réel le lundi qui suit le commit ; zéro ligne attendue
avant novembre 2027. Retour arrière : retirer la ligne de `veille.cmd`.

## Open Questions

Aucune.
