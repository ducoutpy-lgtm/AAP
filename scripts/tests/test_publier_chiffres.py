"""Chiffres publics de la page Financeurs (scripts/publier_chiffres.py), troisième passe du plan niveau A, point 23
(2026-11-27) : les comptes de test ne comptent pas parmi les « établissements inscrits ». Pourquoi : la page publique
annonce ce chiffre à des financeurs ; un compte de test compté comme un établissement serait un chiffre faux. Firestore
est remplacé par une doublure, aucun réseau."""
import sys
import types
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import publier_chiffres as pc  # noqa: E402

MAINTENANT = datetime(2026, 11, 27, tzinfo=timezone.utc)

# Comptes de test connus (CLAUDE.md, section Volet application web) et comptes des émulateurs (@test.local)
UTILISATEURS = [
    {"userType": "porteur", "email": "contact@ehpad-reel.fr"},  # vrai établissement : compté
    {"userType": "porteur", "email": "magnus.link1973@gmail.com"},
    {"userType": "porteur", "email": "test@test.com"},
    {"userType": "porteur", "email": "Candidat@Test.Local"},  # casse différente : reste un compte de test
    {"userType": "financeur", "email": "alexavs.martin@gmail.com"},
    {"userType": "admin", "email": "admin@test.local"},
]


def test_les_comptes_de_test_ne_comptent_pas_parmi_les_etablissements():
    assert pc.chiffres(UTILISATEURS, [], MAINTENANT)["etablissementsInscrits"] == 1


def test_un_porteur_sans_adresse_reste_compte():
    """Sans adresse, rien ne prouve un compte de test : il reste compté (comportement d'avant)."""
    assert pc.chiffres([{"userType": "porteur"}], [], MAINTENANT)["etablissementsInscrits"] == 1


class _FauxFirestore:
    """Doublure du client firebase_admin : select() ne rend que les champs demandés, comme Firestore ; c'est ce qui
    prouve que le script lit bien l'adresse des comptes, sans laquelle il ne peut pas reconnaître un compte de test."""

    def __init__(self, collections):
        self._collections = collections
        self.ecritures: list = []

    def collection(self, nom):
        faux = self

        def projeter(d, champs):
            sortie: dict = {}
            for chemin in champs:
                source, cible, parties = d, sortie, chemin.split(".")
                for p in parties[:-1]:
                    source = (source or {}).get(p)
                    cible = cible.setdefault(p, {})
                if isinstance(source, dict) and parties[-1] in source:
                    cible[parties[-1]] = source[parties[-1]]
            return sortie

        class _Col:
            def select(self, champs):
                docs = [types.SimpleNamespace(to_dict=lambda d=d: projeter(d, champs)) for d in faux._collections[nom]]
                return types.SimpleNamespace(stream=lambda: iter(docs))

            def document(self, i):
                return types.SimpleNamespace(set=lambda donnees: faux.ecritures.append((nom, i, donnees)))

        return _Col()


def test_le_script_lit_l_adresse_et_ecarte_les_comptes_de_test(tmp_path, monkeypatch, capsys):
    faux = _FauxFirestore({"users": UTILISATEURS, "aap": [{"status": "published", "financeurName": "ARS",
                                                           "scrapeMetadata": {"source": "ars_idf"}}]})
    module = types.SimpleNamespace(
        initialize_app=lambda *a: None,
        credentials=types.SimpleNamespace(Certificate=lambda k: k),
        firestore=types.SimpleNamespace(client=lambda: faux),
    )
    monkeypatch.setitem(sys.modules, "firebase_admin", module)
    monkeypatch.setattr(sys, "argv", ["publier_chiffres.py", "--dry-run", "--key", str(tmp_path / "cle.json")])
    assert pc.main() == 0
    sortie = capsys.readouterr().out
    assert "etablissements inscrits 1," in sortie
    assert "appels suivis 1," in sortie
    assert faux.ecritures == []  # essai à blanc : rien d'écrit
