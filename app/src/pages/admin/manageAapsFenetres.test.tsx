// Contrôle des fiches : confirmations et motif de rejet dans la fenêtre de l'application (troisième passe du plan
// niveau A, point 12, 2026-11-27), au lieu des fenêtres confirm et prompt du navigateur. Les textes et le comportement
// restent ceux d'avant : « Annuler » (ou Échap) n'écrit rien, le motif est enregistré sans espaces autour.
// Firestore est remplacé par des doublures ; getDocs compte ses appels (lectures de toute la collection aap).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const firestore = vi.hoisted(() => ({
  fiches: [] as { id: string; donnees: Record<string, unknown> }[],
  lectures: 0,
  updateDoc: vi.fn(),
  deleteDoc: vi.fn(),
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nom: string) => nom,
  doc: (_db: unknown, collection: string, id: string) => `${collection}/${id}`,
  getDocs: () => {
    firestore.lectures += 1;
    return Promise.resolve({ docs: firestore.fiches.map((f) => ({ id: f.id, data: () => f.donnees })) });
  },
  updateDoc: firestore.updateDoc,
  deleteDoc: firestore.deleteDoc,
  Timestamp: {},
}));

// Copie des fiches publiées partagée par la recherche (services/appelsPublies.ts) : vidée après chaque écriture réussie
const copie = vi.hoisted(() => ({ vider: vi.fn() }));
vi.mock('../../services/appelsPublies', () => ({ viderCacheAppels: copie.vider }));

import ManageAAPsPage from './ManageAAPsPage';

const fiche = (id: string, autres: Record<string, unknown> = {}) => ({
  id,
  donnees: {
    title: `Appel ${id}`,
    description: 'Description',
    financeurName: 'ARS Normandie',
    status: 'draft',
    deadline: null,
    validation: { statut: 'proposee', commentaire: '', date: '2026-11-20', par: 'claude-haiku-5-5' },
    ...autres,
  },
});
const afficher = () =>
  render(
    <MemoryRouter>
      <ManageAAPsPage />
    </MemoryRouter>,
  );
const fenetre = () => screen.findByRole('dialog', { name: 'Confirmation' });
const cliquerDans = async (libelle: 'Confirmer' | 'Annuler') =>
  fireEvent.click(within(await fenetre()).getByRole('button', { name: libelle }));

