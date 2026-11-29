// Fenêtre « Qualifier » de la page de contrôle des appels (jour 2 du plan MVP) : destinataires, type d'appel, date
// d'ouverture, objets financés. Sortie de la page (point 15, tâche 4.2, 2026-11-29) sans changement d'affichage ; l'état
// et l'enregistrement sont dans useQualification.
import { Modal } from '../../../components/ui/Modal';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { Button } from '../../../components/ui/Button';
import { RELECTEUR_HUMAIN } from '../../../utils/relecture';
import { LIBELLES_DESTINATAIRES, LIBELLES_OBJETS, LIBELLES_TYPES_APPEL } from '../../../utils/qualification';
import { basculerDans } from './selection';
import type { Qualification } from './useQualification';

export function FenetreQualification({ qualification: q }: { qualification: Qualification }) {
  return (
    <Modal
      isOpen={q.aQualifier !== null}
      onClose={q.fermer}
      title={q.aQualifier ? `Qualifier : ${q.aQualifier.title}` : ''}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={q.fermer} disabled={q.enregistrement}>
            Annuler
          </Button>
          <Button onClick={q.enregistrer} loading={q.enregistrement}>
            Enregistrer
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">À qui s'adresse l'appel</p>
          <div className="grid sm:grid-cols-2 gap-2">
            {Object.entries(LIBELLES_DESTINATAIRES).map(([id, libelle]) => (
              <label key={id} className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  checked={q.destinataires.includes(id)}
                  onChange={() => q.setDestinataires(basculerDans(q.destinataires, id))}
                  className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                />
                <span className="text-sm text-gray-700">{libelle}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <Select
            label="Type d'appel"
            value={q.typeAppel}
            onChange={(e) => q.setTypeAppel(e.target.value)}
            options={Object.entries(LIBELLES_TYPES_APPEL).map(([value, label]) => ({ value, label }))}
          />
          <Input
            label="Date d'ouverture"
            type="date"
            value={q.dateOuverture}
            onChange={(e) => q.setDateOuverture(e.target.value)}
          />
        </div>
        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">Ce que l'appel finance</p>
          <div className="grid sm:grid-cols-2 gap-2">
            {Object.entries(LIBELLES_OBJETS).map(([id, libelle]) => (
              <label key={id} className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  checked={q.objets.includes(id)}
                  onChange={() => q.setObjets(basculerDans(q.objets, id))}
                  className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                />
                <span className="text-sm text-gray-700">{libelle}</span>
              </label>
            ))}
          </div>
        </div>
        <p className="text-xs text-gray-500">Enregistré au nom de {RELECTEUR_HUMAIN} ; l'import ne l'écrasera plus.</p>
      </div>
    </Modal>
  );
}
