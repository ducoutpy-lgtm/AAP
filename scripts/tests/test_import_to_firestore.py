"""Tests des regles de l'import, sans Firestore reel : identifiant stable, decisions humaines protegees, verdicts,
statut de validation seule source de fiabilite, liste blanche des champs, fiches sans date, et ecriture sur un
faux Firestore en memoire (les cinq tests de l'audit du 2026-10-14 portent le nom de la regle qu'ils protegent).
Lancer depuis la racine : .venv/Scripts/python -m pytest scripts/tests -q"""
import re
import sys
from datetime import date, datetime, timezone
from pathlib import Path

import pytest
from firebase_admin import firestore

RACINE = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(RACINE / "scripts"))
sys.path.insert(0, str(RACINE / "scraping"))
import annuaires  # noqa: E402
import import_to_firestore as imp  # noqa: E402
import registre  # noqa: E402

MAINTENANT = datetime(2026, 10, 14, 12, 0, tzinfo=timezone.utc)
AUJOURDHUI = date(2026, 10, 14)


# ---------------------------------------------------------------- faux Firestore en memoire

class FauxInstantane:
    def __init__(self, donnees):
        self.exists = donnees is not None
        self._donnees = donnees

    def to_dict(self):
        return dict(self._donnees) if self._donnees is not None else None


class FauxRef:
    def __init__(self, magasin: dict, ident: str):
        self.magasin, self.id = magasin, ident

    def get(self):
        return FauxInstantane(self.magasin.get(self.id))


class FauxCollection:
    """Imite les seuls appels que l'import fait a une collection : document(id), ref.get().exists."""

    def __init__(self, documents: dict | None = None):
        self.magasin = {k: dict(v) for k, v in (documents or {}).items()}

    def document(self, ident: str) -> FauxRef:
        return FauxRef(self.magasin, ident)


def fusion_profonde(cible: dict, donnees: dict) -> None:
    """Comme set(merge=True) de Firestore : les sous-dictionnaires (scrapeMetadata...) se fusionnent clé par clé, une clé
    absente de l'envoi reste en base, DELETE_FIELD l'efface. Avant la relecture du 2026-11-25, le faux lot fusionnait en
    surface et cachait la survie d'un ancien scrapeMetadata.verification."""
    for cle, valeur in donnees.items():
        if valeur is firestore.DELETE_FIELD:
            cible.pop(cle, None)
        elif isinstance(valeur, dict) and isinstance(cible.get(cle), dict):
            cible[cle] = dict(cible[cle])
            fusion_profonde(cible[cle], valeur)
        else:
            cible[cle] = valeur


class FauxBatch:
    """Imite batch.set(ref, donnees, merge) et batch.commit() : merge fusionne en profondeur, sinon remplace."""

    def __init__(self):
        self.operations = []

    def set(self, ref: FauxRef, donnees: dict, merge: bool = False):
        self.operations.append((ref, donnees, merge))

    def commit(self):
        for ref, donnees, merge in self.operations:
            if merge and ref.id in ref.magasin:
                fusion_profonde(ref.magasin[ref.id], donnees)
            else:
                ref.magasin[ref.id] = dict(donnees)
        self.operations = []


def fiche(**extra) -> dict:
    base = {"titre": "Appel test", "financeur": "ARS Test", "description": "d", "url_source": "https://ars.fr/appel",
            "date_cloture": "2026-12-31", "scrape_metadata": {"moteur": "connecteur", "modele": "claude-sonnet-4-6"}}
    base.update(extra)
    return base


def document(verdict: dict | None = None, **extra) -> tuple[str, dict]:
    """Une fiche passee par le mapping et le verdict, comme dans main()."""
    doc = imp.to_app_aap(fiche(**extra), "ars_test", MAINTENANT)
    if "deadline" not in doc:
        doc = imp.sans_date_en_attente(doc, AUJOURDHUI)
    doc = imp.appliquer_verdict(doc, verdict)
    imp.verifier_champs(doc, "test")
    return imp.identifiant(doc["externalUrl"]), doc


# ---------------------------------------------------------------- les cinq tests de l'audit

def test_un_document_archive_reste_archive_apres_reimport():
    ident, doc = document()
    col = FauxCollection({ident: {"status": "archived", "title": "Ancien titre", "publishedAt": "2026-10-01"}})
    compteurs = imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    stocke = col.magasin[ident]
    assert compteurs == {"crees": 0, "mis_a_jour": 1, "envoyes": 0, "presents": 0}
    assert stocke["status"] == "archived" and stocke["publishedAt"] == "2026-10-01"
    assert stocke["title"] == "Appel test"  # la proposition de l'IA est rafraichie, la decision humaine non


def test_un_verdict_validee_protege_les_champs_metier():
    ident, doc = document({"verdict": "aap-juste", "commentaire": "", "date": "2026-10-14"}, titre="Nouveau titre")
    col = FauxCollection({ident: {"status": "published", "title": "Titre relu", "deadline": "D1", "tags": ["relu"],
                                  "validation": {"statut": "validee"}}})
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    stocke = col.magasin[ident]
    assert stocke["title"] == "Titre relu" and stocke["deadline"] == "D1" and stocke["tags"] == ["relu"]
    assert stocke["scrapeMetadata"]["importedAt"] == MAINTENANT  # la provenance, elle, est mise a jour


def test_un_controle_perime_ne_survit_pas_a_une_fiche_reextraite_sans_controle():
    """Relecture du 2026-11-25 (notation, constat P1 de l'audit) : la fusion (merge=True) gardait l'ancien
    scrapeMetadata.verification quand la fiche ré-extraite n'en portait plus, et trier_file le lisait pour publier."""
    ident, doc = document()  # fiche ré-extraite, pas encore recontrôlée
    ancien = {"modele": "claude-haiku-5-5", "le": "2026-10-15T11:00:00", "douteux": [], "estUnAppel": True}
    col = FauxCollection({ident: {"status": "draft", "validation": {"statut": "proposee"},
                                  "scrapeMetadata": {"source": "ars-test", "verification": ancien}}})
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    assert "verification" not in col.magasin[ident]["scrapeMetadata"]
    # Fiche recontrôlée : le nouveau résumé remplace l'ancien
    ident, doc = document(scrape_metadata={"moteur": "connecteur", "verification": {"modele": "h", "le": "2026-11-25",
                                                                                     "douteux": ["date_cloture"]}})
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    assert col.magasin[ident]["scrapeMetadata"]["verification"]["douteux"] == ["date_cloture"]


def test_un_verdict_rejetee_empeche_la_publication():
    ident, doc = document({"verdict": "pas-un-aap", "commentaire": "", "date": "2026-10-14"})
    col = FauxCollection()
    compteurs = imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    stocke = col.magasin[ident]
    assert compteurs["crees"] == 1
    assert stocke["status"] == "archived" and "publishedAt" not in stocke
    assert stocke["validation"]["statut"] == "rejetee" and stocke["validation"]["par"] == "Monsieur DUCOUT"


def test_url_validee_jamais_ecrite_par_annuaires_ni_registre(tmp_path):
    entree = {"id": "fondation-test", "nom": "Fondation Test", "categorie": "fondation", "url_aap": "https://origine.fr",
              "url_validee": "https://validee.fr", "validee_par": "Monsieur DUCOUT, validation à l'écran",
              "validee_le": "2026-10-13", "perimetre": "sante-et-medico-social", "statut": "a-faire", "connecteur": "",
              "notes": ""}
    sources = [dict(entree)]
    extrait = [{"titre": "FONDATION NOUVELLE", "site_trouve": "https://nouvelle.fr", "id_registre": "", "numero_rnf": "1",
                "type_organisme": "FRUP", "ville": "Paris", "domaine_interet_general": "santé"}]
    nouvelles = annuaires.integrer(extrait, sources)
    assert sources[0] == entree, "integrer ne touche pas une entree existante"
    assert len(nouvelles) == 1 and "url_validee" not in nouvelles[0]
    chemin = tmp_path / "registre.json"
    registre.sauver(sources, chemin)
    relu = registre.charger(chemin)
    assert relu[0]["url_validee"] == "https://validee.fr" and relu[0]["url_aap"] == "https://origine.fr"
    # Lecture du code source : aucune affectation du champ dans les deux modules automatiques.
    motif = re.compile(r"""\[["']url_validee["']\]\s*=[^=]|\burl_validee\s*=[^=]""")
    for module in (annuaires, registre):
        assert motif.search(Path(module.__file__).read_text(encoding="utf-8")) is None, module.__name__


def test_deux_moteurs_un_seul_document_pour_un_meme_url_source():
    url = "https://www.normandie.ars.sante.fr/appel-projet-esms-numerique-2026"
    connecteur = imp.to_app_aap(fiche(titre="Appel à projet ESMS Numérique 2026", url_source=url), "ars_normandie", MAINTENANT)
    local = imp.to_app_aap(fiche(titre="Appel à projet - ESMS Numérique 2026", url_source=url + "/",
                                 scrape_metadata={"moteur": "ollama", "modele": "qwen3:8b"}), "extraction_locale", MAINTENANT)
    assert imp.identifiant(connecteur["externalUrl"]) == imp.identifiant(local["externalUrl"])
    ident = imp.identifiant(url)
    assert imp.fusionner([(ident, local), (ident, connecteur)])[ident] is connecteur
    assert imp.fusionner([(ident, connecteur), (ident, local)])[ident] is connecteur
    assert len(imp.fusionner([(ident, connecteur), (ident, local)])) == 1


