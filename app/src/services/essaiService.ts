// Fin de l'essai de 14 jours d'un compte (correction C2 de la relecture du diagnostic public, 2026-11-27, décision « Ce
// soir » de Monsieur DUCOUT).
//
// Pourquoi une trace : la règle de création du document users ne bornait pas la date de fin de l'essai (un compte
// écrivait la date qu'il voulait, ou aucune, et un essai sans date restait ouvert), et un compte pouvait effacer son
// document puis le recréer pour 14 jours de plus. La trace essais/{uid} garde la date du serveur au premier document du
// compte ; elle ne se modifie ni ne s'efface (firestore.rules), et la règle n'accepte un document users que si sa fin
// d'essai vaut cette date plus 14 jours. La date vient du serveur, pas de l'horloge du poste : un poste mal réglé ne
// fait ni refuser l'inscription ni allonger l'essai.
//
// La base est passée en paramètre (et non importée de config/firebase) pour que les tests des règles rejouent ce même
// code sur l'émulateur.
import { doc, getDoc, serverTimestamp, setDoc, Timestamp, type Firestore } from 'firebase/firestore';

export const JOURS_ESSAI = 14;

export async function finDeLEssai(db: Firestore, uid: string): Promise<Timestamp> {
  const trace = doc(db, 'essais', uid);
  let lue = await getDoc(trace);
  // Premier document du compte : la trace est créée, puis relue pour connaître la date posée par le serveur
  if (!lue.exists()) {
    await setDoc(trace, { debut: serverTimestamp() });
    lue = await getDoc(trace);
  }
  const debut = lue.get('debut') as Timestamp;
  return new Timestamp(debut.seconds + JOURS_ESSAI * 86_400, debut.nanoseconds);
}
