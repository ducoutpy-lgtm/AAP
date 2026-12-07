import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { Search, Target, TrendingUp, Shield, Zap, Users, Building2, Landmark } from 'lucide-react';
import { db } from '../../config/firebase';
import { STRIPE_PLANS } from '../../config/stripe'; // seule source des montants (financeur-vendable, 2026-10-21)
import { BandeauChiffres, DiagnosticAccueil, type LectureVitrine } from '../../components/diagnostic/DiagnosticAccueil';
import type { Vitrine } from '../../utils/diagnostic';

// Accueil (navigation-et-pages-publiques, 2026-10-20) : l'en-tête et le pied de page viennent du gabarit commun ; le
// choix du profil se fait dès le premier écran (retour de Monsieur DUCOUT). Depuis le 2026-11-27 (diagnostic-public) :
// diagnostic sans compte en haut de page ; l'accès administrateur est passé dans le pied de page.
const PROFILS = [
  { icone: Building2, titre: 'Je cherche des financements', texte: 'Établissement sanitaire ou médico-social, association, collectivité : trouvez les appels qui vous concernent et candidatez.', lien: '/signup?type=porteur', bouton: 'Créer mon compte candidat' },
  { icone: Landmark, titre: 'Je finance des projets', texte: 'ARS, caisse, fondation, collectivité, entreprise : publiez vos appels et recevez les candidatures.', lien: '/signup?type=financeur', bouton: 'Créer mon compte financeur' },
];

