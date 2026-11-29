"""Rejeu de la collecte et veille des appels (changement OpenSpec rejeu-collecte-veille, lot 2, 2026-10-20).

Pourquoi : la liste des appels doit rester vraie dans le temps. Le rejeu relit la page validée de chaque rubrique
confirmée (adresse de decouverte/<source>/liens.json), compare les liens lus aux liens connus, tient sur chaque lien
apparu_le, vu_le et absences (rejeux consécutifs sans le voir), journalise, collecte le texte des liens nouveaux, marque
les fiches et écrit le rapport VEILLE.md. Zéro euro : aucun appel au modèle ici ; l'extraction des textes nouveaux passe
par veille_payante.py --reel (lancé par veille.cmd) : modèle local qwen3:8b, zéro euro, au plus 20 textes par lundi ;
l'API (--moteur api, devis et --plafond) seulement sur demande de Monsieur DUCOUT.

Usage (depuis scraping/, environnement ../.venv) :
  python rejeu.py --relire [--ids a,b] [--limite N]     # relit les pages, met à jour liens.json et rejeux.json
  python rejeu.py --collecter [--ids a,b] [--limite N]  # texte des liens nouveaux (les textes existants sont gardés)
  python rejeu.py --marquer                             # vue_rubrique_le et absences sur les fiches des résultats
  python rejeu.py --rapport                             # VEILLE.md
  python rejeu.py --relire --collecter --marquer --rapport   # la veille complète (veille.cmd)

Garde-fous : une page en erreur ou sans lien d'appel lisible ne touche pas aux compteurs de ses liens ; une page déjà
relue le jour même est sautée (sinon une relance compterait une absence de trop) ; une page à la fois, deux secondes de
pause (règle réseau du projet). liens.json et rejeux.json sont écrits par fichier temporaire ; un fichier coupé est
signalé, laissé tel quel et sa source sautée, sans arrêter les autres (relecture du plan niveau A, 2026-11-25) ; un
liens.json coupé figure en erreur dans rejeux.json et dans VEILLE.md. Un lien dont le texte n'a pas pu être collecté
(délai dépassé, page bloquée, texte trop court, PDF illisible) est mémorisé dans decouverte/<source>/echecs_collecte.json
avec son motif et le nombre de jours d'essai en échec, et listé dans VEILLE.md (note du 2026-11-29, point 5). La
collecte saute les liens disparus de la page et, après trois jours d'essai en échec, met un lien en pause 28 jours
avant de le réessayer (constat 5 de la note).
"""
from __future__ import annotations

import argparse
import asyncio
import shutil
import sys
import time
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import decouverte  # noqa: E402
import echantillon  # noqa: E402
import extraction_locale  # noqa: E402
from utils import accept_cookies, ensure_utf8_stdout, make_browser_context  # noqa: E402

ICI = Path(__file__).resolve().parent
DOSSIER = ICI / "decouverte"
RESULTS = ICI / "results"
RAPPORT = ICI / "VEILLE.md"
SAUVEGARDES = ICI.parent / "scripts" / "sauvegardes"
SEUIL_PEREMPTION = 2  # rejeux consécutifs sans voir le lien avant de proposer la fiche « à corriger »
IGNORES = ("echantillon_", "controle_", "validation_", "comparaison_")


# ---------------------------------------------------------------- fonctions pures (testées)

def comparer_liens(anciens: list[dict], relus: list[dict] | None, jour: str) -> tuple[list[dict], dict]:
    """Fusion des liens connus et des liens relus, et bilan du rejeu.

    relus vide ou None : page en erreur ou sans lien lisible, les anciens sont rendus tels quels et le bilan est marqué
    « ignore ». Sinon : un lien revu reprend absences = 0 et vu_le = jour ; un lien nouveau est ajouté (apparu_le = jour) ;
    un lien connu non revu voit absences augmenter de 1, vu_le inchangé. Ordre : la page relue, puis les disparus."""
    if not relus:
        return anciens, {"nouveaux": [], "disparus": [], "vus": 0, "ignore": True}
    par_href: dict[str, dict] = {l["href"]: dict(l) for l in anciens}
    vus = {l["href"] for l in relus}
    nouveaux, disparus = [], []
    for l in relus:
        if l["href"] in par_href:
            e = par_href[l["href"]]
            e.setdefault("apparu_le", "")
            e.update({"vu_le": jour, "absences": 0, "texte": l.get("texte") or e.get("texte", ""),
                      "score": l.get("score", e.get("score", 0))})
        else:
            par_href[l["href"]] = {"texte": l.get("texte", ""), "href": l["href"], "score": l.get("score", 0),
                                   "apparu_le": jour, "vu_le": jour, "absences": 0}
            nouveaux.append(l["href"])
    for href, e in par_href.items():
        if href not in vus:
            e.setdefault("apparu_le", "")
            e.setdefault("vu_le", "")
            e["absences"] = int(e.get("absences") or 0) + 1
            disparus.append(href)
    fusion = [par_href[l["href"]] for l in relus] + [par_href[h] for h in disparus]
    return fusion, {"nouveaux": nouveaux, "disparus": disparus, "vus": len(relus), "ignore": False}


