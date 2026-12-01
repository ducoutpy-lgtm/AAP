// Pages connectées jamais rendues en test (troisième passe du plan niveau A, point 20, tâche 5.3, 2026-11-29) : le
// tableau de bord de l'administrateur. Rendu nominal (comptes, appels, fiches à contrôler, revenus et activité récente
// calculés d'après les données lues) et lecture en échec (message et « Réessayer », pas des compteurs à zéro ni
// « Aucune activité récente »). Firestore est remplacé par une doublure. Quota de lectures (note du 2026-11-29, point 1) :
// la doublure note chaque lecture de documents sans limite, les compteurs passent par getCountFromServer.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  donnees: {} as Record<string, Record<string, unknown>[]>,
  enPanne: false,
  lectures: 0,
  // Collections lues par getDocs sans limite (chaque document lu compte dans le quota) et comptages par agrégat
  sansLimite: [] as string[],
  comptages: 0,
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
// collection rend le nom de la collection, query le nom et ses contraintes : getDocs répond les documents de
// etat.donnees pour ce nom, filtrés (where « == »), triés (orderBy, sur une date) et limités (limit) comme Firestore.
// Relecture adverse du 2026-11-29 : la doublure ignorait ces contraintes, la perte du filtre des paiements réussis ou un
// tri inversé de l'activité récente passaient sans qu'aucun test échoue. getCountFromServer compte les mêmes documents
// (filtres « == » et « in »), sans les lire.
type Contrainte =
  | { type: 'where'; champ: string; op: string; valeur: unknown }
  | { type: 'orderBy'; champ: string; sens: string }
  | { type: 'limit'; n: number };
type Requete = string | { nom: string; contraintes: Contrainte[] };
const temps = (v: unknown) => (v as { toDate?: () => Date } | undefined)?.toDate?.().getTime() ?? 0;
// Champ éventuellement imbriqué (« validation.statut »)
const valeur = (d: Record<string, unknown>, champ: string) =>
  champ.split('.').reduce<unknown>((v, cle) => (v as Record<string, unknown> | undefined)?.[cle], d);
