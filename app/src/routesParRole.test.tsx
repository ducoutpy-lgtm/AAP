// Câblage des gardes dans le routeur (point 14 de la note du 2026-11-29 : « tester les gardes de rôle et leur câblage ») :
// la garde de rôle seule ne prouve pas que chaque route d'App.tsx en est munie. Ici l'application entière (App, gabarit,
// gardes, routeur) est rendue à chaque adresse, pour chaque rôle et sans compte ; seules les pages sont remplacées par
// leur nom (« «MyApplicationsPage» »). On vérifie la page montrée et l'adresse finale : un candidat ne voit aucune page
// du financeur ni de l'administration, et inversement ; un visiteur sans compte va vers la connexion.
// Le tableau ACCES décrit le routeur au 2026-11-29 ; une route ajoutée sans y figurer fait échouer le dernier test.
import sourceApp from './App.tsx?raw';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import type { UserType } from './types';
import { ROUTES } from './test/routes';

const etat = vi.hoisted(() => ({ compte: {} as Record<string, unknown> }));
vi.mock('./config/firebase', () => ({ db: {}, auth: {}, storage: {}, functions: {} }));
vi.mock('./contexts/AuthContext', () => ({
  AuthProvider: ({ children }: { children: unknown }) => children,
  useAuth: () => etat.compte,
}));

