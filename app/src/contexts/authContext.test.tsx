// Tests du vrai AuthProvider (relecture, constat 44) : auth.test.tsx remplace useAuth par une doublure, donc le choix de
// persistance de « Se souvenir de moi » (décision 36, lot 6.2) et le chargement tenu jusqu'à la lecture du profil
// (lot 3.5) n'étaient couverts par aucun test. Ici seuls firebase/auth, firebase/firestore, la configuration Firebase et
// le journal sont simulés : aucun appel à Firebase.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const simu = vi.hoisted(() => ({
  auth: { nom: 'auth-simule' },
  db: { nom: 'db-simule' },
  locale: { type: 'LOCAL' },
  session: { type: 'SESSION' },
  // rappel passé à onAuthStateChanged par le contexte, appelé par le test comme Firebase le ferait
  rappel: null as null | ((user: { uid: string } | null) => Promise<void>),
}));

vi.mock('../config/firebase', () => ({ auth: simu.auth, db: simu.db }));
vi.mock('firebase/auth', () => ({
  browserLocalPersistence: simu.locale,
  browserSessionPersistence: simu.session,
  setPersistence: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  onAuthStateChanged: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  signInWithPopup: vi.fn(),
  GoogleAuthProvider: vi.fn(),
  signOut: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  sendEmailVerification: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db: unknown, collection: string, id: string) => `${collection}/${id}`),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  Timestamp: { now: vi.fn(), fromDate: vi.fn() },
  serverTimestamp: vi.fn(() => 'date-du-serveur'),
}));
vi.mock('../services/journalService', () => ({ journaliser: vi.fn() }));
// Fin de l'essai lue de la trace essais/{uid} (correction C2, 2026-11-27) : jouée contre les règles dans
// tests/rules/firestore.rules.test.ts
vi.mock('../services/essaiService', () => ({ finDeLEssai: vi.fn() }));
// Copie des fiches publiées gardée pour la session (point 2 de la note du 2026-11-29, choix D10)
vi.mock('../services/appelsPublies', () => ({ viderCacheAppels: vi.fn() }));

import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { getDoc, setDoc } from 'firebase/firestore';
import { finDeLEssai } from '../services/essaiService';
import { viderCacheAppels } from '../services/appelsPublies';
import { AuthProvider, useAuth } from './AuthContext';
import { ProtectedRoute } from '../components/guards/ProtectedRoute';
import { messageErreur } from '../utils/erreurs';

type Contexte = ReturnType<typeof useAuth>;
type Etat = { uid: string | null; loading: boolean; role: string | null };

// Composant témoin : garde le contexte courant et note l'état vu à chaque rendu
let contexte: Contexte;
let etats: Etat[];
function Temoin() {
  contexte = useAuth();
  etats.push({
    uid: contexte.currentUser?.uid ?? null,
    loading: contexte.loading,
    role: (contexte.userProfile?.userType as string | undefined) ?? null,
  });
  return null;
}
const monter = () =>
  render(
    <AuthProvider>
      <Temoin />
    </AuthProvider>,
  );

beforeEach(() => {
  etats = [];
  simu.rappel = null;
  vi.mocked(onAuthStateChanged)
    .mockReset()
    .mockImplementation(((_auth: unknown, rappel: typeof simu.rappel) => {
      simu.rappel = rappel;
      return () => {};
    }) as never);
  vi.mocked(setPersistence).mockReset().mockResolvedValue(undefined);
  vi.mocked(signInWithEmailAndPassword)
    .mockReset()
    .mockResolvedValue({ user: { uid: 'u1' } } as never);
  // compte sans document users : la connexion n'écrit pas de ligne de journal
  vi.mocked(getDoc)
    .mockReset()
    .mockResolvedValue({ exists: () => false } as never);
});
afterEach(cleanup);

