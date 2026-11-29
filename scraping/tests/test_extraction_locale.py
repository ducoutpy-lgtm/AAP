"""Tests des fonctions pures de l'extraction locale globale (sans réseau, sans Ollama)."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import extraction_locale  # noqa: E402


def _src(id_, categorie, verdict="rubrique-confirmee"):
    return {"id": id_, "nom": id_, "categorie": categorie, "qualification": {"verdict": verdict}}


def test_sources_confirmees_ordre_des_familles_puis_du_registre():
    registre = [_src("cd-gard", "collectivite"), _src("fdf", "fondation"), _src("ars-bzh", "ars"),
                _src("cd-aude", "collectivite"), _src("hors", "ars", verdict="hors-sante"), _src("cnsa", "caisse-nationale")]
    assert [s["id"] for s in extraction_locale.sources_confirmees(registre)] == ["ars-bzh", "cnsa", "fdf", "cd-gard", "cd-aude"]
    assert [s["id"] for s in extraction_locale.sources_confirmees(registre, {"fdf", "hors"})] == ["fdf"]


def test_liens_web_uniques_sans_fichiers():
    vus = set()
    liens = [{"href": "https://a.fr/p1"}, {"href": "https://a.fr/p1"}, {"href": "https://a.fr/cahier.PDF?v=2"},
             {"href": "https://a.fr/p2"}]
    assert [l["href"] for l in extraction_locale.liens_web(liens, vus)] == ["https://a.fr/p1", "https://a.fr/p2"]
    # une adresse déjà vue par une autre source n'est pas reprise
    assert extraction_locale.liens_web([{"href": "https://a.fr/p2"}, {"href": "https://b.fr/x"}], vus) == [{"href": "https://b.fr/x"}]


def test_bilan_compteurs_et_estimation():
    fiches = [{"scrape_metadata": {"duree_s": 60, "a_relire": True}}, {"scrape_metadata": {"duree_s": 60}}]
    refusees = [{"duree_s": 20}]
    texte = extraction_locale.bilan(3, 10, 8, fiches, refusees, [])
    assert "Sources en rubrique confirmée : 3" in texte
    assert "Pages web candidates (adresses uniques) : 10" in texte
    assert "Textes collectés : 8" in texte
    assert "Fiches produites : 2 (dont 1 à relire)" in texte
    assert "Pages refusées (pas la fiche d'un appel) : 1" in texte
    assert "Textes restant à traiter : 5" in texte
    assert "h estimées" in texte


def test_textes_restants_et_devis(tmp_path, monkeypatch):
    # V4 (extraction-api-v4) : le devis compte les textes non traités par le fichier de sortie API et écrit un maximum.
    import json

    import echantillon
    monkeypatch.setattr(extraction_locale, "ICI", tmp_path)
    a, b = tmp_path / "decouverte" / "s" / "fiches" / "a.txt", tmp_path / "decouverte" / "s" / "fiches" / "b.txt"
    a.parent.mkdir(parents=True)
    a.write_text("https://x/a\nlien\n\ntexte", encoding="utf-8")
    b.write_text("https://x/b\nlien\n\ntexte", encoding="utf-8")
    sortie = tmp_path / "results" / "extraction_api.json"
    sortie.parent.mkdir()
    sortie.write_text(json.dumps([{"scrape_metadata": {"fichier": str(a.relative_to(tmp_path))}}]), encoding="utf-8")
    restants = extraction_locale.textes_restants([({"id": "s"}, a), ({"id": "s"}, b)], sortie)
    assert [c for _, c in restants] == [b]
    tarifs = {"entree": 0.10, "sortie": 0.50}
    texte = extraction_locale.devis([3400] * 1808, "claude-haiku-5-5", tarifs, 0.519, 5.0, 0.95)
    assert texte.startswith("Devis : 1808 textes restants") and "claude-haiku-5-5" in texte and "déjà dépensé pour ce modèle 0.519" in texte
    attendu = sum(echantillon.estimation_appel_euros(3400, tarifs, 0.95) for _ in range(1808))
    assert f"{attendu:.2f} euros au plus" in texte and "DÉPASSEMENT" not in texte
    assert "DÉPASSEMENT" in extraction_locale.devis([3400] * 1808, "m", tarifs, 4.9, 5.0, 0.95)


def test_separer_pdf_et_pages_web(tmp_path):
    """Changement lecture-pdf-locale (2026-11-19) : la veille du matin extrait les pages web par l'API, la chaîne de nuit
    extrait les PDF en local."""
    import extraction_locale as e
    page = tmp_path / "page.txt"
    page.write_text("https://ars.fr/appel\nTexte de la page", encoding="utf-8")
    pdf = tmp_path / "doc.txt"
    pdf.write_text("https://ars.fr/cahier-des-charges.pdf\nTexte du PDF", encoding="utf-8")
    fiches = [({}, page), ({}, pdf)]
    assert [c.name for _, c in e.filtrer_pdf(fiches, pdf=False)] == ["page.txt"]
    assert [c.name for _, c in e.filtrer_pdf(fiches, pdf=True)] == ["doc.txt"]


def test_la_veille_n_extrait_que_les_pages_web():
    import veille_payante as v
    assert "--sans-pdf" in dict(v.etapes("ollama"))["extraction"]
    assert "--sans-pdf" in dict(v.etapes("api"))["extraction"]


def test_textes_de_la_veille_locale(tmp_path, monkeypatch):
    """Changement veille-modele-local (2026-11-21) : pages web jamais traitées par l'API, dans un fichier à part."""
    import json

    import extraction_locale as e
    monkeypatch.setattr(e, "ICI", tmp_path)
    fiches = tmp_path / "decouverte" / "s" / "fiches"
    fiches.mkdir(parents=True)
    deja, nouvelle, pdf = fiches / "a.txt", fiches / "b.txt", fiches / "c.txt"
    deja.write_text("https://x/a\ntexte", encoding="utf-8")
    nouvelle.write_text("https://x/b\ntexte", encoding="utf-8")
    pdf.write_text("https://x/c.pdf\ntexte", encoding="utf-8")
    api = tmp_path / "results" / "extraction_api.json"
    api.parent.mkdir()
    api.write_text(json.dumps([{"scrape_metadata": {"fichier": str(deja.relative_to(tmp_path))}}]), encoding="utf-8")
    monkeypatch.setattr(e, "SORTIE_API", api)
    assert e.SORTIE_VEILLE_LOCALE.name == "extraction_veille_locale.json"
    assert [c for _, c in e.textes_veille_locale([({}, deja), ({}, nouvelle), ({}, pdf)])] == [nouvelle]


