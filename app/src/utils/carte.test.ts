// Comptage des appels de la vitrine par région (changement OpenSpec carte-des-appels, tâche 2.1)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  classeDe,
  compterParRegion,
  financeursDe,
  OPTIONS_CARTE,
  OPTIONS_FOND_IGN,
  REGIONS_CARTE,
  VUES,
} from './carte';
import type { AppelVitrine } from './diagnostic';

const appel = (id: string, territoires: string[], cloture: string | null, financeur = 'ARS'): AppelVitrine => ({
  id,
  titre: `Appel ${id}`,
  financeur,
  cloture,
  montantMax: null,
  territoires,
  destinataires: [],
  objets: [],
  types: [],
  champ: 'sante',
});

describe('compterParRegion', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-07T10:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('un appel de deux régions compte dans chacune ; un appel national dans aucune', () => {
    const c = compterParRegion([
      appel('a', ['bretagne', 'normandie'], '2027-01-10'),
      appel('b', ['france'], '2027-02-01'),
    ]);
    expect(c.regions.bretagne.map((a) => a.id)).toEqual(['a']);
    expect(c.regions.normandie.map((a) => a.id)).toEqual(['a']);
    expect(c.nationaux.map((a) => a.id)).toEqual(['b']);
    expect(
      Object.values(c.regions)
        .flat()
        .some((a) => a.id === 'b'),
    ).toBe(false);
  });

  it('toutes les régions existent, une région sans appel a une liste vide', () => {
    const c = compterParRegion([]);
    expect(Object.keys(c.regions).sort()).toEqual([...REGIONS_CARTE].sort());
    expect(REGIONS_CARTE).toHaveLength(18);
    expect(c.regions.mayotte).toEqual([]);
  });

  it('tri par clôture la plus proche, appels sans date en dernier', () => {
    const c = compterParRegion([
      appel('tard', ['bretagne'], '2027-03-01'),
      appel('sans', ['bretagne'], null),
      appel('tot', ['bretagne'], '2026-12-20'),
    ]);
    expect(c.regions.bretagne.map((a) => a.id)).toEqual(['tot', 'tard', 'sans']);
  });

  it('un appel clos depuis la publication de la vitrine est écarté ; ouvert tout son dernier jour', () => {
    const c = compterParRegion([appel('clos', ['bretagne'], '2026-12-06'), appel('jour', ['bretagne'], '2026-12-07')]);
    expect(c.regions.bretagne.map((a) => a.id)).toEqual(['jour']);
  });

  it('sans territoire connu : compté à part, sur aucune région', () => {
    const c = compterParRegion([appel('x', [], '2027-01-10'), appel('y', ['inconnu'], null)]);
    expect(c.sansTerritoire).toBe(2);
    expect(Object.values(c.regions).flat()).toEqual([]);
  });
});

describe('financeursDe et classeDe', () => {
  it('financeurs d’une région avec leur nombre d’appels, du plus fréquent au moins fréquent', () => {
    const f = financeursDe([appel('1', [], null, 'ARS'), appel('2', [], null, 'CNSA'), appel('3', [], null, 'ARS')]);
    expect(f).toEqual([
      { nom: 'ARS', nombre: 2 },
      { nom: 'CNSA', nombre: 1 },
    ]);
  });

  it('cinq classes de nombres : 0, 1 à 4, 5 à 14, 15 à 29, 30 et plus', () => {
    expect([0, 1, 4, 5, 14, 15, 29, 30, 120].map(classeDe)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
});

// Tâche 1.1 : le fichier des contours (scripts/contours_regions.py) couvre les 18 régions et reste léger
describe('contours des régions', () => {
  it('public/data/regions.geojson : une entité non vide par région de la carte, moins de 150 Ko', () => {
    // Lecture brute par Vite, comme titres.test.ts lit App.tsx
    const fichiers = import.meta.glob('../../public/data/regions.geojson', {
      query: '?raw',
      import: 'default',
      eager: true,
    }) as Record<string, string>;
    const texte = Object.values(fichiers)[0];
    expect(texte.length).toBeLessThan(150 * 1024);
    const donnees = JSON.parse(texte) as {
      features: { properties: { id: string }; geometry: { coordinates: unknown[] } }[];
    };
    const ids = donnees.features.filter((f) => f.geometry.coordinates.length > 0).map((f) => f.properties.id);
    expect([...ids].sort()).toEqual([...REGIONS_CARTE].sort());
  });
});

// Rectangle blanc autour de la France (capture de Monsieur DUCOUT, 2026-12-07) : la couche « Plan IGN v2 » n'est
// définie par l'IGN qu'à partir du zoom 6 (GetCapabilities de data.geopf.fr) ; en dessous, ses images sont blanches
// hors de la France. Leaflet doit donc demander des images de zoom 6 au moins et les réduire lui-même.
describe('fond de carte IGN', () => {
  it('images demandées à partir du zoom 6, carte bornée au zoom 5 au plus loin', () => {
    expect(OPTIONS_FOND_IGN.minNativeZoom).toBe(6);
    expect(OPTIONS_CARTE.minZoom).toBe(5);
    expect(VUES.every((v) => v.zoom >= OPTIONS_CARTE.minZoom)).toBe(true);
  });
});
