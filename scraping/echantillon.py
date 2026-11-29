"""Échantillon d'extraction : des liens d'AAP découverts aux fiches AapNormalized, par trois moteurs.

Usage :
  python echantillon.py --collecter                 # texte de 5 fiches max pour 10 rubriques (navigateur)
  python echantillon.py --extraire --moteur ollama --modele mistral:7b-instruct
                                                    # fiches par le modèle local, fichier par modèle
                                                    # (results/echantillon_ollama_<modele>.json), écrit au fil de l'eau
  python echantillon.py --controler --modele mistral:7b-instruct
                                                    # comparaison automatique aux fiches de référence -> grille de contrôle
  python echantillon.py --verifier results/echantillon_claude_code.json
  python echantillon.py --estimer                   # coût API Anthropic estimé, sans appel
  python echantillon.py --rapport                   # ECHANTILLON.md à partir des résultats et de la grille de contrôle
  python echantillon.py --extraire --moteur api --modele claude-haiku-5-5 [--limite 1] [--plafond 5]
                                                    # mesure d'un modèle Anthropic sur les 45 textes de l'échantillon
                                                    # (results/echantillon_api_<modele>.json), coût réel dans logs/
  python echantillon.py --controler --moteur api --modele claude-haiku-5-5

Second tour (changement extraction-ollama-second-tour) : pour chaque texte, le modèle local répond d'abord
à la question fermée « est-ce la fiche d'un appel à projets ? » ; l'extraction n'a lieu que si oui ; les
formats (dates, montants, financeur) sont contrôlés, redemandés une fois au modèle en citant l'écart, puis
mis à null avec la marque « à relire » si l'écart persiste.

Aucun appel à l'API Anthropic n'est fait par ce script, sauf avec --moteur api (lot 0 du rapport du 2026-10-14,
instruction 17) : les 45 textes de l'échantillon seulement, deux appels par texte (question fermée puis extraction ;
trois depuis la consigne 4, qui ajoute la question du champ),
arrêt automatique avant de dépasser le plafond (--plafond, 5 euros par défaut, cumulé sur toutes les exécutions du
modèle), et seulement après l'accord écrit de Monsieur DUCOUT sur le modèle, son prix et le coût estimé.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
# Découpage du 2026-11-29 (troisième passe du niveau A, point 15 : le fichier faisait 1 058 lignes). Les fonctions pures
# et les constantes sont rangées dans cinq modules, importés ici et donc toujours lisibles par echantillon.<nom>
# (champ.py, rejeu.py, verification.py, extraction_locale.py, les tests...) :
#   consignes_extraction.py  consignes et schémas, appel du modèle local, contrôle des formats de la fiche ;
#   controle_echantillon.py  comparaison aux fiches de référence, seuil, rapport ECHANTILLON.md ;
#   couts.py                 estimation, journal des coûts, plafond ;
#   fichiers_resultats.py    lecture et écriture sûres des fichiers JSON, textes en échec ;
#   textes_collectes.py      liens à lire, lecture et nettoyage des textes, filtre avant le modèle.
# Restent ici les commandes et tout ce qui lit les chemins de l'échantillon (ICI, DOSSIER, RESULTS...) ou appelle
# appeler_ollama, cout_cumule ou poser_question_champ : les tests remplacent ces noms dans ce module
# (monkeypatch.setattr(echantillon, ...)), et une fonction déplacée lirait ceux de son propre module.
from consignes_extraction import (  # noqa: E402, F401
    CHAMPS,
    CONSIGNE,
    CONSIGNE_CHAMP,
    CONSIGNE_EST_AAP,
    DATE_ISO,
    FINANCEURS_VIDES,
    OLLAMA_URL,
    SCHEMA_CHAMP,
    SCHEMA_EST_AAP,
    SCHEMA_FICHE,
    VERSION_CONSIGNE,
    appeler_ollama,
    ecarts_format,
    indice_financeur,
    metadonnees_champ,
    neutraliser,
    normaliser_champ,
    valider_fiche,
)
from controle_echantillon import (  # noqa: E402, F401
    CHAMPS_CONTROLES,
    MOIS,
    MOTS_VIDES,
    SEUIL_FABRIQUEES,
    SEUIL_JUSTES,
    adresses_echantillon,
    comparer_fiche,
    date_dans_texte,
    fiche_juste,
    montants_cites,
    nombre_dans,
    normaliser_titre,
    rapport,
    verdict_seuil,
)
from couts import (  # noqa: E402, F401
    EURO_PAR_DOLLAR,
    JOURNAL_COUTS,
    PLAFOND_EUROS,
    PRIX_ENTREE,
    PRIX_SORTIE,
    TOKENS_SORTIE_PAR_FICHE,
    cout_cumule,
    estimation_appel_euros,
    estimer_cout,
    plafond_atteint,
)
from fichiers_resultats import (  # noqa: E402, F401
    TENTATIVES_MAX,
    _charger_liste,
    _charger_ou_signaler,
    _ecrire_json,
    echecs_definitifs,
    noter_echec,
    retirer_echec,
    serveur_injoignable,
)
from schema import AapNormalized  # noqa: E402
from textes_collectes import (  # noqa: E402, F401
    ATTENTE_PAGE_BLOQUEE_MS,
    EN_TETE_COLLECTE,
    FICHES_PAR_RUBRIQUE,
    FICHIERS_IGNORES,
    JS_TEXTE,
    MAX_CARACTERES,
    date_collecte,
    en_tete_collecte,
    filtre_avant_modele,
    liens_a_lire,
    lire_fiche,
    nettoyer_texte,
    nom_fiche,
    texte_de_la_page,
)

ICI = Path(__file__).resolve().parent
DOSSIER = ICI / "decouverte"
RESULTATS_DECOUVERTE = DOSSIER / "resultats.json"
RESULTS = ICI / "results"
CONTROLE = RESULTS / "controle_echantillon.json"
REFERENCE = RESULTS / "echantillon_claude_code.json"  # fiches validées par Monsieur DUCOUT : la référence
NON_AAP = RESULTS / "echantillon_non_aap.json"  # pages jugées hors sujet par la session
RAPPORT = ICI / "ECHANTILLON.md"

# Une rubrique par famille : celle qui a le plus de liens d'AAP.
FAMILLES = ["ars", "collectivite", "agence-nationale", "fondation", "societe-savante",
            "ministere", "europe", "etablissement", "caisse-nationale", "autre"]


def poser_question_champ(moteur: str, modele: str, texte: str, url: str, source: str) -> dict:
    """Question fermée du champ posée au texte d'une page : modèle local (schéma JSON) ou moteur api (outil forcé)."""
    if moteur == "api":
        import extractor
        return extractor.champ_aap(texte, url, CONSIGNE_CHAMP, source=source, model=modele)
    page = f"URL source : {url}\n\nTexte de la page :\n{texte}"
    return appeler_ollama(modele, [{"role": "system", "content": CONSIGNE_CHAMP}, {"role": "user", "content": page}], SCHEMA_CHAMP)