def test_la_limite_porte_sur_les_textes_encore_a_faire(tmp_path, monkeypatch):
    """corrections-chaine-du-lundi 1.5 (2026-11-22) : echantillon.extraire coupe la liste à --limite avant d'écarter les
    textes déjà traités ; la veille et la chaîne de nuit doivent donc ne lui passer que les textes restants, sinon une
    limite de 40 reprendrait chaque semaine les 40 mêmes textes déjà faits."""
    import json

    import extraction_locale as e
    monkeypatch.setattr(e, "ICI", tmp_path)
    fiches = tmp_path / "decouverte" / "s" / "fiches"
    fiches.mkdir(parents=True)
    faite, restante, pdf_fait, pdf_restant = (fiches / n for n in ("a.txt", "b.txt", "c.txt", "d.txt"))
    for chemin, adresse in ((faite, "https://x/a"), (restante, "https://x/b"), (pdf_fait, "https://x/c.pdf"),
                            (pdf_restant, "https://x/d.pdf")):
        chemin.write_text(adresse + "\ntexte", encoding="utf-8")
    resultats = tmp_path / "results"
    resultats.mkdir()
    for nom in ("SORTIE_API", "SORTIE_VEILLE_LOCALE", "SORTIE_PDF_LOCALE"):
        monkeypatch.setattr(e, nom, resultats / getattr(e, nom).name)
    e.SORTIE_VEILLE_LOCALE.write_text(json.dumps([{"scrape_metadata": {"fichier": str(faite.relative_to(tmp_path))}}]),
                                      encoding="utf-8")
    e.SORTIE_PDF_LOCALE.write_text(json.dumps([{"scrape_metadata": {"fichier": str(pdf_fait.relative_to(tmp_path))}}]),
                                   encoding="utf-8")
    tous = [({}, c) for c in (faite, restante, pdf_fait, pdf_restant)]
    assert [c for _, c in e.textes_veille_locale(tous)] == [restante]
    assert [c for _, c in e.textes_pdf_locaux(tous)] == [pdf_restant]