# ---------------------------------------------------------------- statut unique, liste blanche, fiches sans date

def test_identifiant_stable_et_independant_du_titre():
    a = imp.identifiant("https://www.Normandie.ars.sante.fr/appel-projet-esms-numerique-2026/")
    b = imp.identifiant("https://www.normandie.ars.sante.fr/appel-projet-esms-numerique-2026#haut")
    assert a == b and a.startswith("scraped-") and len(a) == len("scraped-") + 16
    assert imp.identifiant("https://autre.fr/x") != a


def test_document_existant_ne_reecrit_pas_les_champs_humains():
    doc = {"title": "T", "status": "published", "publishedAt": 1, "validation": {"statut": "proposee"}, "tags": ["a"]}
    assert imp.document_a_envoyer(doc, existe=False) == doc
    envoye = imp.document_a_envoyer(doc, existe=True)
    assert "status" not in envoye and "publishedAt" not in envoye and "validation" not in envoye
    assert envoye["title"] == "T" and envoye["tags"] == ["a"]


def test_une_fiche_validee_ne_porte_jamais_l_etiquette_a_verifier():
    doc = {"status": "published", "tags": ["a-verifier", "ars"]}
    juste = imp.appliquer_verdict(doc, {"verdict": "aap-juste", "commentaire": "", "date": "2026-10-14"})
    assert juste["tags"] == ["ars"] and juste["status"] == "published"
    assert juste["validation"] == {"statut": "validee", "commentaire": "", "date": "2026-10-14", "par": "Monsieur DUCOUT"}
    assert doc["tags"] == ["a-verifier", "ars"]  # fonction pure


def test_l_etiquette_a_verifier_decoule_du_statut_quel_que_soit_le_moteur():
    connecteur = imp.appliquer_verdict({"status": "published", "tags": ["ars"]}, None)
    assert connecteur["validation"]["statut"] == "proposee" and "a-verifier" in connecteur["tags"]
    assert connecteur["validation"]["par"] == ""
    corriger = imp.appliquer_verdict({"status": "published", "tags": ["ars"]},
                                     {"verdict": "aap-a-corriger", "commentaire": "date fausse", "date": "d"})
    assert corriger["validation"]["statut"] == "a_corriger" and "a-verifier" in corriger["tags"]
    assert corriger["validation"]["commentaire"] == "date fausse"
    assert imp.etiqueter(["x", "a-verifier", "a-verifier"], "validee") == ["x"]
    assert imp.etiqueter(["x"], "rejetee") == ["x"]
    # to_app_aap ne pose plus l'etiquette d'apres le moteur
    assert "a-verifier" not in imp.to_app_aap(fiche(scrape_metadata={"moteur": "ollama", "modele": "q"}), "s", MAINTENANT)["tags"]


def test_un_champ_inconnu_fait_echouer_l_import_en_le_nommant():
    with pytest.raises(imp.ChampInconnu, match="champ_surprise"):
        imp.verifier_fiche({**fiche(), "champ_surprise": 1}, "ars_test.json")
    with pytest.raises(imp.ChampInconnu, match="inconnu"):
        imp.verifier_champs({"title": "T", "inconnu": 1}, "https://x.fr")
    imp.verifier_fiche(fiche(), "ars_test.json")  # une fiche conforme passe
    _, doc = document()  # un document complet passe la liste blanche (verifier_champs appele dans document())
    assert set(doc) <= imp.CHAMPS_ENVOYES
    assert set(imp.CHAMPS_HUMAINS) | set(imp.CHAMPS_METIER) | set(imp.CHAMPS_TECHNIQUES) == imp.CHAMPS_ENVOYES


def test_fiche_sans_date_publiee_deadline_nulle_a_verifier():
    # Decision de Monsieur DUCOUT du 2026-10-14 (nuit) : une fiche sans date est publiee, « Date de cloture non
    # precisee », badge « a verifier » ; aucune date inventee.
    ident, doc = document(date_cloture=None)
    assert doc["deadline"] is None and doc["status"] == "published" and "sans-date-cloture" in doc["tags"]
    assert doc["validation"]["statut"] == "proposee" and "a-verifier" in doc["tags"]
    col = FauxCollection()
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    assert col.magasin[ident]["deadline"] is None and col.magasin[ident]["status"] == "published"


# Fiche hors champ : écartée d'office depuis le 2026-11-26 (selection-des-appels), test dans test_selection_import.py.


def test_fiche_incertaine_garde_son_statut_avec_etiquette():
    doc = {"status": "published", "tags": [], "validation": {"statut": "proposee", "commentaire": "", "date": "", "par": ""},
           "scrapeMetadata": {"champ": "incertain"}}
    d = imp.champ_en_attente(doc, date(2026, 10, 14))
    assert d["status"] == "published" and "champ-incertain" in d["tags"] and "a-verifier" in d["tags"]


def test_verdict_humain_l_emporte_sur_le_champ_du_modele():
    doc = {"status": "published", "tags": [], "validation": {"statut": "validee", "commentaire": "", "date": "", "par": imp.RELECTEUR},
           "scrapeMetadata": {"champ": "hors-champ"}}
    d = imp.champ_en_attente(doc, date(2026, 10, 14))
    assert d["status"] == "published" and d["validation"]["statut"] == "validee"
    assert "hors-champ" not in d["tags"] and "a-verifier" not in d["tags"]


def test_verdict_hors_champ_rejette_et_archive():
    d = imp.appliquer_verdict({"status": "published", "tags": []}, {"verdict": "hors-champ", "commentaire": "agricole", "date": "2026-10-14"})
    assert d["validation"]["statut"] == "rejetee" and d["status"] == "archived"


def test_fusionner_prefere_le_connecteur_au_modele_local():
    c = {"title": "A", "scrapeMetadata": {"moteur": "connecteur"}}
    o = {"title": "A -", "scrapeMetadata": {"moteur": "ollama"}}
    assert imp.fusionner([("id1", c), ("id1", o)])["id1"] is c
    assert imp.fusionner([("id1", o), ("id1", c)])["id1"] is c
    assert imp.fusionner([("id1", o)])["id1"] is o


def test_load_results_ignore_les_sorties_de_la_comparaison(tmp_path, monkeypatch):
    # 2026-10-14 : les fichiers comparaison_*.json (mesure des moteurs) ne sont pas des fiches a publier ; sans ce
    # filtre l'import global les aurait lus et aurait echoue sur leurs fichiers de refus.
    (tmp_path / "ars_x.json").write_text('[{"titre": "a"}]', encoding="utf-8")
    (tmp_path / "comparaison_api_h.json").write_text('[{"titre": "b"}]', encoding="utf-8")
    (tmp_path / "comparaison_ollama_q_non_aap_collectivites.json").write_text('[{"fichier": "x"}]', encoding="utf-8")
    (tmp_path / "echantillon_x.json").write_text('[{"titre": "c"}]', encoding="utf-8")
    monkeypatch.setattr(imp, "RESULTS_DIR", tmp_path)
    assert [(s, i["titre"]) for s, i in imp.load_results(None)] == [("ars_x", "a")]


def test_load_results_ignore_les_mesures_d_exactitude(tmp_path, monkeypatch):
    # 2026-11-29 (passe de completude de la note) : exactitude_tirage.json (mesure de l'exactitude, 16/11) arretait
    # l'import global a blanc sur « champ inconnu fichier » ; une mesure n'est pas une fiche a publier
    (tmp_path / "ars_x.json").write_text('[{"titre": "a"}]', encoding="utf-8")
    (tmp_path / "exactitude_tirage.json").write_text('[{"fichier": "x"}]', encoding="utf-8")
    monkeypatch.setattr(imp, "RESULTS_DIR", tmp_path)
    assert [(s, i["titre"]) for s, i in imp.load_results(None)] == [("ars_x", "a")]
    # sur demande explicite, le fichier reste lisible
    assert [s for s, _ in imp.load_results("exactitude_tirage")] == ["exactitude_tirage"]


def test_load_results_ignore_les_listes_de_relecture(tmp_path, monkeypatch):
    # 2026-11-30 (point 18 de la liste de lundi) : relecture_pdf_locale.json (liste des fiches relues le 20/11, champs
    # url, titre, financeur, date_cloture, montant, fichier, champ) arretait l'import global a blanc sur « champ inconnu
    # champ » ; une liste de relecture n'est pas une fiche a publier
    (tmp_path / "ars_x.json").write_text('[{"titre": "a"}]', encoding="utf-8")
    (tmp_path / "relecture_pdf_locale.json").write_text('[{"fichier": "x", "champ": "sante"}]', encoding="utf-8")
    monkeypatch.setattr(imp, "RESULTS_DIR", tmp_path)
    assert [(s, i["titre"]) for s, i in imp.load_results(None)] == [("ars_x", "a")]
    assert [s for s, _ in imp.load_results("relecture_pdf_locale")] == ["relecture_pdf_locale"]


# ---------------------------------------------------------------- nettoyage : source reelle, financeur canonique, territoire
# (changement nettoyage-financeurs-territoires, 2026-10-14) : petit registre et petite table, pour ne pas dependre du vrai.