describe('connexion et « Se souvenir de moi » (décision 36)', () => {
  it('case décochée : session fermée avec le navigateur, réglée avant la connexion', async () => {
    monter();
    await act(() => contexte.login('a@test.local', 'secret12', false));
    expect(setPersistence).toHaveBeenCalledWith(simu.auth, simu.session);
    expect(signInWithEmailAndPassword).toHaveBeenCalledWith(simu.auth, 'a@test.local', 'secret12');
    expect(vi.mocked(setPersistence).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(signInWithEmailAndPassword).mock.invocationCallOrder[0],
    );
  });

  it('case cochée ou non précisée : session gardée', async () => {
    monter();
    await act(() => contexte.login('a@test.local', 'secret12', true));
    expect(setPersistence).toHaveBeenLastCalledWith(simu.auth, simu.locale);
    await act(() => contexte.login('a@test.local', 'secret12'));
    expect(setPersistence).toHaveBeenLastCalledWith(simu.auth, simu.locale);
    expect(setPersistence).not.toHaveBeenCalledWith(simu.auth, simu.session);
  });
});

describe('déconnexion', () => {
  it('vide la copie des fiches publiées gardée pour la session, après la déconnexion', async () => {
    vi.mocked(signOut).mockReset().mockResolvedValue(undefined);
    vi.mocked(viderCacheAppels).mockReset();
    monter();
    await act(() => contexte.logout());
    expect(signOut).toHaveBeenCalledWith(simu.auth);
    expect(viderCacheAppels).toHaveBeenCalledTimes(1);
    expect(vi.mocked(signOut).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(viderCacheAppels).mock.invocationCallOrder[0],
    );
  });
});

describe('chargement tenu jusqu’à la lecture du profil (lot 3.5)', () => {
  it('après une page vue déconnectée, la connexion garde loading vrai tant que le profil n’est pas lu', async () => {
    monter();
    // Firebase répond d'abord « aucun compte » : la page de connexion s'affiche
    await act(() => simu.rappel!(null));
    expect(etats[etats.length - 1]).toEqual({ uid: null, loading: false, role: null });

    // puis le compte arrive ; la lecture de son document users reste en attente
    let lireProfil!: (snap: unknown) => void;
    vi.mocked(getDoc).mockReturnValueOnce(new Promise((resoudre) => (lireProfil = resoudre)) as never);
    let arrivee!: Promise<void>;
    act(() => {
      arrivee = simu.rappel!({ uid: 'u1' });
    });
    expect(etats[etats.length - 1]).toEqual({ uid: 'u1', loading: true, role: null });

    await act(async () => {
      lireProfil({ exists: () => true, data: () => ({ userType: 'porteur' }) });
      await arrivee;
    });
    expect(etats[etats.length - 1]).toEqual({ uid: 'u1', loading: false, role: 'porteur' });
    // aucun rendu n'a montré le compte connecté, sans profil, comme chargé
    expect(etats.filter((e) => e.uid && !e.loading && !e.role)).toEqual([]);
  });
});

