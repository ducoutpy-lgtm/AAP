// État des appels dans le tableau de bord du financeur (relecture du 2026-11-29, choix par défaut D20, à revoir) : la
// liste « Mes appels » affichait « Publié » dès que status valait 'published', alors que la recherche des candidats ne
// montre que les appels validés. Firestore et le compte sont remplacés par des doublures.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const donnees = vi.hoisted(() => ({ aap: [] as Record<string, unknown>[] }));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nom: string) => nom,
  query: (nom: string) => nom,
  where: vi.fn(),
  getDocs: (nom: string) =>
    Promise.resolve({ docs: (nom === 'aap' ? donnees.aap : []).map((a) => ({ id: a.id as string, data: () => a })) }),
}));
// Compte stable : un nouvel objet à chaque affichage relancerait le chargement sans fin
const compte = vi.hoisted(() => ({
  currentUser: { uid: 'f1' },
  userProfile: { userType: 'financeur', email: 'financeur@exemple.fr' },
}));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => compte }));
vi.mock('../../components/demarrage/ListeDemarrage', () => ({ ListeDemarrage: () => null }));

import FinanceurDashboard from './FinanceurDashboard';

const appel = (id: string, title: string, statut: string, commentaire = '') => ({
  id,
  title,
  description: 'Description',
  status: 'published',
  financeurId: 'f1',
  validation: { statut, commentaire, date: '2026-11-29', par: 'Monsieur DUCOUT' },
  deadline: null,
  views: 0,
  territoriesEligible: [],
  sectorsTargeted: [],
});

describe('tableau de bord du financeur : état de ses appels', () => {
  afterEach(cleanup);

  it('« Publié » seulement pour un appel validé ; en attente de contrôle et à corriger expliqués', async () => {
    donnees.aap = [
      appel('p1', 'Appel proposé', 'proposee'),
      appel('c1', 'Appel à corriger', 'a_corriger', 'Préciser le montant.'),
      appel('v1', 'Appel validé', 'validee'),
    ];
    render(
      <MemoryRouter>
        <FinanceurDashboard />
      </MemoryRouter>,
    );
    const ligne = async (titre: string) =>
      (await screen.findByRole('link', { name: titre })).closest('li') as HTMLElement;

    const proposee = await ligne('Appel proposé');
    expect(within(proposee).getByText('En attente de contrôle')).toBeInTheDocument();
    expect(
      within(proposee).getByText('Visible des candidats après le contrôle de l’administrateur.'),
    ).toBeInTheDocument();
    expect(within(proposee).queryByText('Publié')).toBeNull();

    const aCorriger = await ligne('Appel à corriger');
    expect(within(aCorriger).getByText('À corriger')).toBeInTheDocument();
    expect(within(aCorriger).getByText(/Commentaire de l’administrateur : Préciser le montant\./)).toBeInTheDocument();

    const validee = await ligne('Appel validé');
    expect(within(validee).getByText('Publié')).toBeInTheDocument();
    expect(within(validee).queryByText(/Visible des candidats/)).toBeNull();

    // Compteur : un seul appel publié et visible ; les deux autres nommés dessous
    const titreCarte = screen.getByText('Appels publiés');
    expect(titreCarte.nextElementSibling?.textContent).toBe('1');
    expect(titreCarte.nextElementSibling?.nextElementSibling?.textContent).toBe(
      '0 brouillon, 1 en attente de contrôle, 1 à corriger, 0 clos',
    );
  });
});
