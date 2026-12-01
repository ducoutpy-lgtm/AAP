// Suppression du compte (changement suppression-compte, question 25, 2026-11-19). Tout se fait dans le navigateur avec
// les droits du compte : les fonctions serveur ne sont pas déployées. Le compte de connexion est effacé en dernier.
import { deleteUser, type User } from 'firebase/auth';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import type { UserType } from '../types';
import { STATUTS_ENVOYES } from '../utils/candidat';
import { CLE_FICHES_CONSULTEES } from '../utils/recherche';
import {
  ANONYME,
  connexionRecenteSelonServeur,
  MARGE_EFFACEMENTS_MS,
  planDeSuppression,
} from '../utils/suppressionCompte';

async function supprimerLesSiens(chemin: string, uid: string) {
  const snap = await getDocs(query(collection(db, chemin), where('userId', '==', uid)));
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
}

// Appels d'un financeur qui supprime son compte (relecture finale du 2026-12-01, securite 3, donnees-rgpd 1, interface
// 2) : ils restaient publiés et ouverts aux candidatures, adressées à un compte qui n'existait plus. Brouillons et appels
// « Proposée » (jamais visibles du public) : supprimés ; appels publiés : clôturés, plus aucune candidature possible ;
// appels déjà clôturés ou archivés : laissés tels quels
export function planDesAppels(appels: { id: string; status: string; validation: string }[]): {
  cloturer: string[];
  supprimer: string[];
} {
  const supprimer = appels.filter((a) => a.status === 'draft' || a.validation === 'proposee').map((a) => a.id);
  const cloturer = appels.filter((a) => a.status === 'published' && !supprimer.includes(a.id)).map((a) => a.id);
  return { cloturer, supprimer };
}

