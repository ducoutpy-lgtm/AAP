# Questions en attente de Monsieur DUCOUT

La session écrit ici ce qui demande sa décision et continue sur autre chose. Il répond quand il veut ; une question
tranchée est déplacée en bas avec sa réponse et sa date.

## Ouvertes

Choix par défaut du 2026-11-29, à revoir (plan jusqu'au 30/11 à 21 h 30 validé une fois par Monsieur DUCOUT,
bouton « Valider le plan », après sa règle « demande un plan, c'est insupportable de valider toutes les 5 minutes ») :
appliqués sans nouvelle question ; à revoir quand il le souhaite.

- D1. Relecture adverse de la vague 2 : constats importants corrigés (test en échec avant), mineurs notés seulement.
- D2. Contraste : teintes plus foncées de la palette pour le texte (erreur 700, alerte 800, gris 500 ou 600) ; icônes
  inchangées.
- D3. Types : type `AAP` inchangé (règle du projet), alias commun « appel avec identifiant » seulement.
- D4. « Compte suspendu » affiché à tort : aucun changement de code. Il ne touche qu'un onglet ouvert avant la mise en
  ligne du 2026-11-29 ; le nouveau code ne peut pas atteindre un ancien onglet.
- D5. Veille automatique du lundi 30/11 à 8 h : laissée telle quelle (import, tri, chiffres, purge du compteur).
- D6. Les 39 fiches restantes : même règle que le 29/11 (import « à valider », tri, non qualifiées gardées en file).
- D7. Une vérification lourde en échec lundi : aucune mise en ligne, compte rendu.
- D9. Vague 2 : points laissés en l'état, notés (défauts antérieurs ou choix de présentation) : fonctions serveur non déployées : environ 5 messages en anglais, et `onApplicationCreated` contrôle un champ `team`
  jamais écrit ; valeur `deadline_reminder` gardée pour un futur rappel d'échéance ; `echantillon.py` réexporte tous
  ses anciens noms par prudence. Étiquettes du calendrier : fond foncé d'une teinte (rouge 600, ambre 700, bleu 600,
  gris 500) après la relecture approfondie, choix de teinte par défaut, à revoir à l'écran.
- D10. Lectures de la recherche (point 2 de la note du 29/11) : cache des fiches publiées partagé dans la session du
  navigateur (recherche, tableau de bord, recommandations), plutôt qu'un résumé publié par un script.
- D11. Portail appelsprojetsrecherche.fr (point 4) : fusion avec le fichier existant, écriture atomique, métadonnées
  perdues (champ, contrôle, qualification) récupérées depuis la sauvegarde du 2026-10-21, sans frais ; fiches nouvelles
  qualifiées par le modèle local lundi, jamais par l'API payante.
- D12. Essai (point 11) : trace gardée par compte (votre décision 55), sans hachage de l'adresse (nouveau traitement
  de donnée personnelle) ; la coupure de toutes les écritures d'un compte suspendu (règles) se fait lundi, sur
  l'émulateur ; le courriel du lundi n'est plus envoyé à un compte suspendu ; un compte rétabli retrouve son statut
  d'avant la suspension.
- D13. Alertes par courriel (point 12) : gardées cochées par défaut, base légale corrigée en « intérêt légitime »
  (alerte d'un service demandé par l'utilisateur, désactivable à tout moment) dans la page Confidentialité, au lieu de
  les décocher (le diagnostic promet les nouveaux appels chaque lundi). À revoir par le DPO (Monsieur DUCOUT).
- D14. Outillage (point 14) : versions des outils Python épinglées ; fonctions serveur dans l'intégration continue ;
  la poussée reste dans le bouton groupé de 19 h.
- D15. Documentation (point 15) : `CLAUDE.md` n'est touché que dans ses lignes d'état (son élagage est votre
  décision : liste des contradictions proposée dans REPRISE.md) ; un changement OpenSpec dont il ne reste que votre
  vérification n'est pas archivé.