import financeurs  # noqa: E402

REGISTRE_TEST = [
    {"id": "ars-normandie", "nom": "ARS Normandie", "categorie": "ars", "connecteur": ""},
    {"id": "ars-ile-de-france", "nom": "ARS Île-de-France", "categorie": "ars", "connecteur": "ars_idf, ars_idf_local"},
    {"id": "cnsa", "nom": "CNSA (Caisse nationale de solidarité pour l'autonomie)", "categorie": "caisse-nationale",
     "connecteur": "cnsa"},
]


@pytest.fixture
def petit_registre(monkeypatch):
    monkeypatch.setattr(imp, "EMETTEURS", financeurs.index_emetteurs(REGISTRE_TEST))
    monkeypatch.setattr(imp, "FINANCEURS", financeurs.construire(REGISTRE_TEST))


def test_source_reelle_emetteur_du_registre_et_fichier_conserve(petit_registre):
    local = fiche(financeur="ARS Normandie", scrape_metadata={"moteur": "ollama", "modele": "q", "source": "ars-normandie"})
    doc = imp.to_app_aap(local, "extraction_locale", MAINTENANT)
    m = doc["scrapeMetadata"]
    assert (m["source"], m["sourceNom"], m["fichier"]) == ("ars-normandie", "ARS Normandie", "extraction_locale")
    assert doc["territoriesEligible"] == ["normandie"]  # la fiche ne dit rien : territoire de l'emetteur
    doc = imp.to_app_aap(fiche(financeur="ARS Île-de-France"), "ars_idf", MAINTENANT)  # connecteur connu du registre
    assert doc["scrapeMetadata"]["source"] == "ars-ile-de-france" and doc["scrapeMetadata"]["fichier"] == "ars_idf"
    doc = imp.to_app_aap(fiche(), "ars_test", MAINTENANT)  # fichier inconnu du registre : le nom du fichier reste
    assert doc["scrapeMetadata"]["source"] == "ars_test" and doc["scrapeMetadata"]["sourceNom"] == "ars_test"
    imp.verifier_champs(doc, "test")  # les nouveaux champs sont dans scrapeMetadata, la liste blanche ne bouge pas


def test_six_orthographes_un_financeur_nom_extrait_conserve(petit_registre):
    noms = ["ARS Île-de-France", "ARS Ile-de-France", "Agence régionale de santé Île-de-France", "ARS IDF",
            "Agence Régionale de Santé (ARS) Île-de-France", "ARS Île-de-France – Délégation départementale de l'Essonne"]
    docs = [imp.to_app_aap(fiche(financeur=n), "ars_idf", MAINTENANT) for n in noms]
    assert {d["financeurName"] for d in docs} == {"ARS Île-de-France"}
    assert [d["scrapeMetadata"]["financeurExtrait"] for d in docs] == noms
    # Nom qu'aucune source du registre ne rattache (« Département du Rhône » l'est depuis la famille des collectivités)
    inconnu = imp.to_app_aap(fiche(financeur="Fondation Zéphyrine pour les essais"), "ars_test", MAINTENANT)
    assert inconnu["financeurName"] == "Fondation Zéphyrine pour les essais"  # rien ne le rattache : garde tel quel


def test_territoire_deduit_jamais_france_par_defaut(petit_registre):
    assert imp.to_app_aap(fiche(territoire="Calvados et Manche"), "ars_test", MAINTENANT)["territoriesEligible"] == ["normandie"]
    assert imp.to_app_aap(fiche(territoire="National"), "ars_test", MAINTENANT)["territoriesEligible"] == ["france"]
    assert imp.to_app_aap(fiche(territoire="Grand Ouest"), "ars_test", MAINTENANT)["territoriesEligible"] == ["non-precise"]
    assert imp.to_app_aap(fiche(), "ars_test", MAINTENANT)["territoriesEligible"] == ["non-precise"]
    cnsa = imp.to_app_aap(fiche(financeur="CNSA", scrape_metadata={"moteur": "ollama", "modele": "q", "source": "cnsa"}),
                          "extraction_locale", MAINTENANT)
    assert cnsa["territoriesEligible"] == ["france"] and cnsa["financeurName"] == "CNSA"  # emetteur national


def test_groupes_de_doublons_meme_titre_normalise_et_meme_financeur():
    import doublons

    fiches = [("a", {"title": "Appel à projets ESMS numérique 2026", "financeurName": "ARS Normandie"}),
              ("b", {"title": "ESMS Numérique 2026 : appel à projets", "financeurName": "ARS Normandie"}),
              ("c", {"title": "Appel à projets ESMS numérique 2026", "financeurName": "ARS Bretagne"}),
              ("d", {"title": "Autre appel", "financeurName": "ARS Normandie"})]
    groupes = doublons.groupes_de_doublons(fiches)
    assert [[i for i, _ in g] for g in groupes] == [["a", "b"]]


def _fiche(titre, financeur, source, cloture=None, url=None, par="", territoires=None):
    # Chaque fiche de test porte par défaut une adresse sur le site de sa source (changement doublons-appels-distincts)
    return {"title": titre, "financeurName": financeur, "externalUrl": url or f"https://{source}.fr/a",
            "scrapeMetadata": {"source": source}, "territoriesEligible": territoires or [],
            "deadline": datetime(*cloture, tzinfo=timezone.utc) if cloture else None,
            "validation": {"statut": "proposee", "par": par}}


RELAIS = {"lyonbiopole", "medicen-paris-region"}


def test_doublons_file_appel_repris_par_plusieurs_relais():
    """Changement doublons-file-a-valider : même date de clôture et mêmes mots distinctifs, financeurs différents."""
    import doublons

    fiches = [("bpi", _fiche("Appel à projets « Première Usine »", "Bpifrance", "bpifrance", (2027, 4, 6))),
              ("lyon", _fiche("France 2030 Première Usine", "Lyonbiopôle", "lyonbiopole", (2027, 4, 6))),
              ("medicen", _fiche("Appel A Projets France 2030 : « Première Usine »", "Medicen", "medicen-paris-region", (2026, 12, 15)))]
    groupes = doublons.groupes_file(fiches)
    assert [sorted(i for i, _ in g) for g in groupes] == [["bpi", "lyon"]]
    assert doublons.a_garder(groupes[0], RELAIS)[0] == "bpi"
    # Fiche du financeur lue en suivant le lien d'un relais (source = le relais) : gardée pour son vrai financeur
    via_relais = [("bpi", _fiche("Appel à projets « Première Usine »", "Bpifrance", "medicen-paris-region", (2027, 4, 6))),
                  ("lyon", _fiche("France 2030 Première Usine", "Lyonbiopôle Auvergne-Rhône-Alpes – appels à projets", "lyonbiopole", (2027, 4, 6)))]
    assert doublons.a_garder(via_relais, RELAIS) == ("bpi", "financeur réel (lu en suivant un relais)")


def test_doublons_file_appel_europeen_relaye():
    import doublons

    url = "https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/topic-details/HORIZON-HLTH-2027-01-DISEASE-08"
    fiches = [("relais", _fiche("HORIZON-HLTH-2027-01-DISEASE-08: Development of innovative antimicrobials", "Lyonbiopôle",
                                "lyonbiopole", (2027, 2, 17))),
              ("portail", _fiche("Development of innovative antimicrobials against pathogens", "Commission européenne",
                                 "portail-funding-tenders-commission-europeenne", (2027, 2, 17), url=url))]
    assert doublons.code_programme(fiches[1][1]) == "HORIZON-HLTH-2027-01-DISEASE-08"
    groupes = doublons.groupes_file(fiches)
    assert len(groupes) == 1 and doublons.a_garder(groupes[0], RELAIS)[0] == "portail"


def test_doublons_file_titres_proches_dates_differentes():
    import doublons

    fiches = [("a", _fiche("Appel à Projets 2027 « Soutien à l'émergence »", "Cancéropôle Nord-Ouest", "canceropole-nord-ouest", (2026, 10, 30))),
              ("b", _fiche("Appel à projets 2027 Soutien à l'émergence", "Cancéropôle Est", "canceropole-est", (2027, 1, 15)))]
    assert doublons.groupes_file(fiches) == []


def test_doublons_file_axes_distincts():
    """Changement doublons-numero-axe : l'Axe 3 et l'Axe 5 d'une même conférence ne sont pas le même appel."""
    import doublons

    cfppa = "Pas-de-Calais – Conférence des financeurs (CFPPA)"
    axe3 = _fiche("Appel à projets Axe 3 : coordination et appui des actions de prévention", cfppa,
                  "pas-de-calais-commission-des-financeurs", (2026, 11, 30))
    axe5 = _fiche("Appel à projets Axe 5 : actions collectives de prévention de la perte d'autonomie", cfppa,
                  "pas-de-calais-commission-des-financeurs", (2026, 11, 30))
    assert doublons.numero_axe(axe3["title"]) == "3" and doublons.numero_axe("Lot n° 2 : formation") == "2"
    assert doublons.groupes_file([("axe3", axe3), ("axe5", axe5)]) == []
    reprise = _fiche("AAP CFPPA 62 – Axe 5 : actions collectives de prévention", "Département du Pas-de-Calais",
                     "appelaprojets-org", (2026, 11, 30))
    assert [sorted(i for i, _ in g) for g in doublons.groupes_file([("axe5", axe5), ("reprise", reprise)])] == [["axe5", "reprise"]]