def deja_relue(donnees: dict, jour: str) -> bool:
    """Vrai si la page a déjà été relue ce jour : une seconde relecture le même jour compterait une absence de trop
    aux liens disparus (garde-fou pour la veille planifiée et les relances à la main)."""
    return donnees.get("dernier_rejeu") == jour


def marquer_fiches(fiches: list[dict], liens_par_source: dict[str, dict[str, dict]]) -> int:
    """Reporte vu_le et absences du lien de même adresse sur scrape_metadata (vue_rubrique_le, absences).
    Retourne le nombre de fiches marquées. Une fiche sans lien connu n'est pas touchée."""
    marquees = 0
    for f in fiches:
        meta = f.setdefault("scrape_metadata", {})
        lien = liens_par_source.get(meta.get("source") or "", {}).get(f.get("url_source") or "")
        if not lien or not lien.get("vu_le"):
            continue
        meta["vue_rubrique_le"] = lien["vu_le"]
        meta["absences"] = int(lien.get("absences") or 0)
        marquees += 1
    return marquees


def fiches_perimables(fiches: list[dict], seuil: int = SEUIL_PEREMPTION) -> list[dict]:
    """Fiches dont le lien a manqué au moins `seuil` rejeux consécutifs."""
    return [f for f in fiches if int((f.get("scrape_metadata") or {}).get("absences") or 0) >= seuil]


