"""Ce que la chaîne d'extraction demande au modèle et ce qu'elle contrôle dans sa réponse : consignes et schémas JSON
(question fermée « est-ce un appel ? », fiche, champ), indice du financeur, appel du modèle local Ollama, contrôle
des formats et validation de la fiche par le schéma du projet.

Extrait d'echantillon.py le 2026-11-29 (troisième passe du niveau A, point 15), sans changement de
comportement : echantillon.py importe et réexporte ces noms, toujours lisibles par echantillon.<nom>.
"""
from __future__ import annotations

import json
import re
import urllib.request
from datetime import date as _date

from schema import AapNormalized

OLLAMA_URL = "http://localhost:11434/api/chat"
DATE_ISO = re.compile(r"^\d{4}-\d{2}-\d{2}$")
FINANCEURS_VIDES = {"", "non spécifié", "non specifie", "non spécifiée", "pas de mention", "inconnu", "n/a", "null"}

# Question fermée posée avant toute extraction : même forme que la qualification (où le modèle local
# a eu 83 % d'accord), pour qu'il ne fabrique plus une fiche à partir d'une page sans rapport.
SCHEMA_EST_AAP = {
    "type": "object",
    "properties": {"est_aap": {"type": "boolean"}, "raison": {"type": "string"}},
    "required": ["est_aap", "raison"],
}
CONSIGNE_EST_AAP = (
    "Tu lis le texte d'une page web d'un organisme français. Réponds en JSON. est_aap : true si la page "
    "est la fiche d'UN appel à projets, appel à candidatures, appel à manifestation d'intérêt, bourse ou "
    "prix auquel on peut candidater, avec son objet et ses conditions ou son calendrier ; false si c'est "
    "une liste de plusieurs appels, un calendrier, une page de résultats de recherche, une page "
    "d'information, de présentation, de tarifs, un communiqué, un article ou un formulaire sans appel ; "
    "false aussi pour un marché public (consultation, MAPA, remise des plis, règlement de consultation, offre "
    "d'occupation ou d'activité commerciale dans un local) et pour un écran anti-robot ou « accès refusé » qui "
    "cache le contenu. raison : une phrase en français."
)

# Question fermée du champ (changement filtre-champ-sante, instruction 26 du rapport de critique). Définition décidée
# par Monsieur DUCOUT le 2026-10-14 : santé et médico-social des établissements, y compris numérique, cybersécurité
# et rénovation des hôpitaux et cliniques ; pas de volet social (ni insertion par l'emploi, ni jeunesse, ni logement).
# Même texte pour le modèle local (schéma JSON) et pour le moteur api (outil forcé de extractor.py).
CHAMPS = ("sante", "medico-social", "hors-champ", "incertain")
CONSIGNE_CHAMP = (
    "Tu lis le texte d'une page web d'un organisme français qui décrit un appel à projets, un appel à candidatures, "
    "une bourse ou un prix. Réponds en JSON. champ : « sante » si l'objet de l'appel est la santé (soins, prévention, "
    "santé publique, santé mentale, addictions, recherche en santé, e-santé) ou si le bénéficiaire est un établissement "
    "de santé, hôpital ou clinique, quel que soit l'objet (numérique, cybersécurité comme CaRE, ANS ou ANSSI, logiciels, "
    "audits, rénovation, investissement immobilier, équipements, qualité, attractivité et formation des professionnels "
    "de santé) ; « medico-social » si l'objet est le handicap, l'autonomie ou le grand âge, ou si le bénéficiaire est "
    "un établissement ou service médico-social (EHPAD, SSIAD, IME, ESAT, services à domicile), quel que soit l'objet ; "
    "« hors-champ » pour le social sans dimension sanitaire (insertion par l'emploi, jeunesse, logement, pauvreté, "
    "parentalité, protection de l'enfance hors établissement médico-social), l'agriculture, l'économie, le tourisme, "
    "le patrimoine, la culture, le sport, l'environnement, l'énergie, le numérique hors établissements de santé, la "
    "recherche hors santé, l'éducation et tout le reste ; par exemple hors champ : la défense des forêts contre "
    "l'incendie, les grands fonds marins, la décarbonation de l'industrie, un appel LEADER ou de centre-bourg, "
    "l'enseignement supérieur et les compétences en général, les arts visuels, l'innovation ou l'industrialisation "
    "tous secteurs (France 2030, Bpifrance) sans objet de santé ; un appel mixte (culture et santé, sport sur "
    "ordonnance) est dans le champ seulement si un établissement de santé ou médico-social en est bénéficiaire ou si "
    "la santé en est l'objet ; « incertain » si le texte ne permet pas de trancher. raison : une phrase en français."
)
SCHEMA_CHAMP = {
    "type": "object",
    "properties": {"champ": {"type": "string", "enum": list(CHAMPS)}, "raison": {"type": "string"}},
    "required": ["champ", "raison"],
}


