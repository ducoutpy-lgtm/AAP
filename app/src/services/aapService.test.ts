// Appels saisis par un financeur (plan niveau A, lot 1.2, décision « Validation admin » du 2026-11-24) : l'appel naît
// « Proposée » et ne paraît qu'après validation par l'administrateur ; une modification par l'auteur le repasse
// « Proposée ». Firestore est remplacé par une doublure.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const appels = vi.hoisted(() => ({ addDoc: vi.fn(), updateDoc: vi.fn() }));
vi.mock('../config/firebase', () => ({ db: {}, storage: {} }));
vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
  deleteObject: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn(),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  deleteDoc: vi.fn(),
  deleteField: vi.fn(() => 'supprime'),
  addDoc: appels.addDoc,
  updateDoc: appels.updateDoc,
  Timestamp: { now: () => 'maintenant', fromDate: (d: Date) => d },
}));

// Copie des fiches publiées partagée par la recherche (appelsPublies.ts) : vidée après chaque écriture réussie
const copie = vi.hoisted(() => ({ vider: vi.fn() }));
vi.mock('./appelsPublies', () => ({ viderCacheAppels: copie.vider }));

import { aapService } from './aapService';

const donnees = { title: 'Appel', description: 'd', sectorsTargeted: [], territoriesEligible: [], deadline: null };

describe('appels saisis par un financeur', () => {
  beforeEach(() => {
    appels.addDoc.mockReset().mockResolvedValue({ id: 'nouvel-appel' });
    appels.updateDoc.mockReset().mockResolvedValue(undefined);
  });

  it('un appel créé naît « Proposée »', async () => {
    await aapService.createAap('f1', 'Financeur', donnees);
    expect(appels.addDoc.mock.calls[0][1].validation).toMatchObject({ statut: 'proposee', par: '' });
  });

  it('une modification ou une publication par l’auteur repasse l’appel « Proposée » ; par l’administrateur, non', async () => {
    await aapService.updateAap('a1', { title: 'Nouveau titre' }, true);
    await aapService.publishAap('a1', true);
    expect(appels.updateDoc.mock.calls[0][1].validation).toMatchObject({ statut: 'proposee' });
    expect(appels.updateDoc.mock.calls[1][1].validation).toMatchObject({ statut: 'proposee' });
    await aapService.updateAap('a1', { title: 'Corrigé par l’administrateur' }, false);
    expect(appels.updateDoc.mock.calls[2][1].validation).toBeUndefined();
  });

  // Relecture finale du 2026-12-01 (interface 3) : le brouillon d'un financeur portait déjà « à valider avant
  // publication » et se confondait, dans /admin/aaps, avec une fiche soumise au contrôle
  it('un brouillon créé ne se dit pas « à valider avant publication » ; la publication par l’auteur, si', async () => {
    await aapService.createAap('f1', 'Financeur', donnees);
    expect(appels.addDoc.mock.calls[0][1].validation.commentaire).not.toMatch(/valider avant publication/);
    await aapService.publishAap('nouvel-appel', true);
    expect(appels.updateDoc.mock.calls[0][1].validation.commentaire).toMatch(/valider avant publication/);
  });

  // Relecture du lot « application » du 2026-12-01, problème 3 : un financeur qui rouvre son brouillon et l'enregistre
  // réécrivait « à valider avant publication », affiché dans /admin/aaps sur une fiche Brouillon
  it('modification d’un brouillon par l’auteur : « Proposée », commentaire du brouillon ; appel publié : à valider', async () => {
    await aapService.updateAap('a1', { title: 'Nouveau titre' }, true, true);
    expect(appels.updateDoc.mock.calls[0][1].validation).toMatchObject({
      statut: 'proposee',
      commentaire: 'Brouillon du financeur : pas encore soumis à la publication',
    });
    await aapService.updateAap('a1', { title: 'Nouveau titre' }, true, false);
    expect(appels.updateDoc.mock.calls[1][1].validation.commentaire).toMatch(/valider avant publication/);
  });
});

// Relecture du 2026-11-29, constat 2 : un appel modifié par son auteur repasse « Proposée », donc hors des listes
// publiques, mais la recherche de l'onglet qui l'a modifié le montrait encore, avec l'ancien contenu, pendant les quinze
// minutes de vie de sa copie. Modifier, publier, changer le statut ou supprimer un appel vide cette copie ; un échec
// d'écriture la laisse.
describe('copie de la recherche après une écriture sur un appel', () => {
  beforeEach(() => {
    appels.updateDoc.mockReset().mockResolvedValue(undefined);
    copie.vider.mockClear();
  });

  it('modifier, publier, clôturer, supprimer : copie vidée après chaque écriture', async () => {
    await aapService.updateAap('a1', { title: 'Nouveau titre' }, true);
    expect(copie.vider).toHaveBeenCalledTimes(1);
    await aapService.publishAap('a1', true);
    expect(copie.vider).toHaveBeenCalledTimes(2);
    await aapService.updateAapStatus('a1', 'closed');
    expect(copie.vider).toHaveBeenCalledTimes(3);
    await aapService.deleteAap('a1');
    expect(copie.vider).toHaveBeenCalledTimes(4);
  });

  it('écriture refusée : la copie est gardée', async () => {
    appels.updateDoc.mockRejectedValue(Object.assign(new Error('refus'), { code: 'permission-denied' }));
    await expect(aapService.updateAap('a1', { title: 'Nouveau titre' }, true)).rejects.toThrow('refus');
    expect(copie.vider).not.toHaveBeenCalled();
  });
});
