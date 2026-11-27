# Design

## Context

Voir `proposal.md` (Why) et les specs `diagnostic-public` et `vitrine-publique`. Constats vérifiés le 2026-11-27 avant
d'écrire ce document (section 9 du brief) :

- `evaluerAppel` (`app/src/utils/recommandations.ts`) fonctionne sans « objets du projet », mais écarte alors tout appel
  national qui ne cite pas le type d'établissement (ligne `if (national) return null`) : utilisé tel quel, le
  diagnostic ne montrerait presque que les appels de la région.
- `regionDepuisCodePostal` traite la Corse (20) et l'outre-mer 971 à 976 (testés) ; 975, 977, 978 et 98 rendent une
  région vide.
- `scripts/publier_chiffres.py` et `scraping/alertes.py` lisent déjà toute la collection `aap` chaque lundi.
- La règle `match /statistiquesPubliques/{docId}` autorise la lecture publique de tout document : `vitrine` est couvert
  sans modification.
- `users/{uid}` n'accepte de son propriétaire que cinq champs ; `porteurProfiles/{uid}` est écrit librement par lui.
- Aucun outil de mesure d'audience sur le site.
- Décompte local (tâche 1, fichiers locaux, aucune lecture de la base) : 304 appels publiés, validés et non clos dans la
  projection locale (447 fiches publiées dans la base au 2026-11-26, dont une part non validée ou validée dans la base
  seulement) ; 94 nationaux ; 144 sans date ; 56 avec un montant connu ; vitrine estimée à 100 Ko pour 304 appels.

## Goals / Non-Goals

**Goals:** une lecture par diagnostic ; une seule règle de sélection, partagée avec les recommandations ; aucune lecture
de plus le lundi ; aucune donnée personnelle dans le compteur.

**Non-Goals:** mesure d'audience générale du site ; liaison d'un diagnostic précis à un compte précis (le compteur est
anonyme ; les taux de la section 10 du brief se calculent par période).

## Decisions

### D1. Règle de sélection : `evaluerAppel` en mode diagnostic (validé le 2026-11-27, « Garder les nationaux »)

Le diagnostic appelle `evaluerAppel` avec un profil construit des trois réponses et une option « diagnostic » qui :
garde les appels nationaux non contredits (au lieu de `if (national) return null`) ; compte tout appel non écarté, sans
seuil de points (le seuil 3 suppose des objets de projet). Restent appliqués, comme aujourd'hui : appel visible et non
clos ; territoire égal à la région ou « france » ; destinataires contraires au statut écartés (« tous » ou non précisés
gardés) ; champ contraire au type écarté ; appel national de recherche seule et Horizon Europe écartés sauf profil de
recherche. Les trois cartes reprennent les raisons produites par `evaluerAppel`.

Pourquoi : une seule règle (cas déjà vu entre `recherche.ts` et `alertes.py`), et un résultat non vide. Alternative
écartée : `evaluerAppel` tel quel ; mesure du décompte local : de 1 (Guadeloupe) à 22 (Auvergne-Rhône-Alpes) appels
régionaux par région, contre 40 à 96 avec les nationaux. Choix de Monsieur DUCOUT du 2026-11-27 : garder les
nationaux non contredits, la région en premier dans les trois cartes.

### D2. Vitrine écrite par `publier_chiffres.py`

Une fonction pure `vitrine(aaps, maintenant)` dans `scripts/vitrine.py`, appelée par `publier_chiffres.py` après la
lecture qu'il fait déjà (champs lus étendus : territoires, destinataires, objets, clôture, montant, champ, types cités).
Pourquoi : zéro lecture de plus le lundi. Alternative écartée : `scripts/publier_vitrine.py` lancé à part par
`veille.cmd` (brief, tâche 4) : une lecture complète de plus (environ 1 100 lectures par semaine). Écart au brief,
signalé.

### D3. Une lecture côté navigateur

L'accueil lit `statistiquesPubliques/vitrine` une fois ; le bandeau (nombre d'appels, financeurs, date) et le diagnostic
en sont calculés. `statistiquesPubliques/accueil` reste lu par la page Financeurs seulement.

### D4. Réponses gardées pour l'inscription

Clé `diagnostic` dans `sessionStorage` : `{ type, statut, codePostal }`, effacée après l'intégration. Jamais dans
l'adresse : une adresse se partage et se journalise.

### D5. Intégration à un écran

Avec des réponses gardées : un écran (rappel des réponses, nom de la structure, conditions générales). La ville, exigée
aujourd'hui à l'écran 1, reste vide et se complète dans Mon profil. Pas d'écran d'offres : l'essai démarre comme pour
toute inscription. Arrivée sur `/aap/search` avec les filtres du profil.

### D6. Marque d'origine dans le profil

`porteurProfiles/{uid}.origine = 'diagnostic'` et `diagnosticLe` (date du serveur). Pourquoi : n'ouvre pas la règle de
`users`. Mention à ajouter à la page Confidentialité.

### D7. Collection `diagnostics`

Création sans compte : clés `type`, `statut`, `region`, `trouves`, `creeLe` seulement ; valeurs dans les listes du
parcours (types, formes juridiques, régions ou vide) ; `trouves` entier de 0 à 2 000 ; `creeLe` = date du serveur ;
lecture par l'administrateur seul ; ni modification ni suppression. Un document par diagnostic calculé et par onglet.

### D8. Texte de l'essai (validé le 2026-11-27, « Essai gratuit de 14 jours »)

Le brief demande « Gratuit pendant la période de test, sans carte bancaire. » ; l'essai de 14 jours est imposé depuis la
décision du 2026-11-27 (point 8 de la troisième passe). Texte retenu par Monsieur DUCOUT : « Essai gratuit de 14
jours, sans carte bancaire. »

## Risks / Trade-offs

- [Écritures abusives du compteur, quota gratuit de 20 000 écritures par jour] → valeurs fermées, un document par
  onglet, suivi dans `/admin/testeurs` ; App Check plus tard.
- [Vitrine d'une semaine : un appel validé le mardi n'y paraît que le lundi suivant] → date affichée sur l'accueil.
- [Le nombre N du diagnostic diffère du nombre de la recherche filtrée] → mesure sur trois profils aux émulateurs
  (tâche 6.3) ; la première arrivée affiche le nombre de la recherche.
- [Écart entre la projection locale (304) et la base] → le premier essai à blanc de la vitrine donnera le vrai nombre.

## Migration Plan

Après accord écrit : publier une première vitrine (le diagnostic sans vitrine afficherait « indisponible »), puis
mettre en ligne règles et hébergement ensemble. Retour arrière : version précédente de l'hébergement et des règles depuis
la console Firebase ; la vitrine peut rester (lecture publique sans effet).

## Open Questions

Seuils de la section 10 du brief (15 %, 20 %, moins de 15 %) : à valider par Monsieur DUCOUT, sans effet sur le code.
