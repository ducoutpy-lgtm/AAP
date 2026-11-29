// Lectures des fiches publiées par les pages du candidat (troisième passe du plan niveau A, point 2 de la note du
// 2026-11-29, choix D10) : la recherche, le tableau de bord et les recommandations relisaient toute la collection « aap »
// à chaque ouverture. Elles partagent maintenant une copie gardée en mémoire pendant la session du navigateur
// (services/appelsPublies.ts) : une seule lecture pour plusieurs ouvertures, relue après sa durée de vie, jamais une
// erreur gardée. Firestore, le compte et le journal sont remplacés par des doublures ; getDocs compte les lectures
// de la collection « aap ».
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  compte: {
    currentUser: { uid: 'p1' },
    userProfile: { userType: 'porteur' },
    refreshUserProfile: () => Promise.resolve(),
  },
  lecturesAppels: 0,
  enPanne: false,
  appels: [] as Record<string, unknown>[],
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => etat.compte }));
vi.mock('../../services/journalService', () => ({ journaliser: vi.fn() }));
vi.mock('../../hooks/useMarquerDemarrage', () => ({ useMarquerDemarrage: vi.fn() }));
vi.mock('../../components/demarrage/ListeDemarrage', () => ({ ListeDemarrage: () => null }));
vi.mock('../../services/favorisService', () => ({
  lireFavoris: () => Promise.resolve(new Set<string>()),
  basculerFavori: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nom: string) => ({ nom }),
  query: (cible: { nom: string }) => cible,
  where: vi.fn(),
  orderBy: vi.fn(),
  doc: vi.fn(),
  addDoc: vi.fn(),
  Timestamp: { fromDate: (d: Date) => d, now: () => new Date() },
  getDoc: () => Promise.resolve({ exists: () => false, data: () => ({}) }),
  getDocs: (cible: { nom: string }) => {
    if (cible.nom !== 'aap') return Promise.resolve({ docs: [], size: 0, empty: true });
    etat.lecturesAppels += 1;
    if (etat.enPanne) return Promise.reject(new Error('unavailable'));
    const docs = etat.appels.map((a) => ({ id: a.id as string, data: () => a }));
    return Promise.resolve({ docs, size: docs.length });
  },
}));

import SearchAapPage from './SearchAapPage';
import PorteurDashboard from './PorteurDashboard';
import RecommendationsPage from './RecommendationsPage';
import { DUREE_CACHE_MS, viderCacheAppels } from '../../services/appelsPublies';

const APPEL = {
  id: 'a1',
  title: 'Appel publié et validé',
  description: 'Description',
  status: 'published',
  financeurId: 'scraped',
  financeurName: 'ARS Test',
  validation: { statut: 'validee', commentaire: '', date: '2026-11-20', par: 'claude-haiku-5-5' },
  publishedAt: new Date(Date.UTC(2026, 10, 20)),
  deadline: null,
  territoriesEligible: ['france'],
  sectorsTargeted: [],
  views: 0,
};

// Une ouverture de page : rendue, attendue jusqu'à l'affichage de l'appel, puis quittée
const ouvrirLaRecherche = async () => {
  render(
    <MemoryRouter initialEntries={['/aap/search']}>
      <SearchAapPage />
    </MemoryRouter>,
  );
  expect(await screen.findByText('Appel publié et validé')).toBeInTheDocument();
  cleanup();
};

beforeEach(() => {
  viderCacheAppels();
  etat.lecturesAppels = 0;
  etat.enPanne = false;
  etat.appels = [APPEL];
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('fiches publiées lues une fois par session', () => {
  it('deux ouvertures de la recherche dans la même session ne lisent la collection qu’une fois', async () => {
    await ouvrirLaRecherche();
    await ouvrirLaRecherche();
    expect(etat.lecturesAppels).toBe(1);
  });

  it('le tableau de bord et les recommandations ouverts après la recherche ne relisent pas la collection', async () => {
    await ouvrirLaRecherche();
    render(
      <MemoryRouter>
        <PorteurDashboard />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Appel publié et validé')).toBeInTheDocument();
    cleanup();
    render(
      <MemoryRouter>
        <RecommendationsPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Appels recommandés pour votre structure')).toBeInTheDocument();
    expect(etat.lecturesAppels).toBe(1);
  });

  it('une ouverture après la durée de vie de la copie relit la collection', async () => {
    const reel = Date.now();
    const horloge = vi.spyOn(Date, 'now').mockReturnValue(reel);
    await ouvrirLaRecherche();
    horloge.mockReturnValue(reel + DUREE_CACHE_MS - 1);
    await ouvrirLaRecherche();
    expect(etat.lecturesAppels).toBe(1);
    horloge.mockReturnValue(reel + DUREE_CACHE_MS);
    await ouvrirLaRecherche();
    expect(etat.lecturesAppels).toBe(2);
  });

  it('une lecture en échec n’est pas gardée : « Réessayer » et l’ouverture suivante relisent', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.enPanne = true;
    render(
      <MemoryRouter initialEntries={['/aap/search']}>
        <SearchAapPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(/n'ont pas pu être chargées/);
    // Toujours en panne : « Réessayer » relit au lieu de rendre l'échec gardé
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await vi.waitFor(() => expect(etat.lecturesAppels).toBe(2));
    cleanup();
    etat.enPanne = false;
    await ouvrirLaRecherche();
    expect(etat.lecturesAppels).toBe(3);
  });
});
