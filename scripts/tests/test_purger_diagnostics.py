"""Suppression des lignes du compteur des diagnostics de plus d'un an (changement purge-compteur-diagnostics, question 56
de Monsieur DUCOUT du 2026-11-28, « Un script, lancé par la veille »).

Pourquoi : la page Confidentialité promet de ne garder ces lignes qu'un an ; rien ne les supprimait. Firestore est
remplacé par une doublure en mémoire qui applique le filtre « creeLe < limite » comme le vrai serveur et note chaque
lot ; aucun accès réseau, aucune clé."""
import sys
import types
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import purger_diagnostics as pd  # noqa: E402

MAINTENANT = datetime(2027, 12, 6, 7, 0, tzinfo=timezone.utc)


def il_y_a(jours: float) -> datetime:
    return MAINTENANT - timedelta(days=jours)


class _FauxLot:
    def __init__(self, client):
        self._client, self.suppressions = client, []

    def delete(self, ref):
        self.suppressions.append(ref.id)

    def commit(self):
        self._client.lots.append(list(self.suppressions))
        for ident in self.suppressions:
            del self._client.lignes[ident]


class _FauxFirestore:
    """Collection diagnostics en mémoire. La requête rend les lignes dont creeLe est strictement antérieure à la valeur
    donnée, comme Firestore ; une ligne sans creeLe n'est pas rendue (Firestore n'indexe pas un champ absent)."""

    def __init__(self, lignes):
        self.lignes = dict(lignes)
        self.lots: list = []
        self.requetes: list = []

    def collection(self, nom):
        assert nom == "diagnostics"
        faux = self

        class _Collection:
            def where(self, champ, op, valeur):
                faux.requetes.append((champ, op, valeur))
                assert (champ, op) == ("creeLe", "<")
                rendues = [types.SimpleNamespace(id=i, reference=types.SimpleNamespace(id=i))
                           for i, d in faux.lignes.items() if d.get("creeLe") is not None and d["creeLe"] < valeur]
                requete = types.SimpleNamespace(stream=lambda: iter(rendues))
                requete.select = lambda champs: requete
                return requete

        return _Collection()

    def batch(self):
        return _FauxLot(self)


def ligne(jours):
    return {"type": "ehpad", "statut": "etablissement-public", "region": "ile-de-france", "trouves": 3,
            "creeLe": il_y_a(jours)}


def test_supprime_les_lignes_de_plus_d_un_an_et_garde_les_autres():
    db = _FauxFirestore({"ancienne": ligne(366), "presque": ligne(364), "hier": ligne(1), "sans-date": {"type": "x"}})
    assert pd.purger(db, MAINTENANT, reel=True) == 1
    assert sorted(db.lignes) == ["hier", "presque", "sans-date"]
    # la requête ne lit que les lignes antérieures à la limite (quota de lectures)
    assert db.requetes == [("creeLe", "<", MAINTENANT - timedelta(days=365))]


def test_limite_a_365_jours_exactement():
    assert pd.limite(MAINTENANT) == MAINTENANT - timedelta(days=365)
    db = _FauxFirestore({"juste-avant": ligne(365.001), "juste-apres": ligne(364.999)})
    pd.purger(db, MAINTENANT, reel=True)
    assert sorted(db.lignes) == ["juste-apres"]


def test_essai_a_blanc_annonce_le_nombre_sans_rien_supprimer():
    db = _FauxFirestore({"a": ligne(400), "b": ligne(500), "c": ligne(10)})
    assert pd.purger(db, MAINTENANT, reel=False) == 2
    assert db.lots == []
    assert len(db.lignes) == 3


def test_aucune_ligne_ancienne_zero_sans_erreur_ni_lot():
    db = _FauxFirestore({"recente": ligne(3)})
    assert pd.purger(db, MAINTENANT, reel=True) == 0
    assert db.lots == []


def test_suppression_par_lots_de_400_au_plus():
    db = _FauxFirestore({f"l{i}": ligne(400) for i in range(901)})
    assert pd.purger(db, MAINTENANT, reel=True) == 901
    assert [len(lot) for lot in db.lots] == [400, 400, 101]
    assert db.lignes == {}


def test_lancement_sans_option_n_efface_rien(monkeypatch, capsys):
    """main() sans --reel : essai à blanc, message explicite (spec, exigence « Essai à blanc par défaut »)."""
    # main() lit l'heure réelle : la ligne est datée par rapport à elle
    db = _FauxFirestore({"a": {**ligne(0), "creeLe": datetime.now(timezone.utc) - timedelta(days=400)}})
    monkeypatch.setattr(pd, "client_firestore", lambda args: db)
    monkeypatch.setattr(sys, "argv", ["purger_diagnostics.py"])
    assert pd.main() == 0
    sortie = capsys.readouterr().out
    assert "1 ligne" in sortie and "Essai a blanc : rien n'a ete supprime" in sortie
    assert db.lignes and db.lots == []

    monkeypatch.setattr(sys, "argv", ["purger_diagnostics.py", "--reel"])
    assert pd.main() == 0
    assert "1 ligne(s) supprimee(s)" in capsys.readouterr().out
    assert db.lignes == {}
