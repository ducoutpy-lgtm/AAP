"""Tests du tri automatique de la file « à valider » (changement tri-automatique-file, 2026-11-18)."""
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import trier_file as t  # noqa: E402

MAINTENANT = datetime(2026, 11, 18, tzinfo=timezone.utc)


def fiche(**kw):
    # Fiche collectée : financeurId et source posés par l'import (to_app_aap), qualification par appliquer_qualification
    base = {"financeurId": "scraped", "source": "scraped", "status": "draft",
            "validation": {"statut": "proposee", "par": "claude-haiku-5-5"},
            "deadline": MAINTENANT + timedelta(days=30),
            "qualification": {"typeAppel": "appel-a-projets", "par": "qwen3:8b", "le": "2026-11-16"},
            "scrapeMetadata": {"champ": "sante", "verification": {"estUnAppel": True, "douteux": ["description"]}}}
    base.update(kw)
    return base


def cloture(jour: date) -> datetime:
    # Clôture telle que l'import l'écrit (parse_date) : minuit UTC du jour
    return datetime(jour.year, jour.month, jour.day, tzinfo=timezone.utc)


def test_fiche_sure_sans_motif():
    assert t.motifs_de_doute(fiche(), MAINTENANT) == []
    assert t.motifs_de_doute(fiche(deadline=None), MAINTENANT) == []  # sans date : publiée avec la mention habituelle


def test_motifs_de_doute():
    sm = lambda **k: {"champ": "sante", "verification": {"estUnAppel": True, "douteux": []}, **k}  # noqa: E731
    assert t.motifs_de_doute(fiche(scrapeMetadata={"champ": "sante"}), MAINTENANT) == ["jamais contrôlée"]
    assert t.motifs_de_doute(fiche(scrapeMetadata=sm(verification={"estUnAppel": False, "douteux": []})), MAINTENANT) == ["pas un appel selon le contrôle"]
    assert t.motifs_de_doute(fiche(scrapeMetadata=sm(verification={"estUnAppel": True, "douteux": ["date_cloture", "description"]})), MAINTENANT) == ["doute du contrôle : date_cloture"]
    assert t.motifs_de_doute(fiche(scrapeMetadata=sm(champ="incertain")), MAINTENANT) == ["champ incertain"]
    assert t.motifs_de_doute(fiche(scrapeMetadata=sm(champ="hors-champ")), MAINTENANT) == ["hors champ"]
    veille = MAINTENANT.astimezone().date() - timedelta(days=1)  # veille du jour du poste, quel que soit son fuseau
    assert t.motifs_de_doute(fiche(deadline=cloture(veille)), MAINTENANT) == ["appel clos"]


def test_decisions_doublons_puis_tri():
    file = [("garde", fiche()), ("double", fiche()), ("douteuse", fiche(scrapeMetadata={"champ": "incertain"})),
            ("relue", fiche(validation={"statut": "proposee", "par": "Monsieur DUCOUT"}))]
    groupes = [[file[0], file[1]]]
    d = t.decisions(file, groupes, lambda g: ("garde", "source officielle"), MAINTENANT)
    assert d["double"] == ("rejeter", "doublon de garde (source officielle)")
    assert d["garde"] == ("publier", "")
    assert d["douteuse"][0] == "laisser" and "champ incertain" in d["douteuse"][1]
    assert "relue" not in d



def test_une_fiche_archivee_ou_cloturee_a_la_main_n_entre_pas_dans_le_tri():
    """corrections-chaine-du-lundi 1.1 (2026-11-22) : « Archiver » et « Clôturer » de /admin/aaps ne changent que le
    statut ; la fiche garde « Proposée » et le tri la republiait. Elle ne doit ni être traitée ni servir de référence
    à un groupe de doublons."""
    import trier_file as t
    docs = [("brouillon", {"status": "draft", "validation": {"statut": "proposee"}}),
            ("publiee-proposee", {"status": "published", "validation": {"statut": "proposee"}}),
            ("archivee", {"status": "archived", "validation": {"statut": "proposee"}}),
            ("cloturee", {"status": "closed", "validation": {"statut": "proposee"}}),
            ("validee", {"status": "published", "validation": {"statut": "validee"}})]
    fiches, file = t.selection(docs)
    assert [i for i, _ in file] == ["brouillon", "publiee-proposee"]
    assert [i for i, _ in fiches] == ["brouillon", "publiee-proposee", "validee"]



