// Requêtes de liste du candidat et du financeur (point 14 de la note du 2026-11-29 : « tester les requêtes du financeur
// et du candidat ») : seules les candidatures d'un appel, les statistiques du financeur et la fiche d'un appel vérifiaient
// les conditions passées à where. Ici, pour Mes candidatures, le tableau de bord et les recherches sauvegardées du
// candidat, le tableau de bord, les candidatures reçues et Mes appels du financeur, et le calendrier des deux rôles :
// - les conditions de chaque requête sont vérifiées une à une ;
// - la doublure de Firestore applique la preuve des règles de liste de firestore.rules (Firestore refuse en entier une
//   requête qui pourrait renvoyer un document illisible) : candidatures du compte (porteurId) ou reçues par le financeur
//   (financeurId et statuts sans brouillon), recherches du compte (userId), appels publiés et contrôlés ou du financeur ;
// - elle filtre les documents par ces conditions, et la page ne montre que ceux du compte connecté.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

type Contrainte = { type: 'where' | 'orderBy' | 'limit'; champ?: string; op?: string; valeur?: unknown };
type Requete = { nom: string; contraintes: Contrainte[] };
type Document = Record<string, unknown> & { id: string };

const etat = vi.hoisted(() => ({
  // Compte stable : un nouvel objet à chaque affichage relancerait les lectures sans fin
  compte: {} as Record<string, unknown>,
  base: {} as Record<string, Document[]>,
  requetes: [] as Requete[],
  refusees: [] as Requete[],
}));
vi.mock('../config/firebase', () => ({ db: {} }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => etat.compte }));
vi.mock('../services/journalService', () => ({ journaliser: vi.fn() }));
vi.mock('../hooks/useMarquerDemarrage', () => ({ useMarquerDemarrage: vi.fn() }));
vi.mock('../components/demarrage/ListeDemarrage', () => ({ ListeDemarrage: () => null }));

// Valeur d'un champ, chemin pointé compris (« validation.statut »)
const lire = (d: Record<string, unknown>, chemin: string): unknown =>
  chemin.split('.').reduce<unknown>((v, cle) => (v as Record<string, unknown> | undefined)?.[cle], d);
const temps = (v: unknown) => (v instanceof Date ? v.getTime() : Number.NaN);

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nom: string) => ({ nom }),
  query: (cible: { nom: string }, ...contraintes: Contrainte[]) => ({ nom: cible.nom, contraintes }),
  where: (champ: string, op: string, valeur: unknown): Contrainte => ({ type: 'where', champ, op, valeur }),
  orderBy: (champ: string, sens?: string): Contrainte => ({ type: 'orderBy', champ, valeur: sens }),
  limit: (n: number): Contrainte => ({ type: 'limit', valeur: n }),
  doc: (_db: unknown, nom: string, id: string) => ({ nom, id }),
  // Profils absents : le tableau de bord du candidat montre alors les appels nationaux et de toutes les régions
  getDoc: () => Promise.resolve({ exists: () => false, data: () => undefined }),
  updateDoc: vi.fn(() => Promise.resolve()),
  deleteDoc: vi.fn(() => Promise.resolve()),
  addDoc: vi.fn(() => Promise.resolve({ id: 'nouveau' })),
  Timestamp: { fromDate: (d: Date) => d, now: () => new Date() },
  getDocs: (requete: Requete) => {
    etat.requetes.push(requete);
    const uid = (etat.compte.currentUser as { uid: string }).uid;
    const conditions = requete.contraintes.filter((c) => c.type === 'where');
    const egal = (champ: string, valeur: unknown) =>
      conditions.some((c) => c.champ === champ && c.op === '==' && c.valeur === valeur);
    // Statut contraint à des valeurs qui excluent le brouillon (« status in [...] » sans « draft », ou « == » autre)
    const sansBrouillon = conditions.some(
      (c) =>
        c.champ === 'status' &&
        ((c.op === 'in' && !(c.valeur as string[]).includes('draft')) || (c.op === '==' && c.valeur !== 'draft')),
    );
    const statutPublic = conditions.some(
      (c) =>
        c.champ === 'status' &&
        ((c.op === '==' && ['published', 'closed'].includes(c.valeur as string)) ||
          (c.op === 'in' && (c.valeur as string[]).every((s) => ['published', 'closed'].includes(s)))),
    );
    const prouvee: Record<string, boolean> = {
      applications: egal('porteurId', uid) || (egal('financeurId', uid) && sansBrouillon),
      savedSearches: egal('userId', uid),
      aap: (statutPublic && egal('validation.statut', 'validee')) || egal('financeurId', uid),
    };
    if (prouvee[requete.nom] === false) {
      etat.refusees.push(requete);
      return Promise.reject(
        Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }),
      );
    }
    const docs = (etat.base[requete.nom] ?? []).filter((d) =>
      conditions.every((c) => {
        const v = lire(d, c.champ!);
        if (c.op === '==') return v === c.valeur;
        if (c.op === 'in') return (c.valeur as unknown[]).includes(v);
        if (c.op === '>=') return temps(v) >= temps(c.valeur);
        if (c.op === '<=') return temps(v) <= temps(c.valeur);
        throw new Error(`opérateur non prévu par la doublure : ${c.op}`);
      }),
    );
    return Promise.resolve({ docs: docs.map((d) => ({ id: d.id, data: () => d })), size: docs.length });
  },
}));

