// Logique du parcours candidat (changement parcours-candidat-jour-1, 2026-10-20, jour 1 du plan MVP) : montant
// lisible, « à qui s'adresse », appels pour un profil, échéances proches, colonnes des candidatures. Pourquoi un
// fichier à part : testable par Vitest sans React ni Firebase.
import type { AAP, ApplicationStatus, UserType } from '../types';
import { getDaysUntilDeadline, isClosed } from './deadline';
import { euros } from './recherche';
import { destinatairesDe } from './qualification';
import { visiblePubliquement } from './relecture';

// « De 10 000 € à 50 000 € », « Jusqu'à 50 000 € », « Enveloppe 2 000 000 € », sinon « Montant non précisé »
export function libelleMontant(aap: Pick<AAP, 'budgetMin' | 'budgetMax' | 'budgetTotal'>): string {
  const min = aap.budgetMin ?? null;
  const max = aap.budgetMax ?? null;
  if (min && max) return `De ${euros(min)} à ${euros(max)}`;
  if (max) return `Jusqu'à ${euros(max)}`;
  if (min) return `À partir de ${euros(min)}`;
  if (aap.budgetTotal) return `Enveloppe ${euros(aap.budgetTotal)}`;
  return 'Montant non précisé';
}

export const LIBELLES_THEMATIQUES_FICHE: Record<string, string> = {
  sante: 'Santé',
  social: 'Médico-social et social',
};

// Familles de structures reconnues dans le texte des critères (retour de Monsieur DUCOUT du 2026-10-20 : la fiche
// disait « types non précisés » alors que les critères écrivaient « structures éligibles : associations »). Heuristique
// de mots, en attendant le champ extrait par le modèle (jour 2 du plan MVP).
const FAMILLES: [RegExp, string][] = [
  [/\bassociations?\b/i, 'Associations'],
  [/\bfondations?\b|fonds de dotation/i, 'Fondations'],
  [/[ée]tablissements? publics?|secteur public|\bpublics?\b/i, 'Établissements publics'],
  [/priv[ée]s? (?:à but )?non lucratif|\bespic\b|non lucratif/i, 'Privé non lucratif'],
  [/priv[ée]s? (?:à but )?lucratif|\bentreprises?\b|\bsoci[ée]t[ée]s?\b/i, 'Entreprises, privé lucratif'],
  [/collectivit[ée]s?|\bcommunes?\b|\bccas\b|conseils? d[ée]partementa/i, 'Collectivités'],
  [
    /[ée]tablissements?(?: publics?| priv[ée]s?)? de sant[ée]|h[ôo]pita|hospitali|\bchu\b|cliniques?/i,
    'Établissements de santé',
  ],
  [/m[ée]dico-socia|\besms\b|\behpad\b|\besat\b|\bime\b|\bfam\b|\bmas\b|\bssiad\b/i, 'Établissements médico-sociaux'],
  [/chercheurs?|laboratoires?|[ée]quipes? de recherche|universit/i, 'Équipes de recherche'],
  [
    /\bcpts\b|maisons? de sant[ée]|centres? de sant[ée]|professionnels? de sant[ée] lib[ée]ra/i,
    'Exercice coordonné et libéraux',
  ],
];

export function famillesDepuisCriteres(texte: string | null | undefined): string[] {
  if (!texte) return [];
  return FAMILLES.filter(([motif]) => motif.test(texte)).map(([, libelle]) => libelle);
}

// À qui s'adresse l'appel : la qualification (modèle ou administrateur) d'abord, sinon les types lus par l'extraction
// (structureTypeEligible), sinon les familles reconnues dans les critères ; vide si rien
export function aQuiSAdresse(
  aap: Pick<AAP, 'structureTypeEligible' | 'eligibilityCriteria' | 'qualification'>,
): string[] {
  const qualifies = destinatairesDe(aap);
  if (qualifies.length > 0) return qualifies;
  const lus = Array.from(new Set((aap.structureTypeEligible ?? []).map((t) => t.trim()).filter(Boolean)));
  return lus.length > 0 ? lus : famillesDepuisCriteres(aap.eligibilityCriteria);
}

// Appels pour une structure : sa région ou national, non clôturés, clôture la plus proche d'abord puis sans date
export function appelsPourProfil<T extends Pick<AAP, 'territoriesEligible' | 'deadline'>>(
  aaps: T[],
  region: string,
): T[] {
  const concernes = aaps.filter((aap) => {
    const jours = getDaysUntilDeadline(aap.deadline);
    if (jours !== null && jours < 0) return false;
    const t = aap.territoriesEligible ?? [];
    return !region || t.includes(region) || t.includes('france');
  });
  const rang = (aap: T) => getDaysUntilDeadline(aap.deadline) ?? Number.MAX_SAFE_INTEGER;
  return [...concernes].sort((a, b) => rang(a) - rang(b));
}

// Fiche importée par la veille (financeurId « scraped ») : personne ne reçoit la candidature dans l'application ; on
// candidate sur le site officiel (question 21, « Lien site officiel », Monsieur DUCOUT, 2026-11-13).
export function candidatureSurSiteOfficiel(aap: Pick<AAP, 'source' | 'financeurId' | 'externalUrl'>): boolean {
  return (aap.source === 'scraped' || aap.financeurId === 'scraped') && !!aap.externalUrl;
}

