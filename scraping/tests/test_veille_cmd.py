"""Tests statiques de veille.cmd (troisième passe du plan niveau A, points 2 et 3, 2026-11-27).

Pourquoi des tests statiques : veille.cmd envoie des courriels et écrit dans Firestore, il n'est jamais lancé par les
tests ; on lit son texte et on contrôle les lignes qui portent le comportement attendu.
"""
from pathlib import Path

VEILLE = Path(__file__).resolve().parents[1] / "veille.cmd"

# Ordre et commandes des étapes tels que décidés par Monsieur DUCOUT (« Ordre des étapes », 2026-11-22) et ajustés par
# le lot 2.1 du plan niveau A (2026-11-24) : cette passe ne doit en changer ni l'ordre ni le texte.
COMMANDES = [
    '"..\\.venv\\Scripts\\python.exe" -u alertes.py --candidats',
    '"..\\.venv\\Scripts\\python.exe" -u rejeu.py --relire --collecter --pdf --marquer --rapport',
    '"..\\.venv\\Scripts\\python.exe" -u portail_recherche.py',
    '"..\\.venv\\Scripts\\python.exe" -u funding_tenders.py',
    '"..\\.venv\\Scripts\\python.exe" -u alertes.py --admin',
    # --reel ajouté le 2026-11-27 (diagnostic-public, tâche 3.2) : publier_chiffres.py fait un essai à blanc sans option
    '"..\\.venv\\Scripts\\python.exe" -u ..\\scripts\\publier_chiffres.py --reel',
    # Ajouté le 2026-11-28 (purge-compteur-diagnostics, question 56 « Un script, lancé par la veille ») : lignes du
    # compteur des diagnostics de plus d'un an
    '"..\\.venv\\Scripts\\python.exe" -u ..\\scripts\\purger_diagnostics.py --reel',
    '"..\\.venv\\Scripts\\python.exe" -u ..\\scripts\\publier_couts.py',
    '"%LOCALAPPDATA%\\Programs\\Ollama\\ollama.exe" list >nul 2>&1',
    '"..\\.venv\\Scripts\\python.exe" -u veille_payante.py --reel',
    # Ajouté le 2026-11-29 (relecture de la note, constat 2) : VEILLE.md réécrit après l'extraction du jour
    '"..\\.venv\\Scripts\\python.exe" -u rejeu.py --rapport',
]


def _lignes() -> list[str]:
    return VEILLE.read_text(encoding="utf-8").splitlines()


def _active(ligne: str) -> bool:
    """Ligne exécutée (ni vide, ni commentaire rem)."""
    texte = ligne.strip().lower()
    return bool(texte) and not texte.startswith("rem")


def test_ordre_et_commandes_des_etapes_inchanges():
    assert [l for l in _lignes() if l.startswith('"')] == COMMANDES


def test_dossier_des_journaux_cree_avant_la_premiere_ecriture():
    """Point 2 : sur un poste neuf, sans dossier logs, la redirection vers logs\\veille.log échouait et la veille
    automatique ne démarrait pas du tout (cmd refuse une redirection vers un dossier absent)."""
    lignes = [l.strip() for l in _lignes() if _active(l)]
    dossier = next(i for i, l in enumerate(lignes) if l.startswith('cd /d "%~dp0"'))
    creation = next((i for i, l in enumerate(lignes) if l.lower() == 'if not exist "logs\\" mkdir "logs"'), None)
    premiere_ecriture = next(i for i, l in enumerate(lignes) if "logs\\veille.log" in l)
    assert creation is not None and dossier < creation < premiere_ecriture


def test_chaque_etape_note_son_code_en_cas_d_echec():
    """Point 3 : aucune étape ne vérifiait son code de retour. Juste après chaque commande Python, le code est lu
    (%errorlevel% neq 0 couvre aussi les codes négatifs, comme -1073741510 à la fermeture de la fenêtre, que
    « if errorlevel 1 » laisserait passer) et, s'il n'est pas nul, l'étape et son code sont notés au journal."""
    lignes = _lignes()
    commandes = [i for i, l in enumerate(lignes) if l.startswith('"..\\.venv')]
    etiquettes = []
    for i in commandes:
        suivante = lignes[i + 1]
        assert suivante.startswith('if %errorlevel% neq 0 call :echec "') and suivante.endswith('" %errorlevel%'), suivante
        etiquette = suivante.split('"')[1]
        script = lignes[i].split(" -u ", 1)[1].split()[0].split("\\")[-1]
        assert etiquette.startswith(script), (etiquette, script)
        etiquettes.append(etiquette)
    # alertes.py --candidats et --admin distinguées, de même rejeu.py et rejeu.py --rapport
    assert len(etiquettes) == 10 and len(set(etiquettes)) == 10
    # Le sous-programme compte l'échec et écrit l'étape et son code (la sortie va au journal en mode auto)
    debut = lignes.index(":echec")
    corps = [l.strip() for l in lignes[debut:] if _active(l)]
    assert "set /a ECHECS+=1" in corps
    assert any(l.startswith("echo") and "%~1" in l and "code %~2" in l for l in corps)
    assert corps[-1] == "exit /b 0"
    # Le sous-programme n'est jamais atteint en fin de veille sans appel : une sortie le précède
    precedente = [l.strip() for l in lignes[:debut] if _active(l)][-1]
    assert precedente.startswith("exit /b")


def test_bilan_final_honnete():
    """Point 3 : la fin affichait « Veille terminee » sans réserve même après une étape en échec. Le bilan dit
    désormais combien d'étapes ont échoué et lesquelles."""
    lignes = [l.strip() for l in _lignes()]
    actives = [l for l in lignes if _active(l)]
    # Compteur remis à zéro après le bloc auto et avant la première étape
    remise = actives.index("set ECHECS=0")
    assert actives.index('set "ETAPES_EN_ECHEC="') > actives.index('if "%~1"=="auto" (')
    assert remise < next(i for i, l in enumerate(actives) if l.startswith('"..\\.venv'))
    fins = [l for l in actives if "Veille terminee" in l]
    assert len(fins) == 2 and all(l.startswith("if %ECHECS% ") for l in fins)
    assert any(l.startswith("if %ECHECS% equ 0 ") for l in fins)
    assert any(l.startswith("if %ECHECS% neq 0 ") and "%ECHECS% etape(s) en echec" in l and "%ETAPES_EN_ECHEC%" in l
               for l in fins)


def test_le_rapport_est_reecrit_apres_l_extraction_du_jour():
    """Relecture de la note du 2026-11-29, constat 2 : VEILLE.md était écrit à l'étape 2 (rejeu.py --rapport), avant
    l'extraction du jour (veille_payante.py --reel) ; un texte écarté ce lundi n'y figurait que le lundi suivant, et le
    bilan final renvoyait à un rapport qui le disait « repris au passage suivant ». Le rapport est réécrit en dernier ;
    celui de l'étape 2 reste, pour le bilan de l'administrateur qui le lit avant l'extraction."""
    lignes = _lignes()
    commandes = [l for l in lignes if l.startswith('"')]
    assert commandes[-2:] == ['"..\\.venv\\Scripts\\python.exe" -u veille_payante.py --reel',
                              '"..\\.venv\\Scripts\\python.exe" -u rejeu.py --rapport']
    assert lignes.index(commandes[-1]) < min(i for i, l in enumerate(lignes) if "Veille terminee" in l)
