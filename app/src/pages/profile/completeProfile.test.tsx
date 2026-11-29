// Entrée du parcours d'intégration (CompleteProfile) avec un compte qui change d'état comme AuthContext (relecture du
// changement diagnostic-public, 2026-11-27). À la fin du parcours, refreshUserProfile passe profileComplete à vrai
// avant que la navigation vers la destination du parcours soit rendue (le routeur la place dans une transition React) :
// la page ne doit pas alors envoyer au tableau de bord à la place de cette destination. Un profil déjà complet à
// l'arrivée va toujours au tableau de bord. Firestore et le compte sont remplacés par des doublures.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const appels = vi.hoisted(() => ({ setDoc: vi.fn() }));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, collection: string, id: string) => `${collection}/${id}`,
  setDoc: appels.setDoc,
  Timestamp: { now: () => 'MAINTENANT' },
  serverTimestamp: () => 'DATE_DU_SERVEUR',
}));

// Compte simulé : changerCompte() modifie l'état et redessine les pages qui lisent useAuth, comme le ferait
// AuthContext quand Firestore répond
type Profil = { uid: string; userType: string; profileComplete: boolean };
const compte = vi.hoisted(() => ({
  currentUser: { uid: 'u1', email: 'directrice@ehpad-exemple.fr' },
  userProfile: null as { uid: string; userType: string; profileComplete: boolean } | null,
  loading: false,
  creerDocumentUtilisateur: vi.fn(),
  refreshUserProfile: vi.fn(),
  ecouteurs: new Set<() => void>(),
}));
const changerCompte = (etat: { userProfile?: Profil | null; loading?: boolean }) => {
  Object.assign(compte, etat);
  compte.ecouteurs.forEach((f) => f());
};
vi.mock('../../contexts/AuthContext', async () => {
  const { useEffect, useState } = await import('react');
  return {
    useAuth: () => {
      // useState et non useSyncExternalStore (auth.test.tsx) : comme le setUserProfile d'AuthContext, la mise à jour
      // garde la priorité ordinaire de React et n'est rendue qu'après le code qui suit la promesse, dont la navigation
      // du parcours ; useSyncExternalStore la rendrait avant, et le test passerait sans le défaut
      const [, redessiner] = useState(0);
      useEffect(() => {
        const f = () => redessiner((v) => v + 1);
        compte.ecouteurs.add(f);
        return () => {
          compte.ecouteurs.delete(f);
        };
      }, []);
      return compte;
    },
  };
});

import CompleteProfile from './CompleteProfile';
import { oublierFinDuParcours } from '../../utils/finDuParcours';

// Marque de fin du parcours remise à zéro entre les tests : elle vit dans le module, hors du composant
afterEach(oublierFinDuParcours);

const PORTEUR_A_COMPLETER: Profil = { uid: 'u1', userType: 'porteur', profileComplete: false };

// Page d'arrivée : nom, adresse et état de navigation
function Page({ nom }: { nom: string }) {
  const { pathname, search, state } = useLocation();
  return <p data-testid="page">{`${nom} ${pathname}${search} ${JSON.stringify(state ?? null)}`}</p>;
}

const afficher = () =>
  render(
    <MemoryRouter initialEntries={['/complete-profile']}>
      <Routes>
        <Route path="/complete-profile" element={<CompleteProfile />} />
        <Route path="/aap/search" element={<Page nom="RECHERCHE" />} />
        <Route path="/dashboard/porteur" element={<Page nom="TABLEAU DE BORD" />} />
        <Route path="/abonnement/choisir" element={<Page nom="ABONNEMENT" />} />
      </Routes>
    </MemoryRouter>,
  );

// Laisse passer les rendus, transitions et effets restants (une redirection éventuelle) avant de lire la page finale
const laisserFinir = () => act(() => new Promise((r) => setTimeout(r, 50)));

