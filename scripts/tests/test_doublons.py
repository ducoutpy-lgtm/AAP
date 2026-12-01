"""Tests des règles de doublon (scripts/doublons.py), sans réseau ni Firestore."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import doublons as d  # noqa: E402


def test_meme_titre_meme_financeur_mais_deux_editions_datees():
    """corrections-chaine-du-lundi 1.7 (2026-11-22) : même titre sans année et même financeur, mais deux clôtures
    connues et différentes : deux éditions, pas un doublon (la nouvelle, ouverte, était rejetée au profit de l'ancienne)."""
    from datetime import datetime, timezone
    ancienne = {"title": "Appel à projets Bien vieillir à domicile", "financeurName": "CFPPA du Nord",
                "deadline": datetime(2025, 12, 31, tzinfo=timezone.utc)}
    nouvelle = {**ancienne, "deadline": datetime(2026, 12, 31, tzinfo=timezone.utc)}
    assert not d.meme_appel(ancienne, nouvelle)
    assert d.meme_appel(ancienne, {**ancienne})  # même date : toujours un doublon
    assert d.meme_appel(ancienne, {**ancienne, "deadline": None})  # une seule datée : comme avant


def test_deux_appels_europeens_aux_references_differentes():
    """Tri du 2026-11-30 : « organisation of conferences (DG SANTE) - OA-g-26-27 » rejeté comme doublon de « emerging AI
    tools in primary care (DG SANTE) - HS-g-26-16 » : même clôture, mots génériques (proposals, to, dg, sante) et le
    « 26 » des références en commun. Deux références d'appel différentes : deux appels."""
    from datetime import datetime, timezone
    cloture = datetime(2027, 2, 24, tzinfo=timezone.utc)
    conferences = {"title": "Call for proposals to contribute to the organisation of conferences (DG SANTE) - OA-g-26-27",
                   "financeurName": "Commission européenne – programme EU4Health", "deadline": cloture,
                   "externalUrl": "https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/"
                                  "topic-details/EU4H-2027-SANTE-01-PJ-11"}
    ia = {"title": "Call for proposals to facilitate the use of emerging AI tools in primary care and the required health "
                   "workforce skills (DG SANTE) - HS-g-26-16",
          "financeurName": "EU4Health Programme", "deadline": cloture,
          "externalUrl": "https://hadea.ec.europa.eu/calls-proposals/call-proposals-facilitate-use-emerging-ai-tools-"
                         "primary-care-and-required-health-workforce-skills-dg_en"}
    assert not d.meme_appel(conferences, ia)
    # La même référence reste un doublon (même appel relayé par HaDEA et par le portail)
    assert d.meme_appel(ia, {**ia, "financeurName": "HaDEA – EU4Health",
                             "externalUrl": "https://ec.europa.eu/info/funding-tenders/x"})


def test_mots_du_financeur_ne_rapprochent_pas_deux_appels():
    """Relecture critique du 2026-12-01 (donnees-rgpd 4) : « Appel à projets de solidarité internationale 2026 - Fondation
    Coallia Stéphane Hessel » et « PRIX DE L'INNOVATION SOCIALE 2026 - FONDATION COALLIA STÉPHANE HESSEL », même clôture,
    étaient pris pour un doublon : les quatre mots communs venaient tous du nom du financeur. Deux appels distincts."""
    from datetime import datetime, timezone
    cloture = datetime(2026, 12, 1, tzinfo=timezone.utc)
    solidarite = {"title": "Appel à projets de solidarité internationale 2026 - Fondation Coallia Stéphane Hessel",
                  "financeurName": "Institut de France", "deadline": cloture, "territoriesEligible": ["france"],
                  "externalUrl": "https://fondations.institutdefrance.fr/appel-a-projets-solidarite-internationale-2026-"
                                 "fondation-coallia-stephane-hessel",
                  "scrapeMetadata": {"financeurExtrait": "Institut de France – Fondation Coallia Stéphane Hessel"}}
    prix = {"title": "PRIX DE L'INNOVATION SOCIALE 2026 - FONDATION COALLIA STÉPHANE HESSEL",
            "financeurName": "Fondation Coallia Stéphane Hessel", "deadline": cloture, "territoriesEligible": ["france"],
            "externalUrl": "https://www.appelaprojets.org/appelprojet/display/4329",
            "scrapeMetadata": {"financeurExtrait": "Fondation Coallia Stéphane Hessel"}}
    assert not d.meme_appel(solidarite, prix)
    # Le même appel relayé, avec deux mots communs hors du nom du financeur, reste un doublon
    relaye = {**prix, "externalUrl": "https://fondations.institutdefrance.fr/prix-innovation-sociale-2026",
              "financeurName": "Institut de France",
              "scrapeMetadata": {"financeurExtrait": "Institut de France – Fondation Coallia Stéphane Hessel"},
              "title": "Prix de l'innovation sociale 2026 - Fondation Coallia Stéphane Hessel"}
    assert d.meme_appel(prix, relaye)
