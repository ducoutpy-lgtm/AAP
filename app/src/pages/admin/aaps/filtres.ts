// Filtres, tri et compteurs de la page de contrôle des appels (ManageAAPsPage), en fonctions pures. Sortis de la page
// lors de son découpage (troisième passe du plan niveau A, point 15, tâche 4.2, 2026-11-29), sans changement de
// comportement ; testés dans filtres.test.ts.
import type { AapAvecId, AapStatus, ValidationStatut } from '../../../types';

export type FiltreStatut = 'all' | AapStatus;
// Suivi de la validation (rapport du 2026-10-14, instruction 12) : filtre par validation.statut, la seule source de
// fiabilité d'une fiche. 'aucun' : fiche saisie à la main, sans bloc validation.
export type FiltreValidation = 'all' | ValidationStatut | 'aucun';

// Filtres appliqués avant celui du financeur : la liste des financeurs proposés en dépend
export interface FiltresSansFinanceur {
  recherche: string;
  statut: FiltreStatut;
  validation: FiltreValidation;
}
export interface Filtres extends FiltresSansFinanceur {
  financeur: string;
}

// Filtres initiaux lus dans l'adresse (administration-controle, 2026-10-20) : la carte « Fiches à contrôler » et,
// plus tard, l'e-mail de la veille ouvrent la liste déjà filtrée. Les valeurs sont reprises telles quelles.
export function filtresDeLAdresse(params: URLSearchParams): Omit<Filtres, 'recherche'> {
  return {
    statut: (params.get('status') as AapStatus | null) ?? 'all',
    validation: (params.get('validation') as ValidationStatut | 'aucun' | null) ?? 'all',
    financeur: params.get('financeur') ?? 'all',
  };
}

// Nom du financeur proposé et filtré : nom canonique, « Non précisé » à défaut
export const nomFinanceur = (aap: Pick<AapAvecId, 'financeurName'>): string => aap.financeurName || 'Non précisé';

// Recherche par titre ou financeur, sans tenir compte des majuscules ; une recherche vide laisse tout passer
function passeRecherche(aap: Pick<AapAvecId, 'title' | 'financeurName'>, recherche: string): boolean {
  if (!recherche) return true;
  const terme = recherche.toLowerCase();
  return aap.title.toLowerCase().includes(terme) || (aap.financeurName?.toLowerCase().includes(terme) ?? false);
}

export function passeFiltresSansFinanceur(aap: AapAvecId, filtres: FiltresSansFinanceur): boolean {
  return (
    passeRecherche(aap, filtres.recherche) &&
    (filtres.statut === 'all' || aap.status === filtres.statut) &&
    (filtres.validation === 'all' || (aap.validation?.statut ?? 'aucun') === filtres.validation)
  );
}

// Liste affichée : fiches qui passent les quatre filtres, dans l'ordre de lecture (filtre du financeur sur le nom
// canonique)
export function filtrerAaps(aaps: AapAvecId[], filtres: Filtres): AapAvecId[] {
  return aaps.filter(
    (aap) =>
      passeFiltresSansFinanceur(aap, filtres) &&
      (filtres.financeur === 'all' || nomFinanceur(aap) === filtres.financeur),
  );
}

// Financeurs proposés : seulement ceux des fiches qui passent déjà les autres filtres (recherche, statut, validation),
// avec leur nombre (retour de Monsieur DUCOUT du 2026-10-20 : « uniquement les financeurs des fiches que j'ai à trier »),
// triés par nom dans l'ordre alphabétique français
export function financeursPresents(aaps: AapAvecId[], filtres: FiltresSansFinanceur): [string, number][] {
  const compte = new Map<string, number>();
  for (const aap of aaps) {
    if (!passeFiltresSansFinanceur(aap, filtres)) continue;
    const nom = nomFinanceur(aap);
    compte.set(nom, (compte.get(nom) ?? 0) + 1);
  }
  return Array.from(compte.entries()).sort((x, y) => x[0].localeCompare(y[0], 'fr'));
}

export const compterStatut = (aaps: Pick<AapAvecId, 'status'>[], statut: AapStatus): number =>
  aaps.filter((a) => a.status === statut).length;

export const compterValidation = (aaps: Pick<AapAvecId, 'validation'>[], statut: ValidationStatut): number =>
  aaps.filter((a) => a.validation?.statut === statut).length;
