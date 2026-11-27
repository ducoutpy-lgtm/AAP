"""Vitrine publique des appels ouverts (scripts/vitrine.py), changement diagnostic-public, tâche 3.1 (2026-11-27).

Pourquoi ces tests : le document statistiquesPubliques/vitrine est lu sans compte par l'accueil et par le diagnostic ;
un appel non contrôlé (« Proposée », « à corriger »), rejeté, archivé ou clos qui y figurerait serait compté et montré
à un visiteur. La taille du document est bornée par Firestore (1 Mo). Fonction pure : ni réseau ni Firestore."""
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import vitrine as v  # noqa: E402

# Lundi de veille, 8 h à Paris
MAINTENANT = datetime(2026, 11, 30, 7, 0, tzinfo=timezone.utc)
CLES_CONTRAT = {"id", "titre", "financeur", "cloture", "montantMax", "territoires", "destinataires", "objets", "types",
                "champ"}


def _fiche(ident, statut="validee", status="published", deadline=datetime(2026, 12, 15, tzinfo=timezone.utc), **autres):
    fiche = {"id": ident, "status": status, "title": f"Appel {ident}", "financeurName": f"Financeur {ident}",
             "deadline": deadline}
    if statut is not None:
        fiche["validation"] = {"statut": statut, "par": "modele"}
    fiche.update(autres)
    return fiche


def _ids(document):
    return [a["id"] for a in document["appels"]]


def test_seuls_les_appels_publies_valides_et_non_clos_y_figurent():
    fiches = [
        _fiche("ouvert"),
        _fiche("proposee", statut="proposee"),
        _fiche("a-corriger", statut="a_corriger"),
        _fiche("rejetee", statut="rejetee", status="archived"),
        _fiche("archivee", status="archived"),  # validée puis archivée (périmée)
        _fiche("brouillon", status="draft"),
        _fiche("close", deadline=datetime(2026, 11, 29, tzinfo=timezone.utc)),  # clôture la veille
        _fiche("statut-clos", status="closed"),
        # Fiche saisie à la main, sans bloc validation : le contrat de la vitrine exige « validee »
        _fiche("sans-bloc", statut=None),
    ]
    assert _ids(v.vitrine(fiches, MAINTENANT)) == ["ouvert"]


def test_un_appel_reste_ouvert_tout_son_dernier_jour_et_sans_date():
    """Décision 38 (2026-11-24) : la clôture désigne un jour du calendrier, l'appel est ouvert ce jour-là ; une fiche
    sans date de clôture reste (« Date de clôture non précisée »)."""
    fiches = [_fiche("dernier-jour", deadline=datetime(2026, 11, 30, tzinfo=timezone.utc)),
              _fiche("sans-date", deadline=None)]
    document = v.vitrine(fiches, MAINTENANT)
    assert _ids(document) == ["dernier-jour", "sans-date"]
    assert [a["cloture"] for a in document["appels"]] == ["2026-11-30", None]


def test_forme_compacte_d_un_appel_et_aucun_autre_champ():
    """Seuls les champs du contrat partagé avec l'accueil : ni description, ni adresse, ni contact, ni bloc de
    validation (aucune donnée personnelle, document le plus léger possible)."""
    fiche = _fiche(
        "complet",
        title="Appel à projets « Bien vieillir à domicile »",
        financeurName="ARS Île-de-France",
        deadline=datetime(2027, 1, 15, tzinfo=timezone.utc),
        budgetMax=50000,
        budgetMin=1000,
        territoriesEligible=["ile-de-france", "non-precise"],
        structureTypeEligible=["EHPAD", "SSIAD"],
        qualification={"destinataires": ["public", "prive-non-lucratif"], "objets": ["prevention"],
                       "typeAppel": "appel-a-projets", "dateOuverture": None, "par": "modele", "le": "2026-11-20"},
        scrapeMetadata={"champ": "medico-social", "source": "ars_idf", "champRaison": "EHPAD"},
        description="Texte long de la fiche",
        externalUrl="https://exemple.fr/appel",
        contactEmail="contact@exemple.fr",
    )
    assert v.vitrine([fiche], MAINTENANT)["appels"] == [{
        "id": "complet",
        "titre": "Appel à projets « Bien vieillir à domicile »",
        "financeur": "ARS Île-de-France",
        "cloture": "2027-01-15",
        "montantMax": 50000,
        "territoires": ["ile-de-france"],  # « non-precise » n'est pas un territoire
        "destinataires": ["public", "prive-non-lucratif"],
        "objets": ["prevention"],
        "types": ["EHPAD", "SSIAD"],
        "champ": "medico-social",
    }]