# ---------------------------------------------------------------- fonctions pures (testées)

def choisir_rubriques(resultats: dict, familles: list[str] = FAMILLES) -> list[dict]:
    """Pour chaque famille, la rubrique trouvée qui a le plus de liens d'AAP."""
    choisies = []
    for famille in familles:
        candidates = [r for r in resultats.values() if r["statut"] == "rubrique-trouvee" and r["categorie"] == famille]
        if candidates:
            choisies.append(max(candidates, key=lambda r: r["nb_liens_aap"]))
    return choisies


def nom_modele(modele: str) -> str:
    """mistral:7b-instruct -> mistral-7b-instruct (nom de fichier sûr)."""
    return re.sub(r"[^a-z0-9]+", "-", modele.lower()).strip("-")


def fichier_sortie(moteur: str, modele: str) -> Path:
    if moteur == "claude_code":
        return REFERENCE
    return RESULTS / f"echantillon_{moteur}_{nom_modele(modele)}.json"


def cle_controle(moteur: str, modele: str) -> str:
    """Clé de la grille de contrôle ; la colonne claude_code (relue à la main) n'est jamais écrasée."""
    return "claude_code_auto" if moteur == "claude_code" else f"{moteur}_{nom_modele(modele)}"


# ---------------------------------------------------------------- collecte (navigateur)

