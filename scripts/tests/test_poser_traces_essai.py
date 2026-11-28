"""Traces d'essai des comptes créés avant la correction C2 (relecture adverse du 2026-11-28, constat important).

Pourquoi : depuis C2, la règle de création du document users exige la trace essais/{uid} et une fin d'essai égale à sa
date plus 14 jours ; un compte créé avant n'a pas de trace, et pouvait donc effacer son document puis le recréer avec
une trace neuve, pour 14 jours de plus. Le script pose, pour chaque compte sans trace, une trace datée de la création du
compte. Firestore est remplacé par une doublure en mémoire ; aucun réseau, aucune clé."""
import sys
import types
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import poser_traces_essai as pt  # noqa: E402

MAINTENANT = datetime(2026, 11, 29, 10, 0, tzinfo=timezone.utc)
CREE = datetime(2026, 10, 20, 9, 30, tzinfo=timezone.utc)


class _DejaLa(Exception):
    pass


class _FauxFirestore:
    def __init__(self, users, essais):
        self.users, self.essais = dict(users), dict(essais)
        self.creations: list = []

    def collection(self, nom):
        faux = self

        class _Doc:
            def __init__(self, ident):
                self.ident = ident

            def get(self):
                return types.SimpleNamespace(exists=self.ident in faux.essais)

            def create(self, donnees):
                if self.ident in faux.essais:
                    raise _DejaLa(self.ident)
                faux.essais[self.ident] = dict(donnees)
                faux.creations.append(self.ident)

        class _Collection:
            def stream(self):
                assert nom == "users"
                return iter(types.SimpleNamespace(id=i, to_dict=lambda d=d: dict(d)) for i, d in faux.users.items())

            def document(self, ident):
                assert nom == "essais"
                return _Doc(ident)

        return _Collection()


def test_date_de_la_trace_creation_du_compte_sinon_fin_d_essai_sinon_maintenant():
    assert pt.debut_de_la_trace({"createdAt": CREE, "trialEndsAt": CREE + timedelta(days=30)}, MAINTENANT) == CREE
    assert pt.debut_de_la_trace({"trialEndsAt": CREE + timedelta(days=14)}, MAINTENANT) == CREE
    assert pt.debut_de_la_trace({"createdAt": "texte", "trialEndsAt": None}, MAINTENANT) == MAINTENANT
    assert pt.debut_de_la_trace({}, MAINTENANT) == MAINTENANT


def test_pose_une_trace_pour_chaque_compte_sans_trace_et_garde_les_autres():
    db = _FauxFirestore(
        {"ancien": {"createdAt": CREE}, "recent": {"createdAt": MAINTENANT}, "sans-date": {}},
        {"recent": {"debut": MAINTENANT}},
    )
    poses = pt.poser(db, MAINTENANT, reel=True)
    assert sorted(poses) == ["ancien", "sans-date"]
    assert db.essais["ancien"] == {"debut": CREE}
    assert db.essais["sans-date"] == {"debut": MAINTENANT}
    assert db.essais["recent"] == {"debut": MAINTENANT}  # trace existante jamais réécrite
    assert sorted(db.creations) == ["ancien", "sans-date"]


def test_essai_a_blanc_n_ecrit_rien():
    db = _FauxFirestore({"ancien": {"createdAt": CREE}}, {})
    assert pt.poser(db, MAINTENANT, reel=False) == {"ancien": CREE}
    assert db.essais == {} and db.creations == []


def test_une_trace_apparue_entre_la_lecture_et_l_ecriture_n_est_pas_ecrasee():
    """create() refuse un document existant : le script le compte comme déjà présent au lieu d'échouer."""
    db = _FauxFirestore({"ancien": {"createdAt": CREE}}, {})
    original = db.collection

    def collection(nom):
        c = original(nom)
        if nom == "essais":
            doc = c.document

            def document(ident):
                d = doc(ident)
                d.get = lambda: types.SimpleNamespace(exists=False)  # lu absent...
                db.essais[ident] = {"debut": MAINTENANT}  # ...mais posé entre-temps par l'application
                return d
            c.document = document
        return c
    db.collection = collection
    assert pt.poser(db, MAINTENANT, reel=True, deja_la=(_DejaLa,)) == {}
    assert db.essais["ancien"] == {"debut": MAINTENANT}


def test_lancement_sans_option_n_ecrit_rien(monkeypatch, capsys, tmp_path):
    db = _FauxFirestore({"ancien": {"createdAt": CREE}}, {})
    monkeypatch.setattr(pt, "client_firestore", lambda args: db)
    monkeypatch.setattr(pt, "SAUVEGARDES", tmp_path)
    monkeypatch.setattr(sys, "argv", ["poser_traces_essai.py"])
    assert pt.main() == 0
    assert "1 compte(s) sans trace" in capsys.readouterr().out
    assert db.essais == {} and list(tmp_path.iterdir()) == []

    monkeypatch.setattr(sys, "argv", ["poser_traces_essai.py", "--reel"])
    assert pt.main() == 0
    assert "1 trace(s) posee(s)" in capsys.readouterr().out
    assert db.essais["ancien"] == {"debut": CREE}
    # liste des traces posées gardée (identifiants et dates seulement)
    assert len(list(tmp_path.glob("traces_essai_*.json"))) == 1


@pytest.mark.parametrize("valeur", [None, "2026-10-20", 12])
def test_valeur_non_date_ignoree(valeur):
    assert pt.debut_de_la_trace({"createdAt": valeur}, MAINTENANT) == MAINTENANT
