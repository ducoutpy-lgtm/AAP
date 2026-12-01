"""Chiffres publics de la page Financeurs (scripts/publier_chiffres.py), troisième passe du plan niveau A, point 23
(2026-11-27) : les comptes de test ne comptent pas parmi les « établissements inscrits ». Pourquoi : la page publique
annonce ce chiffre à des financeurs ; un compte de test compté comme un établissement serait un chiffre faux. Firestore
est remplacé par une doublure, aucun réseau."""
import re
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
        self.lectures: list = []  # une entrée par collection parcourue (stream), pour compter les lectures complètes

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
                # L'identifiant du document est porté à part, comme DocumentSnapshot.id (jamais par to_dict)
                docs = [types.SimpleNamespace(id=d.get("id", str(i)), to_dict=lambda d=d: projeter(d, champs))
                        for i, d in enumerate(faux._collections[nom])]

                def stream():
                    faux.lectures.append(nom)
                    return iter(docs)

                return types.SimpleNamespace(stream=stream)

            def document(self, i):
                return types.SimpleNamespace(set=lambda donnees: faux.ecritures.append((nom, i, donnees)))

        return _Col()


def test_le_script_lit_l_adresse_et_ecarte_les_comptes_de_test(tmp_path, monkeypatch, capsys):
    # Fiche validée : depuis la relecture critique du 2026-12-01 (securite 8), seule une fiche publiée et validée compte
    faux = _FauxFirestore({"users": UTILISATEURS, "aap": [{"status": "published", "financeurName": "ARS",
                                                           "validation": {"statut": "validee"},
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


# ---------------------------------------------------------------- vitrine publique (diagnostic-public, tâche 3.2)
# Pourquoi : la vitrine (statistiquesPubliques/vitrine) est écrite à partir de la lecture de la collection aap que le
# script fait déjà, sans lecture de plus (quota gratuit de 50 000 lectures par jour, épuisé le 2026-11-26) ; depuis la
# troisième passe (point 21), une écriture en base ne se fait qu'avec --reel.

APPELS = [
    {"id": "ouvert", "status": "published", "title": "Appel ouvert", "financeurName": "ARS Corse",
     "deadline": datetime(2099, 1, 15, tzinfo=timezone.utc), "budgetMax": 20000, "budgetMin": 1000,
     "territoriesEligible": ["corse"], "structureTypeEligible": ["EHPAD"], "description": "Texte long",
     "qualification": {"destinataires": ["public"], "objets": ["prevention"], "typeAppel": "appel-a-projets"},
     "validation": {"statut": "validee", "par": "modele", "commentaire": "controle"},
     "scrapeMetadata": {"source": "ars_corse", "champ": "medico-social", "champRaison": "EHPAD"}},
    {"id": "proposee", "status": "published", "title": "Appel non relu", "financeurName": "CNSA",
     "deadline": None, "validation": {"statut": "proposee"}, "scrapeMetadata": {"source": "cnsa"}},
    {"id": "close", "status": "published", "title": "Appel clos", "financeurName": "CNSA",
     "deadline": datetime(2000, 1, 1, tzinfo=timezone.utc), "validation": {"statut": "validee"},
     "scrapeMetadata": {"source": "cnsa"}},
]


def _lancer(options, tmp_path, monkeypatch, capsys):
    faux = _FauxFirestore({"users": UTILISATEURS, "aap": APPELS})
    module = types.SimpleNamespace(
        initialize_app=lambda *a: None,
        credentials=types.SimpleNamespace(Certificate=lambda k: k),
        firestore=types.SimpleNamespace(client=lambda: faux),
    )
    monkeypatch.setitem(sys.modules, "firebase_admin", module)
    monkeypatch.setattr(sys, "argv", ["publier_chiffres.py", "--key", str(tmp_path / "cle.json"), *options])
    code = pc.main()
    return code, faux, capsys.readouterr().out


def test_sans_option_rien_n_est_ecrit_et_la_vitrine_est_annoncee(tmp_path, monkeypatch, capsys):
    code, faux, sortie = _lancer([], tmp_path, monkeypatch, capsys)
    assert code == 0
    assert faux.ecritures == []
    assert re.search(r"vitrine : 1 appel\(s\), 1 financeur\(s\), \d+ octets", sortie), sortie
    assert "Essai a blanc" in sortie and "--reel" in sortie


def test_avec_reel_accueil_et_vitrine_ecrits_depuis_une_seule_lecture(tmp_path, monkeypatch, capsys):
    import vitrine  # importé ici et non en tête : sans scripts/vitrine.py, seul ce test échoue, pas tout le fichier
    code, faux, sortie = _lancer(["--reel"], tmp_path, monkeypatch, capsys)
    assert code == 0
    assert [(col, doc) for col, doc, _ in faux.ecritures] == [("statistiquesPubliques", "accueil"),
                                                              ("statistiquesPubliques", "vitrine")]
    # Aucune lecture de plus : chaque collection est parcourue une seule fois
    assert faux.lectures == ["users", "aap"]
    document = faux.ecritures[1][2]
    # La doublure ne rend que les champs demandés à select() : ce contenu prouve que la lecture porte tout le contrat
    assert document["appels"] == [{"id": "ouvert", "titre": "Appel ouvert", "financeur": "ARS Corse",
                                   "cloture": "2099-01-15", "montantMax": 20000, "territoires": ["corse"],
                                   "destinataires": ["public"], "objets": ["prevention"], "types": ["EHPAD"],
                                   "champ": "medico-social"}]
    assert document["financeurs"] == 1
    assert f"{vitrine.taille_octets(document)} octets" in sortie
    assert "Essai a blanc" not in sortie


def test_dry_run_l_emporte_sur_reel(tmp_path, monkeypatch, capsys):
    """--dry-run reste accepté pour les commandes déjà écrites (documentation, VEILLE.md) et l'emporte sur --reel."""
    code, faux, _ = _lancer(["--reel", "--dry-run"], tmp_path, monkeypatch, capsys)
    assert code == 0
    assert faux.ecritures == []


def test_les_chiffres_publics_ne_comptent_que_les_appels_de_la_vitrine():
    """Relecture critique du 2026-12-01 (securite 8) : « appels suivis » et « financeurs recensés » comptaient toute fiche
    publiée, même « Proposée » (appel saisi par un financeur en attente de contrôle) ou close ; un financeur inscrit
    pouvait gonfler les deux chiffres avec des appels invisibles dans la recherche. Même règle que la vitrine : publiés,
    validés, non clos."""
    c = pc.chiffres([], APPELS, MAINTENANT)
    assert c["appelsSuivis"] == 1 and c["financeursDistincts"] == 1 and c["sourcesSuivies"] == 1
