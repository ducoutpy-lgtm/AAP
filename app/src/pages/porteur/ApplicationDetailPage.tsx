// Détail d'une candidature pour le candidat (changement parcours-candidat-jour-1, 2026-10-20) : la liste renvoyait
// vers une page inexistante. Page mince : lecture du document, vérification du propriétaire, affichage.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { lienSur } from '../../utils/liens';
import { doc, getDoc, Timestamp } from 'firebase/firestore';
import { ExternalLink, FileText } from 'lucide-react';
import { db } from '../../config/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { MessageErreur } from '../../components/ui/MessageErreur';
import type { Application, ApplicationStatus } from '../../types';
import { enDate } from '../../utils/dates';
import { LIBELLES_STATUT_CANDIDATURE, retourVisibleDuCandidat } from '../../utils/candidat';
import { euros } from '../../utils/recherche';
import { annoncer } from '../../utils/annonces';
import { refusDesRegles } from '../../utils/erreurs';
import { ouvrirConversation, peutEcrire } from '../../services/messagerieService';

const VARIANT: Record<ApplicationStatus, 'primary' | 'success' | 'warning' | 'error' | 'gray'> = {
  draft: 'gray',
  submitted: 'primary',
  under_review: 'warning',
  pending_info: 'warning',
  shortlisted: 'warning',
  accepted: 'success',
  rejected: 'error',
};

// Type partagé (champs d'avril, pièces, suivi externe : point 14, tâche 4.1), sauf le budget, lu sans rien supposer :
// l'application écrit la répartition en texte, le semis des émulateurs en liste vide.
type Dossier = Omit<Application, 'budget'> & {
  budget?: { total?: number; breakdown?: string | unknown[] };
};

const dateFr = (v: Timestamp | Date | null | undefined) =>
  enDate(v)?.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) ?? '';