import MyApplicationsPage from './porteur/MyApplicationsPage';
import PorteurDashboard from './porteur/PorteurDashboard';
import SavedSearchesPage from './porteur/SavedSearchesPage';
import FinanceurDashboard from './financeur/FinanceurDashboard';
import CandidaturesRecuesPage from './financeur/CandidaturesRecuesPage';
import MyAapPage from './financeur/MyAapPage';
import CalendarPage from './common/CalendarPage';
import { viderCacheAppels } from '../services/appelsPublies';
import { STATUTS_ENVOYES } from '../utils/candidat';

const horodatage = (iso: string) => ({ toMillis: () => Date.parse(iso), toDate: () => new Date(iso) });
// Clôture dans quinze jours : appel ouvert
const dansQuinzeJours = new Date(Date.now() + 15 * 86_400_000);

const candidature = (id: string, porteurId: string, financeurId: string, projectTitle: string, status: string) => ({
  id,
  porteurId,
  financeurId,
  aapId: financeurId === 'f1' ? 'a1' : 'a2',
  aapTitle: financeurId === 'f1' ? 'Prévention des chutes' : 'Appel d’un autre financeur',
  projectTitle,
  status,
  submittedAt: horodatage('2026-11-20T10:00:00Z'),
  budget: { total: 900 },
});

const appel = (id: string, financeurId: string, title: string, status: string) => ({
  id,
  financeurId,
  title,
  description: 'Description',
  financeurName: financeurId === 'f1' ? 'ARS Normandie' : 'Fondation Test',
  status,
  validation: { statut: 'validee', commentaire: '', date: '2026-11-20', par: 'modele' },
  deadline: dansQuinzeJours,
  territoriesEligible: ['france'],
  sectorsTargeted: [],
  views: 3,
  createdAt: horodatage('2026-11-01T10:00:00Z'),
});

