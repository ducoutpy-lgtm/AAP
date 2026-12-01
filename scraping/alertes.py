"""Alertes hebdomadaires par courriel (jour 3 du plan MVP, changement OpenSpec alertes-courriel, 2026-10-20).

Deux courriels, après la veille du lundi :
  --admin     : à Monsieur DUCOUT, le bilan de la veille (sources relues, liens nouveaux, disparus) et l'état de la
                base (fiches nouvelles de la semaine, fiches à contrôler) avec le lien direct vers la liste à contrôler.
  --candidats : à chaque candidat au profil complet qui accepte les courriels, jamais à un compte suspendu, les appels
                publiés depuis sept jours qui concernent sa région (ou nationaux) et sa famille de structure, dix au
                plus, avec le lien de chaque fiche.

Lecture seule sur Firestore (compte de service). Sans boîte d'envoi configurée, ou avec --dry-run, les courriels sont
écrits dans logs/courriels/ pour relecture. Usage :
  python alertes.py --admin --candidats [--dry-run] [--jours 7] [--url http://localhost:3000]
"""
from __future__ import annotations

import argparse
import math
import re
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlencode

sys.path.insert(0, str(Path(__file__).resolve().parent))
import courriel  # noqa: E402

ICI = Path(__file__).resolve().parent
VEILLE_MD = ICI / "VEILLE.md"
# Date du dernier envoi réussi aux candidats (corrections-chaine-du-lundi 1.3, 2026-11-22) : la fenêtre du courriel part de
# là, et non plus de « maintenant moins sept jours », qui variait avec l'heure de passage de la veille
DERNIER_ENVOI = ICI / "logs" / "alertes_dernier_envoi.txt"
CLE_COMPTE = ICI.parent / "scripts" / "serviceAccountKey.json"

# Famille de destinataires d'un candidat d'après sa forme juridique (pages/onboarding/parcours.ts) ; None = toutes
FAMILLE_PAR_FORME = {
    "etablissement-public": "public", "espic": "prive-non-lucratif", "association": "prive-non-lucratif",
    "fondation": "prive-non-lucratif", "prive-lucratif": "prive-lucratif", "entreprise": "prive-lucratif",
    "gcs": "public", "collectivite": "collectivites", "exercice-coordonne": "prive-lucratif", "laboratoire": "recherche",
}


# ---------------------------------------------------------------- fonctions pures (testées)

def resume_veille(texte: str) -> dict:
    """Chiffres de l'en-tête de VEILLE.md : sources relues, en erreur, liens vus, nouveaux, disparus, date."""
    nombres = {"sources": 0, "erreurs": 0, "vus": 0, "nouveaux": 0, "disparus": 0, "date": ""}
    m = re.search(r"Rapport du (\d{4}-\d{2}-\d{2})", texte)
    if m:
        nombres["date"] = m.group(1)
    for cle, motif in (("sources", r"Sources relues : (\d+)"), ("erreurs", r"compteurs inchangés\) : (\d+)"),
                       ("vus", r"Liens vus : (\d+)"), ("nouveaux", r"nouveaux : (\d+)"), ("disparus", r"disparus : (\d+)")):
        m = re.search(motif, texte)
        if m:
            nombres[cle] = int(m.group(1))
    return nombres


def courriel_admin(veille: dict, base: dict, url: str) -> tuple[str, str]:
    """(sujet, texte) du bilan hebdomadaire de l'administrateur."""
    # Nombre de textes lu dans la veille elle-même : écrit en dur, il annonçait encore 40 textes après le passage à 20
    # (décision 5a du 2026-11-27 ; relecture critique du 2026-12-01, securite 13). Import ici : seul le bilan en a besoin
    from veille_payante import TEXTES_PAR_VEILLE

    sujet = f"AAP Santé : veille du {veille.get('date') or datetime.now().strftime('%Y-%m-%d')}, {base['a_controler']} fiches à contrôler"
    lignes = [
        "Bonjour Monsieur DUCOUT,", "",
        "La veille hebdomadaire a tourné.", "",
        f"- Sources relues : {veille['sources']} (en erreur : {veille['erreurs']})",
        f"- Liens vus : {veille['vus']} ; nouveaux : {veille['nouveaux']} ; disparus : {veille['disparus']}",
        f"- Fiches nouvelles en base depuis sept jours : {base['nouvelles']} (dont validées par le modèle : {base['nouvelles_validees']})",
        f"- Fiches à contrôler (proposées ou à corriger) : {base['a_controler']}",
        f"- Fiches publiées et visibles des candidats : {base['publiees']}", "",
        f"Contrôler les fiches : {url}/admin/aaps?validation=proposee", "",
        f"Les textes nouveaux sont extraits par le modèle local ({TEXTES_PAR_VEILLE} au plus par veille) ; leurs fiches "
        "arrivent « à valider ».", "",
        "AAP Santé, veille automatique.",
    ]
    return sujet, "\n".join(lignes)


