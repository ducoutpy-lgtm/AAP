// Dates des candidatures du candidat (note du 2026-11-29, application, constat 17) : le tableau de bord et Mes
// candidatures redéfinissaient localement le type des candidatures, avec des dates toujours Timestamp, et triaient par
// .toMillis(). Le type partagé Application admet aussi une Date (Timestamp | Date) : une date JavaScript faisait
// échouer le tri. Les deux pages lisent désormais les dates par enDate. Firestore et le compte sont des doublures.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  compte: { currentUser: { uid: 'p1' } },
  // Deux candidatures envoyées, la plus ancienne d'abord, l'une datée par une Date, l'autre par un Timestamp
  candidatures: [
    {
      id: 'c1',
      aapId: 'a1',
      aapTitle: 'Appel A',
      projectTitle: 'Projet ancien',
      status: 'submitted',
      submittedAt: new Date(2026, 10, 1),
    },
    {
      id: 'c2',
      aapId: 'a2',
      aapTitle: 'Appel B',
      projectTitle: 'Projet récent',
      status: 'submitted',
      submittedAt: { toDate: () => new Date(2026, 10, 20), toMillis: () => new Date(2026, 10, 20).getTime() },
    },
  ],
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => etat.compte }));
vi.mock('../../components/demarrage/ListeDemarrage', () => ({ ListeDemarrage: () => null }));
vi.mock('../../services/appelsPublies', () => ({ lireAppelsPublies: () => Promise.resolve([]) }));
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nom: string) => ({ nom }),
  query: (cible: { nom: string }) => cible,
  where: vi.fn(),
  doc: (_db: unknown, nom: string) => ({ nom }),
  Timestamp: class {},
  getDoc: () => Promise.resolve({ exists: () => false, data: () => ({}) }),
  getDocs: (cible: { nom: string }) => {
    const docs = cible.nom === 'applications' ? etat.candidatures : [];
    return Promise.resolve({ docs: docs.map((d) => ({ id: d.id, data: () => d })), size: docs.length });
  },
}));

import PorteurDashboard from './PorteurDashboard';
import MyApplicationsPage from './MyApplicationsPage';

const afficher = (page: JSX.Element) => render(<MemoryRouter>{page}</MemoryRouter>);
const ordre = () => screen.getAllByText(/^Projet /).map((e) => e.textContent);

afterEach(cleanup);

describe('candidatures datées par une Date ou un Timestamp', () => {
  it('tableau de bord : la plus récente d’abord', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    afficher(<PorteurDashboard />);
    await screen.findByText('Projet récent');
    expect(ordre()).toEqual(['Projet récent', 'Projet ancien']);
  });

  it('Mes candidatures : la plus récente d’abord, avec sa date', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    afficher(<MyApplicationsPage />);
    await screen.findByText('Projet récent');
    expect(ordre()).toEqual(['Projet récent', 'Projet ancien']);
    expect(screen.getByText('01/11/2026')).toBeInTheDocument();
    expect(screen.getByText('20/11/2026')).toBeInTheDocument();
  });
});
