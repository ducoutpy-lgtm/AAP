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
- D16. Portail appelsprojetsrecherche.fr (passe de complétude du 2026-11-29) : les 24 fiches à qualifier du portail ont
  déjà une qualification par Haiku en base (21/10) ; elles ne sont PAS requalifiées par le modèle local (qui la
  remplacerait par une qualification moins juste) ; seules les fiches nouvelles le seront. La mise en chaîne complète
  des deux connecteurs chaque lundi (champ, contrôle, qualification) attend votre décision : la fenêtre de 4 heures de
  la veille est presque pleine.
- D17. Décision 55 (« La garder ») : sa prémisse était inexacte. Le libellé du bouton disait la trace d'essai « seule
  façon d'empêcher quelqu'un de recréer un compte pour obtenir 14 jours de plus ». Or, après la suppression complète du
  compte (compte de connexion compris), son identifiant ne revient jamais : la trace ne protège plus rien ; elle ne
  sert que tant que le compte de connexion existe (effacer puis recréer son document). La page Confidentialité dit
  donc une justification que le code ne produit pas (relecture du 29/11 au soir). Par défaut : rien ne change
  (l'application ne peut pas l'effacer sans rouvrir la boucle ; une fonction serveur à la suppression du compte le
  pourrait, fonctions non déployées) ; à revoir : effacement par une fonction serveur plus tard, et texte de la page.
- D18. Bandeau d'erreur sur téléphone : les annonces identiques ne s'empilent plus (`dfde2af`), mais une erreur couvre
  encore la barre haute sur un petit écran ; son placement est un choix de présentation, laissé tel quel.
