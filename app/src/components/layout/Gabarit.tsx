// Gabarit commun à toutes les pages (changement navigation-et-pages-publiques, 2026-10-20). Deux habillages d'après le
// compte : public (en-tête, contenu, pied de page) ou connecté avec profil complet (barre latérale repliable façon
// helloDarwin, barre haute, contenu, pied de page). Pourquoi d'après le profil complet : pendant le parcours
// d'intégration, le menu complet n'a pas encore de sens.
import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, LogOut, Menu, Target, UserCircle, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { entreeActive, entreesMenu, tableauDeBord } from './menus';
import { titrePage } from './titres';
import { LimiteErreur } from './LimiteErreur';
import { LoadingSpinner } from '../ui/LoadingSpinner';

const CLE_REPLI = 'aap-menu-replie';

function lireRepli(): boolean {
  try {
    return localStorage.getItem(CLE_REPLI) === '1';
  } catch {
    return false;
  }
}

// Chaque changement de page s'affiche depuis le haut (retour de Monsieur DUCOUT : les pages légales s'ouvraient en bas)
function RemonterEnHaut() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

// Zone de contenu des deux habillages, cible du focus au changement de page
const ID_CONTENU = 'contenu';

// Changement de page annoncé (point 13 de la note du 2026-11-29) : titre de l'onglet d'après l'adresse, et focus sur le
// contenu, sinon il restait sur le lien cliqué et un lecteur d'écran ne disait rien de la nouvelle page. Pas au premier
// affichage (la lecture part alors du haut de la page, comme sur tout site) ni quand seuls les paramètres changent (les
// filtres de la recherche écrivent dans l'adresse). La page précédente est retenue plutôt qu'un drapeau « premier
// passage » : le double passage des effets en développement (StrictMode) ne déplace pas le focus.
function TitreEtFocus() {
  const { pathname } = useLocation();
  const precedente = useRef(pathname);
  useEffect(() => {
    document.title = titrePage(pathname);
    if (precedente.current === pathname) return;
    precedente.current = pathname;
    document.getElementById(ID_CONTENU)?.focus({ preventScroll: true });
  }, [pathname]);
  return null;
}

// Lien d'évitement (note du 2026-11-29, constat 12) : premier arrêt de la touche Tab, invisible tant qu'il n'a pas le
// focus ; il saute l'en-tête et le menu jusqu'au contenu principal. Il place le focus sans suivre l'ancre (relecture du
// 2026-11-29, constat 8) : suivie, elle ajoutait une entrée d'historique sans état, « Retour » revenait sur la même page
// puis ne faisait plus rien, et l'état de navigation lu par le routeur (filtres de la recherche, page demandée avant la
// connexion, confirmation d'envoi) était perdu. L'attribut href reste : sans lui, l'élément ne serait plus un lien
// atteint par la touche Tab.
function LienEvitement() {
  return (
    <a
      href={`#${ID_CONTENU}`}
      onClick={(e) => {
        e.preventDefault();
        document.getElementById(ID_CONTENU)?.focus();
      }}
      className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-primary-700 focus:shadow"
    >
      Aller au contenu
    </a>
  );
}

// Retour : page précédente s'il y en a une, sinon l'accueil ou le tableau de bord
function BoutonRetour({ versDefaut }: { versDefaut: string }) {
  const navigate = useNavigate();
  const retour = () => (window.history.length > 1 ? navigate(-1) : navigate(versDefaut));
  return (
    <button
      type="button"
      onClick={retour}
      className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900"
    >
      <ArrowLeft className="h-4 w-4" />
      Retour
    </button>
  );
}

// Pas de lien « Voir les appels » : la recherche demande un compte (décision de Monsieur DUCOUT du 2026-10-20)
const LIENS_PUBLICS = [
  { libelle: 'Fonctionnalités', adresse: '/fonctionnalites' },
  // Carte publique des appels ouverts par région (carte-des-appels, 2026-12-07)
  { libelle: 'Carte des appels', adresse: '/carte' },
  { libelle: 'Financeurs', adresse: '/financeurs' },
  { libelle: 'Tarifs', adresse: '/tarifs' },
  { libelle: 'FAQ', adresse: '/faq' },
  { libelle: 'Contact', adresse: '/contact' },
];

