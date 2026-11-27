// Écran Abonnement (décision du 2026-11-24 « Le garder », plan niveau A, lot 3.7) : le paiement n'est pas branché (fonctions
// serveur non déployées) ; l'écran le dit, et les boutons d'abonnement ne lancent pas un appel voué à l'échec.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const compte = vi.hoisted(() => ({
  // Essai en cours : fin dans trois jours (une fin à « maintenant » est déjà passée au rendu, essai imposé du 2026-11-27)
  userProfile: { userType: 'porteur', subscriptionStatus: 'trial', trialEndsAt: new Date(Date.now() + 3 * 86_400_000) },
}));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => compte }));
vi.mock('../../config/firebase', () => ({ functions: {} }));
vi.mock('firebase/functions', () => ({ httpsCallable: vi.fn() }));
vi.mock('@stripe/stripe-js', () => ({ loadStripe: vi.fn(() => Promise.resolve(null)) }));
vi.mock('@stripe/stripe-js/pure', () => ({ loadStripe: vi.fn(() => Promise.resolve(null)) }));

import SelectPlanPage from './SelectPlanPage';

describe('écran Abonnement', () => {
  afterEach(cleanup);

  it('mention « paiement bientôt disponible » et boutons d’abonnement inactifs ; l’essai reste accessible', () => {
    render(
      <MemoryRouter>
        <SelectPlanPage />
      </MemoryRouter>,
    );
    expect(screen.getAllByText(/Paiement bientôt disponible/).length).toBeGreaterThan(0);
    const abonnements = screen.getAllByRole('button', { name: /Paiement bientôt disponible/ });
    expect(abonnements).toHaveLength(2);
    for (const bouton of abonnements) expect(bouton).toBeDisabled();
    expect(screen.getByRole('button', { name: "Continuer avec la période d'essai" })).toBeEnabled();
  });

  // Essai de 14 jours imposé (troisième passe, point 8, 2026-11-27) : la garde renvoie ici un essai terminé ; la page
  // disait « en cours » et proposait de continuer l'essai, ce qui renvoyait aussitôt ici
  it('essai terminé : la page le dit et ne propose plus de continuer l’essai', () => {
    compte.userProfile = {
      userType: 'porteur',
      subscriptionStatus: 'trial',
      trialEndsAt: new Date('2026-11-20T10:00:00'),
    };
    render(
      <MemoryRouter>
        <SelectPlanPage />
      </MemoryRouter>,
    );
    expect(screen.getByText("Votre période d'essai s'est terminée le 20/11/2026.")).toBeInTheDocument();
    expect(screen.queryByText("Votre période d'essai est en cours")).toBeNull();
    expect(screen.queryByRole('button', { name: "Continuer avec la période d'essai" })).toBeNull();
  });
});