async def collecter(rubriques: list[dict]) -> None:
    from playwright.async_api import async_playwright
    from utils import accept_cookies, make_browser_context

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        try:
            for rubrique in rubriques:
                dossier = DOSSIER / rubrique["id"]
                liens = json.loads((dossier / "liens.json").read_text(encoding="utf-8"))["liens"]
                dossier_fiches = dossier / "fiches"
                dossier_fiches.mkdir(exist_ok=True)
                contexte = await make_browser_context(browser)
                page = await contexte.new_page()
                gardees = 0
                for lien in liens_a_lire(liens):
                    chemin = dossier_fiches / nom_fiche(lien["href"])
                    if chemin.exists():
                        gardees += 1
                        continue
                    try:
                        await page.goto(lien["href"], wait_until="domcontentloaded", timeout=30000)
                        await accept_cookies(page)
                        texte, bloquee = await texte_de_la_page(page)
                    except Exception as err:
                        print(f"  {rubrique['id']} : {lien['href']} -> {type(err).__name__}")
                        continue
                    if bloquee:  # rien n'est écrit : la collecte suivante réessaie (selection-des-appels)
                        print(f"  {rubrique['id']} : {lien['href']} -> page bloquée ({bloquee}), non enregistrée")
                        continue
                    if len(texte) < 200:
                        print(f"  {rubrique['id']} : {lien['href']} -> texte trop court, ignoré")
                        continue
                    chemin.write_text(en_tete_collecte() + f"{lien['href']}\n{lien['texte']}\n\n{texte}", encoding="utf-8")
                    gardees += 1
                    await asyncio.sleep(2.0)  # rythme humain
                await contexte.close()
                print(f"{rubrique['categorie']:16} {rubrique['nom'][:45]:45} {gardees} fiches")
        finally:
            await browser.close()


# ---------------------------------------------------------------- extraction

def _refus_du_filtre(refusees: list[dict], chemin_refus: Path, filtre: tuple[str, str], rel: str, url: str,
                     source: str, rang: str, nom: str) -> None:
    """Trace d'un texte écarté par filtre_avant_modele : refus écrit pour un marché public, simple message sinon."""
    if filtre[0] == "marche":
        refusees.append({"fichier": rel, "url": url, "source": source, "raison": filtre[1], "duree_s": 0.0, "filtre": True})
        _ecrire_json(chemin_refus, refusees)
        print(f"[{rang}] refusée {nom} {filtre[1]}")
    else:
        print(f"[{rang}] mise de côté {nom} : {filtre[1]}, relue à la prochaine collecte")


def fiches_disponibles(rubriques: list[dict]) -> list[tuple[dict, Path]]:
    fiches = []
    for rubrique in rubriques:
        for chemin in sorted((DOSSIER / rubrique["id"] / "fiches").glob("*.txt")):
            fiches.append((rubrique, chemin))
    return fiches


def fiches_par_adresse(resultats: dict, adresses: set[str]) -> list[tuple[dict, Path]]:
    """Textes de l'échantillon trouvés par adresse dans toutes les rubriques découvertes, un texte par adresse.

    Pourquoi (lot 0, 2026-10-14) : la sélection par famille (choisir_rubriques) a écarté la rubrique FIRAH après sa
    redécouverte, et cinq textes de référence n'étaient plus lus par la mesure api.
    """
    fiches, vues = [], set()
    for rubrique in resultats.values():
        for chemin in sorted((DOSSIER / rubrique["id"] / "fiches").glob("*.txt")):
            adresse = lire_fiche(chemin)[0]
            if adresse in adresses and adresse not in vues:
                vues.add(adresse)
                fiches.append((rubrique, chemin))
    return fiches


def question_champ_sans_echec(moteur: str, modele: str, texte: str, url: str, source: str) -> dict:
    """Pose la question du champ et renvoie les métadonnées ; un échec (réseau, modèle) donne « incertain » avec la
    raison « échec : ... » plutôt que de perdre une fiche déjà extraite."""
    try:
        reponse = poser_question_champ(moteur, modele, texte, url, source)
    except Exception as err:  # noqa: BLE001 - toute erreur du modèle ou du réseau : la fiche est conservée
        reponse = {"champ": "incertain", "raison": "échec : " + type(err).__name__ + ": " + str(err).splitlines()[0][:120]}
    return metadonnees_champ(reponse, modele, time.strftime("%Y-%m-%dT%H:%M:%S"))


