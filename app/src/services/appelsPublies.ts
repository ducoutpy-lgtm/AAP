// Fiches publiées et contrôlées, lues une fois pour toute la session du navigateur (troisième passe du plan niveau A,
// point 2 de la note du 2026-11-29, choix D10 de docs/A_VALIDER.md).
// Pourquoi : la recherche, le tableau de bord du candidat et les recommandations relisaient chacun toute la collection
// « aap » à chaque ouverture, soit plusieurs centaines de lectures facturées par page vue, sur un quota gratuit de
// 50 000 lectures par jour déjà épuisé une fois (2026-11-26). La liste ne change qu'une fois par semaine (veille du
// lundi) : une copie en mémoire du module, partagée par ces pages, suffit.
// Choix :
// - mémoire du module plutôt que sessionStorage : plusieurs centaines de fiches avec leur description dépasseraient
//   vite la place disponible, et la copie disparaît d'elle-même au rechargement de la page ;
// - durée de vie bornée (15 minutes) : une fiche publiée ou retirée par l'administrateur pendant la session finit par
//   paraître sans rechargement ;
// - la lecture en cours est partagée (promesse gardée) : deux pages ouvertes coup sur coup, ou le double montage du
//   mode strict de React, ne lancent qu'une lecture ;
// - une lecture en échec est oubliée aussitôt : « Réessayer » ou l'ouverture suivante relit au lieu de rendre l'erreur ;
// - copie vidée à la déconnexion (AuthContext).
// La liste rendue est partagée entre les pages : ne pas la modifier en place (trier une copie).
import { collection, getDocs, orderBy, query, where } from 'firebase/firestore';
import { db } from '../config/firebase';
import type { AapAvecId } from '../types';
import { visiblePubliquement } from '../utils/relecture';

export const DUREE_CACHE_MS = 15 * 60 * 1000;

let cache: { lecture: Promise<AapAvecId[]>; lancee: number } | null = null;

export function lireAppelsPublies(): Promise<AapAvecId[]> {
  const maintenant = Date.now();
  if (cache && maintenant - cache.lancee < DUREE_CACHE_MS) return cache.lecture;

  // Contrainte de validation exigée par la règle de lecture des listes (question 49, 2026-11-26)
  const lecture = getDocs(
    query(
      collection(db, 'aap'),
      where('status', '==', 'published'),
      where('validation.statut', '==', 'validee'),
      orderBy('publishedAt', 'desc'),
    ),
  ).then((snapshot) =>
    // Seules les fiches contrôlées (ou saisies à la main) sont visibles des candidats (administration-controle)
    (snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as AapAvecId[]).filter(visiblePubliquement),
  );
  const entree = { lecture, lancee: maintenant };
  cache = entree;
  // Échec oublié, sauf si une lecture plus récente a déjà pris la place (vidage puis relecture pendant l'attente)
  lecture.catch(() => {
    if (cache === entree) cache = null;
  });
  return lecture;
}

export function viderCacheAppels(): void {
  cache = null;
}
