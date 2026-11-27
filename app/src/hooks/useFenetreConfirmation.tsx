// Confirmations et saisies dans la fenêtre de l'application (troisième passe du plan niveau A, point 12, 2026-11-27),
// à la place des fenêtres confirm et prompt du navigateur. Le contrat de ces fenêtres est gardé, pour que chaque page
// change le moins possible :
//   await confirmer('Question ?')  -> true sur « Confirmer », false sinon
//   await saisir('Question :')     -> texte saisi sur « Confirmer », null sinon
// Emploi : const { confirmer, saisir, fenetre } = useFenetreConfirmation(), puis {fenetre} dans le rendu de la page.
// Le crochet est séparé du composant (components/ui/FenetreConfirmation.tsx) : la règle react-refresh du lint veut des
// fichiers qui n'exportent que des composants.
import { useCallback, useRef, useState } from 'react';
import { DemandeFenetre, FenetreConfirmation } from '../components/ui/FenetreConfirmation';

export function useFenetreConfirmation() {
  const [demande, setDemande] = useState<DemandeFenetre | null>(null);
  const compteur = useRef(0);
  // Fonctions stables d'un rendu à l'autre : une page peut les citer dans ses dépendances sans relancer ses effets
  const confirmer = useCallback(
    (message: string) =>
      new Promise<boolean>((resoudre) =>
        setDemande({ id: ++compteur.current, type: 'confirmation', message, resoudre }),
      ),
    [],
  );
  const saisir = useCallback(
    (message: string) =>
      new Promise<string | null>((resoudre) =>
        setDemande({ id: ++compteur.current, type: 'saisie', message, resoudre }),
      ),
    [],
  );
  // Une clé par demande : une saisie qui suit une confirmation (rejet d'une sélection) ouvre une fenêtre neuve, champ
  // vide et focus replacé, même si React affiche les deux changements d'état en un seul rendu
  const fenetre = demande ? (
    <FenetreConfirmation key={demande.id} demande={demande} fermer={() => setDemande(null)} />
  ) : null;
  return { confirmer, saisir, fenetre };
}
