// Parcours d'intégration après l'inscription (changement parcours-integration, 2026-10-20, point 1 du relevé
// helloDarwin) : un écran d'accueil puis trois écrans courts (structure, détails, offre). Les réponses deviennent le
// profil ; le formulaire long reste disponible sur /profil pour compléter le reste plus tard.
// Après un diagnostic de l'accueil (changement diagnostic-public, décisions D4 à D6, 2026-11-27) : un seul écran pour
// un candidat, ses trois réponses étant déjà connues ; pas d'écran d'offres (l'essai démarre à la création du compte).
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { doc, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import { Target } from 'lucide-react';
import { db } from '../../config/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Stepper } from '../../components/ui/Stepper';
import { TRIAL_DAYS } from '../../config/stripe';
import { GrilleOffres } from '../../components/offres/GrilleOffres';
import { libelleTerritoire } from '../../utils/territoires';
import type { UserType } from '../../types';
import type { ReponsesDiagnostic } from '../../utils/diagnostic';
import {
  BUDGETS,
  effacerReponsesDiagnostic,
  etapeComplete,
  FORMES_JURIDIQUES,
  PARCOURS_VIDE,
  profilFinanceurDepuisParcours,
  profilPorteurDepuisDiagnostic,
  profilPorteurDepuisParcours,
  PUBLICS,
  reponsesDiagnosticGardees,
  regionDepuisCodePostal,
  SECTEURS_FINANCES,
  TAILLES,
  TYPES_ETABLISSEMENT,
  TYPES_ORGANISATION,
  type FormulaireParcours,
  type Option,
} from './parcours';
import { messageErreur } from '../../utils/erreurs';
import { noterFinDuParcours } from '../../utils/finDuParcours';
import { PARAM_POUR_MA_STRUCTURE } from '../../utils/diagnostic';

const ETAPES = [
  { label: 'Votre structure', description: 'Qui portera le projet ?' },
  { label: 'Vos détails', description: 'Pour cibler les appels' },
  { label: 'Votre offre', description: 'Essai gratuit ou abonnement' },
];

// Rappel des réponses reprises (texte de la section 5 du brief diagnostic-public) ; une région inconnue de
// l'application (code postal 98000 par exemple) est dite telle quelle plutôt que laissée vide.
// [À VALIDER — Monsieur DUCOUT] : « région non reconnue » n'est pas au brief pour cet écran (l'accueil dit « région non
// reconnue, appels nationaux seulement », mais la recherche ouverte ensuite n'a pas de filtre de territoire).
function rappelDiagnostic(r: ReponsesDiagnostic): string {
  const libelle = (options: Option[], v: string) => options.find((o) => o.value === v)?.label ?? v;
  const region = regionDepuisCodePostal(r.codePostal);
  const type = libelle(
    TYPES_ETABLISSEMENT.flatMap((g) => g.options),
    r.type,
  );
  return `Nous avons repris vos réponses : ${type}, ${libelle(FORMES_JURIDIQUES, r.statut)}, ${
    region ? libelleTerritoire(region) : 'région non reconnue'
  }. Il manque le nom de votre structure.`;
}

// roleInitial absent = compte sans document utilisateur (connexion Google) : le rôle est demandé à l'accueil
export default function ParcoursIntegrationPage({ roleInitial }: { roleInitial?: 'porteur' | 'financeur' }) {
  const { currentUser, creerDocumentUtilisateur, refreshUserProfile } = useAuth();
  const navigate = useNavigate();
  const [ecran, setEcran] = useState(0); // 0 = accueil, 1 à 3 = étapes
  const [cguAcceptees, setCguAcceptees] = useState(false);
  // Réponses du diagnostic, lues une fois : un compte financeur n'en a pas l'usage (le diagnostic décrit un candidat)
  const [diagnostic] = useState(() => (roleInitial === 'financeur' ? null : reponsesDiagnosticGardees()));
  // Compte Google sans rôle après un diagnostic : « Candidat » présélectionné, le choix « Financeur » reste offert.
  // [À VALIDER — Monsieur DUCOUT] : autre lecture possible, écran unique réservé à un compte déjà candidat.
  const [role, setRole] = useState<'porteur' | 'financeur' | ''>(roleInitial ?? (diagnostic ? 'porteur' : ''));
  const [f, setF] = useState<FormulaireParcours>(PARCOURS_VIDE);
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState('');
  // Écritures déjà faites par un essai précédent de cette page (second tour, relecture du lot « règles et dates »,
  // problème 4) : les règles n'acceptent qu'une fois la création du document users et l'acceptation des CGU. Après une
  // relecture du profil en échec, le nouvel essai les réécrivait, était refusé, et la personne restait bloquée
  const dejaEcrit = useRef({ document: false, cgu: false });

  const champ = <K extends keyof FormulaireParcours>(cle: K, valeur: FormulaireParcours[K]) =>
    setF((prev) => ({ ...prev, [cle]: valeur }));
  const basculer = (cle: 'publics' | 'secteurs', valeur: string) =>
    setF((prev) => ({
      ...prev,
      [cle]: prev[cle].includes(valeur) ? prev[cle].filter((v) => v !== valeur) : [...prev[cle], valeur],
    }));

  const region = regionDepuisCodePostal(f.codePostal);
  const roleChoisi = role as UserType;
  const modeDiagnostic = diagnostic !== null && role === 'porteur';

  // Enregistre le profil (et le document utilisateur s'il manque), puis ouvre la destination
  const terminer = async (destination: string) => {
    if (!currentUser || !role) return;
    setErreur('');
    setEnregistrement(true);
    try {
      if (!roleInitial && !dejaEcrit.current.document) {
        await creerDocumentUtilisateur(role);
        dejaEcrit.current.document = true;
      }
      const email = currentUser.email ?? '';
      let arrivee = destination;
      if (role === 'porteur') {
        // Après un diagnostic : profil tiré des réponses, date du diagnostic posée par le serveur (décision D6) ;
        // arrivée sur la recherche filtrée selon ce profil, avec la marque de première arrivée (hors de l'adresse)
        const profil =
          modeDiagnostic && diagnostic
            ? {
                ...profilPorteurDepuisDiagnostic(diagnostic, f.nom, currentUser.uid, email),
                diagnosticLe: serverTimestamp(),
              }
            : profilPorteurDepuisParcours(f, currentUser.uid, email);
        await setDoc(doc(db, 'porteurProfiles', currentUser.uid), { ...profil, updatedAt: Timestamp.now() });
        if (modeDiagnostic) {
          // Mêmes filtres que le diagnostic (décision de Monsieur DUCOUT du 2026-11-27) : la recherche s'ouvre sur les
          // appels qu'il a annoncés, filtre retirable pour élargir
          arrivee = `/aap/search?${PARAM_POUR_MA_STRUCTURE}=1`;
        }
      } else {
        await setDoc(doc(db, 'financeurProfiles', currentUser.uid), {
          ...profilFinanceurDepuisParcours(f, currentUser.uid, email),
          updatedAt: Timestamp.now(),
        });
      }
      if (!dejaEcrit.current.cgu) {
        await setDoc(
          doc(db, 'users', currentUser.uid),
          // Date d'acceptation des CGU du serveur, seule valeur que la règle accepte (relecture du 2026-12-01, constat 9)
          { profileComplete: true, cguAccepteLe: serverTimestamp() },
          { merge: true },
        );
        dejaEcrit.current.cgu = true;
      }
      // Réponses du diagnostic effacées une fois le profil enregistré (décision D4) ; gardées si l'écriture échoue
      effacerReponsesDiagnostic();
      // Marque lue par CompleteProfile, monté de nouveau après la navigation (tâche 6.2)
      noterFinDuParcours();
      await refreshUserProfile();
      // L'arrivée remplace l'entrée du parcours dans l'historique : un retour arrière ne rouvre pas le parcours d'un profil
      // devenu complet (constat C9 du 2026-11-27 : dans les 10 secondes de la marque, rien ne le renvoyait ailleurs)
      navigate(arrivee, { replace: true, ...(modeDiagnostic ? { state: { premiereArrivee: true } } : {}) });
    } catch (err) {
      setErreur(messageErreur(err, "Erreur lors de l'enregistrement"));
    } finally {
      setEnregistrement(false);
    }
  };

  const tableauDeBord = role === 'financeur' ? '/dashboard/financeur' : '/dashboard/porteur';

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="container mx-auto px-4 max-w-3xl">
        <div className="text-center mb-8">
          <Target className="h-12 w-12 text-primary-600 mx-auto mb-4" />
          {ecran === 0 ? (
            <>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Bienvenue sur AAP Santé</h1>
              {modeDiagnostic && diagnostic ? (
                <p className="text-gray-600">{rappelDiagnostic(diagnostic)}</p>
              ) : (
                <p className="text-gray-600">
                  Trois questions courtes pour trouver les appels à projets faits pour votre structure.
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-gray-500">Étape {ecran} sur 3</p>
          )}
        </div>

        <div className="bg-white rounded-lg shadow-md p-8">
          {ecran > 0 && <Stepper steps={ETAPES} currentStep={ecran - 1} />}

          {erreur && (
            <div role="alert" className="mb-6 p-4 bg-error-50 border border-error-200 rounded-lg text-error-700">
              {erreur}
            </div>
          )}

          {ecran === 0 && (
            <div className="space-y-6">
              {!roleInitial && (
                <div>
                  <p className="block text-sm font-medium text-gray-700 mb-2">
                    Je suis <span className="text-error-600">*</span>
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {(
                      [
                        ['porteur', 'Candidat', 'établissement, association, collectivité qui répond aux appels'],
                        ['financeur', 'Financeur', 'ARS, fondation, collectivité, entreprise qui publie des appels'],
                      ] as const
                    ).map(([v, titre, sous]) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setRole(v)}
                        className={`p-4 border-2 rounded-lg text-center transition-all ${
                          role === v
                            ? 'border-primary-600 bg-primary-50 text-primary-700'
                            : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <div className="font-semibold">{titre}</div>
                        <div className="text-xs text-gray-600 mt-1">{sous}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {/* Après un diagnostic, seul le nom manque ; la ville se complète dans Mon profil (décision D5) */}
              {modeDiagnostic && (
                <Input
                  label="Nom de la structure"
                  value={f.nom}
                  onChange={(e) => champ('nom', e.target.value)}
                  required
                />
              )}
              <label className="flex items-start gap-3 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={cguAcceptees}
                  onChange={(e) => setCguAcceptees(e.target.checked)}
                  className="mt-1 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                />
                <span>
                  J'accepte les{' '}
                  <Link to="/cgu" target="_blank" className="text-primary-600 hover:underline">
                    conditions générales d'utilisation
                  </Link>{' '}
                  et la{' '}
                  <Link to="/confidentialite" target="_blank" className="text-primary-600 hover:underline">
                    politique de confidentialité
                  </Link>
                  . <span className="text-error-600">*</span>
                </span>
              </label>
              <div className="flex justify-end">
                {/* [À VALIDER — Monsieur DUCOUT] : le brief ne donne pas le bouton de cet écran ; « Voir mes appels » est
                    repris du bouton de l'accueil */}
                {modeDiagnostic ? (
                  <Button
                    onClick={() => terminer('/aap/search')}
                    loading={enregistrement}
                    disabled={!cguAcceptees || f.nom.trim() === ''}
                  >
                    Voir mes appels
                  </Button>
                ) : (
                  <Button onClick={() => setEcran(1)} disabled={!cguAcceptees || !role}>
                    Commencer
                  </Button>
                )}
              </div>
            </div>
          )}

          {ecran === 1 && (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold text-gray-900">
                {role === 'financeur' ? 'Qui finance ?' : 'Qui portera le projet ?'}
              </h2>
              <Input
                label={role === 'financeur' ? "Nom de l'organisation" : 'Nom de la structure'}
                value={f.nom}
                onChange={(e) => champ('nom', e.target.value)}
                required
              />
              <Select
                label={role === 'financeur' ? "Type d'organisation" : 'Forme juridique'}
                value={f.forme}
                onChange={(e) => champ('forme', e.target.value)}
                options={role === 'financeur' ? TYPES_ORGANISATION : FORMES_JURIDIQUES}
                required
              />
              <div className="grid md:grid-cols-2 gap-4">
                <Input label="Ville" value={f.ville} onChange={(e) => champ('ville', e.target.value)} required />
                <Input
                  label="Code postal"
                  value={f.codePostal}
                  onChange={(e) => champ('codePostal', e.target.value)}
                  maxLength={5}
                  inputMode="numeric"
                  required
                  helperText={region ? `Région : ${libelleTerritoire(region)}` : 'La région est déduite du code postal'}
                />
              </div>
            </div>
          )}

          {ecran === 2 && role === 'porteur' && (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold text-gray-900">Votre établissement</h2>
              <div className="w-full">
                <label htmlFor="type-etablissement" className="block text-sm font-medium text-gray-700 mb-1">
                  Type d'établissement <span className="text-error-600">*</span>
                </label>
                <select
                  id="type-etablissement"
                  value={f.typeEtablissement}
                  onChange={(e) => champ('typeEtablissement', e.target.value)}
                  className="input-field"
                >
                  <option value="">Sélectionnez une option</option>
                  {TYPES_ETABLISSEMENT.map((g) => (
                    <optgroup key={g.groupe} label={g.groupe}>
                      {g.options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <Select
                  label="Taille (équivalents temps plein)"
                  value={f.taille}
                  onChange={(e) => champ('taille', e.target.value)}
                  options={TAILLES}
                />
                <Select
                  label="Budget annuel"
                  value={f.budget}
                  onChange={(e) => champ('budget', e.target.value)}
                  options={BUDGETS}
                />
              </div>
              <div>
                <p className="block text-sm font-medium text-gray-700 mb-2">Publics accueillis (facultatif)</p>
                <div className="grid grid-cols-2 gap-2">
                  {PUBLICS.map((p) => (
                    <label key={p.value} className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        checked={f.publics.includes(p.value)}
                        onChange={() => basculer('publics', p.value)}
                        className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <span className="text-sm text-gray-700">{p.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {ecran === 2 && role === 'financeur' && (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold text-gray-900">Votre organisation</h2>
              <div>
                <p className="block text-sm font-medium text-gray-700 mb-2">
                  Secteurs financés <span className="text-error-600">*</span>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {SECTEURS_FINANCES.map((s) => (
                    <label key={s.value} className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        checked={f.secteurs.includes(s.value)}
                        onChange={() => basculer('secteurs', s.value)}
                        className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      <span className="text-sm text-gray-700">{s.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <Input
                  label="Prénom du contact"
                  value={f.prenom}
                  onChange={(e) => champ('prenom', e.target.value)}
                  required
                />
                <Input
                  label="Nom du contact"
                  value={f.nomContact}
                  onChange={(e) => champ('nomContact', e.target.value)}
                  required
                />
              </div>
              <Input
                label="Fonction"
                value={f.fonction}
                onChange={(e) => champ('fonction', e.target.value)}
                helperText="Ex : responsable des appels à projets"
              />
            </div>
          )}

          {ecran === 3 && (
            <div>
              <h2 className="text-xl font-semibold text-gray-900 mb-1">Choisissez votre offre</h2>
              <p className="text-sm text-gray-500 mb-6">
                {TRIAL_DAYS} jours d'essai gratuit, aucune carte bancaire requise. Montants à valider.
              </p>
              <GrilleOffres
                role={role === 'financeur' ? 'financeur' : 'porteur'}
                surEssai={() => terminer(tableauDeBord)}
                surPayant={() => terminer('/abonnement/choisir')}
                chargement={enregistrement}
              />
            </div>
          )}

          {ecran > 0 && (
            <div className="flex justify-between pt-8">
              <Button variant="secondary" onClick={() => setEcran(ecran - 1)} disabled={enregistrement}>
                Retour
              </Button>
              {ecran < 3 && (
                <Button onClick={() => setEcran(ecran + 1)} disabled={!etapeComplete(ecran as 1 | 2, f, roleChoisi)}>
                  Suivant
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
