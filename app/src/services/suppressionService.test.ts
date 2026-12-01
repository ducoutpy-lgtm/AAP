// Suppression du compte (décision « Effacer avec le compte » du 2026-11-27, RGPD) : les marques de vue du compte
// (aap/{id}/vues/{uid}) sont effacées après son document users (les règles l'exigent) et avant son compte de connexion.
// Point 9 de la note du 2026-11-29 : la connexion récente n'était vérifiée qu'avant la fenêtre de confirmation ; un
// compte resté plus de cinq minutes sur cette fenêtre perdait ses données, puis Firebase refusait d'effacer son compte
// de connexion. Elle est désormais revérifiée ici, juste avant la première écriture. Chaque ligne attendue est cherchée
// dans le journal avant d'en comparer le rang : une ligne absente (rang -1) ne fait plus passer le test à vide.
// Note du 2026-11-29, tests (suppression du compte) : la doublure ignorait les filtres des requêtes et rendait des
// listes vides pour les favoris et les notifications. Elle note désormais chaque requête et ne rend que les documents
// qui respectent ses filtres ; les documents d'un autre compte (p2) ne doivent jamais être touchés.
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Filtre = { champ: string; op: string; valeur: unknown };
type Requete = { source: string; filtres: Filtre[] };
type Fiche = { ref: string; donnees: Record<string, unknown> };

const etat = vi.hoisted(() => ({
  journal: [] as string[],
  requetes: [] as unknown[],
  lots: [] as string[][],
  // Financeur suspendu : les règles refusent toute écriture sur ses appels (choix D22)
  refusAppels: false,
}));
const refusDesRegles = (ref: string) =>
  etat.refusAppels && ref.startsWith('aap/') && !ref.includes('/vues/')
    ? Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }))
    : null;
const journal = etat.journal;

// Documents en base, par collection (ou groupe de collections), avec les champs sur lesquels portent les filtres
const BASE: Record<string, Fiche[]> = vi.hoisted(() => ({
  applications: [
    { ref: 'applications/imp1', donnees: { porteurId: 'p1', financeurId: 'scraped', status: 'submitted' } },
    { ref: 'applications/c2', donnees: { porteurId: 'p1', financeurId: 'f1', status: 'submitted' } },
    { ref: 'applications/autre', donnees: { porteurId: 'p2', financeurId: 'scraped', status: 'draft' } },
    // Reçues par le compte p1 quand il est financeur (second tour, relecture du lot « application », problème 4)
    { ref: 'applications/recue', donnees: { porteurId: 'p3', financeurId: 'p1', status: 'under_review' } },
    { ref: 'applications/recue-brouillon', donnees: { porteurId: 'p3', financeurId: 'p1', status: 'draft' } },
  ],
  savedSearches: [
    { ref: 'savedSearches/s1', donnees: { userId: 'p1' } },
    { ref: 'savedSearches/s2', donnees: { userId: 'p2' } },
  ],
  favoriteAap: [
    { ref: 'favoriteAap/f1', donnees: { userId: 'p1' } },
    { ref: 'favoriteAap/f2', donnees: { userId: 'p2' } },
  ],
  notifications: [
    { ref: 'notifications/n1', donnees: { userId: 'p1' } },
    { ref: 'notifications/n2', donnees: { userId: 'p2' } },
  ],
  'groupe:vues': [
    { ref: 'aap/a1/vues/p1', donnees: { uid: 'p1' } },
    { ref: 'aap/a2/vues/p1', donnees: { uid: 'p1' } },
    { ref: 'aap/a1/vues/p2', donnees: { uid: 'p2' } },
  ],
  messages: [
    { ref: 'messages/m1', donnees: { senderId: 'p1' } },
    { ref: 'messages/m2', donnees: { senderId: 'p2' } },
  ],
  // Appels d'un financeur (relecture finale du 2026-12-01, securite 3) : l'identifiant p1 sert ici au compte financeur
  aap: [
    { ref: 'aap/pub', donnees: { financeurId: 'p1', status: 'published', validation: { statut: 'validee' } } },
    { ref: 'aap/brouillon', donnees: { financeurId: 'p1', status: 'draft', validation: { statut: 'proposee' } } },
    { ref: 'aap/prop', donnees: { financeurId: 'p1', status: 'published', validation: { statut: 'proposee' } } },
    { ref: 'aap/clos', donnees: { financeurId: 'p1', status: 'closed', validation: { statut: 'validee' } } },
    { ref: 'aap/ailleurs', donnees: { financeurId: 'p2', status: 'published', validation: { statut: 'validee' } } },
  ],
  conversations: [
    { ref: 'conversations/c2', donnees: { participants: ['p1', 'p2'] } },
    { ref: 'conversations/c3', donnees: { participants: ['p2', 'p3'] } },
  ],
}));

