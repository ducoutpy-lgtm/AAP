// Fenêtre de confirmation et de saisie de l'application (troisième passe du plan niveau A, point 12, 2026-11-27).
// Pourquoi : les pages appelaient les fenêtres confirm et prompt du navigateur, hors de la charte de l'application,
// avec des boutons dont la langue dépend du navigateur et qui figent toute la page. Celle-ci reprend la fenêtre modale
// de l'application (rôle dialog, focus piégé puis rendu à l'élément d'origine, Échap). Les pages ne l'affichent pas
// directement : elles passent par le crochet useFenetreConfirmation (src/hooks), qui garde le contrat des fenêtres du
// navigateur (true / false pour une confirmation, texte / null pour une saisie).
// « Annuler », Échap, la croix « Fermer » et un clic à côté valent refus : l'appelant n'écrit rien, comme avant.
import { FormEvent, useEffect, useId, useRef, useState } from 'react';
import { Modal } from './Modal';
import { Button } from './Button';
import { Input } from './Input';

export type DemandeFenetre =
  | { id: number; type: 'confirmation'; message: string; resoudre: (reponse: boolean) => void }
  | { id: number; type: 'saisie'; message: string; resoudre: (reponse: string | null) => void };

export function FenetreConfirmation({ demande, fermer }: { demande: DemandeFenetre; fermer: () => void }) {
  const [texte, setTexte] = useState('');
  const idQuestion = useId();
  const formulaire = useRef<HTMLFormElement>(null);

  // Focus de départ des fenêtres du navigateur : le champ d'une saisie, « Confirmer » sinon (Entrée confirme). Cet
  // effet passe après celui de la fenêtre modale (enfant), qui place d'abord le focus sur la croix « Fermer ».
  useEffect(() => {
    formulaire.current
      ?.querySelector<HTMLElement>(demande.type === 'saisie' ? 'input' : 'button[type="submit"]')
      ?.focus();
  }, [demande.type]);

  const repondre = (accepte: boolean) => {
    fermer();
    if (demande.type === 'confirmation') demande.resoudre(accepte);
    else demande.resoudre(accepte ? texte : null);
  };
  const valider = (e: FormEvent) => {
    e.preventDefault();
    repondre(true);
  };

  return (
    <Modal
      isOpen
      onClose={() => repondre(false)}
      title="Confirmation"
      size="sm"
      descriptionId={demande.type === 'confirmation' ? idQuestion : undefined}
    >
      <form ref={formulaire} onSubmit={valider}>
        {demande.type === 'confirmation' ? (
          <p id={idQuestion} className="text-gray-700">
            {demande.message}
          </p>
        ) : (
          <Input label={demande.message} value={texte} onChange={(e) => setTexte(e.target.value)} />
        )}
        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={() => repondre(false)}>
            Annuler
          </Button>
          <Button type="submit">Confirmer</Button>
        </div>
      </form>
    </Modal>
  );
}
