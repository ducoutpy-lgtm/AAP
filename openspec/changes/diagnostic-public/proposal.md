# Proposal

## Why

Un visiteur ne voit aujourd'hui aucune preuve de valeur avant de créer un compte : la recherche et les fiches exigent
un compte (décision du 2026-10-20), l'accueil n'affiche ni chiffre ni appel, et il faut un accueil et trois écrans après
l'inscription avant de voir un appel ; 5 comptes et 0 retour de testeur au 2026-11-13. Monsieur DUCOUT demande
(brief `docs/BRIEF_DIAGNOSTIC_PUBLIC_2026-11-27.md`) qu'un visiteur obtienne, en trois réponses et sans compte, le
nombre d'appels ouverts pour sa structure et trois appels nommés.

## What Changes

- Accueil : formulaire de diagnostic (type d'établissement, statut, code postal) et bloc de résultat (nombre d'appels
  ouverts, échéances sous 30 jours, montants connus, trois cartes avec leur raison), textes de la section 5 du brief.
- Nouveau document public `statistiquesPubliques/vitrine` : liste compacte des appels publiés, validés et non clos,
  écrite après la veille du lundi. Pourquoi : une seule lecture Firestore par diagnostic (quota gratuit épuisé le
  2026-11-26), et aucune lecture de la collection `aap` par un visiteur.
- Inscription après un diagnostic : réponses reprises (mémoire de session du navigateur, jamais dans l'adresse),
  intégration réduite à un écran, arrivée sur la recherche filtrée. Sans diagnostic, rien ne change.
- Compteur anonyme des diagnostics (nouvelle collection `diagnostics`, création seule, clés et valeurs fermées) et sa
  ligne dans `/admin/testeurs`.
- Corrections de l'accueil : deux promesses inexactes (alertes, candidature), carte administrateur retirée du haut de
  page (lien en pied de page), bandeau de chiffres.

## Capabilities

### New Capabilities

- `diagnostic-public` : diagnostic sans compte sur l'accueil, son résultat, la reprise des réponses à l'inscription
  et le compteur anonyme.
- `vitrine-publique` : contenu, règles de sélection et publication du document `statistiquesPubliques/vitrine`, lu par
  le diagnostic et le bandeau de chiffres.

### Modified Capabilities

Aucune : la recherche et les fiches restent réservées aux comptes (`consultation-aap-scrapes` inchangée), et le lien
« Voir les appels à projets » de l'accueil reste.

## Hors périmètre

Ouverture de la recherche sans compte ; requalification des fiches et réglage des recommandations (question 29 b) ;
paiement et issue de fin d'essai ; pages par région ; rapport par établissement ; schéma `AapNormalized` et type `AAP`
inchangés ; test à cinq personnes (reporté) ; mentions « 14 jours d'essai » hors du diagnostic (Tarifs, reste de
l'accueil).

## Impact

- Application : `LandingPage.tsx`, utilitaire pur `utils/diagnostic.ts` (réutilise `recommandations.ts` : une seule
  version des règles), `ParcoursIntegrationPage.tsx`, `TesteursPage.tsx`, page Confidentialité.
- Règles Firestore : collection `diagnostics` ; `statistiquesPubliques/{docId}` couvre déjà la lecture publique.
- Scripts : `scripts/publier_chiffres.py` écrit aussi la vitrine depuis la lecture qu'il fait déjà (aucune lecture
  de plus le lundi).
- Point à trancher : l'essai de 14 jours est imposé depuis la décision du 2026-11-27 (point 8 de la troisième passe),
  alors que le diagnostic annonce « Gratuit pendant la période de test, sans carte bancaire. » [À VALIDER - Monsieur
  DUCOUT]

## Coût estimé

Zéro euro d'API (aucun modèle). Environ 21 heures selon le brief (estimation non mesurée). Base : une lecture et une
écriture par diagnostic, une écriture par semaine.
