// Pages connectées jamais rendues en test (troisième passe du plan niveau A, point 20, tâche 5.3, 2026-11-29) : le
// tableau de bord de l'administrateur. Rendu nominal (comptes, appels, fiches à contrôler, revenus et activité récente
// calculés d'après les données lues) et lecture en échec (message et « Réessayer », pas des compteurs à zéro ni
// « Aucune activité récente »). Firestore est remplacé par une doublure.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  donnees: {} as Record<string, Record<string, unknown>[]>,
  enPanne: false,
  lectures: 0,
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
// collection et query rendent le nom de la collection : getDocs répond les documents de etat.donnees pour ce nom
// (les filtres, tris et limites des requêtes sont ignorés par la doublure)
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db: unknown, nom: string) => nom),
  query: vi.fn((nom: unknown) => nom),
  where: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
  getDocs: vi.fn((nom: string) => {
    etat.lectures += 1;
    if (etat.enPanne) return Promise.reject(new Error('unavailable'));
    const docs = etat.donnees[nom] ?? [];
    return Promise.resolve({ size: docs.length, docs: docs.map((d, i) => ({ id: `${nom}-${i}`, data: () => d })) });
  }),
}));

import AdminDashboard from './AdminDashboard';

const le = (date: string) => ({ toDate: () => new Date(date) });

const ouvrir = () =>
  render(
    <MemoryRouter>
      <AdminDashboard />
    </MemoryRouter>,
  );

beforeEach(() => {
  etat.enPanne = false;
  etat.donnees = {
    users: [
      { email: 'candidat@exemple.fr', userType: 'porteur', subscriptionStatus: 'trial', createdAt: le('2026-11-20') },
      {
        email: 'financeur@exemple.fr',
        userType: 'financeur',
        subscriptionStatus: 'active',
        createdAt: le('2026-11-18'),
      },
      { email: 'admin@exemple.fr', userType: 'admin', createdAt: le('2026-10-01') },
    ],
    aap: [
      { title: 'Appel publié', status: 'published', createdAt: le('2026-11-19') },
      { title: 'Appel proposé', status: 'draft', validation: { statut: 'proposee' }, createdAt: le('2026-11-17') },
      { title: 'Appel rejeté', status: 'archived', validation: { statut: 'a_corriger' }, createdAt: le('2026-11-16') },
    ],
    applications: [{ projectTitle: 'Ateliers équilibre', status: 'submitted', submittedAt: le('2026-11-21') }],
    payments: [{ amount: 12000, status: 'succeeded' }],
  };
});
afterEach(cleanup);

describe('tableau de bord de l’administrateur', () => {
  it('données lues : compteurs, fiches à contrôler, revenus et activité récente', async () => {
    ouvrir();
    expect(await screen.findByRole('heading', { name: 'Tableau de bord Administrateur' })).toBeInTheDocument();
    expect(screen.getByText('Comptes').nextElementSibling).toHaveTextContent('3');
    expect(screen.getByText('1 candidats (établissements) • 1 financeurs')).toBeInTheDocument();
    expect(screen.getByText('Appels publiés').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByText('3 fiches en tout • 1 candidatures reçues')).toBeInTheDocument();
    // La fiche archivée ne compte pas parmi les fiches à contrôler
    expect(screen.getByText('Fiches à contrôler').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: 'Contrôler les fiches' })).toBeEnabled();
    expect(screen.getByText('Abonnements actifs').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByText('Revenus').nextElementSibling).toHaveTextContent('120€');
    expect(screen.getByText('Nouvel utilisateur: candidat@exemple.fr (porteur)')).toBeInTheDocument();
    expect(screen.getByText('Nouvel AAP: Appel publié')).toBeInTheDocument();
    expect(screen.getByText('Nouvelle candidature: Ateliers équilibre')).toBeInTheDocument();
    expect(screen.queryByText('Aucune activité récente')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('lecture en échec : un message d’erreur, ni compteurs à zéro ni chargement sans fin ; « Réessayer » relit', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.enPanne = true;
    ouvrir();
    expect(await screen.findByRole('alert')).toHaveTextContent(/n'ont pas pu être chargées/);
    expect(screen.queryByText('Aucune activité récente')).toBeNull();
    expect(screen.queryByText('Fiches à contrôler')).toBeNull();
    expect(screen.queryByText('Chargement du tableau de bord...')).toBeNull();
    const avant = etat.lectures;
    etat.enPanne = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('Nouvel AAP: Appel publié')).toBeInTheDocument();
    expect(etat.lectures).toBeGreaterThan(avant);
    erreur.mockRestore();
  });
});
