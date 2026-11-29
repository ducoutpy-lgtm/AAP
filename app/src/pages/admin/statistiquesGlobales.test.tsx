// Pages connectées jamais rendues en test (troisième passe du plan niveau A, point 20, tâche 5.3, 2026-11-29) : les
// statistiques globales de l'administrateur. Rendu nominal (indicateurs et évolution sur six mois calculés d'après les
// données lues) et lecture en échec (message et « Réessayer », pas un chargement sans fin). Firestore est remplacé par
// une doublure ; la date du jour est fixée au 15 novembre 2026 pour que « ce mois » et les six mois ne dépendent pas du
// jour où le test tourne (seule Date est simulée : les attentes de Testing Library gardent les vrais minuteurs).
// Quota de lectures (note du 2026-11-29, point 1) : la doublure note les collections lues en entier par getDocs ; les
// appels et les candidatures sont comptés par getCountFromServer.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  donnees: {} as Record<string, Record<string, unknown>[]>,
  enPanne: false,
  lectures: 0,
  // Collections lues en entier par getDocs (chaque document lu compte dans le quota)
  luesEnEntier: [] as string[],
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
// collection rend le nom de la collection, query le nom et ses filtres : getDocs répond les documents de etat.donnees
// pour ce nom, filtrés comme Firestore (« == », « >= », « < » ; dates comparées en millisecondes) ; getCountFromServer
// compte les mêmes documents sans les rendre
type Filtre = { champ: string; op: string; valeur: unknown };
type Requete = string | { nom: string; filtres: Filtre[] };
const ms = (v: unknown) =>
  typeof (v as Date | undefined)?.getTime === 'function'
    ? (v as Date).getTime()
    : ((v as { toDate?: () => Date } | undefined)?.toDate?.().getTime() ?? null);
const passe = (d: Record<string, unknown>, f: Filtre) => {
  if (f.op === '==') return d[f.champ] === f.valeur;
  const [a, b] = [ms(d[f.champ]), ms(f.valeur)];
  if (a === null || b === null) return false;
  if (f.op === '>=') return a >= b;
  if (f.op === '<') return a < b;
  throw new Error(`opérateur non simulé : ${f.op}`);
};
const repondre = (requete: Requete) => {
  const { nom, filtres } = typeof requete === 'string' ? { nom: requete, filtres: [] } : requete;
  return { nom, filtres, docs: (etat.donnees[nom] ?? []).filter((d) => filtres.every((f) => passe(d, f))) };
};
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db: unknown, nom: string) => nom),
  query: vi.fn((nom: string, ...filtres: Filtre[]) => ({ nom, filtres })),
  where: vi.fn((champ: string, op: string, valeur: unknown) => ({ champ, op, valeur })),
  getDocs: vi.fn((requete: Requete) => {
    etat.lectures += 1;
    if (etat.enPanne) return Promise.reject(new Error('unavailable'));
    const { nom, filtres, docs } = repondre(requete);
    if (filtres.length === 0) etat.luesEnEntier.push(nom);
    return Promise.resolve({ size: docs.length, docs: docs.map((d, i) => ({ id: `${nom}-${i}`, data: () => d })) });
  }),
  getCountFromServer: vi.fn((requete: Requete) => {
    etat.lectures += 1;
    if (etat.enPanne) return Promise.reject(new Error('unavailable'));
    return Promise.resolve({ data: () => ({ count: repondre(requete).docs.length }) });
  }),
}));

import GlobalStatisticsPage from './GlobalStatisticsPage';

const le = (date: string) => ({ toDate: () => new Date(date) });

