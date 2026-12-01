// Page d'évaluation d'une candidature (question 50, « construire », 2026-11-26) : le financeur écrit au candidat depuis
// la candidature ; « Écrire au candidat » ouvre la conversation de cette candidature, puis la page Messages.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  candidature: {} as Record<string, unknown>,
  // Lecture de la candidature en échec (réseau coupé, quota épuisé), point 7 de la note du 2026-11-29
  enPanne: false,
  // Lecture refusée par les règles (candidature en brouillon, d'un autre financeur ou supprimée), code permission-denied
  refusee: false,
  ouvrir: vi.fn((c: { id: string }) => Promise.resolve(c.id)),
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  updateDoc: vi.fn(() => Promise.resolve()),
  getDoc: vi.fn(() =>
    etat.refusee
      ? Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }))
      : etat.enPanne
        ? Promise.reject(Object.assign(new Error('Lecture impossible'), { code: 'unavailable' }))
        : Promise.resolve({ exists: () => true, id: 'c2', data: () => etat.candidature }),
  ),
  Timestamp: { now: () => ({}) },
}));
vi.mock('../../services/messagerieService', async (original) => ({
  ...(await original<typeof import('../../services/messagerieService')>()),
  ouvrirConversation: (c: { id: string }) => etat.ouvrir(c),
}));

import { updateDoc } from 'firebase/firestore';
import EvaluateApplicationPage from './EvaluateApplicationPage';

// Compartiment de stockage du projet (variable d'environnement) et adresse de téléchargement Firebase d'une pièce déposée
// par le candidat p1 sous uploads/applications/p1/ (relecture finale du 2026-12-01, securite 7)
vi.stubEnv('VITE_FIREBASE_STORAGE_BUCKET', 'projet-test.appspot.com');
const STOCKAGE = (compte: string, fichier: string) =>
  `https://firebasestorage.googleapis.com/v0/b/projet-test.appspot.com/o/uploads%2Fapplications%2F${compte}%2F${fichier}?alt=media&token=t`;

const ouvrir = (candidature: Record<string, unknown>) => {
  etat.candidature = {
    aapId: 'a1',
    aapTitle: 'Prévention des chutes',
    porteurId: 'p1',
    financeurId: 'f1',
    projectTitle: 'Ateliers équilibre',
    status: 'submitted',
    budget: { total: 18000, breakdown: '' },
    documents: [],
    submittedAt: { toDate: () => new Date('2026-11-25') },
    ...candidature,
  };
  render(
    <MemoryRouter initialEntries={['/aap/a1/candidature/c2/evaluer']}>
      <Routes>
        <Route path="/aap/:aapId/candidature/:applicationId/evaluer" element={<EvaluateApplicationPage />} />
        <Route path="/messages" element={<p>Page Messages</p>} />
      </Routes>
    </MemoryRouter>,
  );
};

describe('évaluation : écrire au candidat', () => {
  afterEach(cleanup);

  it('« Écrire au candidat » ouvre la conversation de la candidature', async () => {
    ouvrir({});
    fireEvent.click(await screen.findByRole('button', { name: 'Écrire au candidat' }));
    expect(await screen.findByText('Page Messages')).toBeInTheDocument();
    expect(etat.ouvrir).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'c2', porteurId: 'p1', financeurId: 'f1', projectTitle: 'Ateliers équilibre' }),
    );
  });
});

