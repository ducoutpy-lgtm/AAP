import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { MessageErreur } from '../ui/MessageErreur';

interface ProtectedRouteProps {
  children: ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { currentUser, loading, erreurProfil, relireProfil } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (!currentUser) {
    // Redirection vers login avec sauvegarde de la destination
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Profil illisible (lecture en échec) : message et « Réessayer », et non le parcours d'intégration réservé au compte
  // sans document, vers lequel menaient les gardes et la page de connexion (point 7 de la note du 2026-11-29)
  if (erreurProfil) {
    return (
      <MessageErreur
        onReessayer={() => void relireProfil()}
        texte="Votre compte n'a pas pu être chargé. Vérifiez votre connexion, puis réessayez."
      />
    );
  }

  return <>{children}</>;
}
