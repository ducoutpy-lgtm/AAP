// Page Mon profil (point 7 de la note du 2026-11-29) : une lecture du profil de structure en échec (réseau coupé, quota
// épuisé) laissait le profil vide ; la page renvoyait alors vers /complete-profile, le parcours d'intégration, comme
// pour un profil jamais rempli, sans proposer de réessayer. Le formulaire et les cartes sont remplacés par des doublures.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  profil: { structureName: 'EHPAD des Tilleuls' } as Record<string, unknown> | null,
  enPanne: false,
  // Objets stables d'un rendu à l'autre, comme ceux du vrai contexte : la page relit son profil quand ils changent
  compte: {
    // Jeton renouvelé : connexion d'il y a une minute, selon le serveur (contrôle fait avant la fenêtre de confirmation)
    currentUser: {
      uid: 'p1',
      getIdTokenResult: () =>
        Promise.resolve({ authTime: '2026-11-29T10:00:00Z', issuedAtTime: '2026-11-29T10:01:00Z' }),
    },
    userProfile: {
      uid: 'p1',
      email: 'p1@test.local',
      userType: 'porteur',
      profileComplete: true,
      subscriptionStatus: 'trial',
    },
    loading: false,
  },
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => etat.compte }));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn(() =>
    etat.enPanne
      ? Promise.reject(Object.assign(new Error('Lecture impossible'), { code: 'unavailable' }))
      : Promise.resolve({ exists: () => etat.profil !== null, data: () => etat.profil }),
  ),
}));
vi.mock('./CompletePorteurProfile', () => ({
  default: ({ profilExistant }: { profilExistant: { structureName: string } }) => (
    <p>Formulaire de {profilExistant.structureName}</p>
  ),
}));
vi.mock('./CompleteFinanceurProfile', () => ({ default: () => null }));
vi.mock('../../components/profil/TextesReutilisablesCarte', () => ({ TextesReutilisablesCarte: () => null }));
vi.mock('../../components/profil/PreferenceCourrielCarte', () => ({ PreferenceCourrielCarte: () => null }));
vi.mock('../../services/exportService', () => ({ exporterMesDonnees: vi.fn() }));
vi.mock('../../services/suppressionService', () => ({ supprimerMonCompte: vi.fn() }));

import ProfilPage from './ProfilPage';
import { supprimerMonCompte } from '../../services/suppressionService';

