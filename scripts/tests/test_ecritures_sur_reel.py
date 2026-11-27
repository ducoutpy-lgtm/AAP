"""Point 21 de la note du 2026-11-25 (troisieme passe du plan niveau A) : cinq scripts ecrivaient dans la base des
qu'on les lancait sans option (seul --dry-run evitait l'ecriture). Un lancement distrait suffisait a modifier le vrai
projet. Desormais l'essai a blanc est le comportement par defaut et seule l'option --reel ecrit.

Firestore et Firebase Auth sont remplaces par une doublure qui note chaque ecriture : sans --reel la liste doit rester
vide, avec --reel elle ne l'est plus (ce second test prouve que la doublure voit bien les ecritures et que l'option
ouvre la porte). Aucun acces reseau, aucune cle reelle : la cle est un fichier vide du dossier temporaire."""
import sys
import types
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import appliquer_controle as ac  # noqa: E402
import creer_admin as ca  # noqa: E402
import import_to_firestore as imp  # noqa: E402
import migrer_champ as mc  # noqa: E402
import perimer_fiches as pf  # noqa: E402
import reporter_valeurs_api as rva  # noqa: E402

URL = "https://exemple.fr/appel-1"


# ---------------------------------------------------------------- doublure de firebase_admin

class _FauxDocument:
    def __init__(self, client, ident):
        self._client, self.ident = client, ident

    def get(self):
        donnees = self._client.documents.get(self.ident)
        return types.SimpleNamespace(exists=donnees is not None,
                                     to_dict=lambda: dict(donnees) if donnees is not None else None)

    def set(self, donnees, merge=False):
        self._client.ecritures.append(("set", self.ident))

    def update(self, donnees):
        self._client.ecritures.append(("update", self.ident))


class _FauxLot:
    def __init__(self, client):
        self._client = client

    def update(self, ref, donnees):
        self._client.ecritures.append(("update", ref.ident))

    def commit(self):
        self._client.ecritures.append(("commit",))


class _FausseCollection:
    def __init__(self, client):
        self._client = client

    def where(self, champ, op, valeur):
        docs = [types.SimpleNamespace(id=i, to_dict=lambda d=d: dict(d))
                for i, d in self._client.documents.items() if d.get(champ) == valeur]
        return types.SimpleNamespace(stream=lambda: iter(docs))

    def document(self, ident):
        return _FauxDocument(self._client, ident)


class _FauxFirestore:
    """Client en memoire : documents par identifiant (toutes collections confondues), ecritures notees dans l'ordre."""

    def __init__(self, documents):
        self.documents = documents
        self.ecritures: list = []

    def collection(self, nom):
        return _FausseCollection(self)

    def batch(self):
        return _FauxLot(self)


class _FauxAuth:
    """Firebase Auth : aucun compte existant, creation et modification notees comme des ecritures."""

    class UserNotFoundError(Exception):
        pass

    def __init__(self, ecritures):
        self._ecritures = ecritures

    def get_user_by_email(self, email):
        raise self.UserNotFoundError(email)

    def create_user(self, **champs):
        self._ecritures.append(("create_user", champs.get("email")))
        return types.SimpleNamespace(uid="u1", display_name=champs.get("display_name"))

    def update_user(self, uid, **champs):
        self._ecritures.append(("update_user", uid))


# ---------------------------------------------------------------- preparation de chaque script

def _perimer(monkeypatch):
    # Fiche publiee absente de sa page depuis deux rejeux, sans verdict humain : peremption() la retient.
    documents = {"f1": {"status": "published", "title": "T", "scrapeMetadata": {"absences": 2},
                        "validation": {"statut": "validee", "par": "modele"}, "tags": []}}
    return pf, documents, []


def _migrer_champ(monkeypatch):
    monkeypatch.setattr(mc, "fiches_hors_champ",
                        lambda: {"f1": {"scrape_metadata": {"champ": "hors-champ", "champ_raison": "hors sante"}}})
    documents = {"f1": {"status": "published", "title": "T", "validation": {"statut": "validee", "par": "modele"},
                        "tags": []}}
    return mc, documents, []


