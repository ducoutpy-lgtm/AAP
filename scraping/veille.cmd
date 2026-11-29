@echo off
rem Veille hebdomadaire des appels (changement rejeu-collecte-veille, 2026-10-20) : relit les pages validees des
rem rubriques confirmees, collecte le texte des liens nouveaux, marque les fiches, ecrit VEILLE.md, envoie les courriels
rem hebdomadaires (bilan a l'administrateur, appels de la semaine aux candidats) et publie les chiffres, puis lance
rem l'extraction, le controle et la qualification par le modele local, au plus 20 textes (veille_payante.py --reel,
rem changements veille-modele-local du 2026-11-21 et corrections-chaine-du-lundi du 2026-11-22 : zero euro, reportes sur
rem batterie, import en « a valider » puis tri ; l'API Haiku seulement sur demande de Monsieur DUCOUT, --moteur api),
rem et reecrit enfin VEILLE.md avec les textes en echec de cette extraction.
rem Ordre choisi par Monsieur DUCOUT le 2026-11-22 (« Ordre des etapes ») : la tache Windows coupe la veille a 4 h.
rem Constat du 2026-11-26 : la tache s'est dite arretee a 4 h (code 0x41306) mais veille.cmd et ses etapes ont continue ;
rem 40 textes depassaient 4 h, d'ou 20 textes par lundi (decision 5a du 2026-11-27, veille_payante.TEXTES_PAR_VEILLE).
rem Fermer la fenetre arrete la veille (reprise possible le jour meme, rien n'est perdu) : veille_cachee.vbs la lance
rem sans fenetre.
rem Lancement planifie (tache Windows « AAP Sante - veille hebdomadaire », lundi 8 h) : veille.cmd auto
rem   -> pas de pause finale, sortie ajoutee au journal logs\veille.log. Une page deja relue le jour meme est sautee.
rem Sans boite d'envoi dans .env (SMTP_UTILISATEUR, SMTP_MOT_DE_PASSE), les courriels sont ecrits dans logs\courriels\.
chcp 65001 >nul
rem Sortie de Python en UTF-8 pour toute la chaîne (journal homogène, devis lisibles ; 2026-11-16)
set PYTHONUTF8=1
cd /d "%~dp0"
rem Poste neuf (troisieme passe du plan niveau A, point 2, 2026-11-27) : sans dossier logs, la redirection vers
rem logs\veille.log echoue et la veille automatique ne demarre pas du tout
if not exist "logs\" mkdir "logs"
if "%~1"=="auto" (
  echo ==== Veille automatique du %date% %time% ====>> "logs\veille.log"
  call "%~f0" sanspause >> "logs\veille.log" 2>&1
  exit /b
)
rem Bilan honnete (troisieme passe du plan niveau A, point 3, 2026-11-27) : la fin disait « terminee » meme apres une
rem etape en echec. Apres chaque etape Python, un code non nul est note au journal par :echec (fin du fichier) ; l'etape
rem suivante est lancee quand meme, comme dans la chaine des PDF (lot 2.4 du 2026-11-24), et le bilan compte les echecs.
rem « neq 0 » couvre aussi les codes negatifs (fenetre fermee : -1073741510), que « if errorlevel 1 » laisserait passer.
set ECHECS=0
set "ETAPES_EN_ECHEC="
rem Ordre (plan niveau A, lot 2.1, 2026-11-24) : le courriel des candidats part en premier, sur les fiches publiees depuis
rem le dernier envoi (la veille precedente) ; le 23/11, la relecture et la collecte ont dure plus de deux heures et l'arret
rem du poste a 10 h 13 a coupe la veille avant les courriels. Le bilan de l'administrateur suit la collecte, puis le modele
rem local, borne, en dernier (la tache Windows coupe la veille a 4 h). Python en -u : le journal est ecrit au fil de l'eau.
echo [%time%] Courriel des candidats (appels publies depuis le dernier envoi) :
"..\.venv\Scripts\python.exe" -u alertes.py --candidats
if %errorlevel% neq 0 call :echec "alertes.py --candidats" %errorlevel%
echo.
echo [%time%] Relecture des pages validees (une page a la fois, deux secondes de pause). Zero euro.
"..\.venv\Scripts\python.exe" -u rejeu.py --relire --collecter --pdf --marquer --rapport
if %errorlevel% neq 0 call :echec "rejeu.py" %errorlevel%
echo.
echo [%time%] Portail appelsprojetsrecherche.fr (export CSV, sans navigateur ni modele) :
"..\.venv\Scripts\python.exe" -u portail_recherche.py
if %errorlevel% neq 0 call :echec "portail_recherche.py" %errorlevel%
echo.
echo [%time%] Portail europeen Funding ^& Tenders (interface publique, appels de sante, sans navigateur ni modele) :
"..\.venv\Scripts\python.exe" -u funding_tenders.py
if %errorlevel% neq 0 call :echec "funding_tenders.py" %errorlevel%
echo.
echo [%time%] Bilan de l'administrateur :
"..\.venv\Scripts\python.exe" -u alertes.py --admin
if %errorlevel% neq 0 call :echec "alertes.py --admin" %errorlevel%
echo.
echo [%time%] Chiffres publics de la page Financeurs et vitrine de l'accueil (statistiquesPubliques/accueil et vitrine) :
"..\.venv\Scripts\python.exe" -u ..\scripts\publier_chiffres.py --reel
if %errorlevel% neq 0 call :echec "publier_chiffres.py" %errorlevel%
echo.
echo [%time%] Purge du compteur des diagnostics de l'accueil (lignes de plus d'un an, question 56 du 2026-11-28) :
"..\.venv\Scripts\python.exe" -u ..\scripts\purger_diagnostics.py --reel
if %errorlevel% neq 0 call :echec "purger_diagnostics.py" %errorlevel%
echo.
echo [%time%] Recopie du journal des couts externes vers l'administration (collection coutsIa) :
"..\.venv\Scripts\python.exe" -u ..\scripts\publier_couts.py
if %errorlevel% neq 0 call :echec "publier_couts.py" %errorlevel%
echo.
echo [%time%] Modele local, au plus 20 textes (extraction, controle, qualification, import en « a valider », tri ; zero euro, reporte sur batterie) :
rem Demarre le serveur Ollama s'il ne tourne pas (la commande list le lance), comme la chaine des PDF
"%LOCALAPPDATA%\Programs\Ollama\ollama.exe" list >nul 2>&1
"..\.venv\Scripts\python.exe" -u veille_payante.py --reel
if %errorlevel% neq 0 call :echec "veille_payante.py --reel" %errorlevel%
echo.
rem Relecture de la note du 2026-11-29, constat 2 : le rapport de l'etape de relecture est ecrit avant l'extraction ; un
rem texte ecarte ce lundi n'y figurait que le lundi suivant. VEILLE.md est reecrit ici (fichiers seulement, zero euro).
echo [%time%] Rapport VEILLE.md mis a jour avec les textes en echec a l'extraction du jour :
"..\.venv\Scripts\python.exe" -u rejeu.py --rapport
if %errorlevel% neq 0 call :echec "rejeu.py --rapport" %errorlevel%
echo.
if %ECHECS% equ 0 echo Veille terminee le %date% %time%, aucune etape en echec. Rapport : VEILLE.md.
if %ECHECS% neq 0 echo Veille terminee le %date% %time% avec %ECHECS% etape(s) en echec :%ETAPES_EN_ECHEC%. Rapport : VEILLE.md.
if "%~1"=="" pause
exit /b

rem Note une etape en echec : premier argument = nom de l'etape, second = son code de retour (ecrits au journal en auto)
:echec
set /a ECHECS+=1
set "ETAPES_EN_ECHEC=%ETAPES_EN_ECHEC% %~1 (code %~2)"
echo [%time%] ECHEC de l'etape %~1 : code %~2. La veille continue.
exit /b 0