const respecte = (donnees: Record<string, unknown>, { champ, op, valeur }: Filtre): boolean => {
  if (op === '==') return donnees[champ] === valeur;
  if (op === 'array-contains') return Array.isArray(donnees[champ]) && (donnees[champ] as unknown[]).includes(valeur);
  if (op === 'in') return (valeur as unknown[]).includes(donnees[champ]);
  throw new Error(`Opérateur non doublé : ${op}`);
};

vi.mock('../config/firebase', () => ({ db: {} }));
vi.mock('firebase/auth', () => ({ deleteUser: () => (etat.journal.push('compte de connexion'), Promise.resolve()) }));
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nom: string) => nom,
  collectionGroup: (_db: unknown, nom: string) => `groupe:${nom}`,
  doc: (_db: unknown, ...chemin: string[]) => chemin.join('/'),
  query: (source: string, ...filtres: Filtre[]): Requete => ({ source, filtres }),
  where: (champ: string, op: string, valeur: unknown): Filtre => ({ champ, op, valeur }),
  getDocs: (q: Requete) => {
    etat.requetes.push(q);
    const fiches = (BASE[q.source] ?? []).filter((f) => q.filtres.every((filtre) => respecte(f.donnees, filtre)));
    return Promise.resolve({
      docs: fiches.map((f) => ({ id: f.ref.split('/').pop(), ref: f.ref, data: () => f.donnees })),
    });
  },
  deleteDoc: (ref: string) => refusDesRegles(ref) ?? (etat.journal.push(`effacé ${ref}`), Promise.resolve()),
  updateDoc: (ref: string, donnees: Record<string, unknown>) =>
    refusDesRegles(ref) ?? (etat.journal.push(`modifié ${ref} ${JSON.stringify(donnees)}`), Promise.resolve()),
  Timestamp: { now: () => 'maintenant' },
  serverTimestamp: () => 'serveur',
  // Écriture groupée : ses lignes entrent au journal ensemble, à la validation, et sont notées comme un seul lot
  writeBatch: () => {
    const lignes: string[] = [];
    return {
      set: (ref: string, donnees: Record<string, unknown>) => lignes.push(`posé ${ref} ${JSON.stringify(donnees)}`),
      delete: (ref: string) => lignes.push(`effacé ${ref}`),
      commit: () => (etat.journal.push(...lignes), etat.lots.push(lignes), Promise.resolve()),
    };
  },
}));