- D19. Dix diagnostics types (`docs/DIAGNOSTICS_TYPES.md`, 29/11 au soir : 8 cartes pertinentes, 7 discutables, 15
  hors sujet sur 30) : pistes 3 (« autre » ignoré quand la fiche cite un type connu), 4 (appels de recherche seule
  écartés pour un profil indéterminé) et 7 (libellés) appliquées avec tests ; piste 1 (13 fiches qui ne sont pas des
  financements) rejetées dans le bouton groupé du 30/11 vers 20 h, avec sauvegarde et essai à blanc ; pistes 2
  (département des appels départementaux : demande de changer les données), 5 (ordre des cartes : votre décision D1
  « la région d'abord ») et 6 (montants européens dans « Jusqu'à ») laissées en l'état. Tout à revoir.
  Effet mesuré (`135deb9` à `47c7c4e`) : 9 pertinentes, 10 discutables, 11 hors sujet (environ 8 après la piste 1).
  Piste 4 appliquée en lecture large (tout appel dont les objets comptent la recherche est écarté pour un profil
  indéterminé, la qualification n'ayant pas de type « recherche ») : la MSP de Rennes passe de 21 à 5 appels et perd
  ReSP-Ir (recherche en soins primaires), qui pouvait l'intéresser. Lecture stricte possible : à décider.
  Relecture adverse du 29/11 au soir, deux choix par défaut de plus, à revoir. Piste 3 en lecture stricte (`1c2bbf0`) :
  « autre » n'est ignoré que si la fiche ne nomme qu'un seul type connu ; les hôpitaux retrouvent le label Culture et
  Santé d'Île-de-France (MCO, HAD), le référentiel NF environnement de Nouvelle-Aquitaine (MCO, SMR, HAD) et, dans le
  diagnostic et le filtre, deux appels nationaux de la Fondation de France ; UEEA, plateformes de répit et SAFEE restent
  écartés, « Programme ESMS Numérique » (« IME, autre ») aussi pour un EHPAD ou un SSIAD ; effet de bord : un IME des
  Hauts-de-France retrouve « Axe 4 - Soutien aux proches aidants » (hors sujet) ; dix cas : 6, 8 et 9 à 37, 51 et 44
  appels (35, 49, 42 avant), cartes et décompte inchangés. Piste 4 avec les objets du compte (`a759892`) : un compte
  indéterminé qui déclare « recherche et innovation » retrouve dans le filtre « Adaptés à votre structure » les appels
  mixtes qui comptent la recherche (MSP de Rennes : 21 appels au lieu de 5, ReSP-Ir compris) ; la recherche seule reste
  écartée du filtre (D1 : mode diagnostic sans objets) ; pour ce compte, le filtre montre plus d'appels que le nombre
  annoncé par le diagnostic de l'accueil (constat C4).
  30/11 : 14e fiche ajoutée à la liste de la piste 1 (`scraping/sources/fiches_non_financement.json`), publiée le matin
  par le tri de la veille : appel à candidatures de représentants d'associations à la commission de sélection des
  appels à projet du Département des Deux-Sèvres (même nature que les 13). Essai à blanc du nettoyage : 11 fiches à
  modifier avant cet ajout, 8 relues par vous laissées. À revoir.
- D20. État des appels côté financeur (relecture du 29/11) : « Publié » seulement pour un appel publié ET validé
  (seuls appels listés dans la recherche des candidats) ; sinon « En attente de contrôle » (badge d'alerte, « Visible
  des candidats après le contrôle de l'administrateur. »), ou « À corriger » (validation `a_corriger`) avec le
  commentaire de l'administrateur s'il existe ; même règle pour le compteur du tableau de bord et le filtre « Publiés »
  de Mes appels, où les appels en attente ne restent visibles que sous « Tous » (`a17e6ea`, `2991449`), et, depuis la
  relecture adverse du 29/11 au soir, pour le badge « N publiés » de la page Statistiques du financeur et pour
  l'indicateur « Prochaine échéance » du tableau de bord (`bdb07f1` : un appel en attente de contrôle ou à corriger,
  même plus proche, n'est plus retenu ; les autres indicateurs de la page relus, aucun autre écart). Un appel
  publié sans bloc de validation (saisi avant le lot 1.2), jusqu'ici « Publié », passe « En attente de contrôle » : il
  n'apparaît pas dans la recherche, mais le bouton « Valider et publier » ne le traite pas
  (`scripts/valider_publiees_sans_bloc.py` lui ajoute le bloc). Le motif d'un rejet reste non montré au financeur ;
  aucune page de l'administration n'écrit `a_corriger` (seuls les scripts de contrôle des fiches importées). À revoir.
- D21. Portail européen Funding & Tenders (défaut relevé le 29/11 avec `daf5233`) : le contrôle et la qualification
  d'un appel sont repris du fichier précédent, par identifiant du portail, seulement si son titre, son financeur et sa
  description n'ont pas changé, comme pour appelsprojetsrecherche.fr (même fonction) ; sinon la fiche repasse par la
  chaîne, en séance, modèle local d'abord. Le champ n'est jamais repris : le connecteur le pose d'après l'identifiant.
  Une simple retouche du texte sur le portail suffit à refaire le contrôle et la qualification ; un changement de dates
  ou de montants seul ne fait rien repasser (données structurées, dont le contrôle ne tient pas compte). Mesure sur le
  fichier du 26/11 : 24 qualifications sur 24 gardées à export inchangé (aucun contrôle dans ce fichier). À revoir.
- D22. Règles d'accès du 30/11 (points restants 3 et 11 de la note du 29/11, point 19 de la liste de lundi) : un
  compte suspendu (fiche du registre des suspensions) n'envoie plus de brouillon, n'évalue plus une candidature, ne
  modifie ni ne supprime plus ses appels. Un financeur dont l'essai est fini, sans suspension, garde l'évaluation et
  ses appels (il traite les dossiers déjà reçus) ; seul l'envoi d'un brouillon exige un essai en cours, comme la
  création d'une candidature. Restent ouverts : favoris, recherches, notifications et profil d'un compte suspendu
  (écritures sur ses seules données) et vue recomptée par effacement puis recréation du document users (point 17 de
  la liste de lundi : une vue de plus par manipulation délibérée, limite acceptée par défaut). Relecture adverse du
  30/11 : les appels publiés d'un financeur suspendu restent ouverts aux candidatures, et lui ne peut plus les
  clôturer ; la suspension ne les clôt pas (seul l'administrateur le peut, à la main). Aucune règle ne lit la date de
  clôture : un appel publié dont la date est passée accepte encore une candidature écrite par le kit Firebase
  (l'écran la bloque ; défaut antérieur au 30/11). À revoir.
- D23. Règles du stockage (point 16 de la liste de lundi, stockage encore inactif : rien n'est mis en ligne tant que
  la facturation n'est pas ouverte) : même fin d'essai que la base ; pièces de candidature déposées par un compte actif,
  20 Mo au plus, formats du formulaire (pdf, doc, docx, xls, xlsx, odt, ods) lus sur l'extension du nom, avec un
  type annoncé « application/... » (un type vide part en application/octet-stream) ; logos et avatars, lisibles de
  tous : images PNG, JPEG, GIF ou WebP de 2 Mo au plus (le SVG, contenu actif, est refusé ; relecture adverse du
  30/11). Le formulaire du financeur refuse déjà un logo de plus de 2 Mo. À l'ouverture du stockage : le formulaire
  de candidature ne vérifie pas la taille d'une pièce avant l'envoi, et une pièce refusée est dite « dépôt de
  fichiers pas encore ouvert » dans Mes candidatures (raison fausse à corriger alors). Nombre de fichiers non borné.
  À revoir.
- D24. Corrections de la relecture critique du 1/12 (premier tour, `openspec/changes/troisieme-passe-niveau-a/relecture_finale_2026-12-01.json`),
  choix par défaut, tous à revoir :
  - Dates : les règles imposent la date du serveur à l'inscription, à l'envoi d'une candidature, au journal, aux
    retours et aux CGU ; la date de création d'un appel est seulement typée (un financeur peut encore l'antidater) ;
    une date illisible s'affiche « Non précisée » ou vide au lieu de casser la page. Les CGU s'écrivent une seule fois.
  - Suppression du compte d'un financeur : ses appels publiés sont clôturés, ses brouillons et appels « Proposée »
    supprimés ; les coordonnées des appels clôturés restent publiques (retrait sur demande au DPO) ; les candidatures
    reçues gardent leur dernier statut. Un financeur suspendu ne peut plus supprimer son compte lui-même.
  - Fiche importée « supprimée » dans /admin/aaps : rejetée et archivée (motif « supprimée depuis l'administration »),
    pour que l'import ne la recrée pas ; le bouton garde le libellé « Supprimer ».
  - Import : une fiche modifiée dans l'application garde ses champs (marque `modifieeDansLApplicationLe`), sans levée
    automatique ; une fiche validée par un modèle dont la clôture change à la source repasse « à corriger » (pas la
    nouvelle valeur) ; un verdict du fichier de verdicts n'est appliqué que s'il est plus récent que la décision en
    base ; sauvegarde des documents existants avant chaque import ; `--douter` durable, avec `--raison`.
  - Page Confidentialité : trois points marqués [À VALIDER — Monsieur DUCOUT, DPO] dans le code (article 82,
    base légale des appels saisis par un financeur, transfert vers Anthropic).
- D25. Second tour des corrections du 1/12 (relecture adverse de chaque lot), choix par défaut, tous à revoir :
  - Suppression du compte : une marque `comptesSupprimes/{uid}` (identifiant et date, gardée sans limite, à déclarer
    dans la page Confidentialité) est posée avec l'effacement du document users ; sans elle, ni effacement des messages
    et marques de vue, ni effacement du document ; avec elle, plus de recréation. Une suppression interrompue après
    cette marque ne peut plus être reprise par le compte (renvoi au DPO ; reprise automatique à concevoir).
  - Financeur supprimé : ses candidatures reçues passent à « compte-supprime », la page du candidat l'annonce et la
    messagerie se ferme. Limite connue : la règle permet à un financeur de faire ce remplacement sans supprimer son
    compte (il ne trompe que ses propres candidats) ; correction proposée : exiger la marque, dans la même écriture.
  - Évaluation : le retour n'est montré au candidat qu'avec « Accepté », « Refusé » ou « Complément demandé » ; le
    texte d'aide dit que le candidat peut lire ce champ (export de ses données). « Demander un complément » est
    accepté sans commentaire.
  - Import : doublons distincts seulement si, mots du financeur retirés, il reste des mots sans aucun commun ; la
    version la plus récente (date de collecte) l'emporte, à date égale celle du connecteur ou de l'API ; renvoi
    « à corriger » seulement sur une lecture plus récente ; verdict du fichier écarté annoncé.
  - Journaux de la veille : adresses des candidats masquées (« j***@c***.fr ») ; deux candidats de même masque
    s'écrasent dans les courriels écrits à blanc (identifiant du compte à journaliser plutôt) ; purge des journaux et
    du journal des testeurs non faite.
  - Restent ouverts (relectures adverses) : nouvel essai du parcours après un changement de rôle, filtres
    « Présélectionnées » et « Complément demandé » de la page des candidatures d'un appel, logo masqué au clavier,
    titres qui prennent le focus sans contour visible, carte « Fiches à contrôler » qui compte une fiche « Proposée »
    archivée.
- D8. Écritures et mises en ligne regroupées en deux boutons : 29/11 vers 19 h (poussée vers GitHub seulement) et
  30/11 vers 20 h (import et tri, vitrine, poussée, mise en ligne du site ; règles et index seulement s'ils ont changé).

Rangement du 2026-11-29 (point 15 de la note du jour) : les questions 3, 11, 17, 20, 21, 22 et 34 à 54, déjà
tranchées, sont en bas avec leur réponse et leur date ; restent ici les gestes à sa charge sans décision (5, 9) et les
questions sans réponse écrite (18, 19).

5. (2026-10-23) Démonstration financeur complète (`docs/DEMO_FINANCEUR.md`) et ouverture de la facturation Blaze. À sa
   charge. Les testeurs et les mentions légales sont tranchés (voir en bas).
9. (2026-10-28) Vérification 5.1 du changement `famille-conferences-des-financeurs` : ligne « Conférences des
   financeurs » de `scraping/REGISTRE_SOURCES.md` et fiches CFPPA dans `/admin/aaps`. À sa charge.
18. (2026-11-13) Bornes de la lecture des PDF : 20 Mo et 40 pages au plus par fichier. À garder ou à changer.
19. (2026-11-13) Choix par défaut des recommandations (`recommandations-profil`) : GCS rangé en public et privé non
   lucratif ; exercice coordonné sans statut déduit ; appel écarté s'il ne cite que d'autres types d'établissement, si son
   champ contredit le profil, s'il ne finance que de la recherche, ou s'il est national sans élément concret commun ;
   seuil de 3 points. À valider sur le tirage de vingt recommandations.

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
| 2026-11-13 | 11 (suite). Site Netlify `teal-twilight-a7fcf3` (version d'avril) | « Arrêter les constructions », à faire par lui dans Netlify (Project configuration > Build & deploy > Continuous deployment > Build settings > Configure > Stopped builds) ; geste non constaté par la session au 2026-11-29 |
| 2026-11-13 | 5. Testeurs | « Pas de test, on continue comme ça pour le moment, la plateforme n'est pas assez développée pour soumettre au test » : aucune invitation ; la prochaine livraison est du développement |
| 2026-11-13 | 5. Mentions légales encore « à valider » | Mesure d'audience : « Oui, aucun outil » pendant le test (mentions à retirer dans Mentions légales et Confidentialité) ; durées de conservation : « Oui, je confirme » ; tarifs et résiliation : « Tarifs provisoires » (aucun paiement pendant le test, résiliation fixée à l'ouverture du paiement) ; clause de litige : « Garder pour le test » (relecture par un conseil avant l'ouverture du paiement) ; emplacement des comptes et des fichiers vérifié le 2026-11-13 (comptes de connexion aux États-Unis, base en Union européenne `eur3`, stockage de fichiers aux États-Unis `US-CENTRAL1`, vide), texte proposé. Pages modifiées dans le code le 2026-11-13 au soir (changement `mentions-legales-decisions`, tests verts) ; mise en ligne sur son accord ; relecture de la clause de litige par un conseil avant l'ouverture du paiement |
| 2026-11-13 | 13 à 15. Rejet des doublons, mise en ligne, veille sans fenêtre | « Oui, les trois » (dans la conversation) : 43 fiches archivées après sauvegarde `scripts/sauvegardes/doublons_2026-11-13_1744.json` (363 publiées, 109 dans la file) ; hébergement mis en ligne deux fois (pages légales, appels clos masqués, puis date de mise à jour des pages au 13 novembre), version `index-UGUi_gyX.js` servie ; action de la tâche planifiée remplacée par `wscript.exe "...\scraping\veille_cachee.vbs"`, prochain passage lundi 16 novembre à 8 h |
| 2026-11-13 | 17. Extraction des appels des conférences des financeurs publiés en PDF (devis 0,59 euro au plus pour 211 textes, plafond 3,463 euros) | « Oui, 0,59 € » (choix à cocher de 21 h 20, relayé), puis « Oui pour les deux » écrit par Monsieur DUCOUT dans la conversation vers 22 h 40 : extraction lancée en tâche de fond avec `--plafond 3.463` (journal `scraping/logs/extraction_pdf_cfppa_2026-11-13.log`) ; finie le 2026-11-16 : « 1327 réussites (65 nouvelles), 42 échecs », cumul Haiku 3,462 euros, soit 0,589 euro |
| 2026-11-13 | 20. Règle Firestore qui laissait un compte réécrire son rôle (`userType`) ; pièces de candidature lisibles par tout compte connecté | « Oui, corriger » (choix à cocher de 21 h 20, relayé) : changement `regles-role-protege`, 30 tests de règles verts |
| 2026-11-13 | 21. Candidature à une fiche importée (`financeurId = "scraped"`, transmise à personne) | « Lien site officiel » (choix à cocher de 21 h 20, relayé) : « Candidater sur le site officiel » et suivi tenu par le candidat (changement `candidature-site-officiel`) |
| 2026-11-13 | 22. Mise en ligne des corrections du soir (recommandations, parcours candidat sans impasse) | « Avec le correctif » (choix à cocher de 21 h 20 : une seule mise en ligne, site et règles ensemble), puis « Oui pour les deux » dans la conversation vers 22 h 40 : mise en ligne faite (site et règles Firestore, « released rules », version `index-DWY0k7Mk.js` servie) |
| 2026-11-16 | 24, 26, 27, 28. Mise en ligne des alertes des recherches, de l'export des données, des règles du stockage et des correctifs financeur et premier clic | « Oui, mets en ligne » (dans la conversation) : relecture à plusieurs agents d'abord (19 constats, 11 confirmés, corrigés par `corrections-relecture-16-novembre`), puis `firebase deploy --only hosting,storage --project aapi-11bc3` : « released rules storage.rules », « Deploy complete! » ; version servie `index-BB_FScPX.js`, qui contient « Enregistrer cette recherche », « Télécharger mes données » et « suivez-le sur cette page ». Règles Firestore non déployées (question 31) |
| 2026-11-16 | 31. Règles Firestore corrigées après la relecture (propriétaire figé des recherches, favoris et notifications ; financeur suspendu lit ses appels) | « Oui, déploie les règles » (dans la conversation) : 36 tests de règles rejoués juste avant, `firebase deploy --only firestore:rules --project aapi-11bc3` : « released rules firestore.rules », « Deploy complete! » ; contrôle sur la vraie base : lecture sans compte des appels publiés acceptée, lecture sans compte des recherches sauvegardées refusée (« PERMISSION_DENIED ») |
| 2026-11-16 | 30. Extraction des 341 textes nouveaux de la veille du 16 novembre (devis 0,52 euro) | « Oui, 0,52 € » (dans la conversation) : `extraction_locale.py --extraire --moteur api --plafond 3.982` : « 1516 réussites (189 nouvelles), 50 échecs ; coût cumulé 3.889 euros », soit 0,427 euro ; puis contrôle de 76 fiches dans la délégation (0,054 euro, cumul 3,943), après correction d'un défaut qui rendait le devis du contrôle illisible (sortie des scripts enfants en UTF-8) ; qualification arrêtée au devis (question 32) |
| 2026-11-17 | 32. Qualification des fiches contrôlées le 16 novembre (devis 0,054 euro) | « Oui, 0,054 € » (dans la conversation) : 74 fiches qualifiées pour 0,028 euro (cumul 3,971), `--plafond 3.997` ; import `--a-valider` : « 159 crees, 435 mis a jour » ; base : 1 080 fiches, 363 visibles du public (inchangé), file « Proposée » 171 (62 créées le 17), 94 « à corriger » et 3 rejetées créées le 17. Semaine du 16 novembre : 0,509 euro dépensé (0,50 de délégation plus ses deux accords) |
| 2026-11-18 | 3. Relire la file « Proposée, non relue » de `/admin/aaps` (121 fiches au 2026-11-13) | Remplacée par le tri de la file (ligne suivante) : il arrête de relire la file non triée, « tu dois me proposer uniquement les fiches où il y a un doute » ; seules les fiches douteuses restent dans sa file, avec leur motif |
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