def metadonnees_champ(reponse: dict | None, modele: str, maintenant: str, origine: str = "page") -> dict:
    """Ce que la chaîne écrit dans scrape_metadata après la question du champ (mêmes clés que champ.py --classer),
    pour qu'une fiche produite avec la consigne 4 n'ait plus besoin du classement rétroactif."""
    champ, raison = normaliser_champ(reponse)
    return {"champ": champ, "champ_raison": raison, "champ_modele": modele, "champ_le": maintenant, "champ_source": origine}


def normaliser_champ(reponse: dict | None) -> tuple[str, str]:
    """(champ, raison) ; toute valeur inattendue devient « incertain » : le modèle ne décide jamais plus que prévu."""
    brut = str((reponse or {}).get("champ") or "").strip().lower().replace("_", "-").replace(" ", "-")
    brut = brut.replace("é", "e")
    champ = {"sante": "sante", "medico-social": "medico-social", "hors-champ": "hors-champ", "horschamp": "hors-champ",
             "incertain": "incertain"}.get(brut, "incertain")
    return champ, str((reponse or {}).get("raison") or "").strip()


# Même structure que l'outil Claude de extractor.py, exprimée en schéma JSON pour Ollama.
SCHEMA_FICHE = {
    "type": "object",
    "properties": {
        "titre": {"type": "string"},
        "financeur": {"type": "string"},
        "description": {"type": "string"},
        "date_ouverture": {"type": ["string", "null"]},
        "date_cloture": {"type": ["string", "null"]},
        "montant_min": {"type": ["integer", "null"]},
        "montant_max": {"type": ["integer", "null"]},
        "enveloppe_globale": {"type": ["string", "null"]},
        "eligibilite": {"type": "array", "items": {"type": "string"}},
        "pieces_attendues": {"type": "array", "items": {"type": "string"}},
        "territoire": {"type": ["string", "null"]},
        "categories_etablissement": {"type": "array", "items": {"type": "string"}},
    },
    "required": ["titre", "financeur", "description", "date_ouverture", "date_cloture",
                 "montant_min", "montant_max", "enveloppe_globale", "eligibilite",
                 "pieces_attendues", "territoire", "categories_etablissement"],
}

# Numero de version de la consigne d'extraction : a incrementer a chaque modification de CONSIGNE ou de
# CONSIGNE_EST_AAP, pour savoir avec quelle consigne une fiche a ete produite (audit du 2026-10-14, M1).
VERSION_CONSIGNE = 5  # 1 : premier tour ; 2 : question fermee et controle des formats ; 3 : inchangee, numerotee ;
# 4 : question du champ posee dans la chaine apres l'extraction (filtre-champ-sante, tache 5.1, 2026-10-19) : la fiche
# porte champ, champ_raison, champ_modele, champ_le, champ_source des sa production. Un echec de cette question ne perd
# pas la fiche : champ « incertain », raison « echec : ... », champ.py --classer la reprendra.
# 5 : marches publics et ecrans anti-robot refuses, exemples hors champ de Monsieur DUCOUT, financeur reel d'un relais
# (selection-des-appels, 2026-11-26).

