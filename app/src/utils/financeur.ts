// Espace financeur (changement financeur-vendable, jour 6 du plan MVP, 2026-10-21) : agrégats du tableau de bord et
// colonnes des candidatures reçues. Pourquoi un fichier à part : testable par Vitest sans React ni Firebase.
import type { Timestamp } from 'firebase/firestore';
import type { AAP, Application, ApplicationStatus } from '../types';
import { getDaysUntilDeadline, isClosed } from './deadline';
import { enDate } from './dates';

export const LIBELLES_STATUTS_CANDIDATURE: Record<ApplicationStatus, string> = {
  draft: 'Brouillon',
  submitted: 'Reçue',
  under_review: 'En examen',
  pending_info: 'Complément demandé',
  shortlisted: 'Présélectionnée',
  accepted: 'Acceptée',
  rejected: 'Refusée',
};

// Colonnes de la page « Candidatures reçues », dans l'ordre du parcours ; « complément demandé » rejoint « en examen »
export const COLONNES: ApplicationStatus[] = ['submitted', 'under_review', 'shortlisted', 'accepted', 'rejected'];

// Lecture tolérante (relecture du 2026-12-01, constat 2) : une date d'envoi écrite en texte par le candidat vaut null au
// lieu de faire échouer « Candidatures reçues » et le tableau de bord du financeur
export const dateDe = (d: Timestamp | Date | undefined | null): Date | null => enDate(d);

export function colonneDe(statut: ApplicationStatus): ApplicationStatus | null {
  if (statut === 'draft') return null;
  return statut === 'pending_info' ? 'under_review' : statut;
}

export function parColonne(candidatures: Application[]): Record<ApplicationStatus, Application[]> {
  const colonnes = Object.fromEntries(COLONNES.map((c) => [c, [] as Application[]])) as Record<
    ApplicationStatus,
    Application[]
  >;
  for (const c of candidatures) {
    const col = colonneDe(c.status);
    if (col) colonnes[col].push(c);
  }
  return colonnes;
}

// État d'un appel vu par son auteur (note du 2026-11-29, constat 13) : le statut de publication seul affichait
// « Publié » un appel encore « Proposée » (invisible des candidats) et « archived » un appel rejeté (la modération écrit
// validation.statut « rejetee » et status « archived »).
// Relecture du 2026-11-29 (choix par défaut D20, à revoir) : « Publié » seulement quand l'appel est publié ET validé,
// car la recherche des candidats ne liste que ces appels (getPublishedAaps, lireAppelsPublies et la règle de lecture des
// listes exigent validation.statut == 'validee'). Un appel publié sans bloc de validation (saisi avant le lot 1.2) n'y
// figure pas : il est « en attente » comme un appel proposé ; « à corriger » est distingué.
export type EtatAppelAuteur = 'brouillon' | 'en-attente' | 'a-corriger' | 'publie' | 'ferme' | 'refuse' | 'archive';

export function etatPourLAuteur(aap: Pick<AAP, 'status' | 'validation'>): EtatAppelAuteur {
  if (aap.validation?.statut === 'rejetee') return 'refuse';
  if (aap.status === 'draft') return 'brouillon';
  if (aap.status === 'closed') return 'ferme';
  if (aap.status === 'archived') return 'archive';
  if (aap.validation?.statut === 'validee') return 'publie';
  return aap.validation?.statut === 'a_corriger' ? 'a-corriger' : 'en-attente';
}

export const LIBELLES_ETAT_APPEL: Record<
  EtatAppelAuteur,
  { libelle: string; variant: 'success' | 'warning' | 'error' | 'gray' }
> = {
  brouillon: { libelle: 'Brouillon', variant: 'gray' },
  'en-attente': { libelle: 'En attente de contrôle', variant: 'warning' },
  // Même teinte que « À corriger » dans l'administration (pages/admin/aaps/libelles.ts)
  'a-corriger': { libelle: 'À corriger', variant: 'error' },
  publie: { libelle: 'Publié', variant: 'success' },
  ferme: { libelle: 'Fermé', variant: 'error' },
  refuse: { libelle: 'Refusé', variant: 'error' },
  archive: { libelle: 'Archivé', variant: 'gray' },
};

