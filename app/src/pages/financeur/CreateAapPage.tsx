import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { aapService } from '../../services/aapService';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { Stepper } from '../../components/ui/Stepper';
import { ArrowLeft, ArrowRight, Save } from 'lucide-react';
import type { AAP } from '../../types';
import {
  erreursEtape,
  ErreursFormulaire,
  donneesDepuisFormulaire,
  formulaireDepuisAap,
  FORMULAIRE_VIDE,
} from './aapFormulaire';
import { useMarquerDemarrage } from '../../hooks/useMarquerDemarrage';
import { journaliser } from '../../services/journalService';
import { messageErreur } from '../../utils/erreurs';
import { annoncer } from '../../utils/annonces';
import { RELECTEUR_HUMAIN } from '../../utils/relecture';
import { formatDateCloture } from '../../utils/datesCloture';
import { REGIONS as REGIONS_DU_PROFIL } from '../profile/profilFormulaire';

const STEPS = [
  { label: 'Informations', description: 'Titre et description' },
  { label: 'Éligibilité', description: 'Secteurs et territoires' },
  { label: 'Budget', description: 'Montants et calendrier' },
  { label: 'Contact', description: 'Documents et contact' },
  { label: 'Validation', description: 'Vérification' },
];

const SECTEURS = [
  { value: 'agriculture', label: 'Agriculture & Agroalimentaire' },
  { value: 'energie', label: 'Énergie & Environnement' },
  { value: 'sante', label: 'Santé & Biotechnologie' },
  { value: 'numerique', label: 'Numérique & Technologies' },
  { value: 'industrie', label: 'Industrie & Manufacturing' },
  { value: 'services', label: 'Services' },
  { value: 'education', label: 'Éducation & Formation' },
  { value: 'culture', label: 'Culture & Arts' },
  { value: 'social', label: 'Social & Solidarité' },
  { value: 'recherche', label: 'Recherche & Innovation' },
];

// Régions de Mon profil (profilFormulaire.ts, 13 de métropole et 5 d'outre-mer, mêmes identifiants), précédées de
// « Toute la France » (relecture du 2026-11-25, constat 5 : la liste propre à ce formulaire omettait l'outre-mer)
const REGIONS = [{ value: 'france', label: 'Toute la France' }, ...REGIONS_DU_PROFIL];

// aapExistant (changement profil-et-edition-aap, 2026-10-20) : en modification, le formulaire part de l'appel
// existant et l'enregistrement le met à jour au lieu d'en créer un second.
// Message du financeur après une publication ou une modification (plan niveau A, lot 1.2)
const A_VALIDER = "Appel enregistré : il sera visible des candidats après validation par l'administrateur.";

