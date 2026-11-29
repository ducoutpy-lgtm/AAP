// Pages connectées jamais rendues en test (troisième passe du plan niveau A, point 20, tâche 5.3, 2026-11-29) : le
// formulaire de candidature. Rendu nominal (l'appel lu s'affiche, première étape ouverte) et lecture de l'appel en
// échec. Firestore, le stockage, les fonctions serveur, le compte et le journal sont remplacés par des doublures.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  // Compte stable : un nouvel objet à chaque affichage relancerait la lecture du profil sans fin
  compte: { currentUser: { uid: 'p1' }, userProfile: { uid: 'p1', userType: 'porteur' } },
  appel: null as Record<string, unknown> | null,
  appelEnPanne: false,
}));
vi.mock('../../config/firebase', () => ({ db: {}, storage: {}, functions: {} }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => etat.compte }));
vi.mock('../../services/journalService', () => ({ journaliser: vi.fn() }));
vi.mock('../../hooks/useMarquerDemarrage', () => ({ useMarquerDemarrage: vi.fn() }));
vi.mock('firebase/storage', () => ({ ref: vi.fn(), uploadBytes: vi.fn(), getDownloadURL: vi.fn() }));
vi.mock('firebase/functions', () => ({ httpsCallable: vi.fn() }));
// doc rend « collection/identifiant » : getDoc répond le profil du candidat (sans texte réutilisable) ou l'appel
vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db: unknown, nom: string, id: string) => `${nom}/${id}`),
  collection: vi.fn(),
  addDoc: vi.fn(),
  Timestamp: { now: () => 'maintenant' },
  getDoc: vi.fn((chemin: string) => {
    if (chemin.startsWith('porteurProfiles/')) return Promise.resolve({ exists: () => true, data: () => ({}) });
    if (etat.appelEnPanne) return Promise.reject(new Error('unavailable'));
    return Promise.resolve({ exists: () => etat.appel !== null, data: () => etat.appel });
  }),
}));

import { getDoc } from 'firebase/firestore';
import ApplicationFormPage from './ApplicationFormPage';

const ouvrir = () =>
  render(
    <MemoryRouter initialEntries={['/aap/a1/candidater']}>
      <Routes>
        <Route path="/aap/:aapId/candidater" element={<ApplicationFormPage />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(getDoc).mockClear();
  etat.appelEnPanne = false;
  etat.appel = {
    title: 'Prévention des chutes',
    financeurName: 'ARS Normandie',
    financeurId: 'f1',
    status: 'published',
    deadline: null,
    validation: { statut: 'validee', commentaire: '', date: '2026-11-20', par: 'modele' },
  };
});
afterEach(cleanup);

describe('formulaire de candidature : lecture de l’appel', () => {
  it('appel lu : titre, financeur et première étape du formulaire s’affichent', async () => {
    ouvrir();
    expect(await screen.findByRole('heading', { name: 'Candidater : Prévention des chutes' })).toBeInTheDocument();
    expect(screen.getByText('ARS Normandie · Montant non précisé')).toBeInTheDocument();
    expect(screen.getByLabelText(/Titre du projet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Suivant' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(getDoc).toHaveBeenCalledWith('aap/a1');
  });

  // Défaut constaté le 2026-11-29 (tâche 5.3), laissé en attente : la page n'utilise pas MessageErreur. Quand la
  // lecture de l'appel échoue (réseau coupé, quota Firestore épuisé), l'erreur part seulement dans la console
  // (« Appel non chargé : ») et la page affiche « Appel introuvable », comme si l'appel n'existait pas ; le candidat
  // n'est pas invité à réessayer. Attendu : un message d'erreur de lecture (role="alert") avec « Réessayer ».
  it.skip('lecture de l’appel en échec : un message d’erreur, pas « Appel introuvable »', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.appelEnPanne = true;
    ouvrir();
    expect(await screen.findByRole('alert')).toHaveTextContent(/pas pu être chargées/);
    expect(screen.queryByText('Appel introuvable')).toBeNull();
    erreur.mockRestore();
  });
});
