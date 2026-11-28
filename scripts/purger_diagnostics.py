"""Suppression des lignes du compteur des diagnostics de plus d'un an (changement purge-compteur-diagnostics,
2026-11-28).

Pourquoi : la page Confidentialite promet de ne garder les lignes de la collection diagnostics (compteur des diagnostics
de l'accueil, changement diagnostic-public, decision D7) qu'un an. Decision de Monsieur DUCOUT du 2026-11-28 (question
56) : « Un script, lance par la veille » ; veille.cmd le lance chaque lundi avec --reel. Les regles Firestore
interdisent toute suppression depuis l'application : seul le SDK d'administration peut effacer.

Requete bornee par la date (decision D1) : Firestore ne rend, et ne facture, que les lignes a supprimer. Suppression par
lots de 400 (un lot accepte 500 ecritures au plus). Pas de sauvegarde : elle garderait les lignes au-dela de la duree
promise.

Essai a blanc par defaut (meme regle que le point 21 de la troisieme passe du plan niveau A) : sans option, le script
annonce le nombre de lignes de plus d'un an et n'efface rien ; --reel efface. --dry-run reste accepte et l'emporte.

Usage :
  python scripts/purger_diagnostics.py [--reel] [--dry-run] [--projet demo-aap]   (--projet demo-aap = emulateur, avec
  FIRESTORE_EMULATOR_HOST=127.0.0.1:8080)
"""
from __future__ import annotations

import argparse
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

RACINE = Path(__file__).resolve().parent.parent
CLE = RACINE / "scripts" / "serviceAccountKey.json"

JOURS_CONSERVATION = 365
TAILLE_LOT = 400


def limite(maintenant: datetime) -> datetime:
    """Date avant laquelle une ligne est supprimee (decision D2 : maintenant moins 365 jours, temps universel)."""
    return maintenant - timedelta(days=JOURS_CONSERVATION)


def purger(db: Any, maintenant: datetime, reel: bool) -> int:
    """Compte les lignes de diagnostics creees avant la limite et, avec reel, les supprime par lots ; rend leur nombre.
    select([]) : seules les references sont utiles (la lecture est facturee pareil, le transfert est plus leger)."""
    requete = db.collection("diagnostics").where("creeLe", "<", limite(maintenant)).select([])
    refs = [snap.reference for snap in requete.stream()]
    if reel:
        for debut in range(0, len(refs), TAILLE_LOT):
            lot = db.batch()
            for ref in refs[debut:debut + TAILLE_LOT]:
                lot.delete(ref)
            lot.commit()
    return len(refs)


def client_firestore(args: argparse.Namespace) -> Any:
    import firebase_admin
    from firebase_admin import credentials, firestore
    firebase_admin.initialize_app(credentials.Certificate(args.key), {"projectId": args.projet} if args.projet else None)
    return firestore.client()


def main() -> int:
    parser = argparse.ArgumentParser(description="Supprime les lignes du compteur des diagnostics de plus d'un an.")
    parser.add_argument("--reel", action="store_true", help="supprimer en base (sinon essai a blanc)")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--projet", help="identifiant de projet force (emulateur : demo-aap)")
    parser.add_argument("--key", default=str(CLE))
    args = parser.parse_args()

    reel = args.reel and not args.dry_run
    maintenant = datetime.now(timezone.utc)
    n = purger(client_firestore(args), maintenant, reel)
    borne = limite(maintenant).strftime("%Y-%m-%d %H:%M")
    if reel:
        print(f"Compteur des diagnostics : {n} ligne(s) supprimee(s), creees avant le {borne} (temps universel).")
    else:
        print(f"Compteur des diagnostics : {n} ligne(s) creee(s) avant le {borne} (temps universel).")
        print("Essai a blanc : rien n'a ete supprime (option --reel pour supprimer).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
