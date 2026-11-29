// Changement de page signalé (note du 2026-11-29, application, constat 12, reste) : aucun lien « Aller au contenu » ne
// permettait de sauter l'en-tête et le menu au clavier, et l'entrée active du menu latéral n'était signalée que par sa
// couleur (aucun aria-current), alors que l'en-tête public, fait de NavLink, le pose déjà. Le compte est une doublure.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

  // Relecture du 2026-11-29, constat 8 : l'ancre native ajoutait une entrée d'historique sans état à chaque activation ;
  // « Retour » revenait sur la même page puis ne faisait plus rien, et l'état de navigation (filtres de la recherche,
  // page demandée avant la connexion, confirmation d'envoi) était perdu. Le lien place le focus sans naviguer.
  it('activer « Aller au contenu » place le focus sur le contenu, sans navigation ni changement d’adresse', () => {
    afficher('/faq');
    const avant = window.location.href;
    const lien = screen.getByRole('link', { name: 'Aller au contenu' });
    // fireEvent rend false quand la page a annulé l'action par défaut du lien (pas de navigation vers #contenu)
    expect(fireEvent.click(lien)).toBe(false);
    expect(screen.getByRole('main')).toHaveFocus();
    expect(window.location.href).toBe(avant);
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
