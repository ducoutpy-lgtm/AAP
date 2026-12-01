// Tests des règles de modération de la page de contrôle des appels (point 15, tâche 4.2, 2026-11-29).
import { describe, expect, it } from 'vitest';
import type { AapValidation, ValidationStatut } from '../../../types';
import {
  ecritureRejetee,
  ecritureValidee,
  noteIgnorees,
  peutRejeter,
  peutValider,
  publiable,
  selectionModeree,
} from './moderation';

const validation = (statut: ValidationStatut): AapValidation => ({
  statut,
  commentaire: '',
  date: '2026-11-20',
  par: 'claude-haiku-5-5',
});

describe('publiable : bouton « Publier » d’un brouillon', () => {
  it('fiche saisie à la main (sans bloc validation) : publiable', () => {
    expect(publiable({})).toBe(true);
  });

  it('fiche proposée ou à corriger : pas publiable sans verdict humain', () => {
    expect(publiable({ validation: validation('proposee') })).toBe(false);
    expect(publiable({ validation: validation('a_corriger') })).toBe(false);
  });

  it('fiche validée ou rejetée : publiable', () => {
    expect(publiable({ validation: validation('validee') })).toBe(true);
    expect(publiable({ validation: validation('rejetee') })).toBe(true);
  });
});

describe('peutValider : bouton « Valider et publier »', () => {
  it('fiche contrôlée, pas encore validée, pas archivée', () => {
    expect(peutValider({ validation: validation('proposee'), status: 'draft' })).toBe(true);
    expect(peutValider({ validation: validation('rejetee'), status: 'closed' })).toBe(true);
  });

  it('refusé pour une fiche sans contrôle, déjà validée ou archivée', () => {
    expect(peutValider({ status: 'draft' })).toBe(false);
    expect(peutValider({ validation: validation('validee'), status: 'draft' })).toBe(false);
    expect(peutValider({ validation: validation('proposee'), status: 'archived' })).toBe(false);
  });
});

// Relecture finale du 2026-12-01 (interface 3) : le brouillon inachevé d'un financeur (source « manual », jamais
// soumis par « Publier ») entrait dans la file « à contrôler » et « Valider et publier » le mettait en ligne
describe('brouillon d’un financeur : jamais validé depuis la file', () => {
  it('« Valider et publier » refusé pour un brouillon saisi par un financeur ; gardé pour une fiche importée', () => {
    expect(peutValider({ validation: validation('proposee'), status: 'draft', source: 'manual' })).toBe(false);
    expect(peutValider({ validation: validation('proposee'), status: 'draft', source: 'scraped' })).toBe(true);
    expect(peutValider({ validation: validation('proposee'), status: 'published', source: 'manual' })).toBe(true);
  });

  it('traitement groupé : le brouillon d’un financeur est ignoré pour valider, pas pour rejeter', () => {
    const fiches = [
      { id: 'b', validation: validation('proposee'), status: 'draft' as const, source: 'manual' as const },
      { id: 'i', validation: validation('proposee'), status: 'draft' as const, source: 'scraped' as const },
    ];
    expect(selectionModeree(fiches, 'validee')).toEqual({ aTraiter: ['i'], ignorees: 1 });
    expect(selectionModeree(fiches, 'rejetee')).toEqual({ aTraiter: ['b', 'i'], ignorees: 0 });
  });
});

describe('peutRejeter : bouton « Rejeter »', () => {
  it('fiche contrôlée, pas encore rejetée', () => {
    expect(peutRejeter({ validation: validation('validee') })).toBe(true);
    expect(peutRejeter({ validation: validation('rejetee') })).toBe(false);
    expect(peutRejeter({})).toBe(false);
  });
});

describe('écritures d’un verdict humain', () => {
  it('valider publie, au nom de Monsieur DUCOUT, avec la date du jour et l’instant reçus', () => {
    const instant = new Date('2026-11-29T10:00:00Z');
    expect(ecritureValidee('2026-11-29', instant)).toEqual({
      validation: { statut: 'validee', commentaire: '', date: '2026-11-29', par: 'Monsieur DUCOUT' },
      status: 'published',
      publishedAt: instant,
    });
  });

  it('rejeter archive, avec le motif sans espaces autour', () => {
    expect(ecritureRejetee('  doublon  ', '2026-11-29')).toEqual({
      validation: { statut: 'rejetee', commentaire: 'doublon', date: '2026-11-29', par: 'Monsieur DUCOUT' },
      status: 'archived',
    });
  });
});

describe('noteIgnorees : fiches ignorées par un traitement groupé', () => {
  it('vide quand aucune fiche n’est ignorée', () => {
    expect(noteIgnorees(0, 'validee')).toBe('');
    expect(noteIgnorees(0, 'rejetee')).toBe('');
  });

  it('dit le nombre, avec l’accord du pluriel, et la raison propre au verdict', () => {
    expect(noteIgnorees(1, 'validee')).toBe(
      ' (1 ignorée : déjà validée, rejetée, archivée, clôturée, sans contrôle ou brouillon d’un financeur)',
    );
    expect(noteIgnorees(3, 'rejetee')).toBe(' (3 ignorées : déjà rejetée ou sans contrôle)');
  });
});