def test_un_rapprochement_par_ricochet_ne_rejette_pas():
    """corrections-chaine-du-lundi 1.7 (2026-11-22) : les groupes se forment par ricochet (A ~ C, C ~ B) ; B, qui ne
    ressemble pas directement à la fiche gardée A (axes différents), était rejetée. Elle reste à relire."""
    from datetime import datetime, timezone

    import trier_file as t
    maintenant = datetime(2026, 11, 22, tzinfo=timezone.utc)
    a = ("axe3", {"title": "Appel à projets Axe 3 : coordination et appui", "financeurName": "CFPPA du Nord",
                  "status": "published", "validation": {"statut": "validee"}})
    b = ("axe5", {"title": "Appel à projets Axe 5 : actions collectives", "financeurName": "CFPPA du Nord",
                  "status": "draft", "validation": {"statut": "proposee"}})
    dec = t.decisions([b], [[a, b]], lambda g: ("axe3", "déjà publiée"), maintenant)
    assert dec["axe5"][0] != "rejeter"
    # La décision vient bien de la règle du ricochet, pas d'un autre motif (relecture du 2026-11-25 : la fiche sans
    # financeurId passait pour un appel de financeur et le test ne vérifiait plus rien)
    assert "rapprochée de axe3 par une autre fiche" in dec["axe5"][1]



def test_un_appel_saisi_par_un_financeur_reste_toujours_a_valider():
    """Plan niveau A, lot 1.2 (décision « Validation admin » du 2026-11-24) : le tri automatique ne publie jamais un
    appel saisi par un financeur, même sans autre doute ; seul l'administrateur le valide."""
    from datetime import datetime, timezone

    import trier_file as t
    fiche = {"source": "manual", "status": "published", "validation": {"statut": "proposee"},
             "scrapeMetadata": {"verification": {"estUnAppel": True, "douteux": []}, "champ": "sante"}}
    assert "saisi par un financeur" in t.motifs_de_doute(fiche, datetime(2026, 11, 24, tzinfo=timezone.utc))


def test_un_appel_de_financeur_sans_champ_source_reste_a_valider():
    """Relecture du 2026-11-25 (constat 6) : un appel créé par le SDK sans le champ `source` passait la règle de création
    et le tri le publiait. Il se reconnaît aussi à son financeurId (l'uid du financeur, jamais « scraped »)."""
    sans_source = fiche(financeurId="uid-financeur", scrapeMetadata={"champ": "sante",
                                                                      "verification": {"estUnAppel": True, "douteux": []}})
    del sans_source["source"]
    assert "saisi par un financeur" in t.motifs_de_doute(sans_source, MAINTENANT)
    assert t.decisions([("x", sans_source)], [], lambda g: ("", ""), MAINTENANT)["x"][0] == "laisser"


def test_une_fiche_sans_financeur_id_n_est_pas_un_appel_de_financeur():
    """Relecture du 2026-11-25 : un appel de financeur porte un financeurId autre que « scraped », ou la source
    « manual » ; une fiche sans financeurId n'en est pas un."""
    assert t.saisi_par_un_financeur({}) is False
    assert t.saisi_par_un_financeur({"source": "scraped"}) is False
    assert t.saisi_par_un_financeur({"financeurId": "scraped"}) is False
    assert t.saisi_par_un_financeur({"financeurId": "uid-financeur"}) is True
    assert t.saisi_par_un_financeur({"source": "manual"}) is True