// Lecture de profil devenue périmée (relecture, défaut signalé par le groupe « tests-fuseau ») : une déconnexion ou un
// changement de compte survient pendant la lecture du document users ; sa réponse tardive ne doit plus rien écrire
describe('lecture du profil devenue périmée', () => {
  // getDoc reste en attente ; le test répond quand il veut
  const lectureEnAttente = () => {
    let repondre!: (role: string) => void;
    vi.mocked(getDoc).mockReturnValueOnce(
      new Promise((resoudre) => {
        repondre = (role) => resoudre({ exists: () => true, data: () => ({ userType: role }) });
      }) as never,
    );
    return (role: string) => repondre(role);
  };

  it('déconnexion pendant la lecture : aucun profil sans compte connecté', async () => {
    monter();
    const repondreU1 = lectureEnAttente();
    let arriveeU1!: Promise<void>;
    act(() => {
      arriveeU1 = simu.rappel!({ uid: 'u1' });
    });
    await act(() => simu.rappel!(null));

    await act(async () => {
      repondreU1('porteur');
      await arriveeU1;
    });
    expect(etats[etats.length - 1]).toEqual({ uid: null, loading: false, role: null });
  });

  it('changement de compte u1 puis u2, la lecture de u1 finit après celle de u2 : u2 garde son propre rôle', async () => {
    monter();
    const repondreU1 = lectureEnAttente();
    const repondreU2 = lectureEnAttente();
    let arriveeU1!: Promise<void>;
    let arriveeU2!: Promise<void>;
    act(() => {
      arriveeU1 = simu.rappel!({ uid: 'u1' });
    });
    act(() => {
      arriveeU2 = simu.rappel!({ uid: 'u2' });
    });

    await act(async () => {
      repondreU2('financeur');
      await arriveeU2;
    });
    expect(etats[etats.length - 1]).toEqual({ uid: 'u2', loading: false, role: 'financeur' });

    await act(async () => {
      repondreU1('porteur');
      await arriveeU1;
    });
    expect(etats[etats.length - 1]).toEqual({ uid: 'u2', loading: false, role: 'financeur' });
    expect(etats.filter((e) => e.uid === 'u2' && e.role === 'porteur')).toEqual([]);
  });
});

