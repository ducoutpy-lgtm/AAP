"""Coûts des moteurs payants : estimation avant tout appel, cumul lu dans le journal des coûts, plafond de dépense.

Extrait d'echantillon.py le 2026-11-29 (troisième passe du niveau A, point 15), sans changement de
comportement : echantillon.py importe et réexporte ces noms, toujours lisibles par echantillon.<nom>.
"""
from __future__ import annotations

import json
from pathlib import Path

# Tarifs USD par million de tokens, copiés de extractor.py (Sonnet 4.x) : à revérifier à chaque facturation.
PRIX_ENTREE, PRIX_SORTIE = 3.0, 15.0
TOKENS_SORTIE_PAR_FICHE = 1662  # moyenne constatée sur 363 extractions (logs/extraction_costs.jsonl)
EURO_PAR_DOLLAR = 0.95  # taux arrondi [A VALIDER - Monsieur DUCOUT]
# Moteur api : journal des coûts réels (écrit par extractor.py) et plafond de dépense par défaut (réponse Q3, 5 euros).
# Même chemin absolu qu'echantillon.ICI / "logs" : le dossier scraping/, quel que soit le dossier de lancement.
JOURNAL_COUTS = Path(__file__).resolve().parent / "logs" / "extraction_costs.jsonl"
PLAFOND_EUROS = 5.0


def estimer_cout(caracteres: int, nb_fiches: int) -> dict:
    """Coût estimé en euros ; 4 caractères par token d'entrée, sortie moyenne constatée."""
    tokens_entree = caracteres / 4
    tokens_sortie = nb_fiches * TOKENS_SORTIE_PAR_FICHE
    usd = tokens_entree / 1e6 * PRIX_ENTREE + tokens_sortie / 1e6 * PRIX_SORTIE
    return {"tokens_entree": round(tokens_entree), "tokens_sortie": tokens_sortie, "euros": round(usd * EURO_PAR_DOLLAR, 2)}


def cout_cumule(modele: str, journal: Path = JOURNAL_COUTS) -> float:
    """Euros déjà dépensés avec ce modèle d'après le journal des coûts, toutes exécutions confondues."""
    if not journal.exists():
        return 0.0
    total = 0.0
    for ligne in journal.read_text(encoding="utf-8").splitlines():
        if ligne.strip():
            d = json.loads(ligne)
            if d.get("model") == modele:
                total += float(d.get("cost_eur_approx") or 0)
    return total


def estimation_appel_euros(caracteres: int, tarifs: dict, euro_par_dollar: float = 0.92) -> float:
    """Coût estimé des trois appels d'un texte (question fermée, extraction, question du champ depuis la consigne 4)
    aux tarifs donnés (USD par million).

    Hypothèses prudentes : 4 caractères par token et 30 % de tokens en plus (découpage plus fin des modèles récents) ;
    sortie moyenne constatée par fiche, plus 200 tokens pour chacune des deux questions fermées.
    """
    tokens_entree = caracteres / 4 * 1.3
    usd = 3 * tokens_entree / 1e6 * tarifs["entree"] + (TOKENS_SORTIE_PAR_FICHE + 400) / 1e6 * tarifs["sortie"]
    return usd * euro_par_dollar


def plafond_atteint(cumul: float, estimation: float, plafond: float) -> bool:
    """Vrai si l'appel suivant ferait dépasser le plafond : on s'arrête avant, jamais après."""
    return cumul + estimation > plafond
