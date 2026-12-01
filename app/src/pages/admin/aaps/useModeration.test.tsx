// Actions de modération de /admin/aaps (relecture finale du 2026-12-01, securite 4) : une fiche importée supprimée était
// recréée en entier par l'import du lundi (le document n'existant plus), puis publiée par le tri si le contrôle ne
// relevait aucun doute. « Supprimer » la rejette et l'archive à la place : l'import garde le statut et le verdict d'un
// document existant. Un appel saisi par un financeur reste supprimé pour de bon. Firestore est remplacé par une doublure.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const ecritures = vi.hoisted(() => ({ updateDoc: vi.fn(), deleteDoc: vi.fn() }));
vi.mock('../../../config/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...chemin: string[]) => chemin.join('/'),
  updateDoc: ecritures.updateDoc,
  deleteDoc: ecritures.deleteDoc,
}));
vi.mock('../../../utils/annonces', () => ({ annoncer: vi.fn() }));

import { useModeration } from './useModeration';
import type { AapAvecId } from '../../../types';

const fiche = (id: string, champs: Partial<AapAvecId>) =>
  ({ id, title: id, status: 'published', ...champs }) as unknown as AapAvecId;

const AAPS = [
  fiche('importee', { financeurId: 'scraped', source: 'scraped' }),
  fiche('saisie', { financeurId: 'f1', source: 'manual' }),
];

const monter = (confirmer = vi.fn<(message: string) => Promise<boolean>>(() => Promise.resolve(true))) => {
  const appliquer = vi.fn();
  const { result } = renderHook(() =>
    useModeration({
      aaps: AAPS,
      selection: new Set(),
      setSelection: vi.fn(),
      appliquer,
      confirmer,
      saisir: vi.fn(() => Promise.resolve('')),
    }),
  );
  return { result, appliquer, confirmer };
};

describe('« Supprimer » dans /admin/aaps', () => {
  beforeEach(() => {
    ecritures.updateDoc.mockReset().mockResolvedValue(undefined);
    ecritures.deleteDoc.mockReset().mockResolvedValue(undefined);
  });

  it('fiche importée : rejetée et archivée, jamais effacée (l’import la recréerait)', async () => {
    const { result, appliquer, confirmer } = monter();
    await act(() => result.current.supprimer('importee'));
    expect(ecritures.deleteDoc).not.toHaveBeenCalled();
    expect(ecritures.updateDoc).toHaveBeenCalledWith(
      'aap/importee',
      expect.objectContaining({
        status: 'archived',
        validation: expect.objectContaining({ statut: 'rejetee', par: 'Monsieur DUCOUT' }),
      }),
    );
    expect(appliquer).toHaveBeenCalledWith('importee', expect.objectContaining({ status: 'archived' }));
    expect(confirmer.mock.calls[0][0]).toMatch(/import/);
  });

  it('appel saisi par un financeur : supprimé pour de bon', async () => {
    const { result, appliquer } = monter();
    await act(() => result.current.supprimer('saisie'));
    expect(ecritures.deleteDoc).toHaveBeenCalledWith('aap/saisie');
    expect(appliquer).toHaveBeenCalledWith('saisie', null);
  });

  it('« Annuler » : rien n’est écrit', async () => {
    const { result } = monter(vi.fn<(message: string) => Promise<boolean>>(() => Promise.resolve(false)));
    await act(() => result.current.supprimer('importee'));
    expect(ecritures.updateDoc).not.toHaveBeenCalled();
    expect(ecritures.deleteDoc).not.toHaveBeenCalled();
  });
});
