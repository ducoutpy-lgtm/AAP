// Garde d'abonnement (troisième passe du plan niveau A, point 8, décision « L'imposer maintenant » de Monsieur DUCOUT du
// 2026-11-27) : l'essai de 14 jours n'était appliqué nulle part ; un compte en essai dont la date de fin est passée va
// vers les offres. Un administrateur, ou un essai sans date de fin connue, garde l'accès.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const compte = vi.hoisted(() => ({ profil: {} as Record<string, unknown> }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ userProfile: compte.profil, loading: false }) }));

import { SubscriptionGuard } from './SubscriptionGuard';

const jours = (n: number) => new Date(Date.now() + n * 86_400_000);
const ouvrir = (profil: Record<string, unknown>) => {
  compte.profil = profil;
  render(
    <MemoryRouter initialEntries={['/espace']}>
      <Routes>
        <Route
          path="/espace"
          element={
            <SubscriptionGuard>
              <p>Espace ouvert</p>
            </SubscriptionGuard>
          }
        />
        <Route path="/abonnement/choisir" element={<p>Page des offres</p>} />
      </Routes>
    </MemoryRouter>,
  );
};

describe('garde d’abonnement et essai de 14 jours', () => {
  afterEach(cleanup);

  it('essai terminé : vers les offres', () => {
    ouvrir({ userType: 'porteur', subscriptionStatus: 'trial', trialEndsAt: jours(-1) });
    expect(screen.getByText('Page des offres')).toBeInTheDocument();
  });

  it('essai en cours, abonnement actif, administrateur ou essai sans date : accès gardé', () => {
    for (const profil of [
      { userType: 'porteur', subscriptionStatus: 'trial', trialEndsAt: jours(3) },
      { userType: 'financeur', subscriptionStatus: 'active' },
      { userType: 'admin', subscriptionStatus: 'trial', trialEndsAt: jours(-30) },
      { userType: 'porteur', subscriptionStatus: 'trial' },
    ]) {
      ouvrir(profil);
      expect(screen.getByText('Espace ouvert')).toBeInTheDocument();
      cleanup();
    }
  });
});
