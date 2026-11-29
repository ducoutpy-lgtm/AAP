// Contrôle des appels à projets (/admin/aaps). Page découpée le 2026-11-29 (troisième passe du plan niveau A, point 15,
// tâche 4.2) sans changement de comportement : elle garde la lecture des fiches, l'état des filtres et de la sélection ;
// les fonctions pures (filtres, tri, compteurs, règles de modération), les actions et les morceaux d'affichage sont dans
// le dossier aaps/.
import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../config/firebase';
import type { AAP, AapAvecId } from '../../types';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { ArrowLeft } from 'lucide-react';
import { MessageErreur } from '../../components/ui/MessageErreur';
import { useFenetreConfirmation } from '../../hooks/useFenetreConfirmation';
import { viderCacheAppels } from '../../services/appelsPublies';
import {
  filtrerAaps,
  filtresDeLAdresse,
  financeursPresents as listerFinanceurs,
  type FiltreStatut,
  type FiltreValidation,
} from './aaps/filtres';
import { basculerDansEnsemble, garderAffichees } from './aaps/selection';
import { useModeration } from './aaps/useModeration';
import { useQualification } from './aaps/useQualification';
import { CompteursStatut, CompteursValidation } from './aaps/Compteurs';
import { BarreFiltres } from './aaps/BarreFiltres';
import { TraitementEnMasse } from './aaps/TraitementEnMasse';
import { LigneAppel } from './aaps/LigneAppel';
import { FenetreQualification } from './aaps/FenetreQualification';
import type { ActionsFiche } from './aaps/ActionsModeration';

export default function ManageAAPsPage() {
  const navigate = useNavigate();
  // Confirmations et motif de rejet dans la fenêtre de l'application (troisième passe du plan niveau A, point 12) ;
  // saisir rend null sur « Annuler », comme la fenêtre du navigateur qu'elle remplace
  const { confirmer, saisir, fenetre } = useFenetreConfirmation();
  // Filtres initiaux lus dans l'adresse (administration-controle, 2026-10-20)
  const [params] = useSearchParams();
  const depart = filtresDeLAdresse(params);
  const [aaps, setAaps] = useState<AapAvecId[]>([]);
  const [loading, setLoading] = useState(true);
  const [erreurChargement, setErreurChargement] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<FiltreStatut>(depart.statut);
  const [validationFilter, setValidationFilter] = useState<FiltreValidation>(depart.validation);
  // Traitement en masse (2026-10-20) : filtre par financeur, sélection par cases, valider ou rejeter la sélection
  const [financeurFilter, setFinanceurFilter] = useState<string>(depart.financeur);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  // Financeurs proposés : ceux des fiches qui passent déjà les trois autres filtres. Liste mémorisée (useMemo) : elle ne
  // change qu'avec les fiches et ces trois filtres, ce qui borne l'effet plus bas
  const financeursPresents = useMemo(
    () => listerFinanceurs(aaps, { recherche: searchTerm, statut: statusFilter, validation: validationFilter }),
    [aaps, searchTerm, statusFilter, validationFilter],
  );

  useEffect(() => {
    loadAaps();
  }, []);

  // Financeur choisi absent de la liste proposée : filtre remis à « Tous »
  useEffect(() => {
    if (financeurFilter !== 'all' && !financeursPresents.some(([f]) => f === financeurFilter))
      setFinanceurFilter('all');
  }, [financeurFilter, financeursPresents]);

  const loadAaps = async () => {
    setErreurChargement(false);
    try {
      const aapsSnapshot = await getDocs(collection(db, 'aap'));
      const aapsData = aapsSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as AapAvecId[];

      setAaps(aapsData);
    } catch (err) {
      console.error('Appels non chargés :', err);
      setErreurChargement(true);
    } finally {
      setLoading(false);
    }
  };

  // Liste affichée dérivée des fiches et des filtres (useMemo) au lieu d'un second état recopié par un effet
  const filteredAaps = useMemo(
    () =>
      filtrerAaps(aaps, {
        recherche: searchTerm,
        statut: statusFilter,
        validation: validationFilter,
        financeur: financeurFilter,
      }),
    [searchTerm, statusFilter, validationFilter, financeurFilter, aaps],
  );

  // La sélection ne garde que des fiches encore affichées
  useEffect(() => {
    setSelection((prev) => garderAffichees(prev, filteredAaps));
  }, [filteredAaps]);

  // Après une écriture réussie, la fiche est mise à jour en mémoire (champs écrits fusionnés) ou retirée de la liste
  // (suppression) : plus de relecture de toute la collection aap à chaque verdict (note du 2026-11-29, point 1, quota
  // de 50 000 lectures par jour). La lecture complète reste celle de l'ouverture de la page et de « Réessayer ».
  // La copie des fiches publiées gardée par la recherche (services/appelsPublies.ts) est vidée en même temps : sans cela,
  // « Trouver des appels », ouvert par le menu sans rechargement, ignorait le verdict pendant quinze minutes au plus
  // (relecture du 2026-11-29, constat 2) ; la prochaine ouverture de la recherche coûte une seule relecture
  const appliquer = (aapId: string, ecriture: Partial<AAP> | null) => {
    viderCacheAppels();
    setAaps((prev) =>
      ecriture === null
        ? prev.filter((a) => a.id !== aapId)
        : prev.map((a) => (a.id === aapId ? { ...a, ...ecriture } : a)),
    );
  };

  const qualification = useQualification(appliquer);
  const { traitement, traiterSelection, ...moderation } = useModeration({
    aaps,
    selection,
    setSelection,
    appliquer,
    confirmer,
    saisir,
  });
  const actions: ActionsFiche = { ...moderation, qualifier: qualification.ouvrir };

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
        {/* Header */}
        <Button variant="ghost" onClick={() => navigate('/admin')} className="mb-6">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Retour au tableau de bord
        </Button>

        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Contrôle des appels à projets</h1>
          <p className="text-gray-600">
            {filteredAaps.length} AAP(s) • {aaps.length} au total
          </p>
        </div>

        <CompteursStatut aaps={aaps} />
        <CompteursValidation aaps={aaps} filtre={validationFilter} choisir={setValidationFilter} />

        <BarreFiltres
          recherche={searchTerm}
          setRecherche={setSearchTerm}
          statut={statusFilter}
          setStatut={setStatusFilter}
          validation={validationFilter}
          setValidation={setValidationFilter}
          financeur={financeurFilter}
          setFinanceur={setFinanceurFilter}
          financeurs={financeursPresents}
        />

        <TraitementEnMasse
          nbSelection={selection.size}
          nbAffichees={filteredAaps.length}
          traitement={traitement}
          toutSelectionner={() => setSelection(new Set(filteredAaps.map((a) => a.id)))}
          toutDeselectionner={() => setSelection(new Set())}
          traiter={traiterSelection}
        />

        {/* AAPs List */}
        {filteredAaps.length === 0 ? (
          <Card className="p-12 text-center">
            <p className="text-gray-500">Aucun AAP trouvé</p>
          </Card>
        ) : (
          <div className="space-y-4">
            {filteredAaps.map((aap) => (
              <LigneAppel
                key={aap.id}
                aap={aap}
                selectionnee={selection.has(aap.id)}
                basculer={() => setSelection((prev) => basculerDansEnsemble(prev, aap.id))}
                actions={actions}
              />
            ))}
          </div>
        )}
        <FenetreQualification qualification={qualification} />
        {fenetre}
      </div>
    </div>
  );
}
