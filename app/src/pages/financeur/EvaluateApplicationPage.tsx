import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { lienSur } from '../../utils/liens';
import { doc, getDoc, updateDoc, Timestamp } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { Button, LienExterneBouton } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { MessageErreur } from '../../components/ui/MessageErreur';
import { ArrowLeft, Download, CheckCircle, XCircle, Clock, TrendingUp, FileText, HelpCircle } from 'lucide-react';
import { messageErreur, refusDesRegles } from '../../utils/erreurs';
import { annoncer } from '../../utils/annonces';
import { ouvrirConversation, peutEcrire } from '../../services/messagerieService';
import type { ApplicationStatus, CandidatureRecue } from '../../types';

// Pièce déposée dans le stockage du projet (relecture finale du 2026-12-01, securite 7) : seule une adresse de
// téléchargement Firebase du compartiment du projet, sous uploads/applications/<candidat>/ (chemin de
// ApplicationFormPage), porte le bouton « Télécharger ». Toute autre adresse, écrite dans la candidature par le kit
// Firebase, ouvrirait un site choisi par le candidat : elle est montrée comme non déposée. Candidat supprimé
// (« compte-supprime ») : son ancien identifiant n'est plus connu, tout dossier de uploads/applications/ est admis.
function pieceDeposee(url: string | undefined, porteurId: string): string | undefined {
  const sure = lienSur(url);
  const compartiment = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET;
  if (!sure || !compartiment) return undefined;
  let adresse: URL;
  try {
    adresse = new URL(sure);
  } catch {
    return undefined;
  }
  const prefixe = `/v0/b/${compartiment}/o/`;
  // Application sur les émulateurs (config/firebase.ts) : le stockage local rend http://localhost:9199/v0/b/...
  // (relecture du lot « application » du 2026-12-01, problème 2) ; mêmes contrôles de chemin
  const surEmulateurs = import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true';
  const origineAdmise =
    (adresse.protocol === 'https:' && adresse.hostname === 'firebasestorage.googleapis.com') ||
    (surEmulateurs && (adresse.origin === 'http://localhost:9199' || adresse.origin === 'http://127.0.0.1:9199'));
  if (!origineAdmise || !adresse.pathname.startsWith(prefixe)) return undefined;
  let chemin: string;
  try {
    chemin = decodeURIComponent(adresse.pathname.slice(prefixe.length));
  } catch {
    return undefined;
  }
  const dossier = porteurId === 'compte-supprime' ? 'uploads/applications/' : `uploads/applications/${porteurId}/`;
  return chemin.startsWith(dossier) && !chemin.includes('..') ? sure : undefined;
}

