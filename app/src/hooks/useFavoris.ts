// Favoris du compte connecté pour la recherche et la fiche (plan niveau A, lot 3.7) : lus une fois, la bascule change
// l'écran aussitôt et revient en arrière si l'enregistrement échoue. Depuis la troisième passe (point 13, 2026-11-27),
// un échec de lecture ou d'enregistrement est aussi annoncé dans le bandeau commun : sans cela, le cœur revenait en
// arrière sans explication et seule la console du navigateur gardait la trace de l'erreur.
import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { basculerFavori, lireFavoris } from '../services/favorisService';
import { annoncer } from '../utils/annonces';

export function useFavoris() {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid;
  const [favoris, setFavoris] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!uid) return;
    let actif = true;
    lireFavoris(uid)
      .then((lus) => {
        if (actif) setFavoris(lus);
      })
      .catch((err) => {
        console.error('Favoris non lus :', err);
        // Même garde que pour l'état : une lecture abandonnée (page quittée, ou premier passage du mode strict de React)
        // n'ajoute pas de second bandeau
        if (actif) annoncer("Vos favoris n'ont pas pu être chargés : réessayez dans un instant.", 'erreur');
      });
    return () => {
      actif = false;
    };
  }, [uid]);

  const basculer = (aapId: string) => {
    if (!uid) return;
    const etait = favoris.has(aapId);
    const marquer = (favori: boolean) =>
      setFavoris((avant) => {
        const apres = new Set(avant);
        if (favori) apres.add(aapId);
        else apres.delete(aapId);
        return apres;
      });
    marquer(!etait);
    basculerFavori(uid, aapId, etait).catch((err) => {
      console.error('Favori non enregistré :', err);
      marquer(etait);
      annoncer("Le favori n'a pas pu être enregistré : réessayez dans un instant.", 'erreur');
    });
  };

  return { favoris, basculer };
}