def test_import_a_valider_jamais_validee_par_le_modele():
    """Changement veille-autonome : avec --a-valider, une fiche nouvelle validée par le modèle entre en file « à valider » ;
    rejetée, à corriger ou relue par Monsieur DUCOUT, elle reste telle quelle."""
    modele = {"status": "published", "tags": [], "validation": {"statut": "validee", "par": "claude-haiku-5-5"}}
    d = imp.en_attente_de_validation(modele)
    assert d["status"] == "draft" and d["validation"]["statut"] == "proposee" and "a-verifier" in d["tags"]
    assert modele["status"] == "published"  # fonction pure
    rejetee = {"status": "archived", "tags": [], "validation": {"statut": "rejetee", "par": "claude-haiku-5-5"}}
    relue = {"status": "published", "tags": [], "validation": {"statut": "validee", "par": imp.RELECTEUR}}
    assert imp.en_attente_de_validation(rejetee) == rejetee and imp.en_attente_de_validation(relue) == relue


def test_doublons_file_appels_distincts():
    """Changement doublons-appels-distincts (faux doublons du 2026-11-13) : même programme dans deux régions, deux appels
    d'un même site aux titres proches, objets chiffrés différents ; un vrai relais reste rapproché."""
    import doublons

    def esms(ars, region):
        return _fiche("Programme ESMS numérique 2026 : appel à projets enfance en situation de handicap", ars,
                      f"ars-{region}", (2026, 10, 15), url=f"https://www.{region}.ars.sante.fr/esms-numerique-2026",
                      territoires=[region])
    assert doublons.groupes_file([("norm", esms("ARS Normandie", "normandie")), ("guad", esms("ARS Guadeloupe", "guadeloupe"))]) == []
    mayotte = "https://www.mayotte.ars.sante.fr/crsa-de-mayotte-representants-des-associations-"
    crsa = [("agees", _fiche("CRSA de Mayotte : représentants des associations de personnes âgées", "ARS Mayotte", "ars-mayotte",
                             (2026, 10, 23), url=mayotte + "de-personnes-agees", territoires=["mayotte"])),
            ("handi", _fiche("CRSA de Mayotte : représentant des associations de personnes handicapées", "ARS Mayotte", "ars-mayotte",
                             (2026, 10, 23), url=mayotte + "de-personnes-handicapees", territoires=["mayotte"]))]
    assert doublons.groupes_file(crsa) == []
    idf = [("ra", _fiche("Création d'une résidence autonomie de 62 à 80 places en Essonne", "ARS Île-de-France", "ars-ile-de-france",
                         (2026, 12, 1), territoires=["ile-de-france"])),
           ("ehpad", _fiche("Création d'un EHPAD de 100 places avec PASA en Essonne", "Département de l'Essonne", "appelaprojets-org",
                            (2026, 12, 1), territoires=["ile-de-france"]))]
    assert doublons.groupes_file(idf) == []
    assert doublons.nombres("Création d'un EHPAD de 100 places en 2027") == {"100"}
    relais = [("bpi", _fiche("Appel à projets « Première Usine »", "Bpifrance", "bpifrance", (2027, 4, 6), territoires=["france"])),
              ("lyon", _fiche("France 2030 Première Usine", "Lyonbiopôle", "lyonbiopole", (2027, 4, 6), territoires=["auvergne-rhone-alpes"]))]
    assert len(doublons.groupes_file(relais)) == 1


def test_rejet_des_doublons_epargne_les_fiches_relues():
    """Changement rejet-des-doublons : les fiches marquées « rejeter » reçoivent archived et rejetee au nom de la séance ;
    une fiche relue par Monsieur DUCOUT n'est jamais touchée ; l'Axe 3 n'est pas rejeté."""
    import doublons
    import rejeter_doublons

    titre = "Appel à projets Challenge prévention"
    fiches = [("garde", _fiche(titre, "Lyonbiopôle", "lyonbiopole", (2028, 12, 31), par=imp.RELECTEUR)),
              ("relue", _fiche(titre, "Lyonbiopôle", "lyonbiopole", (2028, 12, 31), par=imp.RELECTEUR)),
              ("auto", _fiche(titre, "Lyonbiopôle", "lyonbiopole", (2028, 12, 31))),
              ("axe3", _fiche("Appel à projets Axe 3 : coordination", "CFPPA 62", "pas-de-calais", (2026, 11, 30))),
              ("axe5", _fiche("Appel à projets Axe 5 : coordination", "CFPPA 62", "pas-de-calais", (2026, 11, 30)))]
    a_ecrire, relues = rejeter_doublons.rejets(doublons.groupes_file(fiches), RELAIS, "2026-11-13")
    assert [i for i, _, _ in a_ecrire] == ["auto"] and [i for i, _ in relues] == ["relue"]
    maj = a_ecrire[0][2]
    assert maj["status"] == "archived" and maj["validation"]["statut"] == "rejetee"
    assert maj["validation"]["par"] == rejeter_doublons.PAR and "garde" in maj["validation"]["commentaire"]
    assert maj["validation"]["date"] == "2026-11-13"


def test_doublons_file_garde_la_fiche_relue():
    import doublons

    g = [("relue", _fiche("Challenge prévention", "Lyonbiopôle", "lyonbiopole", (2028, 12, 31), par=imp.RELECTEUR)),
         ("officielle", _fiche("Challenge prévention", "Bpifrance", "bpifrance", (2028, 12, 31)))]
    assert doublons.a_garder(g, RELAIS)[0] == "relue"


# Petit registre et petite table recopiés des vrais fichiers (entrées du 2026-11-27) : le test ne dépend plus de
# registre.json ni de financeurs.json, qu'un changement de données pouvait casser (audit du plan niveau A, troisième
# passe, point 20). Constantes du module et non tables reconstruites à chaque test, parce que financeurs._index garde
# son calcul en cache selon id(table) : une table neuve pourrait reprendre l'identifiant d'une table d'un autre test.
# Les deux dernières entrées sont les concurrentes de la vraie table, gardées pour que le test prouve toujours le
# départage : tous les mots de « Horizon Europe – Cluster Santé » sont dans la parenthèse, seule la règle « le premier
# cité gagne » fait sortir la Commission (sans elle, le nom le plus long l'emporterait) ; le portail a aussi l'alias
# « Commission européenne », d'où un départage par le nom et un alias partagé par deux entrées (relecture du lot).
REGISTRE_RELAIS = [
    {"id": "lyonbiopole", "nom": "Lyonbiopôle Auvergne-Rhône-Alpes – appels à projets", "categorie": "autre",
     "perimetre": "sante", "connecteur": "", "relais": True},
]
FINANCEURS_RELAIS = {
    "commission-europeenne-financement-sante": {"nom": "Commission européenne", "categorie": "europe",
                                                "alias": ["Commission européenne", "Commission européenne – financement santé"]},
    "horizon-europe-cluster-sante-pcn-france": {"nom": "Horizon Europe – Cluster Santé (PCN France)", "categorie": "europe",
                                                "alias": ["Horizon Europe – Cluster Santé",
                                                          "Horizon Europe – Cluster Santé (PCN France)", "PCN France"]},
    "portail-funding-tenders-commission-europeenne": {"nom": "Portail Funding & Tenders (Commission européenne)",
                                                      "categorie": "europe",
                                                      "alias": ["Commission européenne", "Portail Funding & Tenders",
                                                                "Portail Funding & Tenders (Commission européenne)"]},
}


def test_financeur_reel_d_un_relais_a_l_import(monkeypatch):
    """Changement financeur-reel-des-relais : une fiche de Lyonbiopôle (relais) affiche le financeur cité entre parenthèses."""
    monkeypatch.setattr(imp, "EMETTEURS", financeurs.index_emetteurs(REGISTRE_RELAIS))
    monkeypatch.setattr(imp, "FINANCEURS", FINANCEURS_RELAIS)
    extrait = ("Lyonbiopôle Auvergne-Rhône-Alpes – appels à projets (appel émis par la Commission européenne, programme "
               "HORIZON EUROPE - CLUSTER SANTE)")
    item = {"titre": "HORIZON-HLTH-2027-01-DISEASE-08: Development of innovative antimicrobials", "financeur": extrait,
            "description": "Appel européen.", "url_source": "https://lyonbiopole.com/appel/x", "date_cloture": "2027-02-17",
            "scrape_metadata": {"source": "lyonbiopole", "moteur": "api"}}
    doc = imp.to_app_aap(item, "extraction_api", MAINTENANT)
    assert doc["financeurName"] == "Commission européenne"
    assert doc["scrapeMetadata"]["financeurExtrait"] == extrait


def test_profil_admin_impose_le_role_et_garde_le_reste():
    import creer_admin

    neuf = creer_admin.profil_admin("a@b.fr", None, "T0")
    assert neuf["userType"] == "admin" and neuf["profileComplete"] is True and neuf["createdAt"] == "T0"
    assert neuf["subscriptionStatus"] == "active" and neuf["subscriptionPlan"] is None
    existant = {"userType": "porteur", "createdAt": "T-1", "notificationPreferences": {"email": False}, "profileComplete": False}
    promu = creer_admin.profil_admin("a@b.fr", existant, "T0")
    assert promu["userType"] == "admin" and promu["createdAt"] == "T-1" and promu["notificationPreferences"] == {"email": False}
    assert promu["profileComplete"] is True and promu["email"] == "a@b.fr"


