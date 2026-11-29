// Bascule d'une valeur dans une liste (cases de la fenêtre « Qualifier ») ou dans un ensemble (fiches cochées pour le
// traitement en masse), et sélection réduite aux fiches encore affichées. Fonctions pures sorties de la page de contrôle
// des appels (point 15, tâche 4.2, 2026-11-29) ; testées dans selection.test.ts.

export const basculerDans = (liste: string[], valeur: string): string[] =>
  liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur];

export function basculerDansEnsemble(ensemble: Set<string>, valeur: string): Set<string> {
  const s = new Set(ensemble);
  if (s.has(valeur)) s.delete(valeur);
  else s.add(valeur);
  return s;
}

// La sélection ne garde que des fiches encore affichées (toujours un nouvel ensemble)
export const garderAffichees = (selection: Set<string>, affichees: { id: string }[]): Set<string> =>
  new Set([...selection].filter((id) => affichees.some((a) => a.id === id)));