def _date(valeur) -> datetime | None:
    if valeur is None:
        return None
    if isinstance(valeur, datetime):
        return valeur if valeur.tzinfo else valeur.replace(tzinfo=timezone.utc)
    if hasattr(valeur, "to_datetime"):  # Timestamp Firestore
        return valeur.to_datetime()
    if isinstance(valeur, str):
        try:
            return datetime.fromisoformat(valeur.replace("Z", "+00:00")).astimezone(timezone.utc)
        except ValueError:
            return None
    return None


def visible(fiche: dict) -> bool:
    """Même règle que l'application : publiée, et validée ou saisie à la main."""
    v = fiche.get("validation")
    return fiche.get("status") == "published" and (not v or v.get("statut") == "validee")


LOIN = datetime.max.replace(tzinfo=timezone.utc)


def _nouvelles_visibles(fiches: list[dict], depuis: datetime) -> list[dict]:
    """Fiches visibles du public publiées (ou créées) depuis `depuis` : règle commune au profil et aux recherches."""
    return [f for f in fiches if visible(f)
            and (quand := _date(f.get("publishedAt")) or _date(f.get("createdAt"))) and quand >= depuis]


def jours_avant_cloture(cloture: datetime, aujourdhui: date | None = None) -> int:
    """Jours avant la clôture, en jours du calendrier (décision 38 du 2026-11-24) : la date de clôture (minuit UTC, un jour
    du calendrier) moins la date du jour du poste. L'appel reste ouvert tout son dernier jour. Même règle que
    getDaysUntilDeadline (app/src/utils/deadline.ts) et que l'import (scripts/import_to_firestore.py)."""
    return (cloture.astimezone(timezone.utc).date() - (aujourdhui or date.today())).days


def _par_cloture(fiches: list[dict]) -> list[dict]:
    """Clôture la plus proche d'abord, appels sans date en dernier (tri stable)."""
    return sorted(fiches, key=lambda f: _date(f.get("deadline")) or LOIN)


def fiches_nouvelles_pour(profil: dict, fiches: list[dict], depuis: datetime) -> list[dict]:
    """Fiches visibles publiées depuis `depuis`, de la région du candidat ou nationales, ouvertes à sa famille de
    structure (ou à toutes), clôture la plus proche d'abord (fonction pure)."""
    region = ((profil.get("address") or {}).get("region") or "").strip()
    famille = FAMILLE_PAR_FORME.get(profil.get("structureType") or "")
    retenues = []
    for f in _nouvelles_visibles(fiches, depuis):
        territoires = f.get("territoriesEligible") or []
        if region and territoires and region not in territoires and "france" not in territoires:
            continue
        dest = (f.get("qualification") or {}).get("destinataires") or []
        if famille and dest and famille not in dest and "tous" not in dest:
            continue
        cloture = _date(f.get("deadline"))
        if cloture and jours_avant_cloture(cloture) < 0:
            continue
        retenues.append(f)
    return _par_cloture(retenues)


# ---------------------------------------------------------------- filtres d'une recherche sauvegardée
# Copie de filtrerAppels (app/src/utils/recherche.ts) : même règle que /aap/search, pour que l'alerte d'une recherche
# envoie les appels que la page affiche. Cas communs : app/src/utils/cas_filtres_recherche.json (Vitest et pytest).
# Changement alertes-recherches-sauvegardees, 2026-11-16.

