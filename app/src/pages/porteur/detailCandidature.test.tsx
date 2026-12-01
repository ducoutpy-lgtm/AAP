// Détail d'une candidature (corrections-relecture 3.1, 2026-11-20) : une candidature suivie par le candidat seul
// (déposée sur le site du financeur) ne dit pas que le financeur a reçu le dossier ni « Budget demandé : 0 € » ; une
// pièce non déposée s'affiche sans lien, avec la mention « non déposée ».
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

// enPanne : lecture de la candidature en échec (réseau coupé, quota épuisé), point 7 de la note du 2026-11-29
// refusee : lecture refusée par les règles (candidature d'un autre compte ou supprimée), code permission-denied
const donnees = vi.hoisted(() => ({ dossier: {} as Record<string, unknown>, enPanne: false, refusee: false }));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: { uid: 'p1' } }) }));
// Question 50 : « Écrire au financeur » ouvre la conversation de la candidature, puis la page Messages
const messagerie = vi.hoisted(() => ({ ouvrir: vi.fn((c: { id: string }) => Promise.resolve(c.id)) }));
vi.mock('../../services/messagerieService', async (original) => ({
  ...(await original<typeof import('../../services/messagerieService')>()),
  ouvrirConversation: (c: { id: string }) => messagerie.ouvrir(c),
}));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn(() =>
    donnees.refusee
      ? Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }))
      : donnees.enPanne
        ? Promise.reject(Object.assign(new Error('Lecture impossible'), { code: 'unavailable' }))
        : Promise.resolve({ exists: () => true, data: () => donnees.dossier }),
  ),
  Timestamp: class {},
}));

import ApplicationDetailPage from './ApplicationDetailPage';

const ouvrir = (dossier: Record<string, unknown>) => {
  donnees.dossier = {
    porteurId: 'p1',
    aapId: 'a1',
    aapTitle: 'Appel',
    projectTitle: 'Mon projet',
    status: 'submitted',
    ...dossier,
  };
  render(
    <MemoryRouter initialEntries={['/candidature/c1']}>
      <Routes>
        <Route path="/candidature/:applicationId" element={<ApplicationDetailPage />} />
        <Route path="/messages" element={<p>Page Messages</p>} />
      </Routes>
    </MemoryRouter>,
  );
};

describe('détail d’une candidature', () => {
  afterEach(cleanup);

  it('suivie hors de l’application : ni « dossier reçu » ni budget à 0 €', async () => {
    ouvrir({ externe: true, budget: { total: 0, breakdown: '' }, documents: [] });
    expect(await screen.findByText('Mon projet')).toBeInTheDocument();
    expect(screen.queryByText(/Le financeur a reçu votre dossier/)).toBeNull();
    expect(screen.queryByText(/Budget demandé/)).toBeNull();
    expect(screen.getByText(/site du financeur/)).toBeInTheDocument();
  });

  it('envoyée par l’application : message de réception et budget gardés', async () => {
    ouvrir({ budget: { total: 12000, breakdown: '' }, documents: [] });
    expect(await screen.findByText(/Le financeur a reçu votre dossier/)).toBeInTheDocument();
    expect(screen.getByText(/Budget demandé/)).toBeInTheDocument();
  });

  it('envoyée par l’application : « Écrire au financeur » ouvre la conversation ; suivie dehors : pas de bouton', async () => {
    ouvrir({ financeurId: 'f1', documents: [] });
    fireEvent.click(await screen.findByRole('button', { name: 'Écrire au financeur' }));
    expect(await screen.findByText('Page Messages')).toBeInTheDocument();
    expect(messagerie.ouvrir).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'c1', porteurId: 'p1', financeurId: 'f1' }),
    );
    cleanup();
    ouvrir({ financeurId: 'f1', externe: true, documents: [] });
    expect(await screen.findByText('Mon projet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Écrire au financeur' })).toBeNull();
  });

  // Second tour, relecture du lot « application » (problème 4) : après la suppression du compte du financeur, la page
  // disait encore « Le financeur a reçu votre dossier » et offrait « Écrire au financeur » vers un compte inexistant
  it('financeur supprimé : la page l’annonce, sans « dossier reçu » ni « Écrire au financeur »', async () => {
    ouvrir({ financeurId: 'compte-supprime', documents: [] });
    expect(await screen.findByText(/Le financeur a supprimé son compte/)).toBeInTheDocument();
    expect(screen.queryByText(/Le financeur a reçu votre dossier/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Écrire au financeur' })).toBeNull();
  });

  it('pièce non déposée : sans lien, avec la mention', async () => {
    ouvrir({
      documents: [
        { name: 'dossier.pdf', url: '', nonDeposee: true },
        { name: 'budget.xlsx', url: 'https://exemple.fr/b' },
      ],
    });
    expect(await screen.findByText(/dossier\.pdf/)).toBeInTheDocument();
    expect(screen.getByText(/dossier\.pdf/).closest('a')).toBeNull();
    expect(screen.getByText(/non déposée/)).toBeInTheDocument();
    expect(screen.getByText(/budget\.xlsx/).closest('a')).toHaveAttribute('href', 'https://exemple.fr/b');
  });
});

