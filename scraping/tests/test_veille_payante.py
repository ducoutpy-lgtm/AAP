"""Tests de veille_payante.py (changement veille-autonome), sans réseau ni appel au modèle."""
import json
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import veille_payante as vp  # noqa: E402


def test_semaine_du_lundi_au_dimanche():
    assert vp.lundi_de(date(2026, 11, 13)) == date(2026, 11, 9)
    assert vp.lundi_de(date(2026, 11, 16)) == date(2026, 11, 16)


def test_depense_de_la_semaine():
    lignes = [json.dumps({"timestamp": t, "model": m, "cost_eur_approx": c}) for t, m, c in [
        ("2026-11-08T23:59:00Z", vp.MODELE, 0.30),  # dimanche : semaine précédente
        ("2026-11-09T08:10:00Z", vp.MODELE, 0.05),
        ("2026-11-12T10:00:00Z", vp.MODELE, 0.02),
        ("2026-11-12T10:00:00Z", "claude-sonnet-4-6", 1.00)]]  # autre modèle
    assert round(vp.depense_semaine(lignes, date(2026, 11, 9)), 3) == 0.07


def test_lecture_des_devis():
    assert vp.montant_devis("Devis : 60 textes restants, 175,249 caractères ; modèle claude-haiku-5-5, tarif 0.1 USD "
                            "entrée ; coût estimé 0.07 euros au plus (trois appels par texte) ; déjà dépensé 2.822 euros") == 0.07
    assert vp.montant_devis("Essai à blanc : 0 fiches à vérifier, 0.000 euros estimés ; rien n'a été écrit ni appelé.") == 0.0
    assert vp.montant_devis("Essai à blanc : 12 fiches à qualifier, 0.004 euros estimés ; rien n'a été écrit") == 0.004
    assert vp.montant_devis("sortie sans devis") is None


def test_devis_retenu_avec_marge_mesuree():
    """Le contrôle et la qualification sous-estiment leur coût (0,0003 euro par fiche annoncé, environ 0,0006 mesuré le
    2026-11-13 : arrêt au plafond après 9 fiches sur 16) ; l'extraction annonce déjà un maximum."""
    assert vp.devis_retenu("contrôle", 0.005) == 0.01 and vp.devis_retenu("qualification", 0.004) == 0.008
    assert vp.devis_retenu("extraction", 0.07) == 0.07 and vp.devis_retenu("extraction", None) is None


def test_decision_dans_la_delegation():
    assert vp.decision(0.07, depense=0.0, cumul=2.822) == (True, 2.892, "dans la délégation")
    ok, _, motif = vp.decision(0.60, depense=0.0, cumul=2.822)
    assert not ok and "semaine" in motif
    ok, _, motif = vp.decision(0.10, depense=0.45, cumul=2.822)
    assert not ok and "semaine" in motif
    ok, _, motif = vp.decision(0.10, depense=0.0, cumul=4.45)
    assert not ok and "4,50" in motif
    assert vp.decision(None, depense=0.0, cumul=2.822)[0] is False


def test_devis_lu_dans_la_sortie_d_un_script_enfant_avec_accents():
    """Constat du 2026-11-16 : la sortie à blanc du contrôle arrivait en encodage Windows (« estim�s »), le devis était
    illisible et la veille s'arrêtait au contrôle."""
    import veille_payante as v
    code, sortie = v.lancer(["-c", "print('76 fiches à vérifier, 0.031 euros estimés')"])
    assert code == 0 and "estimés" in sortie and v.montant_devis(sortie) == 0.031


# Changement veille-modele-local (2026-11-21, « Modèle local ») : extraction, contrôle et qualification par le modèle
# local par défaut, fichier à part, rien sur batterie ; l'API seulement avec --moteur api.
def test_etapes_locales_par_defaut():
    assert vp.MOTEUR == "ollama"
    etapes = vp.etapes("ollama")
    assert [n for n, _ in etapes] == ["extraction", "contrôle", "qualification"]
    assert all("api" not in commande for _, commande in etapes)
    assert "--sans-pdf" in dict(etapes)["extraction"]
    for nom in ("contrôle", "qualification"):
        assert dict(etapes)[nom][-4:] == ["--moteur", "ollama", "--fichier", vp.FICHES_VEILLE_LOCALE]
    assert vp.source_import("ollama") == "extraction_veille_locale"