const repondre = (requete: Requete) => {
  const { nom, contraintes } = typeof requete === 'string' ? { nom: requete, contraintes: [] } : requete;
  let docs = (etat.donnees[nom] ?? []).map((d, i) => ({ id: `${nom}-${i}`, d }));
  for (const c of contraintes) {
    if (c.type === 'where') {
      if (c.op === '==') docs = docs.filter((x) => valeur(x.d, c.champ) === c.valeur);
      else if (c.op === 'in') docs = docs.filter((x) => (c.valeur as unknown[]).includes(valeur(x.d, c.champ)));
      else throw new Error(`opérateur non simulé : ${c.op}`);
    } else if (c.type === 'orderBy') {
      const sens = c.sens === 'desc' ? -1 : 1;
      docs = [...docs].sort((a, b) => sens * (temps(a.d[c.champ]) - temps(b.d[c.champ])));
    } else {
      docs = docs.slice(0, c.n);
    }
  }
  return { nom, borne: contraintes.some((c) => c.type === 'limit'), docs };
};
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db: unknown, nom: string) => nom),
  query: vi.fn((nom: string, ...contraintes: Contrainte[]) => ({ nom, contraintes })),
  where: vi.fn((champ: string, op: string, valeur: unknown) => ({ type: 'where', champ, op, valeur })),
  orderBy: vi.fn((champ: string, sens = 'asc') => ({ type: 'orderBy', champ, sens })),
  limit: vi.fn((n: number) => ({ type: 'limit', n })),
  getDocs: vi.fn((requete: Requete) => {
    etat.lectures += 1;
    if (etat.enPanne) return Promise.reject(new Error('unavailable'));
    const { nom, borne, docs } = repondre(requete);
    if (!borne) etat.sansLimite.push(nom);
    return Promise.resolve({ size: docs.length, docs: docs.map((x) => ({ id: x.id, data: () => x.d })) });
  }),
  getCountFromServer: vi.fn((requete: Requete) => {
    etat.lectures += 1;
    etat.comptages += 1;
    if (etat.enPanne) return Promise.reject(new Error('unavailable'));
    const { docs } = repondre(requete);
    return Promise.resolve({ data: () => ({ count: docs.length }) });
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
  etat.sansLimite = [];
  etat.comptages = 0;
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
    // La fiche archivée « à corriger » ne compte pas parmi les fiches à contrôler (seules les « Proposée »)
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

  // Note du 2026-11-29, application, constat 16 : le badge de l'activité récente montrait le code brut (« trial »,
  // « active », « published », « draft », « submitted »), lu dans la table de son type d'activité
  it('activité récente : libellés français des statuts, pas les codes', async () => {
    ouvrir();
    await screen.findByRole('heading', { name: 'Tableau de bord Administrateur' });
    for (const libelle of ["Période d'essai", 'Abonnement actif', 'Publié', 'Brouillon', 'Archivé', 'Envoyée']) {
      expect(screen.getByText(libelle)).toBeInTheDocument();
    }
    for (const code of ['trial', 'active', 'published', 'draft', 'archived', 'submitted']) {
      expect(screen.queryByText(code)).toBeNull();
    }
  });

  // Quota de lectures (note du 2026-11-29, point 1) : les compteurs lisaient toutes les fiches, tous les comptes et
  // toutes les candidatures à chaque ouverture (un millier de lectures pour la seule collection aap). Seuls restent
  // lus des documents : les trois derniers de chaque collection (activité récente) et les paiements réussis, dont il
  // faut la somme (Stripe non branché, collection vide aujourd'hui).
  it('compteurs par agrégat : aucune collection lue en entier, sauf les paiements réussis', async () => {
    etat.donnees.aap.push(
      // Fiche « à corriger » non archivée et fiche validée : aucune n'est dans la liste « Proposée » de la carte
      {
        title: 'Appel à corriger',
        status: 'published',
        validation: { statut: 'a_corriger' },
        createdAt: le('2026-07-01'),
      },
      { title: 'Appel validé', status: 'published', validation: { statut: 'validee' }, createdAt: le('2026-07-02') },
    );
    ouvrir();
    expect(await screen.findByRole('heading', { name: 'Tableau de bord Administrateur' })).toBeInTheDocument();
    expect(screen.getByText('Comptes').nextElementSibling).toHaveTextContent('4');
    expect(screen.getByText('1 candidats (établissements) • 1 financeurs')).toBeInTheDocument();
    expect(screen.getByText('Appels publiés').nextElementSibling).toHaveTextContent('3');
    expect(screen.getByText('6 fiches en tout • 1 candidatures reçues')).toBeInTheDocument();
    expect(screen.getByText('Fiches à contrôler').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByText('Abonnements actifs').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByText("1 en période d'essai")).toBeInTheDocument();
    expect(etat.sansLimite).toEqual(['payments']);
    expect(etat.comptages).toBeGreaterThan(0);
  });

  // Relecture finale du 2026-12-01 (interface 6) : la carte additionnait les fiches « Proposée » et « À corriger » non
  // archivées, mais son bouton ouvre /admin/aaps?validation=proposee, qui ne liste que les « Proposée » (archivées
  // comprises) ; avec 0 proposée et des fiches à corriger, la carte annonçait un nombre et ouvrait une liste vide
  it('le nombre de la carte est celui de la liste ouverte par son bouton', async () => {
    etat.donnees.aap = [
      { title: 'À corriger 1', status: 'published', validation: { statut: 'a_corriger' }, createdAt: le('2026-11-10') },
      { title: 'À corriger 2', status: 'draft', validation: { statut: 'a_corriger' }, createdAt: le('2026-11-11') },
    ];
    ouvrir();
    await screen.findByRole('heading', { name: 'Tableau de bord Administrateur' });
    expect(screen.getByText('Fiches à contrôler').nextElementSibling).toHaveTextContent('0');
    expect(screen.getByRole('button', { name: 'Contrôler les fiches' })).toBeDisabled();
    cleanup();
    etat.donnees.aap.push(
      { title: 'Proposée', status: 'draft', validation: { statut: 'proposee' }, createdAt: le('2026-11-12') },
      {
        title: 'Proposée archivée',
        status: 'archived',
        validation: { statut: 'proposee' },
        createdAt: le('2026-11-13'),
      },
    );
    ouvrir();
    await screen.findByRole('heading', { name: 'Tableau de bord Administrateur' });
    // Même ensemble que filtrerAaps avec { validation: 'proposee' } : les deux fiches « Proposée »
    expect(screen.getByText('Fiches à contrôler').nextElementSibling).toHaveTextContent('2');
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

  // Relecture critique finale du 2026-12-01 (sécurité, constat 1) : un compte ou un appel écrit par le kit Firebase avec
  // createdAt: "x" faisait passer tout le tableau de bord en « erreur de chargement » (toDate sur un texte)
  it('date de création illisible : le tableau de bord se charge quand même', async () => {
    // Seuls documents de leur collection : Firestore classe un texte avant les dates dans un tri décroissant, la doublure
    // après ; ainsi isolés, ils sont lus par les deux
    etat.donnees.users = [{ ...etat.donnees.users[0], createdAt: 'x' }];
    etat.donnees.aap = [{ ...etat.donnees.aap[0], createdAt: 'x' }];
    ouvrir();
    expect(await screen.findByText('Nouvel AAP: Appel publié')).toBeInTheDocument();
    expect(screen.getByText('Nouvel utilisateur: candidat@exemple.fr (porteur)')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
