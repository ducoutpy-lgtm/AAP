# POC Scraping — AAP Santé

Preuve de concept d'un moteur d'agrégation d'appels à projets (AAP) du secteur sanitaire et médico-social français — projet **AAP Santé** (ARCADIA SASU).

**Objectif** : valider qu'une architecture **Playwright + Claude API (tool use)** traite correctement une source réelle (Fondation de France) bout en bout : liste paginée des AAP, fiche détaillée, téléchargement des pièces jointes, extraction structurée, logging coût, validation visuelle.

---

## Architecture

```
poc-scraping/
├─ schema.py              # AapNormalized (Pydantic) — contrat de sortie unique
├─ utils.py               # Helpers partagés (stdout UTF-8, datetime, JSONL, context Playwright, cookies)
├─ extractor.py           # Appel Claude (tool use) + prompt caching + retry 529/429
├─ orchestrator.py        # Boucle commune : navigation, cache inter-runs, logs, persistance
├─ run.py                 # Point d'entrée CLI (scraping)
├─ validate.py            # Génère un rapport HTML de validation visuelle
├─ analyze_costs.py       # Analyse du journal de consommation API
├─ debug_page.py          # Diagnostic Playwright (headless=False, dump DOM)
├─ sources/
│  └─ fondation_de_france.py   # 1 source = 1 fichier (~150 lignes)
├─ results/               # Sorties JSON (créé au run)
├─ downloads/             # PDF / DOCX téléchargés (créé au run)
├─ logs/
│  └─ extraction_costs.jsonl   # 1 ligne par appel Claude
└─ validation_reports/    # Rapports HTML (créé par validate.py)
```

**Principe** : chaque source ne code QUE la navigation (lister les URLs + ouvrir chaque fiche + télécharger les pièces). L'extraction des champs structurés est déléguée à Claude via un schéma d'outil (`tools=[extract_aap]`), ce qui élimine le besoin d'écrire un parser HTML spécifique à chaque site.

---

## Prérequis

- **Python 3.11+** (testé sur 3.12)
- **Clé API Anthropic** (https://console.anthropic.com/) — format `sk-ant-...`
- Navigateur Chromium de Playwright (installé en une commande, voir `MODE_EMPLOI.txt`)

---

## Installation rapide

Un seul environnement Python pour tout le dépôt, à la racine (`.venv`) : les `.cmd` de ce dossier lancent
`..\.venv\Scripts\python.exe`. Depuis la racine du dépôt :
```
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.venv\Scripts\python.exe -m playwright install chromium
copy scraping\.env.example scraping\.env
```
Puis éditer `scraping/.env` pour renseigner `ANTHROPIC_API_KEY`. Les commandes `python ...` de ce document se lancent
depuis `scraping/` avec cet environnement (`..\.venv\Scripts\python.exe`, ou après `..\.venv\Scripts\activate`).
`MODE_EMPLOI.txt` explique le projet en langage courant ; ses commandes datent d'avant la fusion du 2026-10-09
(dossier `poc-scraping`, environnement dans ce dossier).

---

## Les 4 outils du POC

### Pourquoi 4 outils séparés et pas un seul script « tout-en-un » ?

Chaque outil a **un seul rôle**, c'est volontaire. Les regrouper (ex : lancer automatiquement `validate.py` à la fin de `run.py`) serait tentant pour le confort mais créerait 5 problèmes :

1. **Cadences différentes** — `run.py` tournera en cron automatique en prod (quotidien). `validate.py` est un acte **humain** de relecture, fait ponctuellement. Générer un HTML que personne ne lit 90 % du temps pollue `validation_reports/` et gaspille du temps.
2. **Failure isolation** — si `validate.py` plante (bug template, champ schéma manquant), ça ne doit pas casser le pipeline de scraping.
3. **Itération rapide** — quand on développe une nouvelle source (ARS, CNSA...), on relance `run.py` 20 fois en 1 h. Générer un rapport HTML à chaque run = +10 s perdues à chaque fois.
4. **Contrats de sortie distincts** — `run.py` produit du **JSON** (consommé par la plateforme / la base). `validate.py` produit du **HTML** (consommé par un humain dans Chrome). Deux formats, deux consommateurs, deux outils.
5. **Prod ≠ POC** — à terme (sprint 3 MVP), la validation humaine passera par un back-office admin en Next.js (cherry-pick, révision). `validate.py` est un outil temporaire ; le coupler au scraper créerait une dette à défaire.

**Si vous voulez le confort « une seule commande »** : créez un fichier batch `run_and_validate.bat` :
```bat
@echo off
python run.py --source %1 && python validate.py --source %1
```
Usage : `run_and_validate.bat fondation_de_france`. Le `&&` garantit que la validation ne se déclenche que si le scraping a réussi (fail-fast propre).

---

### 1. `run.py` — le scraper

Lance le scraping d'une source, appelle Claude pour extraire chaque AAP, sauvegarde en JSON.

```
python run.py --source fondation_de_france
```

**Sorties** :
- `results/<source>.json` — liste d'AAP normalisés (schéma Pydantic `AapNormalized`).
- `results/<source>.errors.json` — AAP en échec avec traceback (si présents).
- `downloads/<source>/` — PDF / DOCX téléchargés.
- `logs/extraction_costs.jsonl` — 1 ligne par appel Claude (tokens, coût).

**Contrôle du nombre d'AAP** :
```
set MAX_AAPS=20 && python run.py --source fondation_de_france
```
Par défaut 100. Mettez `5` pour tester vite, `1000` pour tout.

**Cache inter-runs** : au 2e lancement, les AAP déjà extraits (URL inchangée) sont servis depuis `results/<source>.json` **sans réinterroger Claude**. En régime de croisière (~5 % de delta/jour), cela divise le coût API par ~20. Pour forcer une ré-extraction complète :
```
set FORCE_REFRESH=1 && python run.py --source fondation_de_france
```

### 2. `validate.py` — rapport de contrôle qualité

Génère un rapport HTML qui met en vis-à-vis chaque AAP extrait et sa page source (iframe), avec score /10 et pastilles par champ.

```
python validate.py --source fondation_de_france
```

**Sortie** : `validation_reports/<source>.html` à ouvrir dans le navigateur.

**À relire après chaque scraping** pour détecter les champs manquants avant d'industrialiser.

### 3. `analyze_costs.py` — suivi du coût API

Analyse le journal `logs/extraction_costs.jsonl` et affiche un tableau par source : tokens consommés, coût €, moyenne/AAP, projections mensuelles.

```
python analyze_costs.py                              # tout le journal
python analyze_costs.py --today                      # aujourd'hui uniquement
python analyze_costs.py --source fondation_de_france # filtrer par source
```

### 4. `debug_page.py` — diagnostic Playwright

Quand un scraper retourne 0 URL ou 0 extraction, ouvre Chromium **en mode visible**, accepte les cookies, scrolle, et dumpe le HTML + screenshot + tous les liens de la page dans `debug/`.

```
python debug_page.py https://www.fondationdefrance.org/fr/appels-a-projets
```

---

## Registre des sources

Avant de scraper, savoir qui publie. `sources/registre.json` est l'inventaire des émetteurs d'appels
à projets santé et médico-social (ARS, ministères, caisses, agences, fondations, Europe,
collectivités, agrégateurs), avec pour chacun la page des AAP et un statut d'avancement :
`identifiee` -> `page-verifiee` -> `connecteur-teste` -> `operationnelle`.

```bash
python registre.py --verifier-format   # structure du fichier
python registre.py --verifier-pages    # chaque page répond-elle ? (met à jour code HTTP et date)
python registre.py --tableau           # écrit REGISTRE_SOURCES.md, la vue lisible
```

Le fichier de vérité est le JSON ; `REGISTRE_SOURCES.md` est régénéré et ne s'édite pas à la main.
Un connecteur ne passe `operationnelle` qu'après la grille d'acceptance ci-dessous.
Spécification : `openspec/specs/registre-sources/`.

### Suivi des coûts dans l'administration (changement `suivi-couts-externes`, 2026-10-21)

`veille.cmd` appelle ensuite `..\scripts\publier_couts.py` : chaque ligne de `logs/extraction_costs.jsonl` devient un
document de la collection Firestore `coutsIa` (identifiant dérivé du texte de la ligne : relançable sans doublon),
lu par la page « Appels externes » de l'administration (`/admin/couts-ia`). `--dry-run` compte sans écrire.
Depuis le 2026-11-27 (changement `lectures-publier-couts`, décision 5b) : la liste des lignes déjà recopiées est gardée
sur le PC (`logs/couts_publies.txt`) ; le script n'écrit que les lignes absentes, sans lire Firestore (il relisait
8 512 documents à chaque veille, sur 50 000 lectures gratuites par jour). Sans liste, ou avec `--relire-base`
(document effacé à la main dans la console), il relit la base une fois puis écrit la liste.

### Mesure d'exactitude (changement `mesure-exactitude-30-fiches`, 2026-11-16)

`python exactitude.py --tirer` tire 30 fiches du pilote dans le champ (graine fixe, `results/exactitude_tirage.json`) ;
les verdicts champ par champ contre le texte source vont dans `sources/exactitude_verdicts.json` ; `python exactitude.py
--rapport` écrit `EXACTITUDE.md` (part de champs justes, dates inventées, écarts, dix fiches à relire). Zéro euro.

### Courriels hebdomadaires (jour 3 du plan MVP, changement `alertes-courriel`, 2026-10-20)

`veille.cmd` appelle `alertes.py` en deux fois (plan niveau A, lot 2.1, 2026-11-24) : `--candidats` en première étape,
avant la relecture des pages, puis `--admin` après la collecte et les deux portails. Courriel des candidats : à chaque
candidat au profil complet qui accepte les courriels, à son adresse de connexion vérifiée, les appels publiés depuis le
dernier envoi réussi (sept jours à défaut, `--jours`) de sa région ou nationaux, ouverts à sa famille de structure, dix
au plus. Bilan à l'administrateur : chiffres de `VEILLE.md`, fiches nouvelles, fiches à contrôler, lien direct vers la
liste. Boîte d'envoi : Zoho Mail d'ARCADIA, variables `SMTP_*` et `COURRIEL_*` de
`scraping/.env` (voir `.env.example`), mot de passe d'application jamais affiché. Sans ces variables, ou avec
`--dry-run`, les courriels sont écrits dans `logs/courriels/` pour relecture.

