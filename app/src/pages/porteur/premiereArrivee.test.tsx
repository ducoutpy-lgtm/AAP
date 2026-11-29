// Première arrivée sur la recherche après une inscription par le diagnostic de l'accueil (changement diagnostic-public,
// tâche 6.1, 2026-11-27) : la page dit combien d'appels la recherche filtrée montre et rappelle le courriel du lundi.
// Le nombre est celui de la recherche affichée, pas celui du diagnostic (risque noté dans design.md). Firestore, le
// compte et le journal sont remplacés par des doublures.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  compte: { currentUser: { uid: 'p1' }, userProfile: { uid: 'p1', userType: 'porteur', profileComplete: true } },
  profil: {} as Record<string, unknown>,
  aap: [] as Record<string, unknown>[],
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => etat.compte }));
vi.mock('../../services/journalService', () => ({ journaliser: vi.fn() }));
vi.mock('../../hooks/useMarquerDemarrage', () => ({ useMarquerDemarrage: vi.fn() }));
vi.mock('../../services/favorisService', () => ({
  lireFavoris: () => Promise.resolve(new Set<string>()),
  basculerFavori: vi.fn(),
}));
// collection et query rendent le nom de la collection : getDocs répond « aucune recherche déjà enregistrée » pour
// savedSearches (correction C6) et les appels de etat.aap pour aap
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db: unknown, nom: string) => nom),
  query: vi.fn((nom: unknown) => nom),
  where: vi.fn(),
  orderBy: vi.fn(),
  doc: vi.fn(),
  addDoc: vi.fn(() => Promise.resolve({ id: 's1' })),
  Timestamp: { now: () => 'maintenant' },
  getDoc: vi.fn(() => Promise.resolve({ exists: () => true, data: () => etat.profil })),
  getDocs: vi.fn((nom: unknown) =>
    Promise.resolve(
      nom === 'savedSearches'
        ? { empty: true, docs: [] }
        : { docs: etat.aap.map((a) => ({ id: a.id as string, data: () => a })) },
    ),
  ),
}));

import { addDoc, getDoc } from 'firebase/firestore';
import SearchAapPage from './SearchAapPage';
import { viderCacheAppels } from '../../services/appelsPublies';

const appel = (id: string, territoires: string[]) => ({
  id,
  title: `Appel ${id}`,
  description: 'Description',
  status: 'published',
  financeurName: 'Financeur',
  deadline: null,
  validation: { statut: 'validee', commentaire: '', date: '2026-11-20', par: 'modele' },
  territoriesEligible: territoires,
  sectorsTargeted: [],
});
const MESSAGE = 'Vos 2 appels. Vous recevrez les nouveaux chaque lundi par courriel ; réglage dans Mon profil.';

beforeEach(() => {
  // Copie des fiches publiées gardée pour la session (choix D10) : chaque test part d'une session neuve
  viderCacheAppels();
  // Deux appels pour l'Île-de-France (un régional, un national), un pour la Bretagne
  etat.aap = [appel('a1', ['ile-de-france']), appel('a2', ['france']), appel('a3', ['bretagne'])];
  etat.profil = { address: { region: 'ile-de-france' } };
});
afterEach(cleanup);