def test_chemin_api_inchange_sur_demande():
    etapes = dict(vp.etapes("api"))
    assert etapes["extraction"] == ["extraction_locale.py", "--extraire", "--moteur", "api", "--sans-pdf"]
    assert etapes["contrôle"][-2:] == ["--fichier", vp.FICHES_API]
    assert vp.source_import("api") == "extraction_api"


def test_modele_local_seulement_sur_secteur():
    # ACLineStatus de Windows : 1 secteur, 0 batterie, 255 inconnu (poste fixe sans batterie : on lance)
    assert vp.local_permis(1) is True and vp.local_permis(255) is True
    assert vp.local_permis(0) is False


def _veille(monkeypatch, secteur, argv):
    appels = []
    monkeypatch.setattr(vp, "etat_secteur", lambda: secteur)
    monkeypatch.setattr(vp, "rester_eveille", lambda actif: None)
    monkeypatch.setattr(vp, "lancer", lambda arguments: (appels.append(arguments), (0, ""))[1])
    assert vp.main(argv) == 0
    return appels


def test_veille_locale_lance_les_trois_etapes_puis_l_import_et_le_tri(monkeypatch):
    appels = _veille(monkeypatch, 1, ["--reel"])
    assert [Path(a[0]).name for a in appels] == ["extraction_locale.py", "verification.py", "qualifier_fiches.py",
                                                 "import_to_firestore.py", "trier_file.py"]
    assert all("--dry-run" not in a and "--plafond" not in a for a in appels)
    assert appels[3][1:] == ["--source", "extraction_veille_locale", "--a-valider"]


def test_veille_locale_sur_batterie_reporte_tout(monkeypatch):
    assert _veille(monkeypatch, 0, ["--reel"]) == []


def test_veille_locale_a_blanc_ne_lance_rien(monkeypatch):
    assert _veille(monkeypatch, 1, []) == []


def _faux_lancer(appels, codes):
    """lancer simulé : code donné par nom de script (0 sinon), devis lisible pour les essais à blanc du chemin API."""
    def lancer(arguments):
        appels.append(arguments)
        if "--dry-run" in arguments:
            return 0, "coût estimé 0.01 euros au plus"
        return codes.get(Path(arguments[0]).name, 0), ""
    return lancer


def test_textes_en_echec_a_l_extraction_comptes_sans_arreter_la_veille_locale(monkeypatch, capsys):
    """Note du 2026-11-29, point 5 : extraction_locale.py rend CODE_TEXTES_EN_ECHEC quand des appels au modèle ont échoué
    (les autres textes sont traités). Le contrôle, la qualification, l'import et le tri doivent passer quand même, et la
    veille rendre ce code à la fin pour que le bilan de veille.cmd la compte en échec."""
    from fichiers_resultats import CODE_TEXTES_EN_ECHEC
    appels = []
    monkeypatch.setattr(vp, "etat_secteur", lambda: 1)
    monkeypatch.setattr(vp, "rester_eveille", lambda actif: None)
    monkeypatch.setattr(vp, "lancer", _faux_lancer(appels, {"extraction_locale.py": CODE_TEXTES_EN_ECHEC}))
    assert vp.main(["--reel"]) == CODE_TEXTES_EN_ECHEC
    assert [Path(a[0]).name for a in appels] == ["extraction_locale.py", "verification.py", "qualifier_fiches.py",
                                                 "import_to_firestore.py", "trier_file.py"]
    assert f"textes en échec (code {CODE_TEXTES_EN_ECHEC})" in capsys.readouterr().out
    # Un arrêt sur erreur (code 1) arrête toujours les étapes suivantes
    appels.clear()
    monkeypatch.setattr(vp, "lancer", _faux_lancer(appels, {"extraction_locale.py": 1}))
    assert vp.main(["--reel"]) == 1 and [Path(a[0]).name for a in appels] == ["extraction_locale.py"]


