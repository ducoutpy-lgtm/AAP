// Pages connectées jamais rendues en test (troisième passe du plan niveau A, point 20, tâche 5.3, 2026-11-29) : le
// formulaire de candidature. Rendu nominal (l'appel lu s'affiche, première étape ouverte) et lecture de l'appel en
// échec. Firestore, le stockage, les fonctions serveur, le compte et le journal sont remplacés par des doublures.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
  serverTimestamp: () => 'date-du-serveur',
  getDoc: vi.fn((chemin: string) => {
    if (chemin.startsWith('porteurProfiles/')) return Promise.resolve({ exists: () => true, data: () => ({}) });
    if (etat.appelEnPanne) return Promise.reject(new Error('unavailable'));
    return Promise.resolve({ exists: () => etat.appel !== null, data: () => etat.appel });
  }),
}));

import { getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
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

  // Défaut constaté le 2026-11-29 (tâche 5.3), corrigé par 2261007 : quand la lecture de l'appel échouait (réseau
  // coupé, quota Firestore épuisé), la page affichait « Appel introuvable », comme si l'appel n'existait pas. Attendu :
  // un message d'erreur de lecture (role="alert") dont « Réessayer » relit l'appel (relecture adverse du 2026-11-29 :
  // le clic n'était pas vérifié, l'effet aurait pu ne plus se relancer sans qu'aucun test échoue).
  it('lecture de l’appel en échec : un message d’erreur, pas « Appel introuvable », et « Réessayer » relit', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.appelEnPanne = true;
    ouvrir();
    expect(await screen.findByRole('alert')).toHaveTextContent(/pas pu être chargées/);
    expect(screen.queryByText('Appel introuvable')).toBeNull();
    const avant = vi.mocked(getDoc).mock.calls.filter(([chemin]) => String(chemin) === 'aap/a1').length;
    etat.appelEnPanne = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('heading', { name: 'Candidater : Prévention des chutes' })).toBeInTheDocument();
    expect(vi.mocked(getDoc).mock.calls.filter(([chemin]) => String(chemin) === 'aap/a1').length).toBeGreaterThan(
      avant,
    );
    expect(screen.queryByRole('alert')).toBeNull();
    erreur.mockRestore();
  });
});

// Accessibilité (point 13 de la note du 2026-11-29) : l'étiquette « Résumé du projet » n'était pas reliée à sa zone de
// texte, annoncée sans nom par un lecteur d'écran
describe('formulaire de candidature : champs nommés', () => {
  it('le titre et le résumé du projet sont trouvés par leur étiquette', async () => {
    ouvrir();
    await screen.findByRole('heading', { name: 'Candidater : Prévention des chutes' });
    expect(screen.getByLabelText(/Titre du projet/).tagName).toBe('INPUT');
    expect(screen.getByLabelText(/Résumé du projet/).tagName).toBe('TEXTAREA');
  });

  // Relecture finale du 2026-12-01 (interface 10) : le champ de fichier portait « hidden » (display: none), hors de
  // l'ordre de tabulation ; son étiquette n'est pas focalisable : dépôt impossible au clavier
  it('« Déposer mon dossier PDF pour pré-remplir » : champ de fichier atteignable au clavier, masqué à la vue seulement', async () => {
    ouvrir();
    await screen.findByRole('heading', { name: 'Candidater : Prévention des chutes' });
    const champ = screen.getByLabelText('Déposer mon dossier PDF pour pré-remplir');
    expect(champ).toHaveAttribute('type', 'file');
    expect(champ).not.toHaveClass('hidden');
    expect(champ).toHaveClass('sr-only');
  });
});

// Bandeau d'erreur annoncé (point 13 de la note du 2026-11-29) : le refus d'une étape incomplète s'affichait sans
// rôle, muet pour un lecteur d'écran
describe('formulaire de candidature : erreur annoncée', () => {
  it('« Suivant » sans titre : le message est annoncé (role="alert")', async () => {
    ouvrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Suivant' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Donnez un titre à votre projet/);
  });
});

// Pré-remplissage depuis un PDF (note du 2026-11-29, application, constat 15) : tant que la fonction serveur n'est pas
// déployée, le SDK rejette avec un code functions/not-found ou functions/internal et un message anglais (« not-found »),
// affiché tel quel. Les messages écrits par la fonction elle-même (invalid-argument, resource-exhausted...) sont en
// français et restent affichés.
describe('formulaire de candidature : lecture du dossier PDF en échec', () => {
  const deposer = async (rejet: { code: string; message: string }) => {
    // Erreur du SDK : une Error qui porte un code (FirebaseError)
    const erreur = Object.assign(new Error(rejet.message), { code: rejet.code });
    vi.mocked(httpsCallable).mockReturnValue((() => Promise.reject(erreur)) as unknown as ReturnType<
      typeof httpsCallable
    >);
    ouvrir();
    await screen.findByRole('heading', { name: 'Candidater : Prévention des chutes' });
    const champ = document.querySelector('input[type="file"][accept*="pdf"]') as HTMLInputElement;
    const fichier = new File(['%PDF-1.4'], 'dossier.pdf', { type: 'application/pdf' });
    fireEvent.change(champ, { target: { files: [fichier] } });
    return screen.findByRole('alert');
  };

  it('fonction absente (functions/not-found) : message français, pas « not-found »', async () => {
    const alerte = await deposer({ code: 'functions/not-found', message: 'not-found' });
    expect(alerte).toHaveTextContent(
      'Lecture automatique du dossier indisponible pour le moment : remplissez le formulaire.',
    );
    expect(alerte).not.toHaveTextContent('not-found');
  });

  it('message écrit par la fonction (functions/resource-exhausted) : gardé', async () => {
    const alerte = await deposer({
      code: 'functions/resource-exhausted',
      message: 'Service de lecture saturé, réessayez dans une minute',
    });
    expect(alerte).toHaveTextContent('Service de lecture saturé, réessayez dans une minute');
  });
});
