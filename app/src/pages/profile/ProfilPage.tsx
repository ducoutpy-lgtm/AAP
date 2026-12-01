// Page Mon profil (changement profil-et-edition-aap, 2026-10-20) : le compte (adresse, rôle, abonnement) puis le
// formulaire de profil pré-rempli, en mode édition. Un profil jamais complété renvoie vers /complete-profile.
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { MessageErreur } from '../../components/ui/MessageErreur';
import { Badge } from '../../components/ui/Badge';
import type { FinanceurProfile, PorteurProfile, UserType } from '../../types';
import { enDate } from '../../utils/dates';
import { ABONNEMENTS } from '../../utils/abonnements';
import CompletePorteurProfile from './CompletePorteurProfile';
import CompleteFinanceurProfile from './CompleteFinanceurProfile';
import { Button } from '../../components/ui/Button';
import { useFenetreConfirmation } from '../../hooks/useFenetreConfirmation';
import { EDITEUR } from '../legal/editeur';
import { exporterMesDonnees } from '../../services/exportService';
import { supprimerMonCompte } from '../../services/suppressionService';
import { connexionRecenteSelonServeur, MARGE_EFFACEMENTS_MS } from '../../utils/suppressionCompte';
import { TextesReutilisablesCarte } from '../../components/profil/TextesReutilisablesCarte';
import { PreferenceCourrielCarte } from '../../components/profil/PreferenceCourrielCarte';
import { nomFichierExport, SUR_DEMANDE_AU_DPO } from '../../utils/exportDonnees';

const ROLES: Record<UserType, string> = {
  porteur: 'Candidat (établissement)',
  financeur: 'Financeur',
  admin: 'Administrateur',
};

