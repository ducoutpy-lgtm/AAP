// Tableau de bord du candidat, lectures en attente ou en échec (note du 2026-11-29, application, constat 6) : une
// lecture du profil ou des recherches sauvegardées en échec s'affichait « Bienvenue, bienvenue » ou « 0 recherche »,
// et les quatre chiffres montraient 0 tant que les lectures n'étaient pas finies. Attendu : un chargement, puis un
// message avec « Réessayer » qui relance les lectures. Firestore, le compte et la copie des appels sont des doublures.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  profilEnPanne: false,
  recherchesEnPanne: false,
  // Lectures jamais terminées (attente)
  enAttente: false,
  lectures: 0,
  // Compte stable : un nouvel objet à chaque rendu relancerait l'effet sans fin
  compte: { currentUser: { uid: 'p1' } },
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
  getDoc: () => {
    etat.lectures += 1;
    if (etat.enAttente) return new Promise(() => {});
    if (etat.profilEnPanne) return Promise.reject(new Error('unavailable'));
    return Promise.resolve({ exists: () => true, data: () => ({ structureName: 'EHPAD Les Tilleuls' }) });
  },
  getDocs: (cible: { nom: string }) => {
    etat.lectures += 1;
    if (etat.enAttente) return new Promise(() => {});
    if (cible.nom === 'savedSearches' && etat.recherchesEnPanne) return Promise.reject(new Error('unavailable'));
    const docs = cible.nom === 'savedSearches' ? [{ id: 's1' }, { id: 's2' }] : [];
    return Promise.resolve({ docs: docs.map((d) => ({ id: d.id, data: () => ({}) })), size: docs.length });
  },
}));

import PorteurDashboard from './PorteurDashboard';

const afficher = () =>
  render(
    <MemoryRouter>
      <PorteurDashboard />
    </MemoryRouter>,
  );

beforeEach(() => {
  etat.profilEnPanne = false;
  etat.recherchesEnPanne = false;
  etat.enAttente = false;
  etat.lectures = 0;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PorteurDashboard : chargement et lectures en échec', () => {
  it('lectures en cours : aucun « 0 » affiché', () => {
    etat.enAttente = true;
    afficher();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
    expect(screen.queryByText('Recherches sauvegardées')).not.toBeInTheDocument();
  });

  it('recherches sauvegardées illisibles : « Réessayer », pas « 0 », et la relance relit', async () => {
    etat.recherchesEnPanne = true;
    afficher();
    const bouton = await screen.findByRole('button', { name: 'Réessayer' });
    expect(screen.queryByText('Recherches sauvegardées')).not.toBeInTheDocument();
    const lecturesAvant = etat.lectures;
    etat.recherchesEnPanne = false;
    fireEvent.click(bouton);
    expect(await screen.findByText('Recherches sauvegardées')).toBeInTheDocument();
    expect(etat.lectures).toBeGreaterThan(lecturesAvant);
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('profil illisible : « Réessayer », pas « Bienvenue, bienvenue »', async () => {
    etat.profilEnPanne = true;
    afficher();
    expect(await screen.findByRole('button', { name: 'Réessayer' })).toBeInTheDocument();
    expect(screen.queryByText(/Bienvenue, bienvenue/)).not.toBeInTheDocument();
  });

  it('tout est lu : nom de la structure et chiffres', async () => {
    afficher();
    expect(await screen.findByText('Bienvenue, EHPAD Les Tilleuls')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
  });
});
