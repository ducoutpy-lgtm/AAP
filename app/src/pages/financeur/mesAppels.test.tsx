// Bouton « Clôturer » de Mes appels (décision 39 du 2026-11-24) : le tableau de bord annonçait « Modifier, clôturer »,
// mais rien ne clôturait un appel. Le service et Firestore sont remplacés par des doublures.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const service = vi.hoisted(() => ({
  getFinanceurAaps: vi.fn(),
  updateAapStatus: vi.fn(),
  deleteAap: vi.fn(),
}));
vi.mock('../../services/aapService', () => ({ aapService: service }));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  getDocs: vi.fn(() => Promise.resolve({ docs: [] })),
}));
// Compte stable : un nouvel objet à chaque affichage relancerait le chargement sans fin
const compte = vi.hoisted(() => ({ currentUser: { uid: 'f1' } }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => compte }));

import MyAapPage from './MyAapPage';

describe('Mes appels : clôturer un appel publié', () => {
  afterEach(cleanup);

  // Confirmation par la fenêtre de l'application (troisième passe du plan niveau A, point 12, 2026-11-27) et non plus
  // par la fenêtre confirm du navigateur : « Annuler » n'écrit rien, « Confirmer » clôture
  it('le bouton « Clôturer » demande confirmation dans la fenêtre de l’application, puis clôture l’appel', async () => {
    service.getFinanceurAaps.mockResolvedValue([
      {
        id: 'a1',
        title: 'Appel ouvert',
        description: 'Description',
        status: 'published',
        deadline: null,
        views: 0,
        territoriesEligible: [],
        sectorsTargeted: [],
      },
    ]);
    service.updateAapStatus.mockResolvedValue(undefined);
    render(
      <MemoryRouter>
        <MyAapPage />
      </MemoryRouter>,
    );
    const bouton = await screen.findByRole('button', { name: 'Clôturer' });
    fireEvent.click(bouton);
    const fenetre = await screen.findByRole('dialog', { name: 'Confirmation' });
    expect(fenetre).toHaveTextContent('Clôturer cet appel ? Il ne recevra plus de candidature.');
    fireEvent.click(within(fenetre).getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    // La suite du gestionnaire (après « await confirmer ») tourne à la micro-tâche suivante : attendre avant de compter
    // (relecture de la troisième passe, 2026-11-27 : l'assertion synchrone ne prouvait rien)
    await new Promise((r) => setTimeout(r, 0));
    expect(service.updateAapStatus).not.toHaveBeenCalled();

    fireEvent.click(bouton);
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirmer' }));
    await waitFor(() => expect(service.updateAapStatus).toHaveBeenCalledWith('a1', 'closed'));
    expect(service.updateAapStatus).toHaveBeenCalledTimes(1);
  });

  it('« Supprimer » un brouillon : « Annuler » n’efface rien, « Confirmer » l’efface', async () => {
    service.getFinanceurAaps.mockResolvedValue([
      {
        id: 'b1',
        title: 'Brouillon',
        description: 'Description',
        status: 'draft',
        deadline: null,
        views: 0,
        territoriesEligible: [],
        sectorsTargeted: [],
      },
    ]);
    service.deleteAap.mockResolvedValue(undefined);
    render(
      <MemoryRouter>
        <MyAapPage />
      </MemoryRouter>,
    );
    const bouton = await screen.findByRole('button', { name: 'Supprimer' });
    fireEvent.click(bouton);
    const fenetre = await screen.findByRole('dialog', { name: 'Confirmation' });
    expect(fenetre).toHaveTextContent('Êtes-vous sûr de vouloir supprimer cet AAP ?');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await new Promise((r) => setTimeout(r, 0));
    expect(service.deleteAap).not.toHaveBeenCalled();

    fireEvent.click(bouton);
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirmer' }));
    await waitFor(() => expect(service.deleteAap).toHaveBeenCalledWith('b1'));
    expect(service.deleteAap).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByText('Brouillon', { selector: 'h3' })).toBeNull());
  });
});

// Un seul élément interactif par action (point 13 de la note du 2026-11-29) : « Créer un AAP », « Voir », « Modifier »
// et « Candidatures » étaient des boutons placés dans un lien
describe('Mes appels : liens à l’apparence d’un bouton', () => {
  afterEach(cleanup);

  it('créer, voir, modifier et candidatures sont des liens sans bouton imbriqué', async () => {
    service.getFinanceurAaps.mockResolvedValue([
      {
        id: 'a1',
        title: 'Appel ouvert',
        description: 'Description',
        status: 'published',
        deadline: null,
        views: 0,
        territoriesEligible: [],
        sectorsTargeted: [],
      },
    ]);
    render(
      <MemoryRouter>
        <MyAapPage />
      </MemoryRouter>,
    );
    await screen.findByRole('button', { name: 'Clôturer' });
    const attendus: [string, string][] = [
      ['Créer un AAP', '/aap/nouveau'],
      ['Voir', '/aap/a1'],
      ['Modifier', '/aap/a1/edit'],
      ['Candidatures', '/aap/a1/candidatures'],
    ];
    for (const [nom, adresse] of attendus) {
      const lien = screen.getByRole('link', { name: nom });
      expect(lien).toHaveAttribute('href', adresse);
      expect(lien.querySelector('button')).toBeNull();
    }
  });
});

