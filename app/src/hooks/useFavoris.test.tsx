// Favoris en échec (troisième passe du plan niveau A, point 13, 2026-11-27) : quand la lecture ou l'enregistrement d'un
// favori échouait, seule la console du navigateur le notait ; à l'écran, le cœur revenait en arrière sans explication
// et le candidat croyait à un clic manqué. L'échec est désormais annoncé dans le bandeau commun (utils/annonces.ts),
// comme les autres erreurs de l'application. Le compte et Firestore sont remplacés par des doublures : aucun appel à
// Firebase.
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { lireAnnonces, retirerAnnonce } from '../utils/annonces';

const service = vi.hoisted(() => ({ lireFavoris: vi.fn(), basculerFavori: vi.fn() }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'p1' } }) }));
vi.mock('../services/favorisService', () => service);

import { useFavoris } from './useFavoris';

const erreurs = () => lireAnnonces().filter((a) => a.type === 'erreur');

describe('favoris en échec', () => {
  beforeEach(() => {
    // La console est gardée muette : le message technique y reste écrit, il n'est pas l'objet du test
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    lireAnnonces().forEach((a) => retirerAnnonce(a.id));
    vi.restoreAllMocks();
  });

  // Sous le mode strict de React (main.tsx), l'effet est lancé, défait puis relancé : deux lectures, un seul message
  it('lecture impossible : un seul message d’erreur est annoncé à l’écran', async () => {
    service.lireFavoris.mockReset().mockRejectedValue(new Error('unavailable'));
    renderHook(() => useFavoris(), { wrapper: StrictMode });
    await waitFor(() => expect(service.lireFavoris).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(erreurs().length).toBeGreaterThan(0));
    await act(async () => {});
    expect(erreurs()).toHaveLength(1);
    expect(erreurs()[0].texte).toBe("Vos favoris n'ont pas pu être chargés : réessayez dans un instant.");
  });

  it('enregistrement impossible : le cœur revient à son état et un message d’erreur est annoncé', async () => {
    service.lireFavoris.mockReset().mockResolvedValue(new Set<string>());
    service.basculerFavori.mockReset().mockRejectedValue(new Error('permission-denied'));
    const { result } = renderHook(() => useFavoris());
    await waitFor(() => expect(service.lireFavoris).toHaveBeenCalled());
    act(() => result.current.basculer('a1'));
    expect(result.current.favoris.has('a1')).toBe(true);
    await waitFor(() => expect(erreurs()).toHaveLength(1));
    expect(erreurs()[0].texte).toBe("Le favori n'a pas pu être enregistré : réessayez dans un instant.");
    expect(result.current.favoris.has('a1')).toBe(false);
  });

  it('enregistrement réussi : aucun message d’erreur', async () => {
    service.lireFavoris.mockReset().mockResolvedValue(new Set<string>());
    service.basculerFavori.mockReset().mockResolvedValue(undefined);
    const { result } = renderHook(() => useFavoris());
    await waitFor(() => expect(service.lireFavoris).toHaveBeenCalled());
    await act(async () => result.current.basculer('a1'));
    expect(result.current.favoris.has('a1')).toBe(true);
    expect(erreurs()).toHaveLength(0);
  });
});
