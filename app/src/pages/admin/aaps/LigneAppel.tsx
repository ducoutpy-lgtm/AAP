// Carte d'une fiche dans la page de contrôle des appels : case de sélection, titre et badges, relecture, financeur,
// qualification, chiffres (date limite, budget, vues, candidatures) et boutons d'action. Sortie de la page (point 15,
// tâche 4.2, 2026-11-29) sans changement d'affichage.
import { Eye, Calendar, Euro } from 'lucide-react';
import type { AapAvecId } from '../../../types';
import { Card } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { formatDateCloture } from '../../../utils/datesCloture';
import { LIBELLES_DESTINATAIRES, LIBELLES_TYPES_APPEL } from '../../../utils/qualification';
import { STATUT_LIBELLES, VALIDATION_LIBELLES } from './libelles';
import { ActionsModeration, type ActionsFiche } from './ActionsModeration';

interface LigneAppelProps {
  aap: AapAvecId;
  selectionnee: boolean;
  basculer: () => void;
  actions: ActionsFiche;
}

export function LigneAppel({ aap, selectionnee, basculer, actions }: LigneAppelProps) {
  // Statut absent ou hors des quatre valeurs (fiche écrite hors de l'application) : badge gris, la page reste affichée
  const statut = STATUT_LIBELLES[aap.status] ?? { libelle: 'Statut inconnu', variant: 'gray' };
  // Validation au statut inconnu, qualification sans liste de destinataires (écrites hors de l'application) : affichées
  // sans lever d'erreur, qui remplaçait toute la page (relecture approfondie du 2026-11-29)
  const validation = aap.validation
    ? (VALIDATION_LIBELLES[aap.validation.statut] ?? { libelle: 'Validation inconnue', variant: 'gray' })
    : null;
  const destinataires = aap.qualification?.destinataires ?? [];
  return (
    <Card className={`p-6 ${selectionnee ? 'ring-2 ring-primary-300' : ''}`}>
      <div className="flex items-start justify-between mb-4">
        <input
          type="checkbox"
          checked={selectionnee}
          onChange={basculer}
          aria-label={`Sélectionner ${aap.title}`}
          className="mt-1.5 mr-4 h-5 w-5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
        />
        <div className="flex-1">
          <div className="flex items-center gap-3 mb-2">
            <h3 className="text-xl font-semibold text-gray-900">{aap.title}</h3>
            <Badge variant={statut.variant}>{statut.libelle}</Badge>
            {validation && <Badge variant={validation.variant}>{validation.libelle}</Badge>}
          </div>
          {aap.validation && (aap.validation.par || aap.validation.commentaire) && (
            <p className="text-sm text-gray-500 mb-2">
              Relecture{aap.validation.par ? ` par ${aap.validation.par}` : ''}
              {aap.validation.date ? ` le ${aap.validation.date}` : ''}
              {aap.validation.commentaire ? ` : ${aap.validation.commentaire}` : ''}
            </p>
          )}
          {aap.financeurName && <p className="text-sm text-gray-600 mb-2">Financeur: {aap.financeurName}</p>}
          {aap.qualification && (
            <p className="text-sm text-gray-600 mb-2">
              Qualification ({aap.qualification.par}) :{' '}
              {LIBELLES_TYPES_APPEL[aap.qualification.typeAppel] ?? aap.qualification.typeAppel}
              {' · '}
              {destinataires.map((d) => LIBELLES_DESTINATAIRES[d] ?? d).join(', ') || 'destinataires non précisés'}
            </p>
          )}
          <p className="text-gray-600 line-clamp-2">{aap.description}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-4 border-t mb-4">
        <div>
          <p className="text-sm text-gray-600">Date limite</p>
          <div className="flex items-center gap-1">
            <Calendar className="h-4 w-4 text-gray-400" />
            {/* Date limite : jour du calendrier lu en UTC, sans la veille outre-mer (constat 4 de la relecture,
                2026-11-25) */}
            <p className="font-medium text-gray-900">
              {aap.deadline ? formatDateCloture(aap.deadline) : 'Non précisée'}
            </p>
          </div>
        </div>

        <div>
          <p className="text-sm text-gray-600">Budget</p>
          <div className="flex items-center gap-1">
            <Euro className="h-4 w-4 text-gray-400" />
            <p className="font-medium text-gray-900">
              {aap.budgetMax ? `Jusqu'à ${aap.budgetMax.toLocaleString('fr-FR')}€` : '-'}
            </p>
          </div>
        </div>

        <div>
          <p className="text-sm text-gray-600">Vues</p>
          <div className="flex items-center gap-1">
            <Eye className="h-4 w-4 text-gray-400" />
            <p className="font-medium text-gray-900">{aap.views || 0}</p>
          </div>
        </div>

        <div>
          <p className="text-sm text-gray-600">Candidatures</p>
          <p className="font-medium text-gray-900">{aap.applicationsCount || 0}</p>
        </div>
      </div>

      <ActionsModeration aap={aap} actions={actions} />
    </Card>
  );
}
