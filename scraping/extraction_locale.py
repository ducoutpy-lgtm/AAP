"""Extraction locale globale : toutes les pages des rubriques validées, par le modèle local, fiches « à vérifier ».

Changement OpenSpec extraction-locale-globale (décision de Monsieur DUCOUT du 2026-10-13 : zéro euro, risque
d'erreurs de l'échantillon accepté). Réutilise la chaîne d'echantillon.py (question fermée « est-ce un appel ? »,
extraction JSON contrainte, contrôle des formats, écriture fiche par fiche avec reprise) sur les sources du registre
en « rubrique confirmée », au lieu des 10 rubriques de l'échantillon.

Usage (depuis scraping/, environnement .venv) :
  python extraction_locale.py --bilan                      # avancement, sans appel au modèle
  python extraction_locale.py --collecter [--ids a,b]      # texte de chaque lien web (navigateur), une adresse une fois
  python extraction_locale.py --collecter --pdf [--ids a,b] # aussi le texte des liens PDF (lecture-pdf-appels, pypdf)
  python extraction_locale.py --extraire --modele qwen3:8b [--limite N] [--ids a,b]
                                                           # fiches -> results/extraction_locale.json (reprise)
  python extraction_locale.py --extraire --moteur api --dry-run
                                                           # V4 : devis (textes restants, coût estimé, cumul, plafond), aucun appel
  python extraction_locale.py --extraire --moteur api [--modele claude-haiku-5-5] --plafond <cumul + devis> [--limite N]
                                                           # V4, après accord écrit : fiches -> results/extraction_api.json

V4 (changement extraction-api-v4, décision de Monsieur DUCOUT du 2026-10-19) : même chaîne, moteur API payant ; le
devis est écrit avant tout appel, le plafond cumulé arrête l'outil avant l'appel qui le dépasserait. Sans --moteur api,
aucun appel à l'API Anthropic n'est fait par ce script. Sans --plafond, le plafond vaut le cumul déjà dépensé : l'outil
s'arrête avant le premier appel (note du 2026-11-29, constat 8 : il valait 5 euros).

Code de sortie de --extraire (note du 2026-11-29, point 5) : 3 (fichiers_resultats.CODE_TEXTES_EN_ECHEC) quand des
appels au modèle ont échoué pendant le passage, les autres textes étant traités ; 0 sinon ; 1 sur une erreur qui arrête.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import sys
from collections.abc import Callable
from datetime import date
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent))
import echantillon  # noqa: E402
import lecture_pdf  # noqa: E402
from echantillon import DOSSIER, FICHIERS_IGNORES, ICI, RESULTS, lire_fiche, nettoyer_texte, nom_fiche  # noqa: E402
from fichiers_resultats import CODE_TEXTES_EN_ECHEC, TENTATIVES_MAX, echecs_definitifs, echecs_du_passage  # noqa: E402

REGISTRE = ICI / "sources" / "registre.json"
SORTIE = RESULTS / "extraction_locale.json"
SORTIE_API = RESULTS / "extraction_api.json"  # V4 : fiches du moteur API, fichier à part (la V3 reste intacte)
SORTIE_PDF_LOCALE = RESULTS / "extraction_pdf_locale.json"  # PDF lus en local par la chaîne de nuit (lecture-pdf-locale)
SORTIE_VEILLE_LOCALE = RESULTS / "extraction_veille_locale.json"  # pages web de la veille du lundi en local (veille-modele-local)
MOTEUR, MODELE_DEFAUT = "ollama", "qwen3:8b"
MODELE_API_DEFAUT = "claude-haiku-5-5"
# Familles du registre dans l'ordre de traitement : les plus proches du champ santé d'abord, les collectivités
# (listes mixtes, 1 528 liens) en dernier (design, décision 4).
ORDRE_FAMILLES = ["ars", "caisse-nationale", "fondation", "agence-nationale", "ministere", "societe-savante",
                  "etablissement", "europe", "autre", "collectivite"]
# Durées constatées sur l'échantillon avec qwen3:8b (ECHANTILLON.md), pour estimer le temps restant.
DUREE_REFUS_S, DUREE_FICHE_S = 22, 69
# Liens dont le texte n'a pas pu être collecté, par source (decouverte/<source>/), lus par rejeu.py pour VEILLE.md (note
# du 2026-11-29, point 5 : ces échecs n'étaient écrits qu'à l'écran)
ECHECS_COLLECTE = "echecs_collecte.json"
# Un lien en échec ECHECS_AVANT_PAUSE jours d'essai est mis en pause PAUSE_JOURS jours, puis réessayé (note du 2026-11-29,
# constat 5) : chaque lundi relisait des PDF scannés et des textes trop courts qui échouaient toujours
ECHECS_AVANT_PAUSE, PAUSE_JOURS = 3, 28


# ---------------------------------------------------------------- fonctions pures (testées)

def filtrer_pdf(fiches: list[tuple[dict, Path]], pdf: bool) -> list[tuple[dict, Path]]:
    """Textes tirés d'un PDF (pdf=True) ou de pages web (pdf=False), d'après leur adresse d'origine ; la veille du matin
    extrait les pages web, la chaîne locale de nuit les PDF (changement lecture-pdf-locale, 2026-11-19)."""
    return [(r, c) for r, c in fiches if lecture_pdf.est_adresse_pdf(lire_fiche(c)[0]) == pdf]


def textes_veille_locale(fiches: list[tuple[dict, Path]]) -> list[tuple[dict, Path]]:
    """Pages web jamais traitées, ni par l'API ni par une veille locale précédente (veille-modele-local, 2026-11-21).
    Les textes déjà faits sont écartés ici, avant --limite : echantillon.extraire coupe la liste à la limite avant de
    sauter les textes déjà traités, et reprendrait sinon chaque semaine les mêmes (corrections-chaine-du-lundi 1.5)."""
    return textes_restants(textes_restants(filtrer_pdf(fiches, pdf=False), SORTIE_API), SORTIE_VEILLE_LOCALE)


def textes_pdf_locaux(fiches: list[tuple[dict, Path]]) -> list[tuple[dict, Path]]:
    """PDF jamais extraits, ni par l'API (conférences du 13 novembre) ni par une nuit précédente ; même raison."""
    return textes_restants(textes_restants(filtrer_pdf(fiches, pdf=True), SORTIE_API), SORTIE_PDF_LOCALE)