def test_import_reporte_le_resume_du_controle_du_modele():
    # verification-assistee-haiku : le resume (champs douteux) part dans scrapeMetadata, le detail reste dans les fichiers.
    v = {"modele": "claude-haiku-5-5", "le": "2026-10-15T11:00:00", "douteux": ["date_cloture"], "est_un_appel": True,
         "champs": {"date_cloture": {"verdict": "faux", "correction": "2026-11-30", "raison": "page"}}}
    doc = imp.to_app_aap(fiche(scrape_metadata={"moteur": "ollama", "modele": "q", "verification": v}), "x", MAINTENANT)
    assert doc["scrapeMetadata"]["verification"] == {"modele": "claude-haiku-5-5", "le": "2026-10-15T11:00:00",
                                                     "douteux": ["date_cloture"], "estUnAppel": True}
    assert "champs" not in doc["scrapeMetadata"]["verification"]
    imp.verifier_champs(doc, "test")
    assert "verification" not in imp.to_app_aap(fiche(), "x", MAINTENANT)["scrapeMetadata"]


def test_le_controle_du_modele_vaut_relecture_sauf_verdict_humain():
    # Demande de Monsieur DUCOUT du 2026-10-15 (midi) : Haiku valide a sa place ; son verdict a lui l'emporte toujours.
    import verification  # noqa: E402
    ver = {"modele": "claude-haiku-5-5", "le": "2026-10-15T11:00:00", "douteux": ["date_cloture"], "est_un_appel": True,
           "champs": {"date_cloture": {"verdict": "manquant", "correction": "2026-11-30", "raison": "page"}}}
    item = fiche(date_cloture=None, scrape_metadata={"moteur": "ollama", "modele": "q", "champ": "sante", "verification": ver})
    decision = verification.decision_du_modele(item)
    doc = imp.to_app_aap(verification.appliquer_corrections(item, decision), "x", MAINTENANT)
    doc = imp.appliquer_verdict(doc, None)
    doc = imp.appliquer_decision_du_modele(imp.champ_en_attente(doc, AUJOURDHUI), decision)
    assert doc["deadline"].date().isoformat() == "2026-11-30"
    assert doc["validation"]["statut"] == "validee" and doc["validation"]["par"] == "claude-haiku-5-5"
    assert "a-verifier" not in doc["tags"] and doc["status"] == "published"
    imp.verifier_champs(doc, "test")
    # Rejet par le modele : archive
    ver_non = {**ver, "est_un_appel": False, "douteux": []}
    item_non = fiche(scrape_metadata={"moteur": "ollama", "modele": "q", "champ": "sante", "verification": ver_non})
    d_non = verification.decision_du_modele(item_non)
    doc_non = imp.appliquer_decision_du_modele(imp.appliquer_verdict(imp.to_app_aap(item_non, "x", MAINTENANT), None), d_non)
    assert doc_non["validation"]["statut"] == "rejetee" and doc_non["status"] == "archived"
    # Verdict humain existant : rien ne bouge
    humain = imp.appliquer_verdict(imp.to_app_aap(item, "x", MAINTENANT), {"verdict": "aap-a-corriger", "commentaire": "c"})
    assert imp.appliquer_decision_du_modele(humain, decision)["validation"]["par"] == imp.RELECTEUR
    # Fiche hors champ : écartée d'office (selection-des-appels, 2026-11-26), la décision du modèle ne la reprend pas
    hors = imp.champ_en_attente(imp.appliquer_verdict(imp.to_app_aap(
        fiche(scrape_metadata={"moteur": "ollama", "modele": "q", "champ": "hors-champ", "verification": ver}), "x", MAINTENANT), None), AUJOURDHUI)
    assert imp.appliquer_decision_du_modele(hors, decision)["validation"]["statut"] == "rejetee"


def test_appliquer_controle_modifications_n_ecrit_que_le_necessaire():
    # Migration appliquer_controle.py : validation au nom du modele, tags, champs corriges ; status seulement si rejetee.
    import appliquer_controle as ac  # noqa: E402
    import verification  # noqa: E402
    ver = {"modele": "claude-haiku-5-5", "le": "2026-10-15T11:00:00", "douteux": ["date_cloture", "enveloppe_globale"],
           "est_un_appel": True, "champs": {"date_cloture": {"verdict": "manquant", "correction": "2026-11-30"},
                                            "enveloppe_globale": {"verdict": "manquant", "correction": "910000"}}}
    item = fiche(date_cloture=None, scrape_metadata={"moteur": "ollama", "modele": "q", "champ": "sante", "verification": ver})
    maj = ac.modifications(item, "x", verification.decision_du_modele(item), MAINTENANT, AUJOURDHUI)
    assert set(maj) == {"validation", "tags", "deadline", "budgetTotal", "scrapeMetadata.enveloppeGlobale"}
    assert maj["validation"]["statut"] == "validee" and maj["deadline"].date().isoformat() == "2026-11-30"
    assert maj["budgetTotal"] == 910000 and "a-verifier" not in maj["tags"] and "sans-date-cloture" not in maj["tags"]
    rejet = fiche(scrape_metadata={"moteur": "ollama", "modele": "q", "champ": "sante", "verification": {**ver, "est_un_appel": False, "douteux": []}})
    assert ac.modifications(rejet, "x", verification.decision_du_modele(rejet), MAINTENANT, AUJOURDHUI)["status"] == "archived"


def test_import_pose_la_date_d_extraction():
    # mention-relecture-fiches : extraitLe = produite_le (local, API), sinon scraped_at (connecteur), sinon vide.
    assert imp.to_app_aap(fiche(scrape_metadata={"moteur": "api", "modele": "h", "produite_le": "2026-10-19T10:12:00"}), "x", MAINTENANT)["scrapeMetadata"]["extraitLe"] == "2026-10-19T10:12:00"
    assert imp.to_app_aap(fiche(scrape_metadata={"scraped_at": "2026-10-09T08:00:00"}), "x", MAINTENANT)["scrapeMetadata"]["extraitLe"] == "2026-10-09T08:00:00"
    assert imp.to_app_aap(fiche(), "x", MAINTENANT)["scrapeMetadata"]["extraitLe"] == ""


def test_reporter_valeurs_api_ne_retient_que_les_ecarts():
    # extraction-api-v4 2.3 : les champs metier d'une fiche validee par le modele prennent les valeurs API qui different.
    import reporter_valeurs_api as rva  # noqa: E402
    item = fiche(date_cloture="2026-11-30", montant_max=36000, scrape_metadata={"moteur": "api", "modele": "h", "champ": "sante",
                 "produite_le": "2026-10-19T10:00:00", "verification": {"modele": "h", "le": "2026-10-19T11:00:00", "douteux": [],
                                                                        "est_un_appel": True, "champs": {}}})
    nouveau = rva.document_api(item, "extraction_api", MAINTENANT, AUJOURDHUI)
    assert nouveau["validation"]["statut"] == "validee" and nouveau["budgetMax"] == 36000
    existant = {**nouveau, "budgetMax": 21000, "deadline": nouveau["deadline"], "validation": dict(nouveau["validation"])}
    maj = rva.ecarts(existant, nouveau)
    assert maj == {"budgetMax": 36000}
    assert rva.ecarts(nouveau, nouveau) == {}


def test_import_pose_collecte_le_et_derniere_vue_meme_sur_une_fiche_validee():
    # fraicheur-dates-collecte : collecteLe depuis collecte_le (sinon scraped_at), derniereVueLe = date de l'import,
    # champs techniques donc envoyes aussi sur un document existant valide.
    d = imp.to_app_aap(fiche(scrape_metadata={"moteur": "ollama", "modele": "q", "collecte_le": "2026-10-13T16:58:00", "produite_le": "2026-10-19T10:00:00"}), "x", MAINTENANT)
    assert d["scrapeMetadata"]["collecteLe"] == "2026-10-13T16:58:00" and d["scrapeMetadata"]["derniereVueLe"] == MAINTENANT.isoformat()
    assert imp.to_app_aap(fiche(scrape_metadata={"scraped_at": "2026-10-09T08:00:00"}), "x", MAINTENANT)["scrapeMetadata"]["collecteLe"] == "2026-10-09T08:00:00"
    valide = imp.appliquer_verdict(d, {"verdict": "aap-juste", "commentaire": "", "date": "2026-10-19"})
    envoye = imp.document_a_envoyer(valide, existe=True)
    assert "scrapeMetadata" in envoye and "title" not in envoye and envoye["validation"]["par"] == imp.RELECTEUR


def test_un_verdict_humain_atteint_un_document_existant():
    # Constat du 2026-10-19 : validation etait protegee meme quand un verdict humain venait d'etre donne.
    doc = imp.appliquer_verdict({"title": "T", "status": "published", "publishedAt": 1, "tags": ["a-verifier"]},
                                {"verdict": "aap-juste", "commentaire": "", "date": "2026-10-19"})
    envoye = imp.document_a_envoyer(doc, existe=True)
    assert envoye["validation"]["par"] == imp.RELECTEUR and "publishedAt" not in envoye
    assert "title" not in envoye and "tags" not in envoye  # validee : les champs metier, tags compris, restent proteges
    rejet = imp.appliquer_verdict({"title": "T", "status": "published", "publishedAt": 1, "tags": []},
                                  {"verdict": "hors-champ", "commentaire": "", "date": "2026-10-19"})
    assert imp.document_a_envoyer(rejet, existe=True)["status"] == "archived"


