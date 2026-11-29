import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { lienSur } from '../../utils/liens';
import { addDoc, collection, query, where, getDocs, doc, getDoc, Timestamp } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { AapAvecId, PorteurProfile } from '../../types';
import { mentionRelecture, dateExtraction } from '../../utils/relecture';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import {
  ExternalLink,
  Search,
  Calendar,
  Building,
  MapPin,
  Euro,
  Heart,
  FileText,
  X,
  Link2,
  UserCheck,
} from 'lucide-react';
import { getDaysUntilDeadline, isClosed, deadlineLabel } from '../../utils/deadline';
import { libelleTerritoire, LIBELLES_THEMATIQUES, valeursPresentes } from '../../utils/territoires';
import { useMarquerDemarrage } from '../../hooks/useMarquerDemarrage';
import { useFavoris } from '../../hooks/useFavoris';
import { journaliser } from '../../services/journalService';
import { lireAppelsPublies } from '../../services/appelsPublies';
import { libelleFiltres } from '../../utils/journal';
import { LIBELLES_DESTINATAIRES, LIBELLES_TYPES_APPEL } from '../../utils/qualification';
import {
  etiquettesActives,
  euros,
  fichesConsultees,
  FILTRES_VIDES,
  filtresDepuisParams,
  rechercheAEnregistrer,
  resultatsRecherche,
  filtresDepuisProfil,
  LIBELLES_STATUT,
  paramsDepuisFiltres,
  STATUT_TOUS,
  statutAppel,
  totalMontants,
  type FiltresRecherche,
  type StatutAppel,
} from '../../utils/recherche';
import { MessageErreur } from '../../components/ui/MessageErreur';
import { adaptesAMaStructure, PARAM_POUR_MA_STRUCTURE } from '../../utils/diagnostic';
import type { ProfilReco } from '../../utils/recommandations';

// Pastille de statut d'une carte (recherche-guidee) : couleur selon l'urgence
const VARIANT_STATUT: Record<StatutAppel, 'success' | 'warning' | 'gray' | 'primary'> = {
  ouvert: 'success',
  'bientot-clos': 'warning',
  clos: 'gray',
  'sans-date': 'primary',
};

