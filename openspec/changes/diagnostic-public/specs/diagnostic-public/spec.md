# Spec Delta

## Purpose

Montrer à un visiteur sans compte, en trois réponses sur l'accueil, combien d'appels ouverts concernent sa structure
et trois d'entre eux, puis faciliter son inscription en reprenant ses réponses.

## ADDED Requirements

### Requirement: Diagnostic sans compte sur l'accueil

L'accueil SHALL proposer à tout visiteur, sans compte, un formulaire de trois réponses (type d'établissement, statut de
la structure, code postal) et un bouton « Voir mes appels ». Le résultat SHALL s'afficher sur la même page, à partir
du seul document public de la vitrine : une seule lecture de la base par diagnostic, aucune lecture des fiches
d'appels. Le code postal SHALL servir à déduire la région et ne SHALL pas être enregistré.

#### Scenario: EHPAD public de l'Essonne

- **WHEN** un visiteur sans compte choisit « EHPAD », un statut public et saisit 91000, puis clique « Voir mes appels »
- **THEN** la page affiche « Pour votre structure (EHPAD, Île-de-France) : N appels ouverts » et au plus trois cartes,
  et l'outil réseau du navigateur ne montre qu'une lecture, celle du document de la vitrine

#### Scenario: Code postal invalide

- **WHEN** le visiteur saisit « 910 »
- **THEN** le message « Code postal à cinq chiffres attendu (exemple : 91000). » s'affiche sous le champ et aucun
  résultat n'est calculé

#### Scenario: Région inconnue

- **WHEN** le visiteur saisit un code postal dont la région n'est pas connue de l'application (par exemple 98000)
- **THEN** le résultat ne compte que les appels nationaux et le dit dans le titre du résultat

### Requirement: Contenu du résultat

Le résultat SHALL donner le nombre d'appels ouverts retenus pour la structure, le nombre de ceux qui clôturent dans les
30 jours, le nombre de ceux sans date de clôture, et trois cartes : les appels de la région d'abord, puis les appels
nationaux ; à rang égal la clôture la plus proche ; une fiche sans date en dernier. Chaque carte SHALL dire pourquoi
l'appel est retenu. La ligne des montants SHALL n'apparaître que si trois appels au moins ont un montant connu, et
SHALL dire sur combien d'appels elle porte. Aucun chiffre ne SHALL être inventé.

#### Scenario: Plus de trois appels

- **WHEN** le diagnostic retient 12 appels
- **THEN** trois cartes s'affichent, suivies de « Et 9 autres appels. Créez votre compte pour les voir tous et recevoir
  les nouveaux chaque lundi. »

#### Scenario: Un à trois appels

- **WHEN** le diagnostic retient deux appels
- **THEN** les deux cartes s'affichent, sans bloc « Et ... autres appels »

#### Scenario: Aucun appel

- **WHEN** aucun appel ouvert ne correspond à la structure
- **THEN** le message « Aucun appel ouvert ne correspond aujourd'hui à votre structure (...) » s'affiche et le bouton
  de création de compte reste visible

#### Scenario: Montants rares

- **WHEN** moins de trois des appels retenus ont un montant connu
- **THEN** la ligne « Jusqu'à ... euros annoncés » n'est pas affichée

### Requirement: Diagnostic indisponible

Si la vitrine ne peut pas être lue (erreur, quota épuisé), le diagnostic SHALL afficher « Le diagnostic est
momentanément indisponible. Vous pouvez créer votre compte : la recherche complète vous attend. » et l'accueil SHALL
rester utilisable.

#### Scenario: Lecture en échec

- **WHEN** la lecture du document de la vitrine échoue
- **THEN** ce message s'affiche, le bouton de création de compte reste, et le reste de l'accueil s'affiche normalement

### Requirement: Inscription après un diagnostic

Après un diagnostic, le bouton « Créer mon compte et voir les N appels » SHALL garder les trois réponses dans la
mémoire de session du navigateur (jamais dans l'adresse de la page). L'intégration SHALL alors tenir en un écran
(réponses reprises, nom de la structure, conditions générales), sans écran d'offres imposé, et le profil enregistré
SHALL porter le type, le statut et la région donnés. Le compte SHALL arriver ensuite sur la recherche filtrée selon son
profil. Sans diagnostic préalable, l'inscription et le parcours à trois écrans SHALL rester inchangés. Un visiteur déjà
connecté SHALL être envoyé sur la recherche filtrée.

#### Scenario: Compte créé après un diagnostic

- **WHEN** le visiteur crée son compte après un diagnostic « EHPAD, public, 91000 »
- **THEN** l'intégration affiche « Nous avons repris vos réponses : EHPAD, Établissement public..., Île-de-France. Il
  manque le nom de votre structure. », tient en un écran, puis la recherche s'ouvre filtrée sur l'Île-de-France, et la
  page Mon profil montre EHPAD, le statut public et l'Île-de-France

#### Scenario: Inscription sans diagnostic

- **WHEN** un visiteur s'inscrit sans avoir fait de diagnostic
- **THEN** le parcours d'intégration garde ses trois écrans, comme aujourd'hui

#### Scenario: Onglet fermé

- **WHEN** le visiteur ferme l'onglet après le diagnostic, puis s'inscrit plus tard dans un nouvel onglet
- **THEN** ses réponses ne sont plus connues et le parcours à trois écrans s'affiche

### Requirement: Compteur anonyme des diagnostics

Chaque diagnostic calculé SHALL écrire un document anonyme (type, statut, région, nombre d'appels trouvés, date du
serveur), sans identifiant de compte, sans code postal, sans adresse IP et sans cookie. Les règles SHALL n'en permettre
que la création, avec ces seules clés et des valeurs prises dans des listes fermées ; seul l'administrateur SHALL
pouvoir les lire. La page `/admin/testeurs` SHALL montrer le nombre de diagnostics, la part sans résultat et les comptes
créés après un diagnostic.

#### Scenario: Lecture interdite

- **WHEN** un compte non administrateur tente de lire, modifier ou supprimer un document de `diagnostics`
- **THEN** Firestore refuse

#### Scenario: Clé hors liste

- **WHEN** un visiteur crée un document de `diagnostics` avec une clé hors liste (par exemple un code postal)
- **THEN** Firestore refuse

#### Scenario: Suivi par l'administrateur

- **WHEN** Monsieur DUCOUT ouvre `/admin/testeurs` après trois diagnostics dont un sans résultat
- **THEN** la page indique 3 diagnostics, dont 1 sans résultat

### Requirement: Accueil corrigé

L'accueil SHALL décrire les alertes et la candidature comme elles fonctionnent (« Chaque lundi, un courriel avec les
nouveaux appels qui correspondent à votre structure et à vos recherches sauvegardées. » ; « Candidatez sur le site
officiel du financeur et suivez tous vos dossiers au même endroit. »), SHALL placer l'accès administrateur dans le pied
de page et non en haut, et SHALL afficher un bandeau « {appels} appels ouverts · {financeurs} financeurs suivis · mis à
jour le {date} » sans lecture de plus que celle du diagnostic.

#### Scenario: Accueil sans compte

- **WHEN** Monsieur DUCOUT ouvre l'accueil sans être connecté
- **THEN** il voit le bandeau de chiffres, le diagnostic, la carte « Je finance des projets » sous le diagnostic, les
  deux textes corrigés, et le lien « Administration » seulement dans le pied de page