export default function ProfilPage() {
  const { currentUser, userProfile, loading } = useAuth();
  const [profil, setProfil] = useState<PorteurProfile | FinanceurProfile | null>(null);
  const [chargement, setChargement] = useState(true);
  // Lecture du profil de structure en échec (réseau coupé, quota épuisé) : message et « Réessayer », et non le renvoi
  // vers le parcours d'intégration, réservé au profil jamais rempli (point 7 de la note du 2026-11-29)
  const [erreurChargement, setErreurChargement] = useState(false);
  const [essai, setEssai] = useState(0);
  // Export RGPD (export-donnees-personnelles, 2026-11-16) : fichier JSON construit dans le navigateur
  const [exportEtat, setExportEtat] = useState<'' | 'en-cours' | 'echec'>('');
  // Suppression du compte (suppression-compte, question 25, 2026-11-19)
  const [suppression, setSuppression] = useState<'' | 'en-cours' | 'reconnexion' | 'suspendu' | 'echec'>('');
  // Confirmation dans la fenêtre de l'application (troisième passe du plan niveau A, point 12)
  const { confirmer, fenetre } = useFenetreConfirmation();
  const supprimerCompte = async () => {
    if (!currentUser || !userProfile) return;
    // Heures du serveur (jeton renouvelé), pas celle du poste (corrections-relecture 3.5) ; même marge que le service,
    // qui recontrôle après la confirmation (relecture du 2026-11-29, constat 6)
    let recente = false;
    try {
      recente = connexionRecenteSelonServeur(await currentUser.getIdTokenResult(true), MARGE_EFFACEMENTS_MS);
    } catch {
      setSuppression('echec');
      return;
    }
    if (!recente) {
      setSuppression('reconnexion');
      return;
    }
    // Financeur (relecture finale du 2026-12-01, interface 2) : la confirmation dit ce que deviennent ses appels et les
    // candidatures qu'il a reçues (services/suppressionService.ts, planDesAppels)
    const message =
      userProfile.userType === 'financeur'
        ? 'Supprimer définitivement votre compte ? Votre profil, vos recherches, vos favoris, vos notifications et vos ' +
          'messages envoyés seront effacés. Vos appels publiés seront clôturés : ils ne recevront plus de candidatures ' +
          'et resteront consultables, avec leurs coordonnées de contact, retirées sur demande au délégué à la ' +
          'protection des données. Vos brouillons et vos appels en attente de validation seront supprimés. Les ' +
          'candidatures déjà reçues resteront visibles de leurs candidats, avec leur dernier statut, sans plus être ' +
          'instruites. Cette action est irréversible.'
        : 'Supprimer définitivement votre compte ? Votre profil, vos recherches, vos favoris, vos notifications, vos ' +
          'messages envoyés et ' +
          'vos candidatures aux appels importés seront effacés ; les candidatures déjà reçues par un financeur resteront chez ' +
          'lui, sans votre identifiant ; les conversations liées garderont votre identifiant technique, sans vos ' +
          'messages, et le financeur ne pourra plus vous y écrire. Cette action est irréversible.';
    if (!(await confirmer(message))) return;
    setSuppression('en-cours');
    try {
      await supprimerMonCompte(currentUser, userProfile.userType);
      window.location.assign('/');
    } catch (err) {
      console.error('Compte non supprimé :', err);
      // Connexion devenue trop ancienne pendant la confirmation : le service l'a revérifiée avant toute écriture
      // (point 9 de la note du 2026-11-29), rien n'est effacé ; il suffit de se reconnecter. Financeur suspendu (second
      // tour, relecture du lot « application », problème 5) : les règles refusent d'écrire sur ses appels
      const code = (err as { code?: string })?.code;
      setSuppression(
        code === 'auth/requires-recent-login'
          ? 'reconnexion'
          : code === 'suppression-compte-suspendu'
            ? 'suspendu'
            : 'echec',
      );
    }
  };
  const telechargerMesDonnees = async () => {
    if (!currentUser || !userProfile) return;
    setExportEtat('en-cours');
    try {
      const donnees = await exporterMesDonnees(currentUser, userProfile.userType);
      const lien = document.createElement('a');
      lien.href = URL.createObjectURL(new Blob([JSON.stringify(donnees, null, 2)], { type: 'application/json' }));
      lien.download = nomFichierExport(new Date());
      lien.click();
      URL.revokeObjectURL(lien.href);
      setExportEtat('');
    } catch (err) {
      console.error('Données non exportées :', err);
      setExportEtat('echec');
    }
  };

  useEffect(() => {
    if (!currentUser || !userProfile || userProfile.userType === 'admin') {
      setChargement(false);
      return;
    }
    const collectionProfil = userProfile.userType === 'porteur' ? 'porteurProfiles' : 'financeurProfiles';
    setErreurChargement(false);
    getDoc(doc(db, collectionProfil, currentUser.uid))
      .then((snap) => setProfil(snap.exists() ? (snap.data() as PorteurProfile | FinanceurProfile) : null))
      .catch((err) => {
        console.error('Profil de structure non chargé :', err);
        setErreurChargement(true);
      })
      .finally(() => setChargement(false));
  }, [currentUser, userProfile, essai]);

  if (loading || chargement) return <LoadingSpinner fullScreen />;
  if (!currentUser || !userProfile) return <Navigate to="/login" replace />;
  // Attente remise au seul « Réessayer » : la lecture est aussi relancée quand le profil du compte est relu (nouvel
  // objet), et le formulaire ouvert ne doit pas être démonté pour autant
  if (erreurChargement) {
    return (
      <MessageErreur
        onReessayer={() => {
          setChargement(true);
          setEssai((n) => n + 1);
        }}
      />
    );
  }
  if (userProfile.userType !== 'admin' && (!userProfile.profileComplete || !profil)) {
    return <Navigate to="/complete-profile" replace />;
  }

  const abonnement = ABONNEMENTS[userProfile.subscriptionStatus] ?? ABONNEMENTS.trial;
  const finEssai = enDate(userProfile.trialEndsAt);

  return (
    <div>
      <div className="bg-white border-b">
        <div className="container mx-auto px-4 max-w-3xl py-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-3">Mon compte</h1>
          <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-2 text-sm">
            <div>
              <dt className="text-gray-500">Adresse e-mail</dt>
              <dd className="text-gray-900">{userProfile.email}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Rôle</dt>
              <dd className="text-gray-900">{ROLES[userProfile.userType]}</dd>
            </div>
            <div>
              <dt className="text-gray-500">Abonnement</dt>
              <dd>
                <Badge variant={abonnement.variant}>{abonnement.libelle}</Badge>
              </dd>
            </div>
            {finEssai && userProfile.subscriptionStatus === 'trial' && (
              <div>
                <dt className="text-gray-500">Fin de la période d'essai</dt>
                <dd className="text-gray-900">{finEssai.toLocaleDateString('fr-FR')}</dd>
              </div>
            )}
          </dl>
          <div className="mt-4 pt-4 border-t text-sm">
            <h2 className="font-semibold text-gray-900 mb-1">Mes données personnelles</h2>
            <p className="text-gray-600 mb-2">
              Fichier JSON de vos données : compte, profil, candidatures, recherches, favoris, notifications, messages.
              Sur demande au délégué à la protection des données ({EDITEUR.contact}) : {SUR_DEMANDE_AU_DPO.join(', ')}.
            </p>
            <Button variant="secondary" onClick={telechargerMesDonnees} disabled={exportEtat === 'en-cours'}>
              {exportEtat === 'en-cours' ? 'Préparation du fichier...' : 'Télécharger mes données'}
            </Button>
            {exportEtat === 'echec' && (
              <p role="alert" className="text-error-600 mt-2">
                Le fichier n'a pas pu être produit. Réessayez, ou écrivez au délégué à la protection des données.
              </p>
            )}
            <div className="mt-3">
              <Button variant="danger" onClick={supprimerCompte} disabled={suppression === 'en-cours'}>
                {suppression === 'en-cours' ? 'Suppression...' : 'Supprimer mon compte'}
              </Button>
              {suppression === 'reconnexion' && (
                <p role="alert" className="text-amber-700 mt-2">
                  Par sécurité, la suppression demande une connexion récente : déconnectez-vous, reconnectez-vous, puis
                  recommencez dans les quatre minutes.
                </p>
              )}
              {suppression === 'suspendu' && (
                <p role="alert" className="text-error-600 mt-2">
                  Compte suspendu : la suppression ne peut pas se faire depuis cette page. Écrivez au délégué à la
                  protection des données ({EDITEUR.contact}) pour demander l'effacement de vos données.
                </p>
              )}
              {suppression === 'echec' && (
                <p role="alert" className="text-error-600 mt-2">
                  La suppression n'a pas abouti. Reconnectez-vous et recommencez, ou écrivez au délégué à la protection
                  des données ({EDITEUR.contact}).
                </p>
              )}
            </div>
          </div>
          {userProfile.userType === 'porteur' && (
            <>
              <TextesReutilisablesCarte
                uid={currentUser.uid}
                initial={(profil as PorteurProfile | null)?.textesReutilisables}
              />
              <PreferenceCourrielCarte
                uid={currentUser.uid}
                actif={userProfile.notificationPreferences?.email !== false}
              />
            </>
          )}
        </div>
      </div>
      {userProfile.userType === 'porteur' && <CompletePorteurProfile profilExistant={profil as PorteurProfile} />}
      {userProfile.userType === 'financeur' && <CompleteFinanceurProfile profilExistant={profil as FinanceurProfile} />}
      {userProfile.userType === 'admin' && (
        <div className="container mx-auto px-4 max-w-3xl py-8 text-gray-600">
          Le compte administrateur n'a pas de profil de structure.
        </div>
      )}
      {fenetre}
    </div>
  );
}
