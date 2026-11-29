"""Textes des pages collectées : liens à lire, nettoyage, en-tête daté, lecture d'un texte enregistré, texte d'une
page ouverte dans le navigateur et filtre sans modèle avant l'extraction (pages bloquées, marchés publics).

Extrait d'echantillon.py le 2026-11-29 (troisième passe du niveau A, point 15), sans changement de
comportement : echantillon.py importe et réexporte ces noms, toujours lisibles par echantillon.<nom>.
"""
from __future__ import annotations

import hashlib
import re
import time
from pathlib import Path

import filtres_pages

# Textes collectés au plus par rubrique de l'échantillon (python echantillon.py --collecter)
FICHES_PAR_RUBRIQUE = 5
FICHIERS_IGNORES = (".pdf", ".zip", ".doc", ".docx", ".xls", ".xlsx")  # pas des pages web : hors périmètre
MAX_CARACTERES = 80_000  # même borne que extractor.py


def liens_a_lire(liens: list[dict], maximum: int = FICHES_PAR_RUBRIQUE) -> list[dict]:
    """Les liens les mieux notés d'abord, sans doublon d'adresse ni fichier à télécharger."""
    vus, retenus = set(), []
    for lien in sorted(liens, key=lambda l: -l.get("score", 0)):
        if lien["href"] in vus or lien["href"].split("?")[0].lower().endswith(FICHIERS_IGNORES):
            continue
        vus.add(lien["href"])
        retenus.append(lien)
        if len(retenus) == maximum:
            break
    return retenus


def nettoyer_texte(texte: str, maximum: int = MAX_CARACTERES) -> str:
    lignes = [l.strip() for l in texte.splitlines()]
    texte = "\n".join(lignes)
    texte = re.sub(r"\n{3,}", "\n\n", texte).strip()
    return texte[:maximum]


def nom_fiche(url: str) -> str:
    return hashlib.sha1(url.encode("utf-8")).hexdigest()[:10] + ".txt"


# Ligne d'en-tête datée des textes collectés (lot 2, instruction 10, changement fraicheur-dates-collecte, 2026-10-19) :
# première ligne « # collecte_le <date ISO> » ; les fichiers antérieurs commencent par l'adresse et restent lisibles.
EN_TETE_COLLECTE = "# collecte_le "


def en_tete_collecte(maintenant: str | None = None) -> str:
    return EN_TETE_COLLECTE + (maintenant or time.strftime("%Y-%m-%dT%H:%M:%S")) + "\n"


def lire_fiche(chemin: Path) -> tuple[str, str]:
    """Retourne (adresse d'origine, texte) ; l'adresse est la première ligne du fichier, après l'en-tête daté s'il existe."""
    contenu = chemin.read_text(encoding="utf-8")
    if contenu.startswith(EN_TETE_COLLECTE):
        contenu = contenu.partition("\n")[2]
    premiere, _, reste = contenu.partition("\n")
    return premiere.strip(), reste.strip()


def date_collecte(chemin: Path) -> str:
    """Date de collecte du texte (ISO) : l'en-tête daté, sinon la date de modification du fichier (les textes ne sont
    jamais réécrits, c'est donc la date réelle de la lecture de la page)."""
    with chemin.open(encoding="utf-8") as f:
        premiere = f.readline()
    if premiere.startswith(EN_TETE_COLLECTE):
        return premiere[len(EN_TETE_COLLECTE):].strip()
    return time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(chemin.stat().st_mtime))


JS_TEXTE = """() => {
  document.querySelectorAll('header, nav, footer, aside, script, style, noscript, [role=navigation], [role=banner], [role=contentinfo], .cookie, #cookies').forEach(e => e.remove());
  const principal = document.querySelector('main, [role=main], article, #content, #main, .content');
  return (principal || document.body).innerText;
}"""

# Écran anti-robot (selection-des-appels) : certains sites (Grand Est) le lèvent seuls après quelques secondes.
ATTENTE_PAGE_BLOQUEE_MS = 8000


async def texte_de_la_page(page, attente_ms: int = ATTENTE_PAGE_BLOQUEE_MS) -> tuple[str, str | None]:
    """(texte, motif) de la page ouverte : un écran anti-robot est relu une fois après l'attente ; motif non nul si la
    page reste bloquée (anti-robot ou « accès refusé »), auquel cas le texte ne doit pas être enregistré."""
    texte = nettoyer_texte(await page.evaluate(JS_TEXTE))
    motif = filtres_pages.page_bloquee(texte)
    if motif != "page anti-robot":
        return texte, motif
    await page.wait_for_timeout(attente_ms)
    texte = nettoyer_texte(await page.evaluate(JS_TEXTE))
    return texte, filtres_pages.page_bloquee(texte)


def filtre_avant_modele(chemin: Path, url: str, texte: str) -> tuple[str, str] | None:
    """Filtre sans modèle (selection-des-appels) : ("bloquee", motif) pour un texte bloqué, déplacé dans `_bloquees/`
    pour que la collecte suivante relise l'adresse (aucun refus n'est écrit, sinon le texte relu serait sauté) ;
    ("marche", motif) pour un marché public, à refuser ; None sinon."""
    motif = filtres_pages.page_bloquee(texte)
    if motif:
        destination = chemin.parent / "_bloquees" / chemin.name
        destination.parent.mkdir(exist_ok=True)
        chemin.replace(destination)
        return "bloquee", motif
    motif = filtres_pages.marche_public(url, texte)
    return ("marche", motif) if motif else None
