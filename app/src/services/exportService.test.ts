// Export des données personnelles (relecture adverse du chantier 50, 2026-11-27) : les conversations du compte
// (participants, titres, aperçu du dernier message) manquaient à l'export ; elles y entrent, lues par participant.
import { describe, expect, it, vi } from 'vitest';

const lectures = vi.hoisted(() => [] as unknown[][]);
vi.mock('../config/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nom: string) => nom,
  collectionGroup: (_db: unknown, nom: string) => `groupe:${nom}`,
  doc: (_db: unknown, chemin: string, id: string) => [chemin, id],
  // Seule la trace d'essai du compte existe parmi les documents lus un par un
  getDoc: ([chemin, id]: string[]) =>
    Promise.resolve(
      chemin === 'essais' && id === 'p1'
        ? { exists: (): boolean => true, data: () => ({ debut: '2026-11-20T10:00:00.000Z' }) }
        : { exists: (): boolean => false },
    ),
  getDocs: (q: unknown[]) => {
    lectures.push(q);
    if (q[0] === 'conversations') return Promise.resolve({ docs: [{ id: 'c2', data: () => ({ titre: 'Projet' }) }] });
    // Marque de vue aap/a7/vues/p1 : l'identifiant de l'appel est celui du document parent de la sous-collection
    if (q[0] === 'groupe:vues') {
      return Promise.resolve({
        docs: [
          {
            id: 'p1',
            ref: { parent: { parent: { id: 'a7' } } },
            data: () => ({ uid: 'p1', vueLe: '2026-11-21T09:00:00.000Z' }),
          },
        ],
      });
    }
    return Promise.resolve({ docs: [] });
  },
  query: (nom: string, filtre: unknown[]) => [nom, ...filtre],
  where: (...a: unknown[]) => a,
  Timestamp: class {},
}));

import { exporterMesDonnees } from './exportService';

const utilisateur = { uid: 'p1', email: 'p1@test', emailVerified: true, metadata: {}, providerData: [] };

describe('export des données personnelles', () => {
  it('contient les conversations du compte', async () => {
    const donnees = (await exporterMesDonnees(utilisateur as never, 'porteur')) as Record<string, unknown>;
    expect(lectures).toContainEqual(['conversations', 'participants', 'array-contains', 'p1']);
    expect(donnees.conversations).toEqual([{ id: 'c2', titre: 'Projet' }]);
  });

  // Point 12 de la note du 2026-11-29 (choix D13) : les marques de vue du compte (aap/{id}/vues/{uid}, décision
  // « Effacer avec le compte » du 2026-11-27) et sa trace d'essai (essais/{uid}, correction C2) étaient des données du
  // compte, lisibles par lui (firestore.rules), absentes de l'export
  it('contient les marques de vue et la trace d’essai du compte', async () => {
    const donnees = (await exporterMesDonnees(utilisateur as never, 'porteur')) as Record<string, unknown>;
    expect(lectures).toContainEqual(['groupe:vues', 'uid', '==', 'p1']);
    expect(donnees.marquesDeVue).toEqual([{ aapId: 'a7', uid: 'p1', vueLe: '2026-11-21T09:00:00.000Z' }]);
    expect(donnees.traceDeLEssai).toEqual({ debut: '2026-11-20T10:00:00.000Z' });
  });
});
