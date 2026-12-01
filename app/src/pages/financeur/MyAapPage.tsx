import { useEffect, useCallback, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { aapService } from '../../services/aapService';
import { AAP, Application } from '../../types';
import { candidaturesParAppel, etatPourLAuteur, presentationEtatAppel } from '../../utils/financeur';
import { formatDateCloture } from '../../utils/datesCloture';
import { Button, LienBouton } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { Plus, Eye, Users, Calendar, Edit, Trash2 } from 'lucide-react';
import { MessageErreur } from '../../components/ui/MessageErreur';
import { useFenetreConfirmation } from '../../hooks/useFenetreConfirmation';
import { annoncer } from '../../utils/annonces';
import { STATUTS_ENVOYES } from '../../utils/candidat';

export default function MyAapPage() {
  const { currentUser } = useAuth();
  // Confirmations dans la fenêtre de l'application (troisième passe du plan niveau A, point 12)
  const { confirmer, fenetre } = useFenetreConfirmation();
  const [aaps, setAaps] = useState<AAP[]>([]);
  const [loading, setLoading] = useState(true);
  const [erreurChargement, setErreurChargement] = useState(false);
  const [filter, setFilter] = useState<'all' | 'draft' | 'published' | 'closed'>('all');

  // Lecture mémorisée par compte : l'effet ci-dessous ne la relance qu'au changement de compte, jamais à chaque rendu
  const loadAaps = useCallback(async () => {
    setErreurChargement(false);
    if (!currentUser) return;

    try {
      setLoading(true);
      const data = await aapService.getFinanceurAaps(currentUser.uid);
      // Nombre de candidatures compté depuis les candidatures reçues : un candidat ne peut pas modifier l'appel
      // (règles Firestore), le compteur du document reste donc à zéro (financeur-vendable, 2026-10-21)
      const recues = await getDocs(
        query(
          collection(db, 'applications'),
          where('financeurId', '==', currentUser.uid),
          where('status', 'in', STATUTS_ENVOYES),
        ),
      );
      const parAppel = candidaturesParAppel(recues.docs.map((d) => ({ id: d.id, ...d.data() }) as Application));
      setAaps(data.map((a) => ({ ...a, applicationsCount: parAppel[a.id!] ?? 0 })));
    } catch (error) {
      console.error('Appels non chargés :', error);
      setErreurChargement(true);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    loadAaps();
  }, [loadAaps]);

  // Clôture d'un appel publié par son auteur (décision 39 du 2026-11-24) : seule écriture que les règles laissent passer
  // sans nouvelle validation (statut publié -> clôturé)
  const handleCloturer = async (aapId: string) => {
    if (!(await confirmer('Clôturer cet appel ? Il ne recevra plus de candidature.'))) return;
    try {
      await aapService.updateAapStatus(aapId, 'closed');
      setAaps((prev) => prev.map((aap) => (aap.id === aapId ? { ...aap, status: 'closed' } : aap)));
    } catch (error) {
      console.error('Appel non clôturé :', error);
      annoncer('La clôture a échoué : réessayez dans un instant.', 'erreur');
    }
  };

  const handleDelete = async (aapId: string) => {
    if (!(await confirmer('Êtes-vous sûr de vouloir supprimer cet AAP ?'))) return;

    try {
      await aapService.deleteAap(aapId);
      setAaps((prev) => prev.filter((aap) => aap.id !== aapId));
    } catch (error) {
      console.error('Appel non supprimé :', error);
      annoncer('Erreur lors de la suppression', 'erreur');
    }
  };

  // « Publiés » : appels publiés ET validés, seuls visibles des candidats (relecture du 2026-11-29, choix D20)
  const estPublie = (aap: AAP) => etatPourLAuteur(aap) === 'publie';
  const filteredAaps = aaps.filter((aap) => {
    if (filter === 'all') return true;
    if (filter === 'published') return estPublie(aap);
    return aap.status === filter;
  });

  // État vu par l'auteur, validation comprise (note du 2026-11-29, constat 13) : jamais le statut brut
  const getStatusBadge = (aap: AAP) => {
    const { libelle, variant } = presentationEtatAppel(aap);
    return <Badge variant={variant}>{libelle}</Badge>;
  };

  // Phrase sous le titre tant que l'appel n'est pas visible des candidats (relecture du 2026-11-29, choix D20)
  const getAide = (aap: AAP) => {
    const { aide } = presentationEtatAppel(aap);
    return aide && <p className="text-sm text-warning-700 mb-2">{aide}</p>;
  };

  // Lecture en échec : message et « Réessayer » au lieu d'une page vide (plan niveau A, lot 3.1)
  if (erreurChargement) return <MessageErreur onReessayer={loadAaps} />;
  if (loading) {
    return <LoadingSpinner fullScreen />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <h1 className="text-2xl font-bold text-gray-900">Mes appels à projets</h1>
            <LienBouton to="/aap/nouveau">
              <Plus className="mr-2 h-4 w-4" />
              Créer un AAP
            </LienBouton>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8">
        {/* Filters */}
        <div className="flex gap-2 mb-6">
          <button
            onClick={() => setFilter('all')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              filter === 'all' ? 'bg-primary-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            Tous ({aaps.length})
          </button>
          <button
            onClick={() => setFilter('draft')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              filter === 'draft' ? 'bg-primary-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            Brouillons ({aaps.filter((a) => a.status === 'draft').length})
          </button>
          <button
            onClick={() => setFilter('published')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              filter === 'published' ? 'bg-primary-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            Publiés ({aaps.filter(estPublie).length})
          </button>
          <button
            onClick={() => setFilter('closed')}
            className={`px-4 py-2 rounded-lg font-medium transition-colors ${
              filter === 'closed' ? 'bg-primary-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            Fermés ({aaps.filter((a) => a.status === 'closed').length})
          </button>
        </div>

        {/* AAP List */}
        {filteredAaps.length === 0 ? (
          <Card className="text-center py-12">
            <p className="text-gray-500 mb-4">Aucun appel à projets</p>
            <LienBouton to="/aap/nouveau">
              <Plus className="mr-2 h-4 w-4" />
              Créer mon premier AAP
            </LienBouton>
          </Card>
        ) : (
          <div className="grid gap-6">
            {filteredAaps.map((aap) => (
              <Card key={aap.id} className="!p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-xl font-semibold text-gray-900">{aap.title}</h3>
                      {getStatusBadge(aap)}
                    </div>
                    {getAide(aap)}
                    <p className="text-gray-600 line-clamp-2">{aap.description}</p>
                  </div>
                </div>

                {/* Tags */}
                <div className="flex flex-wrap gap-2 mb-4">
                  {aap.sectorsTargeted.slice(0, 3).map((sector, index) => (
                    <span key={index} className="badge-primary text-xs">
                      {sector}
                    </span>
                  ))}
                  {aap.sectorsTargeted.length > 3 && (
                    <span className="badge-gray text-xs">+{aap.sectorsTargeted.length - 3}</span>
                  )}
                </div>

                {/* Stats */}
                <div className="flex items-center gap-6 text-sm text-gray-600 mb-4">
                  <div className="flex items-center gap-2">
                    <Eye className="h-4 w-4" />
                    <span>{aap.views || 0} vues</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4" />
                    <span>{aap.applicationsCount || 0} candidatures</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    <span>Date de clôture : {aap.deadline ? formatDateCloture(aap.deadline) : 'Non précisée'}</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-3 pt-4 border-t">
                  <LienBouton to={`/aap/${aap.id}`} variant="secondary" size="sm">
                    <Eye className="mr-2 h-4 w-4" />
                    Voir
                  </LienBouton>

                  {/* Brouillon et appel publié (scénario « Correction du titre d'un appel publié » de profil-et-edition-aap ;
                      le bouton n'apparaissait que pour un brouillon, corrections-relecture, 2026-11-20) */}
                  {(aap.status === 'draft' || aap.status === 'published') && (
                    <LienBouton to={`/aap/${aap.id}/edit`} variant="secondary" size="sm">
                      <Edit className="mr-2 h-4 w-4" />
                      Modifier
                    </LienBouton>
                  )}

                  {/* Appel clôturé : ses candidatures restent à instruire (relecture finale du 2026-12-01, interface 7) */}
                  {(aap.status === 'published' || aap.status === 'closed') && (
                    <LienBouton to={`/aap/${aap.id}/candidatures`} size="sm">
                      <Users className="mr-2 h-4 w-4" />
                      Candidatures
                    </LienBouton>
                  )}

                  {aap.status === 'published' && (
                    <Button variant="secondary" size="sm" onClick={() => handleCloturer(aap.id!)}>
                      Clôturer
                    </Button>
                  )}

                  {aap.status === 'draft' && (
                    <Button variant="danger" size="sm" onClick={() => handleDelete(aap.id!)}>
                      <Trash2 className="mr-2 h-4 w-4" />
                      Supprimer
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
      {fenetre}
    </div>
  );
}