def test_textes_en_echec_a_l_extraction_comptes_sans_arreter_le_chemin_api(monkeypatch, tmp_path):
    from fichiers_resultats import CODE_TEXTES_EN_ECHEC
    appels = []
    monkeypatch.setattr(vp.echantillon, "JOURNAL_COUTS", tmp_path / "absent.jsonl")
    monkeypatch.setattr(vp.echantillon, "cout_cumule", lambda modele: 0.0)
    monkeypatch.setattr(vp, "lancer", _faux_lancer(appels, {"extraction_locale.py": CODE_TEXTES_EN_ECHEC}))
    assert vp.main(["--reel", "--moteur", "api"]) == CODE_TEXTES_EN_ECHEC
    reels = [Path(a[0]).name for a in appels if "--dry-run" not in a]
    assert reels == ["extraction_locale.py", "verification.py", "qualifier_fiches.py", "import_to_firestore.py",
                     "trier_file.py"]


# corrections-chaine-du-lundi 1.5 (2026-11-22, décision « Ordre des étapes ») : la tâche Windows coupe la veille à 4 h ;
# courriels et chiffres partent avant le modèle local. Décision 5a du 2026-11-27 (« Passer à 20 textes ») : 40 textes
# prenaient plus de 4 heures le 26/11 (extraction 2 h 12, puis contrôle et qualification) ; 20 par lundi.
def test_extraction_locale_bornee_a_20_textes():
    extraction = dict(vp.etapes("ollama"))["extraction"]
    assert extraction[extraction.index("--limite") + 1] == str(vp.TEXTES_PAR_VEILLE) == "20"


def test_courriels_et_chiffres_avant_le_modele_local():
    lignes = (Path(vp.__file__).parent / "veille.cmd").read_text(encoding="utf-8").splitlines()
    rang = lambda motif: next(i for i, l in enumerate(lignes) if motif in l and not l.lower().startswith(("rem", "echo")))
    modele = rang("veille_payante.py --reel")
    # Depuis le lot 2.1 du plan niveau A (2026-11-24), courriel des candidats et bilan de l'administrateur sont séparés
    assert rang("alertes.py --candidats") < modele and rang("alertes.py --admin") < modele
    assert rang("publier_chiffres.py") < modele and rang("publier_couts.py") < modele



def test_la_sortie_des_etapes_arrive_au_fil_de_l_eau(monkeypatch, capsys):
    """corrections-chaine-du-lundi 1.9 (2026-11-22) : la sortie d'une étape n'était écrite qu'à sa fin ; une étape
    locale de plusieurs heures coupée par la limite de la tâche ne laissait rien au journal. Python lancé en -u, sortie
    lue et écrite ligne à ligne."""
    lances = []

    class Faux:
        def __init__(self, args, **kw):
            lances.append(args)
            self.stdout = iter(["première fiche\n", "seconde fiche\n"])
            self.returncode = 0

        def wait(self):
            return 0

    monkeypatch.setattr(vp.subprocess, "Popen", Faux)
    code, sortie = vp.lancer(["extraction_locale.py", "--extraire"])
    assert code == 0 and "-u" in lances[0] and sortie == "première fiche\nseconde fiche\n"
    assert "première fiche" in capsys.readouterr().out



