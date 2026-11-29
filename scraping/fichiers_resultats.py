"""Lecture et écriture sûres des fichiers JSON de résultats, et suivi des textes en échec (fichiers .errors.json).

Extrait d'echantillon.py le 2026-11-29 (troisième passe du niveau A, point 15), sans changement de
comportement : echantillon.py importe et réexporte ces noms, toujours lisibles par echantillon.<nom>.
Reprise des résultats du modèle d'un fichier à l'autre, commune aux deux connecteurs du lundi (choix D21, 2026-11-29).
"""
from __future__ import annotations

import json
import os
import urllib.error
from collections.abc import Callable
from pathlib import Path

# Texte que lisent le classement du champ, le contrôle et la qualification pour une fiche sans texte de page
# (champ.texte_pour_classement, origine « fiche ») ; les listes d'éligibilité et d'établissements y entrent aussi,
# toujours vides dans les fiches des deux connecteurs du lundi (portail_recherche.py, funding_tenders.py)
TEXTE_LU = ("titre", "financeur", "description")


def reprendre_enrichissements(nouvelles: list[dict], anciennes: list[dict], cle: Callable[[dict], object],
                              enrichissements: tuple[str, ...]) -> list[dict]:
    """Reprend dans chaque fiche relue les résultats du modèle (clés `enrichissements` de scrape_metadata) de la fiche du
    fichier précédent qui a la même clé, seulement si le texte lu par le modèle (TEXTE_LU) n'a pas changé ; sinon aucun
    n'est repris et la fiche repasse par la chaîne (fonction pure). Les deux connecteurs du lundi réécrivent leur
    fichier à chaque veille ; une même adresse ou un même identifiant peut désigner un appel réécrit."""
    par_cle = {cle(a): a for a in anciennes}
    for f in nouvelles:
        ancienne = par_cle.get(cle(f))
        if not ancienne or any(ancienne.get(k) != f.get(k) for k in TEXTE_LU):
            continue
        meta = ancienne.get("scrape_metadata") or {}
        f["scrape_metadata"].update({k: meta[k] for k in enrichissements if k in meta})
    return nouvelles


