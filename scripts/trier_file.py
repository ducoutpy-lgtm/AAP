"""Tri automatique de la file « à valider » (changement OpenSpec tri-automatique-file, 2026-11-18).

Décision de Monsieur DUCOUT du 2026-11-18 : « tu dois me proposer uniquement les fiches où il y a un doute ». Pour chaque
fiche « Proposée » :
  - doublon d'une autre fiche (publiée ou dans la file) : rejetée, la fiche gardée est choisie par doublons.a_garder ;
    jamais un appel saisi par un financeur, laissé « Proposée » avec le doublon possible en motif ; jamais au profit
    d'une fiche gardée elle-même douteuse (ni publiée et validée, ni publiée par ce tri) : les deux restent à relire ;
  - aucun motif de doute : publiée, validation « validee » par « contrôle du modèle (tri automatique) » ;
  - au moins un motif : reste « Proposée », motifs écrits dans validation.commentaire (affichés dans /admin/aaps).
Une fiche relue par Monsieur DUCOUT n'est jamais touchée. Essai à blanc par défaut ; --reel écrit après sauvegarde.

    python scripts/trier_file.py           # essai à blanc : décompte et listes
    python scripts/trier_file.py --reel    # écriture, sauvegarde dans scripts/sauvegardes/tri_file_<date>.json
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from datetime import date, datetime, timezone
from pathlib import Path

ICI = Path(__file__).resolve().parent
sys.path.insert(0, str(ICI))
sys.path.insert(0, str(ICI.parent / "scraping"))
import doublons  # noqa: E402
from champ import DANS_LE_CHAMP  # noqa: E402
from import_to_firestore import DEFAULT_KEY, RELECTEUR, SCRAPED_FINANCEUR_ID, etiqueter  # noqa: E402

PAR = "contrôle du modèle (tri automatique)"
SAUVEGARDES = ICI / "sauvegardes"

# Changement assouplir-tri-file (décision de Monsieur DUCOUT du 2026-12-07, « Oui, les trois ») :
# - portails officiels aux données structurées : leurs fiches ne sont pas retenues pour « jamais contrôlée » ;
# - mot de santé dans le titre : lève « champ incertain », jamais « hors champ » (limite : « One Health » passe aussi).
PORTAILS_OFFICIELS = frozenset({"portail-funding-tenders-commission-europeenne", "appelsprojetsrecherche-fr"})
MOTS_SANTE = re.compile(r"\b(sante|soins?|medical|medicale|medicaux|medico-sociale?|medico-sociaux|hopital|hopitaux|"
                        r"hospitalier|hospitaliere|patients?|clinique|cliniques|health|healthcare|medical|clinical)\b")


def titre_de_sante(titre: str | None) -> bool:
    sans_accents = unicodedata.normalize("NFKD", titre or "").encode("ascii", "ignore").decode().lower()
    return bool(MOTS_SANTE.search(sans_accents))


def date_ouverture_douteuse(f: dict) -> bool:
    ver = (f.get("scrapeMetadata") or {}).get("verification") or {}
    return "date_ouverture" in (ver.get("douteux") or [])


def saisi_par_un_financeur(f: dict) -> bool:
    """Appel saisi par un financeur : source « manual », ou financeurId présent et autre que celui des fiches collectées.
    Le champ source peut manquer (appel créé par le SDK, relecture du 2026-11-25, constat 6) ; financeurId, lui, vaut
    l'uid de l'auteur à la création et ne change plus (firestore.rules). Une fiche sans financeurId n'en est pas un."""
    return f.get("source") == "manual" or f.get("financeurId") not in (None, SCRAPED_FINANCEUR_ID)


