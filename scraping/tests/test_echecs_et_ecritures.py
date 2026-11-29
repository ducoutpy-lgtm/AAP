"""Plan niveau A, lot 2.2 (2026-11-24) : un texte en échec (panne passagère d'Ollama) était écarté pour toujours ; un
fichier de résultats coupé pendant son écriture bloquait la veille suivante."""
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import echantillon as e  # noqa: E402


def test_un_echec_est_retente_jusqu_a_trois_fois():
    echecs = []
    e.noter_echec(echecs, "a.txt", "TimeoutError: timed out")
    e.noter_echec(echecs, "a.txt", "TimeoutError: timed out")
    assert echecs == [{"fichier": "a.txt", "erreur": "TimeoutError: timed out", "tentatives": 2}]
    assert "a.txt" not in e.echecs_definitifs(echecs)
    e.noter_echec(echecs, "a.txt", "URLError: refused")
    assert "a.txt" in e.echecs_definitifs(echecs)
    # Échecs enregistrés avant cette règle (sans compteur) : une tentative, donc retentés
    assert e.echecs_definitifs([{"fichier": "ancien.txt", "erreur": "x"}]) == set()


def test_textes_restants_reprend_les_echecs_non_definitifs(tmp_path, monkeypatch):
    import extraction_locale as x
    monkeypatch.setattr(x, "ICI", tmp_path)
    fiches = tmp_path / "decouverte" / "s" / "fiches"
    fiches.mkdir(parents=True)
    a, b = fiches / "a.txt", fiches / "b.txt"
    a.write_text("https://x/a\ntexte", encoding="utf-8")
    b.write_text("https://x/b\ntexte", encoding="utf-8")
    sortie = tmp_path / "results" / "sortie.json"
    sortie.parent.mkdir()
    (tmp_path / "results" / "sortie.errors.json").write_text(json.dumps([
        {"fichier": str(a.relative_to(tmp_path)), "erreur": "TimeoutError", "tentatives": 1},
        {"fichier": str(b.relative_to(tmp_path)), "erreur": "TimeoutError", "tentatives": 3}]), encoding="utf-8")
    assert [c for _, c in x.textes_restants([({}, a), ({}, b)], sortie)] == [a]


def test_ecriture_sans_fichier_coupe(tmp_path, monkeypatch):
    chemin = tmp_path / "fiches.json"
    e._ecrire_json(chemin, [{"ancien": True}])

    def coupure(*_a, **_k):
        raise OSError("coupure de courant simulée")
    monkeypatch.setattr(e.os, "replace", coupure)
    with pytest.raises(OSError):
        e._ecrire_json(chemin, [{"nouveau": True}])
    assert json.loads(chemin.read_text(encoding="utf-8")) == [{"ancien": True}]


def test_fichier_illisible_arrete_avec_un_message_clair(tmp_path):
    chemin = tmp_path / "fiches.json"
    chemin.write_text('[{"titre": "coup', encoding="utf-8")
    with pytest.raises(ValueError, match="illisible"):
        e._charger_liste(chemin)


def test_un_seul_journal_des_couts_quel_que_soit_le_dossier_de_lancement():
    """Plan niveau A, lot 2.3 (2026-11-24) : extractor écrivait dans logs/ relatif au dossier de lancement, le plafond
    lisait scraping/logs/ : une dépense lancée d'ailleurs échappait au plafond."""
    import analyze_costs
    import extractor
    assert extractor.COST_LOG_FILE.is_absolute()
    assert extractor.COST_LOG_FILE == e.JOURNAL_COUTS == analyze_costs.LOG_FILE


def test_echecs_du_passage_compte_les_nouveaux_et_les_tentatives_de_plus():
    """Note du 2026-11-29, point 5 : le code de sortie de l'extraction compte les échecs de ce passage seulement."""
    from fichiers_resultats import echecs_du_passage
    avant = [{"fichier": "a.txt", "tentatives": 1}, {"fichier": "b.txt", "tentatives": 3}, {"fichier": "c.txt"}]
    apres = [{"fichier": "a.txt", "tentatives": 2}, {"fichier": "b.txt", "tentatives": 3}, {"fichier": "c.txt"},
             {"fichier": "d.txt", "tentatives": 1}]
    assert [e["fichier"] for e in echecs_du_passage(avant, apres)] == ["a.txt", "d.txt"]