def test_courriel_des_candidats_en_tete_de_veille_et_journal_horodate():
    """Plan niveau A, lot 2.1 (2026-11-24) : le 23/11, la relecture et la collecte ont pris plus de deux heures avant
    les courriels, et l'arrêt du poste à 10 h 13 a tout coupé. Le courriel des candidats part en premier ; chaque étape
    Python écrit au fil de l'eau (-u) et note son heure."""
    lignes = (Path(vp.__file__).parent / "veille.cmd").read_text(encoding="utf-8").splitlines()
    commandes = [l for l in lignes if l.startswith('"..\\.venv')]
    assert "alertes.py --candidats" in commandes[0]
    rang = lambda motif: next(i for i, l in enumerate(commandes) if motif in l)
    assert rang("rejeu.py") < rang("alertes.py --admin") < rang("veille_payante.py")
    assert all(" -u " in c for c in commandes)
    assert sum("%time%" in l for l in lignes if l.startswith("echo")) >= len(commandes)


def test_controle_et_qualification_bornes_comme_l_extraction():
    """Note du 2026-11-29, constat 4 : seule l'extraction recevait --limite ; le contrôle et la qualification traitaient
    tout ce qui restait, dans la fenêtre de 4 heures de la tâche Windows."""
    for nom in ("contrôle", "qualification"):
        commande = dict(vp.etapes("ollama"))[nom]
        assert commande[commande.index("--limite") + 1] == str(vp.TEXTES_PAR_VEILLE)


def _options_lues(monkeypatch, module, nom, argv):
    """Options que main() passe à la fonction de l'étape (verifier ou qualifier), sans rien lancer."""
    vus = {}

    def etape(fichiers, modele, limite, plafond, dry_run, moteur):
        vus.update(modele=modele, plafond=plafond, moteur=moteur)
        return 0
    monkeypatch.setattr(module, nom, etape)
    monkeypatch.setattr(sys, "argv", argv)
    assert module.main() == 0
    return vus


def test_controle_et_qualification_lances_a_la_main_restent_sur_le_modele_local(monkeypatch):
    """Note du 2026-11-29, constat 8 : « python verification.py --verifier » appelait Haiku par défaut avec un plafond de
    5 euros, contre la règle « modèle local d'abord » du 2026-11-19. Défaut : modèle local ; avec --moteur api sans
    --plafond, le plafond vaut le cumul déjà dépensé (arrêt avant tout appel) ; la voie payante de veille_payante passe
    --moteur api, sans quoi elle basculerait en silence sur le modèle local."""
    import qualifier_fiches
    import verification
    monkeypatch.setattr(vp.echantillon, "cout_cumule", lambda modele: 3.971)
    for module, nom, option in ((verification, "verifier", "--verifier"), (qualifier_fiches, "qualifier", "--qualifier")):
        local = _options_lues(monkeypatch, module, nom, ["x.py", option, "--fichier", "x.json"])
        assert local["moteur"] == "ollama" and local["modele"] == "qwen3:8b"
        api = _options_lues(monkeypatch, module, nom, ["x.py", option, "--moteur", "api", "--fichier", "x.json"])
        assert api["moteur"] == "api" and api["modele"] == "claude-haiku-5-5" and api["plafond"] == 3.971
    etapes_api = dict(vp.etapes("api"))
    for nom in ("contrôle", "qualification"):
        assert etapes_api[nom][etapes_api[nom].index("--moteur") + 1] == "api"


def test_extraction_par_l_api_sans_plafond_s_arrete_avant_tout_appel(tmp_path, monkeypatch, capsys):
    """Même constat : extraction_locale.py --moteur api gardait un plafond par défaut de 5 euros."""
    import echantillon
    import extraction_locale
    monkeypatch.setattr(extraction_locale, "rubriques", lambda ids=None: [])
    monkeypatch.setattr(extraction_locale, "SORTIE_API", tmp_path / "extraction_api.json")
    monkeypatch.setattr(echantillon, "fiches_disponibles", lambda sources: [])
    monkeypatch.setattr(echantillon, "cout_cumule", lambda modele: 3.971)
    monkeypatch.setattr(sys, "argv", ["extraction_locale.py", "--extraire", "--moteur", "api", "--dry-run"])
    assert extraction_locale.main() == 0
    assert "plafond 3.97 euros" in capsys.readouterr().out