def extraire(rubriques: list[dict], moteur: str, modele: str, limite: int | None,
             chemin_sortie: Path | None = None, metadonnees: dict | None = None,
             fiches: list[tuple[dict, Path]] | None = None) -> None:
    """Question fermée, extraction, contrôle des formats avec seconde chance ; écriture au fil de l'eau, reprise.

    chemin_sortie et metadonnees servent à l'extraction locale globale (extraction_locale.py) : un autre fichier
    de sortie que celui de l'échantillon, et des champs ajoutés à scrape_metadata (a_verifier). fiches sert à la
    comparaison sur 50 pages (comparaison.py) : une liste explicite de (rubrique, chemin) au lieu des textes des
    rubriques.
    """
    fiches = (fiches if fiches is not None else fiches_disponibles(rubriques))[:limite]
    RESULTS.mkdir(exist_ok=True)
    chemin_sortie = chemin_sortie or fichier_sortie(moteur, modele)
    chemin_echecs = chemin_sortie.with_name(chemin_sortie.stem + ".errors.json")
    chemin_refus = chemin_sortie.with_name(chemin_sortie.stem + "_non_aap.json")
    sortie, echecs, refusees = _charger_liste(chemin_sortie), _charger_liste(chemin_echecs), _charger_liste(chemin_refus)
    deja = ({d["scrape_metadata"]["fichier"] for d in sortie} | echecs_definitifs(echecs) | {r["fichier"] for r in refusees})
    print(f"{sum(1 for _, c in fiches if str(c.relative_to(ICI)) in deja)} pages déjà traitées sur {len(fiches)}")
    debut, nouvelles = time.time(), 0
    for i, (rubrique, chemin) in enumerate(fiches, 1):
        rel = str(chemin.relative_to(ICI))
        if rel in deja:
            continue
        url, texte = lire_fiche(chemin)
        texte = texte.split("\n", 1)[1] if "\n" in texte else texte  # saute le texte du lien
        filtre = filtre_avant_modele(chemin, url, texte)
        if filtre:
            _refus_du_filtre(refusees, chemin_refus, filtre, rel, url, rubrique["id"], f"{i}/{len(fiches)}", chemin.name)
            continue
        page = f"URL source : {url}\n\nTexte de la page :\n{texte}"
        if rubrique.get("relais"):  # même indice que le moteur api (seconde contre-vérification du 2026-11-26)
            page = f"Financeur probable : {indice_financeur(rubrique)}\n\n{page}"
        t0 = time.time()
        try:
            avis = appeler_ollama(modele, [{"role": "system", "content": CONSIGNE_EST_AAP}, {"role": "user", "content": page}], SCHEMA_EST_AAP)
            if not avis.get("est_aap"):
                refusees.append({"fichier": rel, "url": url, "source": rubrique["id"], "raison": avis.get("raison", ""),
                                 "duree_s": round(time.time() - t0, 1)})
                _ecrire_json(chemin_refus, refusees)
                if retirer_echec(echecs, rel):
                    _ecrire_json(chemin_echecs, echecs)
                print(f"[{i}/{len(fiches)}] refusée {chemin.name} {avis.get('raison', '')[:70]}")
                continue
            messages = [{"role": "system", "content": CONSIGNE}, {"role": "user", "content": page}]
            brut = appeler_ollama(modele, messages, SCHEMA_FICHE)
            ecarts, a_relire = ecarts_format(brut), False
            if ecarts:
                messages += [{"role": "assistant", "content": json.dumps(brut, ensure_ascii=False)},
                             {"role": "user", "content": "Corrige ces écarts et renvoie la fiche complète : " + " ; ".join(ecarts)}]
                brut = appeler_ollama(modele, messages, SCHEMA_FICHE)
                ecarts = ecarts_format(brut)
                if ecarts:
                    brut, a_relire = neutraliser(brut, ecarts), True
            fiche = valider_fiche(brut, url, rubrique["nom"])
        except Exception as err:
            # Message gardé à part : l'entrée d'un texte déjà en échec n'est pas la dernière de la liste (constat 21)
            erreur = type(err).__name__ + ": " + str(err).splitlines()[0][:160]
            if serveur_injoignable(err):
                # Ollama arrêté ou modèle absent (note du 2026-11-29, constat 2 b) : aucune tentative comptée, passage
                # arrêté avec un code non nul ; veille_payante arrête alors la veille et veille.cmd la compte en échec
                raise SystemExit(f"Modèle local injoignable ({erreur}) : passage arrêté au texte {i}/{len(fiches)}, "
                                 "aucune tentative comptée ; démarrer Ollama puis relancer.") from err
            noter_echec(echecs, rel, erreur)
            _ecrire_json(chemin_echecs, echecs)
            print(f"[{i}/{len(fiches)}] échec   {chemin.name} {erreur[:80]}")
            continue
        champ = question_champ_sans_echec(moteur, modele, texte, url, rubrique["id"])
        duree = round(time.time() - t0, 1)
        d = fiche.model_dump()
        d["scrape_metadata"] = {"source": rubrique["id"], "moteur": moteur, "modele": modele, "duree_s": duree,
                                "fichier": rel, "a_relire": a_relire, "ecarts": ecarts,
                                "collecte_le": date_collecte(chemin), "produite_le": time.strftime("%Y-%m-%dT%H:%M:%S"), "version_consigne": VERSION_CONSIGNE,
                                **champ, **(metadonnees or {})}
        sortie.append(d)
        nouvelles += 1
        _ecrire_json(chemin_sortie, sortie)  # écrit à chaque fiche : un arrêt ne perd rien, la relance reprend
        if retirer_echec(echecs, rel):
            _ecrire_json(chemin_echecs, echecs)
        print(f"[{i}/{len(fiches)}] ok {duree:5.0f}s  {fiche.titre[:60]}" + ("  (à relire)" if a_relire else ""))
    print(f"\n{len(refusees)} pages refusées, {len(sortie)} réussites ({nouvelles} nouvelles), {len(echecs)} échecs, "
          f"{time.time() - debut:.0f} s pour ce passage ({modele}) -> {chemin_sortie.name}")


