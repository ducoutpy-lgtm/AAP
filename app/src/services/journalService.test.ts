// Écriture du journal des actions (relecture critique finale du 2026-12-01, sécurité, constat 1) : la règle n'accepte
// plus qu'une ligne datée par le serveur (le == request.time) ; une date du poste serait refusée et la ligne perdue.
// Firestore est remplacé par une doublure.
import { describe, expect, it, vi } from 'vitest';

const firestore = vi.hoisted(() => ({ addDoc: vi.fn(() => Promise.resolve()) }));
vi.mock('../config/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  addDoc: firestore.addDoc,
  collection: (_db: unknown, nom: string) => nom,
  serverTimestamp: () => 'date-du-serveur',
  Timestamp: { now: () => 'horloge-du-poste' },
}));

import { journaliser } from './journalService';

describe('journaliser', () => {
  it('écrit la ligne avec la date du serveur', async () => {
    await journaliser('u1', 'porteur', 'fiche', 'appel-1', 'Appel');
    expect(firestore.addDoc).toHaveBeenCalledWith(
      'journal',
      expect.objectContaining({ userId: 'u1', action: 'fiche', le: 'date-du-serveur' }),
    );
  });
});