CLES_FILTRES = ("q", "thematique", "territory", "financeur", "source", "relecture", "statut", "budgetMin", "budgetMax",
                "destinataire", "typeAppel")
SEUIL_BIENTOT_CLOS_JOURS = 30


def filtres_depuis_params(params: str) -> dict:
    """Filtres d'après l'adresse de la recherche (« thematique=sante&territory=ile-de-france ») ; absents = vides."""
    lus = parse_qs(params or "", keep_blank_values=True)
    return {cle: (lus.get(cle) or [""])[0] for cle in CLES_FILTRES}


def statut_appel(fiche: dict) -> str:
    cloture = _date(fiche.get("deadline"))
    if not cloture:
        return "sans-date"
    jours = jours_avant_cloture(cloture)
    if jours < 0:
        return "clos"
    return "bientot-clos" if jours <= SEUIL_BIENTOT_CLOS_JOURS else "ouvert"


_DEBUT_NOMBRE = re.compile(r"\s*[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?")


def _parse_float(s: str) -> float:
    """Comme parseFloat en JavaScript : début numérique du texte, sinon nan (« 50 000 » vaut 50, « abc » nan) ;
    float() levait une erreur et arrêtait l'envoi (relecture du 2026-11-16)."""
    m = _DEBUT_NOMBRE.match(s or "")
    return float(m.group()) if m else math.nan


def correspond(fiche: dict, f: dict) -> bool:
    """Vrai si la fiche passe les filtres de la recherche (fonction pure, même règle que l'application)."""
    terme = (f.get("q") or "").lower()
    financeur = fiche.get("financeurName") or "Non spécifié"
    if terme and not any(terme in (x or "").lower() for x in (fiche.get("title"), fiche.get("description"), financeur)):
        return False
    champ = (fiche.get("scrapeMetadata") or {}).get("champ")
    if champ not in ("sante", "medico-social"):
        # Appel saisi par un financeur (pas de bloc scrapeMetadata) : thématique depuis les « Secteurs ciblés » (décision
        # 37, même règle que territoires.ts dans l'application). Jamais pour une fiche importée, à qui l'import écrit
        # toujours les secteurs Santé et Social : elle reste non classée (relecture du 2026-11-25)
        secteurs = (fiche.get("sectorsTargeted") or []) if fiche.get("scrapeMetadata") is None else []
        champ = "sante" if "sante" in secteurs else "medico-social" if "social" in secteurs else None
    if f.get("thematique") and (champ or "non-classee") != f["thematique"]:
        return False
    territoire, t = f.get("territory") or "", fiche.get("territoriesEligible") or []
    if territoire and territoire not in t and not (territoire not in ("france", "non-precise") and "france" in t):
        return False
    statut = f.get("statut") or ""
    if statut != "tous" and (statut_appel(fiche) == "clos" if not statut else statut_appel(fiche) != statut):
        return False
    qualif = fiche.get("qualification") or {}
    dest = qualif.get("destinataires") or []
    if f.get("destinataire") and dest and f["destinataire"] not in dest and "tous" not in dest:
        return False
    if f.get("typeAppel") and (qualif.get("typeAppel") or "") != f["typeAppel"]:
        return False
    if f.get("financeur") and financeur != f["financeur"]:
        return False
    # Même comparaison que filtrerAppels : avec nan (montant illisible), la fiche chiffrée est écartée
    if f.get("budgetMin") and fiche.get("budgetMax") is not None and not fiche["budgetMax"] >= _parse_float(f["budgetMin"]):
        return False
    if f.get("budgetMax") and fiche.get("budgetMin") is not None and not fiche["budgetMin"] <= _parse_float(f["budgetMax"]):
        return False
    return True


def montant(f: dict) -> str:
    mx, tot = f.get("budgetMax"), f.get("budgetTotal")
    if mx:
        return f"jusqu'à {int(mx):,} €".replace(",", " ")
    if tot:
        return f"enveloppe {int(tot):,} €".replace(",", " ")
    return "montant non précisé"


