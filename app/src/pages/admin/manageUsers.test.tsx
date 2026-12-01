// Suspension et rétablissement d'un compte (changement securite-vues-messagerie, question 51, décision « Registre des
// suspensions » de Monsieur DUCOUT du 2026-11-26) : la suspension ne changeait que subscriptionStatus ; le compte
// supprimait son document users puis le recréait en essai. Elle écrit désormais, dans une même écriture groupée, les
// fiches suspensions/{uid} et suspensions/email:<adresse en minuscules> que la règle de création de users consulte ; le
// rétablissement les efface. Firestore et le compte sont remplacés par des doublures.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { lireAnnonces, retirerAnnonce } from '../../utils/annonces';

const firestore = vi.hoisted(() => ({
  lot: { update: vi.fn(), set: vi.fn(), delete: vi.fn(), commit: vi.fn() },
  updateDoc: vi.fn(),
}));
// Statut d'abonnement d'avant la suspension, gardé dans les fiches (point 11 de la note du 2026-11-29, choix D12) ;
// absent d'une fiche écrite avant cette correction
const statutsAvant = vi.hoisted(() => ({}) as Record<string, string | undefined>);
// Date de création du compte u1 (relecture du 2026-12-01, constat 1 : un texte écrit par le kit Firebase)
const creeLe = vi.hoisted(() => ({ u1: null as unknown }));
// Registre des suspensions : fiches de u2 (document users encore là) et de u3 (document supprimé par le compte)
const FICHES = vi.hoisted(() => {
  const fiche = (id: string, uid: string, email: string, le: Date) => ({
    id,
    data: () => ({
      uid,
      email,
      le,
      par: 'admin@exemple.fr',
      ...(statutsAvant[uid] ? { statutAvant: statutsAvant[uid] } : {}),
    }),
  });
  return [
    fiche('u2', 'u2', 'suspendu@exemple.fr', new Date(2026, 10, 20)),
    fiche('email:suspendu@exemple.fr', 'u2', 'suspendu@exemple.fr', new Date(2026, 10, 20)),
    fiche('u3', 'u3', 'parti@exemple.fr', new Date(2026, 10, 24)),
    fiche('email:parti@exemple.fr', 'u3', 'parti@exemple.fr', new Date(2026, 10, 24)),
  ];
});
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nom: string) => nom,
  doc: (_db: unknown, collection: string, id: string) => `${collection}/${id}`,
  getDocs: (nom: string) =>
    Promise.resolve({
      docs:
        nom === 'suspensions'
          ? FICHES
          : [
              {
                id: 'u1',
                data: () => ({
                  email: 'Candidat@Exemple.fr',
                  userType: 'porteur',
                  subscriptionStatus: 'trial',
                  createdAt: creeLe.u1 ?? new Date(2026, 10, 1),
                }),
              },
              {
                id: 'u2',
                data: () => ({
                  email: 'suspendu@exemple.fr',
                  userType: 'financeur',
                  subscriptionStatus: 'cancelled',
                  createdAt: new Date(2026, 10, 2),
                }),
              },
            ],
    }),
  updateDoc: firestore.updateDoc,
  writeBatch: () => firestore.lot,
  Timestamp: { now: () => 'maintenant' },
}));
// Compte stable : un nouvel objet à chaque affichage relancerait le chargement sans fin
const compte = vi.hoisted(() => ({ currentUser: { uid: 'admin1', email: 'admin@exemple.fr' } }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => compte }));

import ManageUsersPage from './ManageUsersPage';

const afficher = () =>
  render(
    <MemoryRouter>
      <ManageUsersPage />
    </MemoryRouter>,
  );
// Boutons de suspension et de rétablissement retrouvés par leur nom (point 13 de la note du 2026-11-29 : ils n'avaient
// qu'une icône, sans libellé pour un lecteur d'écran)
const bouton = async (action: 'Suspendre' | 'Rétablir') =>
  (await screen.findAllByRole('button', { name: new RegExp(`^${action} le compte `) }))[0];
// Suspension confirmée dans la fenêtre de l'application (troisième passe du plan niveau A, point 12, 2026-11-27), qui
// remplace la fenêtre confirm du navigateur que ces tests remplaçaient par une doublure globale
const repondre = async (reponse: 'Confirmer' | 'Annuler') => {
  const fenetre = await screen.findByRole('dialog', { name: 'Confirmation' });
  expect(fenetre).toHaveTextContent('Êtes-vous sûr de vouloir suspendre cet utilisateur ?');
  fireEvent.click(within(fenetre).getByRole('button', { name: reponse }));
};

