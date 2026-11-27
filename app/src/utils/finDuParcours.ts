// Marque « parcours d'intégration tout juste terminé » (diagnostic-public, tâche 6.2, parcours du 2026-11-27 sur les
// émulateurs) : à la fin du parcours, la page CompleteProfile était montée de nouveau après la navigation vers la
// destination (recherche filtrée, choix d'abonnement) et, profil désormais complet, renvoyait au tableau de bord.
// Pourquoi une variable du module et non un état React : elle survit au remontage du composant. Elle ne vaut que
// quelques secondes et n'est jamais enregistrée.
const DUREE_MS = 10_000;
let finLe = 0;

export function noterFinDuParcours(): void {
  finLe = Date.now();
}

export function oublierFinDuParcours(): void {
  finLe = 0;
}

export function parcoursVientDeFinir(): boolean {
  return finLe > 0 && Date.now() - finLe < DUREE_MS;
}
