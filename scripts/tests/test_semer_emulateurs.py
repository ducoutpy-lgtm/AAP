"""Données semées dans les émulateurs (scripts/semer_emulateurs.py) : même forme que celles qu'écrit l'application.

Signalé par la vague 2 de la troisième passe (2026-11-29, lot des types) : le semis écrivait budget.breakdown en liste,
alors que le formulaire de candidature (ApplicationFormPage.tsx) écrit un texte et que le type partagé dit « string » ;
un parcours sur les émulateurs ne montrait donc pas les données réelles. Firestore est remplacé par une doublure."""
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import semer_emulateurs as se  # noqa: E402


class _FauxFirestore:
    def __init__(self):
        self.ecrits: dict = {}

    def collection(self, nom):
        faux = self

        class _Collection:
            def document(self, ident):
                class _Doc:
                    def set(self, donnees):
                        faux.ecrits[(nom, ident)] = donnees
                return _Doc()
        return _Collection()


def test_candidatures_semees_avec_le_budget_detaille_en_texte_comme_l_application():
    db = _FauxFirestore()
    se.semer_financeur(db, "f1", "p1", datetime(2026, 11, 29, tzinfo=timezone.utc))
    candidatures = [d for (nom, _), d in db.ecrits.items() if nom == "applications"]
    assert candidatures
    assert all(isinstance(c["budget"]["breakdown"], str) for c in candidatures)
