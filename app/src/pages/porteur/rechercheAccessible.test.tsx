// Accessibilité de la recherche (troisième passe du plan niveau A, point 13 de la note du 2026-11-29) : les étiquettes
// visibles des filtres (Recherche, Thématique, Territoire, Financeur, À qui s'adresse l'appel, Type d'appel, Statut)
// n'étaient pas reliées à leur champ ; un lecteur d'écran annonçait sept listes sans nom. Chaque champ est trouvé ici par
// son étiquette, comme le ferait un lecteur d'écran. Firestore, le compte et le journal sont remplacés par des doublures.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const compte = vi.hoisted(() => ({
  currentUser: { uid: 'p1' },
  userProfile: { userType: 'porteur' },
  refreshUserProfile: () => Promise.resolve(),
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => compte }));
vi.mock('../../services/journalService', () => ({ journaliser: vi.fn() }));
vi.mock('../../hooks/useMarquerDemarrage', () => ({ useMarquerDemarrage: vi.fn() }));
vi.mock('../../services/appelsPublies', () => ({ lireAppelsPublies: () => Promise.resolve([]) }));
vi.mock('../../services/favorisService', () => ({
  lireFavoris: () => Promise.resolve(new Set<string>()),
  basculerFavori: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  doc: vi.fn(),
  addDoc: vi.fn(),
  Timestamp: class {},
  getDoc: vi.fn(() => Promise.resolve({ exists: () => false, data: () => ({}) })),
  getDocs: vi.fn(() => Promise.resolve({ docs: [] })),
}));

import SearchAapPage from './SearchAapPage';

describe('recherche : filtres nommés par leur étiquette', () => {
  afterEach(cleanup);

  it('le champ de mots-clés et les six listes de filtres sont trouvés par leur étiquette visible', async () => {
    render(
      <MemoryRouter initialEntries={['/aap/search']}>
        <SearchAapPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Aucun AAP trouvé')).toBeInTheDocument();
    expect(screen.getByLabelText('Recherche')).toHaveAttribute('placeholder', 'Mots-clés...');
    for (const etiquette of [
      'Thématique',
      'Territoire',
      'Financeur',
      "À qui s'adresse l'appel",
      "Type d'appel",
      'Statut',
    ]) {
      expect(screen.getByLabelText(etiquette).tagName).toBe('SELECT');
    }
    // Les deux bornes du budget gardent leur nom propre, sous un groupe nommé « Budget (€) »
    expect(screen.getByRole('group', { name: 'Budget (€)' })).toBeInTheDocument();
    expect(screen.getByLabelText('Budget minimum, en euros')).toBeInTheDocument();
    expect(screen.getByLabelText('Budget maximum, en euros')).toBeInTheDocument();
  });
});
