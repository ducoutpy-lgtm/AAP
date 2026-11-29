// Page Mon profil (point 7 de la note du 2026-11-29) : une lecture du profil de structure en échec (réseau coupé, quota
// épuisé) laissait le profil vide ; la page renvoyait alors vers /complete-profile, le parcours d'intégration, comme
// pour un profil jamais rempli, sans proposer de réessayer. Le formulaire et les cartes sont remplacés par des doublures.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  profil: { structureName: 'EHPAD des Tilleuls' } as Record<string, unknown> | null,
  enPanne: false,
  // Objets stables d'un rendu à l'autre, comme ceux du vrai contexte : la page relit son profil quand ils changent
  compte: {
    currentUser: { uid: 'p1' },
    userProfile: {
      uid: 'p1',
      email: 'p1@test.local',
      userType: 'porteur',
      profileComplete: true,
      subscriptionStatus: 'trial',
    },
    loading: false,
  },
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => etat.compte }));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn(() =>
    etat.enPanne
      ? Promise.reject(Object.assign(new Error('Lecture impossible'), { code: 'unavailable' }))
      : Promise.resolve({ exists: () => etat.profil !== null, data: () => etat.profil }),
  ),
}));
vi.mock('./CompletePorteurProfile', () => ({
  default: ({ profilExistant }: { profilExistant: { structureName: string } }) => (
    <p>Formulaire de {profilExistant.structureName}</p>
  ),
}));
vi.mock('./CompleteFinanceurProfile', () => ({ default: () => null }));
vi.mock('../../components/profil/TextesReutilisablesCarte', () => ({ TextesReutilisablesCarte: () => null }));
vi.mock('../../components/profil/PreferenceCourrielCarte', () => ({ PreferenceCourrielCarte: () => null }));
vi.mock('../../services/exportService', () => ({ exporterMesDonnees: vi.fn() }));
vi.mock('../../services/suppressionService', () => ({ supprimerMonCompte: vi.fn() }));

import ProfilPage from './ProfilPage';

const ouvrir = () =>
  render(
    <MemoryRouter initialEntries={['/profil']}>
      <Routes>
        <Route path="/profil" element={<ProfilPage />} />
        <Route path="/complete-profile" element={<p>Parcours d’intégration</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe('Mon profil : lecture du profil de structure', () => {
  beforeEach(() => {
    etat.profil = { structureName: 'EHPAD des Tilleuls' };
    etat.enPanne = false;
  });
  afterEach(cleanup);

  it('profil lu : le formulaire pré-rempli s’affiche', async () => {
    ouvrir();
    expect(await screen.findByText('Formulaire de EHPAD des Tilleuls')).toBeInTheDocument();
  });

  it('profil absent : renvoi vers le parcours d’intégration, sans message d’erreur', async () => {
    etat.profil = null;
    ouvrir();
    expect(await screen.findByText('Parcours d’intégration')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('lecture en échec : un message d’erreur avec « Réessayer », pas le parcours d’intégration ; « Réessayer » relit', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.enPanne = true;
    ouvrir();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Parcours d’intégration')).toBeNull();
    etat.enPanne = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('Formulaire de EHPAD des Tilleuls')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    erreur.mockRestore();
  });
});