const ouvrir = () =>
  render(
    <MemoryRouter>
      <GlobalStatisticsPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-15T12:00:00'));
  etat.enPanne = false;
  etat.luesEnEntier = [];
  etat.donnees = {
    users: [
      { userType: 'porteur', subscriptionStatus: 'trial', createdAt: le('2026-11-03T10:00:00') },
      {
        userType: 'financeur',
        subscriptionStatus: 'active',
        subscriptionPlan: 'pro',
        createdAt: le('2026-09-10T10:00:00'),
      },
      { userType: 'porteur', subscriptionStatus: 'cancelled', createdAt: le('2026-06-01T10:00:00') },
    ],
    aap: [
      { status: 'published', createdAt: le('2026-11-02T10:00:00') },
      { status: 'published', createdAt: le('2026-10-02T10:00:00') },
      { status: 'draft', createdAt: le('2026-10-05T10:00:00') },
    ],
    applications: [
      { status: 'accepted', submittedAt: le('2026-11-04T10:00:00') },
      { status: 'submitted', submittedAt: le('2026-08-04T10:00:00') },
    ],
    payments: [
      { status: 'succeeded', amount: 4500, paidAt: le('2026-11-05T10:00:00') },
      { status: 'succeeded', amount: 3000, paidAt: le('2026-10-05T10:00:00') },
    ],
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('statistiques globales de l’administrateur', () => {
  it('données lues : indicateurs et évolution sur six mois', async () => {
    const { container } = ouvrir();
    expect(await screen.findByRole('heading', { name: 'Statistiques Globales' })).toBeInTheDocument();
    expect(screen.getByText('Utilisateurs totaux').parentElement?.nextElementSibling).toHaveTextContent('3');
    expect(screen.getByText('+1 ce mois')).toBeInTheDocument();
    expect(screen.getByText('AAP publiés').parentElement?.nextElementSibling).toHaveTextContent('2');
    expect(screen.getByText('sur 3 total')).toBeInTheDocument();
    expect(screen.getByText('1 acceptées')).toBeInTheDocument();
    expect(screen.getByText('75€')).toBeInTheDocument();
    expect(screen.getByText('45€ ce mois')).toBeInTheDocument();
    // Un abonné payant sur deux comptes non résiliés
    expect(screen.getByText('50.0%')).toBeInTheDocument();
    // Six mois, de juin à novembre : un compte créé en juin, en septembre et en novembre
    expect(container.querySelectorAll('[title="1 utilisateurs"]')).toHaveLength(3);
    expect(container.querySelectorAll('[title="0 utilisateurs"]')).toHaveLength(3);
    expect(container.querySelectorAll('[title="2 AAP"]')).toHaveLength(1);
    expect(container.querySelectorAll('[title="45€"]')).toHaveLength(1);
    expect(container.querySelectorAll('[title="30€"]')).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // Quota de lectures (note du 2026-11-29, point 1) : la page lisait toutes les fiches (un millier) et toutes les
  // candidatures pour les compter. Restent lus tous les comptes (taux de conversion : abonné actif avec une offre, que
  // Firestore ne sait pas compter sans index composé) et les paiements réussis, dont il faut les sommes.
  it('appels et candidatures comptés par agrégat, mêmes chiffres : seuls les comptes lus en entier', async () => {
    etat.donnees.aap.push(
      // Fiche du 1er octobre à minuit (borne incluse) et fiche sans date de création (jamais comptée dans un mois)
      { status: 'closed', createdAt: le('2026-10-01T00:00:00') },
      { status: 'published' },
    );
    etat.donnees.applications.push({ status: 'accepted', submittedAt: le('2026-09-30T23:59:00') }, { status: 'draft' });
    const { container } = ouvrir();
    expect(await screen.findByRole('heading', { name: 'Statistiques Globales' })).toBeInTheDocument();
    expect(screen.getByText('AAP publiés').parentElement?.nextElementSibling).toHaveTextContent('3');
    expect(screen.getByText('sur 5 total')).toBeInTheDocument();
    expect(screen.getAllByText('Candidatures')[0].parentElement?.nextElementSibling).toHaveTextContent('4');
    expect(screen.getByText('2 acceptées')).toBeInTheDocument();
    // Octobre : trois fiches ; novembre : une ; août, septembre et novembre : une candidature chacun
    expect(container.querySelectorAll('[title="3 AAP"]')).toHaveLength(1);
    expect(container.querySelectorAll('[title="1 AAP"]')).toHaveLength(1);
    expect(container.querySelectorAll('[title="1 candidatures"]')).toHaveLength(3);
    expect(etat.luesEnEntier).toEqual(['users']);
  });

  it('lecture en échec : un message d’erreur, pas un chargement sans fin ; « Réessayer » relit', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.enPanne = true;
    ouvrir();
    expect(await screen.findByRole('alert')).toHaveTextContent(/n'ont pas pu être chargées/);
    expect(screen.queryByText('Chargement des statistiques...')).toBeNull();
    const avant = etat.lectures;
    etat.enPanne = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('heading', { name: 'Statistiques Globales' })).toBeInTheDocument();
    expect(etat.lectures).toBeGreaterThan(avant);
    erreur.mockRestore();
  });
});
