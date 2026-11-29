// Pages connectées jamais rendues en test (troisième passe du plan niveau A, point 20, tâche 5.3, 2026-11-29) : les
// statistiques du financeur. Rendu nominal (indicateurs, candidatures par mois et secteurs calculés d'après les appels
// et candidatures lus) et lecture en échec (message et « Réessayer », pas « Aucune donnée disponible » ni un
// chargement sans fin). Firestore et le compte sont remplacés par des doublures ; la date du jour est fixée (seule Date
// est simulée : les attentes de Testing Library gardent les vrais minuteurs).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const etat = vi.hoisted(() => ({
  // Compte stable : un nouvel objet à chaque affichage relancerait le chargement sans fin
  compte: { currentUser: { uid: 'f1' } },
  donnees: {} as Record<string, Record<string, unknown>[]>,
  enPanne: false,
  lectures: 0,
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => etat.compte }));
// collection et query rendent le nom de la collection : getDocs répond les documents de etat.donnees pour ce nom
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db: unknown, nom: string) => nom),
  query: vi.fn((nom: unknown) => nom),
  where: vi.fn(),
  getDocs: vi.fn((nom: string) => {
    etat.lectures += 1;
    if (etat.enPanne) return Promise.reject(new Error('unavailable'));
    const docs = etat.donnees[nom] ?? [];
    return Promise.resolve({ docs: docs.map((d, i) => ({ id: `${nom}-${i}`, data: () => d })) });
  }),
}));

import StatisticsPage from './StatisticsPage';
import { where } from 'firebase/firestore';
import { STATUTS_ENVOYES } from '../../utils/candidat';

const le = (date: string) => ({ toDate: () => new Date(date) });

