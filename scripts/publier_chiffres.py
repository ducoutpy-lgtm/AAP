"""Chiffres publics de l'application (changement financeur-vendable, jour 6, 2026-10-21).

Pourquoi : la page publique « Financeurs » doit montrer des chiffres reels (etablissements inscrits, appels suivis)
sans inventer. Les regles Firestore interdisent la lecture publique des comptes et aucune fonction serveur n'est
deployee : ce script compte avec le SDK admin et ecrit un seul document lisible par tous,
statistiquesPubliques/accueil. Appele a la fin de veille.cmd ; relancable a volonte, sans aucun appel payant.

Vitrine (changement diagnostic-public, tache 3.2, 2026-11-27) : le meme passage ecrit aussi statistiquesPubliques/vitrine
(scripts/vitrine.py), liste compacte des appels publies, valides et non clos lue par l'accueil et le diagnostic sans
compte. Pourquoi ici : la collection aap est deja lue en entier ; les champs de la vitrine s'ajoutent a la meme lecture
(select), sans lecture de plus (Firestore compte une lecture par document rendu, quels que soient les champs).

Essai a blanc par defaut (meme regle que le point 21 de la troisieme passe du plan niveau A) : sans option, le script
annonce les chiffres, le nombre d'appels de la vitrine et la taille du document, et n'ecrit rien ; --reel ecrit les deux
documents (veille.cmd le lance avec --reel). --dry-run reste accepte et l'emporte sur --reel.

Usage :
  python scripts/publier_chiffres.py [--reel] [--dry-run] [--projet demo-aap]   (--projet demo-aap = emulateur, avec
  FIRESTORE_EMULATOR_HOST=127.0.0.1:8080)
"""
from __future__ import annotations

import argparse
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import vitrine  # noqa: E402

RACINE = Path(__file__).resolve().parent.parent
CLE = RACINE / "scripts" / "serviceAccountKey.json"

# Comptes de test (troisieme passe du plan niveau A, point 23, 2026-11-27) : la page publique annonce le nombre
# d'etablissements a des financeurs, un compte de test n'en est pas un. Liste de CLAUDE.md (section Volet application
# web) ; les comptes des emulateurs (scripts/semer_emulateurs.py) finissent par @test.local.
COMPTES_TEST = {"magnus.link1973@gmail.com", "alexavs.martin@gmail.com", "test@test.com"}


def compte_de_test(email: str | None) -> bool:
    """Vrai pour un compte de test connu ou d'emulateur. Sans adresse, rien ne le prouve : le compte reste compte."""
    adresse = (email or "").strip().lower()
    return adresse in COMPTES_TEST or adresse.endswith("@test.local")


def chiffres(users: list[dict], aaps: list[dict], maintenant: datetime) -> dict:
    """Comptes a publier (fonction pure, testee) : etablissements = comptes porteurs hors comptes de test ; appels
    suivis = fiches publiees, validees et non closes (regle de la vitrine : une fiche « Proposee » ou close ne compte
    pas, relecture critique du 2026-12-01, securite 8) ; financeurs = noms canoniques distincts de ces fiches ; sources =
    sites d'origine distincts."""
    publies = [a for a in aaps if vitrine.retenue(a, maintenant.date())]
    return {
        "etablissementsInscrits": sum(1 for u in users
                                      if u.get("userType") == "porteur" and not compte_de_test(u.get("email"))),
        "appelsSuivis": len(publies),
        "financeursDistincts": len({a.get("financeurName") for a in publies if a.get("financeurName")}),
        "sourcesSuivies": len({(a.get("scrapeMetadata") or {}).get("source") for a in publies if (a.get("scrapeMetadata") or {}).get("source")}),
        "misAJourLe": maintenant.isoformat(),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Compte les etablissements et les appels, ecrit statistiquesPubliques/accueil "
                                                 "et statistiquesPubliques/vitrine.")
    parser.add_argument("--reel", action="store_true", help="ecrire en base (sinon essai a blanc)")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--projet", help="identifiant de projet force (emulateur : demo-aap)")
    parser.add_argument("--key", default=str(CLE))
    args = parser.parse_args()

    import firebase_admin
    from firebase_admin import credentials, firestore
    firebase_admin.initialize_app(credentials.Certificate(args.key), {"projectId": args.projet} if args.projet else None)
    db = firestore.client()
    # L'adresse est lue pour ecarter les comptes de test (point 23) ; le document users/{uid} la porte (AuthContext)
    users = [d.to_dict() for d in db.collection("users").select(["userType", "email"]).stream()]
    # Une seule lecture de la collection aap pour les deux documents : champs des chiffres et champs de la vitrine
    champs = sorted({"status", "financeurName", "scrapeMetadata.source", *vitrine.CHAMPS_LUS})
    aaps = [{**d.to_dict(), "id": d.id} for d in db.collection("aap").select(champs).stream()]
    maintenant = datetime.now(timezone.utc)
    c = chiffres(users, aaps, maintenant)
    v = vitrine.vitrine(aaps, maintenant)
    print(f"etablissements inscrits {c['etablissementsInscrits']}, appels suivis {c['appelsSuivis']}, "
          f"financeurs {c['financeursDistincts']}, sources {c['sourcesSuivies']}")
    print(f"vitrine : {len(v['appels'])} appel(s), {v['financeurs']} financeur(s), {vitrine.taille_octets(v)} octets "
          f"(limite de Firestore : 1 048 576 octets)")
    if args.dry_run or not args.reel:
        print("Essai a blanc : rien n'a ete ecrit (option --reel pour ecrire).")
        return 0
    db.collection("statistiquesPubliques").document("accueil").set(c)
    db.collection("statistiquesPubliques").document("vitrine").set(v)
    print("Documents statistiquesPubliques/accueil et statistiquesPubliques/vitrine ecrits.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