Règles ajoutées par la relecture du 2026-11-25 : le bilan de l'administrateur compte les fiches nouvelles des sept
derniers jours (`--jours`), indépendamment du dernier envoi aux candidats ; une relance le même jour (fenêtre de moins
d'un jour) n'envoie rien à un candidat sans appel nouveau, le courriel court « aucun nouvel appel » restant celui du
passage hebdomadaire ; un compte dont l'adresse de connexion ne peut pas être lue est noté au journal (identifiant et
type d'erreur) ; le nom de structure et le nom de recherche sont lus sur 200 caractères au plus, sans lien (adresses,
`www.`, domaines nus dont l'extension est l'une des 38 extensions courantes de `_EXTENSIONS`), puis coupés à 80 ; les
paramètres du lien « Voir la recherche » sont encodés. Thématique d'une recherche : un appel saisi par un financeur,
sans champ classé, prend celle de ses « Secteurs ciblés » (Santé, Social) ; une fiche collectée sans champ reste
« non classée ».

Depuis le 2026-11-16 (changement `alertes-recherches-sauvegardees`), le courriel d'un candidat contient aussi une
section par recherche sauvegardée dont l'alerte est active (« Votre recherche « X » : n nouveaux appels », cinq au plus,
lien vers la recherche). Les filtres sont ceux de `/aap/search`, appliqués par `correspond` ; la même règle existe en
TypeScript (`filtrerAppels`), et les deux sont rejouées sur `app/src/utils/cas_filtres_recherche.json` : toute
modification du filtrage se fait des deux côtés, avec un cas ajouté au fichier commun.

```bash
configurer_courriel.cmd                        # assistant : questions, écriture de .env, courriel de test (2026-10-21)
python courriel.py --test                      # courriel de contrôle à COURRIEL_ADMIN
python alertes.py --admin --candidats --dry-run # courriels écrits dans logs/courriels/, rien d'envoyé
python alertes.py --admin --candidats --url https://adresse-de-l-application   # envoi réel
```

### Qualification des fiches (jour 2 du plan MVP, changement `qualification-appels`, 2026-10-20)

Pourquoi : un candidat doit savoir à qui s'adresse un appel (établissement public, privé non lucratif, privé
lucratif, collectivités, recherche, tous), son type (appel à projets, à candidatures, AMI, subvention, prix, mécénat),
ce qu'il finance, quand il ouvre et quelles pièces il attend. Le modèle relit chaque fiche publiable à côté du texte
de sa page et répond à choix fermés ; il redit aussi le champ (santé, médico-social, hors champ) pour rattraper les
appels hors santé validés à tort. Réponses dans `scrape_metadata.qualification`, reprises par l'import (bloc
`qualification`, `startDate`, pièces attendues ; hors champ : rejetée et archivée d'office, voir ci-dessous). Un même appel présent dans le passage local
et le passage API n'est qualifié qu'une fois.

```bash
python qualifier_fiches.py --qualifier --dry-run   # fiches à qualifier, rien d'appelé
python qualifier_fiches.py --qualifier             # modèle local qwen3:8b (défaut depuis le 2026-11-29), zéro euro
python qualifier_fiches.py --qualifier --moteur api --dry-run    # devis par l'API (Haiku), sur sa demande seulement
python qualifier_fiches.py --qualifier --moteur api --plafond <cumul + devis>   # après accord écrit, sauvegarde avant écriture
python qualifier_fiches.py --bilan                 # comptes par destinataire, type, hors champ
```

### Financeurs canoniques et territoires (changement `nettoyage-financeurs-territoires`, 2026-10-14)

Pourquoi : le nom du financeur était recopié tel quel depuis chaque page (203 noms pour 420 fiches publiées, l'ARS
Île-de-France sous six orthographes) et le territoire valait « france » dès que le texte n'était pas une région écrite
à la lettre (243 fiches sur 420). Deux tables de référence, relues par `scripts/import_to_firestore.py` :

```bash
python financeurs.py --construire      # sources/financeurs.json depuis le registre (nom canonique, alias ; fusion sans écraser la main)
python financeurs.py --non-rattaches   # noms de financeurs lus dans les fichiers de l'import qui restent sans nom canonique
```

Depuis le 2026-10-20 (retours de Monsieur DUCOUT : « Fondation de France / Fondation Jean Valade », « Ville de Paris –
Direction de la Santé Publique », « Département du Gers » comptaient pour des financeurs distincts), `canonique` essaie
dans l'ordre : le nom tel quel, le nom sans ses parenthèses, le contenu d'une parenthèse, la tête avant un séparateur
de cofinanceur ou de précision (« / », « – », « et », « avec », « en partenariat »), puis « Département du X » lu
comme « Conseil départemental X ». Un nom dont la tête est inconnue reste tel quel. Mesure à l'essai à blanc de
l'import : 86 noms distincts avant, 69 après, pour 237 fiches publiables.

Le 2026-10-20 au soir (second retour de Monsieur DUCOUT, tri des fiches hors champ), les familles d'organismes hors
registre sont fusionnées par règles : Bpifrance, DREETS (DRIEETS, DDETS, DEETS), DRAAF (DAAF), Fonds social européen
(FSE+), FEDER, État, ministères, ANCT, ADEME, CAF, « Préfecture - X », « Ville de X » (mairie, commune, ville),
« Conseil régional X », « Conseil départemental X », « Fondation de France » pour ses délégations ; un nom générique
(« Région », « Département », « Le64 ») prend le nom de l'émetteur de la fiche quand c'est une collectivité, une ARS,
une caisse ou un ministère ; les noms du registre passent aussi par ces règles (« Mairie de Brest » -> « Ville de
Brest »).

```bash
```