def textes_restants(fiches: list[tuple[dict, Path]], chemin_sortie: Path) -> list[tuple[dict, Path]]:
    """Textes pas encore traités par le fichier de sortie donné (fiches, refus, échecs) : ce que le devis compte."""
    deja = {d["scrape_metadata"]["fichier"] for d in echantillon._charger_liste(chemin_sortie)}
    deja |= echantillon.echecs_definitifs(echantillon._charger_liste(chemin_sortie.with_name(chemin_sortie.stem + ".errors.json")))
    deja |= {r["fichier"] for r in echantillon._charger_liste(chemin_sortie.with_name(chemin_sortie.stem + "_non_aap.json"))}
    return [(r, c) for r, c in fiches if str(c.relative_to(ICI)) not in deja]


def devis(caracteres: list[int], modele: str, tarifs: dict, cumul: float, plafond: float, euro_par_dollar: float) -> str:
    """Texte du devis écrit avant tout appel payant (règle de Monsieur DUCOUT) : hypothèse prudente de trois appels par
    texte (question fermée, extraction, champ), donc un maximum ; le coût réel se lit ensuite dans le journal."""
    estime = sum(echantillon.estimation_appel_euros(c, tarifs, euro_par_dollar) for c in caracteres)
    return (f"Devis : {len(caracteres)} textes restants, {sum(caracteres):,} caractères ; modèle {modele}, tarif "
            f"{tarifs['entree']} USD entrée et {tarifs['sortie']} USD sortie par million de jetons ; coût estimé "
            f"{estime:.2f} euros au plus (trois appels par texte) ; déjà dépensé pour ce modèle {cumul:.3f} euros ; "
            f"plafond {plafond:.2f} euros" + (" : DÉPASSEMENT possible, l'outil s'arrêtera avant" if cumul + estime > plafond else ""))