def _lignes_fiche(f: dict, url: str) -> list[str]:
    cloture = _date(f.get("deadline"))
    quand = f"clôture le {cloture.strftime('%d/%m/%Y')}" if cloture else "date de clôture non précisée"
    return [f"- {f.get('title', '')}", f"  {f.get('financeurName') or 'Financeur non précisé'} · {montant(f)} · {quand}",
            f"  {url}/aap/{f.get('id', '')}", ""]


# Adresse avec protocole ou www., en majuscules comme en minuscules, ou nom de domaine nu (« arnaque.fr/promo »,
# « bit.ly/x1 ») que les messageries rendent cliquable (relecture du 2026-11-25, constats 12 et 45). Le domaine nu n'est
# retiré que si sa dernière partie est une extension courante : « St.Joseph », « A.Lebrun » ou « UGECAM.IDF » restent
# entiers, un sigle à points (« C.H.U. ») ou un nombre n'est pas visé ; une extension absente de la liste passe (choix
# assumé contre les mots perdus). Le domaine part du début d'une suite de lettres, chiffres, points et tirets : une
# seule tentative par suite garde un temps proportionnel à la longueur du texte (une tentative à chaque point ou tiret
# prenait un temps qui croissait comme le carré de la longueur)
_EXTENSIONS = ("fr", "com", "org", "net", "eu", "info", "io", "ly", "co", "be", "ch", "lu", "ca", "uk", "us", "biz", "me",
               "app", "site", "online", "xyz", "top", "shop", "store", "live", "link", "click", "dev", "tv", "cc", "ws",
               "gl", "gd", "to", "ru", "cn", "tk", "re")
_LIEN = re.compile(r"(?:https?://|www\.)\S*|(?<![\w.-])\.*(?:[\w-]+\.+)+(?:" + "|".join(_EXTENSIONS) + r")\b(?:/\S*)?",
                   re.IGNORECASE)
# Caractères du nom lus au plus, avant toute expression : 80 sont affichés, la marque « [lien retiré] » remplaçant un
# lien plus long laisse de la place au reste du nom
_LU = 200


def _nom_sur(nom) -> str:
    """Nom de recherche affiché dans le courriel : liens retirés, 80 caractères au plus (le nom est saisi par le compte
    et part depuis la boîte officielle ; défense en profondeur, relecture du 2026-11-16)."""
    propre = _LIEN.sub("[lien retiré]", str(nom or "")[:_LU]).strip()
    if len(propre) > 80:
        # Seconde passe sur la coupe : « arnaque.fraude », gardé entier, ne doit pas finir en « arnaque.fr… » cliquable
        return _LIEN.sub("[lien retiré]", propre[:79])[:79] + "…"
    return propre or "Recherche sans nom"


def sections_recherches(recherches: list[dict], fiches: list[dict], depuis: datetime) -> list[dict]:
    """Une section par recherche dont l'alerte est active : fiches visibles publiées depuis `depuis` qui passent ses
    filtres, clôture la plus proche d'abord (fonction pure, alertes-recherches-sauvegardees)."""
    nouvelles = _nouvelles_visibles(fiches, depuis)
    sections = []
    for r in recherches:
        if not r.get("alertEnabled"):
            continue
        # Une recherche sans adresse ne filtrerait rien : aucune section « toute la France » sous son nom
        params = r.get("params") or ""
        if not params:
            continue
        filtres = filtres_depuis_params(params)
        retenues = _par_cloture([f for f in nouvelles if correspond(f, filtres)])
        sections.append({"nom": _nom_sur(r.get("name")), "params": params, "fiches": retenues})
    return sections


