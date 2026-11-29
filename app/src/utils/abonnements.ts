// Libellés et couleurs des statuts d'abonnement (note du 2026-11-29, constat 16) : sortis de la page Mon profil pour
// servir aussi à l'activité récente de l'administration. Fichier sans composant : la règle react-refresh du lint veut
// des fichiers de composants qui n'exportent que des composants.
import type { SubscriptionStatus } from '../types';

export const ABONNEMENTS: Record<
  SubscriptionStatus,
  { libelle: string; variant: 'success' | 'warning' | 'error' | 'gray' }
> = {
  active: { libelle: 'Abonnement actif', variant: 'success' },
  trial: { libelle: "Période d'essai", variant: 'warning' },
  expired: { libelle: 'Abonnement expiré', variant: 'error' },
  cancelled: { libelle: 'Abonnement résilié', variant: 'gray' },
};