def sources_confirmees(registre: list[dict], ids: set[str] | None = None) -> list[dict]:
    """Sources en rubrique confirmée, dans l'ordre des familles puis du registre ; limitées à ids si donné."""
    rang = {f: i for i, f in enumerate(ORDRE_FAMILLES)}
    retenues = [s for s in registre if (s.get("qualification") or {}).get("verdict") == "rubrique-confirmee"
                and (ids is None or s["id"] in ids)]
    # Défaut "" plutôt que None pour le contrôle des types (mypy) : ni l'un ni l'autre n'est une famille, même rang
    return sorted(retenues, key=lambda s: rang.get(s.get("categorie", ""), len(ORDRE_FAMILLES)))


def liens_web(liens: list[dict], vus: set[str], pdf: bool = False) -> list[dict]:
    """Liens de pages web (pas de fichier à télécharger), jamais vus ; vus est complété au passage. Avec pdf, les liens
    PDF sont gardés (changement lecture-pdf-appels) ; les autres fichiers restent écartés."""
    retenus = []
    for lien in liens:
        href = lien["href"]
        ignore = href.split("?")[0].lower().endswith(FICHIERS_IGNORES) and not (pdf and lecture_pdf.est_adresse_pdf(href))
        if href in vus or ignore:
            continue
        vus.add(href)
        retenus.append(lien)
    return retenus


def en_pause(echec: dict | None, jour: str) -> bool:
    """Vrai si le lien a échoué au moins ECHECS_AVANT_PAUSE jours d'essai et que son dernier échec date de moins de
    PAUSE_JOURS jours : il n'est pas réessayé à ce passage (fonction pure). Une date illisible ne met pas en pause."""
    if not echec or int(echec.get("echecs") or 0) < ECHECS_AVANT_PAUSE:
        return False
    try:
        dernier = date.fromisoformat(str(echec.get("dernier_echec_le") or ""))
    except ValueError:
        return False
    return (date.fromisoformat(jour) - dernier).days < PAUSE_JOURS


def liens_a_collecter(liens: list[dict], echecs: dict[str, dict], jour: str) -> list[dict]:
    """Liens d'une source à lire à ce passage (fonction pure) : ni disparus de la page au dernier rejeu (absences >= 1,
    spec rejeu-collecte-veille : « liens nouveaux seulement »), ni en pause après des échecs répétés (en_pause)."""
    return [l for l in liens if int(l.get("absences") or 0) == 0 and not en_pause(echecs.get(l["href"]), jour)]


def suivre_echecs_collecte(precedent: dict[str, dict], echecs: dict[str, str], jour: str) -> dict[str, dict]:
    """Liens d'une source dont le texte n'a pas pu être collecté à ce passage (adresse -> motif), avec le motif, le nombre
    de jours d'essai en échec et les dates du premier et du dernier (fonction pure). Un lien collecté, ou qui n'a pas
    été essayé, en sort, sauf un lien en pause (en_pause), gardé tel quel jusqu'à son prochain essai ; une relance le même
    jour ne compte pas un essai de plus."""
    etat = {href: e for href, e in precedent.items() if href not in echecs and en_pause(e, jour)}
    for href, motif in echecs.items():
        avant = precedent.get(href) or {}
        etat[href] = {"motif": motif,
                      "echecs": int(avant.get("echecs") or 0) + (0 if avant.get("dernier_echec_le") == jour else 1),
                      "premier_echec_le": avant.get("premier_echec_le") or jour, "dernier_echec_le": jour}
    return etat


