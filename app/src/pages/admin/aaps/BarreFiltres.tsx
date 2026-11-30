// Barre des filtres de la page de contrôle des appels : recherche, statut, validation, financeur. Sortie de la page
// (point 15, tâche 4.2, 2026-11-29) sans changement d'affichage ; l'état des filtres reste dans la page. Noms
// accessibles ajoutés le 2026-11-30 (parcours à l'écran) : la page n'affiche pas d'étiquette visible, d'où aria-label.
import { Search, Filter } from 'lucide-react';
import { Card } from '../../../components/ui/Card';
import type { FiltreStatut, FiltreValidation } from './filtres';

interface BarreFiltresProps {
  recherche: string;
  setRecherche: (valeur: string) => void;
  statut: FiltreStatut;
  setStatut: (valeur: FiltreStatut) => void;
  validation: FiltreValidation;
  setValidation: (valeur: FiltreValidation) => void;
  financeur: string;
  setFinanceur: (valeur: string) => void;
  // Financeurs proposés et nombre de fiches de chacun (financeursPresents)
  financeurs: [string, number][];
}

export function BarreFiltres({
  recherche,
  setRecherche,
  statut,
  setStatut,
  validation,
  setValidation,
  financeur,
  setFinanceur,
  financeurs,
}: BarreFiltresProps) {
  return (
    <Card className="p-4 mb-6">
      <div className="flex flex-wrap items-center gap-4">
        {/* Search */}
        <div className="flex-1 min-w-[300px]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
            <input
              type="text"
              aria-label="Rechercher un appel par titre ou financeur"
              placeholder="Rechercher par titre ou financeur..."
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Status Filter */}
        <div className="flex items-center gap-2">
          <Filter className="h-5 w-5 text-gray-400" />
          <select
            aria-label="Filtrer par statut"
            value={statut}
            onChange={(e) => setStatut(e.target.value as FiltreStatut)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          >
            <option value="all">Tous les statuts</option>
            <option value="draft">Brouillons</option>
            <option value="published">Publiés</option>
            <option value="closed">Clôturés</option>
            <option value="archived">Archivés</option>
          </select>
          <select
            aria-label="Filtrer par validation"
            value={validation}
            onChange={(e) => setValidation(e.target.value as FiltreValidation)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          >
            <option value="all">Toute validation</option>
            <option value="proposee">Proposées, non relues</option>
            <option value="a_corriger">À corriger</option>
            <option value="validee">Validées</option>
            <option value="rejetee">Rejetées</option>
            <option value="aucun">Sans bloc validation (saisies à la main)</option>
          </select>
          <select
            aria-label="Filtrer par financeur"
            value={financeur}
            onChange={(e) => setFinanceur(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent max-w-xs"
          >
            <option value="all">Tous les financeurs ({financeurs.reduce((n, [, c]) => n + c, 0)})</option>
            {financeurs.map(([f, c]) => (
              <option key={f} value={f}>
                {f} ({c})
              </option>
            ))}
          </select>
        </div>
      </div>
    </Card>
  );
}