beforeEach(() => {
  // Copie des fiches publiées gardée pour la session (choix D10) : chaque test part d'une session neuve
  viderCacheAppels();
  etat.requetes = [];
  etat.refusees = [];
  etat.base = {
    applications: [
      candidature('c1', 'p1', 'f1', 'Ateliers équilibre', 'submitted'),
      candidature('c2', 'p2', 'f1', 'Projet d’un autre candidat', 'under_review'),
      candidature('c3', 'p1', 'f1', 'Brouillon du candidat', 'draft'),
      candidature('c4', 'p3', 'f2', 'Candidature chez un autre financeur', 'submitted'),
    ],
    savedSearches: [
      { id: 's1', userId: 'p1', name: 'Mes recherches EHPAD', params: 'q=ehpad', alertEnabled: true },
      { id: 's2', userId: 'p2', name: 'Recherche d’un autre compte', params: 'q=ime', alertEnabled: false },
    ],
    aap: [
      appel('a1', 'f1', 'Prévention des chutes', 'published'),
      appel('a2', 'f2', 'Appel d’un autre financeur', 'published'),
      appel('a3', 'f1', 'Brouillon du financeur', 'draft'),
    ],
  };
});
afterEach(cleanup);

const candidat = () => {
  etat.compte = {
    currentUser: { uid: 'p1' },
    userProfile: { uid: 'p1', userType: 'porteur', subscriptionStatus: 'active' },
    refreshUserProfile: () => Promise.resolve(),
  };
};
const financeur = () => {
  etat.compte = {
    currentUser: { uid: 'f1' },
    userProfile: { uid: 'f1', userType: 'financeur', email: 'financeur@test.fr', subscriptionStatus: 'active' },
    refreshUserProfile: () => Promise.resolve(),
  };
};
const afficher = (page: JSX.Element) => render(<MemoryRouter>{page}</MemoryRouter>);

// Conditions where de chaque requête lancée sur une collection, sans doublon (une page peut relire)
function conditionsSur(nom: string): [string, string, unknown][][] {
  const listes = etat.requetes
    .filter((r) => r.nom === nom)
    .map((r) =>
      r.contraintes
        .filter((c) => c.type === 'where')
        .map((c) => [c.champ, c.op, c.valeur] as [string, string, unknown]),
    );
  return listes.filter((l, i) => listes.findIndex((m) => JSON.stringify(m) === JSON.stringify(l)) === i);
}

const SES_APPELS_PUBLIES: [string, string, unknown][] = [
  ['status', '==', 'published'],
  ['validation.statut', '==', 'validee'],
];
const RECUES_PAR_F1: [string, string, unknown][] = [
  ['financeurId', '==', 'f1'],
  ['status', 'in', STATUTS_ENVOYES],
];

