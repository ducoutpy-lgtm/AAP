"""Encart répété écarté (changement encart-repete, décisions de Monsieur DUCOUT du 2026-11-29 : « Oui, l'ajouter », test
en échec d'abord sur les vraies pages de Promotion Santé Occitanie).

Le 2026-11-29, le modèle local a donné le titre et la date d'un même appel (« Appel à projet : prévention des violences
dès le plus jeune âge », 2027-02-24) à 31 pages différentes de promotion-sante-occitanie.org : un encart répété sur
chaque page. Les données de test sont l'adresse, le titre et la date des 40 fiches locales de ce site
(donnees_encart_promotion_sante_occitanie.json, extraites le 2026-11-29), sans autre donnée."""
import json
import sys
from pathlib import Path

ICI = Path(__file__).resolve().parent
sys.path.insert(0, str(ICI.parent))
import filtres_pages  # noqa: E402

VRAIES = json.loads((ICI / "donnees_encart_promotion_sante_occitanie.json").read_text(encoding="utf-8"))
VRAIE_PAGE = "appel-a-projet-prevention-des-violences-des-le-plus-jeune"


def test_vraies_pages_de_promotion_sante_occitanie_seule_la_page_de_l_appel_est_gardee():
    ecartees = filtres_pages.encarts_repetes(VRAIES)
    groupe = [f for f in VRAIES if f["titre"] == "Appel à projet : Prévention des violences dès le plus jeune âge"
              and f["cloture"] == "2027-02-24"]
    assert len(groupe) == 31
    gardees = [f["url"] for f in groupe if f["url"] not in ecartees]
    assert len(gardees) == 1 and VRAIE_PAGE in gardees[0]
    assert len(ecartees) == 30
    # Fiches hors du groupe (autre titre, ou sans date) : jamais écartées par cette règle
    assert all(f["url"] in {g["url"] for g in groupe} for f in VRAIES if f["url"] in ecartees)


def _fiche(chemin, titre="Appel à projets santé mentale 2027", cloture="2027-03-01", site="https://www.exemple.fr"):
    return {"url": f"{site}/{chemin}", "titre": titre, "cloture": cloture}


def test_deux_pages_seulement_rien_n_est_ecarte():
    assert filtres_pages.encarts_repetes([_fiche("a"), _fiche("b")]) == set()


def test_titres_differents_ou_sites_differents_rien_n_est_ecarte():
    distincts = [_fiche("a", "Appel A"), _fiche("b", "Appel B"), _fiche("c", "Appel C")]
    assert filtres_pages.encarts_repetes(distincts) == set()
    trois_sites = [_fiche("x", site=f"https://site{i}.fr") for i in range(3)]
    assert filtres_pages.encarts_repetes(trois_sites) == set()
    dates = [_fiche("a", cloture="2027-03-01"), _fiche("b", cloture="2027-04-01"), _fiche("c", cloture=None)]
    assert filtres_pages.encarts_repetes(dates) == set()


def test_aucune_adresse_ne_reprend_le_titre_tout_le_groupe_est_ecarte():
    groupe = [_fiche("acces-au-sport"), _fiche("mecenat-handicap"), _fiche("lien-social")]
    assert filtres_pages.encarts_repetes(groupe) == {f["url"] for f in groupe}


def test_titre_et_date_compares_sans_accents_ni_casse():
    groupe = [_fiche("a", "Appel à projets Santé"), _fiche("b", "APPEL A PROJETS SANTE"), _fiche("c", "appel à projets santé ")]
    assert len(filtres_pages.encarts_repetes(groupe)) == 3
