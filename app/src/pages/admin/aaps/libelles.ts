// Libellés et couleurs des badges de la page de contrôle des appels (point 15, tâche 4.2, 2026-11-29 : sortis de la
// page). Fichier sans composant : la règle react-refresh du lint veut des fichiers de composants qui n'exportent que des
// composants.
import type { AapStatus, ValidationStatut } from '../../../types';

// Statut de publication de la fiche
export const STATUT_LIBELLES: Record<
  AapStatus,
  { libelle: string; variant: 'success' | 'warning' | 'error' | 'gray' }
> = {
  draft: { libelle: 'Brouillon', variant: 'gray' },
  published: { libelle: 'Publié', variant: 'success' },
  closed: { libelle: 'Clôturé', variant: 'warning' },
  archived: { libelle: 'Archivé', variant: 'gray' },
};

// Libellés et couleurs du statut de validation (type AapValidation). Le relecteur est Monsieur DUCOUT ou un modèle.
// L'ordre des clés est celui des compteurs de validation.
export const VALIDATION_LIBELLES: Record<
  ValidationStatut,
  { libelle: string; variant: 'primary' | 'success' | 'warning' | 'error' | 'gray' }
> = {
  proposee: { libelle: 'Proposée, non relue', variant: 'warning' },
  a_corriger: { libelle: 'À corriger', variant: 'error' },
  validee: { libelle: 'Validée', variant: 'success' },
  rejetee: { libelle: 'Rejetée', variant: 'gray' },
};