def rapport_markdown(journaux: dict[str, list[dict]], perimables: list[dict], aujourdhui: str,
                     echecs_collecte: dict[str, dict[str, dict]] | None = None,
                     echecs_extraction: dict[str, list[dict]] | None = None) -> str:
    """VEILLE.md : dernier rejeu par source (vus, nouveaux, disparus, erreur), liens nouveaux et disparus détaillés,
    fiches à péremption, liens dont le texte n'a pas pu être collecté (source -> adresse -> échec, fichiers
    echecs_collecte.json écrits par extraction_locale.collecter ; note du 2026-11-29, point 5), textes en échec à
    l'extraction (nom du fichier .errors.json -> entrées écrites par fichiers_resultats.noter_echec ; constat 2 c)."""
    derniers = {sid: bilans[-1] for sid, bilans in journaux.items() if bilans}
    relues = [b for b in derniers.values() if not b.get("ignore")]
    erreurs = [b for b in derniers.values() if b.get("ignore")]
    lignes = [
        "# Veille des appels : rejeu des pages validées", "",
        f"Changement OpenSpec `rejeu-collecte-veille`. Rapport du {aujourdhui}. Zéro euro : relecture des pages seulement.", "",
        "## Dernier rejeu par source", "",
        f"- Sources relues : {len(relues)} ; en erreur ou sans lien lisible (compteurs inchangés) : {len(erreurs)}",
        f"- Liens vus : {sum(b.get('vus', 0) for b in relues)} ; nouveaux : {sum(len(b.get('nouveaux', [])) for b in relues)} ; "
        f"disparus : {sum(len(b.get('disparus', [])) for b in relues)}", "",
        "| Source | Date | Liens vus | Nouveaux | Disparus | Erreur |", "|---|---|---|---|---|---|",
    ]
    for sid, b in sorted(derniers.items()):
        lignes.append(f"| {b.get('nom', sid)} | {b.get('date', '')[:16]} | {b.get('vus', 0)} | {len(b.get('nouveaux', []))} | "
                      f"{len(b.get('disparus', []))} | {b.get('erreur') or ''} |")
    lignes += ["", "## Liens nouveaux au dernier rejeu", ""]
    nouveaux = [(b.get("nom", sid), h) for sid, b in sorted(derniers.items()) for h in b.get("nouveaux", [])]
    lignes += [f"- {nom} : {h}" for nom, h in nouveaux] or ["Aucun."]
    lignes += ["", "## Liens disparus au dernier rejeu", ""]
    disparus = [(b.get("nom", sid), h) for sid, b in sorted(derniers.items()) for h in b.get("disparus", [])]
    lignes += [f"- {nom} : {h}" for nom, h in disparus] or ["Aucun."]
    lignes += ["", f"## Fiches absentes de leur page depuis au moins {SEUIL_PEREMPTION} rejeux", "",
               "À passer « à corriger » par `scripts/perimer_fiches.py`, depuis la racine du dépôt (environnement `.venv`) : "
               "d'abord l'essai à blanc `python scripts/perimer_fiches.py --dry-run`, qui n'écrit rien ; puis, seulement "
               "avec l'accord de Monsieur DUCOUT, `python scripts/perimer_fiches.py --reel`, qui sauvegarde les fiches dans "
               "`scripts/sauvegardes/` puis écrit dans Firestore.", ""]
    lignes += [f"- {(f.get('titre') or '')[:80]} ({(f.get('scrape_metadata') or {}).get('source', '')}, {(f.get('scrape_metadata') or {}).get('absences')} absences, "
               f"vue le {(f.get('scrape_metadata') or {}).get('vue_rubrique_le', '')[:10]}) : {f.get('url_source', '')}" for f in perimables] or ["Aucune."]
    lignes += ["", "## Liens dont le texte n'a pas pu être collecté", "",
               f"Repris à la veille suivante ; après {extraction_locale.ECHECS_AVANT_PAUSE} jours d'essai en échec, mis en "
               f"pause {extraction_locale.PAUSE_JOURS} jours puis réessayé. Un lien collecté sort de la liste. Les liens "
               "qui ont échoué le plus de jours en premier.", ""]
    echecs = sorted(((sid, href, e) for sid, par_href in (echecs_collecte or {}).items() for href, e in par_href.items()),
                    key=lambda t: (-int(t[2].get("echecs") or 0), t[0], t[1]))
    lignes += [f"- {sid} : {href} ({e.get('motif', '')}, {e.get('echecs', 0)} essai{'s' if int(e.get('echecs') or 0) > 1 else ''} "
               f"en échec depuis le {e.get('premier_echec_le', '')}, dernier le {e.get('dernier_echec_le', '')})"
               for sid, href, e in echecs] or ["Aucun lien en échec de collecte."]
    lignes += ["", "## Textes en échec à l'extraction", "",
               f"Appels au modèle en échec (fichiers results/*.errors.json). Un texte est repris au passage suivant de "
               f"son extraction ; après {echantillon.TENTATIVES_MAX} tentatives, il est écarté et n'est plus repris : pour "
               "le reprendre, retirer son entrée du fichier indiqué. Les textes écartés en premier.", ""]
    textes = sorted(((nom, e) for nom, entrees in (echecs_extraction or {}).items() for e in entrees),
                    key=lambda t: (-int(t[1].get("tentatives") or 1), t[0], t[1]["fichier"]))
    for nom, e in textes:
        n = int(e.get("tentatives") or 1)
        etat = "écarté, n'est plus repris" if n >= echantillon.TENTATIVES_MAX else "repris au passage suivant"
        lignes.append(f"- {nom} : {e['fichier']} ({e.get('erreur', '')}, {n} tentative{'s' if n > 1 else ''}) : {etat}")
    if not textes:
        lignes.append("Aucun texte en échec à l'extraction.")
    return "\n".join(lignes) + "\n"


# ---------------------------------------------------------------- navigateur

async def relire_source(browser, url: str, seuil: int = 2, page_appel: bool = False,
                        hors_site: bool = False) -> tuple[list[dict] | None, str | None]:
    """Relit une page validée ; retourne (liens d'appels, None) ou (None, erreur). seuil, page_appel et hors_site
    viennent de liens.json, écrits par la découverte (changements pages-a-un-seul-appel, familles-relais-regionaux)."""
    contexte = await make_browser_context(browser)
    await contexte.route("**/*", lambda route: route.abort() if route.request.resource_type in ("image", "media", "font") else route.continue_())
    page = await contexte.new_page()
    try:
        code, erreur = await decouverte.ouvrir(page, url)
        if erreur or code is None or code >= 400:
            return None, erreur or f"HTTP {code}"
        await accept_cookies(page)
        base = page.url.split("#")[0]
        _, trouves = decouverte.retenir([await decouverte.lire_page(page)], base, seuil, page_appel, await page.title(), hors_site)
        return (trouves or None), (None if trouves else "aucun lien d'appel lisible" + (" (moins de deux)" if seuil == 2 else ""))
    except Exception as err:  # noqa: BLE001 - toute erreur de navigation : la source est ignorée ce rejeu
        return None, type(err).__name__ + ": " + str(err).splitlines()[0][:120]
    finally:
        await contexte.close()


