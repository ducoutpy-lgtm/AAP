import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useLocation, useParams, useNavigate } from 'react-router-dom';
import { lienSur } from '../../utils/liens';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, where } from 'firebase/firestore';
import { ref, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../../config/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { AAP } from '../../types';
import { mentionRelecture, dateExtraction } from '../../utils/relecture';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { MessageErreur } from '../../components/ui/MessageErreur';
import { getDaysUntilDeadline, isClosed } from '../../utils/deadline';
import { formatDateCloture } from '../../utils/datesCloture';
import { useMarquerDemarrage } from '../../hooks/useMarquerDemarrage';
import { memoriserFicheConsultee } from '../../utils/recherche';
import { journaliser } from '../../services/journalService';
import { aapService } from '../../services/aapService';
import { useFavoris } from '../../hooks/useFavoris';
import {
  aQuiSAdresse,
  candidatureOuverte,
  candidatureSurSiteOfficiel,
  ficheConsultable,
  libelleMontant,
  LIBELLES_THEMATIQUES_FICHE,
  suiviCandidatureExterne,
} from '../../utils/candidat';
import { libelleObjet, libelleTypeAppel } from '../../utils/qualification';
import { formatDateFr } from '../../utils/relecture';
import { libelleTerritoire } from '../../utils/territoires';
import { enDate } from '../../utils/dates';
import { refusDesRegles } from '../../utils/erreurs';
import {
  Calendar,
  Building,
  MapPin,
  Euro,
  FileText,
  ExternalLink,
  Heart,
  ArrowLeft,
  Users,
  CheckCircle,
} from 'lucide-react';

// Ordre de préférence pour ouvrir une pièce jointe (spec consultation-aap-scrapes) :
// copie Storage, sinon copie locale (seulement quand l'application tourne sur le PC, dossier
// app/public/documents -> scraping/downloads), sinon fichier d'origine chez le financeur, par lienSur (relecture du
// 2026-11-25, constat 46 : une adresse « javascript: » collectée devenait un lien).
const lienPieceJointe = (
  fichier: { url: string; fichierLocal?: string },
  urlStorage: string | undefined,
): string | undefined => {
  if (urlStorage) return urlStorage;
  if (import.meta.env.DEV && fichier.fichierLocal) return `/documents/${fichier.fichierLocal}`;
  return lienSur(fichier.url);
};

export default function AapDetailPage() {
  const { aapId } = useParams<{ aapId: string }>();
  const navigate = useNavigate();
  // Retour à la recherche telle qu'elle était, filtres compris, quand la fiche a été ouverte depuis elle
  // (corrections-relecture 3.2, 2026-11-20) ; sinon la recherche sans filtre
  const etatArrivee = useLocation().state as { retour?: string } | null;
  const retourRecherche = etatArrivee?.retour?.startsWith('/aap/search') ? etatArrivee.retour : '/aap/search';
  const { currentUser, userProfile } = useAuth();
  useMarquerDemarrage('fiche');
  const [aap, setAap] = useState<AAP | null>(null);
  // Consultation publique (spec consultation-aap-scrapes) : la fiche se lit sans compte ; les actions
  // qui engagent (candidater, favori) renvoient le visiteur vers la connexion, puis le ramènent ici.
  const versConnexion = () => navigate('/login', { state: { from: { pathname: `/aap/${aapId}` } } });
  const [loading, setLoading] = useState(true);
  // Lecture en échec (réseau coupé, quota épuisé) : message et « Réessayer », et non « AAP non trouvé », comme si
  // l'appel n'existait pas (point 7 de la note du 2026-11-29)
  const [erreurChargement, setErreurChargement] = useState(false);
  // Adresses de téléchargement des pièces jointes hébergées dans Storage, par index dans fichiersJoints.
  // Les sites des ARS refusent l'accès direct à leurs fichiers : on sert notre copie quand elle existe.
  const [pieceUrls, setPieceUrls] = useState<Record<number, string>>({});
  // Fiche déjà comptée : React rejoue l'effet de chargement en mode strict, une ouverture ne vaut qu'une vue
  const vueComptee = useRef<string | null>(null);
  // Favori (plan niveau A, lot 3.7) : le cœur ne faisait rien
  const { favoris, basculer } = useFavoris();
  const estFavori = !!aapId && favoris.has(aapId);
  // Suivi d'une candidature déposée sur le site officiel (point 10 de la note du 2026-11-29) : écriture en cours, accès
  // fermé (essai fini, compte suspendu) ou écriture en échec
  const [suivi, setSuivi] = useState<'' | 'en-cours' | 'acces-ferme' | 'echec'>('');

  useEffect(() => {
    const fichiers = aap?.scrapeMetadata?.fichiersJoints ?? [];
    fichiers.forEach((fichier, index) => {
      if (!fichier.storagePath) return;
      getDownloadURL(ref(storage, fichier.storagePath))
        .then((url) => setPieceUrls((prev) => ({ ...prev, [index]: url })))
        .catch((err) => console.error('Pièce jointe indisponible dans Storage:', fichier.storagePath, err));
    });
  }, [aap]);

  // Identifiant et type du compte lus par le chargement plutôt que les objets : l'identité du profil change à chaque
  // relecture (useMarquerDemarrage ci-dessus en déclenche une à la première ouverture), la fiche serait relue et
  // l'ouverture journalisée deux fois. Lecture mémorisée (useCallback) : l'effet qui suit ne la relance qu'au changement
  // d'appel ou de compte, jamais à chaque rendu
  const uid = currentUser?.uid;
  const typeCompte = userProfile?.userType;
  const loadAap = useCallback(async () => {
    if (!aapId) return;

    setErreurChargement(false);
    try {
      const aapDoc = await getDoc(doc(db, 'aap', aapId));
      if (aapDoc.exists()) {
        setAap({ ...aapDoc.data() } as AAP);
        const lue = aapDoc.data() as AAP;
        // Fiche que la page refuse d'afficher (« AAP non trouvé ») : ni journal ni vue (relecture du 2026-11-25,
        // constats 2 et 43 : l'ouverture d'un appel publié mais « Proposée » gonflait le compteur du financeur)
        const consultable = ficheConsultable(lue, typeCompte, uid);
        // Journal des actions (suivi-testeurs) : fiche ouverte par un compte connecté
        if (uid && typeCompte && consultable) journaliser(uid, typeCompte, 'fiche', aapId, lue.title);
        // Compteur de vues (décision 35 du 2026-11-24) : appel publié ouvert par un autre compte que son auteur ou
        // l'administrateur ; un échec n'empêche pas la lecture de la fiche
        if (
          consultable &&
          uid &&
          typeCompte &&
          typeCompte !== 'admin' &&
          lue.financeurId !== uid &&
          lue.status === 'published' &&
          vueComptee.current !== aapId
        ) {
          vueComptee.current = aapId;
          // Question 52 : une fiche déjà vue par ce compte est refusée par les règles (marque déjà écrite) ; ce refus
          // attendu n'est pas une erreur, toute autre reste signalée
          aapService
            .incrementViews(aapId, uid)
            .catch((err) => err?.code !== 'permission-denied' && console.warn('Vue non comptée :', err));
        }
      }
    } catch (err) {
      console.error('Appel non chargé :', err);
      // Refus des règles (fiche archivée, rejetée, « Proposée », brouillon ou supprimée, ouverte par un autre compte que
      // son auteur ou l'administrateur) : « AAP non trouvé », pas le message de panne (relecture du 2026-11-29, constats
      // 1 et 3 : « Réessayer » recevait le même refus à chaque clic)
      if (refusDesRegles(err)) setAap(null);
      else setErreurChargement(true);
    } finally {
      setLoading(false);
    }
  }, [aapId, uid, typeCompte]);

  useEffect(() => {
    if (aapId) {
      memoriserFicheConsultee(aapId);
      loadAap();
    }
  }, [aapId, loadAap]);

  // Date illisible (texte écrit avant le typage par les règles) : null, la ligne n'est pas affichée (second tour,
  // relecture du lot « règles et dates », problème 3 : la fiche échouait à l'affichage)
  const formatDate = (date: Date | Timestamp | undefined): string | null =>
    enDate(date)?.toLocaleDateString('fr-FR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }) ?? null;
  // Clôture et ouverture : un jour du calendrier enregistré à minuit UTC, lu en UTC (relecture du 2026-11-25, constat 4 :
  // la fiche affichait la veille outre-mer) ; la publication, un instant réel, reste lue en heure locale
  const formatJour = (date: Date | Timestamp): string =>
    formatDateCloture(date, { year: 'numeric', month: 'long', day: 'numeric' });

  // Suivi tenu par le candidat (suivi-candidature-externe, 2026-11-13). Point 10 de la note du 2026-11-29 :
  // - l'accès est vérifié avant d'écrire, comme la règle de création (hasActiveSubscription : abonnement actif, ou essai
  //   dont la fin n'est pas passée) ; son refus restait muet ;
  // - un suivi déjà noté n'est pas recréé : lecture préalable des candidatures du compte pour cet appel (anciens suivis
  //   à identifiant aléatoire compris), puis écriture à l'identifiant compte_appel, que la règle de création réserve
  //   à ce compte depuis le 2026-11-30 ; une seconde écriture au même identifiant serait la mise à jour d'une
  //   candidature envoyée, que la règle refuse ;
  // - le bouton est désactivé pendant l'écriture, et un échec est dit à l'écran.
  const suivreCandidature = async () => {
    if (!currentUser || !userProfile || !aapId || !aap) return;
    const finEssai = enDate(userProfile.trialEndsAt);
    const accesOuvert =
      userProfile.subscriptionStatus === 'active' ||
      (userProfile.subscriptionStatus === 'trial' && (finEssai === null || finEssai.getTime() > Date.now()));
    if (!accesOuvert) {
      setSuivi('acces-ferme');
      return;
    }
    setSuivi('en-cours');
    try {
      const dejaNotes = await getDocs(
        query(collection(db, 'applications'), where('porteurId', '==', currentUser.uid), where('aapId', '==', aapId)),
      );
      if (dejaNotes.empty) {
        await setDoc(doc(db, 'applications', `${currentUser.uid}_${aapId}`), {
          ...suiviCandidatureExterne({ id: aapId, title: aap.title, financeurId: aap.financeurId }, currentUser.uid),
          // Date du serveur, seule valeur que la règle accepte (relecture du 2026-12-01, constat 2)
          submittedAt: serverTimestamp(),
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
      }
      navigate('/mes-candidatures', {
        state: {
          envoyee: {
            aapTitle: aap.title,
            financeurName: aap.financeurName || 'le financeur',
            externe: true,
          },
        },
      });
    } catch (err) {
      console.error('Suivi de candidature non noté :', err);
      setSuivi('echec');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Chargement de l'AAP...</p>
        </div>
      </div>
    );
  }

  if (erreurChargement) {
    return (
      <MessageErreur
        onReessayer={() => {
          setLoading(true);
          loadAap();
        }}
      />
    );
  }

  // Fiche hors de la recherche (proposée, brouillon, archivée) : introuvable, sauf pour l'administrateur et l'auteur
  if (!aap || !ficheConsultable(aap, userProfile?.userType, currentUser?.uid)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="p-8 text-center max-w-md">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">AAP non trouvé</h2>
          <p className="text-gray-600 mb-4">Cet appel à projets n'existe pas ou n'est plus disponible.</p>
          <Button onClick={() => navigate('/aap/search')}>Retour à la recherche</Button>
        </Card>
      </div>
    );
  }

  const daysLeft = getDaysUntilDeadline(aap.deadline);
  const closed = isClosed(daysLeft);
  const isUrgent = daysLeft !== null && !closed && daysLeft <= 7;

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Back button */}
        <Button variant="ghost" onClick={() => navigate(retourRecherche)} className="mb-6">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Retour à la recherche
        </Button>

        {/* Header */}
        <Card className="p-8 mb-6">
          <div className="flex items-start justify-between mb-4">
            <div className="flex-1">
              <h1 className="text-3xl font-bold text-gray-900 mb-3">{aap.title}</h1>
              {/* Mention de relecture, date d'extraction et lien officiel en évidence (mention-relecture-fiches, instruction 11) */}
              {/* Mention de relecture réservée à l'administrateur (retour du 2026-10-20) ; le candidat voit la date de mise à jour */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-3 text-sm text-gray-600">
                {userProfile?.userType === 'admin' && mentionRelecture(aap) && (
                  <>
                    <Badge variant={mentionRelecture(aap)!.variant}>{mentionRelecture(aap)!.libelle}</Badge>
                    {mentionRelecture(aap)!.detail && <span>{mentionRelecture(aap)!.detail.trim()}</span>}
                  </>
                )}
                {dateExtraction(aap) && <span>Mise à jour le {dateExtraction(aap)}</span>}
                {aap.externalUrl && (
                  <a
                    href={lienSur(aap.externalUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary-600 hover:underline inline-flex items-center gap-1 font-medium"
                  >
                    Annonce officielle
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}
              </div>
              <div className="flex items-center gap-2 text-gray-600 mb-2">
                <Building className="h-5 w-5" />
                <span className="text-lg">{aap.financeurName}</span>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                aria-label={estFavori ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                aria-pressed={estFavori}
                onClick={() => (currentUser && aapId ? basculer(aapId) : versConnexion())}
              >
                <Heart className={`h-5 w-5 ${estFavori ? 'fill-current text-error-500' : ''}`} />
              </Button>
            </div>
          </div>

          {/* En-tête à trois cases (parcours-candidat-jour-1, 2026-10-20) : montant, dates, territoire, en clair */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 py-6 border-y">
            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-sm text-gray-600 flex items-center gap-2">
                <Euro className="h-4 w-4" />
                Montant
              </p>
              <p className="text-xl font-bold text-gray-900 mt-1">{libelleMontant(aap)}</p>
              {aap.budgetTotal && (aap.budgetMin || aap.budgetMax) && (
                <p className="text-sm text-gray-600 mt-1">
                  Enveloppe totale : {aap.budgetTotal.toLocaleString('fr-FR')} €
                </p>
              )}
            </div>
            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-sm text-gray-600 flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                Dates
              </p>
              <p className={`text-xl font-bold mt-1 ${isUrgent ? 'text-warning-700' : 'text-gray-900'}`}>
                {aap.deadline ? `Clôture le ${formatJour(aap.deadline)}` : 'Date de clôture non précisée'}
              </p>
              <p className="text-sm text-gray-600 mt-1">
                {closed
                  ? 'Candidatures fermées'
                  : daysLeft === null
                    ? "Vérifiez la date sur l'annonce officielle"
                    : `${daysLeft} jour${daysLeft > 1 ? 's' : ''} restant${daysLeft > 1 ? 's' : ''}`}
                {aap.startDate && ` · ouvert depuis le ${formatJour(aap.startDate)}`}
              </p>
            </div>
            <div className="rounded-lg bg-gray-50 p-4">
              <p className="text-sm text-gray-600 flex items-center gap-2">
                <MapPin className="h-4 w-4" />
                Territoire
              </p>
              <p className="text-xl font-bold text-gray-900 mt-1">
                {aap.territoriesEligible && aap.territoriesEligible.length > 0
                  ? aap.territoriesEligible.map(libelleTerritoire).join(', ')
                  : 'Territoire non précisé'}
              </p>
            </div>
          </div>

          {/* CTA : porteur connecté -> formulaire ; visiteur sans compte -> connexion puis retour ici */}
          {/* Fiche importée : la candidature se fait sur le site officiel (question 21, 2026-11-13) */}
          {candidatureSurSiteOfficiel(aap) && (
            <div className="mt-6">
              <a
                href={lienSur(aap.externalUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full text-center px-6 py-3 rounded-lg bg-primary-600 text-white font-medium hover:bg-primary-700"
              >
                Candidater sur le site officiel
              </a>
              <p className="mt-2 text-center text-sm text-gray-500">
                Cet appel est publié par {aap.financeurName || 'le financeur'} : le dossier se dépose sur son site,
                selon l'annonce officielle. Notez votre démarche dans « Mes candidatures » pour la suivre.
              </p>
              {/* Suivi tenu par le candidat (suivi-candidature-externe, 2026-11-13) */}
              {currentUser && userProfile?.userType === 'porteur' && aapId && (
                <>
                  <Button
                    variant="secondary"
                    className="w-full mt-3"
                    onClick={suivreCandidature}
                    disabled={suivi === 'en-cours'}
                  >
                    J'ai déposé ma candidature : la suivre ici
                  </Button>
                  {suivi === 'acces-ferme' && (
                    <p role="alert" className="mt-2 text-center text-sm text-error-700">
                      Votre période d'essai est terminée ou votre abonnement n'est plus actif : la candidature ne peut
                      pas être notée ici.{' '}
                      <Link to="/abonnement/choisir" className="underline font-medium">
                        Voir les offres
                      </Link>
                    </p>
                  )}
                  {suivi === 'echec' && (
                    <p role="alert" className="mt-2 text-center text-sm text-error-700">
                      La candidature n'a pas pu être notée. Vérifiez votre connexion et réessayez.
                    </p>
                  )}
                </>
              )}
            </div>
          )}
          {/* Appel clos : plus de bouton (corrections-relecture 2.1) ; l'encadré « Clôturé » reste affiché */}
          {!candidatureSurSiteOfficiel(aap) &&
            candidatureOuverte(aap) &&
            (userProfile?.userType === 'porteur' || !currentUser) && (
              <div className="mt-6">
                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => (currentUser ? navigate(`/aap/${aapId}/candidater`) : versConnexion())}
                >
                  Candidater à cet AAP
                </Button>
                {!currentUser && (
                  <p className="mt-2 text-center text-sm text-gray-500">Candidater demande un compte candidat.</p>
                )}
              </div>
            )}
        </Card>

        {/* Description */}
        <Card className="p-8 mb-6">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">Description</h2>
          <div className="prose max-w-none text-gray-600">
            <p className="whitespace-pre-wrap">{aap.description}</p>
          </div>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* À qui s'adresse cet appel (parcours-candidat-jour-1) : types d'établissement lus par l'extraction, critères ;
              le champ public / privé dédié arrive au jour 2 du plan MVP */}
          <Card className="p-6">
            <h3 className="text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Users className="h-5 w-5 text-primary-600" />À qui s'adresse cet appel
            </h3>
            {aQuiSAdresse(aap).length > 0 ? (
              <div className="flex flex-wrap gap-2 mb-4">
                {aQuiSAdresse(aap).map((t) => (
                  <Badge key={t} variant="primary">
                    {t}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-gray-500 italic mb-4">
                Types de structures non précisés sur l'annonce : voir les critères ci-dessous
              </p>
            )}
            {aap.qualification && (
              <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm mb-4">
                <div>
                  <dt className="text-gray-500">Type d'appel</dt>
                  <dd className="text-gray-900 font-medium">{libelleTypeAppel(aap.qualification.typeAppel)}</dd>
                </div>
                {aap.qualification.dateOuverture && (
                  <div>
                    <dt className="text-gray-500">Ouverture des candidatures</dt>
                    <dd className="text-gray-900 font-medium">{formatDateFr(aap.qualification.dateOuverture)}</dd>
                  </div>
                )}
                {aap.qualification.objets.length > 0 && (
                  <div className="sm:col-span-2">
                    <dt className="text-gray-500">Ce que l'appel finance</dt>
                    <dd className="text-gray-900">{aap.qualification.objets.map(libelleObjet).join(', ')}</dd>
                  </div>
                )}
              </dl>
            )}
            <h4 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-primary-600" />
              Critères d'éligibilité
            </h4>
            {aap.eligibilityCriteria ? (
              <div className="prose prose-sm max-w-none text-gray-600">
                <p className="whitespace-pre-wrap">{aap.eligibilityCriteria}</p>
              </div>
            ) : (
              <p className="text-gray-500 italic">Non spécifié</p>
            )}
          </Card>

          {/* Budget */}
          <Card className="p-6">
            <h3 className="text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Euro className="h-5 w-5 text-primary-600" />
              Budget
            </h3>
            <div className="space-y-3">
              {aap.budgetMin && (
                <div className="flex justify-between">
                  <span className="text-gray-600">Minimum:</span>
                  <span className="font-semibold text-gray-900">{aap.budgetMin.toLocaleString('fr-FR')}€</span>
                </div>
              )}
              {aap.budgetMax && (
                <div className="flex justify-between">
                  <span className="text-gray-600">Maximum:</span>
                  <span className="font-semibold text-gray-900">{aap.budgetMax.toLocaleString('fr-FR')}€</span>
                </div>
              )}
            </div>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Sectors */}
          <Card className="p-6">
            <h3 className="text-xl font-semibold text-gray-900 mb-4">Thématiques</h3>
            <div className="flex flex-wrap gap-2">
              {aap.sectorsTargeted && aap.sectorsTargeted.length > 0 ? (
                aap.sectorsTargeted.map((sector) => (
                  <Badge key={sector} variant="primary">
                    {LIBELLES_THEMATIQUES_FICHE[sector] ?? sector}
                  </Badge>
                ))
              ) : (
                <p className="text-gray-500 italic">Non spécifié</p>
              )}
            </div>
          </Card>

          {/* Territories */}
          <Card className="p-6">
            <h3 className="text-xl font-semibold text-gray-900 mb-4">Territoires éligibles</h3>
            <div className="flex flex-wrap gap-2">
              {aap.territoriesEligible && aap.territoriesEligible.length > 0 ? (
                aap.territoriesEligible.map((territory) => (
                  <Badge key={territory} variant="gray">
                    {libelleTerritoire(territory)}
                  </Badge>
                ))
              ) : (
                <p className="text-gray-500 italic">Non spécifié</p>
              )}
            </div>
          </Card>
        </div>

        {/* Required documents */}
        {aap.requiredDocuments && aap.requiredDocuments.length > 0 && (
          <Card className="p-6 mb-6">
            <h3 className="text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary-600" />
              Documents requis
            </h3>
            <ul className="space-y-2">
              {aap.requiredDocuments.map((doc, index) => (
                <li key={index} className="flex items-center gap-2 text-gray-700">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  {doc}
                </li>
              ))}
            </ul>
          </Card>
        )}

        {/* Pièces jointes collectées par le scraping (liens vers le site du financeur) */}
        {aap.scrapeMetadata?.fichiersJoints && aap.scrapeMetadata.fichiersJoints.length > 0 && (
          <Card className="p-6 mb-6">
            <h3 className="text-xl font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary-600" />
              Pièces jointes
            </h3>
            <ul className="space-y-2">
              {aap.scrapeMetadata.fichiersJoints.map((fichier, index) => (
                <li key={index}>
                  <a
                    href={lienPieceJointe(fichier, pieceUrls[index])}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-primary-600 hover:underline"
                  >
                    <ExternalLink className="h-4 w-4" />
                    {decodeURIComponent(fichier.filename)}
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {/* Contact */}
        <Card className="p-6 mb-6">
          <h3 className="text-xl font-semibold text-gray-900 mb-4">Contact</h3>
          <div className="space-y-2">
            {aap.contactEmail && (
              <div className="flex items-center gap-2 text-gray-700">
                <span className="font-medium">Email:</span>
                <a href={`mailto:${aap.contactEmail}`} className="text-primary-600 hover:underline">
                  {aap.contactEmail}
                </a>
              </div>
            )}
            {aap.contactPhone && (
              <div className="flex items-center gap-2 text-gray-700">
                <span className="font-medium">Téléphone:</span>
                <a href={`tel:${aap.contactPhone}`} className="text-primary-600 hover:underline">
                  {aap.contactPhone}
                </a>
              </div>
            )}
            {aap.externalUrl && (
              <div className="flex items-center gap-2 text-gray-700">
                <span className="font-medium">Site web:</span>
                <a
                  href={lienSur(aap.externalUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary-600 hover:underline inline-flex items-center gap-1"
                >
                  Voir l'annonce officielle
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
            )}
          </div>
        </Card>

        {/* Important dates */}
        <Card className="p-6">
          <h3 className="text-xl font-semibold text-gray-900 mb-4">Dates importantes</h3>
          <div className="space-y-3">
            {formatDate(aap.publishedAt) && (
              <div className="flex justify-between">
                <span className="text-gray-600">Date de publication:</span>
                <span className="font-semibold text-gray-900">{formatDate(aap.publishedAt)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-gray-600">Date limite de candidature:</span>
              <span className={`font-semibold ${isUrgent ? 'text-warning-700' : 'text-gray-900'}`}>
                {aap.deadline ? formatJour(aap.deadline) : 'Date de clôture non précisée'}
              </span>
            </div>
            {closed && (
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                <p className="text-gray-700 text-sm font-medium">Clôturé : la date limite de candidature est passée.</p>
              </div>
            )}
            {isUrgent && (
              <div className="bg-warning-50 border border-warning-200 rounded-lg p-3">
                <p className="text-warning-800 text-sm font-medium">
                  Attention: Il ne reste que {daysLeft} jour{daysLeft > 1 ? 's' : ''} pour candidater !
                </p>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
