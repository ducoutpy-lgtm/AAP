"""Connecteur du portail appelsprojetsrecherche.fr (changement connecteur-appelsprojetsrecherche, 2026-10-21).

Pourquoi : le portail commun des agences de recherche (ANR, Inserm, ANRS, Anses, INCa, ADEME et vingt autres)
liste 125 appels, dont une vingtaine en santé ; sa page charge la liste par script et la découverte n'y voit rien.
Le bouton « Exporter la recherche » donne un CSV complet (partenaire, titre, description, dates, lien) : une seule
requête, sans navigateur ni modèle, des dates structurées, aucune fabrication possible.

Usage :
  python portail_recherche.py            # écrit results/appelsprojetsrecherche.json
  python portail_recherche.py --fichier export.csv   # depuis un export déjà téléchargé (essai sans réseau)

Ce script ne fait aucun appel au modèle. Lancé chaque lundi par veille.cmd, il ne fait que réécrire le fichier : le
classement du champ (champ.py), le contrôle (verification.py), la qualification (qualifier_fiches.py) et l'import
(import_to_firestore.py --source appelsprojetsrecherche --a-valider) de ses fiches attendent une séance, lancés à la
main ; veille_payante.py ne traite que results/extraction_veille_locale.json (note du 2026-11-29, constat 9). Les
résultats du modèle sont repris du fichier précédent pour les fiches dont le texte n'a pas changé
(conserver_enrichissements, 2026-11-29).
"""
from __future__ import annotations

import argparse
import csv
import io
import sys
from datetime import date, datetime, timezone
from pathlib import Path

import httpx
from fichiers_resultats import _charger_liste, _ecrire_json
from schema import AapNormalized
from utils import DEFAULT_HTTP_HEADERS, ensure_utf8_stdout

ICI = Path(__file__).resolve().parent
EXPORT = "https://www.appelsprojetsrecherche.fr/export-csv"
SORTIE = ICI / "results" / "appelsprojetsrecherche.json"
SOURCE_ID = "appelsprojetsrecherche-fr"  # identifiant de la source au registre (scraping/sources/registre.json)
COLONNES = {"partenaire": "Partenaire", "titre": "Titre", "description": "Description", "publication": "Date de publication",
            "ouverture": "Date d'ouverture", "cloture": "Date de clôture", "lien": "Lien de l'appel à projets",
            "maj": "Date de mise à jour sur le portail"}
# Résultats du modèle (champ.py, verification.py, qualifier_fiches.py), repris d'une lecture à l'autre (point 4 de la
# note du 2026-11-29, choix D11) : sans eux, chaque lundi remettait les fiches à classer, contrôler et qualifier
ENRICHISSEMENTS = ("champ", "champ_raison", "champ_modele", "champ_le", "champ_source", "verification", "qualification")
# Texte que ces trois outils lisent pour une fiche du portail (champ.texte_pour_classement, origine « fiche ») ; les
# listes d'éligibilité et d'établissements y entrent aussi, toujours vides ici
TEXTE_LU = ("titre", "financeur", "description")


def date_iso(texte: str | None) -> str | None:
    """« 21/10/2026 11:00 » -> « 2026-10-21» ; vide ou illisible -> None (fonction pure)."""
    t = (texte or "").strip()
    if not t:
        return None
    try:
        return datetime.strptime(t[:10], "%d/%m/%Y").date().isoformat()
    except ValueError:
        return None


def _valeur(ligne: dict, cle: str) -> str:
    # Le portail met un marqueur d'ordre des octets (BOM) devant la première colonne et parfois devant la première
    # valeur : on le retire partout pour retrouver les colonnes et des textes propres.
    for k, v in ligne.items():
        if (k or "").replace("﻿", "").strip() == COLONNES[cle]:
            return (v or "").replace("﻿", "").strip()
    return ""


def fiche_depuis_ligne(ligne: dict, maintenant: str) -> dict | None:
    """Une ligne du CSV -> fiche AapNormalized (dict), ou None si le titre ou le lien manque (fonction pure)."""
    titre, lien = _valeur(ligne, "titre"), _valeur(ligne, "lien")
    if not titre or not lien.startswith("http"):
        return None
    fiche = AapNormalized(
        titre=titre,
        financeur=_valeur(ligne, "partenaire") or "Portail appelsprojetsrecherche.fr",
        description=_valeur(ligne, "description"),
        url_source=lien,
        date_ouverture=date_iso(_valeur(ligne, "ouverture")),
        date_cloture=date_iso(_valeur(ligne, "cloture")),
        scrape_metadata={
            "source": SOURCE_ID, "moteur": "csv", "modele": "", "scraped_at": maintenant, "collecte_le": maintenant,
            "produite_le": maintenant, "vue_rubrique_le": maintenant, "partenaire": _valeur(ligne, "partenaire"),
            "publie_le": date_iso(_valeur(ligne, "publication")), "mis_a_jour_le": date_iso(_valeur(ligne, "maj")),
        },
    )
    return fiche.model_dump()