def motifs_de_doute(f: dict, maintenant: datetime) -> list[str]:
    """Motifs qui envoient la fiche à Monsieur DUCOUT ; liste vide = fiche sûre (fonction pure). Un doute sur la seule
    description ne compte pas : la fiche renvoie toujours à l'annonce officielle."""
    sm = f.get("scrapeMetadata") or {}
    ver = sm.get("verification")
    # Appel saisi par un financeur : toujours validé par l'administrateur (plan niveau A, lot 1.2, 2026-11-24)
    motifs = ["saisi par un financeur"] if saisi_par_un_financeur(f) else []
    # Fiche collectée jamais qualifiée (note du 2026-11-29, constat 3 ; règle D6, appliquée jusqu'ici à la main par
    # --douter) : publiée, elle serait validée et ses étiquettes protégées contre le hors champ d'une qualification
    # suivante. Bloc qualification écrit par l'import (appliquer_qualification) ou par l'application
    if not motifs and not f.get("qualification") and not sm.get("qualification"):
        motifs.append("jamais qualifiée")
    if not ver:
        if sm.get("source") not in PORTAILS_OFFICIELS:
            motifs.append("jamais contrôlée")
    else:
        if ver.get("estUnAppel") is False:
            motifs.append("pas un appel selon le contrôle")
        # Date d'ouverture : un doute sur elle seule ne bloque plus, elle est effacée à la publication
        douteux = sorted(x for x in (ver.get("douteux") or []) if x not in ("description", "date_ouverture"))
        if douteux:
            motifs.append("doute du contrôle : " + ", ".join(douteux))
    champ = sm.get("champ")
    if champ == "hors-champ":
        motifs.append("hors champ")
    elif "hors-champ" in (f.get("tags") or []):
        # Hors champ posé par la qualification après un premier import (note du 2026-11-29, point 6) : sur un document
        # existant, l'import ne réécrit ni status ni validation et scrapeMetadata.champ garde le premier classement ;
        # seule l'étiquette en garde la trace (même règle que horsChamp dans app/src/utils/relecture.ts)
        motifs.append("hors champ (qualification)")
    elif champ not in DANS_LE_CHAMP and not titre_de_sante(f.get("title")):
        motifs.append("champ incertain")
    cloture = f.get("deadline")
    # Jours du calendrier : appel ouvert tout son dernier jour (règle commune avec l'import, l'application et le courriel,
    # décision 38 du 2026-11-24 ; relecture du 2026-11-25, constat 22)
    if cloture and cloture.astimezone(timezone.utc).date() < maintenant.astimezone().date():
        motifs.append("appel clos")
    # Doute noté par une séance (--douter) : il reste un motif tant que Monsieur DUCOUT n'a pas tranché dans /admin/aaps,
    # dont le verdict remplace tout le bloc validation (relecture critique du 2026-12-01, securite 10)
    doute = (f.get("validation") or {}).get("douteSeance")
    if doute:
        motifs.append(f"doute de la séance : {doute}")
    return motifs


