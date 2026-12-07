"""Prolongation des essais terminés (décision de Monsieur DUCOUT du 2026-11-29, « Oui, et prolonger les 3 ») : à la mise
en ligne de l'essai imposé (point 8 de la troisième passe), les comptes à l'essai déjà terminé ne pourraient plus
candidater, publier ni écrire, et Stripe n'est pas branché. Le script repousse de 30 jours la fin de leur essai.
Firestore est remplacé par une doublure ; aucun réseau, aucune clé."""
import json
import sys
import types
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import prolonger_essais as pe  # noqa: E402

MAINTENANT = datetime(2026, 11, 29, 11, 0, tzinfo=timezone.utc)


class _FauxFirestore:
    def __init__(self, users):
        self.users = {k: dict(v) for k, v in users.items()}
        self.mises_a_jour: list = []

    def collection(self, nom):
        assert nom == "users"
        faux = self

        class _Doc:
            def __init__(self, ident):
                self.ident = ident

            def update(self, donnees):
                faux.users[self.ident].update(donnees)
                faux.mises_a_jour.append((self.ident, dict(donnees)))

        class _Collection:
            def stream(self):
                return iter(types.SimpleNamespace(id=i, to_dict=lambda d=d: dict(d)) for i, d in faux.users.items())

            def document(self, ident):
                return _Doc(ident)

        return _Collection()


def compte(role="porteur", statut="trial", fin_dans_jours=-10.0):
    return {"userType": role, "subscriptionStatus": statut,
            "trialEndsAt": MAINTENANT + timedelta(days=fin_dans_jours) if fin_dans_jours is not None else None}


COMPTES = {
    "termine": compte(),
    "termine-financeur": compte("financeur", fin_dans_jours=-40),
    "en-cours": compte(fin_dans_jours=5),
    "sans-date": compte(fin_dans_jours=None),
    "admin": compte("admin", "active", -100),
    "abonne": compte(statut="active", fin_dans_jours=-100),
}


def test_seuls_les_essais_termines_hors_administrateur_sont_retenus():
    assert sorted(pe.a_prolonger(COMPTES.items(), MAINTENANT)) == ["termine", "termine-financeur"]


def test_prolongation_de_30_jours_a_partir_de_maintenant():
    db = _FauxFirestore(COMPTES)
    anciens = pe.prolonger(db, MAINTENANT, jours=30, reel=True)
    assert sorted(anciens) == ["termine", "termine-financeur"]
    assert db.users["termine"]["trialEndsAt"] == MAINTENANT + timedelta(days=30)
    assert db.users["termine-financeur"]["trialEndsAt"] == MAINTENANT + timedelta(days=30)
    assert db.users["en-cours"]["trialEndsAt"] == MAINTENANT + timedelta(days=5)
    # seule la fin d'essai change
    assert all(list(d) == ["trialEndsAt"] for _, d in db.mises_a_jour)


def test_essai_a_blanc_n_ecrit_rien():
    db = _FauxFirestore(COMPTES)
    assert len(pe.prolonger(db, MAINTENANT, jours=30, reel=False)) == 2
    assert db.mises_a_jour == []


def test_lancement_sauvegarde_avant_ecriture(monkeypatch, capsys, tmp_path):
    # main() lit l'heure réelle : les fins d'essai sont décalées sur elle (intégration continue du 2026-12-07 : le compte
    # « en-cours », fini le 2026-12-04 à la date fixe des tests, comptait parmi les essais terminés)
    decalage = datetime.now(timezone.utc) - MAINTENANT
    db = _FauxFirestore({uid: {**u, "trialEndsAt": u["trialEndsAt"] + decalage if u["trialEndsAt"] else None}
                         for uid, u in COMPTES.items()})
    monkeypatch.setattr(pe, "client_firestore", lambda args: db)
    monkeypatch.setattr(pe, "SAUVEGARDES", tmp_path)
    monkeypatch.setattr(sys, "argv", ["prolonger_essais.py"])
    assert pe.main() == 0
    assert "2 compte(s)" in capsys.readouterr().out and db.mises_a_jour == []
    assert list(tmp_path.iterdir()) == []

    monkeypatch.setattr(sys, "argv", ["prolonger_essais.py", "--reel"])
    assert pe.main() == 0
    assert "2 essai(s) prolonge(s)" in capsys.readouterr().out
    sauvegardes = list(tmp_path.glob("prolongation_essais_*.json"))
    assert len(sauvegardes) == 1
    anciennes = json.loads(sauvegardes[0].read_text(encoding="utf-8"))
    assert sorted(anciennes) == ["termine", "termine-financeur"]