describe('recherche : message de première arrivée', () => {
  it('arrivée après l’intégration, recherche filtrée sur la région : nombre de la recherche et courriel du lundi', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          { pathname: '/aap/search', search: '?territory=ile-de-france', state: { premiereArrivee: true } },
        ]}
      >
        <SearchAapPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('status')).toHaveTextContent(MESSAGE, { normalizeWhitespace: true });
    expect(screen.getByRole('link', { name: 'Mon profil' })).toHaveAttribute('href', '/profil');
  });

  // La page pose elle-même le filtre du profil quand l'adresse n'en porte aucun ; cette réécriture de l'adresse efface
  // l'état de navigation : le message doit rester, avec le nombre de la recherche filtrée
  it('filtre posé par la page d’après le profil : le message reste et suit le nombre filtré', async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/aap/search', state: { premiereArrivee: true } }]}>
        <SearchAapPage />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(MESSAGE));
  });

  // Relecture du 2026-11-27 : la marque restait dans l'historique, un rechargement (F5) ou un retour arrière
  // réaffichait le message
  it('marque retirée de l’historique une fois lue : le message reste affiché, l’état de navigation est vide', async () => {
    function EtatNavigation() {
      return <p data-testid="etat">{JSON.stringify(useLocation().state ?? null)}</p>;
    }
    render(
      <MemoryRouter
        initialEntries={[
          { pathname: '/aap/search', search: '?territory=ile-de-france', state: { premiereArrivee: true } },
        ]}
      >
        <Routes>
          <Route
            path="/aap/search"
            element={
              <>
                <SearchAapPage />
                <EtatNavigation />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('status')).toHaveTextContent(MESSAGE, { normalizeWhitespace: true });
    await waitFor(() => expect(screen.getByTestId('etat')).toHaveTextContent('null'));
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  // Le nombre du message est celui de la recherche du profil : un filtre changé ensuite par l'utilisateur retire le
  // message plutôt que de lui faire annoncer « Vos 3 appels » pour une autre recherche
  it('filtre changé par l’utilisateur : le message disparaît', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          { pathname: '/aap/search', search: '?territory=ile-de-france', state: { premiereArrivee: true } },
        ]}
      >
        <SearchAapPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('status')).toHaveTextContent(MESSAGE, { normalizeWhitespace: true });
    fireEvent.click(screen.getByRole('button', { name: /^Retirer / }));
    await waitFor(() => expect(screen.getByText('Appel a3')).toBeInTheDocument());
    expect(screen.queryByRole('status')).toBeNull();
  });

  // Constat C7 de la relecture du diagnostic public (2026-11-27) : retirer « Adaptés à votre structure » élargissait la
  // liste, mais le message gardait l'ancien nombre (« Vos 2 appels ») au-dessus d'une autre recherche
  it('filtre « Adaptés à votre structure » retiré : le message disparaît', async () => {
    etat.profil = {
      structureType: 'etablissement-public',
      typeEtablissement: 'ehpad',
      address: { region: 'ile-de-france' },
    };
    render(
      <MemoryRouter
        initialEntries={[{ pathname: '/aap/search', search: '?pourMaStructure=1', state: { premiereArrivee: true } }]}
      >
        <SearchAapPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('status')).toHaveTextContent(MESSAGE, { normalizeWhitespace: true });
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le filtre Adaptés à votre structure' }));
    await waitFor(() => expect(screen.getByText('Appel a3')).toBeInTheDocument());
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('arrivée ordinaire : aucun message', async () => {
    render(
      <MemoryRouter initialEntries={['/aap/search?territory=ile-de-france']}>
        <SearchAapPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Appel a1')).toBeInTheDocument();
    expect(screen.queryByText(/Vous recevrez les nouveaux chaque lundi/)).toBeNull();
  });
});

// Décision de Monsieur DUCOUT du 2026-11-27 (« Mêmes filtres à l'arrivée ») : le diagnostic annonçait 3 appels et la
// recherche, filtrée sur la seule région, en montrait 10. Le filtre « Adaptés à votre structure » applique la règle
// du diagnostic (mode diagnostic de evaluerAppel) au profil du compte ; il se retire d'une croix pour élargir.
describe('recherche : filtre « Adaptés à votre structure »', () => {
  it('ne garde que les appels que le diagnostic retiendrait, et se retire pour élargir', async () => {
    etat.profil = {
      structureType: 'etablissement-public',
      typeEtablissement: 'ehpad',
      address: { region: 'ile-de-france' },
    };
    const reserveAuxEntreprises = {
      ...appel('a4', ['ile-de-france']),
      qualification: { destinataires: ['prive-lucratif'] },
    };
    etat.aap = [
      appel('a1', ['ile-de-france']),
      appel('a2', ['france']),
      appel('a3', ['bretagne']),
      reserveAuxEntreprises,
    ];
    render(
      <MemoryRouter initialEntries={[{ pathname: '/aap/search', search: '?pourMaStructure=1' }]}>
        <SearchAapPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Appel a1')).toBeInTheDocument();
    expect(screen.getByText('Appel a2')).toBeInTheDocument();
    expect(screen.queryByText('Appel a3')).toBeNull();
    expect(screen.queryByText('Appel a4')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le filtre Adaptés à votre structure' }));
    await waitFor(() => expect(screen.getByText('Appel a4')).toBeInTheDocument());
  });

  // Correction C5 de la relecture du diagnostic public (2026-11-27, décision « Ce soir ») : tout autre filtre réécrivait
  // l'adresse sans le paramètre pourMaStructure, et le filtre disparaissait sans que l'utilisateur l'ait retiré
  it('un autre filtre changé le garde ; « Effacer tout » le retire avec les autres', async () => {
    etat.profil = {
      structureType: 'etablissement-public',
      typeEtablissement: 'ehpad',
      address: { region: 'ile-de-france' },
    };
    etat.aap = [
      appel('a1', ['ile-de-france']),
      { ...appel('a4', ['ile-de-france']), qualification: { destinataires: ['prive-lucratif'] } },
    ];
    render(
      <MemoryRouter initialEntries={[{ pathname: '/aap/search', search: '?pourMaStructure=1' }]}>
        <SearchAapPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Appel a1')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Mots-clés...'), { target: { value: 'Appel' } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Retirer « Appel »' })).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Retirer le filtre Adaptés à votre structure' })).toBeInTheDocument();
    expect(screen.getByText('Appel a1')).toBeInTheDocument();
    expect(screen.queryByText('Appel a4')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Effacer tout' }));
    await waitFor(() => expect(screen.getByText('Appel a4')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Retirer le filtre Adaptés à votre structure' })).toBeNull();
  });
});

// Correction C6 de la relecture du diagnostic public (2026-11-27, décision « Ce soir ») : à l'arrivée après un
// diagnostic, seule l'étiquette « Adaptés à votre structure » est active ; « Enregistrer cette recherche » ne faisait
// alors rien, sans un mot (le filtre n'entre pas dans les recherches sauvegardées : le courriel du lundi ne le connaît pas)
describe('recherche : « Enregistrer cette recherche » avec le filtre « Adaptés à votre structure »', () => {
  beforeEach(() => {
    vi.mocked(addDoc).mockClear();
    etat.profil = {
      structureType: 'etablissement-public',
      typeEtablissement: 'ehpad',
      address: { region: 'ile-de-france' },
    };
  });

  it('seul ce filtre actif : rien n’est enregistré, et la page dit pourquoi et quoi faire', async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/aap/search', search: '?pourMaStructure=1' }]}>
        <SearchAapPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Appel a1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer cette recherche' }));
    expect(
      await screen.findByText(/Le filtre « Adaptés à votre structure » n'entre pas dans les alertes du lundi/),
    ).toBeInTheDocument();
    expect(screen.getByText(/ajoutez un territoire, une thématique ou des mots-clés/)).toBeInTheDocument();
    expect(addDoc).not.toHaveBeenCalled();
  });

  it('avec un autre filtre : la recherche s’enregistre sans lui, et le message le dit', async () => {
    render(
      <MemoryRouter
        initialEntries={[{ pathname: '/aap/search', search: '?pourMaStructure=1&territory=ile-de-france' }]}
      >
        <SearchAapPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Appel a1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer cette recherche' }));
    expect(await screen.findByText(/enregistrée : alerte chaque lundi par courriel/)).toBeInTheDocument();
    expect(
      screen.getByText(/Le filtre « Adaptés à votre structure » n'est pas repris dans l'alerte/),
    ).toBeInTheDocument();
    expect(addDoc).toHaveBeenCalledWith(
      'savedSearches',
      expect.objectContaining({ params: 'territory=ile-de-france', userId: 'p1' }),
    );
  });
});

// Constat C8 de la relecture du diagnostic public (2026-11-27) : avec « Adaptés à votre structure », un profil illisible
// (lecture en échec, profil absent) laissait la liste vide sous « Aucun AAP trouvé », sans dire pourquoi
describe('recherche : filtre « Adaptés à votre structure » sans profil lisible', () => {
  it.each([
    ['lecture en échec', () => vi.mocked(getDoc).mockRejectedValueOnce(new Error('hors ligne'))],
    [
      'profil absent',
      () => vi.mocked(getDoc).mockResolvedValueOnce({ exists: () => false, data: () => undefined } as never),
    ],
  ])('%s : la page dit que le profil n’a pas pu être lu et comment voir les appels', async (_cas, preparer) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    preparer();
    render(
      <MemoryRouter initialEntries={[{ pathname: '/aap/search', search: '?pourMaStructure=1' }]}>
        <SearchAapPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Profil de structure illisible')).toBeInTheDocument();
    expect(screen.getByText(/Retirez ce filtre pour voir tous les appels/)).toBeInTheDocument();
    expect(screen.queryByText('Aucun AAP trouvé')).toBeNull();
    vi.mocked(console.error).mockRestore();
  });
});

// Relecture approfondie du 2026-11-29 : les deux champs du filtre Budget n'avaient pour nom que leur texte indicatif
// (« Min », « Max ») ; un lecteur d'écran n'annonçait pas ce qu'ils bornent
describe('recherche : champs du budget nommés', () => {
  it('« Budget minimum » et « Budget maximum » sont annoncés, en euros', async () => {
    render(
      <MemoryRouter initialEntries={['/aap/search?territory=ile-de-france']}>
        <SearchAapPage />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Appel a1')).toBeInTheDocument();
    expect(screen.getByLabelText('Budget minimum, en euros')).toBeInTheDocument();
    expect(screen.getByLabelText('Budget maximum, en euros')).toBeInTheDocument();
  });
});