export default function EvaluateApplicationPage() {
  const { aapId, applicationId } = useParams<{ aapId: string; applicationId: string }>();
  const navigate = useNavigate();
  const [application, setApplication] = useState<CandidatureRecue | null>(null);
  const [loading, setLoading] = useState(true);
  // Lecture en échec (réseau coupé, quota épuisé) : message et « Réessayer », et non « Candidature non trouvée », comme
  // si la candidature n'existait pas (point 7 de la note du 2026-11-29)
  const [erreurChargement, setErreurChargement] = useState(false);
  const [saving, setSaving] = useState(false);
  const [financeurScore, setFinanceurScore] = useState<number>(0);
  const [financeurFeedback, setFinanceurFeedback] = useState('');
  const [error, setError] = useState('');

  // Lecture mémorisée par candidature : l'effet ci-dessous ne la relance qu'au changement d'adresse, jamais à chaque rendu
  const loadApplication = useCallback(async () => {
    if (!applicationId) return;

    setErreurChargement(false);
    try {
      const appDoc = await getDoc(doc(db, 'applications', applicationId));
      if (appDoc.exists()) {
        const appData = { id: appDoc.id, ...appDoc.data() } as CandidatureRecue;
        setApplication(appData);
        setFinanceurScore(appData.financeurScore || 0);
        setFinanceurFeedback(appData.financeurFeedback || '');
      }
    } catch (err) {
      console.error('Candidature non chargée :', err);
      // Refus des règles (candidature en brouillon, d'un autre financeur ou supprimée) : « Candidature non trouvée », pas
      // le message de panne (relecture du 2026-11-29, constat 4 : « Réessayer » recevait le même refus)
      if (refusDesRegles(err)) setApplication(null);
      else setErreurChargement(true);
    } finally {
      setLoading(false);
    }
  }, [applicationId]);

  useEffect(() => {
    if (applicationId) {
      loadApplication();
    }
  }, [applicationId, loadApplication]);

  const handleStatusChange = async (newStatus: ApplicationStatus) => {
    if (!application || !applicationId) return;

    setSaving(true);
    setError('');

    try {
      await updateDoc(doc(db, 'applications', applicationId), {
        status: newStatus,
        financeurScore,
        financeurFeedback,
        evaluatedAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      annoncer('Statut mis à jour avec succès');
      navigate(`/aap/${aapId}/candidatures`);
    } catch (err) {
      console.error('Statut non mis à jour :', err);
      setError(messageErreur(err, 'Erreur lors de la mise à jour'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!applicationId) return;

    setSaving(true);
    setError('');

    try {
      await updateDoc(doc(db, 'applications', applicationId), {
        financeurScore,
        financeurFeedback,
        updatedAt: Timestamp.now(),
      });

      annoncer('Évaluation sauvegardée');
    } catch (err) {
      console.error('Évaluation non sauvegardée :', err);
      setError(messageErreur(err, 'Erreur lors de la sauvegarde'));
    } finally {
      setSaving(false);
    }
  };

  const getScoreColor = (score: number): string => {
    if (score >= 80) return 'text-green-700';
    if (score >= 60) return 'text-yellow-700';
    return 'text-red-600';
  };

  const formatDate = (timestamp: Timestamp): string => {
    return timestamp.toDate().toLocaleDateString('fr-FR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Chargement de la candidature...</p>
        </div>
      </div>
    );
  }

  if (erreurChargement) {
    return (
      <MessageErreur
        onReessayer={() => {
          setLoading(true);
          loadApplication();
        }}
      />
    );
  }

  if (!application) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="p-8 text-center max-w-md">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Candidature non trouvée</h2>
          <Button onClick={() => navigate(`/aap/${aapId}/candidatures`)}>Retour aux candidatures</Button>
        </Card>
      </div>
    );
  }

  // Points d'attention : champ de la fonction serveur, mais écrit aussi par le kit Firebase du candidat ; une valeur qui
  // n'est pas une liste de textes faisait tomber la page (relecture du lot « règles et dates » du 2026-12-01, problème 2)
  const pointsAttention = Array.isArray(application.conformityFlags)
    ? application.conformityFlags.filter((flag): flag is string => typeof flag === 'string')
    : [];

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Back button */}
        <Button variant="ghost" onClick={() => navigate(`/aap/${aapId}/candidatures`)} className="mb-6">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Retour aux candidatures
        </Button>

        {/* Header */}
        <Card className="p-6 mb-6">
          <div className="flex items-start justify-between mb-4">
            <div className="flex-1">
              <h1 className="text-3xl font-bold text-gray-900 mb-2">{application.projectTitle}</h1>
              <p className="text-gray-600">AAP: {application.aapTitle}</p>
              {/* Question 50 (2026-11-26) : une conversation par candidature envoyée, avec le candidat */}
              {application.financeurId && peutEcrire(application) && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-3"
                  onClick={() =>
                    ouvrirConversation({
                      id: application.id,
                      porteurId: application.porteurId,
                      financeurId: application.financeurId,
                      projectTitle: application.projectTitle,
                      aapTitle: application.aapTitle,
                    })
                      .then((id) => navigate(`/messages?conversation=${id}`))
                      .catch((err) => {
                        console.error('Conversation non ouverte :', err);
                        annoncer("La conversation n'a pas pu être ouverte : réessayez dans un instant.", 'erreur');
                      })
                  }
                >
                  Écrire au candidat
                </Button>
              )}
            </div>
            <Badge variant="gray">Soumise le {formatDate(application.submittedAt)}</Badge>
          </div>

          {/* Scores */}
          {application.prequalificationScore !== undefined && (
            <div className="grid grid-cols-3 gap-4 pt-4 border-t">
              <div className="text-center">
                <p className="text-sm text-gray-600 mb-1">Score préqualification</p>
                <p className={`text-3xl font-bold ${getScoreColor(application.prequalificationScore)}`}>
                  {application.prequalificationScore}
                </p>
              </div>
              {application.completenessScore !== undefined && (
                <div className="text-center">
                  <p className="text-sm text-gray-600 mb-1">Complétude</p>
                  <p className="text-2xl font-semibold text-gray-900">{application.completenessScore}%</p>
                </div>
              )}
              <div className="text-center">
                <p className="text-sm text-gray-600 mb-1">Budget demandé</p>
                <p className="text-2xl font-semibold text-gray-900">
                  {application.budget.total.toLocaleString('fr-FR')}€
                </p>
              </div>
            </div>
          )}

          {/* Flags and suggestions */}
          {pointsAttention.length > 0 && (
            <div className="mt-4 p-4 bg-warning-50 border border-warning-200 rounded-lg">
              <p className="text-sm font-medium text-warning-900 mb-2">Points d'attention:</p>
              <ul className="list-disc list-inside text-sm text-warning-800 space-y-1">
                {pointsAttention.map((flag, index) => (
                  <li key={index}>{flag}</li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        {/* Project details */}
        <div className="space-y-6 mb-6">
          <Card className="p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Description du projet</h2>
            <p className="text-gray-700 whitespace-pre-wrap">{application.projectDescription}</p>
          </Card>

          <Card className="p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Objectifs</h2>
            <p className="text-gray-700 whitespace-pre-wrap">{application.objectives}</p>
          </Card>

          <Card className="p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Méthodologie</h2>
            <p className="text-gray-700 whitespace-pre-wrap">{application.methodology}</p>
          </Card>

          <Card className="p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Calendrier</h2>
            <p className="text-gray-700 whitespace-pre-wrap">{application.timeline}</p>
          </Card>

          <Card className="p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Budget</h2>
            <div className="mb-4">
              <p className="text-sm text-gray-600">Total:</p>
              <p className="text-2xl font-bold text-gray-900">{application.budget.total.toLocaleString('fr-FR')}€</p>
            </div>
            <div>
              <p className="text-sm text-gray-600 mb-2">Répartition:</p>
              <p className="text-gray-700 whitespace-pre-wrap">{application.budget.breakdown}</p>
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Équipe</h2>
            <p className="text-gray-700 whitespace-pre-wrap">{application.teamMembers}</p>
          </Card>

          {application.partnersInvolved && (
            <Card className="p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Partenaires</h2>
              <p className="text-gray-700 whitespace-pre-wrap">{application.partnersInvolved}</p>
            </Card>
          )}

          {application.expectedImpact && (
            <Card className="p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Impact attendu</h2>
              <p className="text-gray-700 whitespace-pre-wrap">{application.expectedImpact}</p>
            </Card>
          )}

          {/* Documents */}
          {application.documents && application.documents.length > 0 && (
            <Card className="p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Documents joints</h2>
              <div className="space-y-2">
                {application.documents.map((doc, index) => (
                  <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div className="flex items-center gap-3">
                      <FileText className="h-5 w-5 text-gray-400" />
                      <span className="text-gray-700">
                        {doc.name}
                        {/* Pièce non déposée (stockage fermé) : dite, sans bouton, comme sur le détail du candidat */}
                        {(doc.nonDeposee || !pieceDeposee(doc.url, application.porteurId)) && (
                          <span className="text-sm text-warning-700">
                            {' '}
                            (non déposée : le candidat doit vous l’adresser directement)
                          </span>
                        )}
                      </span>
                    </div>
                    {!doc.nonDeposee && pieceDeposee(doc.url, application.porteurId) && (
                      <LienExterneBouton
                        href={pieceDeposee(doc.url, application.porteurId)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        variant="ghost"
                        size="sm"
                        aria-label={`Télécharger ${doc.name}`}
                      >
                        <Download className="h-4 w-4" />
                      </LienExterneBouton>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        {/* Evaluation form */}
        <Card className="p-6 mb-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Votre évaluation</h2>

          {error && (
            <div role="alert" className="bg-error-50 border border-error-200 text-error-700 px-4 py-3 rounded-lg mb-4">
              {error}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="score-evaluation" className="block text-sm font-medium text-gray-700 mb-2">
                Score d'évaluation (0-100)
              </label>
              <input
                id="score-evaluation"
                type="number"
                min="0"
                max="100"
                value={financeurScore}
                onChange={(e) => setFinanceurScore(parseInt(e.target.value) || 0)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              />
            </div>

            <div>
              <label htmlFor="commentaires-evaluation" className="block text-sm font-medium text-gray-700 mb-2">
                Commentaires et feedback
              </label>
              <textarea
                id="commentaires-evaluation"
                value={financeurFeedback}
                onChange={(e) => setFinanceurFeedback(e.target.value)}
                rows={6}
                aria-describedby="commentaires-evaluation-aide"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                placeholder="Votre évaluation détaillée de la candidature..."
              />
              {/* Relecture finale du 2026-12-01 (interface 1, second tour) : les règles donnent au candidat la
                  candidature entière, ce champ compris, quel que soit le statut (export de ses données, kit Firebase) ;
                  aucune promesse de brouillon interne */}
              <p id="commentaires-evaluation-aide" className="mt-1 text-sm text-gray-600">
                Le candidat peut lire ce texte, notamment par l'export de ses données : n'y écrivez rien d'interne.
              </p>
            </div>

            <div className="flex gap-3">
              <Button variant="secondary" onClick={handleSaveDraft} disabled={saving} className="flex-1">
                Sauvegarder le brouillon
              </Button>
            </div>
          </div>
        </Card>

        {/* Status change actions */}
        <Card className="p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Décision</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <Button
              variant="secondary"
              onClick={() => handleStatusChange('under_review')}
              disabled={saving || application.status === 'under_review'}
              className="flex items-center justify-center gap-2"
            >
              <Clock className="h-4 w-4" />
              Mettre en examen
            </Button>
            <Button
              variant="secondary"
              onClick={() => handleStatusChange('shortlisted')}
              disabled={saving || application.status === 'shortlisted'}
              className="flex items-center justify-center gap-2"
            >
              <TrendingUp className="h-4 w-4" />
              Pré-sélectionner
            </Button>
            {/* Relecture finale du 2026-12-01 (interface 5) : « Complément demandé », promis au candidat et admis par
                les règles, n'était posé par aucune décision ; le commentaire dit ce qui manque */}
            <Button
              variant="secondary"
              onClick={() => handleStatusChange('pending_info')}
              disabled={saving || application.status === 'pending_info'}
              className="flex items-center justify-center gap-2"
            >
              <HelpCircle className="h-4 w-4" />
              Demander un complément
            </Button>
            <Button
              variant="primary"
              onClick={() => handleStatusChange('accepted')}
              disabled={saving || application.status === 'accepted'}
              className="flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700"
            >
              <CheckCircle className="h-4 w-4" />
              Accepter
            </Button>
            <Button
              variant="danger"
              onClick={() => handleStatusChange('rejected')}
              disabled={saving || application.status === 'rejected'}
              className="flex items-center justify-center gap-2"
            >
              <XCircle className="h-4 w-4" />
              Rejeter
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
