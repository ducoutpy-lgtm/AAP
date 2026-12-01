// Inscription après un diagnostic de l'accueil (changement diagnostic-public, tâches 6.1 et 6.2, décisions D4 à D6,
// 2026-11-27). Les réponses du diagnostic arrivent par la mémoire de session (clé « diagnostic ») ; l'intégration tient
// alors en un écran et le profil porte le type, le statut, le code postal et la région donnés, avec la marque d'origine.
// Sans réponses, le parcours à trois écrans reste celui d'avant. Firestore et le compte sont remplacés par des doublures.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';

const appels = vi.hoisted(() => ({ setDoc: vi.fn() }));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, collection: string, id: string) => `${collection}/${id}`,
  setDoc: appels.setDoc,
  Timestamp: { now: () => 'MAINTENANT' },
  serverTimestamp: () => 'DATE_DU_SERVEUR',
}));
const compte = vi.hoisted(() => ({
  currentUser: { uid: 'u1', email: 'directrice@ehpad-exemple.fr' },
  creerDocumentUtilisateur: vi.fn(),
  refreshUserProfile: vi.fn(),
}));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => compte }));

import ParcoursIntegrationPage from './ParcoursIntegrationPage';

const REPONSES = { type: 'ehpad', statut: 'etablissement-public', codePostal: '91000' };
// Sous-titre de l'écran d'accueil du parcours à trois écrans (le titre « Bienvenue sur AAP Santé » est commun aux deux)
const ACCUEIL_TROIS_ECRANS = 'Trois questions courtes pour trouver les appels à projets faits pour votre structure.';
const REPRISE =
  'Nous avons repris vos réponses : EHPAD, Établissement public de santé ou médico-social, Île-de-France. Il manque le nom de votre structure.';

// Page d'arrivée : adresse et état de navigation, pour vérifier la recherche filtrée et la marque de première arrivée
function Arrivee() {
  const { pathname, search, state } = useLocation();
  return <p data-testid="arrivee">{`${pathname}${search} ${JSON.stringify(state)}`}</p>;
}

const afficher = (roleInitial?: 'porteur' | 'financeur') =>
  render(
    <MemoryRouter initialEntries={['/complete-profile']}>
      <Routes>
        <Route path="/complete-profile" element={<ParcoursIntegrationPage roleInitial={roleInitial} />} />
        <Route path="/aap/search" element={<Arrivee />} />
      </Routes>
    </MemoryRouter>,
  );

const profilEcrit = () => appels.setDoc.mock.calls.find(([ref]) => ref === 'porteurProfiles/u1')?.[1];