def test_un_appel_de_financeur_pris_pour_un_doublon_n_est_pas_archive():
    """Relecture du 2026-11-25 (constat 16) : un financeur saisit l'appel que la collecte a déjà publié ; le tri le
    rejetait comme doublon (archived, rejetee) sans que l'administrateur l'ait vu. Il reste à relire."""
    commun = {"title": "Appel à projets prévention des chutes", "financeurName": "ARS Normandie",
              "deadline": MAINTENANT + timedelta(days=30)}
    publiee = ("https-site-fr-aap", fiche(**commun, status="published",
                                          validation={"statut": "validee", "par": "claude-haiku-5-5"}))
    saisi = ("Xyz123", {**commun, "financeurId": "uid-financeur", "source": "manual", "status": "draft",
                        "validation": {"statut": "proposee", "par": ""}})
    dec = t.decisions([saisi], [[publiee, saisi]], lambda g: ("https-site-fr-aap", "déjà publiée"), MAINTENANT)
    assert dec["Xyz123"][0] == "laisser"
    assert "saisi par un financeur" in dec["Xyz123"][1] and "https-site-fr-aap" in dec["Xyz123"][1]


def test_cloture_comptee_en_jours_du_calendrier():
    """Relecture du 2026-11-25 (constat 22, décision 38 du 2026-11-24) : un appel qui clôt aujourd'hui (minuit UTC) reste
    ouvert tout son dernier jour, comme dans l'import, l'application et le courriel ; il est clos le lendemain. Le
    30/11 à 9 h est pris à l'heure du poste : le test vaut quel que soit son fuseau."""
    maintenant = datetime(2026, 11, 30, 9, 0).astimezone()
    assert "appel clos" not in t.motifs_de_doute(fiche(deadline=cloture(date(2026, 11, 30))), maintenant)
    assert "appel clos" in t.motifs_de_doute(fiche(deadline=cloture(date(2026, 11, 29))), maintenant)


def test_hors_champ_de_la_qualification_apres_un_premier_import_n_est_jamais_publie():
    """Note indépendante du 2026-11-29, point 6 : la qualification classe hors champ une fiche déjà en base (« Proposée »,
    importée un lundi précédent). Sur un document existant, l'import ne réécrit ni status ni validation (champs humains) :
    il ne laisse que l'étiquette « hors-champ », et scrapeMetadata.champ garde le premier classement (« sante »). Le tri
    lisait ce seul champ et publiait la fiche. Scénario rejoué avec les fonctions pures de l'import."""
    import import_to_firestore as imp
    existant = fiche(tags=["a-verifier"])
    item = {"scrape_metadata": {"qualification": {"champ": "hors-champ", "destinataires": [], "type_appel": "autre",
                                                  "modele": "qwen3:8b", "le": "2026-11-30"}}}
    calcule = imp.appliquer_qualification({**existant, "tags": []}, item, date(2026, 11, 30))
    en_base = {**existant, **imp.document_a_envoyer(calcule, True, existant)}
    assert en_base["status"] == "draft" and en_base["validation"]["statut"] == "proposee"  # champs humains protégés
    assert en_base["scrapeMetadata"]["champ"] == "sante" and "hors-champ" in en_base["tags"]
    assert "hors champ (qualification)" in t.motifs_de_doute(en_base, MAINTENANT)
    assert t.decisions([("x", en_base)], [], lambda g: ("", ""), MAINTENANT)["x"][0] == "laisser"


def test_une_fiche_collectee_jamais_qualifiee_reste_dans_la_file():
    """Note du 2026-11-29, constat 3 : qualification en échec le jour même, contrôle sans doute : le tri publiait la
    fiche, et une fois validée ses étiquettes étaient protégées contre le hors champ de la qualification suivante. Une
    fiche collectée sans qualification reste « Proposée » (règle D6, appliquée jusqu'ici à la main par --douter)."""
    sans_qualification = fiche(scrapeMetadata={"champ": "sante", "verification": {"estUnAppel": True, "douteux": []}})
    sans_qualification.pop("qualification", None)
    assert t.motifs_de_doute(sans_qualification, MAINTENANT) == ["jamais qualifiée"]
    assert t.decisions([("x", sans_qualification)], [], lambda g: ("", ""), MAINTENANT)["x"][0] == "laisser"
    # Le bloc écrit par l'import (appliquer_qualification) suffit ; un appel saisi par un financeur n'en a pas besoin
    assert t.motifs_de_doute(fiche(qualification={"typeAppel": "appel-a-projets", "par": "qwen3:8b"}), MAINTENANT) == []
    saisi = {**sans_qualification, "financeurId": "uid-financeur", "source": "manual"}
    assert t.motifs_de_doute(saisi, MAINTENANT) == ["saisi par un financeur"]