def memoriser_echecs_collecte(dossier: Path, echecs: dict[str, str], jour: str) -> None:
    """Écrit decouverte/<source>/echecs_collecte.json d'après le passage ; rien à écrire s'il n'y a ni échec ni fichier.
    Un fichier coupé est signalé et laissé tel quel pour être réparé, comme rejeux.json (rejeu.journaliser)."""
    chemin = dossier / ECHECS_COLLECTE
    precedent = echantillon._charger_ou_signaler(chemin)
    if precedent is None and chemin.exists():
        return
    etat = suivre_echecs_collecte(precedent or {}, echecs, jour)
    if etat or chemin.exists():
        echantillon._ecrire_json(chemin, etat, indent=1)


def bilan(nb_sources: int, nb_liens: int, nb_textes: int, fiches: list[dict], refusees: list[dict], echecs: list[dict]) -> str:
    """Compteurs d'avancement et temps restant estimé d'après les durées constatées."""
    traitees = len(fiches) + len(refusees) + len(echecs)
    temps = sum(f.get("scrape_metadata", {}).get("duree_s", 0) for f in fiches) + sum(r.get("duree_s", 0) for r in refusees)
    restantes = max(nb_textes - traitees, 0)
    if traitees:
        part_fiches = len(fiches) / traitees
        par_page = part_fiches * DUREE_FICHE_S + (1 - part_fiches) * DUREE_REFUS_S
    else:
        par_page = (DUREE_FICHE_S + DUREE_REFUS_S) / 2
    return "\n".join([
        f"Sources en rubrique confirmée : {nb_sources}",
        f"Pages web candidates (adresses uniques) : {nb_liens}",
        f"Textes collectés : {nb_textes}",
        f"Fiches produites : {len(fiches)} (dont {sum(1 for f in fiches if f.get('scrape_metadata', {}).get('a_relire'))} à relire)",
        f"Pages refusées (pas la fiche d'un appel) : {len(refusees)}",
        f"Échecs : {len(echecs)}",
        f"Temps de calcul cumulé : {temps / 3600:.1f} h",
        f"Textes restant à traiter : {restantes}, soit environ {restantes * par_page / 3600:.1f} h estimées",
    ])


# ---------------------------------------------------------------- collecte (navigateur)

def rubriques(ids: set[str] | None = None) -> list[dict]:
    registre = json.loads(REGISTRE.read_text(encoding="utf-8"))
    # relais recopié : sans lui, l'indice « ce site est un relais » n'arrivait jamais au modèle (selection-des-appels)
    return [{"id": s["id"], "nom": s["nom"], "categorie": s.get("categorie", ""), "relais": bool(s.get("relais"))}
            for s in sources_confirmees(registre, ids)]


def liens_par_source(sources: list[dict], pdf: bool = False) -> dict[str, list[dict]]:
    """Liens web uniques de chaque source, dans l'ordre de traitement : une adresse va à la première source où elle est
    encore en ligne (absences 0) ou déjà collectée, à défaut à la première où elle figure. Avant, elle allait à la
    première source même disparue de sa page et jamais collectée : liens_a_collecter l'y écartait, et une source suivante
    qui l'affiche encore ne la recevait jamais (relecture de la note du 2026-11-29, constat 1)."""
    tous: dict[str, list[dict]] = {}
    for s in sources:
        donnees = echantillon._charger_ou_signaler(DOSSIER / s["id"] / "liens.json")  # absent ou coupé : aucun lien
        tous[s["id"]] = donnees["liens"] if donnees is not None else []

    def tenu(sid: str, lien: dict) -> bool:
        return int(lien.get("absences") or 0) == 0 or (DOSSIER / sid / "fiches" / nom_fiche(lien["href"])).exists()

    vus: set[str] = set()
    resultat = {sid: liens_web([l for l in liens if tenu(sid, l)], vus, pdf) for sid, liens in tous.items()}
    for sid, liens in tous.items():
        resultat[sid] += liens_web([l for l in liens if not tenu(sid, l)], vus, pdf)
    return resultat


