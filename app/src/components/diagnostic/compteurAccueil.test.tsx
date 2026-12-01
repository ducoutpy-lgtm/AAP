// Branchement du compteur anonyme sur le diagnostic de l'accueil (changement diagnostic-public, tâche 5.2,
// 2026-11-27) : chaque diagnostic calculé est compté avec la région et le nombre d'appels trouvés, jamais le code
// postal, et l'écriture ne retarde pas l'affichage du résultat. La règle « une fois par onglet » est testée avec le
// service (services/compteurDiagnostics.test.ts) ; ici le service est remplacé par une doublure.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { AppelVitrine, Vitrine } from '../../utils/diagnostic';

const compteur = vi.hoisted(() => ({ compterDiagnostic: vi.fn() }));
vi.mock('../../services/compteurDiagnostics', () => compteur);
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ currentUser: null }) }));

import { DiagnosticAccueil, type LectureVitrine } from './DiagnosticAccueil';

const entree = (id: string, modifs: Partial<AppelVitrine> = {}): AppelVitrine => ({
  id,
  titre: `Appel ${id}`,
  financeur: 'ARS Île-de-France',
  cloture: null,
  montantMax: null,
  territoires: ['ile-de-france'],
  destinataires: ['public'],
  objets: [],
  types: [],
  champ: 'medico-social',
  ...modifs,
});
const vitrine = (appels: AppelVitrine[]): Vitrine => ({ publieLe: new Date().toISOString(), financeurs: 2, appels });
const DEUX = [entree('a'), entree('b', { territoires: ['france'], financeur: 'CNSA' })];

const afficher = (lecture: LectureVitrine) =>
  render(
    <MemoryRouter>
      <DiagnosticAccueil lecture={lecture} />
    </MemoryRouter>,
  );
const repondre = (codePostal: string, type = 'ehpad', statut = 'etablissement-public') => {
  fireEvent.change(screen.getByLabelText(/Type d'établissement/), { target: { value: type } });
  fireEvent.change(screen.getByLabelText(/Statut de la structure/), { target: { value: statut } });
  fireEvent.change(screen.getByLabelText(/Code postal de l'établissement/), { target: { value: codePostal } });
  fireEvent.click(screen.getByRole('button', { name: 'Voir mes appels' }));
};

beforeEach(() => {
  // Écriture jamais terminée : le résultat doit s'afficher sans l'attendre
  compteur.compterDiagnostic.mockReset().mockReturnValue(new Promise(() => {}));
});
afterEach(() => cleanup());

describe('DiagnosticAccueil : compteur anonyme', () => {
  it('un diagnostic calculé est compté (type, statut, région, nombre trouvé), sans le code postal', async () => {
    afficher({ etat: 'lue', vitrine: vitrine(DEUX) });
    repondre('91000');
    expect(await screen.findByText(/Pour votre structure/)).toBeInTheDocument();
    expect(compteur.compterDiagnostic).toHaveBeenCalledTimes(1);
    expect(compteur.compterDiagnostic).toHaveBeenCalledWith({
      type: 'ehpad',
      statut: 'etablissement-public',
      region: 'ile-de-france',
      trouves: 2,
    });
  });

  it('un diagnostic sans résultat et une région inconnue sont comptés aussi', async () => {
    afficher({ etat: 'lue', vitrine: vitrine([]) });
    repondre('98000');
    expect(await screen.findByText(/Aucun appel ouvert/)).toBeInTheDocument();
    expect(compteur.compterDiagnostic).toHaveBeenCalledWith({
      type: 'ehpad',
      statut: 'etablissement-public',
      region: '',
      trouves: 0,
    });
  });

  it('code postal invalide : aucun résultat, rien n’est compté', () => {
    afficher({ etat: 'lue', vitrine: vitrine(DEUX) });
    repondre('910');
    expect(screen.getByText('Code postal à cinq chiffres attendu (exemple : 91000).')).toBeInTheDocument();
    expect(compteur.compterDiagnostic).not.toHaveBeenCalled();
  });

  it('réponses données pendant la lecture : compté une fois, à l’arrivée du résultat', async () => {
    const { rerender } = afficher({ etat: 'en-cours' });
    repondre('91000');
    expect(compteur.compterDiagnostic).not.toHaveBeenCalled();
    const lue: LectureVitrine = { etat: 'lue', vitrine: vitrine(DEUX) };
    rerender(
      <MemoryRouter>
        <DiagnosticAccueil lecture={lue} />
      </MemoryRouter>,
    );
    expect(await screen.findByText(/Pour votre structure/)).toBeInTheDocument();
    rerender(
      <MemoryRouter>
        <DiagnosticAccueil lecture={lue} />
      </MemoryRouter>,
    );
    expect(compteur.compterDiagnostic).toHaveBeenCalledTimes(1);
  });
});

// Relecture finale du 2026-12-01 (interface 8) : avec « 9100 », l'erreur s'affichait sous le champ sans être lue (le
// focus restait sur le bouton) ; le résultat s'ajoutait plus bas sans annonce. Le focus va sur le champ en erreur, puis
// sur le titre du résultat.
describe('DiagnosticAccueil : erreur et résultat annoncés par le focus', () => {
  it('code postal invalide : le focus va sur le champ, qui porte l’erreur', () => {
    afficher({ etat: 'lue', vitrine: vitrine(DEUX) });
    repondre('9100');
    const champ = screen.getByLabelText(/Code postal de l'établissement/);
    expect(champ).toHaveFocus();
    expect(champ).toHaveAccessibleDescription('Code postal à cinq chiffres attendu (exemple : 91000).');
  });

  it('résultat affiché : le focus va sur son titre ; sans appel trouvé, sur sa phrase', async () => {
    afficher({ etat: 'lue', vitrine: vitrine(DEUX) });
    repondre('91000');
    expect(await screen.findByRole('heading', { name: /Pour votre structure/ })).toHaveFocus();
    cleanup();
    afficher({ etat: 'lue', vitrine: vitrine([]) });
    repondre('98000');
    expect(await screen.findByText(/Aucun appel ouvert/)).toHaveFocus();
  });
});
