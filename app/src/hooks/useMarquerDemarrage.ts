// Marque une action de la liste de démarrage comme faite dès qu'une page est ouverte par un compte connecté
// (changement liste-demarrage, 2026-10-20). Rien n'est écrit pour un visiteur sans compte ni pour une action déjà
// cochée. Pourquoi un hook : une seule ligne dans chaque page concernée.
import { useEffect, useRef } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../contexts/AuthContext';
import type { ActionDemarrage } from '../components/demarrage/demarrage';

export function useMarquerDemarrage(cle: ActionDemarrage) {
  const { currentUser, userProfile, refreshUserProfile } = useAuth();
  // Valeurs simples plutôt que les objets : l'identité du profil change à chaque relecture (refreshUserProfile, appelée
  // ici même), l'effet ne doit courir qu'au changement de compte, de profil chargé ou d'action
  const uid = currentUser?.uid;
  const profilCharge = !!userProfile;
  const dejaFaite = userProfile?.demarrage?.[cle] === true;
  // refreshUserProfile est redéfinie à chaque rendu par le contexte de connexion : la lister dans l'effet relancerait
  // l'écriture à chaque rendu ; sa dernière version est gardée dans une référence, lue une fois l'écriture faite
  const rafraichirProfil = useRef(refreshUserProfile);
  useEffect(() => {
    rafraichirProfil.current = refreshUserProfile;
  });

  useEffect(() => {
    if (!uid || !profilCharge || dejaFaite) return;
    setDoc(doc(db, 'users', uid), { demarrage: { [cle]: true } }, { merge: true })
      .then(() => rafraichirProfil.current())
      .catch((err) => console.error('Liste de démarrage non mise à jour :', err));
  }, [uid, profilCharge, cle, dejaFaite]);
}
