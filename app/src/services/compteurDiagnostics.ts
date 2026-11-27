// Compteur anonyme des diagnostics de l'accueil (changement diagnostic-public, décision D7, tâche 5.2, 2026-11-27).
// Pourquoi : mesurer la part des diagnostics sans résultat et les comptes créés après un diagnostic (section 10 du
// brief), sans outil de mesure d'audience ni cookie. Le document ne porte que les clés que la règle Firestore accepte
// (type, statut, région, nombre d'appels trouvés, date du serveur) : ni code postal, ni identifiant de compte.
// Comme le journal (journalService), un échec n'est jamais montré : le compteur ne doit pas gêner le diagnostic.
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../config/firebase';

export interface DiagnosticCompte {
  type: string;
  statut: string;
  region: string;
  trouves: number;
}

// Diagnostics déjà comptés dans l'onglet. sessionStorage plutôt qu'une variable du module : la marque survit au
// rechargement de la page (un même visiteur qui recharge n'est pas recompté) et disparaît avec l'onglet.
const CLE_SESSION = 'diagnosticsComptes';

export async function compterDiagnostic(d: DiagnosticCompte): Promise<void> {
  // Un diagnostic = les réponses qui changent le résultat ; deux codes postaux d'une même région donnent le même
  const signature = `${d.type}|${d.statut}|${d.region}`;
  try {
    const comptes: string[] = JSON.parse(sessionStorage.getItem(CLE_SESSION) ?? '[]');
    if (comptes.includes(signature)) return;
    // Marque posée avant l'écriture, de façon synchrone : le double montage du mode strict de React (développement)
    // et un double clic trouvent la marque et n'écrivent pas un second document
    sessionStorage.setItem(CLE_SESSION, JSON.stringify([...comptes, signature]));
  } catch {
    // Mémoire de session indisponible (navigation privée stricte) : rien n'empêcherait de recompter à chaque clic ;
    // un diagnostic non compté fausse moins les taux qu'un compte gonflé
    return;
  }
  try {
    await addDoc(collection(db, 'diagnostics'), {
      type: d.type,
      statut: d.statut,
      region: d.region,
      trouves: d.trouves,
      creeLe: serverTimestamp(),
    });
  } catch (err) {
    console.error('Diagnostic non compté :', err);
  }
}