beforeEach(() => {
  sessionStorage.clear();
  appels.setDoc.mockReset().mockResolvedValue(undefined);
  compte.creerDocumentUtilisateur.mockReset().mockResolvedValue(undefined);
  // Relecture du document users : le profil devient complet, comme après l'écriture de profileComplete
  compte.refreshUserProfile.mockReset().mockImplementation(async () => {
    await Promise.resolve();
    changerCompte({ userProfile: { ...PORTEUR_A_COMPLETER, profileComplete: true } });
  });
  changerCompte({ userProfile: PORTEUR_A_COMPLETER, loading: false });
});
afterEach(cleanup);
// jsdom 25 laisse window.event sur le dernier événement « change » après le clic d'une case à cocher (événement
// imbriqué), constaté le 2026-11-27 ; React en déduit une priorité « discrète » et rend la mise à jour du profil avant
// la navigation du parcours, ce qui masquait le défaut. Dans un navigateur, window.event est vide hors de la
// distribution d'un événement : le test rétablit ce comportement (React fixe lui-même la priorité dans ses gestionnaires).
Object.defineProperty(window, 'event', { configurable: true, get: () => undefined });

describe('fin du parcours d’intégration : la destination du parcours est tenue', () => {
  it('après un diagnostic : la recherche filtrée s’ouvre avec la marque de première arrivée, pas le tableau de bord', async () => {
    sessionStorage.setItem(
      'diagnostic',
      JSON.stringify({ type: 'ehpad', statut: 'etablissement-public', codePostal: '91000' }),
    );
    afficher();
    fireEvent.change(screen.getByLabelText(/Nom de la structure/), { target: { value: 'EHPAD Les Tilleuls' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Voir mes appels' }));

    await screen.findByTestId('page');
    await laisserFinir();
    expect(compte.refreshUserProfile).toHaveBeenCalled();
    expect(screen.getByTestId('page')).toHaveTextContent(
      'RECHERCHE /aap/search?pourMaStructure=1 {"premiereArrivee":true}',
    );
  });

  it('parcours à trois écrans, offre payante : le choix de l’abonnement s’ouvre, pas le tableau de bord', async () => {
    afficher();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Commencer' }));
    fireEvent.change(screen.getByLabelText(/Nom de la structure/), { target: { value: 'EHPAD Les Tilleuls' } });
    fireEvent.change(screen.getByLabelText(/Forme juridique/), { target: { value: 'association' } });
    fireEvent.change(screen.getByLabelText(/Ville/), { target: { value: 'Évry' } });
    fireEvent.change(screen.getByLabelText(/Code postal/), { target: { value: '91000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    fireEvent.change(screen.getByLabelText(/Type d'établissement/), { target: { value: 'ehpad' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    // Deux boutons « Choisir » (mensuel et annuel) : tous deux mènent au choix de l'abonnement
    fireEvent.click(screen.getAllByRole('button', { name: 'Choisir' })[0]);

    await screen.findByTestId('page');
    await laisserFinir();
    expect(screen.getByTestId('page')).toHaveTextContent('ABONNEMENT /abonnement/choisir');
  });
});

describe('profil déjà complet à l’arrivée : tableau de bord, comme avant', () => {
  it('profil complet dès l’ouverture de la page', async () => {
    changerCompte({ userProfile: { ...PORTEUR_A_COMPLETER, profileComplete: true } });
    afficher();
    expect(await screen.findByTestId('page')).toHaveTextContent('TABLEAU DE BORD /dashboard/porteur');
  });

  it('profil complet lu après l’ouverture de la page (compte encore en chargement à l’arrivée)', async () => {
    changerCompte({ userProfile: null, loading: true });
    afficher();
    expect(screen.queryByTestId('page')).toBeNull();
    act(() => changerCompte({ userProfile: { ...PORTEUR_A_COMPLETER, profileComplete: true }, loading: false }));
    expect(await screen.findByTestId('page')).toHaveTextContent('TABLEAU DE BORD /dashboard/porteur');
  });

  // Compte rechargé pendant que la page est ouverte (AuthContext repasse loading à vrai à chaque connexion) : l'arrivée
  // est notée de nouveau après ce chargement, comme avant la correction de la relecture
  it('compte rechargé sur la page avec un profil complet : tableau de bord', async () => {
    afficher();
    expect(screen.getByText(/Trois questions courtes/)).toBeInTheDocument();
    act(() => changerCompte({ loading: true }));
    act(() => changerCompte({ userProfile: { ...PORTEUR_A_COMPLETER, profileComplete: true }, loading: false }));
    expect(await screen.findByTestId('page')).toHaveTextContent('TABLEAU DE BORD /dashboard/porteur');
  });
});