export default function SearchAapPage() {
  const navigate = useNavigate();
  useMarquerDemarrage('recherche');
  // Favoris (plan niveau A, lot 3.7) : le cœur des cartes n'exécutait qu'un commentaire
  const { favoris, basculer } = useFavoris();
  const { currentUser, userProfile } = useAuth();
  const [aaps, setAaps] = useState<AapAvecId[]>([]);
  const [loading, setLoading] = useState(true);
  const [erreurChargement, setErreurChargement] = useState(false);
  // Filtres dans l'adresse de la page (recherche-guidee, 2026-10-20) : une recherche se partage par son lien et
  // survit au rechargement ; l'état React est dérivé des paramètres, chaque changement réécrit l'adresse sans empiler
  // d'historique.
  const [searchParams, setSearchParams] = useSearchParams();
  // Dernière adresse connue, lue par les deux effets du compte (journal et profil) au lieu d'être listée dans leurs
  // dépendances : ils ne courent qu'à l'ouverture et au changement de compte, les rejouer à chaque frappe journaliserait
  // chaque filtre et écraserait les filtres choisis. setSearchParams change avec l'adresse (react-router), d'où sa place ici
  const adresse = useRef({ searchParams, setSearchParams });
  useEffect(() => {
    adresse.current = { searchParams, setSearchParams };
  });
  const filters: FiltresRecherche = filtresDepuisParams(searchParams);
  const searchTerm = filters.q;
  // Première arrivée après une inscription par le diagnostic de l'accueil (changement diagnostic-public, tâche 6.1) :
  // marque lue une fois, au montage, car toute réécriture de l'adresse par les filtres efface l'état de navigation
  const location = useLocation();
  const [premiereArrivee, setPremiereArrivee] = useState(
    () => (location.state as { premiereArrivee?: boolean } | null)?.premiereArrivee === true,
  );
  // Un filtre changé par l'utilisateur retire le message : son nombre est celui de la recherche du profil, pas d'une
  // autre (relecture du 2026-11-27). Le filtre posé par la page d'après le profil ne passe pas ici et le garde.
  // « Adaptés à votre structure » n'est pas un des filtres de FiltresRecherche (il n'entre pas dans les recherches
  // sauvegardées) : il est recopié à chaque changement d'un autre filtre, sinon il disparaissait sans avoir été retiré
  // (correction C5 du 2026-11-27) ; seul « Effacer tout » ou « Réinitialiser » le retire avec les autres
  const setFilters = (f: FiltresRecherche, garderPourMaStructure = true) => {
    setPremiereArrivee(false);
    const p = paramsDepuisFiltres(f);
    if (garderPourMaStructure && searchParams.get(PARAM_POUR_MA_STRUCTURE) === '1') p.set(PARAM_POUR_MA_STRUCTURE, '1');
    setSearchParams(p, { replace: true });
  };
  const setSearchTerm = (q: string) => setFilters({ ...filters, q });
  const retirerFiltre = (cle: keyof FiltresRecherche) => setFilters({ ...filters, [cle]: '' });
  // Marque retirée de l'historique une fois lue : un rechargement ou un retour arrière ne réaffiche pas le message
  useEffect(() => {
    if (premiereArrivee) navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    // Effet joué une seule fois, au montage (désactivation volontaire) : la marque ne se lit qu'à l'arrivée ; lister
    // premiereArrivee, location et navigate le rejouerait à chaque changement de l'adresse
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Onglet « Consultées » : dernières fiches ouvertes sur ce navigateur
  const [onglet, setOnglet] = useState<'trouver' | 'consultees'>('trouver');
  const [consultees] = useState<string[]>(() => fichesConsultees());
  // Région du profil pour « Initialiser à mon profil » (porteur connecté seulement)
  const [regionProfil, setRegionProfil] = useState('');
  // Profil du compte pour le filtre « Adaptés à votre structure » (règle du diagnostic, décision du 2026-11-27)
  const [profilReco, setProfilReco] = useState<ProfilReco | null>(null);
  // Profil illisible (lecture en échec, profil absent, compte qui n'est pas candidat) : le filtre « Adaptés à votre
  // structure » ne peut pas s'appliquer, la page le dit au lieu de « Aucun AAP trouvé » (constat C8 du 2026-11-27)
  const [profilIllisible, setProfilIllisible] = useState(false);
  const pourMaStructure = searchParams.get(PARAM_POUR_MA_STRUCTURE) === '1';
  const [lienCopie, setLienCopie] = useState('');
  const etiquettes = etiquettesActives(filters);
  // Recherche sauvegardée avec alerte du lundi (alertes-recherches-sauvegardees) : candidat connecté seulement
  const [enregistrement, setEnregistrement] = useState<{ ok: boolean; texte: string } | null>(null);
  const [enregistrementEnCours, setEnregistrementEnCours] = useState(false);
  const enregistrerRecherche = async () => {
    if (!currentUser || enregistrementEnCours) return;
    const recherche = rechercheAEnregistrer(filters, currentUser.uid);
    // « Adaptés à votre structure » n'entre pas dans les recherches sauvegardées (le courriel du lundi ne le connaît
    // pas) : seul, le bouton ne faisait rien, sans un mot (correction C6 du 2026-11-27) ; avec d'autres filtres, la
    // recherche s'enregistre sans lui et le message le dit
    if (!recherche) {
      if (pourMaStructure)
        setEnregistrement({
          ok: false,
          texte:
            "Rien à enregistrer. Le filtre « Adaptés à votre structure » n'entre pas dans les alertes du lundi : " +
            'ajoutez un territoire, une thématique ou des mots-clés, puis enregistrez.',
        });
      return;
    }
    const sansAdaptes = pourMaStructure
      ? " Le filtre « Adaptés à votre structure » n'est pas repris dans l'alerte."
      : '';
    setEnregistrementEnCours(true);
    // L'alerte ne part qu'aux candidats au profil complété qui acceptent les courriels (scraping/alertes.py)
    const alerte = !userProfile?.profileComplete
      ? "l'alerte du lundi partira quand votre profil sera complété"
      : userProfile.notificationPreferences?.email === false
        ? 'vos courriels sont désactivés dans Mon profil, aucune alerte ne partira'
        : 'alerte chaque lundi par courriel';
    try {
      // Une recherche identique déjà enregistrée n'est pas recréée (sinon deux sections identiques dans le courriel)
      const deja = await getDocs(
        query(
          collection(db, 'savedSearches'),
          where('userId', '==', recherche.userId),
          where('params', '==', recherche.params),
        ),
      );
      if (!deja.empty) {
        setEnregistrement({ ok: true, texte: `Cette recherche est déjà enregistrée : ${alerte}.${sansAdaptes}` });
        return;
      }
      await addDoc(collection(db, 'savedSearches'), {
        ...recherche,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      if (currentUser && userProfile)
        await journaliser(currentUser.uid, userProfile.userType, 'recherche-sauvegardee', '', recherche.name);
      setEnregistrement({ ok: true, texte: `Recherche « ${recherche.name} » enregistrée : ${alerte}.${sansAdaptes}` });
    } catch (err) {
      console.error('Recherche non sauvegardée :', err);
      setEnregistrement({ ok: false, texte: "La recherche n'a pas pu être enregistrée. Réessayez dans un instant." });
    } finally {
      setEnregistrementEnCours(false);
    }
  };

  // Journal des actions (suivi-testeurs) : une ligne « recherche » par ouverture de la page, avec les filtres d'arrivée ;
  // à l'ouverture et au changement de compte seulement (identifiant et type du compte, pas les objets, dont l'identité
  // change à chaque relecture du profil)
  const uid = currentUser?.uid;
  const typeCompte = userProfile?.userType;
  useEffect(() => {
    if (uid && typeCompte)
      journaliser(
        uid,
        typeCompte,
        'recherche',
        '',
        libelleFiltres(etiquettesActives(filtresDepuisParams(adresse.current.searchParams))),
      );
  }, [uid, typeCompte]);
  // Filtres communs avec le courriel du lundi (alertes-recherches-sauvegardees) : utils/recherche.ts. Sans choix de
  // statut, les appels clos sont masqués ; une fiche sans montant n'est pas écartée par les montants.
  // Avec « Adaptés à votre structure », rien n'est montré avant la lecture du profil : la liste ne passe pas par tous les
  // appels avant de se réduire (le nombre de première arrivée en dépend)
  const filteredAaps = useMemo(() => {
    const base = resultatsRecherche(aaps, filtresDepuisParams(searchParams));
    if (!pourMaStructure) return base;
    return profilReco ? adaptesAMaStructure(base, profilReco) : [];
  }, [aaps, searchParams, pourMaStructure, profilReco]);
  // Retirer ce filtre change aussi le nombre : le message de première arrivée disparaît (constat C7 du 2026-11-27)
  const retirerPourMaStructure = () => {
    setPremiereArrivee(false);
    const p = new URLSearchParams(searchParams);
    p.delete(PARAM_POUR_MA_STRUCTURE);
    setSearchParams(p, { replace: true });
  };
  const montants = totalMontants(filteredAaps);

  useEffect(() => {
    if (!currentUser || userProfile?.userType !== 'porteur') {
      if (userProfile) setProfilIllisible(true);
      return;
    }
    // Adresse lue au lancement de l'effet, comme les valeurs du rendu qui l'a déclenché
    const { searchParams: parametres, setSearchParams: ecrireParametres } = adresse.current;
    getDoc(doc(db, 'porteurProfiles', currentUser.uid))
      .then((snap) => {
        const region = filtresDepuisProfil(snap.data() as PorteurProfile | undefined).territory ?? '';
        setRegionProfil(region);
        const profil = (snap.data() as ProfilReco | undefined) ?? null;
        setProfilReco(profil);
        setProfilIllisible(profil === null);
        // Arrivée sans filtre : la recherche part du profil (retour de Monsieur DUCOUT du 2026-10-20 : « je devrais
        // n'avoir que ceux qui me concernent ») ; les étiquettes restent retirables d'une croix
        if (region && parametres.toString() === '')
          ecrireParametres(paramsDepuisFiltres({ ...FILTRES_VIDES, territory: region }), { replace: true });
      })
      .catch((err) => {
        console.error('Profil porteur non lu :', err);
        setProfilIllisible(true);
      });
    // Au montage et au changement de compte seulement : rejouer à chaque frappe écraserait les filtres choisis (l'adresse
    // est lue par la référence ci-dessus)
  }, [currentUser, userProfile]);

  const initialiserAuProfil = () => setFilters({ ...filters, territory: regionProfil });

  const copierLeLien = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLienCopie('Lien copié');
    } catch {
      setLienCopie("Copie impossible : copiez l'adresse de la page");
    }
    setTimeout(() => setLienCopie(''), 3000);
  };

  // Options des filtres construites à partir des fiches chargées (changement filtres-recherche, 2026-10-14) : les
  // identifiants de territoire écrits par l'import, affichés avec leur libellé ; les financeurs présents (nom canonique
  // écrit par l'import, changement nettoyage-financeurs-territoires) ; les sources (site d'origine de la fiche).
  const territoiresPresents = valeursPresentes(
    aaps.flatMap((aap) => aap.territoriesEligible ?? []),
    libelleTerritoire,
  );
  const financeursPresents = valeursPresentes(aaps.map((aap) => aap.financeurName || 'Non spécifié'));

  useEffect(() => {
    loadAaps();
  }, []);

  const loadAaps = async () => {
    setErreurChargement(false);
    try {
      // Copie partagée par les pages du candidat pendant la session (point 2 de la note du 2026-11-29, choix D10)
      setAaps(await lireAppelsPublies());
    } catch (err) {
      console.error('Appels non chargés :', err);
      setErreurChargement(true);
    } finally {
      setLoading(false);
    }
  };

  const resetFilters = () => setFilters(FILTRES_VIDES, false);

  // Liste vide avec « Adaptés à votre structure » : profil en cours de lecture, ou illisible (constat C8)
  const attenteProfil = pourMaStructure && !profilReco && !profilIllisible;
  const profilManquant = pourMaStructure && !profilReco && profilIllisible;

  const aapsAffiches =
    onglet === 'consultees'
      ? consultees.map((id) => aaps.find((a) => a.id === id)).filter((a): a is AapAvecId => Boolean(a))
      : filteredAaps;

  // Lecture en échec : message et « Réessayer » au lieu d'une page vide (plan niveau A, lot 3.1)
  if (erreurChargement) return <MessageErreur onReessayer={loadAaps} />;
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Chargement des AAP...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header : compteur avec montants annoncés (recherche-guidee, 2026-10-20) */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Rechercher des Appels à Projets</h1>
          <p className="text-gray-600">
            <span className="font-semibold text-gray-900">
              {filteredAaps.length} appel{filteredAaps.length > 1 ? 's' : ''} à projets
            </span>
            {montants.chiffrees > 0 && (
              <>
                {' '}
                totalisant <span className="font-semibold text-gray-900">{euros(montants.total)}</span> annoncés (
                {montants.chiffrees} fiche{montants.chiffrees > 1 ? 's' : ''} chiffrée
                {montants.chiffrees > 1 ? 's' : ''})
              </>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <div className="inline-flex rounded-lg border border-gray-300 overflow-hidden text-sm">
              <button
                type="button"
                onClick={() => setOnglet('trouver')}
                className={`px-3 py-1.5 ${onglet === 'trouver' ? 'bg-primary-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
              >
                Trouver
              </button>
              <button
                type="button"
                onClick={() => setOnglet('consultees')}
                className={`px-3 py-1.5 border-l border-gray-300 ${onglet === 'consultees' ? 'bg-primary-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
              >
                Consultées ({consultees.length})
              </button>
            </div>
            {regionProfil && (
              <Button variant="secondary" size="sm" onClick={initialiserAuProfil}>
                <UserCheck className="h-4 w-4 mr-1" />
                Initialiser à mon profil
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={copierLeLien}>
              <Link2 className="h-4 w-4 mr-1" />
              Copier le lien
            </Button>
            {lienCopie && <span className="text-sm text-gray-600">{lienCopie}</span>}
          </div>
          {/* Texte de la section 5 du brief diagnostic-public ; nombre de la recherche affichée. [À VALIDER — Monsieur
              DUCOUT] : hors du brief, « Votre appel. » pour un seul appel (accord, comme « Créer mon compte et voir
              l'appel » de l'accueil) ; pour zéro, le texte du brief est gardé tel quel (« Vos 0 appels. »). */}
          {premiereArrivee && (
            <p
              role="status"
              className="mt-4 p-3 rounded-lg text-sm border bg-primary-50 border-primary-200 text-primary-700"
            >
              {filteredAaps.length === 1 ? 'Votre appel.' : `Vos ${filteredAaps.length} appels.`} Vous recevrez les
              nouveaux chaque lundi par courriel ; réglage dans{' '}
              <Link to="/profil" className="underline">
                Mon profil
              </Link>
              .
            </p>
          )}
        </div>

        {/* Étiquettes des filtres actifs, retirables d'une croix (recherche-guidee) */}
        {(etiquettes.length > 0 || pourMaStructure) && onglet === 'trouver' && (
          <div className="flex flex-wrap items-center gap-2 mb-6">
            {pourMaStructure && (
              <span className="inline-flex items-center gap-1 bg-primary-50 text-primary-700 border border-primary-200 rounded-full px-3 py-1 text-sm">
                Adaptés à votre structure
                <button
                  type="button"
                  onClick={retirerPourMaStructure}
                  aria-label="Retirer le filtre Adaptés à votre structure"
                  className="hover:text-primary-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </span>
            )}
            {etiquettes.map((e) => (
              <span
                key={e.cle}
                className="inline-flex items-center gap-1 bg-primary-50 text-primary-700 border border-primary-200 rounded-full px-3 py-1 text-sm"
              >
                {e.libelle}
                <button
                  type="button"
                  onClick={() => retirerFiltre(e.cle)}
                  aria-label={`Retirer ${e.libelle}`}
                  className="hover:text-primary-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={resetFilters}
              className="text-sm text-gray-600 hover:text-gray-900 underline"
            >
              Effacer tout
            </button>
            {userProfile?.userType === 'porteur' && (
              <Button variant="secondary" onClick={enregistrerRecherche} disabled={enregistrementEnCours}>
                Enregistrer cette recherche
              </Button>
            )}
          </div>
        )}
        {enregistrement && (
          <div
            role={enregistrement.ok ? 'status' : 'alert'}
            className={`mb-6 p-3 rounded-lg text-sm border ${enregistrement.ok ? 'bg-green-50 border-green-200 text-green-800' : 'bg-error-50 border-error-200 text-error-700'}`}
          >
            {enregistrement.texte}{' '}
            {enregistrement.ok && (
              <Link to="/recherches-sauvegardees" className="underline">
                Voir mes recherches
              </Link>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Filtres */}
          <div className="lg:col-span-1">
            <Card className="p-6 sticky top-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Filtres</h2>

              {/* Recherche textuelle */}
              <div className="mb-4">
                <label htmlFor="filtre-recherche" className="block text-sm font-medium text-gray-700 mb-2">
                  Recherche
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
                  <Input
                    id="filtre-recherche"
                    type="text"
                    placeholder="Mots-clés..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>

              {/* Thématique */}
              <div className="mb-4">
                <label htmlFor="filtre-thematique" className="block text-sm font-medium text-gray-700 mb-2">
                  Thématique
                </label>
                <select
                  id="filtre-thematique"
                  value={filters.thematique}
                  onChange={(e) => setFilters({ ...filters, thematique: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                >
                  <option value="">Toutes les thématiques</option>
                  {Object.entries(LIBELLES_THEMATIQUES).map(([id, libelle]) => (
                    <option key={id} value={id}>
                      {libelle}
                    </option>
                  ))}
                </select>
              </div>

              {/* Territoire */}
              <div className="mb-4">
                <label htmlFor="filtre-territoire" className="block text-sm font-medium text-gray-700 mb-2">
                  Territoire
                </label>
                <select
                  id="filtre-territoire"
                  value={filters.territory}
                  onChange={(e) => setFilters({ ...filters, territory: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                >
                  <option value="">Tous les territoires</option>
                  {territoiresPresents.map((territory) => (
                    <option key={territory} value={territory}>
                      {libelleTerritoire(territory)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Financeur */}
              <div className="mb-4">
                <label htmlFor="filtre-financeur" className="block text-sm font-medium text-gray-700 mb-2">
                  Financeur
                </label>
                <select
                  id="filtre-financeur"
                  value={filters.financeur}
                  onChange={(e) => setFilters({ ...filters, financeur: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                >
                  <option value="">Tous les financeurs</option>
                  {financeursPresents.map((financeur) => (
                    <option key={financeur} value={financeur}>
                      {financeur}
                    </option>
                  ))}
                </select>
              </div>

              {/* À qui s'adresse l'appel et type d'appel (qualification-appels, jour 2) */}
              <div className="mb-4">
                <label htmlFor="filtre-destinataire" className="block text-sm font-medium text-gray-700 mb-2">
                  À qui s'adresse l'appel
                </label>
                <select
                  id="filtre-destinataire"
                  value={filters.destinataire}
                  onChange={(e) => setFilters({ ...filters, destinataire: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                >
                  <option value="">Toutes les structures</option>
                  {Object.entries(LIBELLES_DESTINATAIRES)
                    .filter(([id]) => id !== 'tous')
                    .map(([id, libelle]) => (
                      <option key={id} value={id}>
                        {libelle}
                      </option>
                    ))}
                </select>
              </div>

              <div className="mb-4">
                <label htmlFor="filtre-type" className="block text-sm font-medium text-gray-700 mb-2">
                  Type d'appel
                </label>
                <select
                  id="filtre-type"
                  value={filters.typeAppel}
                  onChange={(e) => setFilters({ ...filters, typeAppel: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                >
                  <option value="">Tous les types</option>
                  {Object.entries(LIBELLES_TYPES_APPEL).map(([id, libelle]) => (
                    <option key={id} value={id}>
                      {libelle}
                    </option>
                  ))}
                </select>
              </div>

              {/* Statut à quatre valeurs (recherche-guidee) */}
              <div className="mb-4">
                <label htmlFor="filtre-statut" className="block text-sm font-medium text-gray-700 mb-2">
                  Statut
                </label>
                <select
                  id="filtre-statut"
                  value={filters.statut}
                  onChange={(e) => setFilters({ ...filters, statut: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                >
                  <option value="">Ouverts et sans date</option>
                  <option value={STATUT_TOUS}>Tous, clôturés compris</option>
                  {(Object.keys(LIBELLES_STATUT) as StatutAppel[]).map((s) => (
                    <option key={s} value={s}>
                      {s === 'bientot-clos' ? 'Bientôt clôturé (30 jours ou moins)' : LIBELLES_STATUT[s]}
                    </option>
                  ))}
                </select>
              </div>

              {/* Budget */}
              <div className="mb-4" role="group" aria-labelledby="filtre-budget">
                <p id="filtre-budget" className="block text-sm font-medium text-gray-700 mb-2">
                  Budget (€)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    type="number"
                    placeholder="Min"
                    aria-label="Budget minimum, en euros"
                    value={filters.budgetMin}
                    onChange={(e) => setFilters({ ...filters, budgetMin: e.target.value })}
                  />
                  <Input
                    type="number"
                    placeholder="Max"
                    aria-label="Budget maximum, en euros"
                    value={filters.budgetMax}
                    onChange={(e) => setFilters({ ...filters, budgetMax: e.target.value })}
                  />
                </div>
              </div>

              <Button variant="secondary" className="w-full" onClick={resetFilters}>
                Réinitialiser
              </Button>
            </Card>
          </div>

          {/* Liste des AAP */}
          <div className="lg:col-span-3">
            {aapsAffiches.length === 0 ? (
              <Card className="p-12 text-center">
                <Search className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  {onglet === 'consultees'
                    ? 'Aucune fiche consultée sur ce navigateur'
                    : attenteProfil
                      ? 'Lecture de votre profil…'
                      : profilManquant
                        ? 'Profil de structure illisible'
                        : 'Aucun AAP trouvé'}
                </h3>
                <p className="text-gray-600 mb-4">
                  {onglet === 'consultees'
                    ? 'Les fiches que vous ouvrez apparaîtront ici, la plus récente en premier'
                    : attenteProfil
                      ? "Le filtre « Adaptés à votre structure » s'appuie sur votre profil."
                      : profilManquant
                        ? "Le filtre « Adaptés à votre structure » s'appuie sur votre profil, qui n'a pas pu être lu. " +
                          'Retirez ce filtre pour voir tous les appels, ou complétez Mon profil.'
                        : 'Essayez de modifier vos critères de recherche'}
                </p>
                {onglet === 'trouver' && !attenteProfil && (
                  <Button variant="secondary" onClick={resetFilters}>
                    Réinitialiser les filtres
                  </Button>
                )}
              </Card>
            ) : (
              <div className="space-y-4">
                {aapsAffiches.map((aap) => {
                  const daysLeft = getDaysUntilDeadline(aap.deadline);
                  const closed = isClosed(daysLeft);
                  const isUrgent = daysLeft !== null && !closed && daysLeft <= 7;

                  return (
                    // Carte sans rôle de bouton (note du 2026-11-29, constat 10) : le lien du titre la couvre
                    // (after:absolute), le favori et l'annonce officielle passent au-dessus (relative z-10)
                    <Card key={aap.id} className="relative p-6 hover:shadow-lg transition-shadow">
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex-1">
                          <div className="mb-2">
                            <Badge variant={VARIANT_STATUT[statutAppel(aap)]}>
                              {LIBELLES_STATUT[statutAppel(aap)]}
                            </Badge>
                          </div>
                          <h3 className="text-xl font-semibold text-gray-900 mb-2">
                            {/* Adresse de la recherche, filtres compris, pour « Retour à la recherche » (corrections-relecture 3.2) */}
                            <Link
                              to={`/aap/${aap.id}`}
                              state={{ retour: `/aap/search?${searchParams.toString()}` }}
                              className="after:absolute after:inset-0"
                            >
                              {aap.title}
                            </Link>
                          </h3>
                          <div className="flex items-center gap-2 text-sm text-gray-600 mb-3">
                            <Building className="h-4 w-4" />
                            <span>{aap.financeurName || 'Non spécifié'}</span>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={favoris.has(aap.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                          aria-pressed={favoris.has(aap.id)}
                          className="relative z-10"
                          onClick={() => basculer(aap.id)}
                        >
                          <Heart className={`h-5 w-5 ${favoris.has(aap.id) ? 'fill-current text-error-500' : ''}`} />
                        </Button>
                      </div>

                      <p className="text-gray-600 mb-4 line-clamp-2">{aap.description}</p>

                      {/* Mention de relecture, date d'extraction et lien officiel (mention-relecture-fiches, instruction 11) */}
                      {(dateExtraction(aap) || aap.externalUrl) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-3 text-sm text-gray-600">
                          {userProfile?.userType === 'admin' && mentionRelecture(aap) && (
                            <Badge variant={mentionRelecture(aap)!.variant}>{mentionRelecture(aap)!.libelle}</Badge>
                          )}
                          {dateExtraction(aap) && <span>Mise à jour le {dateExtraction(aap)}</span>}
                          {aap.externalUrl && (
                            <a
                              href={lienSur(aap.externalUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="relative z-10 text-primary-600 hover:underline inline-flex items-center gap-1 font-medium"
                            >
                              Annonce officielle
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          )}
                        </div>
                      )}

                      {/* Tags secteurs */}
                      <div className="flex flex-wrap gap-2 mb-4">
                        {aap.sectorsTargeted?.slice(0, 3).map((sector) => (
                          <Badge key={sector} variant="gray">
                            {sector}
                          </Badge>
                        ))}
                        {aap.sectorsTargeted && aap.sectorsTargeted.length > 3 && (
                          <Badge variant="gray">+{aap.sectorsTargeted.length - 3}</Badge>
                        )}
                      </div>

                      {/* Infos clés */}
                      <div className="grid grid-cols-3 gap-4 pt-4 border-t">
                        <div className="flex items-center gap-2 text-sm">
                          <Calendar className={`h-4 w-4 ${isUrgent ? 'text-warning-500' : 'text-gray-400'}`} />
                          <span className={isUrgent ? 'text-warning-700 font-medium' : 'text-gray-600'}>
                            {deadlineLabel(daysLeft)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <Euro className="h-4 w-4" />
                          <span>
                            {aap.budgetMin && aap.budgetMax
                              ? `${aap.budgetMin.toLocaleString()}€ - ${aap.budgetMax.toLocaleString()}€`
                              : aap.budgetMax
                                ? `Jusqu'à ${aap.budgetMax.toLocaleString()}€`
                                : 'Non spécifié'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <MapPin className="h-4 w-4" />
                          <span>
                            {aap.territoriesEligible && aap.territoriesEligible.length > 0
                              ? libelleTerritoire(aap.territoriesEligible[0])
                              : 'Non spécifié'}
                          </span>
                        </div>
                      </div>
                      {/* Pièces jointes collectées par le scraping, seulement s'il y en a */}
                      {aap.scrapeMetadata?.fichiersJoints && aap.scrapeMetadata.fichiersJoints.length > 0 && (
                        <div className="flex items-center gap-2 text-sm text-gray-600 pt-3">
                          <FileText className="h-4 w-4" />
                          <span>
                            {aap.scrapeMetadata.fichiersJoints.length} pièce
                            {aap.scrapeMetadata.fichiersJoints.length > 1 ? 's' : ''} jointe
                            {aap.scrapeMetadata.fichiersJoints.length > 1 ? 's' : ''}
                          </span>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
