"""Contrôle automatique des fiches produites contre les fiches de référence de l'échantillon (titre, financeur, date
de clôture, montant), seuil fixé par Monsieur DUCOUT le 2026-10-13 et rapport ECHANTILLON.md.

Extrait d'echantillon.py le 2026-11-29 (troisième passe du niveau A, point 15), sans changement de
comportement : echantillon.py importe et réexporte ces noms, toujours lisibles par echantillon.<nom>.
"""
from __future__ import annotations

import re
import unicodedata

from consignes_extraction import DATE_ISO

# Seuil fixé par Monsieur DUCOUT le 2026-10-13 pour retenir un modèle local (sur 24 fiches de référence
# et 21 pages hors sujet).
SEUIL_JUSTES = 20
SEUIL_FABRIQUEES = 2

CHAMPS_CONTROLES = ("titre", "financeur", "date_cloture", "montant")
MOTS_VIDES = {"de", "du", "des", "la", "le", "les", "et", "en", "pour", "the", "d", "l", "une", "un"}


def fiche_juste(controle: dict) -> bool:
    return all(controle.get(champ) is True for champ in CHAMPS_CONTROLES)


def normaliser_titre(texte: str | None) -> str:
    texte = unicodedata.normalize("NFKD", texte or "").encode("ascii", "ignore").decode().lower()
    return " ".join(re.sub(r"[^a-z0-9]+", " ", texte).split())


def _mots(texte: str | None) -> set[str]:
    return {m for m in normaliser_titre(texte).split() if m not in MOTS_VIDES}


def nombre_dans(texte: str | None) -> int | None:
    """Premier montant d'une chaîne ('10,5 millions d'euros' -> 10500000, '400 000 €' -> 400000)."""
    if not texte:
        return None
    m = re.search(r"(\d[\d  .]*(?:,\d+)?)\s*(millions?|M\s?(?:€|eur))?", str(texte), re.I)
    if not m:
        return None
    chiffre = m.group(1).replace(" ", "").replace(" ", "").replace(".", "").replace(",", ".")
    try:
        valeur = float(chiffre)
    except ValueError:
        return None
    return int(round(valeur * (1_000_000 if m.group(2) else 1)))


MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"]


def date_dans_texte(date_iso: str | None, texte: str) -> bool:
    """La date (AAAA-MM-JJ) figure-t-elle dans le texte, en chiffres ou en toutes lettres ('23 septembre 2024') ?"""
    if not date_iso or not DATE_ISO.match(date_iso) or not texte:
        return False
    annee, mois, jour = date_iso.split("-")
    t = normaliser_titre(texte)
    formes = (f"{int(jour)} {MOIS[int(mois) - 1]} {annee}", f"{jour} {MOIS[int(mois) - 1]} {annee}",
              f"{jour} {mois} {annee}", f"{int(jour)} {mois} {annee}", f"{annee} {mois} {jour}")
    return any(f in t for f in formes)


def comparer_fiche(produite: dict, reference: dict, texte_page: str = "") -> dict:
    """Les quatre champs contrôlés d'une fiche produite, comparés à la fiche de référence de même adresse.

    Le texte de la page, s'il est donné, départage les cas où la référence a reformulé le titre ou retenu
    une autre échéance que le modèle (appels à deux dates) : une valeur confirmée par la page est juste.
    """
    tp, tr = normaliser_titre(produite.get("titre")), normaliser_titre(reference.get("titre"))
    mp, mr = _mots(produite.get("financeur")), _mots(reference.get("financeur"))
    page = normaliser_titre(texte_page)
    mots_tp, mots_tr = set(tp.split()), set(tr.split())
    titre = bool(tp) and (tp == tr or tp in tr or tr in tp
                          or (mots_tp and mots_tr and 2 * len(mots_tp & mots_tr) >= len(mots_tp | mots_tr))
                          or (len(tp) >= 15 and tp in page))
    dp, dr = produite.get("date_cloture") or None, reference.get("date_cloture") or None
    return {
        "titre": titre,
        "financeur": bool(mp and mr) and 2 * len(mp & mr) >= min(len(mp), len(mr)),
        "date_cloture": dp == dr or (dp is not None and date_dans_texte(dp, texte_page)),
        # Les montants cités doivent être les mêmes, quel que soit le champ (une enveloppe de 400 000 euros
        # et un montant maximal de 400 000 euros disent la même chose).
        "montant": montants_cites(produite) == montants_cites(reference),
    }


