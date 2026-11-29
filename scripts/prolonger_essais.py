"""Prolongation des essais deja termines (decision de Monsieur DUCOUT du 2026-11-29, « Oui, et prolonger les 3 »).

Pourquoi : la mise en ligne impose l'essai de 14 jours (point 8 de la troisieme passe, decision « L'imposer maintenant »
du 2026-11-27). Un compte dont l'essai est deja termine ne peut plus candidater, publier ni ecrire de message, et Stripe
n'est pas branche : il ne peut pas s'abonner. Ce script repousse la fin d'essai de ces comptes (hors administrateurs, qui
sont exemptes) a maintenant plus N jours (30 par defaut). Seul le champ trialEndsAt change.

Essai a blanc par defaut ; --reel ecrit, apres avoir garde les anciennes fins d'essai (identifiant et date, rien
d'autre) dans scripts/sauvegardes/prolongation_essais_<date>.json.

Usage :
  python scripts/prolonger_essais.py [--reel] [--dry-run] [--jours 30] [--projet demo-aap]
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable

RACINE = Path(__file__).resolve().parent.parent
CLE = RACINE / "scripts" / "serviceAccountKey.json"
SAUVEGARDES = RACINE / "scripts" / "sauvegardes"


def a_prolonger(comptes: Iterable[tuple[str, dict]], maintenant: datetime) -> dict:
    """Comptes en essai dont la fin est passee, hors administrateurs (fonction pure) : {uid: ancienne fin}."""
    retenus = {}
    for uid, u in comptes:
        fin = u.get("trialEndsAt")
        if u.get("userType") != "admin" and u.get("subscriptionStatus") == "trial" and isinstance(fin, datetime) \
                and fin <= maintenant:
            retenus[uid] = fin
    return retenus


def prolonger(db: Any, maintenant: datetime, jours: int, reel: bool) -> dict:
    """Repousse (reel) la fin d'essai des comptes retenus a maintenant + jours ; rend {uid: ancienne fin}."""
    col = db.collection("users")
    retenus = a_prolonger(((s.id, s.to_dict() or {}) for s in col.stream()), maintenant)
    if reel:
        for uid in retenus:
            col.document(uid).update({"trialEndsAt": maintenant + timedelta(days=jours)})
    return retenus


def client_firestore(args: argparse.Namespace) -> Any:
    import firebase_admin
    from firebase_admin import credentials, firestore
    firebase_admin.initialize_app(credentials.Certificate(args.key), {"projectId": args.projet} if args.projet else None)
    return firestore.client()


def main() -> int:
    parser = argparse.ArgumentParser(description="Prolonge l'essai des comptes dont l'essai est termine.")
    parser.add_argument("--reel", action="store_true", help="ecrire en base (sinon essai a blanc)")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--jours", type=int, default=30)
    parser.add_argument("--projet", help="identifiant de projet force (emulateur : demo-aap)")
    parser.add_argument("--key", default=str(CLE))
    args = parser.parse_args()

    reel = args.reel and not args.dry_run
    maintenant = datetime.now(timezone.utc)
    db = client_firestore(args)
    if not reel:
        retenus = prolonger(db, maintenant, args.jours, reel=False)
        print(f"{len(retenus)} compte(s) a l'essai termine, a prolonger de {args.jours} jours.")
        print("Essai a blanc : rien n'a ete ecrit (option --reel pour ecrire).")
        return 0
    # Sauvegarde des anciennes fins avant toute ecriture
    retenus = a_prolonger(((s.id, s.to_dict() or {}) for s in db.collection("users").stream()), maintenant)
    SAUVEGARDES.mkdir(parents=True, exist_ok=True)
    fichier = SAUVEGARDES / f"prolongation_essais_{maintenant:%Y-%m-%d_%H%M}.json"
    fichier.write_text(json.dumps({uid: fin.isoformat() for uid, fin in sorted(retenus.items())}, indent=2),
                       encoding="utf-8")
    print(f"Sauvegarde des anciennes fins d'essai : {fichier}")
    prolonges = prolonger(db, maintenant, args.jours, reel=True)
    print(f"{len(prolonges)} essai(s) prolonge(s) jusqu'au {(maintenant + timedelta(days=args.jours)):%Y-%m-%d}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
