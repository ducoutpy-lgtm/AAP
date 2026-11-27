"""Chemin Storage des pièces jointes à l'import (troisième passe du plan niveau A, point 22).

Pourquoi : depuis la migration du 2026-10-14, le document Firestore d'un appel est écrit sous identifiant(url_source),
mais le chemin Storage des pièces jointes était encore calculé avec l'ancien identifiant (signature titre, financeur,
date de clôture). Le fichier aurait été rangé sous un autre dossier que son appel, et ce dossier aurait changé dès que
le modèle reformule le titre. Storage est inactif aujourd'hui (facturation fermée) : sans effet visible, mais faux dès
son activation. Lancer depuis la racine : .venv/Scripts/python -m pytest scripts/tests/test_chemin_storage.py -q"""
import sys
from datetime import datetime, timezone
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(RACINE / "scripts"))
sys.path.insert(0, str(RACINE / "scraping"))
import import_to_firestore as imp  # noqa: E402

MAINTENANT = datetime(2026, 11, 27, 12, 0, tzinfo=timezone.utc)


def test_le_chemin_storage_suit_l_identifiant_du_document(tmp_path, monkeypatch):
    # Fichier joint présent sur le disque, dans un faux dépôt (rien n'est lu ni écrit dans scraping/downloads)
    monkeypatch.setattr(imp, "ROOT", tmp_path)
    fichier = tmp_path / "scraping" / "downloads" / "ars_test" / "cahier.pdf"
    fichier.parent.mkdir(parents=True)
    fichier.write_bytes(b"%PDF-1.4")
    url = "https://ars.fr/appel"
    item = {"titre": "Appel test", "financeur": "ARS Test", "description": "d", "url_source": url,
            "date_cloture": "2026-12-31", "scrape_metadata": {"moteur": "connecteur", "modele": "m"},
            "fichiers_joints": [{"url": url + "/cahier.pdf", "filename": "cahier.pdf",
                                 "local_path": "downloads/ars_test/cahier.pdf"}]}

    doc = imp.to_app_aap(item, "ars_test", MAINTENANT)

    joint = doc["scrapeMetadata"]["fichiersJoints"][0]
    # Même identifiant que celui sous lequel main() écrit le document (identifiant(doc["externalUrl"]))
    assert joint["_storagePath"] == f"uploads/aap-documents/{imp.identifiant(doc['externalUrl'])}/cahier.pdf"
    # Un titre reformulé par le modèle ne déplace pas le fichier
    autre = imp.to_app_aap({**item, "titre": "Appel test (reformulé)"}, "ars_test", MAINTENANT)
    assert autre["scrapeMetadata"]["fichiersJoints"][0]["_storagePath"] == joint["_storagePath"]