def test_un_doublon_n_est_pas_archive_au_profit_d_une_fiche_gardee_douteuse():
    """Relecture critique du 2026-12-01 (donnees-rgpd 7) : A (source officielle) est gardée mais reste douteuse (hors
    champ, jamais contrôlée) ; B (relais) ne pose aucun doute et était archivée « doublon de A ». Si Monsieur DUCOUT
    rejette ensuite A, l'appel disparaît. Un doublon n'est rejeté qu'au profit d'une fiche publiée et validée, ou publiée
    par ce même tri ; sinon les deux restent à relire."""
    commun = {"title": "Appel à projets prévention des chutes", "financeurName": "ARS Normandie"}
    a = ("officielle", fiche(**commun, scrapeMetadata={"champ": "hors-champ"}))
    b = ("relais", fiche(**commun))
    dec = t.decisions([a, b], [[a, b]], lambda g: ("officielle", "source officielle"), MAINTENANT)
    assert dec["relais"][0] == "laisser" and "doublon possible de officielle" in dec["relais"][1]
    assert dec["officielle"][0] == "laisser"
    # Fiche gardée déjà publiée et validée : le doublon est rejeté, comme avant
    publiee = ("officielle", fiche(**commun, status="published", validation={"statut": "validee", "par": "claude-haiku-5-5"},
                                   scrapeMetadata={"champ": "hors-champ"}))
    dec = t.decisions([b], [[publiee, b]], lambda g: ("officielle", "déjà publiée"), MAINTENANT)
    assert dec["relais"] == ("rejeter", "doublon de officielle (déjà publiée)")


def test_le_doute_de_la_seance_dure_au_dela_d_un_passage():
    """Relecture critique du 2026-12-01 (securite 10) : --douter ne changeait que la décision du passage et n'écrivait
    qu'un commentaire ; le lundi suivant, le tri sans --douter publiait la fiche. Le doute est noté dans
    validation.douteSeance, avec sa raison, et reste un motif tant que Monsieur DUCOUT n'a pas tranché."""
    dec = {"sure": ("publier", ""), "douteuse": ("laisser", "À relire : jamais contrôlée"), "doublon": ("rejeter", "x")}
    doutes = t.appliquer_doutes(dec, ["sure", "douteuse", "doublon", "absente"], "page d'information, pas un appel")
    assert doutes == {"sure": "page d'information, pas un appel", "douteuse": "page d'information, pas un appel"}
    assert dec["sure"] == ("laisser", "À relire : doute de la séance : page d'information, pas un appel")
    assert dec["douteuse"] == ("laisser", "À relire : jamais contrôlée ; doute de la séance : page d'information, pas un appel")
    assert dec["doublon"] == ("rejeter", "x")
    # Passage suivant, sans --douter : la marque écrite en base garde la fiche dans la file
    marquee = fiche(validation={"statut": "proposee", "par": "claude-haiku-5-5", "douteSeance": "pas un appel ?"})
    assert t.motifs_de_doute(marquee, MAINTENANT) == ["doute de la séance : pas un appel ?"]
    assert t.decisions([("x", marquee)], [], lambda g: ("", ""), MAINTENANT)["x"][0] == "laisser"


