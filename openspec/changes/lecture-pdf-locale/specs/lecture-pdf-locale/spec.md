# lecture-pdf-locale Specification

## Purpose

Lire les PDF des sources de la veille avec le modèle local de l'ordinateur de Monsieur DUCOUT (Ollama), à zéro euro
(question 33, voie A « tout local » choisie le 2026-11-19). Exigences reprises de la section « What Changes » de
`proposal.md` et des critères « Fait quand » de `tasks.md`, sans ajout.

## ADDED Requirements

### Requirement: Questions partagées par l'API et le modèle local

Le texte des questions de contrôle et de qualification SHALL être construit dans `extractor.py` par deux fonctions
pures, partagées par l'API et le modèle local.

#### Scenario: Tests des questions partagées

- WHEN la session lance pytest
- THEN les tests des questions partagées de `extractor` passent.

### Requirement: Moteur local du contrôle et de la qualification

`verification.py` et `qualifier_fiches.py` SHALL proposer l'option `--moteur ollama` : même question, même schéma de
réponse, zéro euro, sans plafond. Haiku SHALL rester le moteur par défaut tant que la veille n'est pas basculée.

#### Scenario: Essai à blanc avec le modèle local

- WHEN la session lance l'essai à blanc du contrôle ou de la qualification avec `--moteur ollama`
- THEN le terminal annonce « Modèle local qwen3:8b (Ollama) : zéro euro, sans plafond ».

### Requirement: Mesure avant usage

Avant toute publication sur l'avis du modèle local, le contrôle et la qualification locales SHALL être comparés aux
verdicts Haiku déjà en base sur un échantillon (accord sur « est un appel », champs douteux, destinataires, type
d'appel), et le résultat SHALL être écrit.

#### Scenario: Comparaison sur un échantillon

- WHEN la session compare le contrôle et la qualification locales aux verdicts Haiku sur un échantillon de fiches
  déjà contrôlées et qualifiées par Haiku, sur une copie de travail
- THEN le résultat est écrit dans `scraping/LOCAL_CONTRE_HAIKU.md` et rien n'est écrit dans les vrais fichiers.

### Requirement: Chaîne locale de nuit

La veille SHALL collecter les PDF (`rejeu.py --pdf`) ; une tâche de nuit SHALL ensuite faire en local l'extraction,
le champ, le contrôle et la qualification, puis l'import en « à valider » et le tri automatique.

#### Scenario: Passage de la tâche de nuit

- WHEN la tâche Windows « AAP Sante - lecture locale des PDF » passe après une veille qui a collecté des PDF
- THEN les PDF sont lus par le modèle local (sortie `results/extraction_pdf_locale.json`), et les fiches obtenues
  sont importées en « à valider » puis passées au tri automatique.