def test_un_texte_reussi_ou_refuse_apres_un_echec_n_est_compte_qu_une_fois(tmp_path, monkeypatch):
    """Relecture du plan niveau A (notation, axe Code) : un texte en échec puis réussi (ou refusé) restait dans
    .errors.json ; bilan le comptait deux fois (fiche et échec) et le résumé annonçait des échecs à tort."""
    import echantillon
    dossier = tmp_path / "decouverte" / "src" / "fiches"
    dossier.mkdir(parents=True)
    a, b = dossier / "a.txt", dossier / "b.txt"
    a.write_text("https://x/a\nlien\n\ntexte de la page", encoding="utf-8")
    b.write_text("https://x/b\nlien\n\ntexte de la page", encoding="utf-8")
    monkeypatch.setattr(echantillon, "ICI", tmp_path)
    monkeypatch.setattr(echantillon, "RESULTS", tmp_path / "results")
    sortie = tmp_path / "results" / "extraction_locale.json"
    sortie.parent.mkdir()
    erreurs = sortie.with_name(sortie.stem + ".errors.json")
    erreurs.write_text(json.dumps([{"fichier": str(c.relative_to(tmp_path)), "erreur": "TimeoutError", "tentatives": 1}
                                   for c in (a, b)] + [{"fichier": "c.txt", "erreur": "URLError", "tentatives": 3}]),
                       encoding="utf-8")
    fiche = {"titre": "Appel santé mentale", "financeur": "ARS Test", "description": "Soutien aux CMP.",
             "date_ouverture": "2026-01-10", "date_cloture": "2026-12-31", "montant_min": None, "montant_max": 50000,
             "enveloppe_globale": None, "eligibilite": [], "pieces_attendues": [], "territoire": "Bretagne",
             "categories_etablissement": ["psychiatrie"]}
    reponses = iter([{"est_aap": True, "raison": "appel"}, fiche, {"champ": "sante", "raison": "soins"},
                     {"est_aap": False, "raison": "liste d'appels"}])
    monkeypatch.setattr(echantillon, "appeler_ollama", lambda m, msgs, sch: next(reponses))
    echantillon.extraire([], "ollama", "test", None, chemin_sortie=sortie, fiches=[({"id": "src", "nom": "S"}, a), ({"id": "src", "nom": "S"}, b)])
    echecs = json.loads(erreurs.read_text(encoding="utf-8"))
    assert [e["fichier"] for e in echecs] == ["c.txt"]
    texte = extraction_locale.bilan(1, 10, 10, json.loads(sortie.read_text(encoding="utf-8")),
                                    json.loads(sortie.with_name(sortie.stem + "_non_aap.json").read_text(encoding="utf-8")), echecs)
    assert "Échecs : 1" in texte and "Textes restant à traiter : 7," in texte


def test_liens_par_source_saute_un_liens_json_coupe(tmp_path, monkeypatch):
    """Relecture du plan niveau A (chaîne du lundi) : rejeu.py --collecter lit les liens.json par liens_par_source ; un
    seul fichier coupé arrêtait la collecte de toutes les sources."""
    monkeypatch.setattr(extraction_locale, "DOSSIER", tmp_path)
    for sid, contenu in [("s0", '{"liens": [{"hr'), ("s1", json.dumps({"liens": [{"href": "https://x/a", "texte": "A"}]}))]:
        (tmp_path / sid).mkdir()
        (tmp_path / sid / "liens.json").write_text(contenu, encoding="utf-8")
    assert extraction_locale.liens_par_source([{"id": "s0"}, {"id": "s1"}]) == {
        "s0": [], "s1": [{"href": "https://x/a", "texte": "A"}]}


