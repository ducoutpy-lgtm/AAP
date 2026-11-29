// Boutons d'action d'une fiche dans la page de contrôle des appels : voir, valider et publier, rejeter, modifier,
// qualifier, publier, clôturer, archiver, supprimer. Sortis de la page (point 15, tâche 4.2, 2026-11-29) sans
// changement d'affichage ; les conditions d'affichage sont dans moderation.ts, les actions dans useModeration.
import { useNavigate } from 'react-router-dom';
import { Eye, Archive, Trash2, CheckCircle, XCircle, Pencil, ShieldCheck, ShieldX, Tags } from 'lucide-react';
import type { AapAvecId } from '../../../types';
import { Button } from '../../../components/ui/Button';
import { peutRejeter, peutValider, publiable } from './moderation';

export interface ActionsFiche {
  validerEtPublier: (aapId: string) => void;
  rejeter: (aapId: string) => void;
  qualifier: (aap: AapAvecId) => void;
  publier: (aapId: string) => void;
  cloturer: (aapId: string) => void;
  archiver: (aapId: string) => void;
  supprimer: (aapId: string) => void;
}

export function ActionsModeration({ aap, actions }: { aap: AapAvecId; actions: ActionsFiche }) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" size="sm" onClick={() => navigate(`/aap/${aap.id}`)}>
        <Eye className="h-4 w-4 mr-2" />
        Voir
      </Button>

      {peutValider(aap) && (
        <Button variant="primary" size="sm" onClick={() => actions.validerEtPublier(aap.id)}>
          <ShieldCheck className="h-4 w-4 mr-2" />
          Valider et publier
        </Button>
      )}

      {peutRejeter(aap) && (
        <Button variant="secondary" size="sm" onClick={() => actions.rejeter(aap.id)}>
          <ShieldX className="h-4 w-4 mr-2" />
          Rejeter
        </Button>
      )}

      <Button variant="secondary" size="sm" onClick={() => navigate(`/aap/${aap.id}/edit`)}>
        <Pencil className="h-4 w-4 mr-2" />
        Modifier
      </Button>

      <Button variant="secondary" size="sm" onClick={() => actions.qualifier(aap)}>
        <Tags className="h-4 w-4 mr-2" />
        Qualifier
      </Button>

      {aap.status === 'draft' && publiable(aap) && (
        <Button variant="primary" size="sm" onClick={() => actions.publier(aap.id)}>
          <CheckCircle className="h-4 w-4 mr-2" />
          Publier
        </Button>
      )}

      {aap.status === 'published' && (
        <Button variant="secondary" size="sm" onClick={() => actions.cloturer(aap.id)}>
          <XCircle className="h-4 w-4 mr-2" />
          Clôturer
        </Button>
      )}

      {aap.status !== 'archived' && (
        <Button variant="secondary" size="sm" onClick={() => actions.archiver(aap.id)}>
          <Archive className="h-4 w-4 mr-2" />
          Archiver
        </Button>
      )}

      <Button variant="danger" size="sm" onClick={() => actions.supprimer(aap.id)}>
        <Trash2 className="h-4 w-4 mr-2" />
        Supprimer
      </Button>
    </div>
  );
}