def test_derniere_vue_depuis_le_rejeu_et_peremption():
    # rejeu-collecte-veille : derniereVueLe = vue_rubrique_le quand le rejeu l'a posee, absences reporte ;
    # perimer_fiches : publiee, deux absences, sans verdict humain -> a corriger ; verdict humain intouche.
    import perimer_fiches as pf  # noqa: E402
    d = imp.to_app_aap(fiche(scrape_metadata={"moteur": "api", "modele": "h", "vue_rubrique_le": "2026-10-27", "absences": 1}), "x", MAINTENANT)
    assert d["scrapeMetadata"]["derniereVueLe"] == "2026-10-27" and d["scrapeMetadata"]["absences"] == 1
    assert imp.to_app_aap(fiche(), "x", MAINTENANT)["scrapeMetadata"]["absences"] == 0
    perime = {"status": "published", "tags": ["x"], "validation": {"statut": "validee", "par": "claude-haiku-5-5", "commentaire": "", "date": ""},
              "scrapeMetadata": {"absences": 2}}
    maj = pf.peremption(perime, AUJOURDHUI)
    assert maj["validation"]["statut"] == "a_corriger" and "2 rejeux" in maj["validation"]["commentaire"] and "a-verifier" in maj["tags"]
    assert pf.peremption({**perime, "scrapeMetadata": {"absences": 1}}, AUJOURDHUI) is None
    assert pf.peremption({**perime, "validation": {"statut": "validee", "par": imp.RELECTEUR}}, AUJOURDHUI) is None
    assert pf.peremption({**perime, "status": "draft"}, AUJOURDHUI) is None
    deja = {**perime, "validation": maj["validation"]}
    assert pf.peremption(deja, AUJOURDHUI) is None


# ---------------------------------------------------------------- administration-controle (2026-10-20)

def test_une_fiche_non_validee_entre_en_brouillon():
    """Decision du 2026-10-20 : seules les fiches controlees sont publiees ; proposee ou a_corriger -> brouillon,
    validee (humain ou modele) -> publiee, verdict humain a corriger laisse tel quel."""
    base = {"status": "published", "tags": []}
    proposee = {**base, "validation": {"statut": "proposee", "par": "", "commentaire": "", "date": ""}}
    assert imp.publication_selon_controle(proposee)["status"] == "draft"
    a_corriger_modele = {**base, "validation": {"statut": "a_corriger", "par": "claude-haiku-5-5", "commentaire": "", "date": ""}}
    assert imp.publication_selon_controle(a_corriger_modele)["status"] == "draft"
    validee = {**base, "validation": {"statut": "validee", "par": "claude-haiku-5-5", "commentaire": "", "date": ""}}
    assert imp.publication_selon_controle(validee)["status"] == "published"
    humain = {**base, "validation": {"statut": "a_corriger", "par": imp.RELECTEUR, "commentaire": "", "date": ""}}
    assert imp.publication_selon_controle(humain)["status"] == "published"
    assert proposee["status"] == "published"  # fonction pure : l'entree n'est pas modifiee


# ---------------------------------------------------------------- qualification-appels (jour 2 du plan MVP, 2026-10-20)

def test_la_qualification_est_portee_sur_le_document():
    item = {"scrape_metadata": {"qualification": {"destinataires": ["public", "prive-non-lucratif"], "type_appel": "ami",
                                                  "objets": ["immobilier"], "date_ouverture": "2026-11-02",
                                                  "pieces_attendues": ["Dossier", "Budget"], "champ": "sante",
                                                  "modele": "claude-haiku-5-5", "le": "2026-10-20T21:00:00"}}}
    doc = {"status": "published", "tags": [], "requiredDocuments": []}
    d = imp.appliquer_qualification(doc, item, AUJOURDHUI)
    assert d["qualification"] == {"destinataires": ["public", "prive-non-lucratif"], "typeAppel": "ami", "objets": ["immobilier"],
                                  "dateOuverture": "2026-11-02", "par": "claude-haiku-5-5", "le": "2026-10-20"}
    assert d["startDate"].date().isoformat() == "2026-11-02"
    assert d["requiredDocuments"] == ["Dossier", "Budget"]
    assert d["status"] == "published"
    assert doc.get("qualification") is None  # fonction pure


# Hors champ par la qualification : écarté d'office depuis le 2026-11-26, test dans test_selection_import.py.


def test_une_qualification_humaine_en_base_n_est_pas_ecrasee():
    doc = {"title": "t", "qualification": {"destinataires": ["public"], "par": "claude-haiku-5-5"}, "status": "published",
           "validation": {"statut": "validee", "par": "claude-haiku-5-5", "commentaire": "", "date": ""}}
    existant = {"qualification": {"destinataires": ["prive-lucratif"], "par": imp.RELECTEUR}}
    assert "qualification" not in imp.document_a_envoyer(doc, True, existant)
    assert "qualification" in imp.document_a_envoyer(doc, True, {"qualification": {"par": "claude-haiku-5-5"}})


def test_doublons_file_meme_financeur_meme_edition_une_date_manquante():
    """Changement tri-automatique-file (2026-11-18) : Fondation Béatrice Denys 2026-2027 reprise par un relais sans date
    et publiée par la FRM au 22 novembre ; l'édition 2025-2026 reste un autre appel."""
    import doublons

    relais = ("relais", _fiche("Appel à Projets de la Fondation Béatrice Denys 2026-2027", "Fondation Béatrice Denys",
                               "biotech-sante-bretagne", territoires=["bretagne"]))
    officielle = ("frm", _fiche("Appel à projets 2026-2027 – 28e prix de la Fondation Béatrice Denys (de la recherche biomédicale à la création d'entreprise)",
                                "Fondation Béatrice Denys (sous l'égide de la Fondation pour la Recherche Médicale)", "frm", (2026, 11, 22),
                                territoires=["france"]))
    ancienne = ("2025", _fiche("AAP Fondation Béatrice Denys 2025-2026", "Fondation Béatrice Denys (diffusé par le Cancéropôle CLARA)",
                               "canceropole-clara"))
    groupes = doublons.groupes_file([relais, officielle, ancienne])
    assert [sorted(i for i, _ in g) for g in groupes] == [["frm", "relais"]]


def test_doublons_file_meme_financeur_meme_annee_appels_differents():
    import doublons

    a = ("a", _fiche("Appel à projets 2026 : vivre avec une maladie psychique", "Fondation de France", "fondation-de-france"))
    b = ("b", _fiche("Appel à projets 2026 : soutien aux proches aidants", "Fondation de France", "fondation-de-france-2",
                     (2026, 12, 1), url="https://autre.fr/b"))
    assert doublons.groupes_file([a, b]) == []



def test_une_fiche_validee_en_base_garde_ses_champs_meme_avec_a_valider():
    """corrections-chaine-du-lundi 1.2 (2026-11-22) : avec --a-valider, le statut recalculé passe à « proposee », et la
    protection des champs métier, qui ne lisait que ce statut, tombait : la date corrigée par Monsieur DUCOUT dans
    /aap/:id/edit était remise à nulle chaque lundi. La protection lit aussi la fiche en base."""
    assert {"title", "deadline"} <= set(imp.CHAMPS_METIER)
    recalcule = {"title": "Titre extrait", "deadline": None, "status": "draft", "validation": {"statut": "proposee"}}
    for par in (imp.RELECTEUR, "contrôle du modèle (tri automatique)"):
        existant = {"title": "Titre corrigé", "deadline": "2026-12-15", "validation": {"statut": "validee", "par": par}}
        envoye = imp.document_a_envoyer(recalcule, existe=True, existant=existant)
        assert "title" not in envoye and "deadline" not in envoye, par
    # Fiche encore « proposée » en base : l'import peut la compléter comme avant
    envoye = imp.document_a_envoyer(recalcule, existe=True, existant={"validation": {"statut": "proposee"}})
    assert envoye["title"] == "Titre extrait"



def test_champ_incertain_apres_un_echec_repris_de_la_qualification():
    """corrections-chaine-du-lundi 1.6 (2026-11-22) : quand la question du champ échoue (délai d'Ollama dépassé), la fiche
    reste « incertain » ; rien ne la repose, et le tri la laisse dans la file chaque lundi. La qualification, posée
    ensuite, donne pourtant le champ : il remplace « incertain » dans ce seul cas."""
    doc = {"title": "T", "scrapeMetadata": {"champ": "incertain", "champRaison": "échec : TimeoutError: timed out"}}
    item = {"scrape_metadata": {"qualification": {"champ": "sante", "type_appel": "subvention", "modele": "qwen3:8b"}}}
    d = imp.appliquer_qualification(doc, item, date(2026, 11, 22))
    assert d["scrapeMetadata"]["champ"] == "sante" and "qualification" in d["scrapeMetadata"]["champRaison"]
    # Un « incertain » répondu par le modèle (pas un échec) reste tel quel
    doc2 = {"title": "T", "scrapeMetadata": {"champ": "incertain", "champRaison": "texte ambigu"}}
    assert imp.appliquer_qualification(doc2, item, date(2026, 11, 22))["scrapeMetadata"]["champ"] == "incertain"



