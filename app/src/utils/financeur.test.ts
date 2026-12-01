// Tests de l'espace financeur (changement financeur-vendable, tâche 1.1).
import { describe, expect, it } from 'vitest';
import {
  candidaturesParAppel,
  colonneDe,
  dateDe,
  etatPourLAuteur,
  parColonne,
  presentationEtatAppel,
  resumeFinanceur,
} from './financeur';
import type { AAP, Application, ApplicationStatus } from '../types';

const aap = (id: string, status: AAP['status'], deadline: Date | null, views = 0): AAP =>
  ({ id, title: id, status, deadline, views, financeurId: 'f' }) as unknown as AAP;
const cand = (id: string, aapId: string, status: ApplicationStatus, jour: number): Application =>
  ({
    id,
    aapId,
    status,
    financeurId: 'f',
    porteurId: 'p',
    projectTitle: id,
    submittedAt: new Date(2026, 9, jour),
    createdAt: new Date(2026, 9, jour),
  }) as unknown as Application;

// Appel publié et contrôlé : seul compté « publié » (relecture du 2026-11-29, choix D20)
const valide = (a: AAP): AAP => ({
  ...a,
  validation: { statut: 'validee', commentaire: '', date: '2026-10-21', par: 'Monsieur DUCOUT' },
});
const aaps = [
  valide(aap('a', 'published', new Date(2026, 10, 30), 12)),
  valide(aap('b', 'published', new Date(2026, 10, 5), 30)),
  aap('c', 'draft', null),
  aap('d', 'closed', new Date(2026, 8, 1), 8),
];
const candidatures = [
  cand('1', 'a', 'submitted', 20),
  cand('2', 'a', 'under_review', 18),
  cand('3', 'b', 'accepted', 15),
  cand('4', 'b', 'rejected', 10),
  cand('5', 'a', 'pending_info', 19),
  cand('6', 'a', 'draft', 21),
];

describe('espace financeur', () => {
  it('résumé du tableau de bord', () => {
    const r = resumeFinanceur(aaps, candidatures, new Date(2026, 9, 21));
    expect([r.publies, r.brouillons, r.clos]).toEqual([2, 1, 1]);
    expect(r.candidatures).toBe(5); // le brouillon du candidat n'est pas reçu
    expect(r.parStatut).toEqual({ submitted: 1, under_review: 2, shortlisted: 0, accepted: 1, rejected: 1 });
    expect(r.vues).toBe(50);
    expect(r.dernieres.map((c) => c.id)).toEqual(['1', '5', '2', '3', '4']);
    expect(r.prochaineEcheance?.id).toBe('b'); // la plus proche des échéances à venir
  });

  // Relecture du 2026-11-29 au soir (D20) : la prochaine échéance ne retient que les appels visibles des candidats,
  // publiés ET validés ; un appel en attente de contrôle ou à corriger, même plus proche, n'est pas retenu
  it('prochaine échéance : seulement un appel visible des candidats', () => {
    const avecStatut = (a: AAP, statut: 'proposee' | 'a_corriger'): AAP => ({
      ...a,
      validation: { statut, commentaire: '', date: '2026-11-29', par: '' },
    });
    const maintenant = new Date(2026, 10, 1);
    const sansBloc = aap('sans-bloc', 'published', new Date(2026, 10, 5));
    const proposee = avecStatut(aap('proposee', 'published', new Date(2026, 10, 6)), 'proposee');
    const aCorriger = avecStatut(aap('a-corriger', 'published', new Date(2026, 10, 7)), 'a_corriger');
    const visible = valide(aap('visible', 'published', new Date(2026, 10, 20)));
    expect(resumeFinanceur([sansBloc, proposee, aCorriger, visible], [], maintenant).prochaineEcheance?.id).toBe(
      'visible',
    );
    expect(resumeFinanceur([sansBloc, proposee, aCorriger], [], maintenant).prochaineEcheance).toBeNull();
  });

  // corrections-relecture 3.4 (2026-11-20) : même règle que « Clôturé » dans la recherche ; l'appel qui clôt aujourd'hui
  // (échéance à minuit UTC du jour) reste ouvert toute la journée, donc reste la prochaine échéance. Instants locaux
  // (relecture, constat 41) : le jour du visiteur se lit dans son fuseau (décision 38), le 21/11 à 1 h partout
  it('un appel qui clôt aujourd’hui reste la prochaine échéance', () => {
    const jour = [
      valide(aap('aujourdhui', 'published', new Date(Date.UTC(2026, 10, 20)))),
      valide(aap('plus-tard', 'published', new Date(Date.UTC(2026, 11, 15)))),
    ];
    expect(resumeFinanceur(jour, [], new Date(2026, 10, 20, 9)).prochaineEcheance?.id).toBe('aujourdhui');
    expect(resumeFinanceur(jour, [], new Date(2026, 10, 21, 1)).prochaineEcheance?.id).toBe('plus-tard');
  });

  it('colonnes des candidatures reçues', () => {
    expect(colonneDe('pending_info')).toBe('under_review');
    expect(colonneDe('draft')).toBeNull();
    const cols = parColonne(candidatures);
    expect(cols.submitted.map((c) => c.id)).toEqual(['1']);
    expect(cols.under_review.map((c) => c.id)).toEqual(['2', '5']);
    expect(cols.shortlisted).toEqual([]);
    expect(candidaturesParAppel(candidatures)).toEqual({ a: 3, b: 2 });
  });
});

