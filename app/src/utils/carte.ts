// Carte des appels ouverts par région (changement OpenSpec carte-des-appels, 2026-12-07) : comptage à partir de la
// vitrine publique, déjà lue par l'accueil (une seule lecture de la base par visite). Fonctions pures.
import type { AppelVitrine } from './diagnostic';
import { getDaysUntilDeadline } from './deadline';
import { LIBELLES_TERRITOIRES } from './territoires';

// Les 18 régions de l'application, outre-mer compris : identifiants écrits par l'import (« france » et « non précisé »
// ne sont pas des régions de la carte)
export const REGIONS_CARTE: string[] = Object.keys(LIBELLES_TERRITOIRES).filter(
  (id) => id !== 'france' && id !== 'non-precise',
);

export interface ComptageCarte {
  regions: Record<string, AppelVitrine[]>;
  nationaux: AppelVitrine[];
  sansTerritoire: number;
}

// Ouvert : sans date, ou clôture aujourd'hui ou plus tard (en jours du calendrier, comme la recherche). La vitrine ne
// contient que des appels ouverts le jour de sa publication ; ceux clos depuis sont écartés ici.
const jours = (a: AppelVitrine) => getDaysUntilDeadline(a.cloture ? new Date(`${a.cloture}T00:00:00Z`) : null);
const ouvert = (a: AppelVitrine) => {
  const j = jours(a);
  return j === null || j >= 0;
};
const parCloture = (a: AppelVitrine, b: AppelVitrine) =>
  (jours(a) ?? Number.MAX_SAFE_INTEGER) - (jours(b) ?? Number.MAX_SAFE_INTEGER);

export function compterParRegion(appels: AppelVitrine[]): ComptageCarte {
  const regions: Record<string, AppelVitrine[]> = Object.fromEntries(REGIONS_CARTE.map((r) => [r, []]));
  const nationaux: AppelVitrine[] = [];
  let sansTerritoire = 0;
  for (const a of appels.filter(ouvert)) {
    const lesSiennes = a.territoires.filter((t) => t in regions);
    lesSiennes.forEach((r) => regions[r].push(a));
    if (a.territoires.includes('france')) nationaux.push(a);
    else if (lesSiennes.length === 0) sansTerritoire += 1;
  }
  Object.values(regions).forEach((liste) => liste.sort(parCloture));
  nationaux.sort(parCloture);
  return { regions, nationaux, sansTerritoire };
}

export function financeursDe(appels: AppelVitrine[]): { nom: string; nombre: number }[] {
  const compte = new Map<string, number>();
  appels.forEach((a) => compte.set(a.financeur, (compte.get(a.financeur) ?? 0) + 1));
  return [...compte]
    .map(([nom, nombre]) => ({ nom, nombre }))
    .sort((a, b) => b.nombre - a.nombre || a.nom.localeCompare(b.nom, 'fr'));
}

// Cinq classes fixes (design.md, décision 5) : lisibles d'une semaine à l'autre
export const BORNES_CLASSES = [0, 1, 5, 15, 30];
export const classeDe = (n: number): number => BORNES_CLASSES.filter((b) => n >= b).length - 1;

// Carte Leaflet (components/carte/CarteLeaflet.tsx) : constantes gardées ici pour que le fichier du composant
// n'exporte que lui
// Une teinte par classe (0, 1 à 4, 5 à 14, 15 à 29, 30 et plus), du plus clair au plus foncé : palette « primary »
export const TEINTES = ['#eff6ff', '#bfdbfe', '#60a5fa', '#2563eb', '#1e3a8a'];

// Vues proposées par les boutons : métropole puis outre-mer, [latitude, longitude] et niveau de zoom
export const VUES: { id: string; libelle: string; centre: [number, number]; zoom: number }[] = [
  { id: 'metropole', libelle: 'Métropole', centre: [46.6, 2.4], zoom: 5 },
  { id: 'guadeloupe', libelle: 'Guadeloupe', centre: [16.2, -61.55], zoom: 9 },
  { id: 'martinique', libelle: 'Martinique', centre: [14.65, -61.0], zoom: 10 },
  { id: 'guyane', libelle: 'Guyane', centre: [4.0, -53.1], zoom: 7 },
  { id: 'la-reunion', libelle: 'La Réunion', centre: [-21.12, 55.53], zoom: 9 },
  { id: 'mayotte', libelle: 'Mayotte', centre: [-12.82, 45.15], zoom: 10 },
];

export const libelleNombre = (n: number) => `${n} appel${n > 1 ? 's' : ''} ouvert${n > 1 ? 's' : ''}`;

// Niveaux de zoom (correction du 2026-12-07, rectangle blanc autour de la France) : la couche « Plan IGN v2 » n'existe
// qu'à partir du zoom 6 (GetCapabilities de data.geopf.fr) ; en dessous, l'IGN renvoie des images blanches hors de la
// France. Leaflet demande donc des images de zoom 6 au moins (minNativeZoom) et les réduit lui-même pour la vue
// d'ensemble ; la carte ne descend pas sous le zoom 5, au-delà duquel les images à charger seraient trop nombreuses.
export const OPTIONS_CARTE = { minZoom: 5, maxZoom: 12 };
export const OPTIONS_FOND_IGN = { minNativeZoom: 6, maxZoom: 12 };
