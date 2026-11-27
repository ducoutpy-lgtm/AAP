// Écriture du compteur anonyme des diagnostics (changement diagnostic-public, décision D7, tâche 5.2, 2026-11-27) :
// un document par diagnostic calculé et par onglet, sans code postal ni identifiant, et jamais d'erreur remontée à
// l'accueil. Firestore est remplacé par une doublure.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const firestore = vi.hoisted(() => ({ addDoc: vi.fn() }));
vi.mock('../config/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nom: string) => nom,
  addDoc: firestore.addDoc,
  serverTimestamp: () => 'DATE_DU_SERVEUR',
}));

import { compterDiagnostic } from './compteurDiagnostics';

const EHPAD = { type: 'ehpad', statut: 'etablissement-public', region: 'ile-de-france', trouves: 12 };

beforeEach(() => {
  sessionStorage.clear();
  firestore.addDoc.mockReset().mockResolvedValue({ id: 'd1' });
});
afterEach(() => vi.restoreAllMocks());

describe('compterDiagnostic', () => {
  it('écrit un document anonyme aux seules clés de la règle, à la date du serveur', async () => {
    await compterDiagnostic(EHPAD);
    expect(firestore.addDoc).toHaveBeenCalledTimes(1);
    expect(firestore.addDoc).toHaveBeenCalledWith('diagnostics', {
      type: 'ehpad',
      statut: 'etablissement-public',
      region: 'ile-de-france',
      trouves: 12,
      creeLe: 'DATE_DU_SERVEUR',
    });
  });

  it('le même diagnostic n’est compté qu’une fois dans l’onglet, même après un rechargement de la page', async () => {
    await compterDiagnostic(EHPAD);
    await compterDiagnostic(EHPAD);
    expect(firestore.addDoc).toHaveBeenCalledTimes(1);
    // La marque est en mémoire de session (elle survit au rechargement, pas à la fermeture de l'onglet)
    expect(sessionStorage.getItem('diagnosticsComptes')).toContain('ehpad');
  });

  it('un autre diagnostic dans le même onglet est compté', async () => {
    await compterDiagnostic(EHPAD);
    await compterDiagnostic({ ...EHPAD, type: 'ssiad', trouves: 0 });
    await compterDiagnostic({ ...EHPAD, region: '' });
    expect(firestore.addDoc).toHaveBeenCalledTimes(3);
  });

  it('deux appels simultanés (double montage du mode strict) n’écrivent qu’un document', async () => {
    await Promise.all([compterDiagnostic(EHPAD), compterDiagnostic(EHPAD)]);
    expect(firestore.addDoc).toHaveBeenCalledTimes(1);
  });

  it('une écriture refusée (règle, quota) ne remonte aucune erreur', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    firestore.addDoc.mockRejectedValue(new Error('PERMISSION_DENIED'));
    await expect(compterDiagnostic(EHPAD)).resolves.toBeUndefined();
  });

  it('mémoire de session indisponible : rien n’est écrit plutôt qu’un compte gonflé, sans erreur', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    await expect(compterDiagnostic(EHPAD)).resolves.toBeUndefined();
    expect(firestore.addDoc).not.toHaveBeenCalled();
  });
});
