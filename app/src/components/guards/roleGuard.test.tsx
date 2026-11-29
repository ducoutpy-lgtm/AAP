// Garde de rôle (point 14 de la note du 2026-11-29 : « tester les gardes de rôle ») : aucun test ne la rendait. Un
// compte d'un autre rôle est renvoyé vers son propre tableau de bord, sans voir la page ; un compte sans profil va
// compléter son profil ; pendant le chargement du compte, la page n'est pas montrée.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { UserType } from '../../types';

const compte = vi.hoisted(() => ({
  etat: { userProfile: null as { userType: string } | null, loading: false },
}));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => compte.etat }));

import { RoleGuard } from './RoleGuard';

const ouvrir = (roles: UserType[]) =>
  render(
    <MemoryRouter initialEntries={['/espace']}>
      <Routes>
        <Route
          path="/espace"
          element={
            <RoleGuard allowedRoles={roles}>
              <p>Page réservée</p>
            </RoleGuard>
          }
        />
        <Route path="/dashboard/porteur" element={<p>Tableau de bord du candidat</p>} />
        <Route path="/dashboard/financeur" element={<p>Tableau de bord du financeur</p>} />
        <Route path="/admin" element={<p>Tableau de bord de l’administrateur</p>} />
        <Route path="/complete-profile" element={<p>Profil à compléter</p>} />
      </Routes>
    </MemoryRouter>,
  );

const compteDe = (userType: UserType) => {
  compte.etat = { userProfile: { userType }, loading: false };
};

afterEach(cleanup);

describe('garde de rôle', () => {
  it('rôle admis : la page s’affiche', () => {
    for (const [role, roles] of [
      ['porteur', ['porteur']],
      ['financeur', ['financeur']],
      ['admin', ['admin']],
      ['admin', ['financeur', 'admin']],
      ['financeur', ['financeur', 'admin']],
    ] as [UserType, UserType[]][]) {
      compteDe(role);
      ouvrir(roles);
      expect(screen.getByText('Page réservée')).toBeInTheDocument();
      cleanup();
    }
  });

  it.each([
    ['porteur', ['financeur'], 'Tableau de bord du candidat'],
    ['porteur', ['admin'], 'Tableau de bord du candidat'],
    ['porteur', ['financeur', 'admin'], 'Tableau de bord du candidat'],
    ['financeur', ['porteur'], 'Tableau de bord du financeur'],
    ['financeur', ['admin'], 'Tableau de bord du financeur'],
    ['admin', ['porteur'], 'Tableau de bord de l’administrateur'],
    ['admin', ['financeur'], 'Tableau de bord de l’administrateur'],
  ] as [UserType, UserType[], string][])(
    'compte %s sur une page réservée à %j : renvoyé vers « %s », page non montrée',
    (role, roles, destination) => {
      compteDe(role);
      ouvrir(roles);
      expect(screen.getByText(destination)).toBeInTheDocument();
      expect(screen.queryByText('Page réservée')).toBeNull();
    },
  );

  it('compte sans profil : vers le profil à compléter, page non montrée', () => {
    compte.etat = { userProfile: null, loading: false };
    ouvrir(['porteur']);
    expect(screen.getByText('Profil à compléter')).toBeInTheDocument();
    expect(screen.queryByText('Page réservée')).toBeNull();
  });

  it('compte en cours de chargement : ni la page ni une redirection', () => {
    compte.etat = { userProfile: { userType: 'financeur' }, loading: true };
    ouvrir(['porteur']);
    expect(screen.queryByText('Page réservée')).toBeNull();
    expect(screen.queryByText('Tableau de bord du financeur')).toBeNull();
  });
});