// Note du 2026-11-29, application, constat 13 : un appel publié encore « Proposée » (invisible des candidats) se
// comptait et s'affichait « Publié » ; un rejet (status archived, validation rejetee) s'affichait « archived ».
describe('état d’un appel vu par son auteur', () => {
  const avec = (status: AAP['status'], statut?: 'proposee' | 'a_corriger' | 'validee' | 'rejetee') =>
    ({
      ...aap('x', status, null),
      ...(statut ? { validation: { statut, commentaire: '', date: '2026-11-29', par: '' } } : {}),
    }) as AAP;

  // Relecture du 2026-11-29 (choix D20) : la recherche des candidats ne liste que les appels publiés ET validés
  // (getPublishedAaps, lireAppelsPublies, règle de lecture des listes) ; un appel publié sans bloc de validation n'y
  // figure pas, il n'est donc plus « Publié » pour son auteur
  it('publié mais pas encore contrôlé : en attente de contrôle', () => {
    expect(etatPourLAuteur(avec('published', 'proposee'))).toBe('en-attente');
    expect(etatPourLAuteur(avec('published'))).toBe('en-attente');
    expect(etatPourLAuteur(avec('published', 'validee'))).toBe('publie');
  });

  it('publié avec une correction demandée : à corriger', () => {
    expect(etatPourLAuteur(avec('published', 'a_corriger'))).toBe('a-corriger');
  });

  it('rejeté : refusé ; archivé sans rejet : archivé ; clôturé : fermé', () => {
    expect(etatPourLAuteur(avec('archived', 'rejetee'))).toBe('refuse');
    expect(etatPourLAuteur(avec('archived', 'validee'))).toBe('archive');
    expect(etatPourLAuteur(avec('closed', 'validee'))).toBe('ferme');
    expect(etatPourLAuteur(avec('draft'))).toBe('brouillon');
  });

  it('tableau de bord : un appel en attente ou à corriger n’est pas compté publié', () => {
    const r = resumeFinanceur(
      [
        avec('published', 'validee'),
        avec('published', 'proposee'),
        avec('published'),
        avec('published', 'a_corriger'),
        avec('draft'),
      ],
      [],
    );
    expect([r.publies, r.enAttente, r.aCorriger, r.brouillons]).toEqual([1, 2, 1, 1]);
  });
});

describe('présentation de l’état d’un appel à son auteur', () => {
  const avec = (status: AAP['status'], statut?: 'proposee' | 'a_corriger' | 'validee' | 'rejetee', commentaire = '') =>
    ({
      ...aap('x', status, null),
      ...(statut ? { validation: { statut, commentaire, date: '2026-11-29', par: 'Monsieur DUCOUT' } } : {}),
    }) as AAP;

  it('en attente de contrôle : badge d’alerte et phrase sur la visibilité', () => {
    expect(presentationEtatAppel(avec('published', 'proposee'))).toEqual({
      libelle: 'En attente de contrôle',
      variant: 'warning',
      aide: 'Visible des candidats après le contrôle de l’administrateur.',
    });
  });

  it('à corriger : commentaire de l’administrateur quand il existe', () => {
    expect(presentationEtatAppel(avec('published', 'a_corriger', '  Préciser le montant.  '))).toEqual({
      libelle: 'À corriger',
      variant: 'error',
      aide: 'Visible des candidats après correction et contrôle de l’administrateur. Commentaire de l’administrateur : Préciser le montant.',
    });
    expect(presentationEtatAppel(avec('published', 'a_corriger', '   ')).aide).toBe(
      'Visible des candidats après correction et contrôle de l’administrateur.',
    );
  });

  it('publié et validé : « Publié », sans phrase ; refusé : motif non montré (décision en attente)', () => {
    expect(presentationEtatAppel(avec('published', 'validee'))).toEqual({
      libelle: 'Publié',
      variant: 'success',
      aide: null,
    });
    expect(presentationEtatAppel(avec('archived', 'rejetee', 'Doublon'))).toEqual({
      libelle: 'Refusé',
      variant: 'error',
      aide: null,
    });
  });
});

// Relecture critique finale du 2026-12-01 (sécurité, constat 2) : une date d'envoi écrite en texte par le candidat
// faisait échouer « Candidatures reçues » et le tableau de bord du financeur pendant l'affichage
describe('dateDe : valeur illisible', () => {
  it('un texte ou un objet sans toDate donne null, sans erreur', () => {
    expect(dateDe('x' as unknown as Date)).toBeNull();
    expect(dateDe({} as unknown as Date)).toBeNull();
    expect(dateDe(new Date(2026, 10, 1))?.getFullYear()).toBe(2026);
  });
});