export async function supprimerMonCompte(utilisateur: User, role: UserType): Promise<void> {
  const uid = utilisateur.uid;
  // Point 9 de la note du 2026-11-29 : connexion récente revérifiée ici, après la fenêtre de confirmation et avant la
  // première écriture. Vérifiée seulement avant cette fenêtre, elle pouvait expirer pendant que le compte hésitait :
  // les données étaient effacées, puis Firebase refusait d'effacer le compte de connexion (suppression partielle). Le
  // refus porte le code de Firebase, que la page traduit par « reconnectez-vous ». Le compte de connexion ne peut pas
  // être effacé en premier : sans lui, les règles refuseraient tous les effacements qui suivent.
  if (!connexionRecenteSelonServeur(await utilisateur.getIdTokenResult(true), MARGE_EFFACEMENTS_MS)) {
    throw Object.assign(new Error('Connexion trop ancienne pour supprimer le compte'), {
      code: 'auth/requires-recent-login',
    });
  }
  // Appels du financeur traités avant ses autres données : un refus arrête la suppression avant tout autre effacement.
  // Écritures en parallèle : sur une panne de réseau, certains appels peuvent déjà être clôturés ou supprimés (second
  // tour, relecture du lot « application », problème 5). Clôture : seuls status et updatedAt changent, transition que
  // les règles permettent à l'auteur
  if (role === 'financeur') {
    const appels = await getDocs(query(collection(db, 'aap'), where('financeurId', '==', uid)));
    const sort = planDesAppels(
      appels.docs.map((d) => ({
        id: d.id,
        status: String(d.data().status ?? ''),
        validation: String(d.data().validation?.statut ?? ''),
      })),
    );
    await Promise.all([
      ...sort.cloturer.map((id) => updateDoc(doc(db, 'aap', id), { status: 'closed', updatedAt: Timestamp.now() })),
      ...sort.supprimer.map((id) => deleteDoc(doc(db, 'aap', id))),
    ]).catch((err: unknown) => {
      // Refus des règles sur ses propres appels : seul un auteur suspendu le reçoit (choix D22), et alors aucune
      // écriture sur ses appels n'est acceptée. Code propre, que Mon profil traduit (suppression par le délégué)
      if ((err as { code?: unknown } | null)?.code !== 'permission-denied') throw err;
      throw Object.assign(new Error('Compte suspendu : suppression refusée'), { code: 'suppression-compte-suspendu' });
    });
    // Candidatures reçues (second tour, relecture du lot « application », problème 4) : elles gardaient son
    // identifiant, et le candidat écrivait encore à ce compte inexistant. « compte-supprime » le remplace, seul
    // changement que les règles lui permettent ; la page du candidat l'annonce. Candidatures envoyées seulement : le
    // financeur ne lit pas les brouillons, et Firestore refuse une requête que les règles ne prouvent pas
    const recues = await getDocs(
      query(collection(db, 'applications'), where('financeurId', '==', uid), where('status', 'in', STATUTS_ENVOYES)),
    );
    await Promise.all(recues.docs.map((d) => updateDoc(d.ref, { financeurId: ANONYME })));
  }
  const candidatures = await getDocs(query(collection(db, 'applications'), where('porteurId', '==', uid)));
  const plan = planDeSuppression(
    candidatures.docs.map((d) => ({
      id: d.id,
      financeurId: String(d.data().financeurId ?? ''),
      status: String(d.data().status ?? ''),
    })),
  );
  await Promise.all([
    ...plan.supprimer.map((id) => deleteDoc(doc(db, 'applications', id))),
    ...plan.anonymiser.map((id) => updateDoc(doc(db, 'applications', id), { porteurId: ANONYME })),
    supprimerLesSiens('savedSearches', uid),
    supprimerLesSiens('favoriteAap', uid),
    supprimerLesSiens('notifications', uid),
  ]);
  if (role !== 'admin') await deleteDoc(doc(db, role === 'porteur' ? 'porteurProfiles' : 'financeurProfiles', uid));
  // Marque de suppression du compte (second tour de la relecture critique finale du 2026-12-01, sécurité, constat 6) :
  // posée dans la même écriture que l'effacement du document users, que les règles n'acceptent pas sans elle. Elles
  // l'exigent aussi pour effacer les messages envoyés et les marques de vue, et refusent ensuite de recréer le document
  // users : un compte effaçait son document et ses messages, puis le recréait et gardait son compte
  const marqueEtEffacement = writeBatch(db);
  marqueEtEffacement.set(doc(db, 'comptesSupprimes', uid), { le: serverTimestamp() });
  marqueEtEffacement.delete(doc(db, 'users', uid));
  await marqueEtEffacement.commit();
  // Marques de vue (aap/{id}/vues/{uid}) : effacées avec le compte (décision « Effacer avec le compte » du
  // 2026-11-27, RGPD) ; les règles ne le permettent qu'une fois le document users effacé et la marque posée
  const marques = await getDocs(query(collectionGroup(db, 'vues'), where('uid', '==', uid)));
  await Promise.all(marques.docs.map((d) => deleteDoc(d.ref)));
  // Messagerie (question 54, « Effacer », 2026-11-27) : ses messages envoyés disparaissent, l'autre participant garde
  // les siens ; l'aperçu du dernier message de ses conversations est vidé (il pouvait reprendre son texte)
  const [envoyes, conversations] = await Promise.all([
    getDocs(query(collection(db, 'messages'), where('senderId', '==', uid))),
    getDocs(query(collection(db, 'conversations'), where('participants', 'array-contains', uid))),
  ]);
  await Promise.all([
    ...envoyes.docs.map((d) => deleteDoc(d.ref)),
    ...conversations.docs.map((d) => updateDoc(d.ref, { lastMessage: '' })),
  ]);
  await deleteUser(utilisateur);
  // Historique des fiches consultées, gardé par ce navigateur (relecture finale du 2026-12-01, donnees-rgpd 9) : sur un
  // poste partagé, l'utilisateur suivant le voyait. Stockage indisponible : rien à effacer
  try {
    localStorage.removeItem(CLE_FICHES_CONSULTEES);
  } catch {
    // mémoire du navigateur bloquée (navigation privée)
  }
}
