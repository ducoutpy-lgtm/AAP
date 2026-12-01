"""Vitrine publique des appels ouverts (changement diagnostic-public, tâches 3.1 et 3.2, 2026-11-27).

Pourquoi : l'accueil et le diagnostic sans compte doivent montrer des chiffres vrais (nombre d'appels ouverts pour une
structure, trois appels nommés) sans qu'un visiteur lise la collection aap : la recherche et les fiches restent
réservées aux comptes, et le quota gratuit de 50 000 lectures par jour a été épuisé le 2026-11-26. Le navigateur lit
donc un seul document, statistiquesPubliques/vitrine, écrit chaque lundi par scripts/publier_chiffres.py à partir de
la lecture des fiches qu'il fait déjà (décision D2 de design.md : aucune lecture de plus).

Contrat partagé avec l'accueil (app/) :
  { publieLe: date ISO 8601, financeurs: nombre de financeurs distincts,
    appels: [ { id, titre, financeur, cloture: "AAAA-MM-JJ" ou None, montantMax: nombre ou None,
                territoires: [codes de région ou "france"], destinataires: [codes], objets: [codes],
                types: [catégories citées, structureTypeEligible], champ: "sante" | "medico-social" | "incertain" | "" } ] }
Seuls les appels publiés, validés (validation.statut == "validee") et non clos y figurent : ni « Proposée », ni
« à corriger », ni rejeté, ni archivé. Aucune donnée personnelle (ni contact, ni description, ni bloc de validation).
Fonction pure, testée par scripts/tests/test_vitrine.py.
"""
from __future__ import annotations

import json
import sys
from datetime import date, datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scraping"))
# Lecture des dates Firestore et décompte en jours du calendrier (décision 38 du 2026-11-24) : les mêmes que le courriel
# du lundi, pour qu'un appel soit clos le même jour partout
from alertes import _date, jours_avant_cloture  # noqa: E402

# Champs de lecture à demander à Firestore (select) pour construire la vitrine
CHAMPS_LUS = ["status", "validation.statut", "title", "financeurName", "deadline", "budgetMax", "territoriesEligible",
              "structureTypeEligible", "qualification.destinataires", "qualification.objets", "scrapeMetadata.champ"]
# Valeurs du champ connues de l'accueil ; « hors-champ » (verdict du modèle qu'un humain a passé outre en validant la
# fiche dans /admin/aaps) et toute autre valeur deviennent « champ inconnu »
CHAMPS_CONNUS = {"sante", "medico-social", "incertain"}


def _appel(fiche: dict) -> dict:
    """Forme compacte d'une fiche : les seuls champs du contrat, pour un document léger et sans donnée personnelle."""
    cloture = _date(fiche.get("deadline"))
    montant = fiche.get("budgetMax")
    qualification = fiche.get("qualification") or {}
    champ = (fiche.get("scrapeMetadata") or {}).get("champ") or ""
    return {
        "id": fiche.get("id", ""),
        "titre": fiche.get("title") or "",
        "financeur": fiche.get("financeurName") or "",
        # La clôture est enregistrée à minuit UTC et désigne un jour du calendrier (décision 38)
        "cloture": cloture.astimezone(timezone.utc).date().isoformat() if cloture else None,
        "montantMax": montant if isinstance(montant, (int, float)) and montant > 0 else None,
        # « non-precise » n'est pas un territoire : evaluerAppel (app/src/utils/recommandations.ts) l'écarte aussi
        "territoires": [t for t in fiche.get("territoriesEligible") or [] if t and t != "non-precise"],
        "destinataires": list(qualification.get("destinataires") or []),
        "objets": list(qualification.get("objets") or []),
        "types": list(fiche.get("structureTypeEligible") or []),
        "champ": champ if champ in CHAMPS_CONNUS else "",
    }


def retenue(fiche: dict, aujourdhui: date) -> bool:
    """Fiche publiée, validée, et dont la clôture n'est pas passée (ouverte tout son dernier jour, gardée sans date).
    Règle commune à la vitrine et aux chiffres publics (relecture critique du 2026-12-01, securite 8)."""
    if fiche.get("status") != "published" or (fiche.get("validation") or {}).get("statut") != "validee":
        return False
    cloture = _date(fiche.get("deadline"))
    return not (cloture and jours_avant_cloture(cloture, aujourdhui) < 0)


def vitrine(aaps: list[dict], maintenant: datetime) -> dict:
    """Document statistiquesPubliques/vitrine d'après les fiches lues (chacune avec son identifiant sous « id »).

    Retenue : fiche publiée, validée, et dont la clôture n'est pas passée (ouverte tout son dernier jour, gardée sans
    date). Financeurs : noms distincts des seuls appels retenus."""
    aujourdhui = maintenant.date()
    retenues = [_appel(fiche) for fiche in aaps if retenue(fiche, aujourdhui)]
    return {
        "publieLe": maintenant.isoformat(),
        "financeurs": len({a["financeur"] for a in retenues if a["financeur"]}),
        "appels": retenues,
    }


def taille_octets(document: dict) -> int:
    """Taille du document en octets, texte JSON compact encodé en UTF-8. Estimation : Firestore compte un peu
    différemment (chaque chaîne + 1 octet, chaque nombre 8 octets, sans guillemets ni virgules), du même ordre ; sa
    limite est de 1 Mio (1 048 576 octets) par document."""
    return len(json.dumps(document, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