beforeEach(() => {
  sessionStorage.clear();
  appels.setDoc.mockReset().mockResolvedValue(undefined);
  compte.creerDocumentUtilisateur.mockReset().mockResolvedValue(undefined);
  compte.refreshUserProfile.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

describe('intégration après un diagnostic', () => {
  it('un seul écran, profil enregistré avec les réponses et la marque d’origine, réponses effacées, recherche filtrée', async () => {
    sessionStorage.setItem('diagnostic', JSON.stringify(REPONSES));
    afficher('porteur');

    expect(screen.getByText(REPRISE)).toBeInTheDocument();
    // Ni écran d'accueil du parcours à trois écrans, ni étapes, ni écran d'offres
    expect(screen.queryByText(ACCUEIL_TROIS_ECRANS)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Commencer' })).toBeNull();
    expect(screen.queryByText(/Étape 1 sur 3/)).toBeNull();
    expect(screen.queryByText('Choisissez votre offre')).toBeNull();

    const enregistrer = screen.getByRole('button', { name: 'Voir mes appels' });
    expect(enregistrer).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Nom de la structure/), { target: { value: '  EHPAD Les Tilleuls ' } });
    expect(enregistrer).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(enregistrer).toBeEnabled();
    fireEvent.click(enregistrer);

    expect(await screen.findByTestId('arrivee')).toHaveTextContent(
      '/aap/search?pourMaStructure=1 {"premiereArrivee":true}',
    );
    expect(profilEcrit()).toEqual({
      userId: 'u1',
      structureName: 'EHPAD Les Tilleuls',
      structureType: 'etablissement-public',
      secteurActivite: 'sante',
      domainesIntervention: [],
      typeEtablissement: 'ehpad',
      tailleTranche: null,
      budgetTranche: null,
      publics: [],
      // Ville vide (décision D5) : elle se complète dans Mon profil
      address: { city: '', postalCode: '91000', region: 'ile-de-france', country: 'France' },
      contactPerson: { firstName: '', lastName: '', email: 'directrice@ehpad-exemple.fr' },
      origine: 'diagnostic',
      diagnosticLe: 'DATE_DU_SERVEUR',
      updatedAt: 'MAINTENANT',
    });
    expect(appels.setDoc).toHaveBeenCalledWith(
      'users/u1',
      // Date d'acceptation des CGU du serveur, seule valeur que la règle accepte (relecture du 2026-12-01, constat 9)
      { profileComplete: true, cguAccepteLe: 'DATE_DU_SERVEUR' },
      { merge: true },
    );
    // Compte créé par courriel : le document utilisateur existe déjà, il n'est pas recréé
    expect(compte.creerDocumentUtilisateur).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('diagnostic')).toBeNull();
  });

  it('connexion Google (sans document utilisateur) : même écran, rôle candidat présélectionné et créé', async () => {
    sessionStorage.setItem('diagnostic', JSON.stringify(REPONSES));
    afficher();

    expect(screen.getByText(REPRISE)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Candidat/ })).toHaveClass('border-primary-600');
    fireEvent.change(screen.getByLabelText(/Nom de la structure/), { target: { value: 'EHPAD Les Tilleuls' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Voir mes appels' }));

    expect(await screen.findByTestId('arrivee')).toHaveTextContent('/aap/search?pourMaStructure=1');
    expect(compte.creerDocumentUtilisateur).toHaveBeenCalledWith('porteur');
    expect(profilEcrit()).toMatchObject({ origine: 'diagnostic', typeEtablissement: 'ehpad' });
  });

  // Décision du 2026-11-27 (« Mêmes filtres à l'arrivée ») : même une région inconnue s'ouvre sur les critères du
  // diagnostic (appels nationaux seulement), et non plus sur une recherche sans filtre
  it('région inconnue (98000) : dite dans le rappel, recherche ouverte sur les critères du diagnostic', async () => {
    sessionStorage.setItem('diagnostic', JSON.stringify({ ...REPONSES, codePostal: '98000' }));
    afficher('porteur');
    expect(
      screen.getByText(/Établissement public de santé ou médico-social, région non reconnue\./),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Nom de la structure/), { target: { value: 'EHPAD Les Tilleuls' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Voir mes appels' }));
    expect(await screen.findByTestId('arrivee')).toHaveTextContent(
      /^\/aap\/search\?pourMaStructure=1 \{"premiereArrivee":true\}$/,
    );
    expect(profilEcrit()).toMatchObject({ address: { postalCode: '98000', region: '' } });
  });

  it('connexion Google, choix « Financeur » : retour au parcours à trois écrans du financeur', () => {
    sessionStorage.setItem('diagnostic', JSON.stringify(REPONSES));
    afficher();
    fireEvent.click(screen.getByRole('button', { name: /Financeur/ }));
    expect(screen.queryByText(REPRISE)).toBeNull();
    expect(screen.getByText(ACCUEIL_TROIS_ECRANS)).toBeInTheDocument();
  });

  it('échec de l’enregistrement : message affiché, réponses gardées pour réessayer', async () => {
    sessionStorage.setItem('diagnostic', JSON.stringify(REPONSES));
    appels.setDoc.mockRejectedValue(Object.assign(new Error('Firebase: unavailable'), { code: 'unavailable' }));
    afficher('porteur');
    fireEvent.change(screen.getByLabelText(/Nom de la structure/), { target: { value: 'EHPAD Les Tilleuls' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Voir mes appels' }));
    expect(await screen.findByText(/Connexion au service impossible/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Voir mes appels' })).toBeEnabled());
    expect(screen.queryByTestId('arrivee')).toBeNull();
    expect(JSON.parse(sessionStorage.getItem('diagnostic') ?? 'null')).toEqual(REPONSES);
  });

  // Second tour (relecture du lot « règles et dates », problème 4) : la règle n'accepte l'acceptation des CGU qu'une fois
  // (et la création du document users qu'une fois) ; après une écriture réussie suivie d'une relecture du profil en
  // échec, le second clic les réécrivait, la règle refusait, et la personne restait bloquée sur une erreur
  it.each([
    ['compte par courriel', 'porteur' as const],
    ['connexion Google', undefined],
  ])('%s : relecture du profil en échec puis nouvel essai, rien n’est réécrit deux fois', async (_cas, roleInitial) => {
    sessionStorage.setItem('diagnostic', JSON.stringify(REPONSES));
    const refus = () =>
      Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }));
    compte.refreshUserProfile.mockRejectedValueOnce(
      Object.assign(new Error('Firebase: unavailable'), { code: 'unavailable' }),
    );
    afficher(roleInitial);
    fireEvent.change(screen.getByLabelText(/Nom de la structure/), { target: { value: 'EHPAD Les Tilleuls' } });
    fireEvent.click(screen.getByRole('checkbox'));
    const enregistrer = screen.getByRole('button', { name: 'Voir mes appels' });
    fireEvent.click(enregistrer);
    expect(await screen.findByText(/Connexion au service impossible/)).toBeInTheDocument();
    await waitFor(() => expect(enregistrer).toBeEnabled());
    // Comme les règles : une seconde acceptation des CGU, ou une seconde création du document, est refusée
    appels.setDoc.mockImplementation((ref: string, donnees: Record<string, unknown>) =>
      ref === 'users/u1' && 'cguAccepteLe' in donnees ? refus() : Promise.resolve(),
    );
    compte.creerDocumentUtilisateur.mockImplementation(refus);
    fireEvent.click(enregistrer);
    expect(await screen.findByTestId('arrivee')).toHaveTextContent('/aap/search?pourMaStructure=1');
    expect(appels.setDoc.mock.calls.filter(([ref]) => ref === 'users/u1')).toHaveLength(1);
    expect(compte.creerDocumentUtilisateur).toHaveBeenCalledTimes(roleInitial ? 0 : 1);
  });
});

describe('intégration sans diagnostic : parcours à trois écrans inchangé', () => {
  it('accueil, puis trois étapes, jusqu’à l’écran des offres', () => {
    afficher('porteur');
    expect(screen.getByText(ACCUEIL_TROIS_ECRANS)).toBeInTheDocument();
    expect(screen.queryByText(/Nous avons repris vos réponses/)).toBeNull();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Commencer' }));
    expect(screen.getByText('Étape 1 sur 3')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Nom de la structure/), { target: { value: 'EHPAD Les Tilleuls' } });
    fireEvent.change(screen.getByLabelText(/Forme juridique/), { target: { value: 'association' } });
    fireEvent.change(screen.getByLabelText(/Ville/), { target: { value: 'Évry' } });
    fireEvent.change(screen.getByLabelText(/Code postal/), { target: { value: '91000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(screen.getByText('Étape 2 sur 3')).toBeInTheDocument();
    // Type d'établissement trouvé par son étiquette (reliée au champ depuis le point 13 de la note du 2026-11-29)
    fireEvent.change(screen.getByLabelText(/Type d'établissement/), { target: { value: 'ehpad' } });
    fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(screen.getByText('Étape 3 sur 3')).toBeInTheDocument();
    expect(screen.getByText('Choisissez votre offre')).toBeInTheDocument();
  });

  it('réponses gardées mais compte financeur : parcours à trois écrans', () => {
    sessionStorage.setItem('diagnostic', JSON.stringify(REPONSES));
    afficher('financeur');
    expect(screen.getByText(ACCUEIL_TROIS_ECRANS)).toBeInTheDocument();
    expect(screen.queryByText(REPRISE)).toBeNull();
  });

  it('réponses illisibles ou hors des listes : parcours à trois écrans', () => {
    sessionStorage.setItem('diagnostic', '{pas du json');
    afficher('porteur');
    expect(screen.getByText(ACCUEIL_TROIS_ECRANS)).toBeInTheDocument();
    cleanup();
    sessionStorage.setItem('diagnostic', JSON.stringify({ ...REPONSES, type: 'inconnu' }));
    afficher('porteur');
    expect(screen.getByText(ACCUEIL_TROIS_ECRANS)).toBeInTheDocument();
    cleanup();
    sessionStorage.setItem('diagnostic', JSON.stringify({ ...REPONSES, codePostal: '910' }));
    afficher('porteur');
    expect(screen.getByText(ACCUEIL_TROIS_ECRANS)).toBeInTheDocument();
  });
});

// Constat C9 de la relecture du diagnostic public (2026-11-27) : la fin du parcours ajoutait une entrée à l'historique ;
// un retour arrière dans les 10 secondes (marque « parcours tout juste terminé ») rouvrait le parcours d'un profil déjà
// complet au lieu de le renvoyer au tableau de bord. L'arrivée remplace désormais l'entrée du parcours.
describe('fin du parcours et retour arrière', () => {
  function ArriveeAvecRetour() {
    const navigate = useNavigate();
    return (
      <button type="button" onClick={() => navigate(-1)}>
        Retour arrière
      </button>
    );
  }

  it('après l’arrivée, le retour arrière mène à la page d’avant le parcours, pas au parcours', async () => {
    sessionStorage.setItem('diagnostic', JSON.stringify(REPONSES));
    render(
      <MemoryRouter initialEntries={['/avant', '/complete-profile']} initialIndex={1}>
        <Routes>
          <Route path="/avant" element={<p>Page d’avant le parcours</p>} />
          <Route path="/complete-profile" element={<ParcoursIntegrationPage roleInitial="porteur" />} />
          <Route path="/aap/search" element={<ArriveeAvecRetour />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText(/Nom de la structure/), { target: { value: 'EHPAD Les Tilleuls' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Voir mes appels' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Retour arrière' }));
    expect(await screen.findByText('Page d’avant le parcours')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Nom de la structure/)).toBeNull();
  });
});
