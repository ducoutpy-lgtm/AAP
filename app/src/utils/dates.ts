// Conversion d'une date Firestore (Timestamp) ou JavaScript en Date, ou null si absente. Ajouté le 2026-10-19
// (changement degel-application-complete) : les pages de statistiques lisaient createdAt.toDate() sans savoir si la
// valeur était un Timestamp ou une Date.
import { Timestamp } from 'firebase/firestore';

// Lecture tolérante (relecture critique finale du 2026-12-01, sécurité, constat 1) : une valeur sans toDate (texte ou
// nombre écrit par le kit Firebase avant que les règles ne typent les dates) est illisible et vaut null, comme une valeur
// absente ; toDate() sur un texte faisait échouer l'affichage de la page entière.
export function enDate(valeur: Timestamp | Date | null | undefined): Date | null {
  if (valeur instanceof Date) return valeur;
  const lisible = typeof (valeur as { toDate?: unknown } | null | undefined)?.toDate === 'function';
  return lisible ? (valeur as Timestamp).toDate() : null;
}