// Pages importées par App.tsx (statiques et à la demande), lues dans son texte : chacune est remplacée par son nom
const PAGES = [...sourceApp.matchAll(/(?:import\(|from )'(\.\/pages\/[^']+)'/g)].map((m) => m[1]);
const nomDe = (chemin: string) => chemin.split('/').pop() as string;

let App: ComponentType;
beforeAll(async () => {
  // Le gabarit remonte en haut de page à chaque adresse : jsdom ne fournit pas window.scrollTo
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  for (const chemin of PAGES) vi.doMock(chemin, () => ({ default: () => `«${nomDe(chemin)}»` }));
  App = (await import('./App')).default;
});
afterEach(cleanup);

type Acces = 'public' | UserType[];
const P: UserType[] = ['porteur'];
const F: UserType[] = ['financeur'];
const A: UserType[] = ['admin'];
const TOUS: UserType[] = ['porteur', 'financeur', 'admin'];

// Route -> [page attendue, rôles admis] ; « public » : sans garde
const ACCES: Record<string, [string, Acces]> = {
  '/': ['LandingPage', 'public'],
  '/fonctionnalites': ['FonctionnalitesPage', 'public'],
  '/tarifs': ['TarifsPage', 'public'],
  '/financeurs': ['FinanceursPage', 'public'],
  '/carte': ['CartePage', 'public'],
  '/faq': ['FaqPage', 'public'],
  '/a-propos': ['AProposPage', 'public'],
  '/contact': ['ContactPage', 'public'],
  '/login': ['LoginPage', 'public'],
  '/signup': ['SignupPage', 'public'],
  '/reset-password': ['ResetPasswordPage', 'public'],
  '/cgu': ['CguPage', 'public'],
  '/confidentialite': ['ConfidentialitePage', 'public'],
  '/mentions-legales': ['MentionsLegalesPage', 'public'],
  '/complete-profile': ['CompleteProfile', TOUS],
  '/abonnement/choisir': ['SelectPlanPage', TOUS],
  '/abonnement/succes': ['SubscriptionSuccess', TOUS],
  '/abonnement/annule': ['SubscriptionCancelled', TOUS],
  '/aap/search': ['SearchAapPage', TOUS],
  '/aap/:aapId': ['AapDetailPage', TOUS],
  '/dashboard/porteur': ['PorteurDashboard', P],
  '/aap/:aapId/candidater': ['ApplicationFormPage', P],
  '/mes-candidatures': ['MyApplicationsPage', P],
  '/candidature/:applicationId': ['ApplicationDetailPage', P],
  '/recherches-sauvegardees': ['SavedSearchesPage', P],
  '/recommandations': ['RecommendationsPage', P],
  '/dashboard/financeur': ['FinanceurDashboard', F],
  '/candidatures-recues': ['CandidaturesRecuesPage', F],
  '/mes-aap': ['MyAapPage', F],
  '/aap/nouveau': ['CreateAapPage', F],
  '/aap/:aapId/edit': ['EditAapPage', ['financeur', 'admin']],
  '/aap/:aapId/candidatures': ['ViewApplicationsPage', F],
  '/aap/:aapId/candidature/:applicationId/evaluer': ['EvaluateApplicationPage', F],
  '/statistiques': ['StatisticsPage', F],
  '/profil': ['ProfilPage', TOUS],
  '/calendrier': ['CalendarPage', TOUS],
  '/messages': ['MessagesPage', TOUS],
  '/notifications': ['NotificationsPage', TOUS],
  '/retour': ['RetourPage', TOUS],
  '/admin': ['AdminDashboard', A],
  '/admin/utilisateurs': ['ManageUsersPage', A],
  '/admin/aaps': ['ManageAAPsPage', A],
  '/admin/statistiques': ['GlobalStatisticsPage', A],
  '/admin/testeurs': ['TesteursPage', A],
  '/admin/couts-ia': ['CoutsExternesPage', A],
};

// Tableau de bord vers lequel la garde de rôle renvoie un compte d'un autre rôle
const ACCUEIL: Record<UserType, [string, string]> = {
  porteur: ['/dashboard/porteur', 'PorteurDashboard'],
  financeur: ['/dashboard/financeur', 'FinanceurDashboard'],
  admin: ['/admin', 'AdminDashboard'],
};

const adresseDe = (route: string) => route.replace(/:[^/]+/g, 'x1');

function connecter(role: UserType | null, abonnement = 'active') {
  etat.compte = {
    currentUser: role ? { uid: 'u1', email: 'compte@test.fr' } : null,
    userProfile: role ? { uid: 'u1', userType: role, profileComplete: true, subscriptionStatus: abonnement } : null,
    loading: false,
    erreurProfil: false,
    relireProfil: vi.fn(),
    logout: vi.fn(),
  };
}

// Rend l'application à l'adresse donnée ; rend le nom de la page finalement montrée et l'adresse finale
async function visiter(adresse: string): Promise<[string, string]> {
  window.history.replaceState(null, '', adresse);
  render(<App />);
  const page = await screen.findByText(/^«\w+»$/, undefined, { timeout: 3000 });
  return [page.textContent!.slice(1, -1), window.location.pathname];
}

const routes = Object.entries(ACCES);

describe.each(['porteur', 'financeur', 'admin'] as UserType[])('compte %s', (role) => {
  it.each(routes)('%s', async (route, [page, acces]) => {
    connecter(role);
    const adresse = adresseDe(route);
    const admis = acces === 'public' || acces.includes(role);
    expect(await visiter(adresse)).toEqual(admis ? [page, adresse] : [ACCUEIL[role][1], ACCUEIL[role][0]]);
  });
});

describe('visiteur sans compte', () => {
  it.each(routes)('%s', async (route, [page, acces]) => {
    connecter(null);
    const adresse = adresseDe(route);
    expect(await visiter(adresse)).toEqual(acces === 'public' ? [page, adresse] : ['LoginPage', '/login']);
  });
});

// Routes d'un rôle (RoutePourRole dans App.tsx) : la garde d'abonnement est aussi câblée, un compte du bon rôle dont
// l'abonnement a expiré va vers les offres sans voir la page
describe('compte du bon rôle, abonnement expiré', () => {
  const routesDUnRole = routes.filter(
    ([, [, acces]]) => acces !== 'public' && acces !== TOUS && !acces.includes('admin'),
  );
  it.each(routesDUnRole)('%s', async (route, [, acces]) => {
    connecter((acces as UserType[])[0], 'expired');
    expect(await visiter(adresseDe(route))).toEqual(['SelectPlanPage', '/abonnement/choisir']);
  });
});

describe('tableau des accès', () => {
  it('chaque route d’App.tsx y figure, et lui seulement', () => {
    expect([...ROUTES].sort()).toEqual(Object.keys(ACCES).sort());
  });

  it('chaque page importée par App.tsx est remplacée par son nom', () => {
    expect(PAGES.map(nomDe).sort()).toEqual(
      [...new Set([...Object.values(ACCES).map(([page]) => page), 'PageIntrouvable'])].sort(),
    );
  });
});