def test_un_lien_disparu_de_la_premiere_source_et_jamais_collecte_va_a_la_source_qui_l_affiche(tmp_path, monkeypatch):
    """Relecture de la note du 2026-11-29, constat 1 : une adresse partagée allait à la première source même disparue de
    sa page (absences >= 1) ; liens_a_collecter l'y écartait et la source suivante, qui l'affiche encore, ne la recevait
    jamais. Un lien disparu mais déjà collecté reste à la première source : il n'est pas relu ailleurs."""
    monkeypatch.setattr(extraction_locale, "DOSSIER", tmp_path)
    liens = {"a": [{"href": "https://x/jamais-lu", "absences": 2}, {"href": "https://x/deja-lu", "absences": 1},
                   {"href": "https://x/vivant"}],
             "b": [{"href": "https://x/jamais-lu", "absences": 0}, {"href": "https://x/deja-lu", "absences": 0},
                   {"href": "https://x/vivant"}]}
    for sid, contenu in liens.items():
        (tmp_path / sid / "fiches").mkdir(parents=True)
        (tmp_path / sid / "liens.json").write_text(json.dumps({"liens": contenu}), encoding="utf-8")
    (tmp_path / "a" / "fiches" / extraction_locale.nom_fiche("https://x/deja-lu")).write_text("texte", encoding="utf-8")
    par_source = extraction_locale.liens_par_source([{"id": "a"}, {"id": "b"}])
    a_lire = {sid: [l["href"] for l in extraction_locale.liens_a_collecter(l, {}, "2026-11-30")]
              for sid, l in par_source.items()}
    assert a_lire == {"a": ["https://x/vivant"], "b": ["https://x/jamais-lu"]}
    # Chaque adresse reste comptée une fois (bilan : adresses uniques)
    assert sorted(l["href"] for ls in par_source.values() for l in ls) == [
        "https://x/deja-lu", "https://x/jamais-lu", "https://x/vivant"]


def _veille_locale_simulee(tmp_path, monkeypatch, en_panne: set[str]):
    """Lance extraction_locale.main (--extraire --sans-pdf) sur deux textes, le vrai echantillon.extraire et un faux
    Ollama : délai dépassé pour les adresses de en_panne, refus (« pas un appel ») pour les autres."""
    import echantillon
    dossier = tmp_path / "decouverte" / "src" / "fiches"
    dossier.mkdir(parents=True, exist_ok=True)
    textes = []
    for nom in ("a", "b"):
        chemin = dossier / f"{nom}.txt"
        chemin.write_text(f"https://x/{nom}\nlien\n\ntexte de la page {nom}", encoding="utf-8")
        textes.append(({"id": "src", "nom": "S"}, chemin))
    for module in (echantillon, extraction_locale):
        monkeypatch.setattr(module, "ICI", tmp_path)
    resultats = tmp_path / "results"
    resultats.mkdir(exist_ok=True)
    monkeypatch.setattr(echantillon, "RESULTS", resultats)
    for nom in ("SORTIE_API", "SORTIE_VEILLE_LOCALE"):
        monkeypatch.setattr(extraction_locale, nom, resultats / getattr(extraction_locale, nom).name)
    monkeypatch.setattr(extraction_locale, "rubriques", lambda ids=None: [])
    monkeypatch.setattr(echantillon, "fiches_disponibles", lambda sources: list(textes))

    def ollama(modele, messages, schema):
        if any(f"https://x/{nom}" in messages[-1]["content"] for nom in en_panne):
            raise TimeoutError("timed out")
        return {"est_aap": False, "raison": "liste d'appels"}
    monkeypatch.setattr(echantillon, "appeler_ollama", ollama)
    monkeypatch.setattr(sys, "argv", ["extraction_locale.py", "--extraire", "--sans-pdf"])
    return extraction_locale.main()


