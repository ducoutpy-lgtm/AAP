// Envoi d'une candidature (point 14 de la note du 2026-11-29 : « tester l'envoi d'une candidature ») : le formulaire
// n'était rendu en test que pour la lecture de l'appel et la première étape. Ici, les trois étapes sont remplies et
// « Envoyer la candidature » est cliqué : document écrit (champs, statut, aucune évaluation), pièces déposées ou notées
// « non déposées », navigation vers Mes candidatures, refus d'un dossier manquant, échec de l'écriture affiché.
// Firestore, le stockage, les fonctions serveur, le compte et le journal sont remplacés par des doublures.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  // Compte stable : un nouvel objet à chaque affichage relancerait la lecture du profil sans fin
  compte: { currentUser: { uid: 'p1' }, userProfile: { uid: 'p1', userType: 'porteur' } },
  appel: null as Record<string, unknown> | null,
  // État de navigation reçu par Mes candidatures (confirmation de l'envoi)
  etatRecu: undefined as unknown,
}));
vi.mock('../../config/firebase', () => ({ db: {}, storage: {}, functions: {} }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => etat.compte }));
vi.mock('../../services/journalService', () => ({ journaliser: vi.fn(() => Promise.resolve()) }));
vi.mock('../../hooks/useMarquerDemarrage', () => ({ useMarquerDemarrage: vi.fn() }));
// ref rend le chemin demandé : l'adresse de téléchargement en est déduite
vi.mock('firebase/storage', () => ({
  ref: vi.fn((_stockage: unknown, chemin: string) => chemin),
  uploadBytes: vi.fn(() => Promise.resolve()),
  getDownloadURL: vi.fn((chemin: string) => Promise.resolve(`https://stockage.test/${chemin}`)),
}));
vi.mock('firebase/functions', () => ({ httpsCallable: vi.fn() }));
// doc rend « collection/identifiant », collection le nom de la collection
vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db: unknown, nom: string, id: string) => `${nom}/${id}`),
  collection: vi.fn((_db: unknown, nom: string) => nom),
  addDoc: vi.fn(() => Promise.resolve({ id: 'c1' })),
  Timestamp: { now: () => 'maintenant' },
  serverTimestamp: () => 'date-du-serveur',
  getDoc: vi.fn((chemin: string) => {
    if (chemin.startsWith('porteurProfiles/')) return Promise.resolve({ exists: () => true, data: () => ({}) });
    return Promise.resolve({ exists: () => etat.appel !== null, data: () => etat.appel });
  }),
}));

import { addDoc } from 'firebase/firestore';
import { ref, uploadBytes } from 'firebase/storage';
import { journaliser } from '../../services/journalService';
import ApplicationFormPage from './ApplicationFormPage';

function PageMesCandidatures() {
  etat.etatRecu = useLocation().state;
  return <p>Page Mes candidatures</p>;
}

const ouvrir = () =>
  render(
    <MemoryRouter initialEntries={['/aap/a1/candidater']}>
      <Routes>
        <Route path="/aap/:aapId/candidater" element={<ApplicationFormPage />} />
        <Route path="/mes-candidatures" element={<PageMesCandidatures />} />
      </Routes>
    </MemoryRouter>,
  );