def test_montants_en_millions_et_en_milliers():
    """Plan niveau A, lot 2.5 (2026-11-24) : « 12 millions d'euros » devenait 12 euros."""
    assert imp.parse_budget_total("12 millions d'euros") == 12_000_000
    assert imp.parse_budget_total("1,5 million €") == 1_500_000
    assert imp.parse_budget_total("2,5 M€") == 2_500_000
    assert imp.parse_budget_total("300 k€") == 300_000
    assert imp.parse_budget_total("1 milliard d'euros") == 1_000_000_000
    assert imp.parse_budget_total("2 500 000 euros") == 2_500_000
    assert imp.parse_budget_total("entre 10 000 et 50 000 euros") is None


def test_montants_point_decimal_devant_un_multiplicateur():
    """Relecture du 2026-11-25 (constats 19 et 39) : le point était lu comme séparateur de milliers devant « millions » ou
    « M€ », d'où « 7.6 millions » = 76 M€ ; deux valeurs réelles de scraping/results/extraction_api.json en tête.
    Même suivi de trois chiffres, le point reste une décimale : la page de la fiche du GIRCI Grand Ouest donne 1,12 million
    (projets de 300 000 €), et une lecture en milliers donnait 1,12 milliard (contre-vérification du 2026-11-25)."""
    assert imp.parse_budget_total("7.6 millions de FEDER") == 7_600_000
    assert imp.parse_budget_total("1.120 millions d'euros alloué au GIRCI Grand Ouest") == 1_120_000
    assert imp.parse_budget_total("2.5 M€") == 2_500_000
    assert imp.parse_budget_total("1.5 million") == 1_500_000
    assert imp.parse_budget_total("1.25 Md€") == 1_250_000_000
    assert imp.parse_budget_total("12.500 k€") == 12_500
    assert imp.parse_budget_total("1.500 millions") == 1_500_000
    assert imp.parse_budget_total("12.000 €") == 12_000  # sans multiplicateur, le point sépare toujours les milliers
    assert imp.parse_budget_total("1.500.000 euros") == 1_500_000
    assert imp.parse_budget_total("1.500.000 millions") is None  # plusieurs points devant un multiplicateur : ambigu


def test_un_reimport_ne_remet_pas_les_compteurs_a_zero_ni_l_adresse_corrigee():
    """Plan niveau A, lot 2.5 : chaque import remettait vues et candidatures à zéro, et réécrivait l'adresse officielle et
    les secteurs corrigés dans l'application sur une fiche validée."""
    recalcule = {"title": "T", "views": 0, "applicationsCount": 0, "externalUrl": "https://ancienne", "sectorsTargeted": ["x"],
                 "status": "draft", "validation": {"statut": "proposee"}}
    envoye = imp.document_a_envoyer(recalcule, existe=True, existant={"validation": {"statut": "validee"}, "views": 31})
    assert "views" not in envoye and "applicationsCount" not in envoye
    assert "externalUrl" not in envoye and "sectorsTargeted" not in envoye
    assert imp.document_a_envoyer(recalcule, existe=False)["views"] == 0  # création : compteurs posés à zéro


def test_appel_clos_selon_l_api_jamais_publie_depuis_la_version_locale_sans_date(tmp_path, monkeypatch, capsys):
    """Relecture critique du 2026-12-01 (donnees-rgpd 3) : la même adresse lue par l'API (clôture passée) et par le modèle
    local (sans date). Le filtre « appel clos » passait avant la fusion : la version de l'API était écartée, la version
    locale sans date restait seule et partait en base « Date de clôture non précisée ». La version retenue par la fusion
    (l'API) est close : rien n'est importé."""
    import json

    resultats = tmp_path / "results"
    resultats.mkdir()
    url = "https://www.chu-test.fr/appel-simulation"
    api = fiche(titre="Recherche en simulation", url_source=url, date_cloture="2026-03-30",
                scrape_metadata={"moteur": "api", "modele": "claude-haiku-5-5"})
    locale = fiche(titre="Recherche en simulation", url_source=url, date_cloture=None,
                   scrape_metadata={"moteur": "ollama", "modele": "qwen3:8b"})
    (resultats / "extraction_api.json").write_text(json.dumps([api], ensure_ascii=False), encoding="utf-8")
    (resultats / "extraction_locale.json").write_text(json.dumps([locale], ensure_ascii=False), encoding="utf-8")
    monkeypatch.setattr(imp, "RESULTS_DIR", resultats)
    monkeypatch.setattr(imp, "VERDICTS", tmp_path / "absent.json")
    monkeypatch.setattr(imp, "CORRECTIONS", tmp_path / "absent2.json")
    monkeypatch.setattr(sys, "argv", ["import_to_firestore.py", "--dry-run"])
    assert imp.main() == 0
    sortie = capsys.readouterr().out
    assert "a importer : 0 " in sortie and "'expire': 1" in sortie


def test_une_correction_de_l_administrateur_survit_aux_imports_suivants():
    """Relecture critique du 2026-12-01 (securite 5, donnees-rgpd 2 b) : Monsieur DUCOUT corrige avec « Modifier » une
    fiche encore « Proposée » ; le formulaire (aapService.updateAap) ne réécrit que les champs du formulaire et updatedAt,
    sans toucher validation. L'import suivant réécrivait titre, clôture et territoires avec la valeur du modèle. Une fiche
    modifiée depuis son dernier import (updatedAt postérieur à scrapeMetadata.importedAt) garde ses champs métier, à cet
    import et aux suivants."""
    importe_le = datetime(2026, 11, 23, 8, 0, tzinfo=timezone.utc)
    corrige_le = datetime(2026, 11, 24, 15, 0, tzinfo=timezone.utc)
    ident, doc = document()
    col = FauxCollection({ident: {"status": "draft", "title": "Titre corrigé", "deadline": "D-corrigée",
                                  "territoriesEligible": ["bretagne"], "updatedAt": corrige_le,
                                  "validation": {"statut": "proposee", "par": "qwen3:8b"},
                                  "scrapeMetadata": {"source": "ars-test", "importedAt": importe_le}}})
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT.replace(month=12, day=1))
    stocke = col.magasin[ident]
    assert stocke["title"] == "Titre corrigé" and stocke["deadline"] == "D-corrigée"
    assert stocke["territoriesEligible"] == ["bretagne"]
    # Import suivant : updatedAt et importedAt ont été remis à la même heure par l'import, la correction tient toujours
    ident, doc = document()
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT.replace(month=12, day=8))
    assert col.magasin[ident]["title"] == "Titre corrigé"
    # Fiche jamais modifiée dans l'application : la proposition du modèle est rafraîchie, comme avant
    ident2, doc2 = document(url_source="https://ars.fr/autre-appel")
    col.magasin[ident2] = {"status": "draft", "title": "Ancien titre", "updatedAt": importe_le,
                           "validation": {"statut": "proposee", "par": "qwen3:8b"},
                           "scrapeMetadata": {"source": "ars-test", "importedAt": importe_le}}
    imp.ecrire_documents(col, FauxBatch, [(ident2, doc2)], MAINTENANT.replace(month=12, day=8))
    assert col.magasin[ident2]["title"] == "Appel test"


def test_l_import_sauvegarde_les_documents_existants_avant_d_ecrire(tmp_path):
    """Relecture critique du 2026-12-01 (securite 5) : l'import réécrivait des documents sans sauvegarde préalable,
    contrairement à trier_file.py. Les documents existants sont écrits dans un fichier avant toute écriture."""
    import json

    ident, doc = document()
    col = FauxCollection({ident: {"status": "draft", "title": "Ancien titre", "validation": {"statut": "proposee"},
                                  "deadline": datetime(2027, 6, 30, tzinfo=timezone.utc)}})
    sauvegarde = tmp_path / "import.json"
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT, sauvegarde=sauvegarde)
    sauve = json.loads(sauvegarde.read_text(encoding="utf-8"))
    assert sauve[ident]["title"] == "Ancien titre" and sauve[ident]["deadline"].startswith("2027-06-30")
    assert col.magasin[ident]["title"] == "Appel test"


def test_un_verdict_ancien_du_fichier_n_ecrase_pas_une_decision_plus_recente_de_l_application():
    """Relecture critique du 2026-12-01 (securite 11, donnees-rgpd 8) : « aap-juste » au 26/11 dans verdicts_fiches.json,
    puis rejet de la fiche dans /admin/aaps le 28/11 (rejetee, archived, par Monsieur DUCOUT). L'import réappliquait le
    verdict du fichier et republiait la fiche. Le verdict du fichier n'est appliqué que s'il est d'un jour postérieur."""
    rejet = {"statut": "rejetee", "commentaire": "pas un appel", "date": "2026-11-28", "par": imp.RELECTEUR}
    ident, doc = document({"verdict": "aap-juste", "commentaire": "", "date": "2026-11-26 11:31"})
    col = FauxCollection({ident: {"status": "archived", "validation": dict(rejet), "title": "Appel test"}})
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    assert col.magasin[ident]["status"] == "archived" and col.magasin[ident]["validation"] == rejet
    # Un verdict du fichier postérieur à la décision en base l'emporte toujours (constat du 2026-10-19)
    ident, doc = document({"verdict": "aap-juste", "commentaire": "", "date": "2026-11-30 09:00"})
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    assert col.magasin[ident]["status"] == "published" and col.magasin[ident]["validation"]["statut"] == "validee"


