// Tests des filtres, du tri et des compteurs de la page de contrôle des appels (point 15, tâche 4.2, 2026-11-29).
import { describe, expect, it } from 'vitest';
import type { AapAvecId } from '../../../types';
import {
  compterStatut,
  compterValidation,
  filtrerAaps,
  filtresDeLAdresse,
  financeursPresents,
  nomFinanceur,
  passeFiltresSansFinanceur,
  type Filtres,
} from './filtres';

const fiche = (id: string, autres: Partial<AapAvecId> = {}): AapAvecId =>
  ({
    id,
    title: `Appel ${id}`,
    description: 'Description',
    financeurName: 'ARS Normandie',
    status: 'draft',
    deadline: null,
    validation: { statut: 'proposee', commentaire: '', date: '2026-11-20', par: 'claude-haiku-5-5' },
    ...autres,
  }) as AapAvecId;

const TOUS: Filtres = { recherche: '', statut: 'all', validation: 'all', financeur: 'all' };

describe('filtresDeLAdresse : filtres de départ lus dans l’adresse', () => {
  it('rend « all » pour un paramètre absent', () => {
    expect(filtresDeLAdresse(new URLSearchParams(''))).toEqual({ statut: 'all', validation: 'all', financeur: 'all' });
  });

  it('reprend les trois paramètres tels quels', () => {
    expect(
      filtresDeLAdresse(new URLSearchParams('status=draft&validation=aucun&financeur=Fondation%20de%20France')),
    ).toEqual({ statut: 'draft', validation: 'aucun', financeur: 'Fondation de France' });
  });
});

describe('nomFinanceur', () => {
  it('rend le nom canonique, ou « Non précisé » pour un nom absent ou vide', () => {
    expect(nomFinanceur({ financeurName: 'CNSA' })).toBe('CNSA');
    expect(nomFinanceur({ financeurName: '' })).toBe('Non précisé');
    expect(nomFinanceur({})).toBe('Non précisé');
  });
});

describe('passeFiltresSansFinanceur', () => {
  it('recherche dans le titre ou le financeur, sans tenir compte des majuscules', () => {
    const a = fiche('a', { title: 'Prévention des chutes', financeurName: 'CNSA' });
    expect(passeFiltresSansFinanceur(a, { ...TOUS, recherche: 'CHUTES' })).toBe(true);
    expect(passeFiltresSansFinanceur(a, { ...TOUS, recherche: 'cnsa' })).toBe(true);
    expect(passeFiltresSansFinanceur(a, { ...TOUS, recherche: 'ehpad' })).toBe(false);
  });

  it('fiche sans financeur : la recherche ne porte que sur le titre', () => {
    const a = fiche('a', { title: 'Appel sans financeur', financeurName: undefined });
    expect(passeFiltresSansFinanceur(a, { ...TOUS, recherche: 'sans' })).toBe(true);
    expect(passeFiltresSansFinanceur(a, { ...TOUS, recherche: 'ars' })).toBe(false);
  });

  it('filtre par statut de publication', () => {
    expect(passeFiltresSansFinanceur(fiche('a', { status: 'published' }), { ...TOUS, statut: 'published' })).toBe(true);
    expect(passeFiltresSansFinanceur(fiche('a', { status: 'draft' }), { ...TOUS, statut: 'published' })).toBe(false);
  });

  it('filtre par validation ; « aucun » retient les fiches sans bloc validation', () => {
    const manuelle = fiche('m', { validation: undefined });
    expect(passeFiltresSansFinanceur(manuelle, { ...TOUS, validation: 'aucun' })).toBe(true);
    expect(passeFiltresSansFinanceur(manuelle, { ...TOUS, validation: 'proposee' })).toBe(false);
    expect(passeFiltresSansFinanceur(fiche('p'), { ...TOUS, validation: 'proposee' })).toBe(true);
    expect(passeFiltresSansFinanceur(fiche('p'), { ...TOUS, validation: 'aucun' })).toBe(false);
  });
});

describe('filtrerAaps : liste affichée', () => {
  const fiches = [
    fiche('1', { financeurName: 'CNSA', status: 'published' }),
    fiche('2', { financeurName: undefined }),
    fiche('3', { financeurName: 'ARS Normandie', status: 'published' }),
    fiche('4', { financeurName: 'CNSA' }),
  ];

  it('sans filtre, rend toutes les fiches dans l’ordre de lecture, dans un nouveau tableau', () => {
    const liste = filtrerAaps(fiches, TOUS);
    expect(liste.map((a) => a.id)).toEqual(['1', '2', '3', '4']);
    expect(liste).not.toBe(fiches);
  });

  it('filtre par financeur sur le nom canonique, « Non précisé » compris', () => {
    expect(filtrerAaps(fiches, { ...TOUS, financeur: 'CNSA' }).map((a) => a.id)).toEqual(['1', '4']);
    expect(filtrerAaps(fiches, { ...TOUS, financeur: 'Non précisé' }).map((a) => a.id)).toEqual(['2']);
  });

  it('cumule les filtres', () => {
    expect(filtrerAaps(fiches, { ...TOUS, financeur: 'CNSA', statut: 'published' }).map((a) => a.id)).toEqual(['1']);
  });
});

describe('financeursPresents : financeurs proposés au filtre', () => {
  it('compte les fiches de chaque financeur et trie les noms dans l’ordre alphabétique français', () => {
    const fiches = [
      fiche('1', { financeurName: 'Fondation de France' }),
      fiche('2', { financeurName: 'ARS Île-de-France' }),
      fiche('3', { financeurName: 'Établissement français du sang' }),
      fiche('4', { financeurName: 'Fondation de France' }),
      fiche('5', { financeurName: undefined }),
    ];
    expect(financeursPresents(fiches, TOUS)).toEqual([
      ['ARS Île-de-France', 1],
      ['Établissement français du sang', 1],
      ['Fondation de France', 2],
      ['Non précisé', 1],
    ]);
  });

  it('ne retient que les fiches qui passent la recherche, le statut et la validation', () => {
    const fiches = [
      fiche('1', { financeurName: 'CNSA', status: 'published' }),
      fiche('2', { financeurName: 'ARS Normandie', status: 'draft' }),
      fiche('3', { financeurName: 'CNSA', status: 'draft', validation: undefined }),
    ];
    expect(financeursPresents(fiches, { ...TOUS, statut: 'draft' })).toEqual([
      ['ARS Normandie', 1],
      ['CNSA', 1],
    ]);
    expect(financeursPresents(fiches, { ...TOUS, validation: 'aucun' })).toEqual([['CNSA', 1]]);
    expect(financeursPresents(fiches, { ...TOUS, recherche: 'normandie' })).toEqual([['ARS Normandie', 1]]);
  });
});

describe('compteurs', () => {
  const fiches = [
    fiche('1', { status: 'published' }),
    fiche('2', { status: 'draft', validation: undefined }),
    fiche('3', {
      status: 'published',
      validation: { statut: 'validee', commentaire: '', date: '2026-11-20', par: 'Monsieur DUCOUT' },
    }),
  ];

  it('compterStatut compte les fiches d’un statut de publication', () => {
    expect(compterStatut(fiches, 'published')).toBe(2);
    expect(compterStatut(fiches, 'closed')).toBe(0);
  });

  it('compterValidation compte les fiches d’un statut de validation, sans les fiches saisies à la main', () => {
    expect(compterValidation(fiches, 'proposee')).toBe(1);
    expect(compterValidation(fiches, 'validee')).toBe(1);
    expect(compterValidation(fiches, 'rejetee')).toBe(0);
  });
});