import { supprimerMonCompte } from './suppressionService';
import { STATUTS_ENVOYES } from '../utils/candidat';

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
    etat.requetes.length = 0;
    etat.lots.length = 0;
  });

  // Second tour de la relecture critique finale du 2026-12-01 (sécurité, constat 6) : les règles exigent la marque
  // comptesSupprimes/{uid}, posée dans la même écriture que l'effacement du document users, pour cet effacement puis pour
  // celui des messages envoyés et des marques de vue ; sans elle, un compte effaçait ses messages et recréait son document
  it('pose la marque de suppression dans la même écriture que l’effacement du document users', async () => {
    await supprimerMonCompte(compte(60) as never, 'porteur');
    expect(etat.lots).toContainEqual(['posé comptesSupprimes/p1 {"le":"serveur"}', 'effacé users/p1']);
    expect(rang('effacé messages/m1')).toBeGreaterThan(rang('posé comptesSupprimes/p1 {"le":"serveur"}'));
    expect(rang('effacé aap/a1/vues/p1')).toBeGreaterThan(rang('posé comptesSupprimes/p1 {"le":"serveur"}'));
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

  it('efface ses favoris et ses notifications avant le compte de connexion', async () => {
    await supprimerMonCompte(compte(60) as never, 'porteur');
    expect(rang('compte de connexion')).toBeGreaterThan(rang('effacé favoriteAap/f1'));
    expect(rang('compte de connexion')).toBeGreaterThan(rang('effacé notifications/n1'));
  });

  // Candidature envoyée à un financeur inscrit : gardée pour lui, sans identifiant du candidat (planDeSuppression)
  it('anonymise sa candidature envoyée à un financeur inscrit, sans l’effacer', async () => {
    await supprimerMonCompte(compte(60) as never, 'porteur');
    expect(rang('compte de connexion')).toBeGreaterThan(
      rang('modifié applications/c2 {"porteurId":"compte-supprime"}'),
    );
    expect(journal).not.toContain('effacé applications/c2');
  });

  it('chaque lecture ne porte que sur les documents du compte, et rien d’un autre compte n’est touché', async () => {
    await supprimerMonCompte(compte(60) as never, 'porteur');
    const filtre = (champ: string, op = '==') => [{ champ, op, valeur: 'p1' }];
    expect(etat.requetes).toEqual(
      expect.arrayContaining([
        { source: 'applications', filtres: filtre('porteurId') },
        { source: 'savedSearches', filtres: filtre('userId') },
        { source: 'favoriteAap', filtres: filtre('userId') },
        { source: 'notifications', filtres: filtre('userId') },
        { source: 'groupe:vues', filtres: filtre('uid') },
        { source: 'messages', filtres: filtre('senderId') },
        { source: 'conversations', filtres: filtre('participants', 'array-contains') },
      ]),
    );
    expect(etat.requetes).toHaveLength(7);
    expect(journal.filter((ligne) => /p2|s2|f2|n2|m2|c3|autre/.test(ligne))).toEqual([]);
  });

  it('financeur : efface son profil de financeur, pas un profil de candidat', async () => {
    await supprimerMonCompte(compte(60) as never, 'financeur');
    expect(rang('compte de connexion')).toBeGreaterThan(rang('effacé financeurProfiles/p1'));
    expect(journal.some((ligne) => ligne.includes('porteurProfiles'))).toBe(false);
  });

  // Relecture finale du 2026-12-01 (securite 3, donnees-rgpd 1, interface 2) : les appels d'un financeur restaient publiés
  // et ouverts aux candidatures, adressées à un compte qui n'existait plus. Ses appels publiés sont clôturés (seuls status
  // et updatedAt changent, transition permise à l'auteur), ses brouillons et appels « Proposée » supprimés, avant
  // l'effacement de son document users ; un appel déjà clôturé et ceux d'un autre financeur ne sont pas touchés
  it('financeur : clôture ses appels publiés, supprime ses brouillons et appels « Proposée », avant users', async () => {
    await supprimerMonCompte(compte(60) as never, 'financeur');
    expect(rang('modifié aap/pub {"status":"closed","updatedAt":"maintenant"}')).toBeLessThan(rang('effacé users/p1'));
    expect(rang('effacé aap/brouillon')).toBeLessThan(rang('effacé users/p1'));
    expect(rang('effacé aap/prop')).toBeLessThan(rang('effacé users/p1'));
    expect(journal.filter((ligne) => /aap\/(clos|ailleurs)/.test(ligne))).toEqual([]);
    expect(etat.requetes).toContainEqual({
      source: 'aap',
      filtres: [{ champ: 'financeurId', op: '==', valeur: 'p1' }],
    });
  });

  // Second tour, relecture du lot « application » (problème 4) : les candidatures reçues par un financeur supprimé
  // gardaient son identifiant, et le candidat écrivait encore à ce compte inexistant. « compte-supprime » le remplace
  // avant l'effacement de son document users ; un brouillon, que le financeur ne lit pas, n'est pas touché
  it('financeur : ses candidatures reçues passent à « compte-supprime », avant users', async () => {
    await supprimerMonCompte(compte(60) as never, 'financeur');
    expect(rang('modifié applications/recue {"financeurId":"compte-supprime"}')).toBeLessThan(rang('effacé users/p1'));
    expect(journal.filter((ligne) => ligne.includes('recue-brouillon'))).toEqual([]);
    expect(etat.requetes).toContainEqual({
      source: 'applications',
      filtres: [
        { champ: 'financeurId', op: '==', valeur: 'p1' },
        { champ: 'status', op: 'in', valeur: STATUTS_ENVOYES },
      ],
    });
  });

  // Second tour, relecture du lot « application » (problème 5) : les règles refusent à un financeur suspendu toute
  // écriture sur ses appels ; la suppression échouait sur le message générique, sans dire pourquoi. Le refus est
  // reconnu (code propre, que Mon profil traduit) et rien d'autre n'est effacé
  it('financeur suspendu : refus des règles sur ses appels reconnu, rien d’autre effacé', async () => {
    etat.refusAppels = true;
    try {
      await expect(supprimerMonCompte(compte(60) as never, 'financeur')).rejects.toMatchObject({
        code: 'suppression-compte-suspendu',
      });
      expect(journal).toEqual([]);
    } finally {
      etat.refusAppels = false;
    }
  });

  it('candidat : aucun appel lu ni touché', async () => {
    await supprimerMonCompte(compte(60) as never, 'porteur');
    expect(journal.filter((ligne) => ligne.includes('aap/') && !ligne.includes('/vues/'))).toEqual([]);
  });

  // Relecture finale du 2026-12-01 (donnees-rgpd 9) : l'historique local des fiches consultées survivait à la
  // suppression du compte ; sur un poste partagé, l'utilisateur suivant le voyait dans l'onglet « Consultées »
  it('vide l’historique local des fiches consultées de ce navigateur', async () => {
    localStorage.setItem('aap-fiches-consultees', JSON.stringify(['a1', 'a2']));
    await supprimerMonCompte(compte(60) as never, 'porteur');
    expect(localStorage.getItem('aap-fiches-consultees')).toBeNull();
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
