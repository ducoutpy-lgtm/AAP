"""Tests de scripts/nettoyer_selection.py (selection-des-appels, 2026-11-26) : fonctions pures, aucun Firestore."""
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(RACINE / "scripts"))
sys.path.insert(0, str(RACINE / "scraping"))
import import_to_firestore as imp  # noqa: E402
import nettoyer_selection as ns  # noqa: E402

ECRAN = "Vérification de sécurité en cours. Ce site vérifie que vous n’êtes pas un bot."


def test_textes_bloques_et_entrees_retirees(tmp_path):
    fiches = tmp_path / "decouverte" / "grand-est" / "fiches"
    fiches.mkdir(parents=True)
    (fiches / "a.txt").write_text("# collecte_le 2026-11-16T11:21:40\nhttps://www.grandest.fr/x\nlien\n\n" + ECRAN, encoding="utf-8")
    (fiches / "b.txt").write_text("https://www.grandest.fr/y\nlien\n\nAppel à projets santé mentale, dépôt avant le 31/12.",
                                  encoding="utf-8")
    assert [p.name for p in ns.textes_bloques(tmp_path / "decouverte")] == ["a.txt"]
    entrees = [{"scrape_metadata": {"fichier": "decouverte\\grand-est\\fiches\\a.txt"}, "titre": "Pacte"},
               {"fichier": "decouverte/grand-est/fiches/a.txt", "raison": "refus"},
               {"scrape_metadata": {"fichier": "decouverte\\grand-est\\fiches\\b.txt"}, "titre": "Santé mentale"}]
    restent = ns.sans_entrees(entrees, {"decouverte/grand-est/fiches/a.txt"})
    assert [e.get("titre") for e in restent] == ["Santé mentale"]


def _doc(**k):
    base = {"title": "t", "description": "Appel.", "externalUrl": "https://www.exemple.fr/appel", "status": "published",
            "financeurName": "ARS Bretagne", "validation": {"statut": "validee", "par": "claude-haiku-5-5"},
            "scrapeMetadata": {"source": "ars-bretagne", "financeurExtrait": "ARS Bretagne"}}
    return {**base, **k}


def test_plan_de_la_base():
    medicen = _doc(title="Appel A Projets France 2030 : « Première Usine »",
                   financeurName="Medicen Paris Region – appels à projets (dans le cadre du plan France 2030)",
                   scrapeMetadata={"source": "medicen-paris-region",
                                   "financeurExtrait": "Medicen Paris Region – appels à projets (dans le cadre du plan France 2030)"})
    docs = [
        ("prado", _doc(externalUrl="https://marchespublics.ampmetropole.fr/?page=x&id=510860")),
        ("urbanisme", _doc(description="La page source affichait uniquement un écran de vérification de sécurité (protection anti-bots).")),
        ("deja", _doc(externalUrl="https://marchespublics.ampmetropole.fr/?id=2", status="archived",
                      validation={"statut": "rejetee", "par": "x"})),
        ("relue", _doc(externalUrl="https://marchespublics.ampmetropole.fr/?id=3", validation={"statut": "validee", "par": imp.RELECTEUR})),
        ("medicen", medicen),
        ("normale", _doc()),
    ]
    # Financeur corrigé par la relecture du 2026-11-26 (EIT Health sur une fiche de Biotech Santé Bretagne) : jamais réécrit
    docs.append(("eit", _doc(financeurName="EIT Health", scrapeMetadata={
        "source": "biotech-sante-bretagne", "financeurExtrait": "Biotech Santé Bretagne – appels à projets"})))
    plan, relues = ns.plan_base(docs, imp.EMETTEURS, imp.FINANCEURS, "2026-11-27", {"eit": {"financeur": "EIT Health"}})
    par_id = {p["id"]: p for p in plan}
    assert set(par_id) == {"prado", "urbanisme", "medicen"} and relues == ["relue"]
    assert par_id["prado"]["changements"]["status"] == "archived"
    assert par_id["prado"]["changements"]["validation"]["commentaire"] == "marché public"
    assert par_id["urbanisme"]["changements"]["validation"]["commentaire"] == "page bloquée à la collecte"
    assert par_id["medicen"]["changements"] == {"financeurName": "France 2030 (État)"}


