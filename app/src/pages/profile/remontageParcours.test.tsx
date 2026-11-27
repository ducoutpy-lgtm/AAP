// Fin du parcours d'intégration (parcours du 2026-11-27 sur les émulateurs, changement diagnostic-public, tâche 6.2) :
// après la navigation vers la recherche filtrée, la page CompleteProfile était montée de nouveau, perdait sa mémoire
// « profil complet à l'arrivée » et envoyait au tableau de bord (relevé de l'historique : replaceState
// /dashboard/porteur depuis CompleteProfile.tsx). Une marque « parcours tout juste terminé », hors du composant, survit
// à ce remontage.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ userProfile: { userType: 'porteur', profileComplete: true }, loading: false }),
}));
vi.mock('../onboarding/ParcoursIntegrationPage', () => ({ default: () => <p>Parcours</p> }));

import CompleteProfile from './CompleteProfile';
import { noterFinDuParcours, oublierFinDuParcours } from '../../utils/finDuParcours';

const ouvrir = () =>
  render(
    <MemoryRouter initialEntries={['/complete-profile']}>
      <Routes>
        <Route path="/complete-profile" element={<CompleteProfile />} />
        <Route path="/dashboard/porteur" element={<p>Tableau de bord</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe('CompleteProfile monté de nouveau à la fin du parcours', () => {
  afterEach(() => {
    cleanup();
    oublierFinDuParcours();
  });

  it('parcours tout juste terminé : pas d’envoi au tableau de bord', () => {
    noterFinDuParcours();
    ouvrir();
    expect(screen.queryByText('Tableau de bord')).toBeNull();
  });

  it('profil déjà complet à l’arrivée, sans parcours terminé : tableau de bord, comme avant', () => {
    ouvrir();
    expect(screen.getByText('Tableau de bord')).toBeInTheDocument();
  });
});