def dater_collecte(dry_run: bool) -> int:
    """Pose collecte_le sur les fiches des fichiers de résultats lus par l'import qui n'en ont pas : date de collecte
    du texte cité dans scrape_metadata.fichier, sinon scraped_at d'un connecteur. Sauvegarde avant écriture."""
    import shutil
    from datetime import datetime
    ignores = ("echantillon_", "controle_", "validation_", "comparaison_")
    fichiers = sorted(c for c in RESULTS.glob("*.json")
                      if not c.name.startswith(ignores) and not c.name.endswith(("_non_aap.json", ".errors.json")))
    bilan, a_ecrire = {}, {}
    for chemin in fichiers:
        fiches = _charger_liste(chemin)
        if not isinstance(fiches, list) or not fiches or not isinstance(fiches[0], dict) or "url_source" not in fiches[0]:
            continue
        datees = sans = 0
        for f in fiches:
            meta = f.setdefault("scrape_metadata", {})
            if meta.get("collecte_le"):
                continue
            texte = ICI / meta["fichier"] if meta.get("fichier") else None
            if texte is not None and texte.is_file():
                meta["collecte_le"] = date_collecte(texte)
            elif meta.get("scraped_at"):
                meta["collecte_le"] = meta["scraped_at"]
            else:
                sans += 1
                continue
            datees += 1
        bilan[chemin.name] = (len(fiches), datees, sans)
        if datees:
            a_ecrire[chemin] = fiches
    for nom, (n, datees, sans) in bilan.items():
        print(f"{nom} : {n} fiches, {datees} à dater, {sans} sans texte ni scraped_at")
    if dry_run:
        print(f"Essai à blanc : {sum(d for _, d, _ in bilan.values())} fiches à dater ; rien n'a été écrit.")
        return 0
    if not a_ecrire:
        return 0
    dossier = ICI.parent / "scripts" / "sauvegardes" / f"collecte_{datetime.now().strftime('%Y-%m-%d_%H%M')}"
    dossier.mkdir(parents=True, exist_ok=True)
    for chemin, fiches in a_ecrire.items():
        shutil.copy2(chemin, dossier / chemin.name)
        _ecrire_json(chemin, fiches)
    print(f"{sum(d for _, d, _ in bilan.values())} fiches datées ; sauvegardes dans {dossier}")
    return 0


def charger_env() -> None:
    """Lit scraping/.env (clé API) comme run.py le fait avec load_dotenv(override=True), sans dépendance :
    une ligne CLE=VALEUR par variable, les lignes vides et les commentaires ignorés. La valeur n'est jamais affichée."""
    chemin = ICI / ".env"
    if not chemin.exists():
        return
    for ligne in chemin.read_text(encoding="utf-8").splitlines():
        ligne = ligne.strip()
        if ligne and not ligne.startswith("#") and "=" in ligne:
            cle, valeur = ligne.split("=", 1)
            os.environ[cle.strip()] = valeur.strip().strip('"').strip("'")


