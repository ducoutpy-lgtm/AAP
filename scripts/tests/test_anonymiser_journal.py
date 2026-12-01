"""Test du retrait de l'identifiant dans le journal (changement suppression-compte, 2026-11-19)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import anonymiser_journal as a  # noqa: E402


def test_seules_les_lignes_d_un_compte_disparu_sont_anonymisees():
    lignes = [("l1", {"userId": "existe"}), ("l2", {"userId": "supprime"}), ("l3", {"userId": a.ANONYME}), ("l4", {})]
    assert a.lignes_a_anonymiser(lignes, {"existe"}) == ["l2"]


def test_la_sauvegarde_ne_garde_pas_l_identifiant_d_origine(tmp_path, monkeypatch):
    """Relecture critique du 2026-12-01 (donnees-rgpd 10) : avant d'anonymiser, --reel écrivait dans scripts/sauvegardes
    la table « ligne -> userId d'origine », gardée sans durée : l'anonymisation pouvait être défaite. La sauvegarde ne
    garde que les identifiants des lignes anonymisées."""
    import json

    import firebase_admin
    from firebase_admin import credentials, firestore

    class Doc:
        def __init__(self, ident, donnees):
            self.id, self._donnees = ident, donnees

        def to_dict(self):
            return dict(self._donnees)

    ecrits = {}

    class Lot:
        def update(self, ref, changes):
            ecrits[ref] = changes

        def commit(self):
            pass

    class Collection:
        def __init__(self, docs):
            self.docs = docs

        def stream(self):
            return iter(self.docs)

        def document(self, ident):
            return ident

    class Db:
        def collection(self, nom):
            return Collection({"users": [Doc("existe", {})],
                               "journal": [Doc("l1", {"userId": "existe"}), Doc("l2", {"userId": "uid-supprime"})]}[nom])

        def batch(self):
            return Lot()

    monkeypatch.setattr(firebase_admin, "initialize_app", lambda *_a, **_k: None)
    monkeypatch.setattr(credentials, "Certificate", lambda _p: None)
    monkeypatch.setattr(firestore, "client", lambda: Db())
    monkeypatch.setattr(a, "ICI", tmp_path)
    monkeypatch.setattr(sys, "argv", ["anonymiser_journal.py", "--reel"])
    assert a.main() == 0
    assert ecrits == {"l2": {"userId": a.ANONYME}}
    (sauvegarde,) = (tmp_path / "sauvegardes").glob("journal_anonymise_*.json")
    texte = sauvegarde.read_text(encoding="utf-8")
    assert "uid-supprime" not in texte and json.loads(texte) == ["l2"]