// Pièce non déposée (stockage fermé) : le financeur la voyait comme jointe, avec un bouton de téléchargement sans adresse
describe('évaluation : pièces jointes', () => {
  afterEach(cleanup);

  it('pièce non déposée : sans lien ni bouton, avec la mention', async () => {
    ouvrir({
      documents: [
        { name: 'dossier.pdf', url: '', nonDeposee: true },
        { name: 'budget.xlsx', url: STOCKAGE('p1', 'budget.xlsx') },
      ],
    });
    expect(await screen.findByText(/dossier\.pdf/)).toBeInTheDocument();
    const ligne = screen.getByText(/dossier\.pdf/).closest('div.flex.items-center.justify-between');
    expect(ligne).not.toBeNull();
    expect(ligne?.querySelector('a')).toBeNull();
    expect(ligne?.querySelector('button')).toBeNull();
    expect(ligne).toHaveTextContent(/non déposée/);
    const deposee = screen.getByText(/budget\.xlsx/).closest('div.flex.items-center.justify-between');
    expect(deposee?.querySelector('a')).toHaveAttribute('href', STOCKAGE('p1', 'budget.xlsx'));
  });

  // Relecture finale du 2026-12-01 (securite 7) : une adresse web quelconque, écrite dans la candidature par le kit
  // Firebase, était présentée au financeur comme un fichier déposé, avec un bouton « Télécharger »
  it('adresse hors du stockage du projet, ou d’un autre candidat : ni lien ni bouton, mention « non déposée »', async () => {
    ouvrir({
      documents: [
        { name: 'Budget prévisionnel.pdf', url: 'https://site-piege.example/budget.pdf' },
        { name: 'Statuts.pdf', url: STOCKAGE('p2', 'statuts.pdf') },
      ],
    });
    for (const nom of [/Budget prévisionnel\.pdf/, /Statuts\.pdf/]) {
      const ligne = (await screen.findByText(nom)).closest('div.flex.items-center.justify-between');
      expect(ligne?.querySelector('a')).toBeNull();
      expect(ligne).toHaveTextContent(/non déposée/);
    }
    expect(screen.queryByRole('link', { name: /Télécharger/ })).toBeNull();
  });
});

// Relecture du lot « application » du 2026-12-01, problème 2 : sous émulateur, une pièce réellement déposée a une
// adresse http://localhost:9199/v0/b/... (kit Firebase du stockage) et s'affichait « non déposée », sans bouton
describe('évaluation : pièces déposées sous émulateur', () => {
  afterEach(() => {
    cleanup();
    vi.stubEnv('VITE_USE_EMULATORS', '');
  });
  const EMULATEUR = (origine: string, compte: string, fichier: string) =>
    `${origine}/v0/b/projet-test.appspot.com/o/uploads%2Fapplications%2F${compte}%2F${fichier}?alt=media&token=t`;

  it('application sur les émulateurs : localhost:9199 et 127.0.0.1:9199 acceptés, mêmes contrôles de chemin', async () => {
    vi.stubEnv('VITE_USE_EMULATORS', 'true');
    ouvrir({
      documents: [
        { name: 'budget.xlsx', url: EMULATEUR('http://localhost:9199', 'p1', 'budget.xlsx') },
        { name: 'statuts.pdf', url: EMULATEUR('http://127.0.0.1:9199', 'p1', 'statuts.pdf') },
        { name: 'autre.pdf', url: EMULATEUR('http://localhost:9199', 'p2', 'autre.pdf') },
        { name: 'port.pdf', url: EMULATEUR('http://localhost:8080', 'p1', 'port.pdf') },
      ],
    });
    expect(await screen.findByRole('link', { name: 'Télécharger budget.xlsx' })).toHaveAttribute(
      'href',
      EMULATEUR('http://localhost:9199', 'p1', 'budget.xlsx'),
    );
    expect(screen.getByRole('link', { name: 'Télécharger statuts.pdf' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Télécharger autre.pdf' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Télécharger port.pdf' })).toBeNull();
  });

  it('application hors émulateurs : une adresse localhost:9199 reste « non déposée »', async () => {
    ouvrir({ documents: [{ name: 'budget.xlsx', url: EMULATEUR('http://localhost:9199', 'p1', 'budget.xlsx') }] });
    const ligne = (await screen.findByText(/budget\.xlsx/)).closest('div.flex.items-center.justify-between');
    expect(ligne?.querySelector('a')).toBeNull();
    expect(ligne).toHaveTextContent(/non déposée/);
  });
});