describe('requêtes du candidat', () => {
  beforeEach(candidat);

  it('Mes candidatures : ses candidatures seulement (porteurId), aucune requête refusée', async () => {
    afficher(<MyApplicationsPage />);
    expect(await screen.findByText('Ateliers équilibre')).toBeInTheDocument();
    expect(conditionsSur('applications')).toEqual([[['porteurId', '==', 'p1']]]);
    expect(etat.refusees).toEqual([]);
    expect(screen.queryByText('Projet d’un autre candidat')).toBeNull();
    expect(screen.queryByText('Candidature chez un autre financeur')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('tableau de bord : ses candidatures, ses recherches, les appels publiés et contrôlés', async () => {
    afficher(<PorteurDashboard />);
    expect(await screen.findByText('Ateliers équilibre')).toBeInTheDocument();
    await waitFor(() => expect(conditionsSur('savedSearches')).toEqual([[['userId', '==', 'p1']]]));
    expect(conditionsSur('applications')).toEqual([[['porteurId', '==', 'p1']]]);
    expect(conditionsSur('aap')).toEqual([SES_APPELS_PUBLIES]);
    expect(etat.refusees).toEqual([]);
    expect(screen.queryByText('Projet d’un autre candidat')).toBeNull();
    expect(screen.queryByText('Brouillon du financeur')).toBeNull();
    expect(screen.getAllByText('Prévention des chutes').length).toBeGreaterThan(0);
  });

  it('recherches sauvegardées : les siennes seulement (userId)', async () => {
    afficher(<SavedSearchesPage />);
    expect(await screen.findByText('Mes recherches EHPAD')).toBeInTheDocument();
    expect(conditionsSur('savedSearches')).toEqual([[['userId', '==', 'p1']]]);
    expect(etat.refusees).toEqual([]);
    expect(screen.queryByText('Recherche d’un autre compte')).toBeNull();
  });

  it('calendrier : appels publiés et contrôlés dont la clôture tombe dans le mois affiché', async () => {
    afficher(<CalendarPage />);
    await waitFor(() => expect(conditionsSur('aap')).toHaveLength(1));
    const [conditions] = conditionsSur('aap');
    expect(conditions.slice(0, 2)).toEqual(SES_APPELS_PUBLIES);
    const [[, opDebut, debut], [, opFin, fin]] = conditions.slice(2);
    expect(conditions.slice(2).map(([champ]) => champ)).toEqual(['deadline', 'deadline']);
    expect([opDebut, opFin]).toEqual(['>=', '<=']);
    // Le mois affiché à l'ouverture est le mois courant : ses bornes encadrent aujourd'hui
    expect((debut as Date).getTime()).toBeLessThanOrEqual(Date.now());
    expect((fin as Date).getTime()).toBeGreaterThanOrEqual(Date.now());
    expect(etat.refusees).toEqual([]);
  });
});

describe('requêtes du financeur', () => {
  beforeEach(financeur);

  it('tableau de bord : ses appels (financeurId), les candidatures reçues sans brouillon', async () => {
    afficher(<FinanceurDashboard />);
    expect(await screen.findByText('Ateliers équilibre')).toBeInTheDocument();
    expect(conditionsSur('aap')).toEqual([[['financeurId', '==', 'f1']]]);
    expect(conditionsSur('applications')).toEqual([RECUES_PAR_F1]);
    expect(etat.refusees).toEqual([]);
    expect(screen.getByText('Projet d’un autre candidat')).toBeInTheDocument();
    expect(screen.queryByText('Brouillon du candidat')).toBeNull();
    expect(screen.queryByText('Candidature chez un autre financeur')).toBeNull();
    expect(screen.queryByText('Appel d’un autre financeur')).toBeNull();
  });

  it('candidatures reçues : celles de ses appels, sans brouillon', async () => {
    afficher(<CandidaturesRecuesPage />);
    expect(await screen.findByText('Ateliers équilibre')).toBeInTheDocument();
    expect(conditionsSur('applications')).toEqual([RECUES_PAR_F1]);
    expect(etat.refusees).toEqual([]);
    expect(screen.getByText('Projet d’un autre candidat')).toBeInTheDocument();
    expect(screen.queryByText('Brouillon du candidat')).toBeNull();
    expect(screen.queryByText('Candidature chez un autre financeur')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Mes appels : ses appels, brouillons compris, et le nombre de candidatures reçues', async () => {
    afficher(<MyAapPage />);
    expect(await screen.findByRole('heading', { name: 'Prévention des chutes' })).toBeInTheDocument();
    expect(conditionsSur('aap')).toEqual([[['financeurId', '==', 'f1']]]);
    expect(conditionsSur('applications')).toEqual([RECUES_PAR_F1]);
    expect(etat.refusees).toEqual([]);
    expect(screen.getByRole('heading', { name: 'Brouillon du financeur' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Appel d’un autre financeur' })).toBeNull();
  });

  it('calendrier : ses appels publiés dont la clôture tombe dans le mois affiché', async () => {
    afficher(<CalendarPage />);
    await waitFor(() => expect(conditionsSur('aap')).toHaveLength(1));
    const [conditions] = conditionsSur('aap');
    expect(conditions.slice(0, 2)).toEqual([
      ['financeurId', '==', 'f1'],
      ['status', '==', 'published'],
    ]);
    expect(conditions.slice(2).map(([champ, op]) => [champ, op])).toEqual([
      ['deadline', '>='],
      ['deadline', '<='],
    ]);
    expect(etat.refusees).toEqual([]);
  });
});