def texte_du_pdf(href: str, client: httpx.Client) -> tuple[str, str]:
    """(texte nettoyé, motif) d'un lien PDF ; texte vide et motif si rien n'est lisible (changement lecture-pdf-appels)."""
    donnees = lecture_pdf.telecharger_pdf(href, client)
    if donnees is None:
        return "", "PDF introuvable, trop gros ou page d'erreur"
    texte, pages = lecture_pdf.texte_pdf(donnees)
    texte = nettoyer_texte(texte)
    return (texte, f"PDF, {pages} pages") if len(texte) >= 200 else ("", "PDF sans texte lisible (scan ?)")


async def collecter(sources: list[dict], pdf: bool = False) -> None:
    """Même méthode que echantillon.collecter, sur tous les liens web ; une adresse n'est lue qu'une fois. Avec pdf, les
    liens PDF sont lus sans navigateur et leur texte écrit au même format (changement lecture-pdf-appels)."""
    from playwright.async_api import async_playwright
    from utils import DEFAULT_HTTP_HEADERS, accept_cookies, make_browser_context

    par_source = liens_par_source(sources, pdf)
    total_lues = pdf_lus = pdf_vides = total_echecs = 0
    jour = date.today().isoformat()
    client = httpx.Client(follow_redirects=True, headers=DEFAULT_HTTP_HEADERS, timeout=60) if pdf else None
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        try:
            for s in sources:
                liens = par_source[s["id"]]
                if not liens:
                    continue
                dossier_fiches = DOSSIER / s["id"] / "fiches"
                dossier_fiches.mkdir(parents=True, exist_ok=True)
                contexte = await make_browser_context(browser)
                page = await contexte.new_page()
                presentes = lues = 0
                echecs: dict[str, str] = {}  # adresse -> motif, mémorisés en fin de source (memoriser_echecs_collecte)
                # Ni liens disparus de la page, ni liens en pause après des échecs répétés (constat 5 de la note)
                a_lire = liens_a_collecter(liens, echantillon._charger_ou_signaler(DOSSIER / s["id"] / ECHECS_COLLECTE) or {},
                                           jour)
                for lien in a_lire:
                    chemin = dossier_fiches / nom_fiche(lien["href"])
                    if chemin.exists():
                        presentes += 1
                        continue
                    if client is not None and lecture_pdf.est_adresse_pdf(lien["href"]):
                        texte, motif = texte_du_pdf(lien["href"], client)
                        if not texte:
                            pdf_vides += 1
                            echecs[lien["href"]] = motif
                            print(f"  {s['id']} : {lien['href']} -> {motif}")
                            continue
                        chemin.write_text(echantillon.en_tete_collecte() + f"{lien['href']}\n{lien['texte']} ({motif})\n\n{texte}",
                                          encoding="utf-8")
                        lues += 1
                        pdf_lus += 1
                        await asyncio.sleep(2.0)  # rythme humain
                        continue
                    try:
                        await page.goto(lien["href"], wait_until="domcontentloaded", timeout=30000)
                        await accept_cookies(page)
                        texte, bloquee = await echantillon.texte_de_la_page(page)
                    except Exception as err:
                        echecs[lien["href"]] = type(err).__name__
                        print(f"  {s['id']} : {lien['href']} -> {type(err).__name__}")
                        continue
                    if bloquee:  # rien n'est écrit : la veille suivante réessaie (selection-des-appels)
                        echecs[lien["href"]] = f"page bloquée ({bloquee})"
                        print(f"  {s['id']} : {lien['href']} -> page bloquée ({bloquee}), non enregistrée")
                        continue
                    if len(texte) < 200:
                        echecs[lien["href"]] = "texte trop court"
                        print(f"  {s['id']} : {lien['href']} -> texte trop court, ignoré")
                        continue
                    chemin.write_text(echantillon.en_tete_collecte() + f"{lien['href']}\n{lien['texte']}\n\n{texte}", encoding="utf-8")
                    lues += 1
                    await asyncio.sleep(2.0)  # rythme humain
                await contexte.close()
                memoriser_echecs_collecte(DOSSIER / s["id"], echecs, jour)
                total_lues += lues
                total_echecs += len(echecs)
                print(f"{s['categorie']:16} {s['nom'][:45]:45} {presentes} déjà présentes, {lues} lues sur {len(liens)}"
                      + (f", {len(liens) - len(a_lire)} disparues ou en pause" if len(a_lire) < len(liens) else ""))
        finally:
            await browser.close()
            if client is not None:
                client.close()
    print(f"\n{total_lues} pages lues à ce passage." + (f" PDF : {pdf_lus} lus, {pdf_vides} sans texte ou introuvables." if pdf else "")
          + (f" {total_echecs} liens non collectés, mémorisés dans decouverte/<source>/{ECHECS_COLLECTE} et repris à la "
             f"veille suivante (après {ECHECS_AVANT_PAUSE} jours d'essai en échec, pause de {PAUSE_JOURS} jours)."
             if total_echecs else ""))