export default function CreateAapPage({ aapExistant }: { aapExistant?: AAP } = {}) {
  const { currentUser, userProfile } = useAuth();
  useMarquerDemarrage('appel');
  const navigate = useNavigate();
  const [currentStep, setCurrentStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [erreurs, setErreurs] = useState<ErreursFormulaire>({});
  // Relecture finale du 2026-12-01 (interface 8) : au second clic sur « Suivant », la même erreur n'était pas relue et
  // le changement d'étape n'était pas annoncé. Le focus va sur le premier champ en erreur (à chaque essai), sinon sur le
  // bandeau d'erreur ; à chaque changement d'étape, sur le titre de l'étape.
  const zoneEtape = useRef<HTMLDivElement>(null);
  const [essaiSuivant, setEssaiSuivant] = useState(0);
  const etapeAffichee = useRef(currentStep);
  useEffect(() => {
    if (essaiSuivant === 0) return;
    const champ = zoneEtape.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (champ ?? zoneEtape.current?.querySelector<HTMLElement>('[role="alert"]'))?.focus();
  }, [essaiSuivant]);
  useEffect(() => {
    if (etapeAffichee.current === currentStep) return;
    etapeAffichee.current = currentStep;
    zoneEtape.current?.querySelector<HTMLElement>('h2')?.focus();
  }, [currentStep]);

  const [formData, setFormData] = useState(aapExistant ? formulaireDepuisAap(aapExistant) : FORMULAIRE_VIDE);

  const handleSectorChange = (sector: string) => {
    setFormData((prev) => ({
      ...prev,
      sectorsTargeted: prev.sectorsTargeted.includes(sector)
        ? prev.sectorsTargeted.filter((s) => s !== sector)
        : [...prev.sectorsTargeted, sector],
    }));
  };

  const handleTerritoryChange = (territory: string) => {
    setFormData((prev) => ({
      ...prev,
      territoriesEligible: prev.territoriesEligible.includes(territory)
        ? prev.territoriesEligible.filter((t) => t !== territory)
        : [...prev.territoriesEligible, territory],
    }));
  };

  // Contrôle de l'étape (aapFormulaire.ts, plan niveau A, lot 3.4) : chaque message s'affiche sous son champ
  const handleNext = () => {
    const trouvees = erreursEtape(currentStep, formData);
    setErreurs(trouvees);
    if (Object.keys(trouvees).length === 0) {
      setError('');
      setCurrentStep((prev) => prev + 1);
      window.scrollTo(0, 0);
    } else {
      setError('Corrigez les champs signalés.');
      setEssaiSuivant((n) => n + 1);
    }
  };

  const handleBack = () => {
    setCurrentStep((prev) => prev - 1);
    window.scrollTo(0, 0);
  };

  const nomDuFinanceur = async (): Promise<string> => {
    if (!currentUser || !userProfile) throw new Error('Non authentifié');
    const financeurProfileDoc = await getDoc(doc(db, 'financeurProfiles', currentUser.uid));
    return financeurProfileDoc.data()?.organisationName || userProfile.email || 'Financeur';
  };

  const handleSaveDraft = async () => {
    setError('');
    setLoading(true);

    try {
      if (!currentUser || !userProfile) throw new Error('Non authentifié');
      const aapData = donneesDepuisFormulaire(formData);

      if (aapExistant?.id) {
        // Modification : l'appel garde son statut (brouillon ou publié) ; par le financeur, il repasse « Proposée »
        // (brouillon : sans le commentaire « à valider avant publication », relecture du 2026-12-01, problème 3)
        await aapService.updateAap(
          aapExistant.id,
          aapData,
          userProfile.userType !== 'admin',
          aapExistant.status === 'draft',
        );
        annoncer(userProfile.userType === 'admin' ? 'Appel mis à jour' : A_VALIDER);
        navigate(`/aap/${aapExistant.id}`);
        return;
      }

      const aapId = await aapService.createAap(currentUser.uid, await nomDuFinanceur(), aapData);

      annoncer('AAP sauvegardé en brouillon');
      navigate(`/aap/${aapId}`);
    } catch (err) {
      setError(messageErreur(err, 'Erreur lors de la sauvegarde'));
    } finally {
      setLoading(false);
    }
  };

  const handlePublish = async () => {
    setError('');
    setLoading(true);

    try {
      if (!currentUser || !userProfile) throw new Error('Non authentifié');
      const aapData = donneesDepuisFormulaire(formData);

      if (aapExistant?.id) {
        // Modification : mise à jour, puis publication seulement d'un brouillon (un appel déjà publié garde sa date
        // de publication)
        const revalider = userProfile.userType !== 'admin';
        await aapService.updateAap(aapExistant.id, aapData, revalider);
        if (aapExistant.status === 'draft') {
          // Publication par l'administrateur : elle vaut validation, même bloc que ManageAAPsPage (relecture du
          // 2026-11-25) ; sans lui, le brouillon d'un financeur restait « Proposée », invisible malgré « Appel publié »
          if (!revalider) {
            await updateDoc(doc(db, 'aap', aapExistant.id), {
              validation: {
                statut: 'validee',
                commentaire: '',
                date: new Date().toISOString().slice(0, 10),
                par: RELECTEUR_HUMAIN,
              },
            });
          }
          await aapService.publishAap(aapExistant.id, revalider);
          await journaliser(currentUser.uid, userProfile.userType, 'appel', aapExistant.id, formData.title);
        }
        annoncer(revalider ? A_VALIDER : aapExistant.status === 'draft' ? 'Appel publié' : 'Appel mis à jour');
        navigate(`/aap/${aapExistant.id}`);
        return;
      }

      const aapId = await aapService.createAap(currentUser.uid, await nomDuFinanceur(), aapData);
      await aapService.publishAap(aapId, true);
      await journaliser(currentUser.uid, userProfile.userType, 'appel', aapId, formData.title);

      annoncer(A_VALIDER);
      navigate(`/mes-aap`);
    } catch (err) {
      setError(messageErreur(err, 'Erreur lors de la publication'));
    } finally {
      setLoading(false);
    }
  };

  const renderStep = () => {
    switch (currentStep) {
      case 0:
        return (
          <div className="space-y-6">
            <h2 tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">
              Informations principales
            </h2>

            <Input
              label="Titre de l'appel à projets"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              error={erreurs.title}
              required
              helperText="Minimum 10 caractères"
            />

            <Textarea
              label="Description complète"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              error={erreurs.description}
              required
              helperText="Décrivez les objectifs et le contexte de l'appel à projets (minimum 100 caractères)"
              rows={8}
            />

            <Input
              label="Lien externe (optionnel)"
              type="url"
              value={formData.externalUrl}
              onChange={(e) => setFormData({ ...formData, externalUrl: e.target.value })}
              error={erreurs.externalUrl}
              helperText="URL vers la page officielle de l'AAP"
            />
          </div>
        );

      case 1:
        return (
          <div className="space-y-6">
            <h2 tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">
              Critères d'éligibilité
            </h2>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Secteurs ciblés <span className="text-error-600">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto border rounded-lg p-4">
                {SECTEURS.map((secteur) => (
                  <label key={secteur.value} className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      checked={formData.sectorsTargeted.includes(secteur.value)}
                      onChange={() => handleSectorChange(secteur.value)}
                      className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span className="text-sm text-gray-700">{secteur.label}</span>
                  </label>
                ))}
              </div>
              {erreurs.sectorsTargeted && <p className="mt-1 text-sm text-error-600">{erreurs.sectorsTargeted}</p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Territoires éligibles <span className="text-error-600">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2 max-h-64 overflow-y-auto border rounded-lg p-4">
                {REGIONS.map((region) => (
                  <label key={region.value} className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      checked={formData.territoriesEligible.includes(region.value)}
                      onChange={() => handleTerritoryChange(region.value)}
                      className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                    />
                    <span className="text-sm text-gray-700">{region.label}</span>
                  </label>
                ))}
              </div>
              {erreurs.territoriesEligible && (
                <p className="mt-1 text-sm text-error-600">{erreurs.territoriesEligible}</p>
              )}
            </div>

            <Textarea
              label="Critères d'éligibilité détaillés"
              value={formData.eligibilityCriteria}
              onChange={(e) => setFormData({ ...formData, eligibilityCriteria: e.target.value })}
              helperText="Détaillez les conditions d'éligibilité des porteurs de projets"
              rows={4}
            />

            <Textarea
              label="Critères d'évaluation"
              value={formData.evaluationCriteria}
              onChange={(e) => setFormData({ ...formData, evaluationCriteria: e.target.value })}
              helperText="Sur quels critères les projets seront-ils évalués ?"
              rows={4}
            />
          </div>
        );

      case 2:
        return (
          <div className="space-y-6">
            <h2 tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">
              Budget et calendrier
            </h2>

            <div className="grid md:grid-cols-3 gap-4">
              <Input
                label="Budget minimum (€)"
                type="number"
                value={formData.budgetMin}
                onChange={(e) => setFormData({ ...formData, budgetMin: e.target.value })}
                error={erreurs.budgetMin}
                helperText="Montant minimum par projet"
                min="0"
              />

              <Input
                label="Budget maximum (€)"
                type="number"
                value={formData.budgetMax}
                onChange={(e) => setFormData({ ...formData, budgetMax: e.target.value })}
                error={erreurs.budgetMax}
                helperText="Montant maximum par projet"
                min="0"
              />

              <Input
                label="Budget total (€)"
                type="number"
                value={formData.budgetTotal}
                onChange={(e) => setFormData({ ...formData, budgetTotal: e.target.value })}
                error={erreurs.budgetTotal}
                helperText="Budget total de l'AAP"
                min="0"
              />
            </div>

            <Input
              label="Date limite de candidature"
              type="date"
              value={formData.deadline}
              onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
              error={erreurs.deadline}
              required
              helperText="Date limite de dépôt des candidatures"
              min={new Date().toISOString().split('T')[0]}
            />
          </div>
        );

      case 3:
        return (
          <div className="space-y-6">
            <h2 tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">
              Contact et informations complémentaires
            </h2>

            <Input
              label="Email de contact"
              type="email"
              value={formData.contactEmail}
              onChange={(e) => setFormData({ ...formData, contactEmail: e.target.value })}
              error={erreurs.contactEmail}
              required
              helperText="Email pour les questions des porteurs de projets"
            />

            <Input
              label="Téléphone de contact"
              type="tel"
              value={formData.contactPhone}
              onChange={(e) => setFormData({ ...formData, contactPhone: e.target.value })}
              helperText="Téléphone (optionnel)"
            />

            <Input
              label="Tags"
              value={formData.tags}
              onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
              helperText="Mots-clés séparés par des virgules (ex: innovation, startup, IA)"
            />
          </div>
        );

      case 4:
        return (
          <div className="space-y-6">
            <h2 tabIndex={-1} className="text-2xl font-bold text-gray-900 focus:outline-none">
              Vérification
            </h2>

            <div className="bg-gray-50 rounded-lg p-6 space-y-4">
              <div>
                <h3 className="font-semibold text-gray-900">Titre</h3>
                <p className="text-gray-700">{formData.title}</p>
              </div>

              <div>
                <h3 className="font-semibold text-gray-900">Description</h3>
                <p className="text-gray-700">{formData.description}</p>
              </div>

              <div>
                <h3 className="font-semibold text-gray-900">Secteurs ciblés</h3>
                <div className="flex flex-wrap gap-2 mt-2">
                  {formData.sectorsTargeted.map((sector) => (
                    <span key={sector} className="badge-primary">
                      {SECTEURS.find((s) => s.value === sector)?.label}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="font-semibold text-gray-900">Territoires</h3>
                <div className="flex flex-wrap gap-2 mt-2">
                  {formData.territoriesEligible.map((territory) => (
                    <span key={territory} className="badge-gray">
                      {REGIONS.find((r) => r.value === territory)?.label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                {formData.budgetMin && (
                  <div>
                    <h3 className="font-semibold text-gray-900">Budget min</h3>
                    <p className="text-gray-700">{parseFloat(formData.budgetMin).toLocaleString()}€</p>
                  </div>
                )}

                {formData.budgetMax && (
                  <div>
                    <h3 className="font-semibold text-gray-900">Budget max</h3>
                    <p className="text-gray-700">{parseFloat(formData.budgetMax).toLocaleString()}€</p>
                  </div>
                )}
              </div>

              <div>
                <h3 className="font-semibold text-gray-900">Date limite</h3>
                {/* Jour saisi (minuit UTC) lu en UTC (relecture du 2026-11-25, constat 4 : la veille outre-mer) */}
                <p className="text-gray-700">{formatDateCloture(new Date(formData.deadline))}</p>
              </div>

              <div>
                <h3 className="font-semibold text-gray-900">Contact</h3>
                <p className="text-gray-700">{formData.contactEmail}</p>
                {formData.contactPhone && <p className="text-gray-700">{formData.contactPhone}</p>}
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="container mx-auto px-4 max-w-4xl">
        {/* Header */}
        <div className="mb-8">
          <button
            onClick={() => navigate('/mes-aap')}
            className="text-gray-600 hover:text-gray-900 flex items-center gap-2 mb-4"
          >
            <ArrowLeft className="h-4 w-4" />
            Retour à mes AAP
          </button>
          <h1 className="text-3xl font-bold text-gray-900">
            {aapExistant ? "Modifier l'appel à projets" : 'Créer un nouvel appel à projets'}
          </h1>
        </div>

        {/* Stepper */}
        <Stepper steps={STEPS} currentStep={currentStep} />

        {/* Form */}
        <div ref={zoneEtape} className="bg-white rounded-lg shadow-md p-8">
          {error && (
            <div
              role="alert"
              tabIndex={-1}
              className="mb-6 p-4 bg-error-50 border border-error-200 rounded-lg text-error-700"
            >
              {error}
            </div>
          )}

          {renderStep()}

          {/* Navigation */}
          <div className="flex justify-between mt-8 pt-6 border-t">
            <div>
              {currentStep > 0 && (
                <Button variant="secondary" onClick={handleBack}>
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Précédent
                </Button>
              )}
            </div>

            <div className="flex gap-3">
              <Button variant="secondary" onClick={handleSaveDraft} loading={loading}>
                <Save className="mr-2 h-4 w-4" />
                Sauvegarder en brouillon
              </Button>

              {currentStep < STEPS.length - 1 ? (
                <Button onClick={handleNext}>
                  Suivant
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              ) : (
                <Button onClick={handlePublish} loading={loading}>
                  {aapExistant && aapExistant.status !== 'draft' ? 'Enregistrer les modifications' : "Publier l'AAP"}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