export default function ApplicationDetailPage() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [dossier, setDossier] = useState<Dossier | null>(null);
  const [chargement, setChargement] = useState(true);
  // Lecture en échec (réseau coupé, quota épuisé) : message et « Réessayer », et non « Candidature introuvable », comme
  // si la candidature n'existait pas (point 7 de la note du 2026-11-29)
  const [erreurChargement, setErreurChargement] = useState(false);
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    if (!applicationId) return;
    setChargement(true);
    setErreurChargement(false);
    getDoc(doc(db, 'applications', applicationId))
      .then((snap) => setDossier(snap.exists() ? (snap.data() as Dossier) : null))
      .catch((err) => {
        console.error('Candidature non chargée :', err);
        // Refus des règles (candidature d'un autre compte ou supprimée) : « Candidature introuvable », pas le message de
        // panne (relecture du 2026-11-29, constat 4 : « Réessayer » recevait le même refus)
        if (refusDesRegles(err)) setDossier(null);
        else setErreurChargement(true);
      })
      .finally(() => setChargement(false));
  }, [applicationId, essai]);

  if (chargement) return <LoadingSpinner fullScreen />;
  if (erreurChargement) return <MessageErreur onReessayer={() => setEssai((n) => n + 1)} />;

  if (!dossier || !currentUser || dossier.porteurId !== currentUser.uid) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Candidature introuvable</h1>
          <Link to="/mes-candidatures" className="text-primary-600 hover:underline">
            Retour à mes candidatures
          </Link>
        </div>
      </div>
    );
  }

  const statut = dossier.status;
  const financeurSupprime = dossier.financeurId === 'compte-supprime';
  const sections: [string, string | undefined][] = [
    ['Description du projet', dossier.projectDescription],
    ['Objectifs', dossier.objectives],
    ['Méthodologie', dossier.methodology],
    ['Calendrier', dossier.timeline],
    ['Impact attendu', dossier.expectedImpact],
    ['Équipe', dossier.teamMembers],
    ['Partenaires', dossier.partnersInvolved],
    ['Risques', dossier.riskManagement],
    ['Pérennité', dossier.sustainabilityPlan],
  ];

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <Card className="p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <Badge variant={VARIANT[statut] ?? 'gray'}>{LIBELLES_STATUT_CANDIDATURE[statut] ?? statut}</Badge>
              <h1 className="text-3xl font-bold text-gray-900 mt-3">{dossier.projectTitle}</h1>
              <p className="text-gray-600 mt-1">
                Pour l'appel{' '}
                <Link to={`/aap/${dossier.aapId}`} className="text-primary-600 hover:underline">
                  {dossier.aapTitle ?? 'voir la fiche'}
                </Link>
              </p>
            </div>
            <div className="text-sm text-gray-600 text-right">
              {dossier.submittedAt && <p>Envoyée le {dateFr(dossier.submittedAt)}</p>}
              {/* Montant nul ou inconnu (suivi hors de l'application) : pas de ligne « Budget demandé : 0 € » */}
              {!!dossier.budget?.total && (
                <p className="mt-1">
                  Budget demandé : <span className="font-semibold text-gray-900">{euros(dossier.budget.total)}</span>
                </p>
              )}
            </div>
          </div>

          {/* Corrections-relecture 3.1 (2026-11-20) : une candidature suivie hors de l'application n'a été transmise à
              personne par elle, et son statut ne bougera que si le candidat le change */}
          {dossier.externe && (
            <p className="mt-6 text-sm text-gray-600 bg-gray-50 border border-gray-200 rounded-lg p-3">
              Candidature déposée sur le site du financeur : l'application ne l'a transmise à personne. Elle vous sert à
              suivre vos démarches ; la réponse arrivera par le financeur.
            </p>
          )}
          {/* Second tour, relecture du lot « application » (problème 4) : financeur supprimé, ses candidatures reçues
              portent « compte-supprime » (services/suppressionService.ts) ; plus de « dossier reçu » ni de messagerie */}
          {financeurSupprime && (
            <p className="mt-6 text-sm text-gray-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
              Le financeur a supprimé son compte : votre dossier ne sera plus instruit sur la plateforme et vous ne
              pouvez plus lui écrire ici. Pour la suite, adressez-vous directement à l'organisme qui a publié l'appel.
            </p>
          )}
          {statut === 'submitted' && !dossier.externe && !financeurSupprime && (
            <p className="mt-6 text-sm text-gray-600 bg-primary-50 border border-primary-200 rounded-lg p-3">
              Le financeur a reçu votre dossier. Le statut passera à « En cours d'examen » quand il l'ouvrira, puis à «
              Acceptée », « Refusée » ou « Complément demandé » ; suivez-le sur cette page ou dans Mes candidatures.
            </p>
          )}
          {/* Question 50 (2026-11-26) : une conversation par candidature envoyée, avec le financeur de l'appel */}
          {applicationId && peutEcrire(dossier) && (
            <div className="mt-6">
              <Button
                variant="secondary"
                onClick={() =>
                  ouvrirConversation({
                    id: applicationId,
                    porteurId: dossier.porteurId,
                    financeurId: dossier.financeurId,
                    projectTitle: dossier.projectTitle,
                    aapTitle: dossier.aapTitle,
                  })
                    .then((id) => navigate(`/messages?conversation=${id}`))
                    .catch((err) => {
                      console.error('Conversation non ouverte :', err);
                      annoncer("La conversation n'a pas pu être ouverte : réessayez dans un instant.", 'erreur');
                    })
                }
              >
                Écrire au financeur
              </Button>
            </div>
          )}
          {/* Relecture finale du 2026-12-01 (interface 1) : le retour n'est montré qu'après une décision du financeur ;
              un commentaire gardé par « Sauvegarder le brouillon », candidature encore envoyée, reste interne. Second tour :
              « Mettre en examen » ou « Présélectionner » ne publient pas non plus ces notes (retourVisibleDuCandidat) */}
          {retourVisibleDuCandidat(statut) &&
            (dossier.financeurFeedback || dossier.financeurComments || dossier.financeurNotes) && (
              <div className="mt-6 bg-gray-50 border border-gray-200 rounded-lg p-4">
                <p className="font-medium text-gray-900 mb-1">Retour du financeur</p>
                <p className="text-gray-700 whitespace-pre-wrap">
                  {dossier.financeurFeedback || dossier.financeurComments || dossier.financeurNotes}
                </p>
              </div>
            )}
        </Card>

        {dossier.statusHistory && dossier.statusHistory.length > 0 && (
          <Card className="p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Historique</h2>
            <ul className="space-y-2 text-sm text-gray-700">
              {dossier.statusHistory.map((h, i) => (
                <li key={i}>
                  {dateFr(h.changedAt)} : {LIBELLES_STATUT_CANDIDATURE[h.status] ?? h.status}
                  {h.comment ? ` (${h.comment})` : ''}
                </li>
              ))}
            </ul>
          </Card>
        )}

        {sections
          .filter(([, v]) => v)
          .map(([titre, valeur]) => (
            <Card key={titre} className="p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-2">{titre}</h2>
              <p className="text-gray-700 whitespace-pre-wrap">{valeur}</p>
            </Card>
          ))}

        {dossier.budget?.breakdown && typeof dossier.budget.breakdown === 'string' && (
          <Card className="p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-2">Répartition du budget</h2>
            <p className="text-gray-700 whitespace-pre-wrap">{dossier.budget.breakdown}</p>
          </Card>
        )}

        <Card className="p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary-600" />
            Pièces jointes
          </h2>
          {dossier.documents && dossier.documents.length > 0 ? (
            <ul className="space-y-2">
              {dossier.documents.map((d, i) => (
                <li key={i}>
                  {/* Pièce non déposée (stockage fermé) : sans lien, le lien vide rouvrait la page */}
                  {d.nonDeposee || !d.url ? (
                    <span className="text-gray-700">
                      {d.name}{' '}
                      <span className="text-sm text-warning-700">
                        (non déposée : à adresser directement au financeur)
                      </span>
                    </span>
                  ) : (
                    <a
                      href={lienSur(d.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary-600 hover:underline inline-flex items-center gap-1"
                    >
                      <ExternalLink className="h-4 w-4" />
                      {d.name}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-gray-500 italic">Aucune pièce jointe</p>
          )}
        </Card>
      </div>
    </div>
  );
}
