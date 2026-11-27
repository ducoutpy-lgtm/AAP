import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { collection, getDocs, doc, updateDoc, deleteDoc, Timestamp } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { AAP, ValidationStatut } from '../../types';
import { horsChamp, messageHorsChamp, RELECTEUR_HUMAIN, selectionATraiter } from '../../utils/relecture';
import { formatDateCloture } from '../../utils/datesCloture';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import {
  LIBELLES_DESTINATAIRES,
  LIBELLES_OBJETS,
  LIBELLES_TYPES_APPEL,
  qualificationManuelle,
} from '../../utils/qualification';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import {
  ArrowLeft,
  Search,
  Filter,
  Eye,
  Archive,
  Trash2,
  CheckCircle,
  XCircle,
  Calendar,
  Euro,
  Pencil,
  ShieldCheck,
  ShieldX,
  Tags,
} from 'lucide-react';
import { MessageErreur } from '../../components/ui/MessageErreur';
import { useFenetreConfirmation } from '../../hooks/useFenetreConfirmation';
import { annoncer } from '../../utils/annonces';

interface AAPWithId extends AAP {
  id: string;
}

export default function ManageAAPsPage() {
  const navigate = useNavigate();
  // Confirmations et motif de rejet dans la fenêtre de l'application (troisième passe du plan niveau A, point 12) ;
  // saisir rend null sur « Annuler », comme la fenêtre du navigateur qu'elle remplace
  const { confirmer, saisir, fenetre } = useFenetreConfirmation();
  // Filtres initiaux lus dans l'adresse (administration-controle, 2026-10-20) : la carte « Fiches à contrôler » et,
  // plus tard, l'e-mail de la veille ouvrent la liste déjà filtrée
  const [params] = useSearchParams();
  const [aaps, setAaps] = useState<AAPWithId[]>([]);
  const [filteredAaps, setFilteredAaps] = useState<AAPWithId[]>([]);
  const [loading, setLoading] = useState(true);
  const [erreurChargement, setErreurChargement] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'published' | 'closed' | 'archived'>(
    (params.get('status') as 'draft' | 'published' | 'closed' | 'archived' | null) ?? 'all',
  );
  // Suivi de la validation (rapport du 2026-10-14, instruction 12) : filtre par validation.statut, la seule source de
  // fiabilité d'une fiche. 'aucun' : fiche saisie à la main, sans bloc validation.
  const [validationFilter, setValidationFilter] = useState<'all' | ValidationStatut | 'aucun'>(
    (params.get('validation') as ValidationStatut | 'aucun' | null) ?? 'all',
  );
  // Traitement en masse (2026-10-20) : filtre par financeur, sélection par cases, valider ou rejeter la sélection
  const [financeurFilter, setFinanceurFilter] = useState<string>(params.get('financeur') ?? 'all');
  // Fenêtre « Qualifier » (jour 2 du plan MVP) : correction à la main des destinataires, du type, des objets, de la date
  const [aQualifier, setAQualifier] = useState<AAPWithId | null>(null);
  const [qDestinataires, setQDestinataires] = useState<string[]>([]);
  const [qType, setQType] = useState('');
  const [qObjets, setQObjets] = useState<string[]>([]);
  const [qDate, setQDate] = useState('');
  const [qEnregistrement, setQEnregistrement] = useState(false);
  const ouvrirQualification = (aap: AAPWithId) => {
    setAQualifier(aap);
    setQDestinataires(aap.qualification?.destinataires ?? []);
    setQType(aap.qualification?.typeAppel ?? '');
    setQObjets(aap.qualification?.objets ?? []);
    setQDate(aap.qualification?.dateOuverture ?? '');
  };
  const basculerDans = (liste: string[], valeur: string) =>
    liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur];
  const enregistrerQualification = async () => {
    if (!aQualifier) return;
    setQEnregistrement(true);
    try {
      await updateDoc(doc(db, 'aap', aQualifier.id), {
        qualification: qualificationManuelle(
          { destinataires: qDestinataires, typeAppel: qType, objets: qObjets, dateOuverture: qDate || null },
          RELECTEUR_HUMAIN,
        ),
      });
      setAQualifier(null);
      await loadAaps();
    } catch (err) {
      console.error('Erreur de qualification :', err);
      annoncer("Erreur lors de l'enregistrement de la qualification", 'erreur');
    } finally {
      setQEnregistrement(false);
    }
  };
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [traitement, setTraitement] = useState(false);
  // Financeurs proposés : seulement ceux des fiches qui passent déjà les autres filtres (recherche, statut, validation),
  // avec leur nombre (retour de Monsieur DUCOUT du 2026-10-20 : « uniquement les financeurs des fiches que j'ai à trier »)
  const financeursPresents = (() => {
    const compte = new Map<string, number>();
    for (const aap of aaps) {
      if (
        searchTerm &&
        !(
          aap.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
          aap.financeurName?.toLowerCase().includes(searchTerm.toLowerCase())
        )
      )
        continue;
      if (statusFilter !== 'all' && aap.status !== statusFilter) continue;
      if (validationFilter !== 'all' && (aap.validation?.statut ?? 'aucun') !== validationFilter) continue;
      const nom = aap.financeurName || 'Non précisé';
      compte.set(nom, (compte.get(nom) ?? 0) + 1);
    }
    return Array.from(compte.entries()).sort((x, y) => x[0].localeCompare(y[0], 'fr'));
  })();

  useEffect(() => {
    loadAaps();
  }, []);

  useEffect(() => {
    applyFilters();
    // Fonction redéfinie à chaque rendu : la lister relancerait l'effet en boucle (chargement ou filtrage voulu
    // seulement quand les valeurs listées changent).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, statusFilter, validationFilter, financeurFilter, aaps]);

  useEffect(() => {
    if (financeurFilter !== 'all' && !financeursPresents.some(([f]) => f === financeurFilter))
      setFinanceurFilter('all');
    // financeursPresents est recalculé à chaque rendu : la dépendance utile est le trio de filtres
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, statusFilter, validationFilter, aaps]);

  const loadAaps = async () => {
    setErreurChargement(false);
    try {
      const aapsSnapshot = await getDocs(collection(db, 'aap'));
      const aapsData = aapsSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as AAPWithId[];

      setAaps(aapsData);
      setFilteredAaps(aapsData);
    } catch (err) {
      console.error('Error loading AAPs:', err);
      setErreurChargement(true);
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = () => {
    let result = [...aaps];

    // Search filter
    if (searchTerm) {
      result = result.filter(
        (aap) =>
          aap.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
          aap.financeurName?.toLowerCase().includes(searchTerm.toLowerCase()),
      );
    }

    // Status filter
    if (statusFilter !== 'all') {
      result = result.filter((aap) => aap.status === statusFilter);
    }

    // Filtre par statut de validation
    if (validationFilter !== 'all') {
      result = result.filter((aap) => (aap.validation?.statut ?? 'aucun') === validationFilter);
    }

    // Filtre par financeur (nom canonique)
    if (financeurFilter !== 'all') {
      result = result.filter((aap) => (aap.financeurName || 'Non précisé') === financeurFilter);
    }

    setFilteredAaps(result);
    // La sélection ne garde que des fiches encore affichées
    setSelection((prev) => new Set([...prev].filter((id) => result.some((a) => a.id === id))));
  };

  const basculerSelection = (id: string) =>
    setSelection((prev) => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return s;
    });
  const toutSelectionner = () => setSelection(new Set(filteredAaps.map((a) => a.id)));
  const toutDeselectionner = () => setSelection(new Set());

  // Valider ou rejeter toutes les fiches cochées (une écriture par fiche, même verdict que les boutons unitaires)
  // Fiches ignorées comme le feraient les boutons unitaires (corrections-relecture 2.3) ; « Annuler » sur le motif arrête
  // le rejet groupé
  const traiterSelection = async (verdict: 'validee' | 'rejetee') => {
    if (selection.size === 0) return;
    const { aTraiter, ignorees } = selectionATraiter(
      aaps.filter((a) => selection.has(a.id)),
      verdict,
    );
    const libelle = verdict === 'validee' ? 'valider et publier' : 'rejeter';
    const note = ignorees
      ? ` (${ignorees} ignorée${ignorees > 1 ? 's' : ''} : ${verdict === 'validee' ? 'déjà validée, rejetée, archivée, clôturée ou sans contrôle' : 'déjà rejetée ou sans contrôle'})`
      : '';
    if (aTraiter.length === 0) {
      annoncer(`Aucune fiche à ${libelle}${note}.`, 'info');
      return;
    }
    // Fiches hors champ de la sélection signalées avant de valider (selection-des-appels, 2026-11-26)
    const alerte = verdict === 'validee' ? messageHorsChamp(aaps.filter((a) => aTraiter.includes(a.id))) : '';
    if (
      !(await confirmer(
        `Confirmer : ${libelle} ${aTraiter.length} fiche${aTraiter.length > 1 ? 's' : ''}${note} ?${alerte}`,
      ))
    )
      return;
    const commentaire =
      verdict === 'rejetee' ? await saisir('Motif du rejet (facultatif), appliqué à toute la sélection :') : '';
    if (commentaire === null) return;
    setTraitement(true);
    try {
      for (const id of aTraiter) {
        await updateDoc(
          doc(db, 'aap', id),
          verdict === 'validee'
            ? {
                validation: { statut: 'validee', commentaire: '', date: aujourdHui(), par: RELECTEUR_HUMAIN },
                status: 'published',
                publishedAt: new Date(),
              }
            : {
                validation: {
                  statut: 'rejetee',
                  commentaire: commentaire.trim(),
                  date: aujourdHui(),
                  par: RELECTEUR_HUMAIN,
                },
                status: 'archived',
              },
        );
      }
      setSelection(new Set());
      await loadAaps();
    } catch (err) {
      console.error('Erreur de traitement en masse :', err);
      annoncer('Erreur pendant le traitement : certaines fiches ont pu être traitées, rechargez la page', 'erreur');
    } finally {
      setTraitement(false);
    }
  };

  const handleArchiveAap = async (aapId: string) => {
    if (!(await confirmer('Êtes-vous sûr de vouloir archiver cet AAP ?'))) return;

    try {
      await updateDoc(doc(db, 'aap', aapId), {
        status: 'archived',
      });
      annoncer('AAP archivé avec succès');
      loadAaps();
    } catch (err) {
      console.error('Error archiving AAP:', err);
      annoncer("Erreur lors de l'archivage", 'erreur');
    }
  };

  const handleDeleteAap = async (aapId: string) => {
    if (
      !(await confirmer('Êtes-vous sûr de vouloir supprimer définitivement cet AAP ? Cette action est irréversible.'))
    )
      return;

    try {
      await deleteDoc(doc(db, 'aap', aapId));
      annoncer('AAP supprimé avec succès');
      loadAaps();
    } catch (err) {
      console.error('Error deleting AAP:', err);
      annoncer('Erreur lors de la suppression', 'erreur');
    }
  };

  const handlePublishAap = async (aapId: string) => {
    try {
      await updateDoc(doc(db, 'aap', aapId), {
        status: 'published',
        publishedAt: new Date(),
      });
      annoncer('AAP publié avec succès');
      loadAaps();
    } catch (err) {
      console.error('Error publishing AAP:', err);
      annoncer('Erreur lors de la publication', 'erreur');
    }
  };

  // Contrôle depuis l'application (administration-controle, 2026-10-20) : le verdict est écrit dans validation au nom
  // de Monsieur DUCOUT avec la date du jour ; valider publie, rejeter archive. L'import ne réécrit jamais ces champs.
  const aujourdHui = () => new Date().toISOString().slice(0, 10);

  const handleValiderEtPublier = async (aapId: string) => {
    const fiche = aaps.find((a) => a.id === aapId);
    if (
      fiche &&
      horsChamp(fiche) &&
      !(await confirmer('Cette fiche est classée hors champ par le modèle. La valider et la publier quand même ?'))
    )
      return;
    try {
      await updateDoc(doc(db, 'aap', aapId), {
        validation: { statut: 'validee', commentaire: '', date: aujourdHui(), par: RELECTEUR_HUMAIN },
        status: 'published',
        publishedAt: new Date(),
      });
      loadAaps();
    } catch (err) {
      console.error('Erreur de validation :', err);
      annoncer('Erreur lors de la validation', 'erreur');
    }
  };

  const handleRejeter = async (aapId: string) => {
    const commentaire = await saisir('Motif du rejet (facultatif) : pas un appel, hors champ, doublon, expiré...');
    if (commentaire === null) return;
    try {
      await updateDoc(doc(db, 'aap', aapId), {
        validation: { statut: 'rejetee', commentaire: commentaire.trim(), date: aujourdHui(), par: RELECTEUR_HUMAIN },
        status: 'archived',
      });
      loadAaps();
    } catch (err) {
      console.error('Erreur de rejet :', err);
      annoncer('Erreur lors du rejet', 'erreur');
    }
  };

  const handleCloseAap = async (aapId: string) => {
    if (!(await confirmer('Êtes-vous sûr de vouloir clôturer cet AAP ?'))) return;

    try {
      await updateDoc(doc(db, 'aap', aapId), {
        status: 'closed',
      });
      annoncer('AAP clôturé avec succès');
      loadAaps();
    } catch (err) {
      console.error('Error closing AAP:', err);
      annoncer('Erreur lors de la clôture', 'erreur');
    }
  };

  const getStatusBadge = (status: AAP['status']) => {
    const variants: Record<AAP['status'], 'success' | 'warning' | 'error' | 'gray'> = {
      draft: 'gray',
      published: 'success',
      closed: 'warning',
      archived: 'gray',
    };

    const labels: Record<AAP['status'], string> = {
      draft: 'Brouillon',
      published: 'Publié',
      closed: 'Clôturé',
      archived: 'Archivé',
    };

    return <Badge variant={variants[status]}>{labels[status]}</Badge>;
  };

  // Date limite : jour du calendrier lu en UTC, sans la veille outre-mer (constat 4 de la relecture, 2026-11-25)
  const formatDate = (date: Timestamp | Date | null | undefined): string => {
    if (!date) return '-';
    return formatDateCloture(date);
  };

  // Libellés et couleurs du statut de validation (type AapValidation). Le relecteur est Monsieur DUCOUT ou un modèle.
  const VALIDATION_LIBELLES: Record<
    ValidationStatut,
    { libelle: string; variant: 'primary' | 'success' | 'warning' | 'error' | 'gray' }
  > = {
    proposee: { libelle: 'Proposée, non relue', variant: 'warning' },
    a_corriger: { libelle: 'À corriger', variant: 'error' },
    validee: { libelle: 'Validée', variant: 'success' },
    rejetee: { libelle: 'Rejetée', variant: 'gray' },
  };
  const compterValidation = (statut: ValidationStatut) => aaps.filter((a) => a.validation?.statut === statut).length;

  // Publication soumise au verdict humain (rapport du 2026-10-14, instruction 9) : une fiche « proposee » ou
  // « a_corriger » ne se publie pas depuis l'administration ; un AAP sans bloc validation (saisi à la main) garde le bouton.
  const publiable = (aap: AAPWithId): boolean =>
    !aap.validation || (aap.validation.statut !== 'proposee' && aap.validation.statut !== 'a_corriger');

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

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <Card className="p-4">
            <p className="text-sm text-gray-600 mb-1">Total</p>
            <p className="text-2xl font-bold text-gray-900">{aaps.length}</p>
          </Card>
          <Card className="p-4">
            <p className="text-sm text-gray-600 mb-1">Brouillons</p>
            <p className="text-2xl font-bold text-gray-600">{aaps.filter((a) => a.status === 'draft').length}</p>
          </Card>
          <Card className="p-4">
            <p className="text-sm text-gray-600 mb-1">Publiés</p>
            <p className="text-2xl font-bold text-green-600">{aaps.filter((a) => a.status === 'published').length}</p>
          </Card>
          <Card className="p-4">
            <p className="text-sm text-gray-600 mb-1">Clôturés</p>
            <p className="text-2xl font-bold text-yellow-600">{aaps.filter((a) => a.status === 'closed').length}</p>
          </Card>
        </div>

        {/* Suivi de la validation (instruction 12) : un compteur par statut, cliquable pour filtrer */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {(Object.keys(VALIDATION_LIBELLES) as ValidationStatut[]).map((statut) => (
            <button
              key={statut}
              type="button"
              onClick={() => setValidationFilter(validationFilter === statut ? 'all' : statut)}
              className={`text-left rounded-lg border p-4 bg-white ${validationFilter === statut ? 'border-primary-500 ring-2 ring-primary-200' : 'border-gray-200'}`}
            >
              <p className="text-sm text-gray-600 mb-1">Validation : {VALIDATION_LIBELLES[statut].libelle}</p>
              <p className="text-2xl font-bold text-gray-900">{compterValidation(statut)}</p>
            </button>
          ))}
        </div>

        {/* Filters */}
        <Card className="p-4 mb-6">
          <div className="flex flex-wrap items-center gap-4">
            {/* Search */}
            <div className="flex-1 min-w-[300px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Rechercher par titre ou financeur..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
              </div>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-2">
              <Filter className="h-5 w-5 text-gray-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              >
                <option value="all">Tous les statuts</option>
                <option value="draft">Brouillons</option>
                <option value="published">Publiés</option>
                <option value="closed">Clôturés</option>
                <option value="archived">Archivés</option>
              </select>
              <select
                value={validationFilter}
                onChange={(e) => setValidationFilter(e.target.value as typeof validationFilter)}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              >
                <option value="all">Toute validation</option>
                <option value="proposee">Proposées, non relues</option>
                <option value="a_corriger">À corriger</option>
                <option value="validee">Validées</option>
                <option value="rejetee">Rejetées</option>
                <option value="aucun">Sans bloc validation (saisies à la main)</option>
              </select>
              <select
                value={financeurFilter}
                onChange={(e) => setFinanceurFilter(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent max-w-xs"
              >
                <option value="all">Tous les financeurs ({financeursPresents.reduce((n, [, c]) => n + c, 0)})</option>
                {financeursPresents.map(([f, c]) => (
                  <option key={f} value={f}>
                    {f} ({c})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Card>

        {/* Traitement en masse */}
        <Card className="p-4 mb-6">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-gray-900">
              {selection.size} fiche{selection.size > 1 ? 's' : ''} sélectionnée{selection.size > 1 ? 's' : ''}
            </span>
            <Button variant="secondary" size="sm" onClick={toutSelectionner} disabled={filteredAaps.length === 0}>
              Tout sélectionner ({filteredAaps.length} affichées)
            </Button>
            <Button variant="secondary" size="sm" onClick={toutDeselectionner} disabled={selection.size === 0}>
              Tout désélectionner
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => traiterSelection('validee')}
              disabled={selection.size === 0}
              loading={traitement}
            >
              <ShieldCheck className="h-4 w-4 mr-2" />
              Valider et publier la sélection
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => traiterSelection('rejetee')}
              disabled={selection.size === 0}
              loading={traitement}
            >
              <ShieldX className="h-4 w-4 mr-2" />
              Rejeter la sélection
            </Button>
          </div>
        </Card>

        {/* AAPs List */}
        {filteredAaps.length === 0 ? (
          <Card className="p-12 text-center">
            <p className="text-gray-500">Aucun AAP trouvé</p>
          </Card>
        ) : (
          <div className="space-y-4">
            {filteredAaps.map((aap) => (
              <Card key={aap.id} className={`p-6 ${selection.has(aap.id) ? 'ring-2 ring-primary-300' : ''}`}>
                <div className="flex items-start justify-between mb-4">
                  <input
                    type="checkbox"
                    checked={selection.has(aap.id)}
                    onChange={() => basculerSelection(aap.id)}
                    aria-label={`Sélectionner ${aap.title}`}
                    className="mt-1.5 mr-4 h-5 w-5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-xl font-semibold text-gray-900">{aap.title}</h3>
                      {getStatusBadge(aap.status)}
                      {aap.validation && (
                        <Badge variant={VALIDATION_LIBELLES[aap.validation.statut].variant}>
                          {VALIDATION_LIBELLES[aap.validation.statut].libelle}
                        </Badge>
                      )}
                    </div>
                    {aap.validation && (aap.validation.par || aap.validation.commentaire) && (
                      <p className="text-sm text-gray-500 mb-2">
                        Relecture{aap.validation.par ? ` par ${aap.validation.par}` : ''}
                        {aap.validation.date ? ` le ${aap.validation.date}` : ''}
                        {aap.validation.commentaire ? ` : ${aap.validation.commentaire}` : ''}
                      </p>
                    )}
                    {aap.financeurName && <p className="text-sm text-gray-600 mb-2">Financeur: {aap.financeurName}</p>}
                    {aap.qualification && (
                      <p className="text-sm text-gray-600 mb-2">
                        Qualification ({aap.qualification.par}) :{' '}
                        {LIBELLES_TYPES_APPEL[aap.qualification.typeAppel] ?? aap.qualification.typeAppel}
                        {' · '}
                        {aap.qualification.destinataires.map((d) => LIBELLES_DESTINATAIRES[d] ?? d).join(', ') ||
                          'destinataires non précisés'}
                      </p>
                    )}
                    <p className="text-gray-600 line-clamp-2">{aap.description}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-4 border-t mb-4">
                  <div>
                    <p className="text-sm text-gray-600">Date limite</p>
                    <div className="flex items-center gap-1">
                      <Calendar className="h-4 w-4 text-gray-400" />
                      <p className="font-medium text-gray-900">
                        {aap.deadline ? formatDate(aap.deadline) : 'Non précisée'}
                      </p>
                    </div>
                  </div>

                  <div>
                    <p className="text-sm text-gray-600">Budget</p>
                    <div className="flex items-center gap-1">
                      <Euro className="h-4 w-4 text-gray-400" />
                      <p className="font-medium text-gray-900">
                        {aap.budgetMax ? `Jusqu'à ${aap.budgetMax.toLocaleString('fr-FR')}€` : '-'}
                      </p>
                    </div>
                  </div>

                  <div>
                    <p className="text-sm text-gray-600">Vues</p>
                    <div className="flex items-center gap-1">
                      <Eye className="h-4 w-4 text-gray-400" />
                      <p className="font-medium text-gray-900">{aap.views || 0}</p>
                    </div>
                  </div>

                  <div>
                    <p className="text-sm text-gray-600">Candidatures</p>
                    <p className="font-medium text-gray-900">{aap.applicationsCount || 0}</p>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => navigate(`/aap/${aap.id}`)}>
                    <Eye className="h-4 w-4 mr-2" />
                    Voir
                  </Button>

                  {aap.validation && aap.validation.statut !== 'validee' && aap.status !== 'archived' && (
                    <Button variant="primary" size="sm" onClick={() => handleValiderEtPublier(aap.id)}>
                      <ShieldCheck className="h-4 w-4 mr-2" />
                      Valider et publier
                    </Button>
                  )}

                  {aap.validation && aap.validation.statut !== 'rejetee' && (
                    <Button variant="secondary" size="sm" onClick={() => handleRejeter(aap.id)}>
                      <ShieldX className="h-4 w-4 mr-2" />
                      Rejeter
                    </Button>
                  )}

                  <Button variant="secondary" size="sm" onClick={() => navigate(`/aap/${aap.id}/edit`)}>
                    <Pencil className="h-4 w-4 mr-2" />
                    Modifier
                  </Button>

                  <Button variant="secondary" size="sm" onClick={() => ouvrirQualification(aap)}>
                    <Tags className="h-4 w-4 mr-2" />
                    Qualifier
                  </Button>

                  {aap.status === 'draft' && publiable(aap) && (
                    <Button variant="primary" size="sm" onClick={() => handlePublishAap(aap.id)}>
                      <CheckCircle className="h-4 w-4 mr-2" />
                      Publier
                    </Button>
                  )}

                  {aap.status === 'published' && (
                    <Button variant="secondary" size="sm" onClick={() => handleCloseAap(aap.id)}>
                      <XCircle className="h-4 w-4 mr-2" />
                      Clôturer
                    </Button>
                  )}

                  {aap.status !== 'archived' && (
                    <Button variant="secondary" size="sm" onClick={() => handleArchiveAap(aap.id)}>
                      <Archive className="h-4 w-4 mr-2" />
                      Archiver
                    </Button>
                  )}

                  <Button variant="danger" size="sm" onClick={() => handleDeleteAap(aap.id)}>
                    <Trash2 className="h-4 w-4 mr-2" />
                    Supprimer
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
        <Modal
          isOpen={aQualifier !== null}
          onClose={() => setAQualifier(null)}
          title={aQualifier ? `Qualifier : ${aQualifier.title}` : ''}
          size="lg"
          footer={
            <>
              <Button variant="secondary" onClick={() => setAQualifier(null)} disabled={qEnregistrement}>
                Annuler
              </Button>
              <Button onClick={enregistrerQualification} loading={qEnregistrement}>
                Enregistrer
              </Button>
            </>
          }
        >
          <div className="space-y-5">
            <div>
              <p className="text-sm font-medium text-gray-700 mb-2">À qui s'adresse l'appel</p>
              <div className="grid sm:grid-cols-2 gap-2">
                {Object.entries(LIBELLES_DESTINATAIRES).map(([id, libelle]) => (
                  <label key={id} className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      checked={qDestinataires.includes(id)}
                      onChange={() => setQDestinataires(basculerDans(qDestinataires, id))}
                      className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span className="text-sm text-gray-700">{libelle}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <Select
                label="Type d'appel"
                value={qType}
                onChange={(e) => setQType(e.target.value)}
                options={Object.entries(LIBELLES_TYPES_APPEL).map(([value, label]) => ({ value, label }))}
              />
              <Input label="Date d'ouverture" type="date" value={qDate} onChange={(e) => setQDate(e.target.value)} />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-700 mb-2">Ce que l'appel finance</p>
              <div className="grid sm:grid-cols-2 gap-2">
                {Object.entries(LIBELLES_OBJETS).map(([id, libelle]) => (
                  <label key={id} className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      checked={qObjets.includes(id)}
                      onChange={() => setQObjets(basculerDans(qObjets, id))}
                      className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span className="text-sm text-gray-700">{libelle}</span>
                  </label>
                ))}
              </div>
            </div>
            <p className="text-xs text-gray-500">
              Enregistré au nom de {RELECTEUR_HUMAIN} ; l'import ne l'écrasera plus.
            </p>
          </div>
        </Modal>
        {fenetre}
      </div>
    </div>
  );
}
