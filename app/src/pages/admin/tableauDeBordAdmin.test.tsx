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
// collection rend le nom de la collection, query le nom et ses contraintes : getDocs répond les documents de
// etat.donnees pour ce nom, filtrés (where « == »), triés (orderBy, sur une date) et limités (limit) comme Firestore.
// Relecture adverse du 2026-11-29 : la doublure ignorait ces contraintes, la perte du filtre des paiements réussis ou un
// tri inversé de l'activité récente passaient sans qu'aucun test échoue.
type Contrainte =
  | { type: 'where'; champ: string; op: string; valeur: unknown }
  | { type: 'orderBy'; champ: string; sens: string }
  | { type: 'limit'; n: number };
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db: unknown, nom: string) => nom),
  query: vi.fn((nom: string, ...contraintes: Contrainte[]) => ({ nom, contraintes })),
  where: vi.fn((champ: string, op: string, valeur: unknown) => ({ type: 'where', champ, op, valeur })),
  orderBy: vi.fn((champ: string, sens = 'asc') => ({ type: 'orderBy', champ, sens })),
  limit: vi.fn((n: number) => ({ type: 'limit', n })),
  getDocs: vi.fn((requete: string | { nom: string; contraintes: Contrainte[] }) => {
    etat.lectures += 1;
    if (etat.enPanne) return Promise.reject(new Error('unavailable'));
    const { nom, contraintes } = typeof requete === 'string' ? { nom: requete, contraintes: [] } : requete;
    const temps = (v: unknown) => (v as { toDate?: () => Date } | undefined)?.toDate?.().getTime() ?? 0;
    let docs = (etat.donnees[nom] ?? []).map((d, i) => ({ id: `${nom}-${i}`, d }));
    for (const c of contraintes) {
      if (c.type === 'where') {
        if (c.op !== '==') throw new Error(`opérateur non simulé : ${c.op}`);
        docs = docs.filter((x) => x.d[c.champ] === c.valeur);
      } else if (c.type === 'orderBy') {
        const sens = c.sens === 'desc' ? -1 : 1;
        docs = [...docs].sort((a, b) => sens * (temps(a.d[c.champ]) - temps(b.d[c.champ])));
      } else {
        docs = docs.slice(0, c.n);
      }
    }
    return Promise.resolve({ size: docs.length, docs: docs.map((x) => ({ id: x.id, data: () => x.d })) });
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
      // Quatrième compte, le plus ancien : hors des trois derniers comptes de l'activité récente
      { email: 'ancien@exemple.fr', userType: 'admin', createdAt: le('2026-09-01') },
    ],
    aap: [
      { title: 'Appel publié', status: 'published', createdAt: le('2026-11-19') },
      { title: 'Appel proposé', status: 'draft', validation: { statut: 'proposee' }, createdAt: le('2026-11-17') },
      { title: 'Appel rejeté', status: 'archived', validation: { statut: 'a_corriger' }, createdAt: le('2026-11-16') },
      { title: 'Appel ancien', status: 'closed', createdAt: le('2026-08-01') },
    ],
    applications: [{ projectTitle: 'Ateliers équilibre', status: 'submitted', submittedAt: le('2026-11-21') }],
    // Paiement échoué : hors des revenus
    payments: [
      { amount: 12000, status: 'succeeded' },
      { amount: 5000, status: 'failed' },
    ],
  };
});
afterEach(cleanup);

describe('tableau de bord de l’administrateur', () => {
  it('données lues : compteurs, fiches à contrôler, revenus et activité récente', async () => {
    ouvrir();
    expect(await screen.findByRole('heading', { name: 'Tableau de bord Administrateur' })).toBeInTheDocument();
    expect(screen.getByText('Comptes').nextElementSibling).toHaveTextContent('4');
    expect(screen.getByText('1 candidats (établissements) • 1 financeurs')).toBeInTheDocument();
    expect(screen.getByText('Appels publiés').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByText('4 fiches en tout • 1 candidatures reçues')).toBeInTheDocument();
    // La fiche archivée ne compte pas parmi les fiches à contrôler
    expect(screen.getByText('Fiches à contrôler').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: 'Contrôler les fiches' })).toBeEnabled();
    expect(screen.getByText('Abonnements actifs').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByText('Revenus').nextElementSibling).toHaveTextContent('120€');
    // Activité récente : les trois derniers comptes et appels, puis la candidature, du plus récent au plus ancien
    expect(screen.getAllByText(/^Nouvel(le)? /).map((e) => e.textContent)).toEqual([
      'Nouvelle candidature: Ateliers équilibre',
      'Nouvel utilisateur: candidat@exemple.fr (porteur)',
      'Nouvel AAP: Appel publié',
      'Nouvel utilisateur: financeur@exemple.fr (financeur)',
      'Nouvel AAP: Appel proposé',
      'Nouvel AAP: Appel rejeté',
      'Nouvel utilisateur: admin@exemple.fr (admin)',
    ]);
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
