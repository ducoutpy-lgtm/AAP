"""Traces d'essai des comptes crees avant la correction C2 (relecture adverse du 2026-11-28).

Pourquoi : depuis la correction C2 (2026-11-27), la regle de creation du document users exige la trace essais/{uid} et
une fin d'essai egale a sa date plus 14 jours (services/essaiService.ts). Un compte cree avant n'a pas de trace : il
pouvait effacer son document users puis le recreer avec une trace neuve, pour 14 jours de plus. Ce script pose, pour
chaque compte sans trace, une trace datee de la creation du compte (createdAt), a defaut de sa fin d'essai moins 14 jours,
a defaut du moment du passage. Une trace existante n'est jamais reecrite (create() refuse un document existant).

A lancer une fois sur le vrai projet, sur accord de Monsieur DUCOUT, avant la mise en ligne des regles de C2 ; relancable
sans effet (les comptes deja traces sont sautes). Essai a blanc par defaut ; --reel ecrit et garde la liste des traces
posees (identifiant et date, rien d'autre) dans scripts/sauvegardes/.

Usage :
  python scripts/poser_traces_essai.py [--reel] [--dry-run] [--projet demo-aap]   (--projet demo-aap = emulateur, avec
  FIRESTORE_EMULATOR_HOST=127.0.0.1:8080)
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

RACINE = Path(__file__).resolve().parent.parent
CLE = RACINE / "scripts" / "serviceAccountKey.json"
SAUVEGARDES = RACINE / "scripts" / "sauvegardes"
JOURS_ESSAI = 14


def debut_de_la_trace(user: dict, maintenant: datetime) -> datetime:
    """Date de la trace d'un compte : sa creation, a defaut sa fin d'essai moins 14 jours, a defaut maintenant (fonction
    pure). Le SDK d'administration rend les dates Firestore en datetime ; toute autre valeur est ignoree."""
    if isinstance(user.get("createdAt"), datetime):
        return user["createdAt"]
    if isinstance(user.get("trialEndsAt"), datetime):
        return user["trialEndsAt"] - timedelta(days=JOURS_ESSAI)
    return maintenant


def poser(db: Any, maintenant: datetime, reel: bool, deja_la: tuple = ()) -> dict:
    """Pose (reel) ou liste les traces des comptes qui n'en ont pas ; rend {uid: date} des traces posees ou a poser.
    deja_la : exceptions de create() pour une trace apparue entre la lecture et l'ecriture (AlreadyExists)."""
    essais = db.collection("essais")
    a_poser: dict = {}
    for snap in db.collection("users").stream():
        if essais.document(snap.id).get().exists:
            continue
        debut = debut_de_la_trace(snap.to_dict() or {}, maintenant)
        if reel:
            try:
                essais.document(snap.id).create({"debut": debut})
            except deja_la:
                continue
        a_poser[snap.id] = debut
    return a_poser


def client_firestore(args: argparse.Namespace) -> Any:
    import firebase_admin
    from firebase_admin import credentials, firestore
    firebase_admin.initialize_app(credentials.Certificate(args.key), {"projectId": args.projet} if args.projet else None)
    return firestore.client()


def main() -> int:
    parser = argparse.ArgumentParser(description="Pose la trace essais/{uid} des comptes crees avant la correction C2.")
    parser.add_argument("--reel", action="store_true", help="ecrire en base (sinon essai a blanc)")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--projet", help="identifiant de projet force (emulateur : demo-aap)")
    parser.add_argument("--key", default=str(CLE))
    args = parser.parse_args()

    reel = args.reel and not args.dry_run
    maintenant = datetime.now(timezone.utc)
    deja_la: tuple = ()
    if reel:
        from google.api_core.exceptions import AlreadyExists
        deja_la = (AlreadyExists,)
    poses = poser(client_firestore(args), maintenant, reel, deja_la)
    if not reel:
        print(f"{len(poses)} compte(s) sans trace d'essai : {', '.join(sorted(poses)) or 'aucun'}.")
        print("Essai a blanc : rien n'a ete ecrit (option --reel pour ecrire).")
        return 0
    if poses:
        SAUVEGARDES.mkdir(parents=True, exist_ok=True)
        fichier = SAUVEGARDES / f"traces_essai_{maintenant:%Y-%m-%d_%H%M}.json"
        fichier.write_text(json.dumps({uid: d.isoformat() for uid, d in sorted(poses.items())}, indent=2), encoding="utf-8")
        print(f"Liste des traces posees : {fichier}")
    print(f"{len(poses)} trace(s) posee(s).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
