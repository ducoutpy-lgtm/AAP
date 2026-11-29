// Suppression du compte (décision « Effacer avec le compte » du 2026-11-27, RGPD) : les marques de vue du compte
// (aap/{id}/vues/{uid}) sont effacées après son document users (les règles l'exigent) et avant son compte de connexion.
// Point 9 de la note du 2026-11-29 : la connexion récente n'était vérifiée qu'avant la fenêtre de confirmation ; un
// compte resté plus de cinq minutes sur cette fenêtre perdait ses données, puis Firebase refusait d'effacer son compte
// de connexion. Elle est désormais revérifiée ici, juste avant la première écriture. Chaque ligne attendue est cherchée
// dans le journal avant d'en comparer le rang : une ligne absente (rang -1) ne fait plus passer le test à vide.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const journal = vi.hoisted(() => [] as string[]);
vi.mock('../config/firebase', () => ({ db: {} }));
vi.mock('firebase/auth', () => ({ deleteUser: () => (journal.push('compte de connexion'), Promise.resolve()) }));
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nom: string) => nom,
  collectionGroup: (_db: unknown, nom: string) => `groupe:${nom}`,
  doc: (_db: unknown, ...chemin: string[]) => chemin.join('/'),
  query: (source: string, ...filtres: unknown[]) => ({ source, filtres }),
  where: (...a: unknown[]) => a,
  getDocs: (q: { source: string }) =>
    Promise.resolve({
      docs:
        q.source === 'groupe:vues'
          ? [{ ref: 'aap/a1/vues/p1' }, { ref: 'aap/a2/vues/p1' }]
          : q.source === 'messages'
            ? [{ ref: 'messages/m1' }]
            : q.source === 'conversations'
              ? [{ ref: 'conversations/c2' }]
              : q.source === 'applications'
                ? [{ id: 'imp1', data: () => ({ financeurId: 'scraped', status: 'submitted' }) }]
                : q.source === 'savedSearches'
                  ? [{ ref: 'savedSearches/s1' }]
                  : [],
    }),
  deleteDoc: (ref: string) => (journal.push(`effacé ${ref}`), Promise.resolve()),
  updateDoc: (ref: string, donnees: Record<string, unknown>) => (
    journal.push(`modifié ${ref} ${JSON.stringify(donnees)}`), Promise.resolve()
  ),
}));

import { supprimerMonCompte } from './suppressionService';

// Compte dont le jeton renouvelé dit une connexion vieille de « ecartSecondes » (heures du serveur)
const compte = (ecartSecondes: number) => {
  const connexion = new Date('2026-11-29T10:00:00Z');
  const jeton = {
    authTime: connexion.toISOString(),
    issuedAtTime: new Date(connexion.getTime() + ecartSecondes * 1000).toISOString(),
  };
  return { uid: 'p1', getIdTokenResult: vi.fn(() => Promise.resolve(jeton)) };
};

// Rang d'une ligne du journal, après avoir vérifié qu'elle y est
const rang = (ligne: string) => {
  expect(journal).toContain(ligne);
  return journal.indexOf(ligne);
};

describe('suppression du compte', () => {
  beforeEach(() => {
    journal.length = 0;
  });

  it('efface les marques de vue après le document users et avant le compte de connexion', async () => {
    await supprimerMonCompte(compte(60) as never, 'porteur');
    expect(rang('effacé aap/a1/vues/p1')).toBeGreaterThan(rang('effacé users/p1'));
    expect(rang('effacé aap/a2/vues/p1')).toBeGreaterThan(rang('effacé users/p1'));
    expect(rang('compte de connexion')).toBeGreaterThan(rang('effacé aap/a2/vues/p1'));
  });

  // Question 54 (« Effacer », 2026-11-27) : ses messages envoyés disparaissent, l'aperçu de ses conversations est vidé
  it('efface ses messages envoyés et vide l’aperçu de ses conversations, avant le compte de connexion', async () => {
    await supprimerMonCompte(compte(60) as never, 'porteur');
    expect(rang('effacé messages/m1')).toBeGreaterThan(rang('effacé users/p1'));
    expect(rang('modifié conversations/c2 {"lastMessage":""}')).toBeGreaterThan(rang('effacé users/p1'));
    expect(rang('compte de connexion')).toBeGreaterThan(rang('effacé messages/m1'));
  });

  it('efface ses candidatures aux appels importés, ses recherches et son profil avant le compte de connexion', async () => {
    await supprimerMonCompte(compte(60) as never, 'porteur');
    expect(rang('compte de connexion')).toBeGreaterThan(rang('effacé applications/imp1'));
    expect(rang('compte de connexion')).toBeGreaterThan(rang('effacé savedSearches/s1'));
    expect(rang('compte de connexion')).toBeGreaterThan(rang('effacé porteurProfiles/p1'));
    expect(journal[journal.length - 1]).toBe('compte de connexion');
  });

  it('revérifie la connexion récente juste avant d’effacer, sur un jeton renouvelé (heure du serveur)', async () => {
    const utilisateur = compte(60);
    await supprimerMonCompte(utilisateur as never, 'porteur');
    expect(utilisateur.getIdTokenResult).toHaveBeenCalledWith(true);
  });

  it('connexion devenue trop ancienne (fenêtre de confirmation laissée ouverte) : rien n’est effacé', async () => {
    await expect(supprimerMonCompte(compte(6 * 60) as never, 'porteur')).rejects.toMatchObject({
      code: 'auth/requires-recent-login',
    });
    expect(journal).toEqual([]);
  });

  // Une minute gardée pour les écritures qui précèdent l'effacement du compte de connexion : à 4 min 30, le contrôle
  // passerait, mais Firebase pourrait refuser l'effacement final quelques secondes plus tard
  it('connexion de plus de quatre minutes : refus d’emblée, pour laisser le temps des effacements', async () => {
    await expect(supprimerMonCompte(compte(4 * 60 + 30) as never, 'porteur')).rejects.toMatchObject({
      code: 'auth/requires-recent-login',
    });
    expect(journal).toEqual([]);
  });
});