def decisions(file: list[tuple[str, dict]], groupes: list[list[tuple[str, dict]]], garder,
              maintenant: datetime) -> dict[str, tuple[str, str]]:
    """{identifiant: (action, motif)} pour les fiches de la file : « rejeter » (doublon), « publier » ou « laisser »
    (fonction pure ; garder(groupe) -> (identifiant gardé, raison))."""
    relue = lambda d: (d.get("validation") or {}).get("par") == RELECTEUR  # noqa: E731
    dans_la_file = {i for i, _ in file}

    def sure(i: str, d: dict) -> bool:
        """Fiche gardée publiée et validée, ou publiée par ce même tri (dans la file, non relue, sans motif de doute)."""
        if d.get("status") == "published" and (d.get("validation") or {}).get("statut") == "validee":
            return True
        return i in dans_la_file and not relue(d) and not motifs_de_doute(d, maintenant)

    resultat: dict[str, tuple[str, str]] = {}
    for groupe in groupes:
        garde, raison = garder(groupe)
        gardee = dict(groupe)[garde]
        gardee_sure = sure(garde, gardee)
        for i, d in groupe:
            if i != garde and i in dans_la_file and not relue(d):
                # Appel saisi par un financeur : seul l'administrateur le rejette, même pris pour un doublon (plan niveau
                # A, lot 1.2 ; relecture du 2026-11-25, constat 16 : il était archivé sans avoir été vu)
                if saisi_par_un_financeur(d):
                    resultat[i] = ("laisser", f"À relire : saisi par un financeur, doublon possible de {garde}")
                    continue
                # Rejet seulement si la fiche ressemble directement à la fiche gardée : un groupe se forme par ricochet
                # (A ~ C, C ~ B), et B pouvait être un autre axe du même programme (corrections-chaine-du-lundi 1.7)
                if not doublons.meme_appel(d, gardee):
                    resultat[i] = ("laisser", f"À relire : rapprochée de {garde} par une autre fiche, sans lui ressembler")
                # Fiche gardée elle-même douteuse : si Monsieur DUCOUT la rejetait, l'appel disparaissait avec le doublon
                # archivé (relecture critique du 2026-12-01, donnees-rgpd 7) ; les deux restent à relire
                elif not gardee_sure:
                    resultat[i] = ("laisser", f"À relire : doublon possible de {garde} ({raison}), fiche gardée à relire")
                else:
                    resultat[i] = ("rejeter", f"doublon de {garde} ({raison})")
    for i, d in file:
        if i in resultat or relue(d):
            continue
        motifs = motifs_de_doute(d, maintenant)
        resultat[i] = ("laisser", "À relire : " + " ; ".join(motifs)) if motifs else ("publier", "")
    return resultat


def changements_publication(d: dict, jour: str, maintenant: datetime) -> dict:
    """Écriture d'une fiche publiée par le tri (fonction pure). Une date d'ouverture jugée douteuse par le contrôle est
    effacée : la fiche est publiée sans elle (changement assouplir-tri-file)."""
    changes: dict = {"status": "published", "publishedAt": maintenant, "tags": etiqueter(d.get("tags") or [], "validee"),
                     "validation": {"statut": "validee", "par": PAR, "date": jour,
                                    "commentaire": "contrôlée par le modèle, aucun doute relevé"}}
    if date_ouverture_douteuse(d):
        changes["startDate"] = None
        if d.get("qualification"):
            changes["qualification.dateOuverture"] = None
    return changes


def appliquer_doutes(dec: dict[str, tuple[str, str]], ids: list[str], raison: str) -> dict[str, str]:
    """Option --douter : les fiches nommées que le tri publiait ou laissait restent à relire, avec la raison du doute
    ajoutée au motif ; rend {identifiant: raison} à écrire dans validation.douteSeance, pour que le doute dure au-delà
    de ce passage (relecture critique du 2026-12-01, securite 10 ; modifie dec)."""
    doutes = {i: raison for i in ids if dec.get(i, ("",))[0] in ("publier", "laisser")}
    for i in doutes:
        motifs = [dec[i][1].removeprefix("À relire : ")] if dec[i][0] == "laisser" else []
        dec[i] = ("laisser", "À relire : " + " ; ".join(motifs + [f"doute de la séance : {raison}"]))
    return doutes


def decisions_de_la_seance(file: list[tuple[str, dict]], groupes: list[list[tuple[str, dict]]], garder,
                           maintenant: datetime, ids: list[str], raison: str
                           ) -> tuple[dict[str, tuple[str, str]], dict[str, str]]:
    """(décisions, doutes) du passage : le doute de la séance (--douter) est posé sur les fiches avant de juger les
    doublons, sinon la fiche gardée doutée passait pour sûre et son doublon était archivé (relecture adverse du
    2026-12-01, problème 2 ; fonction pure)."""
    marquees = {i for i, d in file if i in ids and (d.get("validation") or {}).get("par") != RELECTEUR}

    def marquer(f: tuple[str, dict]) -> tuple[str, dict]:
        i, d = f
        return (i, {**d, "validation": {**(d.get("validation") or {}), "douteSeance": raison}}) if i in marquees else f

    dec = decisions([marquer(f) for f in file], [[marquer(f) for f in g] for g in groupes], garder, maintenant)
    doutes = {i: raison for i in ids if i in marquees and dec[i][0] == "laisser"}
    # Fiche doutée laissée comme doublon possible : le motif de doublon ne cite pas encore le doute de la séance
    appliquer_doutes(dec, [i for i in doutes if "doute de la séance" not in dec[i][1]], raison)
    return dec, doutes


