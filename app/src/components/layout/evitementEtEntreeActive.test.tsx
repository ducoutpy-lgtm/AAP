// Changement de page signalé (note du 2026-11-29, application, constat 12, reste) : aucun lien « Aller au contenu » ne
// permettait de sauter l'en-tête et le menu au clavier, et l'entrée active du menu latéral n'était signalée que par sa
// couleur (aucun aria-current), alors que l'en-tête public, fait de NavLink, le pose déjà. Le compte est une doublure.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  compte: {
    currentUser: null as { uid: string } | null,
    userProfile: null as Record<string, unknown> | null,
    logout: () => Promise.resolve(),
  },
}));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => etat.compte }));

import Gabarit from './Gabarit';

const afficher = (adresse: string) =>
  render(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes>
        <Route element={<Gabarit />}>
          <Route path="*" element={<p>Contenu de la page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
  etat.compte.currentUser = null;
  etat.compte.userProfile = null;
});

describe('gabarit : lien d’évitement', () => {
  it('visiteur : « Aller au contenu » mène au contenu principal', () => {
    afficher('/faq');
    expect(screen.getByRole('link', { name: 'Aller au contenu' })).toHaveAttribute('href', '#contenu');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'contenu');
  });

  it('espace connecté : « Aller au contenu », et l’entrée active du menu porte aria-current="page"', () => {
    etat.compte.currentUser = { uid: 'p1' };
    etat.compte.userProfile = {
      userType: 'porteur',
      profileComplete: true,
      email: 'c@test.local',
      subscriptionStatus: 'active',
    };
    afficher('/dashboard/porteur');
    expect(screen.getByRole('link', { name: 'Aller au contenu' })).toHaveAttribute('href', '#contenu');
    const menu = screen.getByRole('complementary');
    expect(within(menu).getByRole('link', { name: 'Tableau de bord' })).toHaveAttribute('aria-current', 'page');
    expect(within(menu).getByRole('link', { name: 'FAQ' })).not.toHaveAttribute('aria-current');
  });
});