def courriel_candidat(profil: dict, fiches: list[dict], url: str, maximum: int = 10,
                      sections: list[dict] | None = None) -> tuple[str, str]:
    """(sujet, texte) du courriel hebdomadaire d'un candidat ; les fiches sont déjà filtrées et triées ; une section par
    recherche sauvegardée dont l'alerte est active (`sections_recherches`)."""
    sections = sections or []
    # Nom saisi par le compte : liens retirés et longueur bornée avant d'entrer dans le sujet (plan niveau A, lot 1)
    nom = _nom_sur(profil.get("structureName")) if profil.get("structureName") else "votre structure"
    n = len(fiches)
    total = len({f.get("id") for f in fiches} | {f.get("id") for s in sections for f in s["fiches"]})
    sujet = (f"AAP Santé : {total} nouveaux appels à projets pour {nom}" if total > 1
             else f"AAP Santé : 1 nouvel appel à projets pour {nom}" if total == 1
             else f"AAP Santé : aucun nouvel appel cette semaine pour {nom}")
    lignes = ["Bonjour,", "", f"Voici les appels à projets publiés cette semaine qui concernent {nom} :" if n else "Aucun nouvel appel à projets ne concerne votre structure cette semaine.", ""]
    for f in fiches[:maximum]:
        lignes += _lignes_fiche(f, url)
    if n > maximum:
        lignes.append(f"... et {n - maximum} autre{'s' if n - maximum > 1 else ''} : {url}/aap/search")
        lignes.append("")
    lignes += [f"Tous les appels de votre région : {url}/aap/search", ""]
    for s in sections:
        k = len(s["fiches"])
        compte = (f"{k} nouveaux appels" if k > 1 else "1 nouvel appel" if k == 1 else "aucun nouvel appel cette semaine")
        lignes += [f"Votre recherche « {s['nom']} » : {compte}", ""]
        for f in s["fiches"][:5]:
            lignes += _lignes_fiche(f, url)
        # Paramètres saisis par le compte : relus puis réencodés, aucun espace ni saut de ligne ne sort du lien (constat 12)
        lignes += [f"  Voir la recherche : {url}/aap/search?{urlencode(parse_qs(s['params']), doseq=True)}", ""]
    if sections:
        lignes += [f"Pour arrêter l'alerte d'une recherche : Recherches sauvegardées, {url}/recherches-sauvegardees.", ""]
    # Moyen réel de s'opposer à l'envoi (corrections-chaine-du-lundi 1.8, 2026-11-22) : aucun écran ne règle encore les
    # courriels ; la réponse arrive dans la boîte d'envoi, Monsieur DUCOUT passe alors notificationPreferences.email à faux
    lignes += ["Pour ne plus recevoir ces courriels : répondez à ce message en écrivant « Désabonnement ».", "", "AAP Santé."]
    return sujet, "\n".join(lignes)


# ---------------------------------------------------------------- lecture de la base

def _firestore():
    import firebase_admin
    from firebase_admin import credentials, firestore
    if not firebase_admin._apps:
        firebase_admin.initialize_app(credentials.Certificate(str(CLE_COMPTE)))
    return firestore.client()


def lire_fiches(db) -> list[dict]:
    return [{"id": d.id, **d.to_dict()} for d in db.collection("aap").stream()]


def etat_base(fiches: list[dict], depuis: datetime) -> dict:
    nouvelles = [f for f in fiches if (_date(f.get("createdAt")) or datetime.min.replace(tzinfo=timezone.utc)) >= depuis]
    return {"nouvelles": len(nouvelles),
            "nouvelles_validees": sum(1 for f in nouvelles if (f.get("validation") or {}).get("statut") == "validee"),
            "a_controler": sum(1 for f in fiches if f.get("status") != "archived" and (f.get("validation") or {}).get("statut") in ("proposee", "a_corriger")),
            "publiees": sum(1 for f in fiches if visible(f))}


def adresse_de_connexion(uid: str) -> tuple[str, bool]:
    """(adresse, vérifiée) du compte de connexion Firebase : la seule adresse que le compte ne peut pas réécrire."""
    from firebase_admin import auth
    u = auth.get_user(uid)
    return u.email or "", bool(u.email_verified)