def selection(docs: list[tuple[str, dict]]) -> tuple[list[tuple[str, dict]], list[tuple[str, dict]]]:
    """(fiches comparées pour les doublons, file à trier) (fonction pure). La file : les fiches « Proposée » encore en
    brouillon ou publiées, jamais une fiche archivée ou clôturée à la main dans /admin/aaps, qui garde « Proposée » mais
    que le tri republiait (corrections-chaine-du-lundi 1.1, 2026-11-22). Les fiches publiées servent aux doublons."""
    proposee = lambda d: (d.get("validation") or {}).get("statut") == "proposee" and d.get("status") in ("draft", "published")
    fiches = [(i, d) for i, d in docs if proposee(d) or (d.get("status") == "published")]
    return fiches, [(i, d) for i, d in fiches if proposee(d)]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--reel", action="store_true", help="écrire en base (sauvegarde d'abord)")
    parser.add_argument("--key", default=str(DEFAULT_KEY))
    parser.add_argument("--douter", default="", help="identifiants séparés par des virgules : fiches que la séance garde "
                                                       "dans la file après lecture de l'essai à blanc")
    parser.add_argument("--raison", default="pas un appel de financement ouvert ?",
                        help="raison du doute de la séance, écrite dans validation.douteSeance des fiches de --douter")
    args = parser.parse_args()

    import firebase_admin
    import registre
    from firebase_admin import credentials, firestore

    if not firebase_admin._apps:
        firebase_admin.initialize_app(credentials.Certificate(args.key))
    col = firestore.client().collection("aap")
    relais = {s["id"] for s in registre.charger() if s.get("relais")}
    fiches, file = selection([(doc.id, doc.to_dict()) for doc in col.stream()])
    maintenant = datetime.now(timezone.utc)
    dec, doutes = decisions_de_la_seance(file, doublons.groupes_file(fiches), lambda g: doublons.a_garder(g, relais),
                                         maintenant, list(filter(None, args.douter.split(","))), args.raison)
    par_id = dict(file)
    for action in ("rejeter", "publier", "laisser"):
        ids = [i for i, (a, _) in dec.items() if a == action]
        print(f"\n{action} : {len(ids)}")
        for i in ids:
            print(f"  {i} | {(par_id[i].get('title') or '')[:70]} | {dec[i][1]}")
    if not args.reel:
        print("\nEssai à blanc : rien n'a été écrit.")
        return 0

    SAUVEGARDES.mkdir(exist_ok=True)
    sauvegarde = SAUVEGARDES / f"tri_file_{maintenant:%Y-%m-%d_%H%M}.json"
    sauvegarde.write_text(json.dumps({i: {"status": par_id[i].get("status"), "validation": par_id[i].get("validation"),
                                          "tags": par_id[i].get("tags")} for i in dec}, ensure_ascii=False, default=str),
                          encoding="utf-8")
    jour = date.today().isoformat()
    lot = firestore.client().batch()
    for n, (i, (action, motif)) in enumerate(dec.items(), 1):
        d = par_id[i]
        if action == "publier":
            changes = changements_publication(d, jour, maintenant)
        elif action == "rejeter":
            changes = {"status": "archived", "tags": etiqueter(d.get("tags") or [], "rejetee"),
                       "validation": {"statut": "rejetee", "par": PAR, "date": jour, "commentaire": motif}}
        else:
            changes = {"validation.commentaire": motif, **({"validation.douteSeance": doutes[i]} if i in doutes else {})}
        lot.update(col.document(i), changes)
        if n % 400 == 0:
            lot.commit()
            lot = firestore.client().batch()
    lot.commit()
    print(f"\n{len(dec)} fiches écrites ; sauvegarde {sauvegarde}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
