// Pages connectées jamais rendues en test (troisième passe du plan niveau A, point 20, tâche 5.3, 2026-11-29) : les
// candidatures reçues pour un appel, côté financeur. Rendu nominal (les candidatures lues s'affichent, les plus
// récentes d'abord) et lecture en échec (message et « Réessayer », pas « Aucune candidature »). Firestore et le compte
// sont remplacés par des doublures.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  // Compte stable : un nouvel objet à chaque affichage relancerait le chargement sans fin
  compte: { currentUser: { uid: 'f1' } },
  candidatures: [] as Record<string, unknown>[],
  enPanne: false,
  lectures: 0,
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => etat.compte }));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  doc: vi.fn(),
  Timestamp: class {},
  getDoc: vi.fn(() =>
    Promise.resolve({ exists: () => true, data: () => ({ title: 'Prévention des chutes', financeurId: 'f1' }) }),
  ),
  getDocs: vi.fn(() => {
    etat.lectures += 1;
    return etat.enPanne
      ? Promise.reject(new Error('unavailable'))
      : Promise.resolve({ docs: etat.candidatures.map((c) => ({ id: c.id as string, data: () => c })) });
  }),
}));

import ViewApplicationsPage from './ViewApplicationsPage';
import { where } from 'firebase/firestore';
import { STATUTS_ENVOYES } from '../../utils/candidat';

const ouvrir = () =>
  render(
    <MemoryRouter initialEntries={['/aap/a1/candidatures']}>
      <Routes>
        <Route path="/aap/:aapId/candidatures" element={<ViewApplicationsPage />} />
      </Routes>
    </MemoryRouter>,
  );

const candidature = (id: string, titre: string, status: string, envoyeeLe: string, score?: number) => ({
  id,
  porteurId: 'p1',
  projectTitle: titre,
  projectDescription: `Description de ${titre}`,
  status,
  submittedAt: { toDate: () => new Date(envoyeeLe) },
  budget: { total: 900 },
  ...(score === undefined ? {} : { prequalificationScore: score }),
});

beforeEach(() => {
  etat.enPanne = false;
  etat.candidatures = [
    candidature('c1', 'Ateliers équilibre', 'submitted', '2026-11-20T10:00:00', 82),
    candidature('c2', 'Marche nordique', 'accepted', '2026-11-25T10:00:00'),
  ];
});
afterEach(cleanup);

describe('candidatures reçues pour un appel', () => {
  it('candidatures lues : titre de l’appel, nombre reçu, liste triée de la plus récente à la plus ancienne', async () => {
    ouvrir();
    expect(await screen.findByRole('heading', { name: 'Candidatures: Prévention des chutes' })).toBeInTheDocument();
    expect(screen.getByText('2 candidatures reçues')).toBeInTheDocument();
    // Le tri est appliqué par un effet, au rendu qui suit l'arrivée des données : l'attendre, sinon le test dépend de
    // la vitesse du poste (constaté le 2026-11-29 : liste encore dans l'ordre de lecture au premier affichage)
    const titres = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    await waitFor(() => expect(titres()).toEqual(['Marche nordique', 'Ateliers équilibre']));
    expect(screen.getByText('82/100')).toBeInTheDocument();
    expect(screen.queryByText('Aucune candidature')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('lecture en échec : un message d’erreur, ni « Aucune candidature » ni chargement sans fin ; « Réessayer » relit', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.enPanne = true;
    ouvrir();
    expect(await screen.findByRole('alert')).toHaveTextContent(/n'ont pas pu être chargées/);
    expect(screen.queryByText('Aucune candidature')).toBeNull();
    expect(screen.queryByText('Chargement des candidatures...')).toBeNull();
    const avant = etat.lectures;
    etat.enPanne = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('Marche nordique')).toBeInTheDocument();
    expect(etat.lectures).toBeGreaterThan(avant);
    erreur.mockRestore();
  });

  // Relecture adverse du 2026-11-29 : la doublure de Firestore ignorait les conditions des requêtes ; la page aurait pu
  // perdre la condition financeurId (défaut déjà corrigé le 2026-11-20 : la règle refuse alors toute la liste) sans
  // qu'aucun test échoue. Les conditions passées à where sont désormais vérifiées.
  it('requête des candidatures : cet appel, le financeur connecté, les statuts envoyés', async () => {
    ouvrir();
    await waitFor(() => expect(where).toHaveBeenCalledWith('financeurId', '==', 'f1'));
    expect(where).toHaveBeenCalledWith('aapId', '==', 'a1');
    expect(where).toHaveBeenCalledWith('status', 'in', STATUTS_ENVOYES);
  });

  // Défaut signalé par la vague 2 (2026-11-29) : la requête lit le statut « pending_info » (complément demandé), mais la
  // page n'avait pour lui ni libellé ni couleur : badge vide, case vide dans l'export
  it('candidature en « complément demandé » : badge nommé', async () => {
    etat.candidatures = [candidature('c3', 'Ateliers mémoire', 'pending_info', '2026-11-26T10:00:00')];
    ouvrir();
    expect(await screen.findByText('Ateliers mémoire')).toBeInTheDocument();
    expect(screen.getByText('Complément demandé')).toBeInTheDocument();
  });

  // Relecture critique finale du 2026-12-01 (sécurité, constat 2) : une candidature écrite avec submittedAt: "x" faisait
  // échouer le tri par date (choix par défaut) pendant l'affichage ; le financeur n'ouvrait plus les dossiers reçus
  it('date d’envoi illisible : la liste s’affiche, la candidature illisible en dernier', async () => {
    etat.candidatures = [
      { ...candidature('c3', 'Dossier illisible', 'submitted', '2026-11-01T10:00:00'), submittedAt: 'x' },
      ...etat.candidatures,
    ];
    ouvrir();
    expect(await screen.findByText('3 candidatures reçues')).toBeInTheDocument();
    const titres = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    await waitFor(() => expect(titres()).toEqual(['Marche nordique', 'Ateliers équilibre', 'Dossier illisible']));
  });
});