def journaliser(journal: Path, bilan: dict) -> None:
    """Ajoute le bilan au journal rejeux.json de la source ; un journal coupé est laissé tel quel pour être réparé,
    jamais écrasé."""
    liste = echantillon._charger_ou_signaler(journal) if journal.exists() else []
    if liste is not None:
        liste.append(bilan)
        echantillon._ecrire_json(journal, liste, indent=1)


async def relire(sources: list[dict]) -> list[dict]:
    from playwright.async_api import async_playwright

    jour = time.strftime("%Y-%m-%d")
    bilans = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        try:
            for s in sources:
                dossier, chemin = DOSSIER / s["id"], DOSSIER / s["id"] / "liens.json"
                bilan = {"id": s["id"], "nom": s["nom"], "date": time.strftime("%Y-%m-%dT%H:%M:%S"), "url": None, "erreur": None,
                         "vus": 0, "nouveaux": [], "disparus": [], "ignore": True}
                if not chemin.exists():
                    bilan["erreur"] = "pas de liens.json (source jamais découverte)"
                else:
                    donnees = echantillon._charger_ou_signaler(chemin)
                    if donnees is None:  # fichier coupé : source sautée, les autres sont relues
                        bilan["erreur"] = "liens.json illisible (fichier coupé), compteurs inchangés"
                        # Bilan écrit au journal : sinon VEILLE.md reprenait celui de la semaine précédente
                        journaliser(dossier / "rejeux.json", bilan)
                        bilans.append(bilan)
                        print(f"{s['id'][:40]:40} {bilan['erreur']}")
                        continue
                    bilan["url"] = donnees.get("url")
                    if deja_relue(donnees, jour):
                        bilan["erreur"] = "déjà relue aujourd'hui, compteurs inchangés"
                        bilans.append(bilan)
                        print(f"{s['id'][:40]:40} {bilan['erreur']}")
                        continue
                    relus, erreur = await relire_source(browser, donnees["url"], donnees.get("seuil", 2), donnees.get("page_appel", False),
                                                        donnees.get("hors_site", False))
                    fusion, b = comparer_liens(donnees.get("liens", []), relus, jour)
                    bilan.update(b, erreur=erreur)
                    # Écritures par fichier temporaire (echantillon._ecrire_json) : un arrêt pendant l'écriture ne
                    # laisse plus de fichier coupé (arrêt du poste à 10 h 13 le 23/11)
                    if not b["ignore"]:
                        donnees.update(liens=fusion, dernier_rejeu=jour)
                        echantillon._ecrire_json(chemin, donnees, indent=1)
                    journaliser(dossier / "rejeux.json", bilan)
                    await asyncio.sleep(2.0)  # rythme humain
                bilans.append(bilan)
                etat = f"erreur : {bilan['erreur']}" if bilan["ignore"] else f"{bilan['vus']} liens, {len(bilan['nouveaux'])} nouveaux, {len(bilan['disparus'])} disparus"
                print(f"{s['id'][:40]:40} {etat}")
        finally:
            await browser.close()
    return bilans


# ---------------------------------------------------------------- fichiers

def fichiers_de_resultats() -> list[Path]:
    return sorted(c for c in RESULTS.glob("*.json")
                  if not c.name.startswith(IGNORES) and not c.name.endswith(("_non_aap.json", ".errors.json")))


def liens_connus() -> dict[str, dict[str, dict]]:
    """source -> {href: lien} pour toutes les sources découvertes."""
    resultat: dict[str, dict[str, dict]] = {}
    for chemin in DOSSIER.glob("*/liens.json"):
        donnees = echantillon._charger_ou_signaler(chemin)
        if donnees is None:  # fichier coupé : source sautée
            continue
        resultat[chemin.parent.name] = {l["href"]: l for l in donnees.get("liens", []) if l.get("href")}
    return resultat


