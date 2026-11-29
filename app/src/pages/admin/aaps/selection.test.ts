// Tests des bascules et de la sélection de la page de contrôle des appels (point 15, tâche 4.2, 2026-11-29).
import { describe, expect, it } from 'vitest';
import { basculerDans, basculerDansEnsemble, garderAffichees } from './selection';

describe('basculerDans : case d’une liste', () => {
  it('ajoute une valeur absente à la fin et retire une valeur présente', () => {
    expect(basculerDans(['ehpad'], 'ssiad')).toEqual(['ehpad', 'ssiad']);
    expect(basculerDans(['ehpad', 'ssiad'], 'ehpad')).toEqual(['ssiad']);
  });

  it('ne modifie pas la liste reçue', () => {
    const liste = ['ehpad'];
    basculerDans(liste, 'ssiad');
    expect(liste).toEqual(['ehpad']);
  });
});

describe('basculerDansEnsemble : fiche cochée ou décochée', () => {
  it('ajoute ou retire l’identifiant dans un nouvel ensemble, sans modifier l’ensemble reçu', () => {
    const depart = new Set(['a']);
    expect([...basculerDansEnsemble(depart, 'b')]).toEqual(['a', 'b']);
    expect([...basculerDansEnsemble(depart, 'a')]).toEqual([]);
    expect([...depart]).toEqual(['a']);
  });
});

describe('garderAffichees : sélection limitée aux fiches affichées', () => {
  it('retire les fiches qui ne sont plus affichées', () => {
    expect([...garderAffichees(new Set(['a', 'b', 'c']), [{ id: 'c' }, { id: 'a' }])]).toEqual(['a', 'c']);
  });

  it('rend toujours un nouvel ensemble, même sans changement', () => {
    const selection = new Set(['a']);
    const gardee = garderAffichees(selection, [{ id: 'a' }]);
    expect(gardee).not.toBe(selection);
    expect([...gardee]).toEqual(['a']);
  });
});
