# Tasks

Brief `docs/BRIEF_DIAGNOSTIC_PUBLIC_2026-11-27.md`. Aucun code avant l'accord de Monsieur DUCOUT sur cette proposition
(et ses choix D1 et D8 de `design.md`). Chaque correction de comportement : un test en échec d'abord.

## 1. Préalable

- [x] 1.1 Décompte sur les fichiers locaux, par région et par statut (tâche 1 du brief) : tableau au compte rendu du
  2026-11-27 ; 108 couples sur 108 non vides avec la règle du brief (critère : 80 %), 304 appels ouverts dans la
  projection locale, vitrine estimée à 100 Ko.
- [x] 1.2 Accord de Monsieur DUCOUT sur la proposition, D1 (règle de sélection) et D8 (texte de l'essai).
  (2026-11-27, questions à boutons : « Oui, commence » ; D1 « Garder les nationaux » ; D8 « Essai gratuit de 14
  jours ».)

## 2. Règle de sélection

- [x] 2.1 Option « diagnostic » de `evaluerAppel` (D1) et fonction pure `app/src/utils/diagnostic.ts` (profil depuis les
  trois réponses, décompte, échéances, sans date, montants, trois cartes triées) : tests Vitest en échec, puis verts.
- [x] 2.2 Cas limites (aucun appel, un à trois, montants rares, région inconnue, type « autre ») : tests Vitest verts.

## 3. Vitrine

- [x] 3.1 `scripts/vitrine.py` (fonction pure : appels publiés, validés, non clos ; liste compacte ; financeurs ; date) :
  tests pytest en échec, puis verts, dont « Proposée », « à corriger », rejeté et clos absents.
- [x] 3.2 `publier_chiffres.py` écrit aussi la vitrine, sans lecture de plus, essai à blanc par défaut : test pytest
  avec un faux Firestore ; document lu sur l'émulateur, taille mesurée au compte rendu.
  (2026-11-27, `253b07b` : sur l'émulateur, 11 appels, 3 623 octets ; `veille.cmd` passe `--reel`.)

## 4. Accueil

- [x] 4.1 Composant du diagnostic et du résultat, textes de la section 5 : tests Testing Library (résultat, aucun appel,
  un à trois, code postal invalide, indisponible).
- [x] 4.2 Bandeau de chiffres et corrections de l'accueil (deux textes, carte administrateur en pied de page) : test de
  page ; une seule lecture constatée dans l'outil réseau sur l'émulateur.
  (Lecture unique prouvée par le test de page ; l'outil réseau ne distingue pas les lectures dans le canal de
  Firestore : non prouvée sur l'émulateur.)

## 5. Compteur anonyme

- [x] 5.1 Règle `diagnostics` (D7) : tests de règles en échec, puis verts (lecture, modification, suppression refusées
  hors administrateur ; clé hors liste refusée ; création valide acceptée).
- [x] 5.2 Écriture du compteur à chaque diagnostic calculé (une fois par onglet) et ligne dans `/admin/testeurs` :
  tests de page verts ; parcours sur l'émulateur, trois diagnostics comptés.

## 6. Inscription après un diagnostic

- [x] 6.1 Réponses gardées en mémoire de session et intégration à un écran (D4, D5), marque d'origine (D6) : tests de
  page en échec, puis verts ; parcours à trois écrans inchangé sans diagnostic (test).
- [x] 6.2 Arrivée sur la recherche filtrée et message de première arrivée : parcours complet joué avec un compte neuf
  sur l'émulateur.
  (2026-11-27, ÉCHEC constaté : diagnostic EHPAD public 91000 (3 appels), compte neuf, intégration à un écran, profil
  enregistré (Île-de-France), réponses effacées ; mais l'arrivée se fait sur `/dashboard/porteur` et non sur la
  recherche filtrée. Cause non trouvée (course entre la fin du parcours et la redirection de `CompleteProfile`,
  suspectée) ; la visite directe de la recherche filtrée fonctionne. À corriger avant la mise en ligne.
  Cause trouvée par relevé de l'historique du navigateur : CompleteProfile monté de nouveau après la navigation vers
  la recherche, puis remplacement par le tableau de bord. Corrigé par une marque « parcours tout juste terminé » hors
  du composant (`utils/finDuParcours.ts`), test en échec avant ; rejoué avec un troisième compte neuf : arrivée sur
  `/aap/search?territory=ile-de-france`, « Vos 10 appels. Vous recevrez les nouveaux chaque lundi... ».)
- [x] 6.3 Nombre du diagnostic et nombre de la recherche filtrée comparés pour trois profils sur l'émulateur ; écart
  expliqué ou corrigé au compte rendu.
  (Un profil mesuré : le diagnostic annonce 3 appels, la recherche filtrée et le tableau de bord en montrent 10.
  Explication : le filtre posé à l'arrivée ne retient que le territoire, alors que le diagnostic applique aussi le
  statut, le type et le champ. Décision de Monsieur DUCOUT du 2026-11-27 (« Mêmes filtres à l'arrivée ») : filtre
  « Adaptés à votre structure » (`?pourMaStructure=1`, même règle que le diagnostic), retirable ; l'arrivée après un
  diagnostic l'utilise. Tests en échec avant ; sur l'émulateur : 3 appels avec le filtre, comme le diagnostic, 11
  après l'avoir retiré. Le filtre n'entre pas dans les recherches sauvegardées (le courriel du lundi ne le connaît
  pas).)
- [x] 6.4 Page Confidentialité : compteur anonyme et marque d'origine décrits.

## 7. Vérifications

- [ ] 7.1 Dix diagnostics types joués à l'écran sur l'émulateur : liste des dix cas et des trois appels montrés, aucun
  hors sujet.
  (2026-11-29, partie contenu faite, partie à l'écran à faire : dix cas calculés par `diagnostiquer()` sur la vitrine
  figée du jour (`app/src/test/donnees/vitrine_2026-11-29.json`, 298 appels), test
  `app/src/test/diagnosticsTypes.test.ts` vert (propriétés de D1 tenues pour les 30 cartes, aucun défaut du code) ;
  jugement dans `docs/DIAGNOSTICS_TYPES.md` : 8 cartes pertinentes, 7 discutables, 15 hors sujet. Critère « aucun hors
  sujet » NON atteint : causes (appels d'un autre département, fiches qui ne sont pas des financements, appels de
  recherche « ouverts à toute structure », type « autre », qualification erronée) et pistes à décider par Monsieur
  DUCOUT dans le document.)
  (2026-11-29 au soir : décompte de la première version ci-dessus remplacé après les pistes 3, 4 et 7 du choix D19,
  `3ca1786` : 9 pertinentes, 10 discutables, 11 hors sujet ; critère toujours non atteint.)
- [x] 7.2 Lint, types, mise en forme, tests de l'application, tests de règles, tests Python, ruff et mypy verts ;
  relecture adverse.
  (2026-11-27 : contrôles verts ; relecture faite, 10 constats confirmés non corrigés, listés dans `REPRISE.md`
  (entrée de 21 h 30) : C2, C4, C5, C6 importants. 23 h 30 : C2, C4, C5, C6, C3 et C7 corrigés, tests en échec avant,
  C2 et C6 joués sur les émulateurs ; 385 tests de l'application et 100 de règles verts ; puis C8 et C10 (389 tests) ;
  2026-11-28 : C9 (390 tests) ; relecture adverse de C2 et de la purge : purge sans défaut ; C2, les comptes créés
  avant la correction n'ont pas de trace et pouvaient encore effacer puis recréer leur document pour un nouvel essai :
  `scripts/poser_traces_essai.py` (tests en échec avant, 8 verts ; émulateur : 7 traces posées, trace existante
  intacte, relance sans effet) ; lancé sur le vrai projet le 2026-11-29 avant les règles : voir 7.3.)
- [x] 7.3 Mise en ligne sur accord écrit : `scripts/poser_traces_essai.py` (essai à blanc puis `--reel`), première
  vitrine publiée, puis règles et hébergement dans une seule commande ; nom du fichier servi et lecture du document.
  (2026-11-29, accord direct de Monsieur DUCOUT à boutons, « Oui, et prolonger les 3 » : 5 traces posées (relance : 0),
  3 essais terminés prolongés jusqu'au 2026-12-29 (`scripts/prolonger_essais.py`, sauvegarde avant écriture) ; 47
  commits poussés (`4bfda73..de1d323`) ; index, puis règles et hébergement en une commande (« released rules »,
  « release complete ») ; site servi : `assets/index-DJCRucjc.js` ; vitrine : 291 appels, 119 financeurs, 109 477
  octets, lue sans compte (200) ; sans compte, `essais`, `diagnostics`, `messages`, `users` et la liste des
  conversations refusés (403).)
- [ ] 7.4 Vérification manuelle par Monsieur DUCOUT : un diagnostic sur le vrai site, puis une inscription après
  diagnostic avec un compte de test.
