"""Contours des régions pour la carte des appels (changement OpenSpec carte-des-appels, 2026-12-07).

Lit les contours publics des régions au format GeoJSON et écrit `app/public/data/regions.geojson` : une entité par
identifiant de région de l'application (propriété `id`), en longitude et latitude, simplifiée et arrondie. La carte
Leaflet de la page /carte colore ces régions par-dessus le fond « Plan IGN » (design.md, décisions 2 et 3).

Source : dépôt public France GeoJSON (github.com/gregoiredavid/france-geojson), tracés IGN Admin Express COG 2018 et
codes INSEE ; fichiers `regions-version-simplifiee.geojson` (métropole) et `regions-avec-outre-mer.geojson`
(outre-mer). Licence des tracés IGN : Licence Ouverte (Etalab) [À VALIDER — Monsieur DUCOUT : mention à reprendre
telle quelle dans les pages légales].

    python scripts/contours_regions.py --metropole <regions-version-simplifiee.geojson> \
        --outre-mer <regions-avec-outre-mer.geojson>
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SORTIE = RACINE / "app" / "public" / "data" / "regions.geojson"

# Code INSEE de la région -> identifiant écrit par l'import (scraping/territoires.py, app/src/utils/territoires.ts)
CODES = {
    "11": "ile-de-france", "24": "centre-val-de-loire", "27": "bourgogne-franche-comte", "28": "normandie",
    "32": "hauts-de-france", "44": "grand-est", "52": "pays-de-la-loire", "53": "bretagne",
    "75": "nouvelle-aquitaine", "76": "occitanie", "84": "auvergne-rhone-alpes", "93": "provence-alpes-cote-d-azur",
    "94": "corse", "01": "guadeloupe", "02": "martinique", "03": "guyane", "04": "la-reunion", "06": "mayotte",
}
OUTRE_MER = {"guadeloupe", "martinique", "guyane", "la-reunion", "mayotte"}
TOLERANCE = 0.01  # degrés (environ un kilomètre) : invisible à l'échelle d'une région
TOLERANCE_OUTRE_MER = 0.002  # îles plus petites, gardées plus fines
SURFACE_MIN = 0.0005  # degrés carrés : îlots plus petits écartés (métropole seulement)


def simplifier(points: list[list[float]], tolerance: float) -> list[list[float]]:
    """Douglas-Peucker itératif sur une ligne ouverte."""
    if len(points) < 3:
        return points
    garder = [False] * len(points)
    garder[0] = garder[-1] = True
    pile = [(0, len(points) - 1)]
    while pile:
        a, b = pile.pop()
        (xa, ya), (xb, yb) = points[a][:2], points[b][:2]
        dx, dy = xb - xa, yb - ya
        norme = math.hypot(dx, dy) or 1e-12
        loin, indice = 0.0, -1
        for i in range(a + 1, b):
            x, y = points[i][:2]
            d = abs(dy * (x - xa) - dx * (y - ya)) / norme
            if d > loin:
                loin, indice = d, i
        if loin > tolerance:
            garder[indice] = True
            pile += [(a, indice), (indice, b)]
    return [p for p, g in zip(points, garder, strict=True) if g]


def simplifier_anneau(anneau: list[list[float]], tolerance: float) -> list[list[float]]:
    """Anneau fermé (premier point = dernier) : coupé en deux au point le plus éloigné du premier, chaque moitié
    simplifiée, puis refermé. Douglas-Peucker sur l'anneau entier comparerait au segment nul premier-dernier."""
    points = anneau[:-1] if len(anneau) > 1 and anneau[0] == anneau[-1] else anneau
    if len(points) < 4:
        return []
    x0, y0 = points[0][:2]
    loin = max(range(len(points)), key=lambda i: math.hypot(points[i][0] - x0, points[i][1] - y0))
    moitie = simplifier(points[: loin + 1], tolerance)[:-1] + simplifier(points[loin:] + [points[0]], tolerance)[:-1]
    if len(moitie) < 3:
        return []
    return [[round(x, 3), round(y, 3)] for x, y in (p[:2] for p in moitie)] + [[round(moitie[0][0], 3), round(moitie[0][1], 3)]]


def surface(anneau: list[list[float]]) -> float:
    suivants = anneau[1:] + anneau[:1]
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(anneau, suivants, strict=True))) / 2


def polygones(geometrie: dict) -> list[list[list[list[float]]]]:
    return [geometrie["coordinates"]] if geometrie["type"] == "Polygon" else geometrie["coordinates"]


def entite(ident: str, geometrie: dict) -> dict:
    tolerance = TOLERANCE_OUTRE_MER if ident in OUTRE_MER else TOLERANCE
    garde = []
    for polygone in polygones(geometrie):
        exterieur = simplifier_anneau(polygone[0], tolerance)
        if not exterieur or (ident not in OUTRE_MER and surface(exterieur) < SURFACE_MIN):
            continue
        trous = [t for t in (simplifier_anneau(a, tolerance) for a in polygone[1:]) if t]
        garde.append([exterieur, *trous])
    return {"type": "Feature", "properties": {"id": ident},
            "geometry": {"type": "MultiPolygon", "coordinates": garde}}


def lire(chemin: Path) -> dict[str, dict]:
    donnees = json.loads(chemin.read_text(encoding="utf-8"))
    return {CODES[f["properties"]["code"]]: f["geometry"] for f in donnees["features"] if f["properties"]["code"] in CODES}


def construire(metropole: dict[str, dict], outre_mer: dict[str, dict]) -> dict:
    sources = {**{i: g for i, g in metropole.items() if i not in OUTRE_MER},
               **{i: g for i, g in outre_mer.items() if i in OUTRE_MER}}
    return {
        "type": "FeatureCollection",
        "source": "IGN Admin Express COG 2018 via France GeoJSON (github.com/gregoiredavid/france-geojson), "
                  "Licence Ouverte ; simplifié par scripts/contours_regions.py",
        "features": [entite(i, sources[i]) for i in CODES.values() if i in sources],
    }


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--metropole", type=Path, required=True)
    p.add_argument("--outre-mer", type=Path, required=True)
    p.add_argument("--sortie", type=Path, default=SORTIE)
    args = p.parse_args()
    resultat = construire(lire(args.metropole), lire(args.outre_mer))
    presentes = {f["properties"]["id"] for f in resultat["features"] if f["geometry"]["coordinates"]}
    manquantes = sorted(set(CODES.values()) - presentes)
    if manquantes:
        print(f"Régions manquantes ou vides : {manquantes}")
        return 1
    args.sortie.parent.mkdir(parents=True, exist_ok=True)
    args.sortie.write_text(json.dumps(resultat, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(presentes)} régions -> {args.sortie} ({args.sortie.stat().st_size // 1024} Ko)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