export default function LandingPage() {
  // Une seule lecture par affichage, celle du document public de la vitrine : le bandeau et le diagnostic en sont
  // calculés (décision D3), sans lecture de la collection aap
  const [lecture, setLecture] = useState<LectureVitrine>({ etat: 'en-cours' });
  const lue = useRef(false);
  useEffect(() => {
    // React.StrictMode (main.tsx) lance deux fois cet effet en développement : sans cette garde, deux lectures
    if (lue.current) return;
    lue.current = true;
    getDoc(doc(db, 'statistiquesPubliques', 'vitrine'))
      .then((s) => setLecture(s.exists() ? { etat: 'lue', vitrine: s.data() as Vitrine } : { etat: 'echec' }))
      .catch((err) => {
        console.error('Vitrine non lue :', err);
        setLecture({ etat: 'echec' });
      });
  }, []);

  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section : diagnostic sans compte */}
      <section className="py-16 bg-gradient-to-br from-primary-50 to-secondary-50">
        <div className="container mx-auto px-4">
          <div className="max-w-4xl mx-auto text-center">
            <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-6">
              Quels appels à projets pour votre établissement ?
            </h1>
            <p className="text-xl text-gray-600 mb-6">
              Trois réponses, vingt secondes, sans compte : nous vous montrons les appels ouverts en santé et médico-social qui concernent votre structure.
            </p>
            {lecture.etat === 'lue' && <BandeauChiffres vitrine={lecture.vitrine} />}
          </div>
          <DiagnosticAccueil lecture={lecture} />
          <div className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto mt-10">
            {PROFILS.map(p => {
              const Icone = p.icone;
              return (
                <div key={p.titre} className="bg-white rounded-lg shadow-md p-6 flex flex-col text-left">
                  <Icone className="h-10 w-10 text-primary-600 mb-3" />
                  <h2 className="text-xl font-semibold text-gray-900 mb-2">{p.titre}</h2>
                  <p className="text-gray-600 text-sm flex-1">{p.texte}</p>
                  <Link to={p.lien} className="mt-5 inline-block text-center bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg font-medium">
                    {p.bouton}
                  </Link>
                </div>
              );
            })}
          </div>
          <p className="text-center mt-8">
            {/* Carte publique des appels ouverts par région (carte-des-appels, 2026-12-07) */}
            <Link to="/carte" className="text-primary-700 font-medium hover:underline">
              Carte des appels ouverts par région
            </Link>
          </p>
          <p className="text-center text-sm text-gray-600 mt-6">
            Déjà un compte ? <Link to="/login" className="text-primary-600 hover:underline">Se connecter</Link>
          </p>
        </div>
      </section>

      {/* Problem Statement */}
      <section className="py-16 bg-white">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Le problème
            </h2>
            <p className="text-lg text-gray-600">
              Les appels à projets sont dispersés sur des dizaines de sites web différents (ministères, agences, fondations, entreprises).
              Cette fragmentation rend la recherche complexe et chronophage pour les porteurs de projets, et complique la gestion pour les financeurs.
            </p>
          </div>
        </div>
      </section>

      {/* Features for Porteurs */}
      <section className="py-16 bg-gray-50">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Pour les porteurs de projets
            </h2>
            <p className="text-lg text-gray-600">
              Gagnez du temps et maximisez vos chances de financement
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            <div className="bg-white p-6 rounded-lg shadow-sm">
              <Search className="h-12 w-12 text-primary-600 mb-4" />
              <h3 className="text-xl font-semibold mb-2">Recherche centralisée</h3>
              <p className="text-gray-600">
                Trouvez tous les AAP pertinents en un seul endroit avec des filtres avancés
              </p>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-sm">
              <Zap className="h-12 w-12 text-primary-600 mb-4" />
              <h3 className="text-xl font-semibold mb-2">Alertes personnalisées</h3>
              <p className="text-gray-600">
                Chaque lundi, un courriel avec les nouveaux appels qui correspondent à votre structure et à vos recherches sauvegardées.
              </p>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-sm">
              <Target className="h-12 w-12 text-primary-600 mb-4" />
              <h3 className="text-xl font-semibold mb-2">Candidature et suivi</h3>
              <p className="text-gray-600">
                Candidatez sur le site officiel du financeur et suivez tous vos dossiers au même endroit.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Features for Financeurs */}
      <section className="py-16 bg-white">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Pour les financeurs
            </h2>
            <p className="text-lg text-gray-600">
              Simplifiez la gestion de vos appels à projets et candidatures
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            <div className="bg-gray-50 p-6 rounded-lg">
              <Shield className="h-12 w-12 text-secondary-600 mb-4" />
              <h3 className="text-xl font-semibold mb-2">Publication simplifiée</h3>
              <p className="text-gray-600">
                Publiez et gérez vos AAP facilement avec notre interface intuitive
              </p>
            </div>

            <div className="bg-gray-50 p-6 rounded-lg">
              <TrendingUp className="h-12 w-12 text-secondary-600 mb-4" />
              <h3 className="text-xl font-semibold mb-2">Candidatures en colonnes</h3>
              <p className="text-gray-600">
                Chaque dossier reçu avance d'une colonne à l'autre : reçu, en examen, présélectionné, accepté, refusé
              </p>
            </div>

            <div className="bg-gray-50 p-6 rounded-lg">
              <Users className="h-12 w-12 text-secondary-600 mb-4" />
              <h3 className="text-xl font-semibold mb-2">Chiffres réels</h3>
              <p className="text-gray-600">
                Vues de vos appels, candidatures reçues, taux d'acceptation : comptés dans l'application, pas estimés
              </p>
            </div>
          </div>
          <p className="text-center mt-8">
            <Link to="/financeurs" className="text-secondary-600 font-medium hover:underline">Tout savoir pour les financeurs</Link>
          </p>
        </div>
      </section>

      {/* Pricing */}
      <section className="py-16 bg-gray-50">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">
              Tarifs simples et transparents
            </h2>
            <p className="text-lg text-gray-600">
              14 jours d'essai gratuit, sans engagement
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
            {/* Porteur Pricing */}
            <div className="bg-white rounded-lg shadow-md p-8">
              <h3 className="text-2xl font-bold mb-2">Candidat (établissement, association)</h3>
              <div className="mb-6">
                <span className="text-4xl font-bold">{STRIPE_PLANS.porteur.monthly.amount.toLocaleString('fr-FR')}€</span>
                <span className="text-gray-600">/mois</span>
              </div>
              <ul className="space-y-3 mb-8">
                <li className="flex items-start">
                  <span className="text-success-500 mr-2" aria-hidden="true">✓</span>
                  <span>Recherche illimitée d'AAP</span>
                </li>
                <li className="flex items-start">
                  <span className="text-success-500 mr-2" aria-hidden="true">✓</span>
                  <span>Alertes personnalisées</span>
                </li>
                <li className="flex items-start">
                  <span className="text-success-500 mr-2" aria-hidden="true">✓</span>
                  <span>Candidatures en ligne</span>
                </li>
                <li className="flex items-start">
                  <span className="text-success-500 mr-2" aria-hidden="true">✓</span>
                  <span>Dossier pré-rempli depuis votre PDF</span>
                </li>
                <li className="flex items-start">
                  <span className="text-success-500 mr-2" aria-hidden="true">✓</span>
                  <span>Suivi des candidatures</span>
                </li>
              </ul>
              <p className="text-sm text-gray-500 text-center mt-4">
                ou {STRIPE_PLANS.porteur.annual.amount.toLocaleString('fr-FR')}€/an (2 mois offerts)
              </p>
            </div>

            {/* Financeur Pricing */}
            <div className="bg-white rounded-lg shadow-md p-8 border-2 border-primary-600">
              <div className="inline-block bg-primary-600 text-white px-3 py-1 rounded-full text-sm font-medium mb-2">
                Populaire
              </div>
              <h3 className="text-2xl font-bold mb-2">Financeur</h3>
              <div className="mb-6">
                <span className="text-4xl font-bold">{STRIPE_PLANS.financeur.monthly.amount.toLocaleString('fr-FR')}€</span>
                <span className="text-gray-600">/mois</span>
              </div>
              <ul className="space-y-3 mb-8">
                <li className="flex items-start">
                  <span className="text-success-500 mr-2" aria-hidden="true">✓</span>
                  <span>Publication d'AAP illimitée</span>
                </li>
                <li className="flex items-start">
                  <span className="text-success-500 mr-2" aria-hidden="true">✓</span>
                  <span>Gestion des candidatures</span>
                </li>
                <li className="flex items-start">
                  <span className="text-success-500 mr-2" aria-hidden="true">✓</span>
                  <span>Candidatures en colonnes, évaluation</span>
                </li>
                <li className="flex items-start">
                  <span className="text-success-500 mr-2" aria-hidden="true">✓</span>
                  <span>Statistiques réelles</span>
                </li>
                <li className="flex items-start">
                  <span className="text-success-500 mr-2" aria-hidden="true">✓</span>
                  <span>Support prioritaire</span>
                </li>
              </ul>
              <p className="text-sm text-gray-500 text-center mt-4">
                ou {STRIPE_PLANS.financeur.annual.amount.toLocaleString('fr-FR')}€/an (2 mois offerts)
              </p>
              <p className="text-xs text-gray-500 text-center mt-2">
                Tarifs provisoires, paiement en ligne non ouvert pendant la période de test
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Final */}
      <section className="py-16 bg-primary-600">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl font-bold text-white mb-4">
            Prêt à commencer ?
          </h2>
          <p className="text-xl text-white mb-8">
            Quatorze jours d'essai gratuit, sans carte bancaire
          </p>
          <Link to="/signup" className="inline-block bg-white text-primary-700 hover:bg-primary-50 px-6 py-3 rounded-lg font-medium">
            Créer mon compte
          </Link>
        </div>
      </section>

    </div>
  );
}