def test_une_cloture_changee_a_la_source_renvoie_une_fiche_validee_par_un_modele_a_corriger():
    """Relecture critique du 2026-12-01 (donnees-rgpd 2 a) : fiche publiée, validée par claude-haiku-5-5, clôture en base
    le 2027-06-30 (« Pré-annonce ») ; la source donne maintenant le 2027-01-21. L'import gelait la fiche et elle annonçait
    une clôture cinq mois trop tard. Elle sort de la recherche (« à corriger ») avec les deux dates en commentaire ; les
    valeurs en base ne sont pas réécrites, car une correction faite à la main avant ce jour n'a pas laissé de trace."""
    cloture_base = datetime(2027, 6, 30, tzinfo=timezone.utc)
    modele = {"statut": "validee", "par": "claude-haiku-5-5", "date": "2026-11-20", "commentaire": ""}
    # Texte collecté de nouveau le 2026-11-30, la fiche en base venant de la collecte du 2026-10-21
    ident, doc = document(titre="THCS – Appel transnational conjoint 2027", date_cloture="2027-01-21",
                          scrape_metadata={"moteur": "connecteur", "modele": "claude-sonnet-4-6",
                                           "collecte_le": "2026-11-30T06:00:00"})
    col = FauxCollection({ident: {"status": "published", "title": "Pré-annonce : THCS – Appel transnational conjoint 2027",
                                  "deadline": cloture_base, "validation": dict(modele),
                                  "scrapeMetadata": {"collecteLe": "2026-10-21T06:00:00"}}})
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    stocke = col.magasin[ident]
    assert stocke["validation"]["statut"] == "a_corriger" and stocke["validation"]["par"] != imp.RELECTEUR
    assert "2027-01-21" in stocke["validation"]["commentaire"] and "2027-06-30" in stocke["validation"]["commentaire"]
    assert stocke["deadline"] == cloture_base and stocke["title"].startswith("Pré-annonce")  # rien de réécrit
    # Fiche validée par Monsieur DUCOUT, ou même date : rien ne change
    for existant in ({"status": "published", "deadline": cloture_base,
                      "validation": {"statut": "validee", "par": imp.RELECTEUR, "date": "2026-11-20"}},
                     {"status": "published", "deadline": datetime(2027, 1, 21, tzinfo=timezone.utc), "validation": dict(modele)}):
        col = FauxCollection({ident: existant})
        imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
        assert col.magasin[ident]["validation"]["statut"] == "validee"


def test_une_fiche_renvoyee_pour_sa_cloture_garde_ses_valeurs_jusqu_a_la_decision():
    """Suite du cas précédent : à l'import suivant, la fiche n'est plus « validee » ; sans cette règle, ses champs métier
    étaient réécrits avec la valeur extraite avant que Monsieur DUCOUT ait tranché."""
    cloture_base = datetime(2027, 6, 30, tzinfo=timezone.utc)
    ident, doc = document(titre="THCS – Appel transnational conjoint 2027", date_cloture="2027-01-21")
    col = FauxCollection({ident: {"status": "published", "title": "Pré-annonce : THCS", "deadline": cloture_base,
                                  "validation": {"statut": "a_corriger", "par": imp.PAR_CLOTURE_CHANGEE,
                                                 "commentaire": "clôture lue à la source : 2027-01-21"}}})
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    assert col.magasin[ident]["deadline"] == cloture_base and col.magasin[ident]["title"] == "Pré-annonce : THCS"
    assert col.magasin[ident]["validation"]["statut"] == "a_corriger"


def test_un_verdict_du_fichier_change_le_meme_jour_est_applique_et_un_verdict_ecarte_est_annonce(capsys):
    """Relecture adverse du 2026-12-01 (lot import-python, problème 3) : la comparaison au jour ignorait sans message un
    verdict du fichier changé le même jour qu'un verdict du fichier déjà appliqué (« rejetee » à 10 h, « aap-juste » à
    15 h). Quand les deux dates portent une heure, la chaîne complète est comparée ; un verdict écarté est compté et
    affiché."""
    deja = {"statut": "rejetee", "commentaire": "", "date": "2026-12-01 10:00", "par": imp.RELECTEUR}
    ident, doc = document({"verdict": "aap-juste", "commentaire": "", "date": "2026-12-01 15:00"})
    col = FauxCollection({ident: {"status": "archived", "validation": dict(deja), "title": "Appel test"}})
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    assert col.magasin[ident]["status"] == "published" and col.magasin[ident]["validation"]["statut"] == "validee"
    assert "écarté" not in capsys.readouterr().out
    # Décision de l'application (date sans heure) du même jour : elle est gardée, et l'écart est annoncé
    rejet = {"statut": "rejetee", "commentaire": "pas un appel", "date": "2026-12-01", "par": imp.RELECTEUR}
    col = FauxCollection({ident: {"status": "archived", "validation": dict(rejet), "title": "Appel test"}})
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    assert col.magasin[ident]["validation"] == rejet
    sortie = capsys.readouterr().out
    assert "1 verdict(s) du fichier écarté(s)" in sortie and ident in sortie
    # Le verdict déjà appliqué (même date, même statut) n'est pas un écart
    col = FauxCollection({ident: {"status": "published", "title": "Appel test",
                                  "validation": {"statut": "validee", "commentaire": "", "date": "2026-12-01 15:00",
                                                 "par": imp.RELECTEUR}}})
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    assert "écarté" not in capsys.readouterr().out


def test_la_fusion_garde_la_version_collectee_le_plus_recemment():
    """Relecture adverse du 2026-12-01 (lot import-python, problème 4) : « Appel à projets 2027 de la Commission des
    financeurs… » lu par l'API (collecté le 2026-10-28, clos au 2026-01-09) et par la veille locale (collecté le 2026-11-26,
    clos au 2027-01-08). La fusion gardait la version de l'API, ancienne et close : un import global n'écrivait plus la
    fiche. La version collectée le plus récemment l'emporte ; à date égale, la version du connecteur ou de l'API."""
    api = {"title": "A", "scrapeMetadata": {"moteur": "api", "collecteLe": "2026-10-28T09:12:00"}}
    veille = {"title": "A", "scrapeMetadata": {"moteur": "ollama", "collecteLe": "2026-11-26T08:03:00"}}
    assert imp.fusionner([("id1", api), ("id1", veille)])["id1"] is veille
    assert imp.fusionner([("id1", veille), ("id1", api)])["id1"] is veille
    # Même jour de collecte (même texte lu par Haiku et par qwen) : la version de l'API l'emporte, dans les deux ordres
    meme_jour = {"title": "A -", "scrapeMetadata": {"moteur": "ollama", "collecteLe": "2026-10-28T17:40:00"}}
    assert imp.fusionner([("id1", api), ("id1", meme_jour)])["id1"] is api
    assert imp.fusionner([("id1", meme_jour), ("id1", api)])["id1"] is api
    # Date de collecte inconnue d'un côté : règle d'avant (connecteur ou API plutôt que modèle local)
    sans_date = {"title": "A -", "scrapeMetadata": {"moteur": "ollama", "collecteLe": ""}}
    assert imp.fusionner([("id1", sans_date), ("id1", api)])["id1"] is api


def test_une_autre_lecture_du_meme_texte_ne_renvoie_pas_une_fiche_validee_a_corriger():
    """Relecture adverse du 2026-12-01 (lot import-python, problème 5) : scraped-c67f13f47d37af8b, validée par Haiku avec
    une clôture au 2026-10-16, et lue par qwen dans le même texte (collecté le 2026-10-13) avec le 2026-12-31. Le renvoi
    « à corriger » partait sans changement à la source, sur la foi du modèle le moins juste. Il n'a lieu que si le texte lu
    a été collecté après celui de la fiche en base."""
    modele = {"statut": "validee", "par": "claude-haiku-5-5", "date": "2026-10-16", "commentaire": ""}
    base = {"status": "published", "title": "Contrat d'Allocation d'Études - Campagne 2026",
            "deadline": datetime(2026, 10, 16, tzinfo=timezone.utc), "validation": dict(modele),
            "scrapeMetadata": {"collecteLe": "2026-10-13T07:30:00"}}
    meta = {"moteur": "ollama", "modele": "qwen3:8b", "collecte_le": "2026-10-13T07:30:00"}
    ident, doc = document(titre="Contrat d'Allocation d'Études - Campagne 2026", date_cloture="2026-12-31",
                          scrape_metadata=meta)
    col = FauxCollection({ident: dict(base)})
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    assert col.magasin[ident]["validation"]["statut"] == "validee"
    # Texte collecté de nouveau, après celui de la base : la clôture a changé à la source, renvoi « à corriger »
    ident, doc = document(titre="Contrat d'Allocation d'Études - Campagne 2026", date_cloture="2026-12-31",
                          scrape_metadata={**meta, "collecte_le": "2026-11-30T07:30:00"})
    col = FauxCollection({ident: dict(base)})
    imp.ecrire_documents(col, FauxBatch, [(ident, doc)], MAINTENANT)
    assert col.magasin[ident]["validation"]["statut"] == "a_corriger"
