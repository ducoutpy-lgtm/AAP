# Troisième passe du plan niveau A : les 27 points de la note du 2026-11-25

## Pourquoi

La note indépendante du 2026-11-25 (B, 14,3 sur 20) a laissé 27 points pour un A franc, hors questions 44 à 53
(`openspec/changes/archive/2026-11-29-niveau-a/tasks.md`, tâche 5.1 ; liste détaillée dans la note de l'agent de notation). Monsieur
DUCOUT demande, par la séance de pilotage le 2026-11-27 vers 16 h 10, une troisième passe sur ces points avant la fin de
son abonnement (29/11), avec la méthode habituelle : test en échec d'abord, parcours sur les émulateurs, relecture
adverse.

## Ce qui change

Les points sont traités par lots sans fichier commun ; chacun a sa case dans `tasks.md`. Déjà faits avant cette passe :
point 7 (messages, chantier 50). Point 8 (essai de 14 jours) : décision de Monsieur DUCOUT (il bloquerait les comptes de
test dont l'essai est fini). Les points de documentation (24 à 27) et la preuve de la chaîne du lundi (1) sont faits par
la session à la clôture.

## Hors périmètre

Fonctions serveur (facturation non ouverte), paiement, mise en ligne (son accord direct).

## Coût estimé

Zéro euro de traitement ; quota Claude Code de l'abonnement (plafonds : 85 % le 27/11 à minuit, 98 % le 28/11 à 21 h 30).

## Risques

Règles resserrées : une requête de liste que les règles ne prouvent plus échoue en entier ; chaque page concernée est
rejouée sur les émulateurs. Mises à niveau d'outillage (vite, vitest) : tous les tests rejoués.
