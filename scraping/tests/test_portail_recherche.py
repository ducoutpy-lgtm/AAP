"""Tests des fonctions pures du connecteur appelsprojetsrecherche.fr (sans réseau)."""
import json
import sys
from datetime import date
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import portail_recherche as pr  # noqa: E402

CSV = (
    '﻿Partenaire;Titre;Description;"Date de publication";"Date d\'ouverture";"Date de clôture";"Lien de l\'appel à projets";"Date de mise à jour sur le portail"\n'
    '﻿INCa;ZEROEXPO;"Appel à projets sur l\'exposition";21/10/2026 11:00;26/10/2026 10:00;24/11/2026 17:00;https://www.appelsprojetsrecherche.fr/appel/zeroexpo;21/10/2026 11:00\n'
    'ANR;;"Ligne sans titre";21/10/2026 11:00;;;https://www.appelsprojetsrecherche.fr/appel/x;\n'
    'Anses;"Radiofréquences et santé";"Sans dates";;;;https://www.appelsprojetsrecherche.fr/appel/rf;\n'
)


def test_fiche_depuis_ligne_dates_et_bom():
    lignes = pr.lignes_du_csv(CSV)
    fiche = pr.fiche_depuis_ligne(lignes[0], "2026-10-21T15:00:00+00:00")
    assert fiche["titre"] == "ZEROEXPO" and fiche["financeur"] == "INCa"
    assert fiche["date_ouverture"] == "2026-10-26" and fiche["date_cloture"] == "2026-11-24"
    assert fiche["url_source"] == "https://www.appelsprojetsrecherche.fr/appel/zeroexpo"
    assert fiche["scrape_metadata"]["source"] == "appelsprojetsrecherche-fr" and fiche["scrape_metadata"]["moteur"] == "csv"


def test_ligne_sans_titre_ignoree_et_dates_vides():
    lignes = pr.lignes_du_csv(CSV)
    assert pr.fiche_depuis_ligne(lignes[1], "x") is None
    sans_dates = pr.fiche_depuis_ligne(lignes[2], "x")
    assert sans_dates["date_cloture"] is None and sans_dates["date_ouverture"] is None


def test_resume_compte_les_ouvertes():
    lignes = pr.lignes_du_csv(CSV)
    fiches = [f for f in (pr.fiche_depuis_ligne(l, "x") for l in lignes) if f]
    r = pr.resume(fiches, date(2026, 12, 1))
    assert r["fiches"] == 2 and r["ouvertes"] == 1  # ZEROEXPO close le 24 novembre, la fiche sans date reste ouverte
    assert r["par_partenaire"] == {"INCa": 1, "Anses": 1}
    assert pr.date_iso("n'importe quoi") is None


# Troisième passe du niveau A, point 4 de la note du 2026-11-29 (choix D11) : le connecteur réécrivait chaque lundi tout
# son fichier et perdait le champ, le contrôle et la qualification déjà calculés (130 fiches sans champ le 2026-11-26).
ENRICHI = {"champ": "sante", "champ_raison": "exposition", "champ_modele": "claude-haiku-5-5",
           "champ_le": "2026-10-21T15:50:39", "champ_source": "fiche", "verification": {"douteux": []},
           "qualification": {"type_appel": "appel-a-projets"}}


def _fiches():
    return [f for f in (pr.fiche_depuis_ligne(l, "2026-11-30T07:00:00+00:00") for l in pr.lignes_du_csv(CSV)) if f]


def test_relance_conserve_champ_controle_et_qualification():
    ancienne = pr.fiche_depuis_ligne(pr.lignes_du_csv(CSV)[0], "2026-10-21T13:50:00+00:00")
    ancienne["scrape_metadata"].update(ENRICHI)
    fusion = pr.conserver_enrichissements(_fiches(), [ancienne])
    assert {k: fusion[0]["scrape_metadata"][k] for k in ENRICHI} == ENRICHI
    assert fusion[0]["scrape_metadata"]["scraped_at"] == "2026-11-30T07:00:00+00:00"  # le reste vient de la relecture
    assert "champ" not in fusion[1]["scrape_metadata"]  # fiche nouvelle : classée par la chaîne


def test_texte_change_enrichissements_non_repris():
    """Le portail réutilise parfois une adresse pour un autre appel (1-anr-2010, 2026-11) : le champ, le contrôle et
    la qualification portent sur l'ancien texte, ils ne sont pas repris et la fiche repasse par la chaîne."""
    ancienne = pr.fiche_depuis_ligne(pr.lignes_du_csv(CSV)[0], "x")
    ancienne["description"] = "Ancienne description"
    ancienne["scrape_metadata"].update(ENRICHI)
    assert "champ" not in pr.conserver_enrichissements(_fiches(), [ancienne])[0]["scrape_metadata"]


def _lancer(tmp_path, monkeypatch):
    export = tmp_path / "export.csv"
    export.write_text(CSV, encoding="utf-8")
    monkeypatch.setattr(pr, "ICI", tmp_path)
    monkeypatch.setattr(pr, "SORTIE", tmp_path / "results" / "appelsprojetsrecherche.json")
    monkeypatch.setattr(sys, "argv", ["portail_recherche.py", "--fichier", str(export)])
    return pr.SORTIE


def test_veille_garde_les_enrichissements_du_fichier_existant(tmp_path, monkeypatch):
    sortie = _lancer(tmp_path, monkeypatch)
    ancienne = pr.fiche_depuis_ligne(pr.lignes_du_csv(CSV)[0], "2026-10-21T13:50:00+00:00")
    ancienne["scrape_metadata"].update(ENRICHI)
    sortie.parent.mkdir()
    sortie.write_text(json.dumps([ancienne], ensure_ascii=False), encoding="utf-8")
    assert pr.main() == 0
    fiches = json.loads(sortie.read_text(encoding="utf-8"))
    assert len(fiches) == 2 and fiches[0]["scrape_metadata"]["champ"] == "sante"
    assert fiches[0]["scrape_metadata"]["qualification"] == {"type_appel": "appel-a-projets"}


def test_ecriture_coupee_laisse_l_ancien_fichier(tmp_path, monkeypatch):
    """Une coupure pendant l'écriture (veille arrêtée, courant coupé) laissait un fichier tronqué, illisible lundi
    suivant : écriture dans un fichier temporaire, puis remplacement d'un coup (point 4, choix D11)."""
    sortie = _lancer(tmp_path, monkeypatch)
    sortie.parent.mkdir()
    sortie.write_text("[]", encoding="utf-8")
    ecrire = Path.write_text

    def coupure(self, texte, *a, **k):
        ecrire(self, texte[: len(texte) // 2], *a, **k)
        raise OSError("coupure de courant simulée")
    monkeypatch.setattr(Path, "write_text", coupure)
    with pytest.raises(OSError):
        pr.main()
    assert json.loads(sortie.read_text(encoding="utf-8")) == []
