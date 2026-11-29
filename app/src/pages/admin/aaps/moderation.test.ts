// Tests des règles de modération de la page de contrôle des appels (point 15, tâche 4.2, 2026-11-29).
import { describe, expect, it } from 'vitest';
import type { AapValidation, ValidationStatut } from '../../../types';
import { ecritureRejetee, ecritureValidee, noteIgnorees, peutRejeter, peutValider, publiable } from './moderation';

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
      ' (1 ignorée : déjà validée, rejetée, archivée, clôturée ou sans contrôle)',
    );
    expect(noteIgnorees(3, 'rejetee')).toBe(' (3 ignorées : déjà rejetée ou sans contrôle)');
  });
});