describe('avis du financeur (décision 40 du 2026-11-24)', () => {
  afterEach(cleanup);

  it('le candidat voit l’avis écrit par le financeur sur la page d’évaluation', async () => {
    ouvrir({ status: 'accepted', financeurFeedback: 'Dossier solide, budget à préciser.', documents: [] });
    expect(await screen.findByText('Dossier solide, budget à préciser.')).toBeInTheDocument();
  });

  // Relecture finale du 2026-12-01 (interface 1) : le commentaire gardé par « Sauvegarder le brouillon », sans décision,
  // était montré aussitôt au candidat comme « Retour du financeur »
  it('candidature encore « Envoyée » : le commentaire en brouillon du financeur n’est pas montré', async () => {
    ouvrir({ status: 'submitted', financeurFeedback: 'Dossier faible, budget gonflé.', documents: [] });
    expect(await screen.findByText('Mon projet')).toBeInTheDocument();
    expect(screen.queryByText('Dossier faible, budget gonflé.')).toBeNull();
    expect(screen.queryByText('Retour du financeur')).toBeNull();
  });

  // Relecture adverse du second tour (2026-12-01) : après « Mettre en examen » puis « Sauvegarder le brouillon », le
  // candidat lisait encore les notes du financeur ; seules une décision ou une demande de complément les montrent
  it.each(['under_review', 'shortlisted'])(
    'candidature « %s » : les notes du financeur ne sont pas montrées',
    async (status) => {
      ouvrir({ status, financeurFeedback: 'Notes internes du financeur.', documents: [] });
      expect(await screen.findByText('Mon projet')).toBeInTheDocument();
      expect(screen.queryByText('Notes internes du financeur.')).toBeNull();
    },
  );

  it('complément demandé : le retour du financeur est montré', async () => {
    ouvrir({ status: 'pending_info', financeurFeedback: 'Merci de joindre le budget détaillé.', documents: [] });
    expect(await screen.findByText('Merci de joindre le budget détaillé.')).toBeInTheDocument();
  });
});

// Lecture en échec n'est pas « introuvable » (point 7 de la note du 2026-11-29) : une panne de lecture s'affichait
// « Candidature introuvable », comme si la candidature n'existait pas, sans proposer de réessayer
describe('candidature illisible', () => {
  afterEach(() => {
    cleanup();
    donnees.enPanne = false;
    donnees.refusee = false;
  });

  it('lecture en échec : un message d’erreur avec « Réessayer », pas « Candidature introuvable » ; « Réessayer » relit', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    donnees.enPanne = true;
    ouvrir({ documents: [] });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Candidature introuvable')).toBeNull();
    donnees.enPanne = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('Mon projet')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    erreur.mockRestore();
  });

  // Relecture du 2026-11-29, constat 4 : la candidature d'un autre compte, ou supprimée, est refusée par les règles ; ce
  // refus s'affichait comme une panne, avec un « Réessayer » qui échouait toujours
  it('lecture refusée par les règles : « Candidature introuvable », sans message de panne', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    donnees.refusee = true;
    ouvrir({ documents: [] });
    expect(await screen.findByText('Candidature introuvable')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
    erreur.mockRestore();
  });
});