export interface PresentationEtatAppel {
  libelle: string;
  variant: 'success' | 'warning' | 'error' | 'gray';
  // Phrase courte sous le badge quand l'appel n'est pas encore visible des candidats ; null sinon
  aide: string | null;
}

// Badge et phrase d'aide communs au tableau de bord et à « Mes appels ». Le commentaire de l'administrateur n'est montré
// que pour « à corriger » : le motif d'un rejet n'est pas affiché, sa lecture par le financeur n'ayant pas été décidée
// (note du commit c6c50ec).
export function presentationEtatAppel(aap: Pick<AAP, 'status' | 'validation'>): PresentationEtatAppel {
  const etat = etatPourLAuteur(aap);
  let aide: string | null = null;
  if (etat === 'en-attente') aide = 'Visible des candidats après le contrôle de l’administrateur.';
  if (etat === 'a-corriger') {
    const commentaire = aap.validation?.commentaire?.trim();
    aide =
      'Visible des candidats après correction et contrôle de l’administrateur.' +
      (commentaire ? ` Commentaire de l’administrateur : ${commentaire}` : '');
  }
  return { ...LIBELLES_ETAT_APPEL[etat], aide };
}

export interface ResumeFinanceur {
  publies: number;
  // Publiés mais pas encore validés par l'administrateur, donc invisibles des candidats
  enAttente: number;
  // Publiés avec une correction demandée par l'administrateur, invisibles des candidats eux aussi
  aCorriger: number;
  brouillons: number;
  clos: number;
  candidatures: number;
  parStatut: Record<ApplicationStatus, number>;
  vues: number;
  dernieres: Application[];
  prochaineEcheance: AAP | null;
}

export function resumeFinanceur(aaps: AAP[], candidatures: Application[], maintenant = new Date()): ResumeFinanceur {
  const parStatut = Object.fromEntries(COLONNES.map((c) => [c, 0])) as Record<ApplicationStatus, number>;
  const recues = candidatures.filter((c) => c.status !== 'draft');
  for (const c of recues) {
    const col = colonneDe(c.status);
    if (col) parStatut[col] += 1;
  }
  const dernieres = [...recues]
    .sort(
      (a, b) =>
        (dateDe(b.submittedAt ?? b.createdAt)?.getTime() ?? 0) - (dateDe(a.submittedAt ?? a.createdAt)?.getTime() ?? 0),
    )
    .slice(0, 5);
  // Même règle que la recherche et la fiche (getDaysUntilDeadline, jours du calendrier, décision 38) : l'appel qui clôt
  // aujourd'hui reste la prochaine échéance (corrections-relecture 3.4). Seuls les appels visibles des candidats (état
  // « publie » : publié ET validé) sont retenus, comme pour le compteur « Appels publiés » (relecture du 2026-11-29 au
  // soir, D20)
  const ouvert = (d: Date) => !isClosed(getDaysUntilDeadline(d, maintenant));
  const aVenir = aaps
    .filter((a) => etatPourLAuteur(a) === 'publie' && dateDe(a.deadline) && ouvert(dateDe(a.deadline) as Date))
    .sort((a, b) => (dateDe(a.deadline) as Date).getTime() - (dateDe(b.deadline) as Date).getTime());
  return {
    publies: aaps.filter((a) => etatPourLAuteur(a) === 'publie').length,
    enAttente: aaps.filter((a) => etatPourLAuteur(a) === 'en-attente').length,
    aCorriger: aaps.filter((a) => etatPourLAuteur(a) === 'a-corriger').length,
    brouillons: aaps.filter((a) => a.status === 'draft').length,
    clos: aaps.filter((a) => a.status === 'closed' || a.status === 'archived').length,
    candidatures: recues.length,
    parStatut,
    vues: aaps.reduce((t, a) => t + (a.views || 0), 0),
    dernieres,
    prochaineEcheance: aVenir[0] ?? null,
  };
}

// Nombre de candidatures reçues par appel, calculé depuis les candidatures (le compteur du document peut être en retard)
export function candidaturesParAppel(candidatures: Application[]): Record<string, number> {
  const n: Record<string, number> = {};
  for (const c of candidatures) if (c.status !== 'draft') n[c.aapId] = (n[c.aapId] || 0) + 1;
  return n;
}
