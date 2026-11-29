// Compteurs de la page de contrôle des appels : statuts de publication, puis statuts de validation (cliquables pour
// filtrer). Sortis de la page (point 15, tâche 4.2, 2026-11-29) sans changement d'affichage.
import type { AapAvecId, ValidationStatut } from '../../../types';
import { Card } from '../../../components/ui/Card';
import { compterStatut, compterValidation, type FiltreValidation } from './filtres';
import { VALIDATION_LIBELLES } from './libelles';

export function CompteursStatut({ aaps }: { aaps: AapAvecId[] }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
      <Card className="p-4">
        <p className="text-sm text-gray-600 mb-1">Total</p>
        <p className="text-2xl font-bold text-gray-900">{aaps.length}</p>
      </Card>
      <Card className="p-4">
        <p className="text-sm text-gray-600 mb-1">Brouillons</p>
        <p className="text-2xl font-bold text-gray-600">{compterStatut(aaps, 'draft')}</p>
      </Card>
      <Card className="p-4">
        <p className="text-sm text-gray-600 mb-1">Publiés</p>
        <p className="text-2xl font-bold text-green-600">{compterStatut(aaps, 'published')}</p>
      </Card>
      <Card className="p-4">
        <p className="text-sm text-gray-600 mb-1">Clôturés</p>
        <p className="text-2xl font-bold text-yellow-600">{compterStatut(aaps, 'closed')}</p>
      </Card>
    </div>
  );
}

interface CompteursValidationProps {
  aaps: AapAvecId[];
  filtre: FiltreValidation;
  choisir: (filtre: FiltreValidation) => void;
}

// Suivi de la validation (instruction 12) : un compteur par statut, cliquable pour filtrer (second clic : tous)
export function CompteursValidation({ aaps, filtre, choisir }: CompteursValidationProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
      {(Object.keys(VALIDATION_LIBELLES) as ValidationStatut[]).map((statut) => (
        <button
          key={statut}
          type="button"
          onClick={() => choisir(filtre === statut ? 'all' : statut)}
          className={`text-left rounded-lg border p-4 bg-white ${filtre === statut ? 'border-primary-500 ring-2 ring-primary-200' : 'border-gray-200'}`}
        >
          <p className="text-sm text-gray-600 mb-1">Validation : {VALIDATION_LIBELLES[statut].libelle}</p>
          <p className="text-2xl font-bold text-gray-900">{compterValidation(aaps, statut)}</p>
        </button>
      ))}
    </div>
  );
}