def test_valeurs_absentes():
    """Fiche validée réduite au minimum : listes vides, montant et champ inconnus, sans erreur."""
    fiche = {"id": "minimal", "status": "published", "validation": {"statut": "validee"}, "deadline": None}
    assert v.vitrine([fiche], MAINTENANT)["appels"] == [{
        "id": "minimal", "titre": "", "financeur": "", "cloture": None, "montantMax": None, "territoires": [],
        "destinataires": [], "objets": [], "types": [], "champ": "",
    }]


def test_champ_hors_liste_rendu_vide():
    """Une fiche classée hors champ par le modèle puis validée par un humain (confirmation de /admin/aaps) reste
    visible ; son champ est inconnu pour la vitrine (valeurs du contrat : sante, medico-social, incertain ou vide)."""
    fiches = [_fiche(c, scrapeMetadata={"champ": c}) for c in ("sante", "medico-social", "incertain", "hors-champ")]
    assert [a["champ"] for a in v.vitrine(fiches, MAINTENANT)["appels"]] == ["sante", "medico-social", "incertain", ""]


def test_financeurs_distincts_des_seuls_appels_de_la_vitrine_et_date():
    fiches = [
        _fiche("a", financeurName="ARS Corse"),
        _fiche("b", financeurName="ARS Corse"),
        _fiche("c", financeurName="CNSA"),
        _fiche("d", financeurName=""),  # financeur inconnu : pas compté
        _fiche("e", financeurName="Fondation proposée", statut="proposee"),  # hors vitrine : pas compté
    ]
    document = v.vitrine(fiches, MAINTENANT)
    assert document["financeurs"] == 2
    assert document["publieLe"] == "2026-11-30T07:00:00+00:00"
    assert set(document) == {"publieLe", "financeurs", "appels"}
    assert set(document["appels"][0]) == CLES_CONTRAT


def test_taille_du_document_sous_1_mo():
    """Deux fois les 447 fiches publiées de la base au 2026-11-26, titres et financeurs de la longueur maximale observée
    dans l'export local (270 caractères accentués) : le document reste sous la limite de Firestore."""
    titre = ("Appel à projets régional « Prévention, autonomie et qualité de vie des personnes âgées » " * 4)[:270]
    fiches = [_fiche(f"scraped-{i:016x}", title=titre, financeurName="Conseil départemental des Bouches-du-Rhône",
                     budgetMax=1500000, territoriesEligible=["provence-alpes-cote-d-azur", "france"],
                     structureTypeEligible=["EHPAD", "SSIAD", "MAS", "FAM"],
                     qualification={"destinataires": ["public", "prive-non-lucratif", "collectivites"],
                                    "objets": ["prevention", "investissement", "formation"]},
                     scrapeMetadata={"champ": "medico-social"})
              for i in range(900)]
    document = v.vitrine(fiches, MAINTENANT)
    assert len(document["appels"]) == 900
    taille = v.taille_octets(document)
    assert 0 < taille < 1_000_000


def test_taille_octets_compte_les_octets_utf8():
    """Un caractère accentué compte deux octets : la taille annoncée est celle du texte encodé, pas sa longueur."""
    assert v.taille_octets({"a": "é"}) == len('{"a":"é"}'.encode("utf-8")) == 10