def test_avertissement_au_journal_avant_d_ecarter_un_texte_pour_toujours(capsys):
    """Note du 2026-11-29, point 5 : après trois échecs, un texte était écarté pour toujours sans un mot au journal."""
    echecs = []
    e.noter_echec(echecs, "a.txt", "TimeoutError: timed out")
    e.noter_echec(echecs, "a.txt", "TimeoutError: timed out")
    assert "AVERTISSEMENT" not in capsys.readouterr().out
    e.noter_echec(echecs, "a.txt", "URLError: refused")
    sortie = capsys.readouterr().out
    assert "AVERTISSEMENT" in sortie and "a.txt" in sortie and "URLError: refused" in sortie
    assert "ne sera plus repris" in sortie and ".errors.json" in sortie


def _fichier_d_une_fiche(tmp_path):
    fichier = tmp_path / "fiches.json"
    fichier.write_text(json.dumps([{"titre": "Appel prévention", "financeur": "ARS Test", "url_source": "https://x/a",
                                    "date_cloture": "2099-12-31", "scrape_metadata": {"champ": "sante", "source": "s"}}]),
                       encoding="utf-8")
    return fichier


def test_le_controle_et_la_qualification_rendent_un_code_quand_le_modele_echoue(tmp_path, monkeypatch):
    """Note du 2026-11-29, constat 2 (a) : verification.py et qualifier_fiches.py attrapaient l'échec d'une fiche puis
    rendaient 0 ; veille_payante ne voyait rien et veille.cmd écrivait « aucune étape en échec ». Comme l'extraction,
    ils rendent CODE_TEXTES_EN_ECHEC (la fiche reste à faire à la relance)."""
    import qualifier_fiches
    import verification
    from fichiers_resultats import CODE_TEXTES_EN_ECHEC

    def panne(*_a, **_k):
        raise TimeoutError("timed out")
    monkeypatch.setattr(e, "charger_env", lambda: None)
    monkeypatch.setattr(e, "appeler_ollama", panne)
    for module, etape in ((verification, verification.verifier), (qualifier_fiches, qualifier_fiches.qualifier)):
        monkeypatch.setattr(module, "SAUVEGARDES", tmp_path / "sauvegardes")
        assert etape([_fichier_d_une_fiche(tmp_path)], "qwen3:8b", None, 0.0, False, "ollama") == CODE_TEXTES_EN_ECHEC


def test_un_serveur_injoignable_arrete_l_extraction_sans_compter_de_tentative(tmp_path, monkeypatch):
    """Note du 2026-11-29, constat 2 (b) : Ollama arrêté (connexion refusée), chaque texte comptait une tentative ; trois
    lundis ainsi écartaient les mêmes textes pour toujours. Le passage s'arrête, avec un code non nul, sans rien noter."""
    import urllib.error
    dossier = tmp_path / "decouverte" / "src" / "fiches"
    dossier.mkdir(parents=True)
    texte = dossier / "a.txt"
    texte.write_text("https://x/a\nlien\n\ntexte de la page", encoding="utf-8")
    monkeypatch.setattr(e, "ICI", tmp_path)
    monkeypatch.setattr(e, "RESULTS", tmp_path / "results")
    sortie = tmp_path / "results" / "extraction_veille_locale.json"

    def injoignable(*_a, **_k):
        raise urllib.error.URLError(ConnectionRefusedError(10061, "connexion refusée"))
    monkeypatch.setattr(e, "appeler_ollama", injoignable)
    with pytest.raises(SystemExit) as arret:
        e.extraire([], "ollama", "qwen3:8b", None, chemin_sortie=sortie, fiches=[({"id": "src", "nom": "S"}, texte)])
    assert arret.value.code not in (None, 0)
    assert e._charger_liste(sortie.with_name(sortie.stem + ".errors.json")) == []