def lignes_du_csv(texte: str) -> list[dict]:
    return list(csv.DictReader(io.StringIO(texte.replace("﻿", "", 1)), delimiter=";"))


def resume(fiches: list[dict], aujourdhui: date) -> dict:
    """Compteurs pour le terminal : fiches, ouvertes (clôture future ou absente), par partenaire (fonction pure)."""
    ouvertes = [f for f in fiches if not f.get("date_cloture") or f["date_cloture"] >= aujourdhui.isoformat()]
    par_partenaire: dict[str, int] = {}
    for f in fiches:
        par_partenaire[f["financeur"]] = par_partenaire.get(f["financeur"], 0) + 1
    return {"fiches": len(fiches), "ouvertes": len(ouvertes), "par_partenaire": dict(sorted(par_partenaire.items(), key=lambda x: -x[1]))}


def conserver_enrichissements(nouvelles: list[dict], anciennes: list[dict]) -> list[dict]:
    """Reprend le champ, le contrôle et la qualification des fiches du fichier précédent, par adresse de l'appel, comme
    funding_tenders.py : le connecteur réécrit son fichier à chaque veille (fonction pure). Une fiche dont le texte lu
    par le modèle a changé n'en reprend aucun et repasse par la chaîne : le portail réutilise parfois une adresse pour
    un autre appel (1-anr-2010, novembre 2026) ou remplace une pré-annonce par le texte de l'appel."""
    par_adresse = {a.get("url_source"): a for a in anciennes}
    for f in nouvelles:
        ancienne = par_adresse.get(f["url_source"])
        if not ancienne or any(ancienne.get(k) != f.get(k) for k in TEXTE_LU):
            continue
        meta = ancienne.get("scrape_metadata") or {}
        f["scrape_metadata"].update({k: meta[k] for k in ENRICHISSEMENTS if k in meta})
    return nouvelles


def telecharger() -> str:
    with httpx.Client(follow_redirects=True, timeout=60, headers=DEFAULT_HTTP_HEADERS) as client:
        reponse = client.get(EXPORT)
    reponse.raise_for_status()
    if "csv" not in reponse.headers.get("content-type", ""):
        raise RuntimeError(f"réponse inattendue du portail : {reponse.headers.get('content-type')}")
    return reponse.text


def main() -> int:
    ensure_utf8_stdout()
    parser = argparse.ArgumentParser(description="Portail appelsprojetsrecherche.fr -> results/appelsprojetsrecherche.json")
    parser.add_argument("--fichier", help="export CSV déjà téléchargé (sinon téléchargement)")
    args = parser.parse_args()
    try:
        texte = Path(args.fichier).read_text(encoding="utf-8") if args.fichier else telecharger()
    except (httpx.HTTPError, RuntimeError, OSError) as err:
        print(f"Export du portail indisponible, fichier de résultats inchangé : {err}")
        return 1
    maintenant = datetime.now(timezone.utc).isoformat()
    lignes = lignes_du_csv(texte)
    fiches = [f for f in (fiche_depuis_ligne(l, maintenant) for l in lignes) if f]
    fiches = conserver_enrichissements(fiches, _charger_liste(SORTIE))
    r = resume(fiches, date.today())
    SORTIE.parent.mkdir(exist_ok=True)
    _ecrire_json(SORTIE, fiches)  # fichier temporaire puis remplacement : une coupure laisse l'ancien intact
    reprises = sum(1 for f in fiches if f["scrape_metadata"].get("champ"))
    print(f"{len(lignes)} lignes lues, {r['fiches']} fiches écrites ({len(lignes) - r['fiches']} ignorées), "
          f"{r['ouvertes']} encore ouvertes, {reprises} avec leur champ repris -> {SORTIE.relative_to(ICI)}")
    print("Par partenaire : " + ", ".join(f"{k} {v}" for k, v in list(r["par_partenaire"].items())[:12]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