describe('Gestion des utilisateurs : registre des suspensions', () => {
  beforeEach(() => {
    Object.values(firestore.lot).forEach((f) => f.mockReset());
    firestore.lot.commit.mockResolvedValue(undefined);
    firestore.updateDoc.mockReset();
    statutsAvant.u2 = 'expired';
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    lireAnnonces().forEach((a) => retirerAnnonce(a.id));
  });

  it('suspendre écrit le statut et les deux fiches de suspension dans une même écriture groupée', async () => {
    afficher();
    fireEvent.click(await bouton('Suspendre'));
    await repondre('Confirmer');
    await waitFor(() => expect(firestore.lot.commit).toHaveBeenCalledTimes(1));
    expect(firestore.lot.update).toHaveBeenCalledWith('users/u1', { subscriptionStatus: 'cancelled' });
    // Statut d'avant la suspension gardé dans la fiche, pour le rétablissement (point 11, choix D12)
    const fiche = {
      uid: 'u1',
      email: 'candidat@exemple.fr',
      le: 'maintenant',
      par: 'admin@exemple.fr',
      statutAvant: 'trial',
    };
    expect(firestore.lot.set).toHaveBeenCalledWith('suspensions/u1', fiche);
    expect(firestore.lot.set).toHaveBeenCalledWith('suspensions/email:candidat@exemple.fr', fiche);
    expect(firestore.updateDoc).not.toHaveBeenCalled();
    expect(lireAnnonces().map((a) => a.type)).toContain('succes');
  });

  it('« Annuler » dans la fenêtre de confirmation n’écrit rien', async () => {
    afficher();
    fireEvent.click(await bouton('Suspendre'));
    await repondre('Annuler');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(firestore.lot.commit).not.toHaveBeenCalled();
    expect(firestore.lot.update).not.toHaveBeenCalled();
    expect(firestore.lot.set).not.toHaveBeenCalled();
  });

  // Point 11 de la note du 2026-11-29 (choix D12) : le rétablissement donnait « active » à tout compte, soit un
  // abonnement permanent sans paiement ; il rend le statut gardé dans la fiche de suspension
  it('rétablir rend le statut d’avant la suspension et efface ses deux fiches dans une même écriture groupée', async () => {
    afficher();
    fireEvent.click(await bouton('Rétablir'));
    await waitFor(() => expect(firestore.lot.commit).toHaveBeenCalledTimes(1));
    expect(firestore.lot.update).toHaveBeenCalledWith('users/u2', { subscriptionStatus: 'expired' });
    expect(firestore.lot.delete).toHaveBeenCalledWith('suspensions/u2');
    expect(firestore.lot.delete).toHaveBeenCalledWith('suspensions/email:suspendu@exemple.fr');
    expect(firestore.updateDoc).not.toHaveBeenCalled();
  });

  // Fiche écrite avant cette correction, sans statut d'avant : l'essai, statut de naissance de tout compte (aucun
  // paiement n'est branché), dont la date de fin continue de s'appliquer ; jamais « active » d'office
  it('fiche sans statut d’avant (suspension antérieure) : le compte revient en essai, pas en abonnement actif', async () => {
    statutsAvant.u2 = undefined;
    afficher();
    fireEvent.click(await bouton('Rétablir'));
    await waitFor(() => expect(firestore.lot.commit).toHaveBeenCalledTimes(1));
    expect(firestore.lot.update).toHaveBeenCalledWith('users/u2', { subscriptionStatus: 'trial' });
  });

  it('si l’écriture groupée échoue, un message d’erreur le dit', async () => {
    firestore.lot.commit.mockRejectedValue(Object.assign(new Error('refus'), { code: 'permission-denied' }));
    afficher();
    fireEvent.click(await bouton('Suspendre'));
    await repondre('Confirmer');
    await waitFor(() => expect(lireAnnonces().map((a) => a.type)).toContain('erreur'));
  });

  // Contre-vérification du 2026-11-26 : un compte suspendu qui a supprimé son document users n'apparaissait plus dans la
  // liste, et l'écriture groupée du rétablissement échouait (mise à jour d'un document absent) ; ses fiches restaient
  it('un compte suspendu sans document users est listé avec son adresse et sa date ; « Rétablir » efface ses fiches', async () => {
    const { findByRole, getByText } = afficher();
    const titre = await findByRole('heading', { name: 'Comptes suspendus sans document' });
    const section = titre.closest('section')!;
    expect(section.textContent).toContain('parti@exemple.fr');
    expect(section.textContent).toContain(new Date(2026, 10, 24).toLocaleDateString('fr-FR'));
    // u2 a encore son document : il reste dans le tableau, pas dans cette section
    expect(section.textContent).not.toContain('suspendu@exemple.fr');
    expect(getByText('suspendu@exemple.fr')).toBeTruthy();

    fireEvent.click(within(section).getByRole('button', { name: 'Rétablir' }));
    await waitFor(() => expect(firestore.lot.commit).toHaveBeenCalledTimes(1));
    expect(firestore.lot.delete).toHaveBeenCalledWith('suspensions/u3');
    expect(firestore.lot.delete).toHaveBeenCalledWith('suspensions/email:parti@exemple.fr');
    expect(firestore.lot.delete).toHaveBeenCalledTimes(2);
    expect(firestore.lot.update).not.toHaveBeenCalled();
    expect(lireAnnonces().map((a) => a.type)).toContain('succes');
  });
});

// Filtres nommés (note du 2026-11-29, application, constat 8) : le champ de recherche n'avait que son texte indicatif,
// les deux listes ni étiquette ni nom
describe('Gestion des utilisateurs : filtres nommés', () => {
  afterEach(() => cleanup());

  it('le champ de recherche et les deux listes se trouvent par leur nom', async () => {
    afficher();
    expect(await screen.findByLabelText('Rechercher un compte par adresse électronique')).toBeInstanceOf(
      HTMLInputElement,
    );
    expect(screen.getByLabelText('Type de compte')).toBeInstanceOf(HTMLSelectElement);
    expect(screen.getByLabelText("Statut d'abonnement")).toBeInstanceOf(HTMLSelectElement);
  });
});

// Relecture critique finale du 2026-12-01 (sécurité, constat 1) : un compte qui recréait son document users avec
// createdAt: "x" faisait échouer l'affichage de toute la page, et plus aucune suspension n'était possible
describe('Gestion des utilisateurs : date de création illisible', () => {
  afterEach(() => {
    cleanup();
    creeLe.u1 = null;
  });

  it('la page liste encore les comptes, et la suspension reste possible', async () => {
    creeLe.u1 = 'x';
    afficher();
    expect(await screen.findByText('Candidat@Exemple.fr')).toBeInTheDocument();
    expect((await screen.findAllByRole('button', { name: /^Suspendre le compte / })).length).toBeGreaterThan(0);
  });
});