def extraire_api(resultats: dict, modele: str, limite: int | None, plafond: float,
                 adresses: set[str] | None = None, chemin_sortie: Path | None = None,
                 fiches: list[tuple[dict, Path]] | None = None, metadonnees: dict | None = None) -> None:
    """Moteur api (lot 0, instruction 17) : les 45 textes de l'échantillon, trois appels par texte depuis la consigne 4
    (question fermée, extraction, question du champ), arrêt au plafond.

    Même protocole que le modèle local (question fermée puis extraction, contrôle des formats) pour que la comparaison
    soit loyale ; pas de seconde chance payante : un écart de format est neutralisé et la fiche marquée à relire.
    Reprise comme l'extraction locale (textes déjà traités sautés), sorties par modèle, coût réel dans le journal.
    """
    import extractor
    charger_env()
    if modele not in extractor.TARIFS_USD_PAR_MTOK:
        raise SystemExit(f"Tarif inconnu pour {modele} : l'ajouter à TARIFS_USD_PAR_MTOK (extractor.py) avant tout appel.")
    # adresses et chemin_sortie : la comparaison sur 50 pages (comparaison.py) passe ses propres adresses et son
    # propre fichier ; sans eux, les 45 adresses de l'échantillon et le fichier de l'échantillon.
    # fiches et metadonnees : le passage global V4 (extraction_locale.py --moteur api, changement extraction-api-v4)
    # passe la liste des textes des rubriques confirmees et a_verifier, comme extraire() pour le modele local.
    if fiches is None:
        if adresses is None:
            adresses = adresses_echantillon(_charger_liste(REFERENCE), _charger_liste(NON_AAP))
        fiches = fiches_par_adresse(resultats, adresses)
    fiches = fiches[:limite]
    RESULTS.mkdir(exist_ok=True)
    chemin_sortie = chemin_sortie or fichier_sortie("api", modele)
    chemin_echecs = chemin_sortie.with_name(chemin_sortie.stem + ".errors.json")
    chemin_refus = chemin_sortie.with_name(chemin_sortie.stem + "_non_aap.json")
    sortie, echecs, refusees = _charger_liste(chemin_sortie), _charger_liste(chemin_echecs), _charger_liste(chemin_refus)
    deja = ({d["scrape_metadata"]["fichier"] for d in sortie} | echecs_definitifs(echecs) | {r["fichier"] for r in refusees})
    print(f"{len(fiches)} textes ({sum(1 for _, c in fiches if str(c.relative_to(ICI)) in deja)} déjà traités) ; "
          f"coût cumulé de {modele} : {cout_cumule(modele):.3f} euros ; plafond {plafond:.2f} euros")
    tarifs, nouvelles = extractor.TARIFS_USD_PAR_MTOK[modele], 0
    for i, (rubrique, chemin) in enumerate(fiches, 1):
        rel = str(chemin.relative_to(ICI))
        if rel in deja:
            continue
        url, texte = lire_fiche(chemin)
        texte = texte.split("\n", 1)[1] if "\n" in texte else texte  # saute le texte du lien
        filtre = filtre_avant_modele(chemin, url, texte)
        if filtre:
            _refus_du_filtre(refusees, chemin_refus, filtre, rel, url, rubrique["id"], f"{i}/{len(fiches)}", chemin.name)
            continue
        cumul, estimation = cout_cumule(modele), estimation_appel_euros(len(texte), tarifs, extractor.EURO_PAR_DOLLAR)
        if plafond_atteint(cumul, estimation, plafond):
            print(f"Plafond : {cumul:.3f} euros dépensés, texte suivant estimé {estimation:.3f} euros, plafond {plafond:.2f} euros. "
                  "Arrêt avant l'appel ; les fiches déjà produites sont conservées.")
            break
        t0 = time.time()
        try:
            avis = extractor.est_un_aap(texte, url, CONSIGNE_EST_AAP, source=rubrique["id"], model=modele)
            if not avis.get("est_aap"):
                refusees.append({"fichier": rel, "url": url, "source": rubrique["id"], "raison": avis.get("raison", ""),
                                 "duree_s": round(time.time() - t0, 1)})
                _ecrire_json(chemin_refus, refusees)
                if retirer_echec(echecs, rel):
                    _ecrire_json(chemin_echecs, echecs)
                print(f"[{i}/{len(fiches)}] refusée {chemin.name} {avis.get('raison', '')[:70]}")
                continue
            brut = extractor.extract_aap(texte, url, financeur_hint=indice_financeur(rubrique), source=rubrique["id"],
                                         model=modele)
            ecarts, a_relire = ecarts_format(brut), False
            if ecarts:
                brut, a_relire = neutraliser(brut, ecarts), True
            fiche = valider_fiche(brut, url, rubrique["nom"])
        except Exception as err:
            erreur = type(err).__name__ + ": " + str(err).splitlines()[0][:160]  # même raison que dans extraire()
            noter_echec(echecs, rel, erreur)
            _ecrire_json(chemin_echecs, echecs)
            print(f"[{i}/{len(fiches)}] échec   {chemin.name} {erreur[:80]}")
            continue
        champ = question_champ_sans_echec("api", modele, texte, url, rubrique["id"])
        duree = round(time.time() - t0, 1)
        d = fiche.model_dump()
        d["scrape_metadata"] = {"source": rubrique["id"], "moteur": "api", "modele": modele, "duree_s": duree, "fichier": rel,
                                "a_relire": a_relire, "ecarts": ecarts, "collecte_le": date_collecte(chemin), "produite_le": time.strftime("%Y-%m-%dT%H:%M:%S"),
                                "version_consigne": VERSION_CONSIGNE, **champ, **(metadonnees or {})}
        sortie.append(d)
        nouvelles += 1
        _ecrire_json(chemin_sortie, sortie)  # écrit à chaque fiche : un arrêt ne perd rien, la relance reprend
        if retirer_echec(echecs, rel):
            _ecrire_json(chemin_echecs, echecs)
        print(f"[{i}/{len(fiches)}] ok {duree:5.1f}s  {fiche.titre[:60]}" + ("  (à relire)" if a_relire else ""))
    print(f"\n{len(refusees)} pages refusées, {len(sortie)} réussites ({nouvelles} nouvelles), {len(echecs)} échecs ; "
          f"coût cumulé de {modele} : {cout_cumule(modele):.3f} euros -> {chemin_sortie.name}")