# ---------------------------------------------------------------- encart répété (changement encart-repete, 2026-11-29)

def _encart(chemin, **k):
    titre = "Appel à projet : Prévention des violences dès le plus jeune âge"
    champs = {"title": titre, "externalUrl": f"https://promotion-sante-occitanie.org/{chemin}/",
              "deadline": "2027-02-24T00:00:00+00:00", "status": "draft",
              "validation": {"statut": "a_corriger", "par": "import"}}
    return (f"id-{chemin}", _doc(**{**champs, **k}))


def test_plan_de_la_base_archive_l_encart_repete():
    docs = [_encart("appel-a-projet-acces-au-sport"), _encart("mecenat-pour-le-handicap"),
            _encart("appel-a-projet-prevention-des-violences-des-le-plus-jeune-age"),
            _encart("deja-rejetee", status="archived", validation={"statut": "rejetee", "par": "tri"}),
            _encart("relue", validation={"statut": "a_corriger", "par": imp.RELECTEUR})]
    plan, relues = ns.plan_base(docs, {}, {}, "2026-11-29")
    assert sorted(p["id"] for p in plan) == ["id-appel-a-projet-acces-au-sport", "id-mecenat-pour-le-handicap"]
    assert all(p["changements"]["status"] == "archived" and p["changements"]["validation"]["statut"] == "rejetee"
               and "encart" in p["changements"]["validation"]["commentaire"] for p in plan)
    assert relues == ["id-relue"]


def test_plan_de_la_base_compte_les_fiches_deja_archivees_du_groupe():
    # Relecture du 2026-11-29 (D3 de design.md, « le nettoyage voit toute la base ») : une nouvelle page de l'encart
    # arrive seule par la veille ; le groupe n'atteint trois adresses qu'avec les fiches déjà archivées et rejetées
    rejet = {"statut": "rejetee", "par": imp.PAR_NETTOYAGE, "commentaire": imp.COMMENTAIRE_ENCART}
    docs = [_encart("fonds-durgence", status="archived", validation=rejet),
            _encart("appel-a-projet-acces-a-la-sante", status="archived", validation=rejet),
            _encart("nouvelle-page"),
            _encart("appel-a-projet-prevention-des-violences-des-le-plus-jeune-age")]
    plan, relues = ns.plan_base(docs, {}, {}, "2026-11-29")
    assert [p["id"] for p in plan] == ["id-nouvelle-page"] and relues == []


# ------------------------------ fiches qui ne sont pas des financements (piste 1 de docs/DIAGNOSTICS_TYPES.md, D19)

def test_plan_de_la_base_rejette_les_fiches_qui_ne_sont_pas_des_financements():
    liste = {"cdu": {"raison": "désignation de représentants des usagers"}, "deja": {"raison": "agrément"},
             "relue": {"raison": "appel à communications"}}
    docs = [("cdu", _doc(title="Commission des usagers : désignation des représentants des usagers")),
            ("deja", _doc(status="archived", validation={"statut": "rejetee", "par": "x"})),
            ("relue", _doc(validation={"statut": "validee", "par": imp.RELECTEUR})),
            ("normale", _doc())]
    plan, relues = ns.plan_base(docs, {}, {}, "2026-11-30", non_financement=liste)
    # La fiche relue par Monsieur DUCOUT n'est jamais écrite, celle déjà rejetée n'est pas réécrite
    assert [p["id"] for p in plan] == ["cdu"] and relues == ["relue"]
    rejet = {"statut": "rejetee", "par": imp.PAR_NETTOYAGE, "date": "2026-11-30", "commentaire": "pas un financement"}
    assert plan[0]["changements"] == {"status": "archived", "validation": rejet}
    # Le rejet tient au ré-import suivant (seuls les rejets « page bloquée » et « encart » sont levés par l'import)
    assert not imp.rejet_du_nettoyage_leve({"validation": rejet, "title": "x"}, {"title": "x", "externalUrl": "u"})


def test_liste_des_fiches_qui_ne_sont_pas_des_financements():
    import json
    liste = json.loads(ns.NON_FINANCEMENT.read_text(encoding="utf-8"))
    assert len(liste) == 14
    assert all(i.startswith("scraped-") and e["raison"] and e["titre"] for i, e in liste.items())