def test_le_doute_de_la_seance_est_pose_avant_de_juger_les_doublons():
    """Relecture adverse du 2026-12-01 (lot import-python, problème 2) : --douter était appliqué après le calcul des
    décisions ; la fiche gardée A, doutée par la séance, était encore jugée sûre et son doublon B archivé. Si Monsieur
    DUCOUT rejetait ensuite A, l'appel disparaissait. Le doute est posé avant : les deux restent à relire."""
    commun = {"title": "Appel à projets prévention des chutes", "financeurName": "ARS Normandie"}
    a = ("officielle", fiche(**commun))
    b = ("relais", fiche(**commun))
    garder = lambda g: ("officielle", "source officielle")  # noqa: E731
    dec, doutes = t.decisions_de_la_seance([a, b], [[a, b]], garder, MAINTENANT, ["officielle"], "pas un appel ?")
    assert doutes == {"officielle": "pas un appel ?"}
    assert dec["officielle"] == ("laisser", "À relire : doute de la séance : pas un appel ?")
    assert dec["relais"][0] == "laisser" and "fiche gardée à relire" in dec["relais"][1]
    # Le doublon doutée lui-même reste à relire, avec le doute de la séance dans son motif
    dec, doutes = t.decisions_de_la_seance([a, b], [[a, b]], garder, MAINTENANT, ["officielle", "relais"], "pas un appel ?")
    assert doutes == {"officielle": "pas un appel ?", "relais": "pas un appel ?"}
    assert dec["relais"][0] == "laisser" and dec["relais"][1].endswith("doute de la séance : pas un appel ?")
    # Sans --douter : décisions inchangées (le doublon d'une fiche sûre est rejeté)
    dec, doutes = t.decisions_de_la_seance([a, b], [[a, b]], garder, MAINTENANT, [], "pas un appel ?")
    assert doutes == {} and dec["relais"][0] == "rejeter" and dec["officielle"] == ("publier", "")


# ------------------------------------------------ changement assouplir-tri-file (décision de Monsieur DUCOUT, 2026-12-07)

def _controle(douteux, champ="sante"):
    return {"champ": champ, "verification": {"estUnAppel": True, "douteux": douteux}}


def test_un_doute_sur_la_seule_date_d_ouverture_ne_bloque_plus():
    assert t.motifs_de_doute(fiche(scrapeMetadata=_controle(["date_ouverture", "description"])), MAINTENANT) == []
    # Un autre doute reste un motif, sans citer la date d'ouverture
    assert t.motifs_de_doute(fiche(scrapeMetadata=_controle(["date_ouverture", "montant_max"])), MAINTENANT) == [
        "doute du contrôle : montant_max"]


def test_la_date_d_ouverture_douteuse_est_effacee_a_la_publication():
    d = fiche(startDate=MAINTENANT, qualification={"typeAppel": "appel-a-projets", "dateOuverture": "2026-01-01"},
              scrapeMetadata=_controle(["date_ouverture"]))
    changes = t.changements_publication(d, "2026-12-07", MAINTENANT)
    assert changes["status"] == "published" and changes["validation"]["statut"] == "validee"
    assert changes["startDate"] is None and changes["qualification.dateOuverture"] is None
    # Sans doute sur la date d'ouverture : elle n'est pas touchée
    sure = t.changements_publication(fiche(startDate=MAINTENANT), "2026-12-07", MAINTENANT)
    assert "startDate" not in sure and "qualification.dateOuverture" not in sure


def test_un_portail_officiel_n_est_plus_retenu_pour_jamais_controlee():
    for source in ("portail-funding-tenders-commission-europeenne", "appelsprojetsrecherche-fr"):
        assert t.motifs_de_doute(fiche(scrapeMetadata={"champ": "sante", "source": source}), MAINTENANT) == []
    assert t.motifs_de_doute(fiche(scrapeMetadata={"champ": "sante", "source": "ars-bretagne"}), MAINTENANT) == [
        "jamais contrôlée"]


def test_un_mot_de_sante_dans_le_titre_leve_le_champ_incertain_jamais_le_hors_champ():
    for titre in ("Labellisation de réseaux d'excellence clinique", "Call for proposals on healthcare workforce",
                  "Résidence longue en établissement de santé", "Soins palliatifs à domicile"):
        assert t.motifs_de_doute(fiche(title=titre, scrapeMetadata=_controle([], "incertain")), MAINTENANT) == [], titre
    assert t.motifs_de_doute(fiche(title="Accélérer les transitions agroécologiques",
                                   scrapeMetadata=_controle([], "incertain")), MAINTENANT) == ["champ incertain"]
    assert t.motifs_de_doute(fiche(title="Santé au travail des PME", scrapeMetadata=_controle([], "hors-champ")),
                             MAINTENANT) == ["hors champ"]