- D8. Écritures et mises en ligne regroupées en deux boutons : 29/11 vers 19 h (poussée vers GitHub seulement) et
  30/11 vers 20 h (import et tri, vitrine, poussée, mise en ligne du site ; règles et index seulement s'ils ont changé).

3. (2026-10-27) Relire la file « Proposée, non relue » de `/admin/aaps` (121 fiches au 2026-11-13, même nombre que le
   2026-10-28, dont 24 appels européens de santé du connecteur Funding & Tenders, titres en anglais). Les appels signalés
   urgents le 2026-10-28 (novap, Idéa'Dom, Émergence du Cancéropôle Nord-Ouest, CGSS Martinique, CFPPA Aisne) sont clos
   depuis le 30 et le 31 octobre. À sa charge.
5. (2026-10-23) Démonstration financeur complète (`docs/DEMO_FINANCEUR.md`) et ouverture de la facturation Blaze. À sa
   charge. Les testeurs et les mentions légales sont tranchés (voir en bas).
9. (2026-10-28) Vérification 5.1 du changement `famille-conferences-des-financeurs` : ligne « Conférences des
   financeurs » de `scraping/REGISTRE_SOURCES.md` et fiches CFPPA dans `/admin/aaps`. À sa charge.
11. (2026-11-13) Netlify : arrêter les constructions du site `teal-twilight-a7fcf3` (décision prise, voir en bas). À
   faire par lui dans Netlify (Project configuration > Build & deploy > Continuous deployment > Build settings >
   Configure > Stopped builds).

17. (2026-11-13) Extraction des appels des conférences des financeurs publiés en PDF : devis 0,59 euro au plus pour 211
   textes (202 PDF, 9 pages web ; trois appels par texte supposés, le réel est souvent la moitié), au-delà du reste de la
   délégation de la semaine (0,449 euro). Plafond prévu : 3,463 euros (cumul 2,873 plus devis). Puis contrôle et
   qualification (devis à part, environ 0,07 euro) et import en « à valider ». Oui / non.
18. (2026-11-13) Bornes de la lecture des PDF : 20 Mo et 40 pages au plus par fichier. À garder ou à changer.
19. (2026-11-13) Choix par défaut des recommandations (`recommandations-profil`) : GCS rangé en public et privé non
   lucratif ; exercice coordonné sans statut déduit ; appel écarté s'il ne cite que d'autres types d'établissement, si son
   champ contredit le profil, s'il ne finance que de la recherche, ou s'il est national sans élément concret commun ;
   seuil de 3 points. À valider sur le tirage de vingt recommandations.

20. (2026-11-13) Sécurité, relevée par l'audit du parcours candidat : la règle Firestore laisse un compte réécrire son
   propre rôle (`userType`) dans `users` (`app/firestore.rules`, ligne 46), donc se donner le rôle administrateur ; les
   pièces de candidature sont lisibles par tout compte connecté qui connaît leur chemin (`app/storage.rules`, ligne 29).
   Proposition : changement dédié (règle qui interdit de modifier son rôle, tests de règles sur l'émulateur), puis
   déploiement des règles sur son accord. Oui / non.
21. (2026-11-13) Candidature à une fiche importée : elle porte `financeurId = "scraped"` et n'est transmise à personne,
   alors que l'écran dit « transmis à {financeur} ». Proposition : pour une fiche importée, « Candidater sur le site
   officiel » (lien de l'annonce) et un suivi tenu par le candidat. À trancher.
22. (2026-11-13) Mise en ligne des corrections du soir (recommandations, parcours candidat sans impasse). Oui / non.

Questions du 2026-11-21, nées de la relecture de l'application (changement `corrections-relecture`, signalements dans
`openspec/changes/corrections-relecture/signalements.json`) :

34. Mise en ligne groupée des corrections des 20 et 21 novembre : pousser sur GitHub les commits locaux faits depuis
   le 2026-11-20 à 20 h 20 (de `99bd416` au dernier), puis déployer l'hébergement et les règles Firestore (règles des candidatures et des appels bornées, 43 tests verts). Oui /
   non.
35. Compteur de vues des appels (toujours 0, d'où un taux de conversion à 0 %) : (a) l'alimenter (+1 à l'ouverture de la
   fiche, règle qui n'autorise que cet ajout) ; (b) retirer les vues et le taux de conversion des écrans ; (c) les
   afficher « non mesuré ».
36. Case « Se souvenir de moi » de la connexion (sans effet : la session reste ouverte, même décochée, ce qui pose
   problème sur un poste partagé d'établissement) : (a) la brancher (case décochée : session fermée à la fermeture du
   navigateur) ; (b) la retirer.
37. Thématique des appels saisis par un financeur : ils n'ont pas de champ classé, donc le filtre « Santé » ou
   « Médico-social » les écarte, ainsi que le courriel du lundi. Proposition : déduire la thématique des « Secteurs ciblés »
   du formulaire, dans l'application et dans `scraping/alertes.py`. Oui / non.
38. Jour de clôture hors de la métropole : un appel paraît « Clôturé » le soir de son dernier jour en Guadeloupe,
   Martinique et Guyane (comptage en heures depuis minuit UTC). Proposition : compter en jours du calendrier, règle
   commune à l'import, à l'application et au courriel. Oui / non.
39. Clôture d'un appel par son financeur : le tableau de bord annonce « Modifier, clôturer », mais aucun bouton ne clôture.
   Proposition : un bouton « Clôturer » dans « Mes appels » (les nouvelles règles autorisent déjà publié vers clôturé).
   Oui / non.
40. Avis du financeur : la page d'évaluation l'écrit dans `financeurFeedback`, que la page du candidat ne lit pas ; le
   candidat ne le voit donc jamais (déjà relevé le 2026-11-13, laissé hors périmètre). Le candidat doit-il voir l'avis du
   financeur ? Oui / non.
41. Régions d'outre-mer dans Mon profil : le champ Région ne propose que les 13 régions de métropole, alors que le
   parcours d'intégration enregistre La Réunion, la Guadeloupe, la Martinique, la Guyane ou Mayotte ; l'enregistrement est
   alors bloqué (déjà noté hors périmètre de `recommandations-profil`). Ajouter ces cinq régions à la liste. Oui / non.
42. (2026-11-22) Désabonnement du courriel du lundi : aucun écran ne permet de l'arrêter (le courriel renvoyait à un réglage
   de « Mon profil » qui n'existe pas). Depuis le 2026-11-22, le courriel dit « répondez à ce message en écrivant
   « Désabonnement » » : la réponse arrive dans la boîte d'envoi, et c'est à vous d'arrêter l'envoi pour ce compte.
   Proposition : une case « Recevoir le courriel du lundi » dans Mon profil (modification de l'application, puis mise en
   ligne sur votre accord). Oui / non.
43. (2026-11-24) Scripts `scripts/depublier_non_controlees.py` (20/10, 34 fiches à dépublier « en attente d'accord ») et
   `scripts/corriger_financeur_relais.py` : je ne trouve pas la preuve qu'ils ont été joués. Ils écrivent en base par
   défaut. Les ranger avec les migrations jouées (`scripts/migrations_jouees/`), ou les garder ? À trancher.
44. (2026-11-25, relecture du plan niveau A) Filtre des liens du nom de structure dans le courriel : un domaine nu n'est
   retiré que si son extension est l'une des 38 extensions courantes (fr, com, org, net, eu, info, io, ly, co...) ; les
   extensions qui sont aussi des mots français (de, la, et...) sont écartées pour garder « EHPAD St.Joseph ». Risque
   restant : « x.ai » ou « x.de » passent. Garder cette liste ? Oui / non.
45. Suivi externe d'une fiche importée clôturée (« J'ai déposé ma candidature : la suivre ici ») : la règle l'autorise
   (envoyé d'emblée, fiche visible). Autre voie : masquer le bouton sur une fiche clôturée. Garder la règle ? Oui / non.
46. Un administrateur qui publie le brouillon d'un financeur depuis `/aap/:id/edit` le valide du même coup (même bloc que
   « Valider et publier »). D'accord ? Oui / non.
47. Montants : devant un multiplicateur, le point est lu comme une décimale, d'où « 12.500 k€ » = 12 500 € (et non
   12,5 millions) ; la seule valeur réelle de ce type (« 1.120 millions d'euros » du GIRCI) vaut bien 1,12 million.
   D'accord ? Oui / non.
48. Petits choix faits par la relecture : heure retirée du panneau du jour du calendrier (une clôture n'a pas d'heure) ;
   corbeille des notifications qui supprime définitivement, sans confirmation ; `rejeux.json` coupé laissé tel quel et
   signalé chaque lundi, sans réparation automatique ; après une erreur passagère de lecture d'une adresse, la fenêtre
   du courriel avance quand même pour les autres candidats. D'accord avec les quatre ? Oui / à revoir.
49. Sécurité : tout compte en période d'essai peut lire par le kit Firebase les appels non publiés (brouillons, rejetés),
   et un visiteur un appel publié encore « Proposée » ; l'écran ne les montre pas. Resserrer la règle de lecture demande
   de revoir les requêtes de liste (recherche, calendrier, tableaux de bord). Le faire maintenant ? Oui / plus tard.
50. Messagerie : la page lit une collection `conversations` sans règle ni code qui l'écrive ; elle n'affiche donc jamais
   rien. La construire (règles, création des conversations), ou retirer la page du menu en attendant ? Construire /
   retirer / laisser.
51. Suspension : un compte suspendu peut supprimer son document `users` puis le recréer en essai. Interdire la
   suppression par le compte demande de faire passer la suppression du compte par une fonction serveur. Le faire ?
   Oui / plus tard.
52. Compteur de vues : un compte peut ajouter une vue à chaque ouverture, sans limite (un candidat qui recharge sa page
   fait monter le compteur). Une vue par compte et par appel demanderait une collection de plus. Le faire ? Oui / non.
53. Mises à niveau majeures (tâche 1.5) : `firebase` 10 vers 12 et `react-router-dom` 6 vers 7, pour les 13 failles
   restantes (5 élevées) ; travail à part, avec tous les parcours rejoués sur les émulateurs. Le lancer ? Oui / plus tard.
54. Messagerie et suppression du compte (RGPD, relecture du 2026-11-27) : « Supprimer mon compte » n'efface ni les
   messages ni les conversations ; ils gardent l'identifiant du compte supprimé, et l'autre participant les voit encore.
   Effacer les messages envoyés par le compte supprimé / les anonymiser (identifiant remplacé par « compte-supprime »,
   texte gardé pour l'autre participant) / les garder tels quels (à dire dans la page Confidentialité).

Réponses du 2026-11-13 à 21 h 20 (choix à cocher, relayés par la séance de pilotage) : 17 « Oui, 0,59 € » ; 20 « Oui,
corriger » (fait : changement `regles-role-protege`, 30 tests de règles verts) ; 21 « Lien site officiel » ; 22 « Avec
le correctif » (une seule mise en ligne, site et règles ensemble). La dépense (17) et la mise en ligne (22) attendent
son « oui » direct dans la conversation de la séance AAP, selon la règle de la séance.
« Oui pour les deux » écrit par Monsieur DUCOUT dans la conversation le 2026-11-13 vers 22 h 40 : mise en ligne faite
(site et règles Firestore, « released rules », version `index-DWY0k7Mk.js` servie) ; extraction des PDF des
conférences lancée en tâche de fond avec `--plafond 3.463` (journal `scraping/logs/extraction_pdf_cfppa_2026-11-13.log`).

## Tranchées

| Date | Question | Réponse |
|---|---|---|
| 2026-10-28 | Délégation et petit budget de pilote | Accordés dans la conversation (« oui »), pour cette session |
| 2026-10-28 | 10. Les 47 `url_validee` posées par la session au lot B1 | « Oui, corrige », puis « Marqueur propre » : champ `page_ciblee` (changement `page-ciblee-par-la-session`), 47 sources migrées sans perte de lecture, Landes, Oise et Seine-Saint-Denis « à vérifier » |
| 2026-11-13 | 11. Crédits Netlify consommés par les poussées (site `jazzy-tarsier-6499a9`, 15 crédits par déploiement, 300 par mois) | « Oui, pousse » : constructions arrêtées par Monsieur DUCOUT dans Netlify ; poussées vers GitHub reprises |
| 2026-11-13 | 12. Les 25 autres `url_validee` posées par une session « à confirmer à l'écran » (27 et 28 octobre) | « Oui, migre-les » : 25 sources migrées vers `page_ciblee`, 0 écart de lecture ; plus aucune `url_validee` « à confirmer » au registre ; les 4 adresses posées avec son accord du 2026-10-21 restent telles quelles |
| 2026-11-13 | 4. Redéployer l'hébergement et les règles depuis `app` | « Oui, mets en ligne » : déploiement fait le 2026-11-13 à 14 h 49 depuis la séance de pilotage (`firebase deploy --only hosting,firestore:rules`, « Deploy complete! ») ; `/documents/ars_corse/media_141914.pdf` ne renvoie plus de PDF et la page d'accueil sert la compilation du jour ; tâche 2.1 de `pieces-jointes-hors-ligne` revérifiée par la session (réponse `text/html`) ; `/aap/search` affiche « 378 appels à projets » vers 15 h 45, lui étant connecté |
| 2026-11-13 | 1. Délégation (budget de pilote, imports en « à valider », commit et push en fin de changement) | « Oui, permanente » (choix à cocher, séance de pilotage). Effet seulement quand Monsieur DUCOUT l'aura écrite lui-même dans `CLAUDE.md` ; d'ici là, son accord est demandé comme d'habitude |
| 2026-11-13 | 2. Critères de réussite du pilote (`docs/PILOTE_MVP.md`) | « Oui, tels quels ». À faire par la session : bilan du pilote (2026-10-28 au 2026-11-11) contre les cinq seuils, et chiffrage du passage à l'échelle |
| 2026-11-13 | 3 bis. Doublons (`docs/DOUBLONS.md`) | « La séance, avec sauvegarde » : après la correction du rapprochement par numéro d'axe, la session rejette les doublons avec une sauvegarde préalable et lui remet la liste ; jamais l'« Axe 3 » du Pas-de-Calais. Écriture en base confirmée par lui dans la conversation avant exécution |
| 2026-11-13 | 3 ter et 7. Ancien test en échec, rapprochement des doublons par numéro d'axe | « Oui, les deux » |
| 2026-11-13 | 6. Courriel récapitulatif de la veille chaque lundi depuis contact@arcadiaco.fr | « Oui » |
| 2026-11-13 | 8. Lecture des appels publiés seulement en PDF | « Oui, avec devis » : changement OpenSpec, bibliothèque `pypdf`, devis écrit et accepté avant tout appel au modèle |
| 2026-11-13 | 11 (suite). Site Netlify `teal-twilight-a7fcf3` (version d'avril) | « Arrêter les constructions », à faire par lui dans Netlify |
| 2026-11-13 | 5. Testeurs | « Pas de test, on continue comme ça pour le moment, la plateforme n'est pas assez développée pour soumettre au test » : aucune invitation ; la prochaine livraison est du développement |
| 2026-11-13 | 5. Mentions légales encore « à valider » | Mesure d'audience : « Oui, aucun outil » pendant le test (mentions à retirer dans Mentions légales et Confidentialité) ; durées de conservation : « Oui, je confirme » ; tarifs et résiliation : « Tarifs provisoires » (aucun paiement pendant le test, résiliation fixée à l'ouverture du paiement) ; clause de litige : « Garder pour le test » (relecture par un conseil avant l'ouverture du paiement) ; emplacement des comptes et des fichiers vérifié le 2026-11-13 (comptes de connexion aux États-Unis, base en Union européenne `eur3`, stockage de fichiers aux États-Unis `US-CENTRAL1`, vide), texte proposé. Pages modifiées dans le code le 2026-11-13 au soir (changement `mentions-legales-decisions`, tests verts) ; mise en ligne sur son accord ; relecture de la clause de litige par un conseil avant l'ouverture du paiement |
| 2026-11-13 | 13 à 15. Rejet des doublons, mise en ligne, veille sans fenêtre | « Oui, les trois » (dans la conversation) : 43 fiches archivées après sauvegarde `scripts/sauvegardes/doublons_2026-11-13_1744.json` (363 publiées, 109 dans la file) ; hébergement mis en ligne deux fois (pages légales, appels clos masqués, puis date de mise à jour des pages au 13 novembre), version `index-UGUi_gyX.js` servie ; action de la tâche planifiée remplacée par `wscript.exe "...\scraping\veille_cachee.vbs"`, prochain passage lundi 16 novembre à 8 h |
| 2026-11-16 | 24, 26, 27, 28. Mise en ligne des alertes des recherches, de l'export des données, des règles du stockage et des correctifs financeur et premier clic | « Oui, mets en ligne » (dans la conversation) : relecture à plusieurs agents d'abord (19 constats, 11 confirmés, corrigés par `corrections-relecture-16-novembre`), puis `firebase deploy --only hosting,storage --project aapi-11bc3` : « released rules storage.rules », « Deploy complete! » ; version servie `index-BB_FScPX.js`, qui contient « Enregistrer cette recherche », « Télécharger mes données » et « suivez-le sur cette page ». Règles Firestore non déployées (question 31) |
| 2026-11-16 | 31. Règles Firestore corrigées après la relecture (propriétaire figé des recherches, favoris et notifications ; financeur suspendu lit ses appels) | « Oui, déploie les règles » (dans la conversation) : 36 tests de règles rejoués juste avant, `firebase deploy --only firestore:rules --project aapi-11bc3` : « released rules firestore.rules », « Deploy complete! » ; contrôle sur la vraie base : lecture sans compte des appels publiés acceptée, lecture sans compte des recherches sauvegardées refusée (« PERMISSION_DENIED ») |
| 2026-11-16 | 30. Extraction des 341 textes nouveaux de la veille du 16 novembre (devis 0,52 euro) | « Oui, 0,52 € » (dans la conversation) : `extraction_locale.py --extraire --moteur api --plafond 3.982` : « 1516 réussites (189 nouvelles), 50 échecs ; coût cumulé 3.889 euros », soit 0,427 euro ; puis contrôle de 76 fiches dans la délégation (0,054 euro, cumul 3,943), après correction d'un défaut qui rendait le devis du contrôle illisible (sortie des scripts enfants en UTF-8) ; qualification arrêtée au devis (question 32) |
| 2026-11-17 | 32. Qualification des fiches contrôlées le 16 novembre (devis 0,054 euro) | « Oui, 0,054 € » (dans la conversation) : 74 fiches qualifiées pour 0,028 euro (cumul 3,971), `--plafond 3.997` ; import `--a-valider` : « 159 crees, 435 mis a jour » ; base : 1 080 fiches, 363 visibles du public (inchangé), file « Proposée » 171 (62 créées le 17), 94 « à corriger » et 3 rejetées créées le 17. Semaine du 16 novembre : 0,509 euro dépensé (0,50 de délégation plus ses deux accords) |
| 2026-11-18 | Tri de la file « à valider » (il arrête de relire 167 fiches non triées, dont deux Béatrice Denys) | « oui ok change la phrase de délégation » ; « tu dois me proposer uniquement les fiches où il y a un doute » : `scripts/trier_file.py --reel` (sauvegarde `scripts/sauvegardes/tri_file_2026-11-18_1114.json`) : 23 doublons rejetés, 83 fiches publiées, 61 laissées avec leur motif (dont 4 gardées par la séance à la lecture de l'essai à blanc) ; 450 fiches visibles du public ; tri lancé ensuite par la veille de chaque lundi |
| 2026-11-18 | Mise en ligne de l'hébergement (FAQ corrigée, réglage Firestore, retrait de la conversion d'avril) | « OUI après » : faite après le tri, `firebase deploy --only hosting --project aapi-11bc3` (« Deploy complete! »), version servie `index-DhLlUBUZ.js` avec la nouvelle réponse de la FAQ ; gratuit (offre Firebase sans facturation) |
| 2026-11-19 | 23. Documents réutilisables | « (b) maintenant, (a) plus tard » (choix à cocher, séance de pilotage) : textes réutilisables sans stockage de fichiers ; pièces jointes à l'ouverture de Blaze |
| 2026-11-19 | 25. Suppression du compte en libre-service | « Proposition telle quelle » (séance de pilotage) ; mise en ligne des règles sur son accord, comme d'habitude |
| 2026-11-19 | 29. Recommandations trop larges | « (a) maintenant, (b) ensuite » ; (b) par le modèle local, et non par l'API (réponse à 33) |
| 2026-11-19 | 33. Lecture des PDF par la veille | Aucune des trois voies : lecture par le **modèle local** de son ordinateur, à zéro euro ; rien ne presse (mise à jour hebdomadaire, une lecture d'une semaine n'est pas grave) ; « il faut minimiser les coûts de traitement de la préqualification », « c'est la même chose pour tout » (relayé par la séance de pilotage) |
| 2026-11-19 | Voie de la lecture locale des PDF, puis tâche de nuit | « Voie A, tout local » puis « Oui, lundi 23 h » (dans la conversation) : contrôle et qualification en local (`--moteur ollama`), mesure contre Haiku (`scraping/LOCAL_CONTRE_HAIKU.md`), tâche Windows « AAP Sante - lecture locale des PDF » créée (lundi 23 h, limite 12 h, pas sur batterie) |
| 2026-11-20 | Demande groupée des deux heures en autonomie (poussée et mise en ligne) | « Oui : pousse les 3 commits sur GitHub, et mets en ligne les règles Firestore et l'hébergement » (dans la conversation) : commits poussés (`220aa51..d6cb729`) ; règles Firestore (suppression du compte, champs figés) et site (`index-BHWkCLGZ.js` : textes réutilisables, recommandations plus strictes, suppression du compte) en ligne à 20 h 20 ; la règle « modèle local d'abord » reste à recopier par lui dans `CLAUDE.md` |
| 2026-11-21 | 34. Mise en ligne des corrections de la relecture, et règle « modèle local d'abord » | « Oui : pousse les 22 commits sur GitHub, mets en ligne l'hébergement et les règles Firestore, et commite la règle « modèle local d'abord » ajoutée à CLAUDE.md » (dans la conversation) : règle commitée (`25667d2`), commits poussés (`01a5d1b..25667d2`), site `index-DaDo9GnV.js` et règles Firestore bornées en ligne ; contrôle : 3 appels publiés lus sans compte, brouillon refusé (403) |
| 2026-11-24 | Plan niveau A (audit du jour) | Question à boutons dans la conversation : « Tout, failles d'abord » ; financeurs qui s'inscrivent seuls : « Validation admin » (revient sur la décision du 2026-10-20, « saisie à la main = visible ») ; favori : « Le brancher » ; écran Abonnement : « Le garder » (mention « paiement bientôt disponible »). Changement `niveau-a` |
| 2026-11-24 | 35 à 43 (questions de la relecture et de l'audit) | Choix à cocher dans la séance de pilotage, vers 16 h 50, relayés : 35 « Le faire compter » (+1 à l'ouverture de la fiche) ; 36 « La faire marcher » (case décochée : session fermée à la fermeture du navigateur) ; 37 oui (thématique déduite des « Secteurs ciblés », application et `scraping/alertes.py`) ; 38 oui (jours du calendrier, règle commune à l'import, à l'application et au courriel) ; 39 oui (bouton « Clôturer » dans « Mes appels ») ; 40 oui (le candidat voit l'avis du financeur) ; 41 oui (cinq régions d'outre-mer dans Mon profil) ; 42 oui (case « Recevoir le courriel du lundi ») ; 43 « Les garder, bloqués » (vérifier dans la base s'ils ont servi ; d'ici là, aucune écriture sans option explicite). Intégrées au changement `niveau-a`, tâches 6.1 à 6.9 |
| 2026-11-26 | 44 à 53 (questions de la relecture indépendante du plan niveau A) | Choix à cocher dans la séance de pilotage, vers 11 h 10, relayés : 44 oui (liste des 38 extensions) ; 45 oui (règle du suivi externe d'une fiche clôturée) ; 46 oui (publier le brouillon d'un financeur le valide) ; 47 oui (lecture des montants proposée) ; 48 oui aux quatre petits choix ; 49 « maintenant » (resserrer la lecture des appels non publiés et revoir les requêtes de liste) ; 50 « construire » la messagerie (règles, création des conversations) ; 51 oui (suppression du compte par une fonction serveur, pour qu'un compte suspendu ne se réinscrive pas) ; 52 oui (une vue par compte et par appel) ; 53 oui (`firebase` 12 et `react-router-dom` 7, parcours rejoués sur les émulateurs). Ordre retenu : 49 et 51, puis 53, 52, 50 |
| 2026-11-27 | 5a, 5b, 5c du compte rendu de la veille du 26/11, et marques de vue (chantier 52) | Questions à boutons dans la conversation, vers 14 h 35 : 5a « Passer à 20 textes » (la veille tient dans les 4 heures) ; 5b « Oui, le nouveau seulement » (`publier_couts.py` ne relit que les lignes nouvelles) ; 5c « Essai à blanc puis écriture » (import et tri des 31 fiches de la veille, puis nettoyage de la base, après sauvegarde, écriture si les chiffres correspondent à ceux du 26/11, fiches relues par lui non touchées) ; marques de vue « Effacer avec le compte » (avec la messagerie, samedi) |
| 2026-11-27 | Changement `diagnostic-public` (brief du jour) | Questions à boutons dans la conversation, vers 18 h : proposition « Oui, commence » ; règle de sélection D1 « Garder les nationaux » (appels nationaux non contredits gardés, la région en premier) ; texte D8 « Essai gratuit de 14 jours, sans carte bancaire. » (au lieu de « Gratuit pendant la période de test », l'essai étant imposé) |
| 2026-11-27 | Point 8 de la note du 2026-11-25 (essai de 14 jours jamais appliqué) et import du rattrapage | Questions à boutons dans la conversation, vers 16 h 45 : essai « L'imposer maintenant » (après 14 jours, plus d'accès aux fonctions connectées, comptes de test compris, paiement non branché : conséquence dite dans la question) ; rattrapage des 153 textes « Oui, import et tri » (le 28/11 au matin : essai à blanc, sauvegarde, import « à valider », tri automatique ; fiches relues par lui non touchées) |
| 2026-11-27 | 54. Messagerie et suppression du compte | Choix à boutons dans la séance de pilotage, vers 15 h 45, relayé : « Effacer (Recommandé) » (libellé lu : « Ses messages disparaissent ; l'autre personne ne garde que les siens ») ; appliqué le jour même : messages envoyés par le compte effacés à sa suppression, aperçu de ses conversations vidé, page Confidentialité et confirmation de suppression mises à jour |
| 2026-11-28 | 55. Trace de l'essai `essais/{uid}` après la suppression du compte (correction C2) | Choix à boutons dans la séance de pilotage, nuit du 27 au 28, relayé : « La garder (Recommandé) » (libellé lu : « Elle ne contient ni nom ni adresse, et c'est la seule façon d'empêcher quelqu'un de recréer un compte pour obtenir 14 jours de plus. La page Confidentialité le dira. ») ; page Confidentialité mise à jour le 2026-11-28 |
| 2026-11-28 | 56. Suppression annuelle du compteur des diagnostics (constat C3) | Choix à boutons dans la séance de pilotage, nuit du 27 au 28, relayé : « Un script, lancé par la veille (Recommandé) » (libellé lu : « La recherche du lundi efface d'elle-même ce qui a plus d'un an. Vous n'avez rien à vous rappeler, et la promesse est tenue. ») ; changement OpenSpec `purge-compteur-diagnostics` |
| 2026-11-13 | 16. Veille sur batterie (la tâche refusait de démarrer sur batterie et s'arrêtait si le PC y passait) | « Oui, autorise-la » : réglages « DisallowStartIfOnBatteries » et « StopIfGoingOnBatteries » passés à faux ; action, déclencheur et limite de quatre heures inchangés |

Les réponses du 2026-11-13 (questions 1, 2, 3 bis, 3 ter, 5, 6, 7, 8, 11) ont été données par choix à cocher dans la
séance de pilotage des projets et transmises à la session AAP par cette séance.