def _charger_liste(chemin: Path) -> list:
    """Liste lue dans un fichier de résultats ; un fichier illisible arrête l'étape avec un message clair, plutôt que de
    tout reprendre en silence (plan niveau A, lot 2.2, 2026-11-24)."""
    if not chemin.exists():
        return []
    try:
        return json.loads(chemin.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as err:  # coupé, éventuellement au milieu d'un caractère accentué
        raise ValueError(f"{chemin} illisible ({err}) : le restaurer depuis Git ou une sauvegarde avant de relancer") from err


def _charger_ou_signaler(chemin: Path):
    """Contenu d'un fichier JSON lu source par source (liens.json, rejeux.json de la veille), ou None s'il manque ou s'il
    est coupé. Un fichier coupé est signalé et laissé tel quel pour être réparé : il n'arrête plus les autres sources,
    là où _charger_liste arrête l'étape (relecture du plan niveau A, 2026-11-25)."""
    if not chemin.exists():
        return None
    try:
        return json.loads(chemin.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError) as err:
        # UnicodeDecodeError : fichier coupé au milieu d'un caractère accentué (deux octets en UTF-8), avant json.loads
        print(f"{chemin} illisible ({err}) : ignoré et laissé tel quel, à réparer ou à recréer")
        return None


def _ecrire_json(chemin: Path, donnees, indent: int = 2) -> None:
    """Écriture sans fichier coupé (plan niveau A, lot 2.2) : un fichier temporaire, puis remplacement d'un coup ; une
    coupure pendant l'écriture laisse l'ancien fichier intact. indent garde la mise en forme des fichiers de la veille
    (1 pour liens.json et rejeux.json)."""
    temporaire = chemin.with_name(chemin.name + ".tmp")
    temporaire.write_text(json.dumps(donnees, ensure_ascii=False, indent=indent), encoding="utf-8")
    os.replace(temporaire, chemin)


# Tentatives d'un texte en échec avant de l'écarter (plan niveau A, lot 2.2) : une panne passagère d'Ollama (délai
# dépassé, serveur arrêté) écartait sinon le texte pour toujours
TENTATIVES_MAX = 3
# Code de sortie d'une extraction dont des appels au modèle ont échoué alors que les autres textes ont été traités (note
# du 2026-11-29, point 5) : distinct de 1 (arrêt sur erreur), pour que veille_payante.py lance quand même les étapes
# suivantes et rende ce code à la fin, compté par le bilan de veille.cmd
CODE_TEXTES_EN_ECHEC = 3


def serveur_injoignable(err: BaseException) -> bool:
    """Vrai si le modèle local ne répond pas du tout (serveur arrêté : connexion refusée, adresse injoignable) ou n'a pas
    le modèle demandé (réponse HTTP 404) : la faute n'est pas au texte, aucune tentative n'est comptée et le passage
    s'arrête (note du 2026-11-29, constat 2 b : trois lundis Ollama arrêté écartaient les mêmes textes pour toujours).
    Un délai dépassé ou une autre erreur HTTP (500) restent des tentatives : ils peuvent venir du texte lui-même.
    HTTPError est une sous-classe d'URLError, d'où son examen en premier."""
    if isinstance(err, urllib.error.HTTPError):
        return err.code == 404
    return isinstance(err, (urllib.error.URLError, ConnectionRefusedError))


def noter_echec(echecs: list[dict], fichier: str, erreur: str) -> None:
    """Ajoute l'échec, ou compte une tentative de plus pour un texte déjà en échec (sur la liste seule). À la tentative
    TENTATIVES_MAX, un avertissement est écrit au journal (sortie standard), avant que le texte ne soit plus repris :
    il était écarté pour toujours sans un mot (note du 2026-11-29, point 5)."""
    for e in echecs:
        if e.get("fichier") == fichier:
            e.update(erreur=erreur, tentatives=int(e.get("tentatives") or 1) + 1)
            break
    else:
        e = {"fichier": fichier, "erreur": erreur, "tentatives": 1}
        echecs.append(e)
    if e["tentatives"] >= TENTATIVES_MAX:
        print(f"AVERTISSEMENT : {fichier} en échec pour la {e['tentatives']}e fois ({erreur}) : ce texte est écarté et ne "
              "sera plus repris par l'extraction. Pour le reprendre, retirer son entrée du fichier .errors.json de cette "
              "extraction (dossier results/).", flush=True)


def retirer_echec(echecs: list[dict], fichier: str) -> bool:
    """Retire l'échec d'un texte enfin réussi ou refusé (fonction pure sur la liste) ; vrai s'il y en avait un. Sinon le
    texte restait dans .errors.json : le résumé annonçait un échec à tort et extraction_locale.bilan le comptait deux fois
    (relecture du plan niveau A, 2026-11-25)."""
    restants = [e for e in echecs if e.get("fichier") != fichier]
    retire = len(restants) < len(echecs)
    echecs[:] = restants
    return retire


def echecs_du_passage(avant: list[dict], apres: list[dict]) -> list[dict]:
    """Échecs notés pendant un passage, d'après la liste .errors.json lue avant et après (fonction pure) : texte nouveau
    en échec, ou tentative de plus pour un texte déjà en échec. Un ancien échec qui n'a pas été retenté n'est pas
    recompté (note du 2026-11-29, point 5)."""
    tentatives = {e.get("fichier"): int(e.get("tentatives") or 1) for e in avant}
    return [e for e in apres if int(e.get("tentatives") or 1) > tentatives.get(e.get("fichier"), 0)]


def echecs_definitifs(echecs: list[dict]) -> set[str]:
    """Textes écartés : ceux qui ont échoué TENTATIVES_MAX fois (un ancien échec sans compteur vaut une tentative)."""
    return {e["fichier"] for e in echecs if int(e.get("tentatives") or 1) >= TENTATIVES_MAX}
