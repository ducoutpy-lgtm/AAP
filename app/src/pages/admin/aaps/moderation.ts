// Règles de la modération des fiches dans la page de contrôle des appels : boutons proposés, écritures d'un verdict
// humain, note des fiches ignorées par un traitement groupé. Fonctions pures sorties de la page (point 15, tâche 4.2,
// 2026-11-29) ; testées dans moderation.test.ts.
import type { AAP, AapAvecId } from '../../../types';
import { RELECTEUR_HUMAIN, selectionATraiter } from '../../../utils/relecture';

// Publication soumise au verdict humain (rapport du 2026-10-14, instruction 9) : une fiche « proposee » ou
// « a_corriger » ne se publie pas depuis l'administration ; un AAP sans bloc validation (saisi à la main) garde le bouton.
export const publiable = (aap: Pick<AapAvecId, 'validation'>): boolean =>
  !aap.validation || (aap.validation.statut !== 'proposee' && aap.validation.statut !== 'a_corriger');

// Brouillon saisi par un financeur (relecture finale du 2026-12-01, interface 3) : il n'a pas cliqué « Publier », le
// brouillon n'est pas soumis au contrôle. Les fiches importées « à valider » sont aussi des brouillons, mais de source
// « scraped »
export const brouillonDeFinanceur = (aap: Pick<AapAvecId, 'status' | 'source'>): boolean =>
  aap.source === 'manual' && aap.status === 'draft';

// « Valider et publier » : fiche contrôlée (bloc validation), pas encore validée, pas archivée, pas un brouillon de
// financeur
export const peutValider = (aap: Pick<AapAvecId, 'validation' | 'status' | 'source'>): boolean =>
  Boolean(aap.validation) &&
  aap.validation!.statut !== 'validee' &&
  aap.status !== 'archived' &&
  !brouillonDeFinanceur(aap);

// Fiches cochées traitées par le traitement groupé : celles de selectionATraiter, sans les brouillons de financeur pour
// « valider » (comptés parmi les ignorées), comme le bouton unitaire
export function selectionModeree(
  fiches: (Pick<AapAvecId, 'status' | 'validation' | 'source'> & { id: string })[],
  verdict: 'validee' | 'rejetee',
): { aTraiter: string[]; ignorees: number } {
  const exclues = verdict === 'validee' ? fiches.filter(brouillonDeFinanceur) : [];
  const { aTraiter, ignorees } = selectionATraiter(
    fiches.filter((f) => !exclues.includes(f)),
    verdict,
  );
  return { aTraiter, ignorees: ignorees + exclues.length };
}

// « Rejeter » : fiche contrôlée, pas encore rejetée
export const peutRejeter = (aap: Pick<AapAvecId, 'validation'>): boolean =>
  Boolean(aap.validation) && aap.validation!.statut !== 'rejetee';

// Contrôle depuis l'application (administration-controle, 2026-10-20) : le verdict est écrit dans validation au nom
// de Monsieur DUCOUT avec la date du jour ; valider publie, rejeter archive. L'import ne réécrit jamais ces champs.
export const ecritureValidee = (jour: string, publieLe: Date): Pick<AAP, 'validation' | 'status' | 'publishedAt'> => ({
  validation: { statut: 'validee', commentaire: '', date: jour, par: RELECTEUR_HUMAIN },
  status: 'published',
  publishedAt: publieLe,
});

// Le motif du rejet est enregistré sans espaces autour
export const ecritureRejetee = (motif: string, jour: string): Pick<AAP, 'validation' | 'status'> => ({
  validation: { statut: 'rejetee', commentaire: motif.trim(), date: jour, par: RELECTEUR_HUMAIN },
  status: 'archived',
});

// Fiche importée par la chaîne de scraping (relecture finale du 2026-12-01, securite 4) : effacée, elle serait recréée
// en entier par l'import suivant, puis publiée par le tri ; « Supprimer » la rejette et l'archive à la place, verdict
// que l'import ne réécrit jamais sur un document existant
export const ficheImportee = (aap: Pick<AapAvecId, 'financeurId' | 'source'>): boolean =>
  aap.financeurId === 'scraped' || aap.source === 'scraped';

// Mise à jour en mémoire d'une fiche après une écriture réussie (note du 2026-11-29, point 1 : chaque verdict relisait
// toute la collection aap) : champs écrits fusionnés dans la fiche, ou fiche retirée de la liste (null, suppression)
export type AppliquerEcriture = (aapId: string, ecriture: Partial<AAP> | null) => void;

// Fiches ignorées par le traitement groupé, comme le feraient les boutons unitaires (corrections-relecture 2.3) :
// précision ajoutée aux messages, vide quand aucune n'est ignorée
export function noteIgnorees(ignorees: number, verdict: 'validee' | 'rejetee'): string {
  if (!ignorees) return '';
  const raison =
    verdict === 'validee'
      ? 'déjà validée, rejetée, archivée, clôturée, sans contrôle ou brouillon d’un financeur'
      : 'déjà rejetée ou sans contrôle';
  return ` (${ignorees} ignorée${ignorees > 1 ? 's' : ''} : ${raison})`;
}