// Profil illisible (point 7 de la note du 2026-11-29) : une lecture du document users en échec (réseau coupé, quota
// épuisé) était traitée comme un compte sans document ; l'utilisateur était alors envoyé dans le parcours d'intégration,
// qui propose de créer le compte. Attendu : un message d'erreur avec « Réessayer », qui relit le profil.
describe('profil illisible : une erreur, pas le parcours d’intégration (point 7)', () => {
  const ouvrirPage = () =>
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/complete-profile']}>
          <Routes>
            <Route
              path="/complete-profile"
              element={
                <ProtectedRoute>
                  <p>Parcours d’intégration</p>
                </ProtectedRoute>
              }
            />
            <Route path="/login" element={<p>Connexion</p>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

  it('lecture en échec : un message avec « Réessayer » à la place de la page, qui relit le profil', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    ouvrirPage();
    vi.mocked(getDoc).mockRejectedValueOnce(Object.assign(new Error('Quota'), { code: 'resource-exhausted' }));
    await act(() => simu.rappel!({ uid: 'u1' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/compte n'a pas pu être chargé/);
    expect(screen.queryByText('Parcours d’intégration')).toBeNull();

    vi.mocked(getDoc).mockResolvedValueOnce({ exists: () => true, data: () => ({ userType: 'porteur' }) } as never);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    });
    expect(await screen.findByText('Parcours d’intégration')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(getDoc).toHaveBeenLastCalledWith('users/u1');
    erreur.mockRestore();
  });

  it('compte sans document (première connexion Google) : la page s’affiche, sans message d’erreur', async () => {
    ouvrirPage();
    await act(() => simu.rappel!({ uid: 'u1' }));
    expect(screen.getByText('Parcours d’intégration')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

// Registre des suspensions (question 51, 2026-11-26) : la règle refuse la création du document users d'un compte
// suspendu ; l'écran d'inscription montrait « Action refusée : vous n'avez pas les droits nécessaires. »
describe('inscription et compte suspendu (question 51)', () => {
  beforeEach(() => {
    vi.mocked(createUserWithEmailAndPassword)
      .mockReset()
      .mockResolvedValue({ user: { uid: 'u9', email: 'n@test.local' } } as never);
    vi.mocked(sendEmailVerification).mockReset().mockResolvedValue(undefined);
    vi.mocked(setDoc).mockReset().mockResolvedValue(undefined);
    vi.mocked(finDeLEssai)
      .mockReset()
      .mockResolvedValue('fin-de-la-trace' as never);
  });

  it('compte non suspendu : document users en essai, puis profil vide', async () => {
    monter();
    await act(() => contexte.signup('n@test.local', 'secret12', 'porteur'));
    expect(setDoc).toHaveBeenCalledWith(
      'users/u9',
      expect.objectContaining({ email: 'n@test.local', userType: 'porteur', subscriptionStatus: 'trial' }),
    );
    // Correction C2 : la fin de l'essai est celle de la trace du compte, pas l'horloge du poste
    expect(finDeLEssai).toHaveBeenCalledWith(simu.db, 'u9');
    expect(setDoc).toHaveBeenCalledWith('users/u9', expect.objectContaining({ trialEndsAt: 'fin-de-la-trace' }));
    // Relecture du 2026-12-01 (constat 1) : date de création du serveur, seule valeur que la règle accepte
    expect(setDoc).toHaveBeenCalledWith('users/u9', expect.objectContaining({ createdAt: 'date-du-serveur' }));
    expect(setDoc).toHaveBeenCalledWith('porteurProfiles/u9', expect.objectContaining({ userId: 'u9' }));
  });

  it('compte suspendu : la création refusée donne un message qui dit la suspension', async () => {
    vi.mocked(setDoc).mockRejectedValueOnce(
      Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }),
    );
    monter();
    let erreur: unknown;
    await act(async () => {
      erreur = await contexte.signup('n@test.local', 'secret12', 'porteur').catch((e: unknown) => e);
    });
    expect(messageErreur(erreur, "Échec de l'inscription")).toMatch(/suspendu/);
    expect(messageErreur(erreur, "Échec de l'inscription")).toMatch(/Contact/);
    // le profil n'est pas écrit après le refus
    expect(setDoc).toHaveBeenCalledTimes(1);
  });

  // Contre-vérification du 2026-11-26 : le parcours d'intégration crée le document dès que le profil est nul, ce qui
  // arrive aussi quand sa lecture a échoué ; le document existe alors, et le refus vient de la règle de mise à jour
  it('document users déjà présent : un refus garde le message générique, pas « compte suspendu »', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    monter();
    vi.mocked(getDoc).mockRejectedValueOnce(Object.assign(new Error('Lecture impossible'), { code: 'unavailable' }));
    await act(() => simu.rappel!({ uid: 'u9' }));
    vi.mocked(getDoc).mockResolvedValueOnce({ exists: () => true } as never);
    vi.mocked(setDoc).mockRejectedValueOnce(
      Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }),
    );
    let erreur: unknown;
    await act(async () => {
      erreur = await contexte.creerDocumentUtilisateur('porteur').catch((e: unknown) => e);
    });
    expect(messageErreur(erreur, "Échec de l'inscription")).toMatch(/droits/);
    expect(messageErreur(erreur, "Échec de l'inscription")).not.toMatch(/suspendu/);
    vi.mocked(console.error).mockRestore();
  });

  // Second tour de la relecture critique finale du 2026-12-01 (sécurité, constat 6) : la marque comptesSupprimes/{uid}
  // interdit de recréer le document users ; un compte dont la suppression s'est interrompue après l'effacement de ce
  // document (réseau) se reconnecte, et le refus lui disait « compte suspendu »
  it('compte supprimé (marque posée) : le refus dit la suppression et le délégué, pas « compte suspendu »', async () => {
    vi.mocked(getDoc).mockImplementation(((ref: string) =>
      Promise.resolve({ exists: () => ref === 'comptesSupprimes/u9' })) as never);
    monter();
    await act(() => simu.rappel!({ uid: 'u9' }));
    vi.mocked(setDoc).mockRejectedValueOnce(
      Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }),
    );
    let erreur: unknown;
    await act(async () => {
      erreur = await contexte.creerDocumentUtilisateur('porteur').catch((e: unknown) => e);
    });
    const message = messageErreur(erreur, "Échec de l'inscription");
    expect(message).not.toMatch(/suspendu/);
    expect(message).toMatch(/supprimé/);
    expect(message).toMatch(/délégué à la protection des données/);
  });
});
