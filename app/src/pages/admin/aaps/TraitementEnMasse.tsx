// Traitement en masse (2026-10-20) de la page de contrôle des appels : nombre de fiches cochées, tout cocher ou
// décocher, valider ou rejeter la sélection. Sorti de la page (point 15, tâche 4.2, 2026-11-29) sans changement
// d'affichage ; les actions sont celles de useModeration.
import { ShieldCheck, ShieldX } from 'lucide-react';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';

interface TraitementEnMasseProps {
  nbSelection: number;
  nbAffichees: number;
  traitement: boolean;
  toutSelectionner: () => void;
  toutDeselectionner: () => void;
  traiter: (verdict: 'validee' | 'rejetee') => void;
}

export function TraitementEnMasse({
  nbSelection,
  nbAffichees,
  traitement,
  toutSelectionner,
  toutDeselectionner,
  traiter,
}: TraitementEnMasseProps) {
  return (
    <Card className="p-4 mb-6">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-medium text-gray-900">
          {nbSelection} fiche{nbSelection > 1 ? 's' : ''} sélectionnée{nbSelection > 1 ? 's' : ''}
        </span>
        <Button variant="secondary" size="sm" onClick={toutSelectionner} disabled={nbAffichees === 0}>
          Tout sélectionner ({nbAffichees} affichées)
        </Button>
        <Button variant="secondary" size="sm" onClick={toutDeselectionner} disabled={nbSelection === 0}>
          Tout désélectionner
        </Button>
        <Button
          variant="primary"
          size="sm"
          onClick={() => traiter('validee')}
          disabled={nbSelection === 0}
          loading={traitement}
        >
          <ShieldCheck className="h-4 w-4 mr-2" />
          Valider et publier la sélection
        </Button>
        <Button
          variant="danger"
          size="sm"
          onClick={() => traiter('rejetee')}
          disabled={nbSelection === 0}
          loading={traitement}
        >
          <ShieldX className="h-4 w-4 mr-2" />
          Rejeter la sélection
        </Button>
      </div>
    </Card>
  );
}