def test_extraction_rend_un_code_non_nul_quand_des_appels_au_modele_echouent(tmp_path, monkeypatch):
    """Note du 2026-11-29, point 5 : extraction_locale.py rendait 0 même quand des appels au modèle échouaient ; le bilan
    de veille.cmd ne les comptait pas. Les autres textes sont traités quand même (b est refusé), puis le code est rendu."""
    from fichiers_resultats import CODE_TEXTES_EN_ECHEC
    assert _veille_locale_simulee(tmp_path, monkeypatch, en_panne={"a"}) == CODE_TEXTES_EN_ECHEC
    refus = json.loads((tmp_path / "results" / "extraction_veille_locale_non_aap.json").read_text(encoding="utf-8"))
    assert [r["url"] for r in refus] == ["https://x/b"]


def test_extraction_rend_zero_sans_nouvel_echec(tmp_path, monkeypatch):
    """Un texte écarté lors d'un passage précédent (trois échecs) n'est pas recompté : il n'y a eu aucun appel en échec."""
    erreurs = tmp_path / "results" / "extraction_veille_locale.errors.json"
    erreurs.parent.mkdir(parents=True)
    erreurs.write_text(json.dumps([{"fichier": str(Path("decouverte") / "src" / "fiches" / "a.txt"),
                                    "erreur": "TimeoutError: timed out", "tentatives": 3}]), encoding="utf-8")
    assert _veille_locale_simulee(tmp_path, monkeypatch, en_panne={"a"}) == 0


def test_le_bilan_de_l_extraction_nomme_les_textes_ecartes_pour_toujours(tmp_path, monkeypatch, capsys):
    """Note du 2026-11-29, point 5 : un texte qui échoue pour la troisième fois est annoncé au journal comme écarté."""
    from fichiers_resultats import CODE_TEXTES_EN_ECHEC
    erreurs = tmp_path / "results" / "extraction_veille_locale.errors.json"
    erreurs.parent.mkdir(parents=True)
    erreurs.write_text(json.dumps([{"fichier": str(Path("decouverte") / "src" / "fiches" / "a.txt"),
                                    "erreur": "TimeoutError: timed out", "tentatives": 2}]), encoding="utf-8")
    assert _veille_locale_simulee(tmp_path, monkeypatch, en_panne={"a"}) == CODE_TEXTES_EN_ECHEC
    sortie = capsys.readouterr().out
    assert "AVERTISSEMENT" in sortie and "dont 1 écarté pour toujours" in sortie


def test_liens_a_collecter_sans_les_disparus_ni_les_echecs_repetes_du_mois():
    """Note du 2026-11-29, constat 5 : chaque lundi, la collecte relisait les liens disparus de la page (contre la spec
    rejeu-collecte-veille, « liens nouveaux seulement ») et les liens en échec toutes les semaines (PDF scannés, textes
    trop courts). Un lien en échec trois jours d'essai est mis en pause 28 jours puis réessayé : aucun appel n'est perdu
    pour toujours."""
    liens = [{"href": "https://x/nouveau"}, {"href": "https://x/disparu", "absences": 1},
             {"href": "https://x/pause", "absences": 0}, {"href": "https://x/mois"}, {"href": "https://x/deux"}]
    echecs = {"https://x/pause": {"motif": "texte trop court", "echecs": 3, "dernier_echec_le": "2026-11-23"},
              "https://x/mois": {"motif": "texte trop court", "echecs": 5, "dernier_echec_le": "2026-11-02"},
              "https://x/deux": {"motif": "texte trop court", "echecs": 2, "dernier_echec_le": "2026-11-23"}}
    assert [l["href"] for l in extraction_locale.liens_a_collecter(liens, echecs, "2026-11-30")] == [
        "https://x/nouveau", "https://x/mois", "https://x/deux"]
    # Un lien en pause n'est pas essayé : son échec reste mémorisé tel quel, sinon il serait relu le lundi suivant
    etat = extraction_locale.suivre_echecs_collecte(echecs, {"https://x/deux": "texte trop court"}, "2026-11-30")
    assert etat["https://x/pause"] == echecs["https://x/pause"]
    assert "https://x/mois" not in etat and etat["https://x/deux"]["echecs"] == 3