const ouvrir = () =>
  render(
    <MemoryRouter initialEntries={['/profil']}>
      <Routes>
        <Route path="/profil" element={<ProfilPage />} />
        <Route path="/complete-profile" element={<p>Parcours d’intégration</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe('Mon profil : lecture du profil de structure', () => {
  beforeEach(() => {
    etat.profil = { structureName: 'EHPAD des Tilleuls' };
    etat.enPanne = false;
  });
  afterEach(cleanup);

  it('profil lu : le formulaire pré-rempli s’affiche', async () => {
    ouvrir();
    expect(await screen.findByText('Formulaire de EHPAD des Tilleuls')).toBeInTheDocument();
  });

  it('profil absent : renvoi vers le parcours d’intégration, sans message d’erreur', async () => {
    etat.profil = null;
    ouvrir();
    expect(await screen.findByText('Parcours d’intégration')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('lecture en échec : un message d’erreur avec « Réessayer », pas le parcours d’intégration ; « Réessayer » relit', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.enPanne = true;
    ouvrir();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Parcours d’intégration')).toBeNull();
    etat.enPanne = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('Formulaire de EHPAD des Tilleuls')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    erreur.mockRestore();
  });
});

// Point 9 de la note du 2026-11-29 : la connexion récente est revérifiée par le service après la fenêtre de
// confirmation ; son refus (code de Firebase « auth/requires-recent-login ») demande de se reconnecter, et non le
// message d'échec générique
describe('Mon profil : suppression du compte', () => {
  afterEach(cleanup);

  it('connexion devenue trop ancienne pendant la confirmation : la page demande de se reconnecter', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(supprimerMonCompte).mockRejectedValueOnce(
      Object.assign(new Error('Connexion trop ancienne'), { code: 'auth/requires-recent-login' }),
    );
    ouvrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Supprimer mon compte' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmer' }));
    expect(await screen.findByText(/la suppression demande une connexion récente/)).toBeInTheDocument();
    // Message annoncé par les lecteurs d'écran (point 13 de la note du 2026-11-29)
    expect(screen.getByRole('alert')).toHaveTextContent(/la suppression demande une connexion récente/);
    expect(screen.queryByText(/La suppression n'a pas abouti/)).toBeNull();
    expect(supprimerMonCompte).toHaveBeenCalledTimes(1);
    erreur.mockRestore();
  });

  // Relecture du 2026-11-29, constat 6 : le service garde une minute de marge pour les effacements, la page n'en gardait
  // aucune. Connecté depuis 4 min 30 s, le compte voyait la fenêtre de confirmation s'ouvrir, confirmait, puis le service
  // refusait ; le message promettait cinq minutes alors que la fenêtre réelle est de quatre.
  it('connexion de plus de quatre minutes : reconnexion demandée avant la confirmation, fenêtre de quatre minutes annoncée', async () => {
    const jetonInitial = etat.compte.currentUser.getIdTokenResult;
    etat.compte.currentUser.getIdTokenResult = () =>
      Promise.resolve({ authTime: '2026-11-29T10:00:00Z', issuedAtTime: '2026-11-29T10:04:30Z' });
    vi.mocked(supprimerMonCompte).mockClear();
    try {
      ouvrir();
      fireEvent.click(await screen.findByRole('button', { name: 'Supprimer mon compte' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/recommencez dans les quatre minutes/);
      expect(screen.queryByRole('button', { name: 'Confirmer' })).toBeNull();
      expect(supprimerMonCompte).not.toHaveBeenCalled();
    } finally {
      etat.compte.currentUser.getIdTokenResult = jetonInitial;
    }
  });
});

// Relecture finale du 2026-12-01 (interface 2) : la confirmation, écrite pour le candidat, ne disait pas au financeur ce
// que deviennent ses appels ni les candidatures qu'il a reçues
describe('Mon profil : suppression du compte d’un financeur', () => {
  afterEach(cleanup);

  it('la confirmation dit ce que deviennent ses appels et les candidatures reçues', async () => {
    const roleInitial = etat.compte.userProfile.userType;
    etat.compte.userProfile.userType = 'financeur';
    try {
      ouvrir();
      fireEvent.click(await screen.findByRole('button', { name: 'Supprimer mon compte' }));
      expect(await screen.findByText(/appels publiés seront clôturés/)).toBeInTheDocument();
      expect(
        screen.getByText(/brouillons et vos appels en attente de validation seront supprimés/),
      ).toBeInTheDocument();
      expect(screen.getByText(/candidatures déjà reçues/)).toBeInTheDocument();
    } finally {
      etat.compte.userProfile.userType = roleInitial;
    }
  });

  // Second tour, relecture du lot « application » (problème 5) : un financeur suspendu ne peut plus clôturer ni supprimer
  // ses appels ; la page affichait l'échec générique (« Reconnectez-vous et recommencez »), sans issue
  it('financeur suspendu : la page dit la suspension et renvoie au délégué à la protection des données', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    const roleInitial = etat.compte.userProfile.userType;
    etat.compte.userProfile.userType = 'financeur';
    vi.mocked(supprimerMonCompte).mockRejectedValueOnce(
      Object.assign(new Error('Compte suspendu'), { code: 'suppression-compte-suspendu' }),
    );
    try {
      ouvrir();
      fireEvent.click(await screen.findByRole('button', { name: 'Supprimer mon compte' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Confirmer' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/Compte suspendu/);
      expect(screen.getByRole('alert')).toHaveTextContent(/délégué à la protection des données/);
      expect(screen.queryByText(/La suppression n'a pas abouti/)).toBeNull();
    } finally {
      etat.compte.userProfile.userType = roleInitial;
      erreur.mockRestore();
    }
  });

  it('candidat : la confirmation ne parle pas d’appels', async () => {
    ouvrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Supprimer mon compte' }));
    expect(await screen.findByRole('button', { name: 'Confirmer' })).toBeInTheDocument();
    expect(screen.queryByText(/appels publiés seront clôturés/)).toBeNull();
  });

  // Relecture finale du 2026-12-01 (donnees-rgpd 5) : « sans votre identifiant » était inexact pour la conversation liée
  it('candidat : la confirmation dit que la conversation garde son identifiant technique, sans ses messages', async () => {
    ouvrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Supprimer mon compte' }));
    expect(
      await screen.findByText(/conversations liées garderont votre identifiant technique, sans vos messages/),
    ).toBeInTheDocument();
  });
});