// Nombre affiché à côté du mois dans « Candidatures par mois »
const nombreDuMois = (mois: string) => screen.getByText(mois).nextElementSibling?.textContent;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-15T12:00:00'));
  etat.enPanne = false;
  etat.donnees = {
    aap: [
      // Publié et validé : compté « publié » (choix D20)
      { status: 'published', validation: { statut: 'validee' }, views: 40, sectorsTargeted: ['ehpad', 'handicap'] },
      { status: 'draft', views: 10, sectorsTargeted: ['ehpad'] },
      { status: 'closed', views: 0 },
    ],
    applications: [
      { status: 'accepted', submittedAt: le('2026-11-03T10:00:00') },
      { status: 'submitted', submittedAt: le('2026-11-10T10:00:00') },
      { status: 'rejected', submittedAt: le('2026-10-10T10:00:00') },
      { status: 'under_review', submittedAt: le('2026-10-02T10:00:00') },
    ],
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('statistiques du financeur', () => {
  it('données lues : indicateurs, candidatures par mois et secteurs', async () => {
    render(<StatisticsPage />);
    expect(await screen.findByRole('heading', { name: 'Statistiques' })).toBeInTheDocument();
    expect(screen.getByText('1 publiés')).toBeInTheDocument();
    expect(screen.getByText('Total AAP').previousElementSibling).toHaveTextContent('3');
    expect(screen.getByText('Total candidatures').previousElementSibling).toHaveTextContent('4');
    expect(screen.getByText('1 acceptées')).toBeInTheDocument();
    expect(screen.getByText('Vues totales').previousElementSibling).toHaveTextContent('50');
    // Quatre candidatures pour cinquante vues
    expect(screen.getByText('Taux de conversion').previousElementSibling).toHaveTextContent('8.0%');
    expect(nombreDuMois('nov.')).toBe('2');
    expect(nombreDuMois('oct.')).toBe('2');
    expect(nombreDuMois('sept.')).toBe('0');
    expect(screen.getByText('ehpad').parentElement?.nextElementSibling).toHaveTextContent('2 AAP');
    expect(screen.getByText('handicap').parentElement?.nextElementSibling).toHaveTextContent('1 AAP');
    expect(screen.getByText('Moyenne candidatures/AAP').nextElementSibling).toHaveTextContent('1.3');
    expect(screen.getByText("Taux d'acceptation").nextElementSibling).toHaveTextContent('25.0%');
    expect(screen.getByText('Taux de rejet').nextElementSibling).toHaveTextContent('25.0%');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // Relecture adverse du 2026-11-29 : le choix D20 (« Publié » seulement pour un appel publié et validé, seuls appels de
  // la recherche des candidats) valait pour le tableau de bord et Mes appels, pas pour cette page, qui comptait encore
  // « publiés » des appels en attente de contrôle
  it('« publiés » : seulement les appels publiés et validés, comme le tableau de bord et Mes appels', async () => {
    etat.donnees.aap = [
      { status: 'published', validation: { statut: 'validee' } },
      { status: 'published', validation: { statut: 'proposee' } },
      { status: 'published', validation: { statut: 'a_corriger' } },
      { status: 'published' },
    ];
    render(<StatisticsPage />);
    expect(await screen.findByRole('heading', { name: 'Statistiques' })).toBeInTheDocument();
    expect(screen.getByText('1 publiés')).toBeInTheDocument();
  });

  it('lecture en échec : un message d’erreur, ni « Aucune donnée disponible » ni chargement sans fin ; « Réessayer » relit', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.enPanne = true;
    render(<StatisticsPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent(/n'ont pas pu être chargées/);
    expect(screen.queryByText('Aucune donnée disponible')).toBeNull();
    expect(screen.queryByText('Chargement des statistiques...')).toBeNull();
    const avant = etat.lectures;
    etat.enPanne = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('heading', { name: 'Statistiques' })).toBeInTheDocument();
    expect(etat.lectures).toBeGreaterThan(avant);
    erreur.mockRestore();
  });

  // Défaut constaté le 2026-11-29 (tâche 5.3), laissé en attente : la fin de chaque mois est calculée comme le dernier
  // jour à minuit (new Date(année, mois + 1, 0)), et la comparaison « envoyée le <= fin du mois » écarte toute
  // candidature envoyée le dernier jour du mois après 0 h : elle ne compte dans aucun mois (constaté : « oct. 0 » pour
  // une candidature du 31 octobre à 15 h).
  it('candidature envoyée le dernier jour du mois dans la journée : comptée dans ce mois', async () => {
    etat.donnees.applications = [{ status: 'submitted', submittedAt: le('2026-10-31T15:00:00') }];
    render(<StatisticsPage />);
    expect(await screen.findByRole('heading', { name: 'Statistiques' })).toBeInTheDocument();
    expect(nombreDuMois('oct.')).toBe('1');
  });

  // Défaut constaté le 2026-11-29 (tâche 5.3), laissé en attente : les six mois sont obtenus en reculant le mois de la
  // date du jour (date.setMonth(mois - i)). Un 31, un mois sans 31 jours déborde sur le suivant : le 31 décembre,
  // « 31 septembre » devient le 1er octobre et « 31 novembre » le 1er décembre ; « oct. » et « déc. » apparaissent deux
  // fois (clés React en double) et septembre et novembre disparaissent du tableau (constaté : « sept. » introuvable).
  it('le 31 décembre : les six mois de juillet à décembre, chacun une fois', async () => {
    vi.setSystemTime(new Date('2026-12-31T12:00:00'));
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<StatisticsPage />);
    expect(await screen.findByRole('heading', { name: 'Statistiques' })).toBeInTheDocument();
    for (const mois of ['juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']) {
      expect(screen.getAllByText(mois)).toHaveLength(1);
    }
    erreur.mockRestore();
  });

  // Relecture adverse du 2026-11-29 : la doublure de Firestore ignorait les conditions des requêtes ; la page aurait pu
  // perdre la condition financeurId (défaut déjà corrigé le 2026-11-20 : la règle refuse alors toute la liste) sans
  // qu'aucun test échoue. Les conditions passées à where sont désormais vérifiées.
  it('requêtes des appels et des candidatures : le financeur connecté seulement, statuts envoyés', async () => {
    vi.mocked(where).mockClear(); // appels des tests précédents effacés
    render(<StatisticsPage />);
    expect(await screen.findByRole('heading', { name: 'Statistiques' })).toBeInTheDocument();
    const conditionsFinanceur = vi.mocked(where).mock.calls.filter(([champ]) => champ === 'financeurId');
    expect(conditionsFinanceur).toEqual([
      ['financeurId', '==', 'f1'],
      ['financeurId', '==', 'f1'],
    ]);
    expect(where).toHaveBeenCalledWith('status', 'in', STATUTS_ENVOYES);
  });
});