# ---------------------------------------------------------------- entrée

def extraire_et_compter(chemin_sortie: Path, extraction: Callable[[], None]) -> int:
    """Lance l'extraction, puis rend CODE_TEXTES_EN_ECHEC si des appels au modèle ont échoué pendant ce passage, 0 sinon
    (note du 2026-11-29, point 5 : l'outil rendait 0 et le bilan de veille.cmd ne comptait pas ces échecs). Les autres
    textes sont traités quand même ; le journal dit combien de textes ont échoué et où les trouver."""
    chemin_echecs = chemin_sortie.with_name(chemin_sortie.stem + ".errors.json")
    avant = echantillon._charger_liste(chemin_echecs)
    extraction()
    du_passage = echecs_du_passage(avant, echantillon._charger_liste(chemin_echecs))
    if not du_passage:
        return 0
    ecartes = echecs_definitifs(du_passage)  # chacun déjà annoncé par un AVERTISSEMENT (noter_echec)
    print(f"{len(du_passage)} textes en échec à ce passage (appels au modèle), dont {len(ecartes)} "
          f"écarté{'s' if len(ecartes) > 1 else ''} pour toujours "
          f"({TENTATIVES_MAX} tentatives), liste dans {chemin_echecs} : code de sortie {CODE_TEXTES_EN_ECHEC}, les autres "
          "textes ont été traités")
    return CODE_TEXTES_EN_ECHEC