function EnTetePublic() {
  const { pathname } = useLocation();
  const { currentUser, userProfile, logout } = useAuth();
  const navigate = useNavigate();
  const espace = userProfile ? tableauDeBord(userProfile.userType) : '/complete-profile';
  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-40">
      <div className="container mx-auto px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        {pathname !== '/' && <BoutonRetour versDefaut="/" />}
        <Link to="/" className="flex items-center gap-2">
          <Target className="h-7 w-7 text-primary-600" />
          <span className="text-xl font-bold text-gray-900">AAP Santé</span>
        </Link>
        <nav className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
          {LIENS_PUBLICS.map((l) => (
            <NavLink
              key={l.adresse}
              to={l.adresse}
              className={({ isActive }) =>
                isActive ? 'text-primary-700 font-medium' : 'text-gray-700 hover:text-primary-600'
              }
            >
              {l.libelle}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-sm">
          {currentUser ? (
            <>
              <Link to={espace} className="text-primary-700 font-medium hover:underline">
                Mon espace
              </Link>
              <button
                type="button"
                onClick={() => logout().then(() => navigate('/'))}
                className="text-gray-600 hover:text-gray-900"
              >
                Déconnexion
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-gray-700 hover:text-primary-600">
                Connexion
              </Link>
              <Link
                to="/signup"
                className="bg-primary-600 hover:bg-primary-700 text-white px-3 py-1.5 rounded-lg font-medium"
              >
                Créer un compte
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function PiedDePage() {
  return (
    <footer className="bg-gray-900 text-gray-400 py-10 mt-auto">
      <div className="container mx-auto px-4">
        <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-8">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Target className="h-6 w-6 text-primary-400" />
              <span className="text-lg font-bold text-white">AAP Santé</span>
            </div>
            <p className="text-sm">Les appels à projets de la santé et du médico-social, en un seul endroit.</p>
          </div>
          <div>
            <h4 className="text-white font-semibold mb-3">Produit</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/fonctionnalites" className="hover:text-white">
                  Fonctionnalités
                </Link>
              </li>
              <li>
                <Link to="/financeurs" className="hover:text-white">
                  Financeurs
                </Link>
              </li>
              <li>
                <Link to="/tarifs" className="hover:text-white">
                  Tarifs
                </Link>
              </li>
              <li>
                <Link to="/faq" className="hover:text-white">
                  FAQ
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h4 className="text-white font-semibold mb-3">Entreprise</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/a-propos" className="hover:text-white">
                  À propos
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-white">
                  Contact
                </Link>
              </li>
              {/* Accès administrateur, retiré du haut de l'accueil (diagnostic-public, 2026-11-27) : la page de connexion
                  s'ouvre si besoin, puis ramène à l'administration */}
              <li>
                <Link to="/admin" className="hover:text-white">
                  Administration
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h4 className="text-white font-semibold mb-3">Légal</h4>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/cgu" className="hover:text-white">
                  Conditions générales d'utilisation
                </Link>
              </li>
              <li>
                <Link to="/confidentialite" className="hover:text-white">
                  Politique de confidentialité
                </Link>
              </li>
              <li>
                <Link to="/mentions-legales" className="hover:text-white">
                  Mentions légales
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-gray-800 mt-8 pt-6 text-center text-sm">
          <p>&copy; 2026 AAP Santé, ARCADIA SASU. Tous droits réservés.</p>
        </div>
      </div>
    </footer>
  );
}

function HabillageConnecte({ role }: { role: 'porteur' | 'financeur' | 'admin' }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { userProfile, logout } = useAuth();
  const [replie, setReplie] = useState(lireRepli);
  // Menu sur téléphone (plan niveau A, lot 3.2, 2026-11-25) : sous 768 px la barre latérale est masquée ; le bouton de la
  // barre haute l'ouvre par-dessus la page, refermée au changement de page, par Échap ou par un clic à côté
  const [menuOuvert, setMenuOuvert] = useState(false);
  useEffect(() => setMenuOuvert(false), [pathname]);
  useEffect(() => {
    if (!menuOuvert) return;
    const fermer = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOuvert(false);
    };
    document.addEventListener('keydown', fermer);
    return () => document.removeEventListener('keydown', fermer);
  }, [menuOuvert]);
  // Menu ouvert sur téléphone : toujours en pleine largeur, même replié sur grand écran
  const etroit = replie && !menuOuvert;
  const sections = entreesMenu(role);
  const active = entreeActive(sections, pathname);
  const accueil = tableauDeBord(role);

  const basculer = () => {
    const v = !replie;
    setReplie(v);
    try {
      localStorage.setItem(CLE_REPLI, v ? '1' : '0');
    } catch {
      // mémoire du navigateur indisponible : le repli ne survit pas au rechargement
    }
  };

  return (
    <div className="min-h-screen flex bg-gray-50">
      <LienEvitement />
      {menuOuvert && (
        <div
          className="fixed inset-0 z-40 bg-black/30 md:hidden"
          aria-hidden="true"
          onClick={() => setMenuOuvert(false)}
        />
      )}
      <aside
        id="menu-principal"
        className={`${menuOuvert ? 'fixed inset-y-0 left-0 z-50 w-64 flex' : 'hidden'} md:static md:z-auto md:flex ${replie ? 'md:w-16' : 'md:w-64'} flex-shrink-0 bg-white border-r border-gray-200 flex-col transition-all`}
      >
        <div className="h-14 flex items-center justify-between px-3 border-b border-gray-200">
          <Link to={accueil} className="flex items-center gap-2 overflow-hidden">
            <Target className="h-7 w-7 text-primary-600 flex-shrink-0" />
            {!etroit && <span className="text-lg font-bold text-gray-900 whitespace-nowrap">AAP Santé</span>}
          </Link>
          <button
            type="button"
            onClick={basculer}
            aria-label={replie ? 'Déplier le menu' : 'Replier le menu'}
            className="hidden md:block text-gray-500 hover:text-gray-900"
          >
            {replie ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={() => setMenuOuvert(false)}
            aria-label="Fermer le menu"
            className="md:hidden text-gray-500 hover:text-gray-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto py-3">
          {sections.map((s, i) => (
            <div key={s.titre ?? i} className="mb-3">
              {s.titre && !etroit && (
                <p className="px-4 pb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">{s.titre}</p>
              )}
              {s.entrees.map((e) => {
                const Icone = e.icone;
                const estActive = active === e.adresse;
                return (
                  <Link
                    key={e.adresse}
                    to={e.adresse}
                    // « Donner mon avis » reçoit la page d'où l'on vient (mise-en-ligne-testeurs, 2026-10-21)
                    state={e.adresse === '/retour' ? { page: pathname } : undefined}
                    title={e.libelle}
                    // Entrée active annoncée par un lecteur d'écran, pas seulement par sa couleur (constat 12)
                    aria-current={estActive ? 'page' : undefined}
                    className={`flex items-center gap-3 px-4 py-2 text-sm ${
                      estActive
                        ? 'bg-primary-50 text-primary-700 font-medium border-r-2 border-primary-600'
                        : 'text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    <Icone className="h-5 w-5 flex-shrink-0" />
                    {!etroit && <span className="whitespace-nowrap">{e.libelle}</span>}
                  </Link>
                );
              })}
              {s.titre === 'Paramètres' && (
                <button
                  type="button"
                  onClick={() => logout().then(() => navigate('/'))}
                  title="Déconnexion"
                  className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                >
                  <LogOut className="h-5 w-5 flex-shrink-0" />
                  {!etroit && 'Déconnexion'}
                </button>
              )}
            </div>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => logout().then(() => navigate('/'))}
          title="Déconnexion"
          className="flex items-center gap-3 px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 border-t border-gray-200"
        >
          <LogOut className="h-5 w-5 flex-shrink-0" />
          {!etroit && 'Déconnexion'}
        </button>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-gray-200 flex items-center gap-4 px-4 sticky top-0 z-30">
          <button
            type="button"
            onClick={() => setMenuOuvert(true)}
            aria-label="Ouvrir le menu"
            aria-expanded={menuOuvert}
            aria-controls="menu-principal"
            className="md:hidden text-gray-700 hover:text-gray-900"
          >
            <Menu className="h-6 w-6" />
          </button>
          {pathname !== accueil && <BoutonRetour versDefaut={accueil} />}
          <div className="ml-auto flex items-center gap-4 text-sm">
            {userProfile?.subscriptionStatus === 'trial' && role !== 'admin' && (
              <Link to="/abonnement/choisir" className="text-primary-700 font-medium hover:underline">
                Voir nos offres
              </Link>
            )}
            {/* Cloche « Alertes » retirée le 2026-11-16, comme l'entrée du menu le 2026-11-13 (parcours-candidat-sans-impasse) :
                rien ne crée de notification tant que les fonctions serveur ne sont pas déployées */}
            <Link to="/profil" className="flex items-center gap-2 text-gray-700 hover:text-gray-900">
              <UserCircle className="h-6 w-6" />
              <span className="hidden sm:inline max-w-[180px] truncate">{userProfile?.email}</span>
            </Link>
          </div>
        </header>
        <main id={ID_CONTENU} tabIndex={-1} className="flex-1 focus:outline-none">
          {/* Clé = adresse : la limite d'erreur repart à zéro à chaque page (corrections-relecture 2.2) */}
          <LimiteErreur key={pathname}>
            <Suspense fallback={<LoadingSpinner />}>
              <Outlet />
            </Suspense>
          </LimiteErreur>
        </main>
        <PiedDePage />
      </div>
    </div>
  );
}

export default function Gabarit() {
  const { currentUser, userProfile } = useAuth();
  const { pathname } = useLocation();
  const connecteComplet = Boolean(
    currentUser && userProfile && (userProfile.profileComplete || userProfile.userType === 'admin'),
  );

  return (
    <>
      <RemonterEnHaut />
      <TitreEtFocus />
      {connecteComplet && userProfile ? (
        <HabillageConnecte role={userProfile.userType} />
      ) : (
        <div className="min-h-screen flex flex-col">
          <LienEvitement />
          <EnTetePublic />
          <main id={ID_CONTENU} tabIndex={-1} className="flex-1 focus:outline-none">
            <LimiteErreur key={pathname}>
              <Suspense fallback={<LoadingSpinner />}>
                <Outlet />
              </Suspense>
            </LimiteErreur>
          </main>
          <PiedDePage />
        </div>
      )}
    </>
  );
}