// Relecture finale du 2026-12-01 (interface 7) : une fois l'appel clôturé, la carte n'offrait plus que « Voir » ; le
// financeur devait passer par « Candidatures reçues », qui mélange tous ses appels, pour instruire les dossiers reçus
describe('Mes appels : appel clôturé', () => {
  afterEach(cleanup);

  it('le lien « Candidatures » reste offert, sans « Clôturer » ni « Modifier »', async () => {
    service.getFinanceurAaps.mockResolvedValue([
      {
        id: 'a2',
        title: 'Appel clôturé',
        description: 'Description',
        status: 'closed',
        deadline: null,
        views: 0,
        territoriesEligible: [],
        sectorsTargeted: [],
      },
    ]);
    render(
      <MemoryRouter>
        <MyAapPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('link', { name: 'Candidatures' })).toHaveAttribute('href', '/aap/a2/candidatures');
    expect(screen.queryByRole('button', { name: 'Clôturer' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Modifier' })).toBeNull();
  });
});

// Note du 2026-11-29, application, constat 13 : le badge se fondait sur le seul statut de publication ; un appel publié
// en attente de validation s'affichait « Publié », un appel rejeté « archived »
describe('Mes appels : état affiché à l’auteur', () => {
  afterEach(cleanup);

  it('« En attente de contrôle », « Refusé » et « Publié », jamais le statut brut', async () => {
    const appel = (id: string, title: string, status: string, statut: string) => ({
      id,
      title,
      description: 'Description',
      status,
      validation: { statut, commentaire: '', date: '2026-11-29', par: '' },
      deadline: null,
      views: 0,
      territoriesEligible: [],
      sectorsTargeted: [],
    });
    service.getFinanceurAaps.mockResolvedValue([
      appel('p1', 'Appel proposé', 'published', 'proposee'),
      appel('r1', 'Appel rejeté', 'archived', 'rejetee'),
      appel('v1', 'Appel validé', 'published', 'validee'),
    ]);
    render(
      <MemoryRouter>
        <MyAapPage />
      </MemoryRouter>,
    );
    const carte = (titre: string) => screen.getByRole('heading', { name: titre }).parentElement as HTMLElement;
    await screen.findByRole('heading', { name: 'Appel proposé' });
    expect(within(carte('Appel proposé')).getByText('En attente de contrôle')).toBeInTheDocument();
    expect(within(carte('Appel rejeté')).getByText('Refusé')).toBeInTheDocument();
    expect(within(carte('Appel validé')).getByText('Publié')).toBeInTheDocument();
    expect(screen.queryByText('archived')).toBeNull();
  });

  // Parcours à l'écran du 2026-11-30 (docs/PARCOURS_2026-11-30.md) : la carte disait « Deadline: » en anglais
  it('la date de clôture est annoncée en français', async () => {
    service.getFinanceurAaps.mockResolvedValue([
      {
        id: 'd1',
        title: 'Appel sans date',
        description: 'Description',
        status: 'draft',
        deadline: null,
        views: 0,
        territoriesEligible: [],
        sectorsTargeted: [],
      },
    ]);
    render(
      <MemoryRouter>
        <MyAapPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Date de clôture : Non précisée')).toBeInTheDocument();
    expect(screen.queryByText(/Deadline/)).toBeNull();
  });
});

// Relecture du 2026-11-29 (choix par défaut D20, à revoir) : la recherche des candidats ne montre que les appels publiés
// et validés ; l'auteur doit savoir qu'un appel « publié » mais non contrôlé reste invisible, et le filtre « Publiés » ne
// doit compter que les appels visibles
describe('Mes appels : appel en attente de contrôle ou à corriger', () => {
  afterEach(cleanup);

  const appel = (id: string, title: string, statut: string | null, commentaire = '') => ({
    id,
    title,
    description: 'Description',
    status: 'published',
    ...(statut ? { validation: { statut, commentaire, date: '2026-11-29', par: 'Monsieur DUCOUT' } } : {}),
    deadline: null,
    views: 0,
    territoriesEligible: [],
    sectorsTargeted: [],
  });

  it('phrase sur la visibilité, commentaire de l’administrateur, filtre « Publiés » limité aux appels validés', async () => {
    service.getFinanceurAaps.mockResolvedValue([
      appel('p1', 'Appel proposé', 'proposee'),
      appel('s1', 'Appel sans bloc', null),
      appel('c1', 'Appel à corriger', 'a_corriger', 'Préciser le montant.'),
      appel('v1', 'Appel validé', 'validee'),
    ]);
    render(
      <MemoryRouter>
        <MyAapPage />
      </MemoryRouter>,
    );
    const carte = (titre: string) => screen.getByRole('heading', { name: titre }).closest('.card') as HTMLElement;
    await screen.findByRole('heading', { name: 'Appel proposé' });

    for (const titre of ['Appel proposé', 'Appel sans bloc']) {
      expect(within(carte(titre)).getByText('En attente de contrôle')).toBeInTheDocument();
      expect(
        within(carte(titre)).getByText('Visible des candidats après le contrôle de l’administrateur.'),
      ).toBeInTheDocument();
    }
    expect(within(carte('Appel à corriger')).getByText('À corriger')).toBeInTheDocument();
    expect(
      within(carte('Appel à corriger')).getByText(/Commentaire de l’administrateur : Préciser le montant\./),
    ).toBeInTheDocument();
    expect(within(carte('Appel validé')).getByText('Publié')).toBeInTheDocument();
    expect(within(carte('Appel validé')).queryByText(/Visible des candidats/)).toBeNull();

    const filtre = screen.getByRole('button', { name: 'Publiés (1)' });
    fireEvent.click(filtre);
    expect(screen.getByRole('heading', { name: 'Appel validé' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Appel proposé' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Appel à corriger' })).toBeNull();
  });
});