def main() -> int:
    from utils import ensure_utf8_stdout
    ensure_utf8_stdout()
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--collecter", action="store_true")
    parser.add_argument("--pdf", action="store_true", help="avec --collecter : lire aussi les liens PDF (pypdf, sans navigateur)")
    parser.add_argument("--extraire", action="store_true")
    parser.add_argument("--bilan", action="store_true")
    parser.add_argument("--modele", help=f"{MODELE_DEFAUT} en local, {MODELE_API_DEFAUT} avec --moteur api")
    parser.add_argument("--moteur", choices=["ollama", "api"], default=MOTEUR, help="ollama (V3, défaut) ou api (V4, payant)")
    parser.add_argument("--plafond", type=float, help="avec --moteur api : dépense cumulée maximale en euros, cumul + devis "
                                                      "accepté (défaut : le cumul déjà dépensé, aucun appel)")
    parser.add_argument("--dry-run", action="store_true", help="avec --moteur api : écrire le devis, n'appeler rien")
    parser.add_argument("--limite", type=int, help="n'extraire que les N premiers textes (essai)")
    parser.add_argument("--ids", help="identifiants de sources séparés par des virgules")
    parser.add_argument("--sans-pdf", action="store_true",
                        help="avec --extraire : pages web seulement (veille du lundi) ; en local, sortie results/extraction_veille_locale.json")
    parser.add_argument("--seulement-pdf", action="store_true",
                        help="avec --extraire en local : PDF seulement, sortie results/extraction_pdf_locale.json (chaîne de nuit)")
    args = parser.parse_args()
    modele = args.modele or (MODELE_API_DEFAUT if args.moteur == "api" else MODELE_DEFAUT)

    ids = {i.strip() for i in args.ids.split(",")} if args.ids else None
    sources = rubriques(ids)
    code = 0  # CODE_TEXTES_EN_ECHEC si des appels au modèle échouent pendant l'extraction (extraire_et_compter)

    if args.collecter:
        asyncio.run(collecter(sources, pdf=args.pdf))
    if args.extraire and args.moteur == "api":
        import extractor
        if modele not in extractor.TARIFS_USD_PAR_MTOK:
            print(f"Tarif inconnu pour {modele} : l'ajouter à extractor.TARIFS_USD_PAR_MTOK avant tout appel.", file=sys.stderr)
            return 1
        disponibles = echantillon.fiches_disponibles(sources)
        if args.sans_pdf:
            disponibles = filtrer_pdf(disponibles, pdf=False)
        fiches = textes_restants(disponibles, SORTIE_API)[:args.limite]
        caracteres = []
        for _, chemin in fiches:
            _, texte = lire_fiche(chemin)
            caracteres.append(len(texte.split("\n", 1)[1] if "\n" in texte else texte))
        cumul = echantillon.cout_cumule(modele)
        plafond = args.plafond if args.plafond is not None else cumul
        print(devis(caracteres, modele, extractor.TARIFS_USD_PAR_MTOK[modele], cumul, plafond, extractor.EURO_PAR_DOLLAR))
        if args.dry_run:
            print("Essai à blanc : aucun appel, rien d'écrit.")
            return 0
        code = extraire_et_compter(SORTIE_API, lambda: echantillon.extraire_api(
            {}, modele, args.limite, plafond, chemin_sortie=SORTIE_API, fiches=disponibles,
            metadonnees={"a_verifier": True}))
    elif args.extraire and args.seulement_pdf:
        pdf = textes_pdf_locaux(echantillon.fiches_disponibles(sources))
        print(f"Chaîne locale des PDF : {len(pdf)} textes à extraire (au plus {args.limite or 'tous'} cette nuit), modèle "
              f"{modele}, zéro euro.")
        code = extraire_et_compter(SORTIE_PDF_LOCALE, lambda: echantillon.extraire(
            sources, MOTEUR, modele, args.limite, chemin_sortie=SORTIE_PDF_LOCALE, metadonnees={"a_verifier": True},
            fiches=pdf))
    elif args.extraire and args.sans_pdf:
        # Veille du lundi en local (veille-modele-local, 2026-11-21) : fichier à part, la V3 d'octobre reste figée
        web = textes_veille_locale(echantillon.fiches_disponibles(sources))
        print(f"Veille locale : {len(web)} pages web à extraire (au plus {args.limite or 'toutes'} cette fois), modèle "
              f"{modele}, zéro euro.")
        code = extraire_et_compter(SORTIE_VEILLE_LOCALE, lambda: echantillon.extraire(
            sources, MOTEUR, modele, args.limite, chemin_sortie=SORTIE_VEILLE_LOCALE, metadonnees={"a_verifier": True},
            fiches=web))
    elif args.extraire:
        code = extraire_et_compter(SORTIE, lambda: echantillon.extraire(
            sources, MOTEUR, modele, args.limite, chemin_sortie=SORTIE, metadonnees={"a_verifier": True}))
    if args.bilan:
        nb_liens = sum(len(l) for l in liens_par_source(sources).values())
        nb_textes = len(echantillon.fiches_disponibles(sources))
        # « produites » et non « fiches » : ce nom désigne plus haut les textes à extraire (couples source, chemin),
        # un autre type pour le contrôle des types (mypy)
        produites = echantillon._charger_liste(SORTIE)
        refusees = echantillon._charger_liste(SORTIE.with_name(SORTIE.stem + "_non_aap.json"))
        echecs = echantillon._charger_liste(SORTIE.with_name(SORTIE.stem + ".errors.json"))
        print(bilan(len(sources), nb_liens, nb_textes, produites, refusees, echecs))
    if not any([args.collecter, args.extraire, args.bilan]):
        parser.print_help()
    return code


if __name__ == "__main__":
    sys.exit(main())