def marquer() -> int:
    liens = liens_connus()
    dossier = SAUVEGARDES / f"rejeu_{datetime.now().strftime('%Y-%m-%d_%H%M')}"
    total = 0
    for chemin in fichiers_de_resultats():
        fiches = echantillon._charger_liste(chemin)
        if not fiches or not isinstance(fiches[0], dict) or "url_source" not in fiches[0]:
            continue
        n = marquer_fiches(fiches, liens)
        if n:
            dossier.mkdir(parents=True, exist_ok=True)
            shutil.copy2(chemin, dossier / chemin.name)
            echantillon._ecrire_json(chemin, fiches)
        print(f"{chemin.name} : {n} fiches marquées sur {len(fiches)}")
        total += n
    print(f"{total} fiches marquées" + (f" ; sauvegardes dans {dossier}" if total else ""))
    return 0


def rapport() -> int:
    journaux = {}
    for chemin in DOSSIER.glob("*/rejeux.json"):
        journal = echantillon._charger_ou_signaler(chemin)
        if journal is not None:  # journal coupé : source absente du rapport, signalée dans le journal de la veille
            journaux[chemin.parent.name] = journal
    perimables = []
    for chemin in fichiers_de_resultats():
        fiches = echantillon._charger_liste(chemin)
        if fiches and isinstance(fiches[0], dict) and "url_source" in fiches[0]:
            perimables += fiches_perimables(fiches)
    echecs_collecte = {}
    for chemin in DOSSIER.glob(f"*/{extraction_locale.ECHECS_COLLECTE}"):
        echecs = echantillon._charger_ou_signaler(chemin)
        if echecs:  # fichier coupé : signalé, source absente de cette section
            echecs_collecte[chemin.parent.name] = echecs
    # Textes en échec à l'extraction (constat 2 c) : les fichiers de mesure (échantillon, comparaison) sont laissés de côté,
    # et les erreurs de run.py (adresse et trace, sans texte ni tentative) aussi
    echecs_extraction = {}
    for chemin in sorted(RESULTS.glob("*.errors.json")):
        entrees = [] if chemin.name.startswith(IGNORES) else echantillon._charger_ou_signaler(chemin) or []
        textes = [e for e in entrees if isinstance(e, dict) and e.get("fichier")]
        if textes:
            echecs_extraction[chemin.name] = textes
    RAPPORT.write_text(rapport_markdown(journaux, perimables, time.strftime("%Y-%m-%d"), echecs_collecte,
                                        echecs_extraction), encoding="utf-8")
    print(f"Rapport écrit : {RAPPORT.name} ({len(journaux)} sources avec journal, {len(perimables)} fiches à péremption, "
          f"{sum(len(e) for e in echecs_collecte.values())} liens en échec de collecte, "
          f"{sum(len(e) for e in echecs_extraction.values())} textes en échec à l'extraction)")
    return 0


def main() -> int:
    ensure_utf8_stdout()
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--relire", action="store_true")
    parser.add_argument("--collecter", action="store_true")
    parser.add_argument("--pdf", action="store_true", help="avec --collecter : lire aussi les liens PDF (lecture-pdf-locale)")
    parser.add_argument("--marquer", action="store_true")
    parser.add_argument("--rapport", action="store_true")
    parser.add_argument("--ids", help="identifiants de sources séparés par des virgules")
    parser.add_argument("--limite", type=int, help="les N premières sources confirmées seulement")
    args = parser.parse_args()
    ids = {i.strip() for i in args.ids.split(",")} if args.ids else None
    sources = extraction_locale.rubriques(ids)[: args.limite]
    if args.relire:
        bilans = asyncio.run(relire(sources))
        relues = [b for b in bilans if not b["ignore"]]
        print(f"\n{len(relues)} sources relues, {len(bilans) - len(relues)} ignorées (erreur ou aucun lien), "
              f"{sum(len(b['nouveaux']) for b in relues)} liens nouveaux, {sum(len(b['disparus']) for b in relues)} disparus")
    if args.collecter:
        asyncio.run(extraction_locale.collecter(sources, pdf=args.pdf))
    if args.marquer:
        marquer()
    if args.rapport:
        rapport()
    if not any([args.relire, args.collecter, args.marquer, args.rapport]):
        parser.print_help()
    return 0


if __name__ == "__main__":
    sys.exit(main())