// Les deux premières étapes remplies (titre et résumé entourés d'espaces, pour vérifier qu'ils sont nettoyés), puis la
// troisième ouverte, avec les fichiers donnés joints
async function allerAuxPieces(fichiers: File[] = []) {
  fireEvent.change(await screen.findByLabelText(/Titre du projet/), { target: { value: '  Ateliers équilibre  ' } });
  fireEvent.change(screen.getByLabelText(/Résumé du projet/), {
    target: { value: '  Ateliers de prévention des chutes pour 40 résidents  ' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
  fireEvent.change(await screen.findByLabelText(/Montant demandé/), { target: { value: '1500' } });
  fireEvent.click(screen.getByRole('button', { name: 'Suivant' }));
  const bouton = await screen.findByRole('button', { name: 'Envoyer la candidature' });
  if (fichiers.length > 0) {
    const champ = document.querySelector('input[type="file"][multiple]') as HTMLInputElement;
    fireEvent.change(champ, { target: { files: fichiers } });
    await screen.findByText(fichiers[0].name);
  }
  return bouton;
}

const dossier = () => new File(['contenu'], 'dossier.pdf', { type: 'application/pdf' });

// Document attendu pour la saisie d'allerAuxPieces, sans pièce : tous les champs, aucun champ d'évaluation
// (financeurScore, financeurFeedback, evaluatedAt, refusés à la création par firestore.rules)
const DOCUMENT_ATTENDU = {
  aapId: 'a1',
  aapTitle: 'Prévention des chutes',
  porteurId: 'p1',
  financeurId: 'f1',
  projectTitle: 'Ateliers équilibre',
  projectDescription: 'Ateliers de prévention des chutes pour 40 résidents',
  objectives: '',
  methodology: '',
  timeline: '',
  expectedImpact: '',
  budget: { total: 1500, breakdown: '' },
  documents: [],
  status: 'submitted',
  // Date d'envoi du serveur, seule valeur que la règle accepte (relecture du 2026-12-01, constat 2)
  submittedAt: 'date-du-serveur',
  createdAt: 'maintenant',
  updatedAt: 'maintenant',
};

beforeEach(() => {
  // « Suivant » remonte en haut de page : jsdom ne fournit pas window.scrollTo
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.mocked(addDoc).mockClear();
  vi.mocked(addDoc).mockImplementation(() => Promise.resolve({ id: 'c1' }) as never);
  vi.mocked(uploadBytes).mockClear();
  vi.mocked(uploadBytes).mockImplementation(() => Promise.resolve() as never);
  vi.mocked(ref).mockClear();
  vi.mocked(journaliser).mockClear();
  etat.etatRecu = undefined;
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

describe('envoi d’une candidature', () => {
  it('trois étapes remplies : un seul document écrit, envoyé, adressé au financeur de l’appel, puis Mes candidatures', async () => {
    ouvrir();
    fireEvent.click(await allerAuxPieces());
    expect(await screen.findByText('Page Mes candidatures')).toBeInTheDocument();
    expect(addDoc).toHaveBeenCalledTimes(1);
    expect(addDoc).toHaveBeenCalledWith('applications', DOCUMENT_ATTENDU);
    expect(journaliser).toHaveBeenCalledWith('p1', 'porteur', 'candidature', 'a1', 'Prévention des chutes');
    expect(etat.etatRecu).toEqual({
      envoyee: { aapTitle: 'Prévention des chutes', financeurName: 'ARS Normandie', nonDeposees: [] },
    });
  });

  // Relecture finale du 2026-12-01 (interface 10) : champ de fichier en « hidden » (display: none), hors de l'ordre
  // de tabulation : aucune pièce ne pouvait être jointe au clavier
  it('« Cliquez pour joindre vos fichiers » : champ de fichier atteignable au clavier, masqué à la vue seulement', async () => {
    ouvrir();
    await allerAuxPieces();
    const champ = screen.getByLabelText('Cliquez pour joindre vos fichiers (PDF, Word, Excel)');
    expect(champ).toHaveAttribute('type', 'file');
    expect(champ).not.toHaveClass('hidden');
    expect(champ).toHaveClass('sr-only');
  });

  it('pièce jointe : déposée dans le dossier du compte, son adresse écrite dans la candidature', async () => {
    ouvrir();
    fireEvent.click(await allerAuxPieces([dossier()]));
    await screen.findByText('Page Mes candidatures');
    const chemin = vi.mocked(ref).mock.calls[0][1] as string;
    // Dossier autorisé par storage.rules : uploads/applications/<compte>/<fichier>
    expect(chemin).toMatch(/^uploads\/applications\/p1\/\d+_dossier\.pdf$/);
    expect(uploadBytes).toHaveBeenCalledTimes(1);
    expect(addDoc).toHaveBeenCalledWith('applications', {
      ...DOCUMENT_ATTENDU,
      documents: [
        {
          name: 'dossier.pdf',
          url: `https://stockage.test/${chemin}`,
          type: 'application/pdf',
          uploadedAt: expect.any(Date),
        },
      ],
    });
    expect(etat.etatRecu).toMatchObject({ envoyee: { nonDeposees: [] } });
  });

  // parcours-candidat-sans-impasse (2026-11-13) : un stockage qui refuse le dépôt n'empêche pas l'envoi ; la pièce est
  // notée « non déposée » et la confirmation la nomme
  it('stockage qui refuse le dépôt : la candidature part, la pièce est notée « non déposée »', async () => {
    const silence = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(uploadBytes).mockImplementation(() =>
      Promise.reject(Object.assign(new Error('Firebase Storage: unauthorized'), { code: 'storage/unauthorized' })),
    );
    ouvrir();
    fireEvent.click(await allerAuxPieces([dossier()]));
    await screen.findByText('Page Mes candidatures');
    expect(addDoc).toHaveBeenCalledWith('applications', {
      ...DOCUMENT_ATTENDU,
      documents: [
        { name: 'dossier.pdf', url: '', type: 'application/pdf', uploadedAt: expect.any(Date), nonDeposee: true },
      ],
    });
    expect(etat.etatRecu).toMatchObject({ envoyee: { nonDeposees: ['dossier.pdf'] } });
    silence.mockRestore();
  });

  it('appel qui attend un dossier, aucune pièce jointe : refus annoncé, rien n’est écrit', async () => {
    etat.appel = { ...etat.appel, requiredDocuments: ['Budget prévisionnel'] };
    ouvrir();
    fireEvent.click(await allerAuxPieces());
    expect(await screen.findByRole('alert')).toHaveTextContent(/Cet appel attend un dossier/);
    await new Promise((r) => setTimeout(r, 0));
    expect(addDoc).not.toHaveBeenCalled();
    expect(screen.queryByText('Page Mes candidatures')).toBeNull();
  });

  it('double clic sur « Envoyer » : une seule candidature écrite', async () => {
    let terminer: (valeur: unknown) => void = () => {};
    vi.mocked(addDoc).mockImplementation(() => new Promise((r) => (terminer = r)) as never);
    ouvrir();
    const bouton = await allerAuxPieces();
    fireEvent.click(bouton);
    fireEvent.click(bouton);
    expect(bouton).toBeDisabled();
    terminer({ id: 'c1' });
    await screen.findByText('Page Mes candidatures');
    expect(addDoc).toHaveBeenCalledTimes(1);
  });

  // Défaut trouvé par ce test (2026-11-29) : un refus de Firestore (essai terminé entre l'ouverture et l'envoi, appel
  // clôturé entre-temps) affichait tel quel le texte anglais de Firebase, « Missing or insufficient permissions. ».
  // Attendu : le message traduit de utils/erreurs.ts, comme les autres formulaires, la saisie gardée et le bouton rendu.
  it('écriture refusée par Firestore : message en français annoncé, pas de navigation, saisie gardée', async () => {
    const silence = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(addDoc).mockImplementation(() =>
      Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' })),
    );
    ouvrir();
    fireEvent.click(await allerAuxPieces());
    const alerte = await screen.findByRole('alert');
    expect(alerte).toHaveTextContent("Action refusée : vous n'avez pas les droits nécessaires.");
    expect(alerte).not.toHaveTextContent(/Missing or insufficient/);
    expect(screen.queryByText('Page Mes candidatures')).toBeNull();
    expect(screen.getByText(/Ateliers équilibre · 1\s500 €/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Envoyer la candidature' })).toBeEnabled());
    expect(journaliser).not.toHaveBeenCalled();
    silence.mockRestore();
  });

  it('réseau coupé pendant l’envoi : message de connexion en français', async () => {
    const silence = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(addDoc).mockImplementation(() =>
      Promise.reject(
        Object.assign(new Error('Failed to get document because the client is offline.'), { code: 'unavailable' }),
      ),
    );
    ouvrir();
    fireEvent.click(await allerAuxPieces());
    expect(await screen.findByRole('alert')).toHaveTextContent(/Connexion au service impossible/);
    silence.mockRestore();
  });

  it('appel clôturé : le formulaire n’est pas proposé, rien ne peut être envoyé', async () => {
    etat.appel = { ...etat.appel, deadline: new Date('2026-01-15T12:00:00Z') };
    ouvrir();
    expect(await screen.findByRole('heading', { name: 'Cet appel est clôturé' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Envoyer la candidature' })).toBeNull();
    expect(screen.queryByLabelText(/Titre du projet/)).toBeNull();
  });
});