def controler(moteur: str, modele: str) -> None:
    """Compare les fiches produites aux fiches de référence et remplit la grille de contrôle sous la clé du modèle."""
    cle = cle_controle(moteur, modele)
    produites = _charger_liste(fichier_sortie(moteur, modele))
    reference = {f["url_source"]: f for f in _charger_liste(REFERENCE)}
    hors_sujet = {n["url"] for n in _charger_liste(NON_AAP)}
    controle = json.loads(CONTROLE.read_text(encoding="utf-8")) if CONTROLE.exists() else {}
    comparees = justes = fabriquees = sans_reference = 0
    for f in produites:
        url = f["url_source"]
        entree = controle.setdefault(url, {})
        if url in hors_sujet:
            entree[cle] = {champ: False for champ in CHAMPS_CONTROLES} | {"motif": "page hors sujet, fiche produite à tort"}
            fabriquees += 1
        elif url in reference:
            chemin_page = ICI / f.get("scrape_metadata", {}).get("fichier", "")
            texte_page = lire_fiche(chemin_page)[1] if chemin_page.is_file() else ""
            entree[cle] = comparer_fiche(f, reference[url], texte_page)
            comparees += 1
            justes += fiche_juste(entree[cle])
        else:
            sans_reference += 1
    CONTROLE.write_text(json.dumps(controle, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{comparees} fiches comparées à la référence : {justes} justes sur les quatre champs ; "
          f"{fabriquees} fabriquées à tort ; {sans_reference} sans référence ; {verdict_seuil(justes, fabriquees)} "
          f"(au moins {SEUIL_JUSTES} justes, au plus {SEUIL_FABRIQUEES} fabriquées) -> clé « {cle} »")


def verifier(chemin: Path) -> int:
    fiches = json.loads(chemin.read_text(encoding="utf-8"))
    invalides = 0
    for f in fiches:
        try:
            AapNormalized(**f)
        except Exception as err:
            invalides += 1
            print(f"invalide : {f.get('url_source', '?')} -> {str(err).splitlines()[0][:120]}")
    print(f"{len(fiches) - invalides} fiches valides, {invalides} invalide")
    return invalides


def estimer(rubriques: list[dict]) -> None:
    fiches = fiches_disponibles(rubriques)
    caracteres = sum(len(lire_fiche(chemin)[1]) for _, chemin in fiches)
    resultats = json.loads(RESULTATS_DECOUVERTE.read_text(encoding="utf-8"))
    total_liens = sum(r["nb_liens_aap"] for r in resultats.values())
    e = estimer_cout(caracteres, len(fiches))
    moyenne = caracteres / max(len(fiches), 1)
    g = estimer_cout(round(moyenne * total_liens), total_liens)
    print(f"Échantillon : {len(fiches)} fiches, {caracteres} caractères -> {e['euros']} euros")
    print(f"Ensemble des liens découverts : {total_liens} fiches -> {g['euros']} euros")
    print("Estimation, aucun appel effectué (tarifs Sonnet 4.x de extractor.py, sans cache).")


# ---------------------------------------------------------------- rapport

def charger_sorties() -> dict[str, list[dict]]:
    """Sorties par clé de contrôle : ollama (premier tour), claude_code, puis un fichier par modèle du second tour."""
    sorties = {}
    for cle, chemin in (("ollama", RESULTS / "echantillon_ollama.json"), ("claude_code", REFERENCE)):
        if chemin.exists():
            sorties[cle] = _charger_liste(chemin)
    for prefixe in ("ollama", "api"):
        for chemin in sorted(RESULTS.glob(f"echantillon_{prefixe}_*.json")):
            if chemin.name.endswith(".errors.json") or chemin.stem.endswith("_non_aap"):
                continue
            sorties[f"{prefixe}_" + chemin.stem[len(f"echantillon_{prefixe}_"):]] = _charger_liste(chemin)
    return sorties


def couts_api() -> dict[str, str]:
    """Coût réel de chaque moteur api, lu dans le journal des coûts, pour la colonne Coût du rapport."""
    couts = {}
    for chemin in sorted(RESULTS.glob("echantillon_api_*.json")):
        if chemin.name.endswith(".errors.json") or chemin.stem.endswith("_non_aap"):
            continue
        modele = chemin.stem[len("echantillon_api_"):]
        couts["api_" + modele] = f"{cout_cumule(modele):.2f} euros (journal des coûts)"
    return couts


# ---------------------------------------------------------------- entrée

def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--collecter", action="store_true")
    parser.add_argument("--extraire", action="store_true")
    parser.add_argument("--controler", action="store_true", help="comparer les fiches du modèle aux fiches de référence")
    parser.add_argument("--moteur", default="ollama", choices=["ollama", "claude_code", "api"],
                        help="claude_code sert seulement à --controler (auto-contrôle du comparateur) ; "
                             "api : modèle Anthropic sur les 45 textes de l'échantillon, sous plafond, après accord")
    parser.add_argument("--modele", default="mistral:7b-instruct")
    parser.add_argument("--plafond", type=float, default=PLAFOND_EUROS,
                        help="avec --moteur api : dépense maximale en euros, cumulée sur toutes les exécutions du modèle (défaut 5)")
    parser.add_argument("--limite", type=int, help="n'extraire que les N premières fiches (essai)")
    parser.add_argument("--verifier", metavar="FICHIER")
    parser.add_argument("--estimer", action="store_true")
    parser.add_argument("--rapport", action="store_true")
    parser.add_argument("--dater-collecte", action="store_true",
                        help="poser collecte_le sur les fiches existantes depuis la date de leur texte (fraicheur-dates-collecte)")
    parser.add_argument("--dry-run", action="store_true", help="avec --dater-collecte : afficher sans écrire")
    args = parser.parse_args()

    resultats = json.loads(RESULTATS_DECOUVERTE.read_text(encoding="utf-8"))
    rubriques = choisir_rubriques(resultats)

    if args.dater_collecte:
        return dater_collecte(args.dry_run)
    if args.collecter:
        asyncio.run(collecter(rubriques))
    if args.extraire:
        if args.moteur == "api":
            extraire_api(resultats, args.modele, args.limite, args.plafond)
        else:
            extraire(rubriques, args.moteur, args.modele, args.limite)
    if args.controler:
        controler(args.moteur, args.modele)
    if args.verifier:
        return 1 if verifier(Path(args.verifier)) else 0
    if args.estimer:
        estimer(rubriques)
    if args.rapport:
        controle = json.loads(CONTROLE.read_text(encoding="utf-8")) if CONTROLE.exists() else {}
        fiches = fiches_disponibles(rubriques)
        caracteres = sum(len(lire_fiche(c)[1]) for _, c in fiches)
        total_liens = sum(r["nb_liens_aap"] for r in resultats.values())
        estimation = None
        if fiches:
            e = estimer_cout(caracteres, len(fiches))
            g = estimer_cout(round(caracteres / len(fiches) * total_liens), total_liens)
            estimation = {"nb_fiches": len(fiches), "euros": e["euros"], "euros_global": g["euros"], "total_liens": total_liens}
        chemin_non_aap = RESULTS / "echantillon_non_aap.json"
        non_aap = json.loads(chemin_non_aap.read_text(encoding="utf-8")) if chemin_non_aap.exists() else []
        RAPPORT.write_text(rapport(charger_sorties(), controle, estimation, non_aap, couts_api()), encoding="utf-8")
        print(f"Rapport écrit : {RAPPORT.name}")
    if not any([args.collecter, args.extraire, args.controler, args.verifier, args.estimer, args.rapport]):
        parser.print_help()
    return 0


if __name__ == "__main__":
    sys.exit(main())