def montants_cites(fiche: dict) -> set[int]:
    return {v for v in (fiche.get("montant_min"), fiche.get("montant_max"), nombre_dans(fiche.get("enveloppe_globale")))
            if v is not None}


def verdict_seuil(justes: int, fabriquees: int) -> str:
    return "seuil atteint" if justes >= SEUIL_JUSTES and fabriquees <= SEUIL_FABRIQUEES else "seuil non atteint"


def adresses_echantillon(reference: list[dict], non_aap: list[dict]) -> set[str]:
    """Les 45 adresses de l'échantillon : fiches de référence (24) et pages jugées hors sujet (21)."""
    return {f["url_source"] for f in reference} | {n["url"] for n in non_aap}


def rapport(sorties: dict[str, list[dict]], controle: dict, estimation: dict | None, non_aap: list[dict] | None = None,
            couts: dict[str, str] | None = None) -> str:
    hors_sujet = {n["url"] for n in non_aap or []}
    lignes = ["# Extraction sur échantillon : comparaison des moteurs", "",
              "Généré par `python scraping/echantillon.py --rapport`. Contrôle : pour chaque fiche, titre, "
              "financeur, date de clôture et montant comparés à la page d'origine (`results/controle_echantillon.json`), "
              "à la main pour `ollama` (premier tour) et `claude_code`, automatiquement contre les fiches de référence "
              "pour les modèles du second tour (`--controler`).", "",
              f"Seuil fixé par Monsieur DUCOUT (2026-10-13) pour retenir un modèle local : au moins {SEUIL_JUSTES} fiches "
              f"justes sur les 24 de référence et au plus {SEUIL_FABRIQUEES} fiches fabriquées sur les 21 pages hors sujet.", "",
              "## Récapitulatif par moteur", "",
              "| Moteur | Fiches produites | Fiches contrôlées | Fiches justes (4/4) | Fabriquées à tort | Temps total | Coût | Seuil |",
              "|---|---|---|---|---|---|---|---|"]
    for moteur, fiches in sorties.items():
        controlees = [controle[f["url_source"]][moteur] for f in fiches
                      if f["url_source"] in controle and moteur in controle[f["url_source"]]]
        justes = sum(fiche_juste(c) for c in controlees)
        fabriquees = sum(1 for f in fiches if f["url_source"] in hors_sujet)
        temps = sum(f.get("scrape_metadata", {}).get("duree_s", 0) for f in fiches)
        cout = (couts or {}).get(moteur, "0 euro")
        lignes.append(f"| {moteur} | {len(fiches)} | {len(controlees)} | {justes} | {fabriquees} | {temps:.0f} s | {cout} | "
                      f"{verdict_seuil(justes, fabriquees)} |")
    if estimation:
        lignes.append(f"| api_anthropic (estimation, aucun appel) | {estimation['nb_fiches']} | - | - | - | - | "
                      f"{estimation['euros']} euros ({estimation['euros_global']} euros pour {estimation['total_liens']} liens) | - |")
    if non_aap:
        lignes += ["", f"Pages lues par la session et jugées hors sujet (liste, présentation, page sans rapport) : {len(non_aap)}. "
                   "Le moteur Ollama, lui, produit une fiche pour chaque page, y compris celles-là : voir la colonne « hors sujet » ci-dessous."]
    lignes += ["", "## Détail par fiche", "", "T = titre, F = financeur, D = date de clôture, M = montant ; "
               "oui / non / vide = non contrôlé.", ""]
    urls = sorted({f["url_source"] for fiches in sorties.values() for f in fiches})
    entetes = " | ".join(f"{m} T F D M" for m in sorties)
    lignes += [f"| Source | Fiche | Hors sujet | {entetes} |", "|---|---|---|" + "---|" * len(sorties)]
    for url in urls:
        source = next((f["scrape_metadata"].get("source", "") for fiches in sorties.values() for f in fiches if f["url_source"] == url), "")
        cases = []
        for moteur in sorties:
            c = controle.get(url, {}).get(moteur)
            cases.append(" ".join("oui" if c.get(ch) is True else "non" if c and ch in c else "-" for ch in CHAMPS_CONTROLES) if c else "non produite ou non contrôlée")
        lignes.append(f"| {source} | [page]({url}) | {'oui' if url in hors_sujet else ''} | " + " | ".join(cases) + " |")
    return "\n".join(lignes) + "\n"