CONSIGNE = (
    "Tu extrais les informations d'un appel à projets français du secteur santé ou médico-social "
    "à partir du texte d'une page web. Réponds uniquement par le JSON demandé. Dates au format "
    "AAAA-MM-JJ, null si absentes. Montants en euros entiers, null si absents. La description "
    "reprend le contenu utile en français sans le résumer à une phrase. financeur : l'organisme qui finance "
    "l'appel ; un pôle de compétitivité, un gérontopôle ou un site qui relaie l'appel d'un autre organisme est un "
    "relais, jamais le financeur (pour un appel France 2030 relayé, écrire « France 2030 » et l'opérateur s'il est "
    "nommé). categories_etablissement "
    "parmi : ehpad, hopital, clinique, ssr, psychiatrie, handicap, domicile, association, autre."
)


def valider_fiche(brut: dict, url: str, financeur_defaut: str) -> AapNormalized:
    """Complète les champs obligatoires puis valide avec le schéma du projet (lève une erreur sinon)."""
    donnees = dict(brut)
    donnees["url_source"] = url
    if not donnees.get("financeur"):
        donnees["financeur"] = financeur_defaut
    return AapNormalized(**donnees)


def _date_valide(valeur: str) -> bool:
    try:
        _date.fromisoformat(valeur)
        return True
    except ValueError:
        return False


def ecarts_format(brut: dict) -> list[str]:
    """Écarts de format d'une fiche brute, en français, pour les renvoyer au modèle."""
    ecarts = []
    for champ in ("date_ouverture", "date_cloture"):
        v = brut.get(champ)
        if v is not None and not (isinstance(v, str) and DATE_ISO.match(v) and _date_valide(v)):
            ecarts.append(f"{champ} doit être au format AAAA-MM-JJ ou null (reçu : {v!r})")
    for champ in ("montant_min", "montant_max"):
        v = brut.get(champ)
        if v is not None and (isinstance(v, bool) or not isinstance(v, int)):
            ecarts.append(f"{champ} doit être un entier en euros ou null (reçu : {v!r})")
    v = brut.get("enveloppe_globale")
    if v is not None and not (isinstance(v, str) and re.search(r"\d", v)):
        ecarts.append(f"enveloppe_globale doit contenir un montant chiffré ou être null (reçu : {v!r})")
    financeur = (brut.get("financeur") or "").strip()
    if financeur.lower() in FINANCEURS_VIDES:
        ecarts.append(f"financeur doit être le nom de l'organisme qui lance l'appel, tel qu'écrit dans le texte (reçu : {financeur!r})")
    return ecarts


def neutraliser(brut: dict, ecarts: list[str]) -> dict:
    """Met à null les champs encore en écart : une valeur absente vaut mieux qu'une valeur fausse."""
    corrige = dict(brut)
    for ecart in ecarts:
        champ = ecart.split(" ", 1)[0]
        corrige[champ] = "" if champ == "financeur" else None  # financeur vide -> nom de la rubrique (valider_fiche)
    return corrige


def indice_financeur(rubrique: dict) -> str:
    """Financeur probable donné au modèle : le nom de la source, sauf pour un relais du registre, qui publie les appels
    d'autres organismes (Medicen, Biotech Santé Bretagne, gérontopôles) et ne doit pas être pris pour le financeur."""
    nom = rubrique.get("nom") or ""
    if not rubrique.get("relais"):
        return nom
    return f"{nom} est un relais : il publie les appels d'autres organismes ; indiquer l'organisme qui finance, jamais le relais"


def appeler_ollama(modele: str, messages: list[dict], schema: dict) -> dict:
    corps = {"model": modele, "stream": False, "format": schema, "options": {"temperature": 0, "num_ctx": 16384},
             "messages": messages}
    requete = urllib.request.Request(OLLAMA_URL, data=json.dumps(corps).encode("utf-8"),
                                     headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(requete, timeout=600) as reponse:
        return json.loads(json.loads(reponse.read())["message"]["content"])