def lire_candidats(db, connexion=adresse_de_connexion) -> list[tuple[dict, dict, list[dict]]]:
    """(compte, profil, recherches sauvegardées) des candidats au profil complet qui acceptent les courriels.

    Destinataire = adresse de connexion Firebase, et seulement si elle est vérifiée (plan niveau A, lot 1, 2026-11-24) :
    users.email est écrit par le compte lui-même, et le courriel du lundi servait de relais d'envoi vers l'adresse de son
    choix. Les comptes Google sont vérifiés d'office ; un compte par mot de passe l'est par le lien reçu à l'inscription.

    Jamais à un compte suspendu (note du 2026-11-29, point 11, choix D12) : registre suspensions/{uid} et
    suspensions/email:<adresse en minuscules>, mêmes chemins que estSuspendu (firestore.rules). Le registre est lu une
    fois pour tous les candidats (une lecture par fiche, deux par compte suspendu, une au moins s'il est vide) plutôt que
    deux lectures par candidat. L'identifiant écarte le compte avant même la lecture de son adresse de connexion ;
    l'adresse, juste après elle ; le profil et les recherches d'un compte suspendu ne sont jamais lus."""
    suspensions = {s.id for s in db.collection("suspensions").stream()}
    resultat = []
    for u in db.collection("users").where("userType", "==", "porteur").stream():
        compte = u.to_dict()
        if not compte.get("profileComplete"):
            continue
        if u.id in suspensions:
            print(f"candidat {u.id} : compte suspendu, pas de courriel")
            continue
        try:
            adresse, verifiee = connexion(u.id)
        except Exception as e:  # noqa: BLE001 - compte de connexion absent ou illisible : pas de courriel, trace au journal
            print(f"candidat {u.id} : adresse de connexion illisible ({type(e).__name__}), pas de courriel")
            continue
        if not adresse or not verifiee:
            continue
        if f"email:{adresse.lower()}" in suspensions:
            print(f"candidat {u.id} : compte suspendu, pas de courriel")
            continue
        compte["email"] = adresse
        if (compte.get("notificationPreferences") or {}).get("email") is False:
            continue
        p = db.collection("porteurProfiles").document(u.id).get()
        if p.exists:
            recherches = [r.to_dict() for r in db.collection("savedSearches").where("userId", "==", u.id).stream()]
            resultat.append((compte, p.to_dict(), recherches))
    return resultat


def envoyer_aux_candidats(candidats, fiches: list[dict], depuis: datetime, url: str, dry_run: bool,
                          envoyer_vides: bool = True) -> list[str]:
    """Courriel de chaque candidat ; une erreur sur l'un est notée et n'arrête pas l'envoi aux suivants. Avec
    `envoyer_vides` faux (relance de la veille dans la journée), un candidat sans aucun appel nouveau ne reçoit rien."""
    lignes = []
    for compte, profil, recherches in candidats:
        # Adresse masquée dans les lignes du journal (logs/veille.log, gardé sans limite ; relecture critique du
        # 2026-12-01, securite 12), message d'erreur compris
        adresse = compte.get("email") or ""
        masquee = courriel.masquer(adresse)
        try:
            retenues = fiches_nouvelles_pour(profil, fiches, depuis)
            sections = sections_recherches(recherches, fiches, depuis)
            if not envoyer_vides and not retenues and not any(s["fiches"] for s in sections):
                lignes.append(f"candidat {masquee} : aucun appel nouveau depuis l'envoi du jour, pas de courriel vide")
                continue
            sujet, texte = courriel_candidat(profil, retenues, url, sections=sections)
            lignes.append(f"candidat {masquee} : {len(retenues)} appel(s), {len(sections)} recherche(s) en alerte ; "
                          + courriel.envoyer(compte["email"], sujet, texte, dry_run))
        except Exception as e:  # noqa: BLE001 - une donnée imprévue ne doit priver personne d'autre de son courriel
            erreur = str(e).replace(adresse, masquee) if adresse else str(e)
            lignes.append(f"candidat {masquee} : ÉCHEC {type(e).__name__} {erreur}")
    return lignes


def debut_fenetre(dernier: datetime | None, maintenant: datetime, jours: int) -> datetime:
    """Début de la fenêtre des appels nouveaux : le dernier envoi réussi, sinon sept jours (fonction pure). Une date à
    venir (horloge déréglée, fichier modifié) est ignorée."""
    return dernier if dernier is not None and dernier <= maintenant else maintenant - timedelta(days=jours)


