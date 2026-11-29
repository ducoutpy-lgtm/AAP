"""Tests de la qualification des fiches (fonctions pures, sans réseau ni appel API)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import qualifier_fiches as q  # noqa: E402


def test_normaliser_qualification_ecarte_les_valeurs_hors_liste_et_les_dates_invalides():
    r = {"destinataires": ["public", "martiens", "prive-non-lucratif"], "type_appel": "truc", "objets": ["immobilier", "x"],
         "date_ouverture": "le 3 mars", "pieces_attendues": ["Dossier", "", "  Budget "], "champ": "sante", "raison": "ok"}
    n = q.normaliser_qualification(r, "claude-haiku-5-5", "2026-10-20T20:00:00", "page")
    assert n["destinataires"] == ["public", "prive-non-lucratif"]
    assert n["type_appel"] == "autre"
    assert n["objets"] == ["immobilier"]
    assert n["date_ouverture"] is None
    assert n["pieces_attendues"] == ["Dossier", "Budget"]
    assert n["champ"] == "sante" and n["version_consigne"] == q.VERSION_CONSIGNE


def test_tous_absorbe_les_autres_destinataires_et_la_reponse_vide_reste_sure():
    n = q.normaliser_qualification({"destinataires": ["public", "tous"], "type_appel": "ami", "objets": [], "champ": "medico-social",
                                    "date_ouverture": "2026-11-02"}, "m", "t", "page")
    assert n["destinataires"] == ["tous"] and n["date_ouverture"] == "2026-11-02" and n["type_appel"] == "ami"
    vide = q.normaliser_qualification(None, "m", "t", "fiche")
    assert vide["destinataires"] == [] and vide["type_appel"] == "autre" and vide["champ"] == "incertain"


def test_a_qualifier_meme_perimetre_que_le_controle():
    fiches = [
        {"titre": "a", "scrape_metadata": {"champ": "sante"}, "date_cloture": "2027-01-01"},
        {"titre": "b", "scrape_metadata": {"champ": "hors-champ"}, "date_cloture": "2027-01-01"},
        {"titre": "c", "scrape_metadata": {"champ": "medico-social"}, "date_cloture": "2026-01-01"},
        {"titre": "d", "scrape_metadata": {"champ": "incertain"}, "date_cloture": None},
        {"titre": "e", "scrape_metadata": {"champ": "sante", "qualification": {"version_consigne": q.VERSION_CONSIGNE}}},
    ]
    assert [f["titre"] for f in q.a_qualifier(fiches, "2026-10-20")] == ["a", "d"]
    # Une fiche locale dont l'adresse est déjà portée par le fichier API n'est pas qualifiée deux fois
    fiches[0]["url_source"] = "https://exemple.fr/a"
    assert [f["titre"] for f in q.a_qualifier(fiches, "2026-10-20", {"https://exemple.fr/a"})] == ["d"]


def test_bilan_compte_par_destinataire_et_type():
    fiches = [
        {"scrape_metadata": {"qualification": {"destinataires": ["public", "prive-non-lucratif"], "type_appel": "appel-a-projets", "champ": "sante", "date_ouverture": "2026-11-01", "pieces_attendues": ["x"]}}},
        {"scrape_metadata": {"qualification": {"destinataires": [], "type_appel": "mecenat", "champ": "hors-champ", "date_ouverture": None, "pieces_attendues": []}}},
        {"scrape_metadata": {}},
    ]
    b = q.bilan(fiches)
    assert b["qualifiees"] == 2 and b["hors_champ"] == 1 and b["avec_date_ouverture"] == 1 and b["avec_pieces"] == 1
    assert b["par_destinataire"] == {"public": 1, "prive-non-lucratif": 1, "(vide)": 1}
    assert b["par_type"] == {"appel-a-projets": 1, "mecenat": 1}


def test_estimation_connue_et_positive():
    assert 0 < q.estimation_euros(10_000, "claude-haiku-5-5") < 0.01


def test_qualification_par_le_moteur_local(monkeypatch):
    """Changement lecture-pdf-locale, voie A (2026-11-19) : même question et même schéma que l'API, modèle local."""
    import echantillon
    import extractor
    import qualifier_fiches as q
    contenu = extractor.contenu_qualification("Texte de la page", "https://x.fr/a", avec_outil=False)
    assert "https://x.fr/a" in contenu and "Texte de la page" in contenu and "outil" not in contenu
    vu = {}
    monkeypatch.setattr(echantillon, "appeler_ollama", lambda modele, messages, schema: vu.update(s=schema, msg=messages) or {"ok": 1})
    assert q.demander("ollama", "qwen3:8b", "Texte de la page", "https://x.fr/a", "src") == {"ok": 1}
    assert vu["s"] == q.QUALIFICATION_TOOL["input_schema"] and vu["msg"][0]["content"] == q.CONSIGNE_QUALIFICATION


def test_la_qualification_saute_les_versions_d_encart_d_apres_la_cloture_controlee():
    """Note du 2026-11-29, constat 4 : comme l'import, la clôture lue est celle d'après le contrôle. Une version dont le
    contrôle a corrigé la date ne fait plus partie du groupe et reste à qualifier ; les trois autres sont sautées."""
    from test_verification import _encart
    controle = {"est_un_appel": True, "douteux": ["date_cloture"],
                "champs": {"date_cloture": {"verdict": "faux", "correction": "2027-03-01"}}}
    fiches = [_encart("un"), _encart("deux"), _encart("trois"),
              _encart("corrigee", scrape_metadata={"champ": "sante", "verification": controle})]
    assert [f["url_source"].rsplit("/", 1)[1] for f in q.a_qualifier(fiches, "2026-11-30")] == ["corrigee"]