// Suivi d'une candidature déposée sur le site officiel (suivi-candidature-externe, 2026-11-13) : le candidat la note dans
// « Mes candidatures » ; elle est marquée externe et n'est transmise à personne par l'application.
export function suiviCandidatureExterne(aap: { id: string; title: string; financeurId: string }, porteurId: string) {
  return {
    aapId: aap.id,
    aapTitle: aap.title,
    porteurId,
    financeurId: aap.financeurId,
    projectTitle: aap.title,
    projectDescription: 'Candidature déposée sur le site officiel du financeur (suivi tenu par le candidat).',
    objectives: '',
    methodology: '',
    timeline: '',
    expectedImpact: '',
    budget: { total: 0, breakdown: '' },
    documents: [],
    status: 'submitted' as const,
    externe: true,
  };
}

export function echeancesProches<T extends Pick<AAP, 'deadline'>>(aaps: T[], jours = 30): T[] {
  return aaps.filter((aap) => {
    const j = getDaysUntilDeadline(aap.deadline);
    return j !== null && j >= 0 && j <= jours;
  });
}

export type ColonneCandidature = 'envoyee' | 'examen' | 'complement' | 'acceptee' | 'refusee';

export const COLONNES_CANDIDATURES: { cle: ColonneCandidature; libelle: string }[] = [
  { cle: 'envoyee', libelle: 'Envoyée' },
  { cle: 'examen', libelle: "En cours d'examen" },
  { cle: 'complement', libelle: 'Complément demandé' },
  { cle: 'acceptee', libelle: 'Acceptée' },
  { cle: 'refusee', libelle: 'Refusée' },
];

// Statuts d'une candidature envoyée (troisième passe, 2026-11-27, point 5) : le financeur ne lit pas les brouillons,
// et ses requêtes de liste doivent le dire à Firestore, qui refuse en entier une requête que les règles ne prouvent pas
export const STATUTS_ENVOYES: ApplicationStatus[] = [
  'submitted',
  'under_review',
  'pending_info',
  'shortlisted',
  'accepted',
  'rejected',
];

export const LIBELLES_STATUT_CANDIDATURE: Record<ApplicationStatus, string> = {
  draft: 'Brouillon',
  submitted: 'Envoyée',
  under_review: "En cours d'examen",
  pending_info: 'Complément demandé',
  shortlisted: 'Présélectionnée',
  accepted: 'Acceptée',
  rejected: 'Refusée',
};

// Retour du financeur montré au candidat (relecture du lot « application » du 2026-12-01, problème 1) : seulement après
// une décision (acceptée, refusée, complément demandé). « En cours d'examen » et « Présélectionnée » sont des étapes
// où le financeur prend encore des notes. Ce n'est qu'un affichage : le candidat lit tout le document (règles, export).
export function retourVisibleDuCandidat(status: string | undefined): boolean {
  return status === 'accepted' || status === 'rejected' || status === 'pending_info';
}

export function colonneDe(status: string): ColonneCandidature {
  switch (status) {
    case 'submitted':
      return 'envoyee';
    case 'pending_info':
      return 'complement';
    case 'accepted':
      return 'acceptee';
    case 'rejected':
      return 'refusee';
    default:
      return 'examen'; // under_review, draft, valeurs anciennes (shortlisted) : rien n'est perdu
  }
}

export function repartirCandidatures<T extends { status: string }>(apps: T[]): Record<ColonneCandidature, T[]> {
  const colonnes: Record<ColonneCandidature, T[]> = {
    envoyee: [],
    examen: [],
    complement: [],
    acceptee: [],
    refusee: [],
  };
  for (const a of apps) colonnes[colonneDe(a.status)].push(a);
  return colonnes;
}

// Candidature possible dans l'application (corrections-relecture 2.1, 2026-11-20) : appel publié dont la date de clôture
// n'est pas passée (sans date : ouvert), et visible du public (plan niveau A, lot 3.4 : une fiche proposée acceptait une
// candidature). Un appel clôturé par l'administrateur reste lisible mais fermé.
export function candidatureOuverte(aap: Pick<AAP, 'status' | 'deadline' | 'validation'>): boolean {
  return aap.status === 'published' && visiblePubliquement(aap) && !isClosed(getDaysUntilDeadline(aap.deadline));
}

// Fiche ouverte par son adresse directe (plan niveau A, lot 3.4, 2026-11-25) : un candidat ne lit que les fiches de la
// recherche (publiées ou clôturées, et contrôlées) ; l'administrateur et le financeur auteur lisent toutes les leurs, pour
// l'aperçu (administration, saisie d'un appel). Brouillon et archivé (fiche rejetée) restent fermés aux autres.
export function ficheConsultable(
  aap: Pick<AAP, 'status' | 'validation' | 'financeurId'>,
  userType: UserType | undefined,
  uid: string | undefined,
): boolean {
  if (userType === 'admin' || (uid && aap.financeurId === uid)) return true;
  return (aap.status === 'published' || aap.status === 'closed') && visiblePubliquement(aap);
}
