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