- `sources/financeurs.json` : une entrée par émetteur du registre (`nom` sans le suffixe qui décrit la page, sigle seul
  quand il est développé entre parenthèses, `categorie`, `alias`). Un nom lu par l'IA est rattaché quand ses mots, sans
  accents ni mots vides et dans n'importe quel ordre, sont ceux d'un alias ; un nom qui commence par « ARS » ou
  « Agence régionale de santé » est rattaché à l'ARS de la région qu'il cite (« ARS Paca et Conseil départemental de
  Vaucluse » -> ARS Provence-Alpes-Côte d'Azur), sinon à l'ARS émettrice de la fiche. Les autres noms restent tels
  quels ; les alias se complètent à la main dans le fichier (la reconstruction les conserve). Le 2026-10-14 au soir :
  1 198 financeurs, 1 964 alias, 572 fiches rattachées sur 932, 360 (267 noms) laissées telles quelles.
- `sources/departements.json` et `territoires.py` : 101 départements -> région (outre-mer compris), anciennes régions
  et provinces, 61 grandes villes et préfectures. `territoire_depuis(texte, emetteur)` lit les régions dans le texte du
  territoire (expressions les plus longues d'abord : « Pays de la Loire » n'est pas le département de la Loire), puis
  dans le nom de l'émetteur ; un émetteur national (caisse nationale, ministère, agence, Europe, société savante) donne
  « france », sinon « non-precise ». Limites écrites dans l'en-tête du module : le nom nu « Loire » n'est pas lu (le
  fleuve), les numéros de département non plus, « Nord » seul est le département du Nord.

### Annuaires de référence et couverture (changement `registre-par-annuaires`, 2026-10-13)

Le registre n'est plus constitué de mémoire : chaque famille d'émetteurs est adossée à un annuaire de référence
(`sources/annuaires/familles.json` : annuaire, adresse, date, total, vague) et `REGISTRE_SOURCES.md` commence par
le taux de couverture de chaque famille (entrées rapprochées de l'annuaire / total, ou « couverture non mesurée »).
Première vague : les fondations reconnues d'utilité publique et d'entreprise du Registre national des fonds et
fondations (ministère de l'Intérieur, data.gouv.fr), actives, à domaine santé-social.

```bash
python annuaires.py --rnf <opendata-donnees-fonds-fondations.zip>   # extrait sources/annuaires/rnf_fondations_sante_social.csv (664)
python annuaires.py --rapprocher                                     # correspondances par nom avec le registre (sûres / douteuses)
python annuaires.py --chercher 100                                   # recherche du site par l'API Tavily (clé TAVILY_API_KEY dans .env)
python annuaires.py --sites candidats.json                           # inscription manuelle de sites {numero_rnf: adresse}, vérifiés
python annuaires.py --integrer                                       # une entrée « identifiée » par fondation ayant un site trouvé
python registre.py --verifier-format --tableau
```

Aucune adresse n'est devinée : un site n'est inscrit que si son domaine porte le nom de la fondation (nom compact,
domaine « fondation » plus un mot du nom, mot distinctif ou sigle ; annuaires et réseaux sociaux écartés) et si la
page répond en citant ce nom. Les recherches sont journalisées dans `results/recherche_sites.jsonl` ; les
fondations « incertaines » restent dans l'extrait sans site. Le moteur gratuit sans clé refuse les requêtes
automatiques et l'API Google est fermée aux nouveaux clients : Tavily (1 000 crédits par mois sans carte) est le
moteur retenu. Quand le quota Tavily est atteint, la session cherche elle-même avec son moteur de recherche et
applique la même vérification (adresse choisie dans les résultats, sonde code 200 + mot du nom, journal avec
`moteur: session` et une note) ; les organismes qui existent déjà au registre reçoivent leur `id_registre` au lieu
d'une nouvelle entrée.

## Devis et plafond des commandes payantes (règle du 2026-10-23)

Les commandes qui appellent l'API payante (`--moteur api` de `extraction_locale.py`, `champ.py`, `verification.py
--verifier` et `qualifier_fiches.py --qualifier` ; ces quatre outils ont le modèle local par défaut depuis le
2026-11-29, constat 8 de la note) ont un `--plafond` : la dépense CUMULÉE du modèle au-delà de laquelle elles
s'arrêtent, avant l'appel qui le dépasserait. Sans `--plafond`, `extraction_locale.py`, `verification.py` et
`qualifier_fiches.py` prennent le cumul déjà dépensé, donc s'arrêtent avant tout appel (`champ.py` garde 5 euros).
Pour qu'une commande ne dépasse jamais son devis :

1. lancer d'abord l'essai à blanc (`--dry-run`) : il affiche le devis et le cumul déjà dépensé ;
2. montrer le devis à Monsieur DUCOUT et attendre son accord ;
3. lancer le passage réel avec `--plafond <cumul + devis>` (par exemple cumul 2,321 et devis 0,015 : `--plafond 2.336`).

Le devis est une estimation arrondie : une commande arrêtée au plafond laisse quelques textes à traiter, relancés après
un nouveau devis.

## Portail appelsprojetsrecherche.fr (connecteur sans modèle)

Portail commun des agences de recherche (ANR, Inserm, ANRS, Anses, INCa, ADEME et vingt autres partenaires), 125 appels
dont une vingtaine en santé. Sa page charge la liste par script : la découverte n'y voit rien. Le bouton « Exporter la
recherche » donne un CSV complet (partenaire, titre, description, dates, lien) que `portail_recherche.py` transforme
en fiches `AapNormalized` sans navigateur ni modèle (changement `connecteur-appelsprojetsrecherche`, 2026-10-21).

```bash
python portail_recherche.py                      # results/appelsprojetsrecherche.json (zéro euro)
python champ.py --classer --moteur api --fichier results/appelsprojetsrecherche.json --dry-run   # devis du champ
```

Appelé chaque semaine par `veille.cmd`, qui ne fait que réécrire le fichier : le champ, le contrôle, la qualification
et l'import (`import_to_firestore.py --source appelsprojetsrecherche --a-valider`) de ses fiches attendent une séance
et se lancent à la main, `veille_payante.py` ne traitant que `results/extraction_veille_locale.json` (note du
2026-11-29, constat 9 ; mise en chaîne à décider par Monsieur DUCOUT). Limite : le portail relaie des appels déjà
collectés chez les partenaires (PEPR PROPSY de l'ANR, Emergences de l'ANRS) sous une autre adresse ;
`scripts/doublons.py` les signale.

## Portail européen Funding & Tenders (connecteur sans modèle)

Le portail de la Commission européenne est chargé par script : la découverte n'y lit aucun lien. Son interface de
recherche publique (`api.tech.ec.europa.eu/search-api`, clé « SEDIA », celle du site) renvoie tous les appels ouverts
ou à venir avec des données structurées. `funding_tenders.py` (changement `connecteur-funding-tenders`, 2026-10-28)
les lit page par page et garde les programmes de santé, reconnus au début de l'identifiant : `HORIZON-HLTH` (pôle
Santé), `HORIZON-MISS-*-CANCER` (mission Cancer), `HORIZON-JU-IHI`, `HORIZON-JU-GH-EDCTP3`, `EU4H`. Financeur, dates
(première date limite à venir pour un appel en deux étapes), contributions minimale et maximale par projet et lien
officiel viennent des données du portail.

```bash
python funding_tenders.py                        # results/funding_tenders.json (zéro euro)
python qualifier_fiches.py --qualifier --dry-run # devis de la qualification des fiches nouvelles
```

Précautions apprises au premier passage : lecture triée par identifiant (sans tri, deux lectures différaient de 190
appels) ; appels que le portail laisse « ouverts » avec des clôtures de 2023-2024 écartés ; qualification et contrôle du
modèle repris d'une lecture à l'autre (le fichier est réécrit à chaque veille) ; le contrôle du modèle ne retire pas les
dates et montants structurés (`moteur` = `api-portail`). Appelé chaque semaine par `veille.cmd`, qui ne fait que
réécrire le fichier : contrôle, qualification et import (`import_to_firestore.py --source funding_tenders
--a-valider`) attendent une séance (même constat 9). Hors programmes de santé (I3, Digital, ESF+) : non retenus.

## Découverte des rubriques appels à projets

Avant d'écrire un connecteur, savoir où chaque source publie. `decouverte.py` ouvre la page de chaque
source du registre avec le navigateur piloté, note les liens qui évoquent un appel à projets, visite
au plus trois pages candidates et retient la plus riche en liens d'AAP. Sans IA, sans appel d'API.

```bash
python decouverte.py --limite 10            # essai
python decouverte.py --ids ars-bretagne     # une source
python decouverte.py --parallele 4          # tout le registre (reprise automatique)
python decouverte.py --rapport              # écrit DECOUVERTE.md
```

Résultats dans `decouverte/resultats.json` et, par source, `decouverte/<id>/rubrique.html` et
`liens.json` (dossier ignoré par Git). Premier passage du 2026-10-09 : 847 sources traitées,
268 rubriques trouvées, 3744 liens d'AAP collectés (détail : `DECOUVERTE.md`).
Spécification : `openspec/specs/decouverte-rubriques-aap/`.
Limites connues (constat du 2026-10-12) : les sites des préfectures partagent une protection qui refuse
les adresses de centres de données (réseau public, VPN) et qui coupe l'adresse domestique après une
dizaine de pages en quelques secondes. Les parcourir depuis la box personnelle, un site à la fois
(`--parallele 1`), avec une pause entre deux sites. Ameli (CPAM) accepte la box personnelle mais ses
pages dépassent souvent le délai de 180 s ; les 19 pages lues ne contiennent pas d'appel à projets.
Depuis le 2026-10-21 (changement `decouverte-shadow-dom`), les liens sont lus par le sélecteur de Playwright, qui
traverse les « shadow DOM » des sites Salesforce Lightning (ANAP : 27 liens lus au lieu de 14). Les pages qui chargent
leurs liens au clic sur « Afficher plus » ne sont pas déroulées.
Pages à un seul appel (changement `pages-a-un-seul-appel`, 2026-10-27, après quatre publications LinkedIn transmises par
Monsieur DUCOUT) : une page ordinaire n'est retenue qu'avec deux liens d'appel (protection contre une page d'accueil où
un seul lien contient « appel » par hasard) ; une page validée à la main (`url_validee` du registre) l'est dès un lien.
Depuis le 2026-10-28 (changement `page-ciblee-par-la-session`), une page trouvée par une session va dans `page_ciblee`
(avec `ciblee_par`, `ciblee_le`), jamais dans `url_validee`, réservé aux validations à l'écran de Monsieur DUCOUT ; elle
est lue comme une page validée (adresse de travail : `url_validee`, sinon `page_ciblee`, sinon `url_aap`).
Une source peut aussi porter `page_appel: true` (avec `url_validee` ou `page_ciblee`) : sa page est elle-même l'appel et devient son
propre lien (cas de l'appel Tubbe de Gérond'if, relié ni au menu ni à l'accueil du site). Ces deux réglages sont écrits
dans `decouverte/<source>/liens.json` (`seuil`, `page_appel`) et relus par la veille (`rejeu.py --relire`). Une page
validée qui n'affiche aucun appel le jour de la découverte reste « aucune rubrique », mais garde un `liens.json` à liste
vide (un fichier existant est conservé) : la veille la relit chaque semaine et verra le premier appel publié (cas des
actualités de Turenne, où paraît l'appel de la Fondation Béatrice Denys). Un appel sans page propre est suivi par les
sites qui ont relayé ses éditions précédentes (Béatrice Denys : Turenne, cancéropôles CLARA et PACA, Eurasanté,
Biotech Santé Bretagne).
Relais (changement `familles-relais-regionaux`, 2026-10-28) : une source marquée `relais: true` au registre garde aussi
les liens d'appel qui mènent vers d'autres sites (page du financeur), au lieu des seuls liens de son site ; réglage
écrit dans `liens.json` (`hors_site`) et relu par la veille. Pourquoi un champ explicite : sur une page de liste
ordinaire (ARS), les liens vers d'autres sites (partenaires, ministère) ajouteraient des textes à extraire sans gain.
Familles concernées : cancéropôles, pôles de compétitivité santé, gérontopôles, et les relais de la Fondation Béatrice
Denys (couverture dans `REGISTRE_SOURCES.md`).
Conférences des financeurs de la prévention de la perte d'autonomie (changement `famille-conferences-des-financeurs`,
2026-10-28, lot B1 du pilote) : liste de référence `sources/annuaires/conferences_financeurs.csv` (101 départements et
la Métropole de Lyon, colonnes `code;departement;id_registre;page;motif`). Une ligne n'a d'`id_registre` que si la
source suit une page où l'appel de la conférence est publié ; sinon `motif` dit pourquoi (aucune page trouvée, site
refusé aux robots, page suivie mais appel non vu ce jour-là). Règle d'inscription, dans l'ordre : la source du
département liste déjà l'appel, la ligne la désigne ; sinon la rubrique des appels du département est posée sur la
source du département si elle n'a ni adresse validée ni page déjà relue ; sinon une source dédiée
`<departement>-commission-des-financeurs` est créée. Une adresse validée par Monsieur DUCOUT n'est jamais remplacée.
Limite connue : dans 23 des 75 départements couverts (mesure par mots-clés du 2026-10-28), l'appel n'est lié qu'en
fichier (PDF, document). Depuis le 2026-11-13 (changement `lecture-pdf-appels`), `extraction_locale.py --collecter
--pdf --ids ...` lit aussi le texte des liens PDF (voir plus bas) ; les fichiers Word, Excel et ZIP restent ignorés.
Mots-clés (changement `decouverte-mots-cles`, 2026-10-21, décision de Monsieur DUCOUT) : la notation reconnaît aussi les
libellés anglais (« call for proposals »), les codes HORIZON-HLTH et EU4H, et les adresses dont un segment est `appel`,
`appels`, `call` ou `calls` (lien « Lire la suite » vers /appel/<id>). HaDEA : 20 liens lus au lieu de 0.

## Qualification des sources

La découverte repère des rubriques par mots-clés : ce sont des candidates, pas des certitudes. `qualification.py`
relit la page gardée de chaque rubrique avec le modèle local Ollama (`mistral:7b-instruct`, gratuit) et répond à
trois questions fermées : la page liste-t-elle des appels à projets, sous quelle forme (web, PDF), dans le champ
santé ou médico-social ? Le verdict est calculé par le script : `rubrique-confirmee`, `pdf-seulement`,
`hors-sante`, `pas-d-aap`, `a-verifier`.

```bash
python qualification.py --qualifier            # toutes les rubriques, reprise automatique
python qualification.py --registre --rapport   # champ "qualification" dans le registre, QUALIFICATION.md
```

Passage du 2026-10-12 : 270 rubriques qualifiées, 127 confirmées, 1 en PDF seulement, 133 hors santé,
5 sans AAP, 4 à vérifier ; sondage manuel de 31 verdicts : 83 % d'accord
(`decouverte/sondage_qualification.json`). Détail : `QUALIFICATION.md`. Le modèle se trompe surtout sur les pages
bloquées (bandeau cookies, message d'accès refusé) et sur les listes mixtes où un seul appel concerne la santé.

### Relecture manuelle des verdicts

Le modèle juge une seule page par source, celle gardée par la découverte : si c'est une page d'accueil, une page
d'archives ou un bandeau cookies, le verdict ne dit rien de l'organisme. Les corrections humaines vont dans
`sources/relecture_qualification.json` (versionné, contrairement à `decouverte/`) : une entrée par source avec
`verdict`, `motif`, `date`, `relecteur`. `--registre --rapport` applique ces verdicts par-dessus ceux du modèle,
garde le verdict du modèle sous `verdict_modele`, et ajoute une section « Relecture manuelle » à `QUALIFICATION.md`.
Pour corriger une source : ajouter son identifiant dans le fichier, relancer `--registre --rapport`.
Quand la vraie rubrique est ailleurs, son adresse est notée dans le champ `notes` du registre.

Relecture du 2026-10-12 (changement `relecture-qualification`) : 70 corrections décidées avec Monsieur DUCOUT
(10 « hors santé » dont le motif prouvait la santé, 60 pages relues sans Ollama ni API), puis 60 décisions après
relecture. Bilan : 155 confirmées, 1 PDF seulement, 88 hors santé, 6 sans AAP, 20 à vérifier (6 cas limites à
trancher, 9 sites illisibles par le robot à ouvrir à la main, 2 préfectures bloquées, 2 pages sans AAP).

Essai d'un modèle de décision (2026-10-12) : Laya multilingue (322 millions de paramètres, paquet `laya`, sur
processeur) rejoué sur les 31 sources du sondage : 48 % d'accord avec la relecture (74 % en ignorant sa question
sur la forme PDF/web), contre 83 % pour mistral, et des probabilités trop sûres d'elles (0,85 à 0,99 de "santé"
pour une agence de l'eau). Non retenu sans entraînement spécifique ; résultats dans
`decouverte/qualification_laya.json`. Kev (anglais seulement, 16 Go de mémoire graphique) écarté sans essai.

## Extraction sur échantillon (comparaison des moteurs)

Avant de dépenser des crédits API sur les 3 748 liens découverts, `echantillon.py` compare trois moteurs sur un
échantillon : le modèle local Ollama, la session Claude Code elle-même (fiches écrites à la main à partir du texte des
pages), et une estimation du coût de l'API Anthropic sans aucun appel. Aucun appel à l'API n'est fait par ce script,
sauf avec le moteur `api` décrit plus bas.

```bash
python echantillon.py --collecter                 # texte de 5 fiches au plus pour 10 rubriques (navigateur)
python echantillon.py --extraire --moteur ollama  # fiches par le modèle local -> results/echantillon_ollama.json
python echantillon.py --verifier results/echantillon_claude_code.json
python echantillon.py --estimer                   # coût API estimé (échantillon et ensemble des liens)
python echantillon.py --rapport                   # ECHANTILLON.md à partir des résultats et de la grille de contrôle
```

La grille `results/controle_echantillon.json` note, pour chaque fiche et chaque moteur, si le titre, le financeur, la
date de clôture et le montant correspondent à la page d'origine. Résultat du 2026-10-12 (`ECHANTILLON.md`) : 45 textes
collectés, 21 pages hors sujet (listes, présentations, pages sans rapport) ; Ollama produit 41 fiches dont 9 justes sur
les quatre champs (il fabrique une fiche même pour une page hors sujet, écrit des dates hors format comme
« 20 Septembre 2026 » et des enveloppes « oui ») ; la session 24 fiches justes sur 24 ; API estimée à 1,19 euro pour
l'échantillon et 99 euros pour les 3 748 liens (avant qualification des sources). Le modèle local ne suffit donc pas
pour l'extraction ; il reste l'outil de tri gratuit. Les fichiers `echantillon_*.json` et `controle_*.json` sont
ignorés par l'import global de `scripts/import_to_firestore.py` (import possible seulement par `--source`).
Le 2026-10-12, les 6 fiches validées encore ouvertes et du champ santé (`results/echantillon_valides.json`) ont été
importées dans Firestore par `python scripts/import_to_firestore.py --source echantillon_valides` (95 AAP scrapés en base).

Moteur `api` (lot 0 du rapport de critique, 2026-10-14, instruction 17) : `python echantillon.py --extraire --moteur api
--modele claude-haiku-5-5 [--limite 1] [--plafond 5]` mesure un modèle Anthropic sur les 45 textes de l'échantillon
seulement (24 références, 21 pages hors sujet), deux appels par texte (question fermée `est_aap` puis extraction, même
protocole que le modèle local ; un écart de format est neutralisé et la fiche marquée à relire, sans seconde chance
payante). Coût réel dans `logs/extraction_costs.jsonl` aux tarifs du modèle (`extractor.TARIFS_USD_PAR_MTOK`, prix
vérifiés le 2026-10-14 sur la page officielle), arrêt automatique avant l'appel qui dépasserait le plafond (5 euros par
défaut, cumulé sur toutes les exécutions du modèle), clé lue dans `scraping/.env`. Aucun appel sans l'accord écrit de
Monsieur DUCOUT. Ensuite `--controler --moteur api --modele claude-haiku-5-5` puis `--rapport` (colonne Coût lue dans
le journal). Prérequis : `anthropic` et `python-dotenv` installés dans `.venv` (`scraping/requirements.txt`). Mesure faite
le 2026-10-14 (ligne `api_claude-haiku-5-5` de `ECHANTILLON.md`) : 45 textes, 21 fiches, 19 justes sur 20 comparées,
1 fabriquée, 4 pages de référence refusées à tort à la question fermée, seuil manqué d'une fiche, coût réel 0,03 euro. Les
textes sont trouvés par adresse dans toutes les rubriques découvertes (`fiches_par_adresse`), sans dépendre de la rubrique
retenue par famille ; une relance de la commande reprend sans refaire les textes déjà traités.

Organisation du code (découpage du 2026-11-29, troisième passe du niveau A, point 15 : le fichier faisait 1 058 lignes).
`echantillon.py` reste le point d'entrée : mêmes commandes, et tous ses anciens noms restent lisibles par
`echantillon.<nom>` (`champ.py`, `rejeu.py`, `verification.py`, `extraction_locale.py`, les tests). Les fonctions pures
et les constantes sont rangées dans cinq modules qu'il importe :

| Module | Contenu |
|---|---|
| `consignes_extraction.py` | consignes et schémas (question fermée, fiche, champ), indice du financeur, `appeler_ollama`, contrôle des formats, `valider_fiche` |
| `controle_echantillon.py` | comparaison aux fiches de référence, seuil de Monsieur DUCOUT, texte du rapport `ECHANTILLON.md` |
| `couts.py` | estimation du coût, `cout_cumule` (journal `logs/extraction_costs.jsonl`), plafond |
| `fichiers_resultats.py` | `_charger_liste`, `_charger_ou_signaler`, `_ecrire_json` (écriture sans fichier coupé), textes en échec |
| `textes_collectes.py` | liens à lire, nettoyage, en-tête daté `# collecte_le`, `lire_fiche`, texte d'une page, filtre avant le modèle |

Restent dans `echantillon.py` les commandes (`collecter`, `extraire`, `extraire_api`, `controler`, `dater_collecte`...)
et tout ce qui lit les chemins de l'échantillon (`ICI`, `DOSSIER`, `RESULTS`...) ou appelle `appeler_ollama`,
`cout_cumule` ou `poser_question_champ`. Pourquoi : les tests remplacent ces noms dans `echantillon`
(`monkeypatch.setattr(echantillon, ...)`) ; une fonction déplacée lirait ceux de son propre module, et le remplacement
ne jouerait plus.

### Comparaison de deux moteurs sur 50 pages jamais traitées (changement `comparaison-moteurs-50-pages`, 2026-10-14)

Demande de Monsieur DUCOUT : comparer le modèle local et `claude-haiku-5-5` sur les mêmes 50 pages tirées au sort parmi
les textes collectés que le passage global n'a jamais traités, en jugeant lui-même chaque page (appel ou non) et chaque
fiche (juste ou à corriger). Outil `comparaison.py`, étapes séparées :

```bash
python comparaison.py --tirer                                   # sources/comparaison_pages.json (graine 2026, par famille)
python comparaison.py --extraire-local --modele qwen3:8b        # 0 euro -> results/comparaison_ollama_qwen3-8b.json
python comparaison.py --extraire-api --modele claude-haiku-5-5  # après accord écrit, plafond cumulé 5 euros
python comparaison.py --juger                                   # écran http://localhost:8766 (raccourci comparaison_juger.cmd)
python comparaison.py --rapport                                 # COMPARAISON.md
```

Mesures par moteur : repérage (décisions justes sur les pages jugées), qualité (fiches justes parmi les pages jugées
« appel »), fabrications (fiches sur des pages jugées « pas un appel »), durée, coût réel lu dans le journal pour les
adresses de la liste. Verdicts dans `sources/verdicts_comparaison.json` (versionné, distinct de `verdicts_fiches.json`
que lit l'import). La liste tirée fait foi : ne pas relancer `--tirer` une fois le passage global avancé.

### Sélection des appels : pages bloquées, marchés publics, relais (changement `selection-des-appels`, 2026-11-26)

Pourquoi : des fiches reprenaient l'écran anti-robot du site source (Grand Est), un marché public passait pour un appel
(« 24 avenue du Prado », Métropole Aix-Marseille), un relais s'affichait comme financeur (Medicen pour un appel France
2030). Les règles fixes de `filtres_pages.py` écartent ces cas sans appeler le modèle, donc à zéro euro :

- collecte : un écran anti-robot est relu après 8 secondes ; une page qui reste bloquée (anti-robot, « accès refusé »)
  n'est pas enregistrée, la veille suivante réessaie ;
- extraction : un texte bloqué déjà collecté est déplacé dans `decouverte/<source>/fiches/_bloquees/` (la collecte
  suivante relit l'adresse) ; une page de plateforme d'achat public, ou qui porte deux marques de consultation
  (« remise des plis », « règlement de consultation », MAPA...) sans s'annoncer « appel à projets », est refusée avec
  `"filtre": true` dans le fichier `*_non_aap.json` ;
- import : fiche de marché public ou de page bloquée ignorée ; appel hors champ du modèle rejeté et archivé d'office
  (« hors champ (modèle), écartée d'office », filtre « Rejetée » de l'administration) ; financeur d'un relais : celui
  cité entre parenthèses ou après « financé par », sinon « France 2030 (État) », sinon « Financeur à préciser (relayé
  par ...) », statut inchangé (un cancéropôle garde ses propres appels) ; une page bloquée reconnaît aussi l'écran
  Cloudflare « Sorry, you have been blocked » ; un rejet « page bloquée à la collecte » du nettoyage est levé quand la
  page relue n'est plus bloquée ; corrections de la relecture lues dans `sources/corrections_fiches.json` à
  chaque import ;
- consigne du modèle version 5 (exemples hors champ de Monsieur DUCOUT, marchés publics, relais) ;
- encart répété (changement `encart-repete`, 2026-11-29) : un même titre et une même date de clôture sur au moins trois
  pages d'un même site sont un encart recopié par le modèle (31 pages de promotion-sante-occitanie.org titrées comme un
  appel de la Fondation de France) ; l'import ne les écrit pas (compteur « encart-repete ») et `nettoyer_selection.py
  --base` les archive (motif « encart répété ») ; seule est gardée la page dont l'adresse reprend au moins la moitié
  des mots du titre (`filtres_pages.encarts_repetes`) ; la règle s'applique par version de fiche (une version de la
  même adresse au vrai titre reste) et un rejet « encart répété » est levé à l'import quand la page relue n'a plus le
  titre et la date de l'encart ;
- fiches qui ne sont pas des financements (2026-11-29, piste 1 de `docs/DIAGNOSTICS_TYPES.md`, choix par défaut D19) :
  désignations de représentants des usagers, agréments, appels à communications, listés à la main avec leur raison
  dans `sources/fiches_non_financement.json` (13 fiches) ; `nettoyer_selection.py --base` les rejette et les archive
  (motif « pas un financement ») et dit combien de fiches de la liste sont absentes de la base ; ce rejet n'est jamais
  levé par l'import.

Nettoyage de l'existant, essai à blanc par défaut, sauvegarde avant toute écriture :

```bash
python ../scripts/nettoyer_selection.py                 # local : textes bloqués et entrées des résultats (essai)
python ../scripts/nettoyer_selection.py --reel          # local : déplacement et réécriture, après sauvegarde
python ../scripts/nettoyer_selection.py --base          # base : une lecture de la collection aap (essai)
python ../scripts/nettoyer_selection.py --base --reel   # base : sur l'accord de Monsieur DUCOUT
```

### Filtre du champ santé et médico-social (changement `filtre-champ-sante`, 2026-10-14)

Définition décidée par Monsieur DUCOUT : `sante` (objet santé, ou bénéficiaire hôpital ou clinique quel que soit l'objet :
numérique, cybersécurité CaRE, rénovation), `medico-social` (handicap, autonomie, grand âge, établissements et services
médico-sociaux), `hors-champ` (social sans dimension sanitaire, agriculture, culture, tourisme, environnement...),
`incertain`. La consigne complète est `CONSIGNE_CHAMP` dans `consignes_extraction.py` (lue aussi par
`echantillon.CONSIGNE_CHAMP`), reprise dans `CHAMP.md`.

```bash
python champ.py --classer --dry-run                                   # fiches à classer par fichier, rien d'écrit
python champ.py --classer --moteur api --modele claude-haiku-5-5      # après accord ; sauvegarde dans scripts/sauvegardes/
python champ.py --classer --fichier results/x.json                    # un fichier précis, modèle local par défaut
python champ.py --evaluer                                             # contre sources/verdicts_champ.json
python champ.py --rapport                                             # CHAMP.md : part dans le champ par source
```

Le champ est écrit dans `scrape_metadata` de chaque fiche (`champ`, `champ_raison`, `champ_modele`, `champ_le`,
`champ_source`) et repris par l'import dans `scrapeMetadata` : une fiche classée hors champ par le modèle ou par la
qualification, sans verdict humain, est rejetée et archivée d'office à l'import depuis le 2026-11-26
(`validation.statut` = `rejetee`, commentaire « hors champ (modèle), écartée d'office » ou « hors champ
(qualification), écartée d'office ») ; elle se retrouve sous le filtre « Rejetée » de `/admin/aaps`. Le verdict « hors
champ » de la validation quotidienne (touche 7) la rejette aussi. Ne pas
classer `results/extraction_locale.json` pendant qu'un passage d'extraction tourne : il réécrit ce fichier à chaque fiche.

V4 par l'API (changement `extraction-api-v4`, décision de Monsieur DUCOUT du 2026-10-19 : « garde la V3, crée la V4 avec
modèle API payant ») : `python extraction_locale.py --extraire --moteur api --dry-run` écrit le devis (textes restants,
caractères, modèle, tarif, coût estimé, cumul, plafond) sans aucun appel ; après accord, `--extraire --moteur api
[--plafond 5]` produit `results/extraction_api.json` par la même chaîne, avec reprise et arrêt avant dépassement du plafond.
La V3 (`extraction_locale.json`, étiquette Git `v3-local`) reste intacte ; pour une même adresse, l'import garde la fiche
API. Passage du 2026-10-19 : 1 808 textes, 856 fiches, 951 refus, 1 échec, 2 h 30, 1,33 euro réel pour 2,26 estimés au plus.

Depuis le 2026-10-19 (consigne version 4, tâche 5.1), la question du champ est posée dans la chaîne d'extraction
elle-même, par les deux moteurs (`echantillon.extraire` pour le modèle local, `extraire_api` pour l'API), juste après
l'extraction d'une page acceptée : une fiche nouvelle porte son champ dès sa production, sans classement rétroactif.
Pourquoi après l'extraction et non avant : une page refusée à la question « est-ce un appel ? » ne coûte ainsi aucun
appel de plus. Un échec de cette question (modèle injoignable) ne perd pas la fiche : champ `incertain`, raison
« échec : ... », que `champ.py --classer` reprend ensuite. Pour le moteur API, l'estimation du coût compte désormais
trois appels par texte.

Verdicts de référence du champ : `sources/verdicts_champ.json` (adresse -> champ, relecteur, date). Le 2026-10-14,
Monsieur DUCOUT a confirmé les 24 classements du modèle local sur le premier tirage de la comparaison (19 hors champ,
4 médico-social, 1 santé) ; `python champ.py --evaluer --fichier results/comparaison_ollama_qwen3-8b_collectivites.json` :
24 accords sur 24.

### Dates de collecte et de dernière vue (changement `fraicheur-dates-collecte`, lot 2, 2026-10-19)

Pourquoi : repérer un appel disparu ou périmé demande de savoir quand sa page a été lue et quand la fiche a été vue pour
la dernière fois. Depuis le 2026-10-19, tout texte collecté commence par une ligne `# collecte_le <date ISO>`
(`echantillon.en_tete_collecte`) ; `lire_fiche` la saute, les fichiers anciens restent lisibles et `date_collecte`
rend la date du fichier pour eux. Les deux moteurs écrivent `scrape_metadata.collecte_le` à côté de `produite_le` ;
l'import reporte `collecteLe` et `derniereVueLe` (date du dernier import où la fiche figurait) dans `scrapeMetadata`.

```bash
python echantillon.py --dater-collecte --dry-run   # fiches existantes sans collecte_le, par fichier
python echantillon.py --dater-collecte             # pose collecte_le (date du texte, sinon scraped_at), sauvegarde avant
```

Rattrapage du 2026-10-19 : 2 047 fiches datées (collectes des 12, 13 et 14 octobre).

### Rejeu de la collecte et veille (changement `rejeu-collecte-veille`, lot 2, 2026-10-20)

Pourquoi : repérer les appels nouveaux et ceux retirés de leur page sans tout recollecter. `rejeu.py` relit la page
validée de chaque rubrique confirmée (adresse de `decouverte/<source>/liens.json`, même lecture des liens que la
découverte), et tient sur chaque lien `apparu_le`, `vu_le` et `absences` (rejeux consécutifs sans le voir) ; le journal
de chaque source est `decouverte/<source>/rejeux.json`. Une page en erreur ou sans lien lisible est ignorée ce
rejeu-là : ses compteurs ne bougent pas, aucune fausse disparition. Zéro euro.

```bash
python rejeu.py --relire [--ids a,b] [--limite N]     # relit les pages, met à jour liens.json et rejeux.json
python rejeu.py --collecter [--limite N]              # texte des liens nouveaux seulement
python rejeu.py --marquer                             # vue_rubrique_le et absences sur les fiches des résultats (sauvegarde)
python rejeu.py --rapport                             # VEILLE.md : sources relues, nouveaux, disparus, fiches à péremption
python extraction_locale.py --extraire --moteur api --dry-run   # devis des textes nouveaux, puis accord avant --extraire
python ../scripts/perimer_fiches.py                   # fiches publiées absentes depuis 2 rejeux -> « à corriger » (à blanc ; --reel après accord)
```

`veille.cmd` enchaîne relecture, collecte, marquage, rapport, puis, depuis le 2026-11-13 (changement
`veille-autonome`), les étapes payantes dans la délégation de Monsieur DUCOUT : `veille_payante.py --reel` écrit le
devis de l'extraction, du contrôle et de la qualification (devis du contrôle et de la qualification doublé : l'outil
sous-estime d'environ moitié), ne lance une étape que si son devis tient dans le reste des 0,50 euro de la semaine et
sous 4,50 euros de cumul, avec `--plafond` = cumul + devis, puis importe les fiches nouvelles en « à valider »
(`import_to_firestore.py --a-valider` : jamais publiées). Au-delà, l'étape attend son accord (motif écrit au journal).
Ordre actuel (plan niveau A, lot 2.1, 2026-11-24) : courriel des candidats d'abord, puis relecture, collecte et
portails, bilan de l'administrateur, chiffres publics et coûts, modèle local, puis `rejeu.py --rapport` réécrit
`VEILLE.md` avec les textes en échec de l'extraction du jour (relecture de la note du 2026-11-29, constat 2 : le
rapport de l'étape de relecture est écrit avant l'extraction). `python veille_payante.py
--moteur api` sans `--reel` n'écrit que les devis.

Depuis le 2026-11-22 (changement `corrections-chaine-du-lundi`, décision « Ordre des étapes ») : la tâche Windows coupe
la veille à 4 h, donc `veille.cmd` envoie les courriels et publie les chiffres avant l'étape du modèle local, qui traite
au plus 20 textes encore jamais traités (`TEXTES_PAR_VEILLE`, 40 jusqu'au 2026-11-27, décision 5a) ; la chaîne de nuit en traite au plus 60 (`PDF_PAR_NUIT`).
Depuis le 2026-11-29 (constat 4 de la note), le contrôle et la qualification sont bornés de même (au plus 20 fiches
chacun) et sautent les versions d'un encart répété que l'import écartera (`verification.sans_versions_d_encart`,
même règle que l'import, clôture lue après le contrôle).
Le courriel du lundi annonce les appels publiés depuis le dernier envoi réussi (`logs/alertes_dernier_envoi.txt`).

Depuis le 2026-11-21 (changement `veille-modele-local`, règle « modèle local d'abord » de `CLAUDE.md`, réponse de Monsieur
DUCOUT « Modèle local ») : `veille_payante.py --reel` fait par défaut l'extraction, le contrôle et la qualification par
le modèle local (`qwen3:8b`), à zéro euro, sans devis. Les fiches vont dans `results/extraction_veille_locale.json` ; un
texte déjà traité par l'API n'est pas refait. L'import en « à valider » et le tri suivent. Sur batterie, ces étapes
sont reportées à la veille suivante (message au journal), les textes restent en attente. `veille.cmd` démarre Ollama
s'il ne tourne pas. Le chemin payant décrit ci-dessus ne sert plus que sur sa demande : `veille_payante.py --reel
--moteur api`. `python veille_payante.py` sans option liste les étapes locales sans rien lancer. L'import reporte la dernière vue sur la page (`derniereVueLe`) et
`absences` ; la péremption passe la fiche « à corriger » (mention « Non relue » dans l'application), jamais une fiche
validée par Monsieur DUCOUT.

Lancement automatique (décision de Monsieur DUCOUT du 2026-10-20, « une fois par semaine automatique ») : tâche
planifiée Windows « AAP Sante - veille hebdomadaire », le lundi à 8 h, qui exécute `veille.cmd auto` (sans pause,
sortie ajoutée à `logs/veille.log`, rattrapage si le PC était éteint à l'heure dite). Garde-fou : une page déjà relue
le jour même est sautée, sinon une relance compterait une absence de trop aux liens disparus. Pour voir ou retirer la
tâche : Planificateur de tâches Windows, ou `schtasks /Query /TN "AAP Sante - veille hebdomadaire"`. Après chaque
passage, lire `VEILLE.md` et le bilan reçu par courriel ; la fin du journal porte « Veille terminee ». Le 9 novembre, la
veille s'est arrêtée parce que sa fenêtre a été fermée : `veille_cachee.vbs` la lance sans fenêtre ; l'action de la
tâche est `wscript.exe "...\scraping\veille_cachee.vbs"` (relevé `schtasks` du 2026-11-25, section « Tâches planifiées
Windows »).

### Vérification des fiches assistée par le modèle (changement `verification-assistee-haiku`, 2026-10-15)

Pourquoi : relire à la main 308 fiches publiées prend des jours ; pour 0,03 centime par fiche, `claude-haiku-5-5` relit
chaque fiche à côté du texte de sa page et dit, champ par champ (titre, financeur, dates, montants, territoire,
description), si la valeur est juste, fausse (avec la valeur lue sur la page), fabriquée (absente de la page),
manquante, vide ou incertaine, et si la page décrit bien un appel précis.

Depuis le 2026-10-15 à midi (décision de Monsieur DUCOUT : « j'ai payé pour qu'il le fasse à ma place »), ce contrôle
vaut relecture : `verification.decision_du_modele` valide au nom du modèle une fiche sans doute (la description, où le
modèle relève des nuances, n'est pas bloquante) ou dont les doutes portent sur des dates ou des montants lisibles sur la
page (corrections appliquées, valeurs inventées retirées) ; rejette (archive) une page qui ne décrit pas un appel
précis ; laisse « à corriger » un doute sur le titre, le financeur ou le territoire. Un verdict de Monsieur DUCOUT
l'emporte toujours. L'import applique cette décision aux nouvelles fiches ; `scripts/appliquer_controle.py` l'applique
aux fiches déjà en base (essai à blanc par défaut, sauvegarde puis écriture avec `--reel`). L'outil de validation ne présente plus que les fiches restantes
(hors champ et fiches tranchées écartées : 6 sur 486 le 2026-10-15).

```bash
python verification.py --verifier --dry-run        # fiches à vérifier (champ santé, médico-social ou incertain, encore ouvertes)
python verification.py --verifier                  # modèle local qwen3:8b (défaut depuis le 2026-11-29), zéro euro, sauvegarde
python verification.py --verifier --moteur api --plafond <cumul + devis>   # API payante, après accord écrit seulement
python verification.py --rapport                   # VERIFICATION.md : verdicts par champ, part douteuse par source, fiches douteuses
```

Un champ est « douteux » s'il est faux, fabriqué ou manquant. L'outil de validation (`validation.py --fiches`) présente
les fiches douteuses en premier et affiche les champs douteux avec la valeur lue sur la page ; l'import reporte un résumé
(modèle, date, champs douteux) dans `scrapeMetadata.verification`, sans toucher au statut ni à l'étiquette « à vérifier ».

### Second tour du modèle local (changement `extraction-ollama-second-tour`, 2026-10-13)

Décision de Monsieur DUCOUT : avant tout appel payant, « lentement et sûrement sur Ollama ». Le second tour corrige
les trois défauts du premier :

- une question fermée « cette page est-elle la fiche d'un appel à projets ? » est posée avant toute extraction ; les
  pages refusées sont gardées avec la raison dans `results/echantillon_ollama_<modele>_non_aap.json` ;
- les formats sont contrôlés après extraction (dates AAAA-MM-JJ ou null, montants entiers, enveloppe chiffrée,
  financeur nommé) ; en cas d'écart, le modèle est resollicité une fois avec l'écart cité ; s'il persiste, le champ est
  mis à null et la fiche marquée `a_relire` (une date absente vaut mieux qu'une date fausse) ;
- un fichier par modèle (`results/echantillon_ollama_<modele>.json`), écrit fiche par fiche, avec reprise.

```bash
python echantillon.py --extraire --moteur ollama --modele mistral:7b-instruct   # ou qwen3:8b
python echantillon.py --controler --modele mistral:7b-instruct                  # comparaison automatique à la référence
python echantillon.py --rapport
```

`--controler` compare chaque fiche aux 24 fiches de référence validées (`echantillon_claude_code.json`) : titre
normalisé, financeur (mots communs), date de clôture, montant ; une fiche produite pour une page de
`echantillon_non_aap.json` compte comme « fabriquée à tort ». Lancé sur la référence contre elle-même : 24 justes sur 24.
Seuil fixé par Monsieur DUCOUT pour retenir un modèle local : au moins 20 fiches justes sur 24 et au plus 2 fabriquées
sur 21 ; `ECHANTILLON.md` affiche le verdict par modèle. Carte graphique du poste : 8 Go, donc modèles de 7 à 8
milliards de paramètres (mistral 7b, qwen3:8b), un seul à la fois.

Résultat du second tour (2026-10-13, nuit) :

| Modèle | Pages refusées (sur 21 hors sujet) | Fiches | Justes sur les comparées | Fabriquées à tort | Temps |
|---|---|---|---|---|---|
| mistral:7b-instruct | 7 | 36 (2 délais dépassés) | 15 sur 23 | 13 | 40 min |
| qwen3:8b | 21 (20 hors sujet + 1 appel clos) | 22 (2 délais dépassés) | 16 sur 21 | 1 | 53 min |

Aucun des deux n'atteint le seuil (20 justes, 2 fabriquées au plus). `qwen3:8b` s'en approche : son filtre est presque
parfait, et parmi ses 5 désaccords, 2 sont des formulations exactes jugées sévèrement (nom complet de l'ANAP au lieu
du sigle, titre court) et 3 des enveloppes financières manquées (Interreg, habitat inclusif). Ses limites : 70 s par
texte (le modèle déborde sur le processeur avec un contexte de 16 384 jetons), 2 délais dépassés sur des pages longues.
Le comparateur a été relu par sondage (5 fiches par modèle) et corrigé deux fois : il accepte une échéance ou un titre
confirmés par le texte de la page, et compare les montants cités quel que soit le champ. La décision du moteur du
passage global revient à Monsieur DUCOUT (tâche 3.2 du changement).

## Modèle local par défaut : PDF, contrôle et qualification (changements `lecture-pdf-locale` et `tri-automatique-file`, 2026-11-18 et 19)

Décision de Monsieur DUCOUT du 2026-11-19 (« Voie A, tout local ») : les PDF sont lus par le modèle local (Ollama,
`qwen3:8b`), à zéro euro.

```bash
python verification.py --verifier --moteur ollama --fichier results/x.json      # contrôle en local, zéro euro
python qualifier_fiches.py --qualifier --moteur ollama --fichier results/x.json # qualification en local
python extraction_locale.py --extraire --seulement-pdf                         # PDF jamais lus -> results/extraction_pdf_locale.json
python extraction_locale.py --extraire --sans-pdf                             # veille du lundi en local -> results/extraction_veille_locale.json
python extraction_locale.py --extraire --moteur api --sans-pdf --dry-run       # même chose par l'API : devis seulement
python chaine_pdf_locale.py                                                     # toute la chaîne locale (PC tenu éveillé)
python ../scripts/trier_file.py [--reel] [--douter id,id]                       # tri de la file « à valider »
```

- Chaque semaine : la veille du lundi 8 h collecte aussi les PDF (`rejeu.py --pdf`) sans les lire avec un modèle ; la
  tâche « AAP Sante - lecture locale des PDF » (lundi 23 h, `chaine_pdf_locale.cmd`, journal
  `logs/chaine_pdf_locale.log`) fait extraction, contrôle, qualification, import en « à valider » et tri. Rythme
  mesuré le 2026-11-20 : environ 12 PDF par heure.
- Tri de la file (`scripts/trier_file.py`, lancé aussi par `veille_payante.py` après l'import) : doublons rejetés
  après sauvegarde, fiches contrôlées sans doute publiées, fiches douteuses laissées à Monsieur DUCOUT avec leur motif
  (visible dans `/admin/aaps`). Une fiche collectée jamais qualifiée reste dans la file avec le motif « jamais
  qualifiée » (note du 2026-11-29, constat 3 : la règle D6, appliquée jusqu'ici à la main par `--douter`). Un appel saisi par un financeur (financeurId présent et différent de `scraped`, ou
  source `manual`) n'est jamais publié ni rejeté comme doublon par le tri : il attend la validation de
  l'administrateur ; la clôture y est comptée en jours du calendrier, comme dans l'application (relecture du
  2026-11-25). Lire l'essai à blanc avant `--reel` ; `--douter` garde dans la file ce qui ne semble
  pas être un appel ; depuis le 2026-12-01, ce doute est durable (écrit sur la fiche, motif `--raison`) et posé avant
  le calcul des doublons, pour qu'un doublon ne soit jamais rejeté au profit d'une fiche gardée douteuse.
  Depuis le 2026-12-07 (changement `assouplir-tri-file`) : un doute du contrôle sur la seule date d'ouverture ne bloque
  plus (la date est effacée à la publication) ; une fiche du portail européen ou d'appelsprojetsrecherche.fr n'est
  plus retenue pour « jamais contrôlée » ; un mot de santé dans le titre (santé, soins, médical, hôpital, patient,
  clinique, health, healthcare...) lève « champ incertain », jamais « hors champ ».
- Règles d'import ajoutées le 2026-12-01 (relecture critique finale, `docs/A_VALIDER.md` D24 et D25) : sauvegarde des
  documents existants avant chaque import (`scripts/sauvegardes/import_<date>.json`) ; une fiche modifiée dans
  l'application (marque `modifieeDansLApplicationLe`) garde ses champs ; les versions d'une même adresse sont fusionnées
  avant le filtre des appels clos, la plus récente par date de collecte l'emportant ; une fiche validée par un modèle
  dont la clôture change à une lecture plus récente repasse « à corriger » ; un verdict du fichier de verdicts plus
  ancien que la décision en base est écarté et annoncé ; deux appels ne sont des doublons que si, mots du financeur
  retirés, leurs titres gardent des mots en commun (et jamais avec deux références DG SANTE différentes).
- Mesures : `LOCAL_CONTRE_HAIKU.md` (contrôle local fiable pour le tri, plus prudent ; qualification locale sans gain
  pour les recommandations) ; `EXACTITUDE_PDF_LOCALE.md` (58 fiches de PDF : 85,8 % de champs justes, 3 dates
  inventées, contre 91,7 % et aucune pour Haiku sur les pages web).

## Extraction locale globale (changement `extraction-locale-globale`, 2026-10-13)

Décision de Monsieur DUCOUT (2026-10-13, soir) : extraire les pages des 242 rubriques validées avec le modèle local
`qwen3:8b`, à zéro euro, fiches marquées « à vérifier », en acceptant le risque mesuré sur l'échantillon (environ une
fiche sur quatre avec un champ faux, une page hors sujet sur vingt transformée en fiche). `extraction_locale.py`
réutilise la chaîne d'`echantillon.py` (question fermée, extraction, contrôle des formats, écriture fiche par fiche avec
reprise) sur toutes les sources en « rubrique confirmée », dans l'ordre ARS, caisses nationales, fondations, agences,
ministères, sociétés savantes, établissements, Europe, autres, puis collectivités (listes les plus mixtes en dernier).

```bash
python extraction_locale.py --bilan                      # avancement, sans appel au modèle
python extraction_locale.py --collecter                  # texte de chaque lien web des 242 sources (navigateur, reprise)
python extraction_locale.py --extraire --modele qwen3:8b # fiches -> results/extraction_locale.json (reprise automatique)
python ../scripts/import_to_firestore.py --source extraction_locale   # import d'un lot (rejouable), depuis la racine
```

- Une adresse citée par deux sources (Région et Conseil régional d'Île-de-France, Drôme et sa commission des
  financeurs) n'est lue et extraite qu'une fois ; les fichiers Word, Excel et ZIP restent hors périmètre
  (2 395 adresses web uniques pour 3 236 liens). Les PDF se lisent sur option, `--collecter --pdf` (changement
  `lecture-pdf-appels`, 2026-11-13) : téléchargement sans navigateur (httpx), texte lu par `pypdf` (40 premières pages,
  20 Mo au plus, pas de lecture optique des PDF scannés), écrit au même format qu'une page web, donc compté par le devis
  et lu par l'extraction. La veille du lundi ne lit pas encore les PDF : le stock (575 liens dans les rubriques
  confirmées) se traite par familles, devis écrit et accord de Monsieur DUCOUT avant l'extraction.
- Chaque fiche porte `scrape_metadata.moteur = "ollama"`, `modele`, `source` (identifiant du registre) et
  `a_verifier = true` ; l'import ajoute l'étiquette `a-verifier` et l'application affiche le badge « À vérifier » dans
  la liste et la fiche. Pages refusées dans `results/extraction_locale_non_aap.json`, échecs dans
  `results/extraction_locale.errors.json`.
- Temps machine estimé d'après l'échantillon (22 s par page refusée, 69 s par fiche) : environ 4 heures de collecte,
  puis 25 à 40 heures de calcul sur la carte graphique, en plusieurs nuits ; l'outil reprend là où il s'est arrêté.
  L'import ignore les appels déjà clos.

## Validation manuelle (changement `validation-manuelle-aap`, 2026-10-13)

Report des verdicts du mode « pages » au registre (changement `recherche-page-aap-par-source`) :

```bash
python validation.py --appliquer-pages            # relecture + adresses corrigées, une seule fois, AVANT la redécouverte
python validation.py --appliquer-pages --dry-run  # bilan seul, rien d'écrit (preuve de non-régression)
python qualification.py --registre --rapport && python registre.py --tableau
..\.venv\Scripts\python decouverte.py --forcer --garder-depart --ids <identifiants corrigés>   # garde la page donnée
..\.venv\Scripts\python decouverte.py --rapport
```

Correspondance : bonne page -> rubrique confirmée ; hors champ -> hors santé ; page morte -> à vérifier (à retrouver) ;
mauvaise page avec adresse -> `url_validee` (avec `validee_par`, `validee_le` ; `url_aap` reste l'adresse
d'origine, les outils lisent `registre.adresse_aap`), rubrique confirmée, source à redécouvrir. Les verdicts sont indexés par l'adresse de la page gardée : relancer `--appliquer-pages` après une
redécouverte ne retrouve plus les sources dont la page a changé (« sans source »), ce n'est pas une erreur.
`--garder-depart` évite que la découverte remplace la page désignée par une autre page du site qui aurait plus de liens ;
si la page donnée n'a aucun lien d'appel repéré, la source est « aucune rubrique » et sa page sera lue à l'extraction.
Depuis le 2026-10-27, une page donnée (`url_validee`) est retenue dès un lien d'appel, et une page marquée
`page_appel: true` est retenue comme son propre lien (changement `pages-a-un-seul-appel`). Depuis le 2026-10-28, une
« bonne page » sur une source à page ciblée par une session fait de la page vue une `url_validee` à son nom et retire la
page ciblée ; une adresse donnée pour une mauvaise page la remplace aussi (changement `page-ciblee-par-la-session`).

Monsieur DUCOUT juge lui-même, dans son navigateur, ce que les robots ont trouvé. `validation.py` est
un petit serveur local (bibliothèque standard) ; chaque verdict est écrit immédiatement dans un
fichier JSON, clé = adresse, avec commentaire et date ; une relance reprend au premier élément non jugé. Depuis
le lot 0 (2026-10-14), tous les verdicts sont versionnés dans `sources/` : `verdicts_pages.json` (pages gardées),
`verdicts_liens.json` (liens) et `verdicts_fiches.json` (fiches, lu par l'import : changement
`organisation-donnees-validees`). Migration des anciens fichiers de `results/` : `python validation.py --migrer-verdicts
--dry-run` puis sans `--dry-run` (copie dans `scripts/sauvegardes/`, fusion sans écraser un verdict, anciens fichiers
renommés `.json.migre`).
Lanceurs dans `scraping/` : `validation_pages.cmd`, `validation_exclues.cmd`, `validation_manuelle.cmd` (liens) et
`validation_fiches.cmd` (fiches du modèle local encore ouvertes, option `--ouvertes`, port 8789) ; fermer la
fenêtre noire arrête le serveur. Depuis le 2026-10-14, à la demande de Monsieur DUCOUT, un seul raccourci reste sur son
bureau, « Validation des fiches a verifier » (`validation_fiches.cmd`), usage quotidien ; les trois autres raccourcis,
dont les campagnes sont terminées, ont été envoyés à la corbeille, les `.cmd` restant utilisables depuis `scraping/`.

| Mode | Commande (depuis `scraping/`) | Question posée | Verdicts (touches 1 à 6) | Fichier |
|---|---|---|---|---|
| Pages | `python validation.py --pages --port 8788` | la page gardée par la découverte est-elle la page des appels de cet organisme ? (155 rubriques confirmées) | bonne page / mauvaise page (bonne adresse saisie dans le champ) / page morte / passer / des appels mais jamais santé | `sources/verdicts_pages.json` |
| Sources exclues | `python validation.py --pages --verdicts hors-sante,a-verifier,pas-d-aap,pdf-seulement --port 8790` (raccourci « Validation des sources exclues ») | même question, pour les sources que la qualification a écartées ; verdict actuel et motif affichés ; les sources sans page gardée sont ignorées (leur nombre est affiché) | les mêmes | `sources/verdicts_pages.json` |
| Liens | `python validation.py --liens --echantillon 60 --port 8787` (`--source <id>` pour une seule source) | ce lien est-il un appel à projets ? | appel / appel douteux / pas un appel / passer / page qui recense des appels / appel permanent sans sujet ni montant | `sources/verdicts_liens.json` |
| Fiches | `python validation.py --fichier results/echantillon_ollama_qwen3-8b.json` | la fiche extraite est-elle juste ? | juste / à corriger / pas un appel / passer | `sources/verdicts_fiches.json` |

La page officielle s'ouvre dans une fenêtre séparée du navigateur, toujours la même (option
décochable pour revenir à un cadre dans la page ; beaucoup de sites publics refusent le cadre). Le
texte de la page, lu par le serveur, est affiché à droite dans tous les cas. Entrée dans le champ de
commentaire l'enregistre sans changer d'élément ; les flèches permettent de revenir en arrière.
`--echantillon N` prend un lien par source à tour de rôle (ordre tiré au sort avec une graine fixe :
même liste à chaque lancement). Les liens cassés (gabarits non remplis, crochets dans l'adresse) sont
écartés. Tests : `tests/test_validation.py`.

## Ajouter une source

Créer `sources/<nom>.py` sur le modèle de `fondation_de_france.py`. Deux fonctions async à implémenter :

```python
async def list_aaps(page) -> list[str]:
    """Navigue vers la page de liste (paginée ou non),
    retourne la liste des URLs des fiches AAP."""
    ...

async def fetch_detail(page, url, downloads_dir) -> dict:
    """Ouvre l'URL, renvoie :
    {
      "text": <texte principal de la page>,
      "fichiers_joints": [{"url", "filename", "local_path"}, ...],
      "financeur_hint": "Nom de l'organisme"
    }
    """
    ...
```

Lancer :
```
python run.py --source <nom>
python validate.py --source <nom>
```

---

## Stratégies de pagination (utile pour les nouvelles sources)

Le fichier `sources/fondation_de_france.py` implémente une **pagination offset** (`?start=N` par pas de 15). Autres stratégies courantes :

| Pattern | Exemple | Implémentation |
|---|---|---|
| **Offset** | `?start=0, ?start=15, ?start=30...` | Boucle sur `start += PAGE_SIZE` |
| **Page numéro** | `?page=1, ?page=2...` | Boucle sur `page_num` |
| **Path** | `/page/2/`, `/page/3/` | Idem, concaténation URL |
| **Bouton Suivant** | Click `a.next` | `await page.click("a.next")` puis re-collecte |
| **Scroll infini** | Lazy-load JS | Boucle `mouse.wheel()` jusqu'à plateau `scrollHeight` |

**Règle d'arrêt unique et robuste** : on continue tant qu'une page apporte au moins 1 URL inconnue. Dès qu'une page ne donne rien de neuf → fin.

---

## Limitations connues du POC

- **OCR PDF non actif** : les pièces jointes des connecteurs historiques sont téléchargées mais pas lues ; les liens
  d'appel en PDF des rubriques se lisent depuis le 2026-11-13 par `pypdf` (texte seulement, pas de PDF scanné). Les champs uniquement présents dans le PDF (ex : grille précise de montants) restent `null`. Prévu en sprint 2 MVP (cascade pdfplumber → Docling → Mistral OCR).
- **Dédoublonnage inter-source non implémenté** : un AAP co-financé listé chez 2 financeurs générera 2 entrées (signatures différentes). Normal au POC, à gérer en base.
- **Pas encore** : indexation vectorielle (pgvector), back-office admin, matching IA bi-face.
- **Sources "hors pattern"** (ex : FDF AMI Mayotte à `/fr/mayotte-foret`) : le sélecteur CSS des cartes standard ne les capte pas. Traiter au cas par cas si pertinent pour le périmètre santé/médico-social.

---

## Grille d'acceptance d'une source (critères prod)

Avant de brancher une source sur la plateforme aapsante.fr, elle doit satisfaire :

| Critère | Seuil |
|---|---|
| Moyenne score qualité (rapport HTML) | ≥ 7/10 sur ≥ 10 AAP |
| Aucun AAP à score < 4/10 | oui |
| Champs obligatoires renseignés | titre, financeur, description (≥ 500 car.), date_cloture, territoire |
| Coût moyen par AAP | ≤ 0,10 € |
| Taux d'échec extraction | ≤ 5 % |

---

## Coût estimé

Mesures POC (20 avril 2026, Sonnet 4.6 + prompt caching activé) :
- **0,035 € / AAP en moyenne** (input ~3k tokens, output ~2k tokens).
- Projection 5 sources × 50 AAP / jour sans optimisation : **~260 €/mois**.
- Avec **delta scraping** (5 % de nouveautés/jour) : **~13 €/mois**.

## Échecs, fichiers coupés et montants (relecture du 2026-11-25)

- `.errors.json` d'une extraction ne garde que les textes encore en échec : un texte essayé de nouveau puis réussi ou
  refusé en sort, et le journal affiche l'erreur du texte en cause.
- Tentatives et codes de sortie (note du 2026-11-29, constat 2) : un texte en échec est repris au passage suivant et
  écarté après trois tentatives. Un modèle local injoignable (connexion refusée, modèle absent) n'en compte aucune :
  l'extraction s'arrête avec le code 1, et la veille avec elle. L'extraction, le contrôle et la qualification rendent le
  code 3 quand des appels au modèle ont échoué ; `veille_payante.py` lance quand même les étapes suivantes et rend 3 à la
  fin. VEILLE.md liste ces textes (section « Textes en échec à l'extraction »), les textes écartés en premier ; il est
  réécrit en dernière étape de `veille.cmd` et de la chaîne des PDF, après l'extraction, pour que les textes du jour
  y figurent le jour même (relecture de la note du 2026-11-29, constat 2).
- Échecs de collecte (note du 2026-11-29, constat 5) : un lien dont le texte n'a pas pu être lu est noté dans
  `decouverte/<source>/echecs_collecte.json` (motif, jours d'essai en échec, dates). La collecte saute les liens
  disparus de la page au dernier rejeu (`absences` >= 1) et, après trois jours d'essai en échec, met un lien en pause
  28 jours avant de le réessayer (`extraction_locale.liens_a_collecter`) : aucun lien n'est abandonné pour toujours.
  Une adresse partagée entre sources va à la première où elle est encore en ligne ou déjà collectée
  (`extraction_locale.liens_par_source`) : disparue chez l'une, elle reste lue chez une autre qui l'affiche.
- `liens.json` et `rejeux.json` de la veille s'écrivent par fichier temporaire ; un fichier coupé (même au milieu d'un
  caractère accentué) est sauté avec la ligne « illisible ... à réparer ou à recréer » et un bilan d'erreur au
  journal de la source ; les autres sources continuent. Une liste de résultats coupée arrête l'étape avec le même mot.
- Montants (`import_to_firestore.parse_budget_total`) : devant « millions », « M€ », « k€ » ou « milliards », le point
  est une décimale (« 7.6 millions » = 7 600 000 ; « 1.120 millions d'euros » du GIRCI Grand Ouest = 1 120 000) ;
  sans multiplicateur, il sépare les milliers (« 12.000 € »).

## Tâches planifiées Windows (relevé du 2026-11-25)

Les deux tâches ne sont pas exportées dans le dépôt : leur fichier XML contient le nom du compte Windows. Réglages lus
par `schtasks /Query /TN "<nom>" /XML` :

| Tâche | Quand | Action | Limite | Si le PC était éteint | Sur batterie | Session |
|---|---|---|---|---|---|---|
| AAP Sante - veille hebdomadaire | lundi 8 h | `wscript.exe scraping\veille_cachee.vbs` (`veille.cmd auto`, sans fenêtre) | 4 h | lancée dès que possible | lancée et poursuivie | ouverte |
| AAP Sante - lecture locale des PDF | lundi 23 h | `wscript.exe scraping\chaine_pdf_locale_cachee.vbs` | 12 h | non rattrapée | ni lancée ni poursuivie | ouverte |

Conséquence : le PC doit être allumé, la session ouverte et, pour la lecture des PDF, branché sur secteur. Aucune des
deux tâches ne réveille le PC.

## Conventions des scripts d'écriture (plan niveau A, lot 2.6, 2026-11-24)

Les scripts de `scripts/` n'ont pas tous la même convention (relevé du 2026-11-25, options lues dans chaque script) :

- **À blanc sans option, écriture seulement avec `--reel`**, après une sauvegarde JSON dans `scripts/sauvegardes/` :
  `anonymiser_journal.py`, `corriger_financeur_relais.py`, `depublier_non_controlees.py`, `rejeter_doublons.py`,
  `trier_file.py` (lancé avec `--reel` par `veille_payante.py` et par la chaîne des PDF). Depuis le 2026-11-27 (point 21
  de la note du 2026-11-25, test `scripts/tests/test_ecritures_sur_reel.py`), aussi les scripts ponctuels
  `appliquer_controle.py`, `migrer_champ.py`, `perimer_fiches.py`, `reporter_valeurs_api.py` (sauvegarde JSON avant
  écriture) et `creer_admin.py` (crée le compte Firebase Auth et écrit le profil, sans sauvegarde) : sans option, ils
  disent ce qu'ils écriraient et n'écrivent rien. `--dry-run` reste accepté pour les commandes déjà écrites et
  l'emporte sur `--reel`. Aucun fichier `.cmd` ni script ne les lance.
  Depuis le 2026-11-27 (changement `diagnostic-public`, tâche 3.2), aussi `publier_chiffres.py`, sans sauvegarde (il
  réécrit deux documents publics recalculés à chaque passage) : sans option, il annonce les chiffres, le nombre d'appels
  de la vitrine et la taille du document, sans rien écrire ; `veille.cmd` le lance avec `--reel`.
  Depuis le 2026-11-28 (changement `purge-compteur-diagnostics`, question 56 « Un script, lancé par la veille »), aussi
  `purger_diagnostics.py`, sans sauvegarde (elle garderait les lignes au-delà de la durée promise) : il supprime les
  lignes du compteur des diagnostics de l'accueil (collection `diagnostics`) créées il y a plus de 365 jours, en ne
  lisant que celles-là ; sans option, il annonce leur nombre ; `veille.cmd` le lance avec `--reel` après les chiffres
  publics.
  Depuis le 2026-11-28 (relecture adverse de la correction C2), aussi `poser_traces_essai.py`, script ponctuel à lancer
  une fois sur le vrai projet avant la mise en ligne des règles de C2 : il pose la trace `essais/{uid}` des comptes
  créés avant C2 (datée de leur création), sans jamais réécrire une trace existante ; `--reel` garde la liste des traces
  posées dans `scripts/sauvegardes/`. Aucun fichier `.cmd` ne le lance.
  Depuis le 2026-11-29 (décision « Oui, et prolonger les 3 » à la mise en ligne de l'essai imposé), aussi
  `prolonger_essais.py`, script ponctuel : il repousse de 30 jours (`--jours`) la fin d'essai des comptes dont l'essai
  est terminé, hors administrateurs ; `--reel` garde d'abord les anciennes fins dans `scripts/sauvegardes/`.
- **Écrivent en base sans option** : seul `--dry-run` fait un essai à blanc. Toujours lancer d'abord avec `--dry-run`.
  Scripts récurrents, gardés ainsi parce que la chaîne les lance sans option : `import_to_firestore.py`
  (lancé par `veille_payante.py` et par la chaîne des PDF) et `publier_couts.py` (lancé par `veille.cmd`).
- **N'écrivent rien en base** : `doublons.py`, `exporter_fiches_visibles.py` et `pdf_dossier_test.py` (fichiers locaux
  seulement) ; `semer_emulateurs.py` écrit dans les émulateurs du PC, jamais dans le vrai projet.
- Les migrations déjà jouées sont rangées dans `scripts/migrations_jouees/` (README) et ne se relancent pas.

## Tests et qualité (plan niveau A, lot 4.1, 2026-11-25)

Réglages dans `pyproject.toml` à la racine du dépôt ; outils installés par `requirements-dev.txt`. Depuis la racine :

```powershell
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.venv\Scripts\python.exe -X utf8 -m pytest -q
.venv\Scripts\python.exe -m ruff check .
.venv\Scripts\python.exe -m mypy
```

Chaque fichier de test se lance aussi seul (`pytest scraping/tests/test_validation.py`). mypy contrôle douze modules de la
chaîne du lundi, liste `files` de `pyproject.toml` : `alertes.py`, `courriel.py` (importé par `alertes.py`), `rejeu.py`,
`veille_payante.py`, `portail_recherche.py` et `funding_tenders.py` (lancés par `veille.cmd`, ajoutés le 2026-11-27),
`publier_chiffres.py`, `publier_couts.py`, `purger_diagnostics.py` (ajouté le 2026-11-28), et `trier_file.py`, `extraction_locale.py` et `import_to_firestore.py`
(lancés par `veille_payante.py`, les deux derniers ajoutés le 2026-11-27) ; ruff ne contrôle pas la
longueur des lignes ni les noms courts (style du code existant). La
reprise sur erreur de l'API (429, 529, 5xx) est testée par un faux client (`tests/test_extractor_reprise.py`), sans
coût. Les filtres des recherches enregistrées sont rejoués sur les mêmes cas que l'application
(`app/src/utils/cas_filtres_recherche.json`) : thématique déduite des secteurs pour un appel de financeur et clôture
comptée en jours du calendrier, comme dans l'application (décisions 37 et 38 du 2026-11-24).

---

## Lien avec le projet global

Ce POC valide la brique #1 du CDC AAP Santé (§7.3 — Moteur d'agrégation). Cf. `../CDC_AAP_Sante_v1.md` et `../COMPARATIF_SCRAPING_AAP_Sante.md`.
