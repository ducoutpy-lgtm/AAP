// Entrée du parcours d'intégration (changement parcours-integration, 2026-10-20) : un profil déjà complet va au
// tableau de bord ; sinon le parcours en trois écrans s'ouvre. Un compte sans document utilisateur (connexion
// Google) suit le même parcours et choisit son rôle à l'accueil.
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import ParcoursIntegrationPage from '../onboarding/ParcoursIntegrationPage';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { parcoursVientDeFinir } from '../../utils/finDuParcours';

export default function CompleteProfile() {
  const { userProfile, loading } = useAuth();
  const navigate = useNavigate();
  // Profil complet ou non à l'arrivée, noté une fois le compte chargé (relecture du changement diagnostic-public,
  // 2026-11-27). Pourquoi : à la fin du parcours, refreshUserProfile passe profileComplete à vrai avant que la
  // navigation vers la destination du parcours soit rendue (le routeur la place dans une transition React) ; rediriger
  // à ce moment remplaçait la recherche filtrée (après un diagnostic) ou le choix d'abonnement par le tableau de bord.
  // Seul un profil déjà complet à l'arrivée est donc renvoyé au tableau de bord ; sinon le parcours choisit la suite.
  // Un nouveau chargement du compte (connexion) vaut nouvelle arrivée : le parcours est alors démonté par l'attente.
  const completALArrivee = useRef<boolean | null>(null);

  useEffect(() => {
    if (loading) {
      completALArrivee.current = null;
      return;
    }
    if (completALArrivee.current !== null) return;
    completALArrivee.current = Boolean(userProfile?.profileComplete);
    // Monté de nouveau juste après la fin du parcours (tâche 6.2) : la destination du parcours l'emporte
    if (userProfile?.profileComplete && !parcoursVientDeFinir()) {
      const dashboardPath =
        userProfile.userType === 'admin'
          ? '/admin'
          : userProfile.userType === 'porteur'
            ? '/dashboard/porteur'
            : '/dashboard/financeur';
      navigate(dashboardPath, { replace: true });
    }
  }, [userProfile, loading, navigate]);

  if (loading) {
    return <LoadingSpinner fullScreen />;
  }

  const role = userProfile?.userType;
  return <ParcoursIntegrationPage roleInitial={role === 'porteur' || role === 'financeur' ? role : undefined} />;
}