// Relecture du lot « règles et dates » du 2026-12-01, problème 2 : conformityFlags est écrit par le kit Firebase du
// candidat ; une valeur qui n'est pas une liste (« x ») faisait tomber la page d'évaluation dans la limite d'erreur
describe('évaluation : points d’attention illisibles', () => {
  afterEach(cleanup);

  it('conformityFlags et suggestions qui ne sont pas des listes : page affichée, sans encadré', async () => {
    ouvrir({ conformityFlags: 'x', suggestions: 'y' });
    expect(await screen.findByText('Ateliers équilibre')).toBeInTheDocument();
    expect(screen.queryByText(/Points d'attention/)).toBeNull();
  });

  it('une liste de textes reste affichée ; les éléments qui ne sont pas des textes sont écartés', async () => {
    ouvrir({ conformityFlags: ['Budget incomplet', { piege: 1 }] });
    expect(await screen.findByText('Budget incomplet')).toBeInTheDocument();
    expect(screen.getByText(/Points d'attention/)).toBeInTheDocument();
  });
});

// Relecture finale du 2026-12-01 (interface 5) : le candidat lisait qu'un « Complément demandé » pouvait venir, mais
// aucune décision du financeur ne posait ce statut, que les règles autorisent
describe('évaluation : demander un complément', () => {
  afterEach(cleanup);

  it('« Demander un complément » pose le statut pending_info, avec le commentaire', async () => {
    vi.mocked(updateDoc).mockClear();
    ouvrir({});
    await screen.findByText('Ateliers équilibre');
    fireEvent.change(screen.getByRole('textbox', { name: 'Commentaires et feedback' }), {
      target: { value: 'Merci de joindre le budget détaillé.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Demander un complément' }));
    await vi.waitFor(() => expect(updateDoc).toHaveBeenCalled());
    expect(vi.mocked(updateDoc).mock.calls[0][1]).toMatchObject({
      status: 'pending_info',
      financeurFeedback: 'Merci de joindre le budget détaillé.',
    });
  });
});

// Lecture en échec n'est pas « introuvable » (point 7 de la note du 2026-11-29) : une panne de lecture s'affichait
// « Candidature non trouvée », comme si la candidature n'existait pas, sans proposer de réessayer
describe('évaluation : candidature illisible', () => {
  afterEach(() => {
    cleanup();
    etat.enPanne = false;
    etat.refusee = false;
  });

  it('lecture en échec : un message d’erreur avec « Réessayer », pas « Candidature non trouvée » ; « Réessayer » relit', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.enPanne = true;
    ouvrir({});
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Candidature non trouvée')).toBeNull();
    etat.enPanne = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('Ateliers équilibre')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    erreur.mockRestore();
  });

  // Relecture du 2026-11-29, constat 4 : une candidature en brouillon, d'un autre financeur ou supprimée est refusée par
  // les règles ; ce refus s'affichait comme une panne, avec un « Réessayer » qui échouait toujours
  it('lecture refusée par les règles : « Candidature non trouvée », sans message de panne', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.refusee = true;
    ouvrir({});
    expect(await screen.findByText('Candidature non trouvée')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
    erreur.mockRestore();
  });
});

// Accessibilité (point 13 de la note du 2026-11-29) : les étiquettes du score et des commentaires n'étaient pas reliées
// à leur champ, annoncés sans nom par un lecteur d'écran
describe('évaluation : champs nommés', () => {
  afterEach(cleanup);

  it('le score et les commentaires sont trouvés par leur étiquette', async () => {
    ouvrir({});
    await screen.findByText('Ateliers équilibre');
    expect(screen.getByRole('spinbutton', { name: "Score d'évaluation (0-100)" })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Commentaires et feedback' }).tagName).toBe('TEXTAREA');
  });

  // Relecture finale du 2026-12-01 (interface 1, second tour) : l'aide promettait « le brouillon reste interne », alors
  // que le candidat lit la candidature entière (règles), notamment par l'export de ses données
  it('les commentaires disent que le candidat peut les lire, sans promettre un brouillon interne', async () => {
    ouvrir({});
    await screen.findByText('Ateliers équilibre');
    const champ = screen.getByRole('textbox', { name: 'Commentaires et feedback' });
    expect(champ).toHaveAccessibleDescription(
      "Le candidat peut lire ce texte, notamment par l'export de ses données : n'y écrivez rien d'interne.",
    );
  });
});

// Pièce déposée : un seul élément interactif, un lien nommé d'après la pièce (point 13 de la note du 2026-11-29 : un
// bouton sans nom était placé dans le lien de téléchargement)
describe('évaluation : lien de téléchargement', () => {
  afterEach(cleanup);

  it('le téléchargement est un lien nommé, sans bouton imbriqué', async () => {
    ouvrir({ documents: [{ name: 'budget.xlsx', url: STOCKAGE('p1', 'budget.xlsx') }] });
    const lien = await screen.findByRole('link', { name: 'Télécharger budget.xlsx' });
    expect(lien).toHaveAttribute('href', STOCKAGE('p1', 'budget.xlsx'));
    expect(lien.querySelector('button')).toBeNull();
  });
});