def lire_dernier_envoi(chemin: Path) -> datetime | None:
    """Date du dernier envoi réussi ; une date écrite sans fuseau est lue en UTC (sinon la comparaison échouait)."""
    try:
        quand = datetime.fromisoformat(chemin.read_text(encoding="utf-8").strip())
    except (OSError, ValueError):
        return None
    return quand if quand.tzinfo else quand.replace(tzinfo=timezone.utc)


def envoi_reussi(lignes: list[str]) -> bool:
    """Au moins un courriel réellement parti (« envoyé à … »), et non seulement écrit dans logs/courriels ou en échec :
    la fenêtre n'avance qu'à cette condition (relecture adverse du 2026-11-22, fonction pure)."""
    return any("envoyé à " in ligne and "non envoyé" not in ligne for ligne in lignes)


def noter_envoi(chemin: Path, quand: datetime) -> None:
    chemin.parent.mkdir(parents=True, exist_ok=True)
    chemin.write_text(quand.isoformat(), encoding="utf-8")


def envoyer_admin(config: dict | None, sujet: str, texte: str, dry_run: bool) -> str:
    """Bilan de l'administrateur, sans jamais lever d'erreur : un échec ne doit pas priver les candidats de leur courriel
    (corrections-chaine-du-lundi 1.4). Boîte configurée sans COURRIEL_ADMIN : rien n'est envoyé à une adresse fictive."""
    if config is not None and not config.get("admin"):
        return "non envoyé : COURRIEL_ADMIN non renseigné dans scraping/.env"
    try:
        return courriel.envoyer((config or {}).get("admin") or "admin (COURRIEL_ADMIN non renseigné)", sujet, texte, dry_run)
    except Exception as e:  # noqa: BLE001 - noté au journal, puis passage aux candidats
        return f"ÉCHEC {type(e).__name__} {e}"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--admin", action="store_true")
    parser.add_argument("--candidats", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--jours", type=int, default=7)
    # Adresse du site en ligne par défaut (2026-11-18) : les courriels partent à de vraies personnes, et l'ancienne valeur
    # http://localhost:3000 donnait des liens qui ne marchent que sur le PC de Monsieur DUCOUT
    parser.add_argument("--url", default="https://aapi-11bc3.web.app", help="adresse de l'application dans les liens")
    args = parser.parse_args()
    if not (args.admin or args.candidats):
        parser.print_help()
        return 0
    maintenant = datetime.now(timezone.utc)
    depuis = debut_fenetre(lire_dernier_envoi(DERNIER_ENVOI), maintenant, args.jours)
    if args.candidats:  # fenêtre du courriel des candidats ; le bilan de l'administrateur a la sienne (sept jours)
        print(f"Appels nouveaux depuis le {depuis:%d/%m/%Y %H:%M} (UTC)")
    db = _firestore()
    fiches = lire_fiches(db)
    if args.admin:
        veille = resume_veille(VEILLE_MD.read_text(encoding="utf-8")) if VEILLE_MD.exists() else resume_veille("")
        # Fenêtre propre au bilan, « depuis sept jours » comme son libellé : veille.cmd lance --candidats avant --admin,
        # qui partait donc de l'envoi du matin même et annonçait 0 fiche nouvelle (relecture du 2026-11-25, constat 15)
        sujet, texte = courriel_admin(veille, etat_base(fiches, maintenant - timedelta(days=args.jours)), args.url)
        print("admin :", envoyer_admin(courriel.charger_config(), sujet, texte, args.dry_run))
    if args.candidats:
        # Fenêtre de moins d'un jour = relance de la veille après un envoi réussi le jour même : le courriel « aucun
        # nouvel appel » est déjà parti, il n'est pas renvoyé ; un appel publié entre-temps l'est (constat 18)
        lignes = envoyer_aux_candidats(lire_candidats(db), fiches, depuis, args.url, args.dry_run,
                                       envoyer_vides=maintenant - depuis >= timedelta(days=1))
        for ligne in lignes:
            print(ligne)
        if not args.dry_run and envoi_reussi(lignes):
            noter_envoi(DERNIER_ENVOI, maintenant)
        elif not args.dry_run:
            print(f"Aucun courriel parti : la fenêtre reste ouverte depuis le {depuis:%d/%m/%Y %H:%M} (UTC)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