describe('Contrôle des fiches : fenêtres de confirmation et de saisie', () => {
  beforeEach(() => {
    firestore.updateDoc.mockReset();
    firestore.updateDoc.mockResolvedValue(undefined);
    firestore.deleteDoc.mockReset();
    firestore.deleteDoc.mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  it('« Rejeter » demande le motif ; « Annuler » n’écrit rien, « Confirmer » archive avec le motif sans espaces', async () => {
    firestore.fiches = [fiche('f1')];
    afficher();
    fireEvent.click(await screen.findByRole('button', { name: 'Rejeter' }));
    const motif = within(await fenetre()).getByLabelText(
      'Motif du rejet (facultatif) : pas un appel, hors champ, doublon, expiré...',
    );
    fireEvent.change(motif, { target: { value: 'doublon' } });
    await cliquerDans('Annuler');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(firestore.updateDoc).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Rejeter' }));
    fireEvent.change(within(await fenetre()).getByRole('textbox'), { target: { value: '  doublon  ' } });
    await cliquerDans('Confirmer');
    await waitFor(() => expect(firestore.updateDoc).toHaveBeenCalledTimes(1));
    expect(firestore.updateDoc).toHaveBeenCalledWith('aap/f1', {
      validation: expect.objectContaining({ statut: 'rejetee', commentaire: 'doublon', par: 'Monsieur DUCOUT' }),
      status: 'archived',
    });
  });

  it('« Rejeter la sélection » : confirmation, puis motif dans une seconde fenêtre ; « Annuler » sur le motif arrête', async () => {
    firestore.fiches = [fiche('f1')];
    afficher();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Sélectionner Appel f1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Rejeter la sélection' }));
    expect(await fenetre()).toHaveTextContent('Confirmer : rejeter 1 fiche ?');
    await cliquerDans('Confirmer');
    expect(
      within(await fenetre()).getByLabelText('Motif du rejet (facultatif), appliqué à toute la sélection :'),
    ).toHaveFocus();
    await cliquerDans('Annuler');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(firestore.updateDoc).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Rejeter la sélection' }));
    await cliquerDans('Confirmer');
    fireEvent.change(within(await fenetre()).getByRole('textbox'), { target: { value: ' expiré ' } });
    await cliquerDans('Confirmer');
    await waitFor(() => expect(firestore.updateDoc).toHaveBeenCalledTimes(1));
    expect(firestore.updateDoc).toHaveBeenCalledWith('aap/f1', {
      validation: expect.objectContaining({ statut: 'rejetee', commentaire: 'expiré' }),
      status: 'archived',
    });
  });

  it('valider une fiche hors champ demande confirmation ; « Annuler » ne publie rien', async () => {
    firestore.fiches = [fiche('f1', { tags: ['hors-champ'] })];
    afficher();
    fireEvent.click(await screen.findByRole('button', { name: 'Valider et publier' }));
    expect(await fenetre()).toHaveTextContent(
      'Cette fiche est classée hors champ par le modèle. La valider et la publier quand même ?',
    );
    await cliquerDans('Annuler');
    expect(firestore.updateDoc).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Valider et publier' }));
    await cliquerDans('Confirmer');
    await waitFor(() =>
      expect(firestore.updateDoc).toHaveBeenCalledWith(
        'aap/f1',
        expect.objectContaining({ status: 'published', validation: expect.objectContaining({ statut: 'validee' }) }),
      ),
    );
  });

  it('« Supprimer », « Archiver » et « Clôturer » : « Annuler » n’écrit rien, chaque texte d’origine est repris', async () => {
    firestore.fiches = [fiche('f1', { status: 'published' })];
    afficher();
    const cas: [string, string][] = [
      ['Supprimer', 'Êtes-vous sûr de vouloir supprimer définitivement cet AAP ? Cette action est irréversible.'],
      ['Archiver', 'Êtes-vous sûr de vouloir archiver cet AAP ?'],
      ['Clôturer', 'Êtes-vous sûr de vouloir clôturer cet AAP ?'],
    ];
    for (const [bouton, texte] of cas) {
      fireEvent.click(await screen.findByRole('button', { name: bouton }));
      expect(await fenetre()).toHaveTextContent(texte);
      await cliquerDans('Annuler');
      expect(screen.queryByRole('dialog')).toBeNull();
    }
    expect(firestore.updateDoc).not.toHaveBeenCalled();
    expect(firestore.deleteDoc).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    await cliquerDans('Confirmer');
    await waitFor(() => expect(firestore.deleteDoc).toHaveBeenCalledWith('aap/f1'));
  });
});

// Fiche au statut absent ou inconnu (écrite par un client hors de l'application) : depuis le découpage de la page
// (2026-11-29), la lecture de son libellé levait une erreur et la limite d'erreur remplaçait toute la page.
describe('Contrôle des fiches : statut absent ou inconnu', () => {
  afterEach(cleanup);

  it('la page reste affichée, la fiche porte un badge « Statut inconnu »', async () => {
    firestore.fiches = [fiche('f1', { status: undefined }), fiche('f2', { status: 'en_attente' }), fiche('f3')];
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    afficher();
    expect(await screen.findByText('Appel f1')).toBeInTheDocument();
    expect(screen.getByText('Appel f2')).toBeInTheDocument();
    expect(screen.getByText('Appel f3')).toBeInTheDocument();
    expect(screen.getAllByText('Statut inconnu')).toHaveLength(2);
    erreur.mockRestore();
  });

  // Même défaut, signalé par la relecture approfondie du 2026-11-29 : une validation au statut inconnu, ou une
  // qualification sans liste de destinataires, levait aussi une erreur qui remplaçait toute la page
  it('validation au statut inconnu et qualification sans destinataires : la page reste affichée', async () => {
    firestore.fiches = [
      fiche('f1', { validation: { statut: 'en_cours', commentaire: '', date: '', par: '' } }),
      fiche('f2', {
        qualification: { typeAppel: 'appel-a-projets', objets: [], dateOuverture: null, par: 'modele', le: '' },
      }),
      fiche('f3'),
    ];
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    afficher();
    expect(await screen.findByText('Appel f1')).toBeInTheDocument();
    expect(screen.getByText('Appel f2')).toBeInTheDocument();
    expect(screen.getByText('Appel f3')).toBeInTheDocument();
    expect(screen.getByText('Validation inconnue')).toBeInTheDocument();
    expect(screen.getByText(/destinataires non précisés/)).toBeInTheDocument();
    erreur.mockRestore();
  });
});

// Quota de lectures (note du 2026-11-29, point 1) : chaque verdict relisait toute la collection aap (un millier de
// fiches, quota gratuit de 50 000 lectures par jour). La fiche traitée est désormais mise à jour en mémoire : une seule
// lecture, celle de l'ouverture de la page, quel que soit le nombre de verdicts. La doublure n'applique pas les
// écritures : une relecture remettrait à l'écran l'état d'avant le verdict.
describe('Contrôle des fiches : un verdict ne relit pas toute la collection', () => {
  beforeEach(() => {
    firestore.lectures = 0;
    firestore.updateDoc.mockReset();
    firestore.updateDoc.mockResolvedValue(undefined);
    firestore.deleteDoc.mockReset();
    firestore.deleteDoc.mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  const compteur = (libelle: string) => screen.getByText(`Validation : ${libelle}`).nextElementSibling;

  it('« Valider et publier » : la fiche passe à « Validée » et « Publié » sans seconde lecture', async () => {
    firestore.fiches = [fiche('f1'), fiche('f2')];
    afficher();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Valider et publier' }))[0]);
    expect(await screen.findByText('Validée')).toBeInTheDocument();
    expect(screen.getByText('Publié')).toBeInTheDocument();
    expect(compteur('Validée')).toHaveTextContent('1');
    expect(compteur('Proposée, non relue')).toHaveTextContent('1');
    expect(firestore.updateDoc).toHaveBeenCalledTimes(1);
    expect(firestore.lectures).toBe(1);
  });

  it('rejet groupé de deux fiches : deux écritures, les deux fiches « Rejetée », une seule lecture', async () => {
    firestore.fiches = [fiche('f1'), fiche('f2'), fiche('f3')];
    afficher();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Sélectionner Appel f1' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Sélectionner Appel f2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Rejeter la sélection' }));
    await cliquerDans('Confirmer');
    fireEvent.change(within(await fenetre()).getByRole('textbox'), { target: { value: 'doublon' } });
    await cliquerDans('Confirmer');
    await waitFor(() => expect(screen.getAllByText('Rejetée')).toHaveLength(2));
    expect(screen.getAllByText('Archivé')).toHaveLength(2);
    expect(compteur('Proposée, non relue')).toHaveTextContent('1');
    expect(screen.getByText('0 fiche sélectionnée')).toBeInTheDocument();
    expect(firestore.updateDoc).toHaveBeenCalledTimes(2);
    expect(firestore.lectures).toBe(1);
  });

  it('publier, clôturer, archiver puis supprimer : chaque état affiché, la fiche supprimée retirée, une seule lecture', async () => {
    firestore.fiches = [fiche('f1', { validation: undefined }), fiche('f2')];
    afficher();
    const carte = async () => (await screen.findByRole('heading', { name: 'Appel f1' })).closest('.p-6') as HTMLElement;
    fireEvent.click(within(await carte()).getByRole('button', { name: 'Publier' }));
    await waitFor(async () => expect(within(await carte()).getByText('Publié')).toBeInTheDocument());
    fireEvent.click(within(await carte()).getByRole('button', { name: 'Clôturer' }));
    await cliquerDans('Confirmer');
    await waitFor(async () => expect(within(await carte()).getByText('Clôturé')).toBeInTheDocument());
    fireEvent.click(within(await carte()).getByRole('button', { name: 'Archiver' }));
    await cliquerDans('Confirmer');
    await waitFor(async () => expect(within(await carte()).getByText('Archivé')).toBeInTheDocument());
    fireEvent.click(within(await carte()).getByRole('button', { name: 'Supprimer' }));
    await cliquerDans('Confirmer');
    await waitFor(() => expect(screen.queryByText('Appel f1')).toBeNull());
    expect(screen.getByText('Appel f2')).toBeInTheDocument();
    expect(screen.getByText('1 AAP(s) • 1 au total')).toBeInTheDocument();
    expect(firestore.updateDoc).toHaveBeenCalledTimes(3);
    expect(firestore.deleteDoc).toHaveBeenCalledTimes(1);
    expect(firestore.lectures).toBe(1);
  });

  it('« Qualifier » puis « Enregistrer » : la qualification affichée sans seconde lecture', async () => {
    firestore.fiches = [fiche('f1')];
    afficher();
    fireEvent.click(await screen.findByRole('button', { name: 'Qualifier' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByText(/^Qualification \(Monsieur DUCOUT\)/)).toBeInTheDocument();
    expect(firestore.updateDoc).toHaveBeenCalledTimes(1);
    expect(firestore.lectures).toBe(1);
  });

  it('écriture refusée : la fiche garde son état à l’écran, aucune relecture', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    firestore.updateDoc.mockRejectedValue(new Error('permission-denied'));
    firestore.fiches = [fiche('f1')];
    afficher();
    fireEvent.click(await screen.findByRole('button', { name: 'Valider et publier' }));
    await waitFor(() => expect(firestore.updateDoc).toHaveBeenCalledTimes(1));
    expect(screen.getByText('Proposée, non relue')).toBeInTheDocument();
    expect(screen.queryByText('Validée')).toBeNull();
    expect(firestore.lectures).toBe(1);
    erreur.mockRestore();
  });
});

// Relecture du 2026-11-29, constat 2 : la recherche garde une copie des fiches publiées pendant quinze minutes. Après
// « Valider et publier » dans /admin/aaps, l'administrateur revenu à « Trouver des appels » par le menu ne voyait pas la
// fiche publiée (et voyait encore une fiche rejetée, archivée ou supprimée) jusqu'à la fin de ce délai. L'écriture est
// connue dans l'onglet qui l'a faite : la copie est vidée après chaque écriture réussie, jamais après un échec.
describe('Contrôle des fiches : copie de la recherche vidée après un verdict', () => {
  beforeEach(() => {
    copie.vider.mockClear();
    firestore.updateDoc.mockReset();
    firestore.updateDoc.mockResolvedValue(undefined);
    firestore.deleteDoc.mockReset();
    firestore.deleteDoc.mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  it('« Valider et publier » réussi : copie vidée ; « Supprimer » réussi : vidée encore', async () => {
    firestore.fiches = [fiche('f1')];
    afficher();
    fireEvent.click(await screen.findByRole('button', { name: 'Valider et publier' }));
    expect(await screen.findByText('Validée')).toBeInTheDocument();
    expect(copie.vider).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    await cliquerDans('Confirmer');
    await waitFor(() => expect(screen.queryByText('Appel f1')).toBeNull());
    expect(copie.vider).toHaveBeenCalledTimes(2);
  });

  it('écriture refusée : la copie n’est pas vidée', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    firestore.updateDoc.mockRejectedValue(new Error('permission-denied'));
    firestore.fiches = [fiche('f1')];
    afficher();
    fireEvent.click(await screen.findByRole('button', { name: 'Valider et publier' }));
    await waitFor(() => expect(firestore.updateDoc).toHaveBeenCalledTimes(1));
    expect(copie.vider).not.toHaveBeenCalled();
    erreur.mockRestore();
  });
});