def _appliquer_controle(monkeypatch):
    # La decision du modele et le calcul des champs sont testes ailleurs (test_import_to_firestore) : ici seule compte
    # la porte d'ecriture, d'ou des remplacements qui rendent une modification a ecrire.
    monkeypatch.setattr(imp, "load_results", lambda filtre: [("source", {"url_source": URL, "scrape_metadata": {}})])
    monkeypatch.setattr(ac.verification, "decision_du_modele", lambda item: {"statut": "validee", "corrections": {}})
    monkeypatch.setattr(ac, "modifications", lambda *a: {"validation": {"statut": "validee", "par": "modele",
                                                                        "commentaire": "controle"}, "tags": []})
    documents = {imp.identifiant(URL): {"status": "published", "title": "T",
                                        "validation": {"statut": "proposee", "par": ""}, "tags": []}}
    return ac, documents, []


def _reporter_valeurs_api(monkeypatch):
    monkeypatch.setattr(imp, "load_results", lambda filtre: [("source", {"url_source": URL, "scrape_metadata": {}})])
    monkeypatch.setattr(rva.verification, "decision_du_modele", lambda item: {"statut": "validee", "corrections": {}})
    monkeypatch.setattr(rva, "document_api", lambda *a: {"tags": [], "validation": {"statut": "validee",
                                                                                    "commentaire": "controle"}})
    monkeypatch.setattr(rva, "ecarts", lambda existant, nouveau: {"title": "Titre lu par l'API"})
    documents = {imp.identifiant(URL): {"status": "published", "title": "T",
                                        "validation": {"statut": "validee", "par": "modele"}, "tags": []}}
    return rva, documents, []


def _creer_admin(monkeypatch):
    return ca, {}, ["--email", "admin@exemple.fr"]


SCRIPTS = {"perimer_fiches": _perimer, "migrer_champ": _migrer_champ, "appliquer_controle": _appliquer_controle,
           "reporter_valeurs_api": _reporter_valeurs_api, "creer_admin": _creer_admin}


def _lancer(nom, options, tmp_path, monkeypatch, capsys):
    """Lance main() du script avec la doublure ; rend (code de sortie, ecritures notees, sortie standard)."""
    module, documents, arguments = SCRIPTS[nom](monkeypatch)
    client = _FauxFirestore(documents)
    faux = types.SimpleNamespace(initialize_app=lambda *a, **k: None,
                                 credentials=types.SimpleNamespace(Certificate=lambda cle: cle),
                                 firestore=types.SimpleNamespace(client=lambda: client, SERVER_TIMESTAMP="maintenant"),
                                 auth=_FauxAuth(client.ecritures))
    monkeypatch.setitem(sys.modules, "firebase_admin", faux)
    cle = tmp_path / "cle.json"
    cle.write_text("{}", encoding="utf-8")
    if hasattr(module, "SAUVEGARDES"):
        monkeypatch.setattr(module, "SAUVEGARDES", tmp_path / "sauvegardes")
    monkeypatch.setattr(sys, "argv", [f"{nom}.py", *arguments, "--key", str(cle), *options])
    code = module.main()
    return code, client.ecritures, capsys.readouterr().out


@pytest.mark.parametrize("nom", sorted(SCRIPTS))
def test_sans_reel_le_script_n_ecrit_rien_et_annonce_un_essai_a_blanc(nom, tmp_path, monkeypatch, capsys):
    code, ecritures, sortie = _lancer(nom, [], tmp_path, monkeypatch, capsys)
    assert code == 0
    assert ecritures == []
    assert not (tmp_path / "sauvegardes").exists()
    assert "Essai a blanc" in sortie and "--reel" in sortie


@pytest.mark.parametrize("nom", sorted(SCRIPTS))
def test_avec_reel_le_script_ecrit(nom, tmp_path, monkeypatch, capsys):
    code, ecritures, sortie = _lancer(nom, ["--reel"], tmp_path, monkeypatch, capsys)
    assert code == 0
    assert ecritures
    assert "Essai a blanc" not in sortie


@pytest.mark.parametrize("nom", sorted(SCRIPTS))
def test_dry_run_reste_un_essai_a_blanc_meme_avec_reel(nom, tmp_path, monkeypatch, capsys):
    # --dry-run est garde pour les commandes deja ecrites dans la documentation et dans VEILLE.md.
    code, ecritures, _ = _lancer(nom, ["--reel", "--dry-run"], tmp_path, monkeypatch, capsys)
    assert code == 0
    assert ecritures == []
