// Tests de l'accueil avec le diagnostic sans compte (changement diagnostic-public, tâches 4.1 et 4.2, 2026-11-27).
// Firestore est remplacé par une doublure : la page lit le seul document statistiquesPubliques/vitrine, une fois, et en
// calcule le bandeau de chiffres et le résultat du diagnostic (quota gratuit de lectures épuisé le 2026-11-26).
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { AppelVitrine, Vitrine } from '../../utils/diagnostic';

const base = vi.hoisted(() => ({
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  compte: { currentUser: null as { uid: string } | null },
}));

vi.mock('../../config/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  // Le chemin lu est gardé dans la référence : le test vérifie quel document la page demande
  doc: vi.fn((_db: unknown, ...chemin: string[]) => ({ chemin: chemin.join('/') })),
  getDoc: base.getDoc,
  getDocs: base.getDocs,
  collection: vi.fn(() => ({})),
  query: vi.fn(() => ({})),
  where: vi.fn(() => ({})),
  Timestamp: { now: () => ({}), fromDate: (d: Date) => d },
}));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ currentUser: base.compte.currentUser, userProfile: null, logout: vi.fn() }),
}));

import LandingPage from './LandingPage';
import { PiedDePage } from '../../components/layout/Gabarit';

// Date « AAAA-MM-JJ » d'un jour du calendrier compté depuis aujourd'hui, comme l'écrit la vitrine
const jour = (jours: number) => {
  const auj = new Date();
  return new Date(Date.UTC(auj.getFullYear(), auj.getMonth(), auj.getDate() + jours)).toISOString().slice(0, 10);
};
const ilYA = (jours: number) => new Date(Date.now() - jours * 24 * 3600 * 1000).toISOString();
const entree = (id: string, modifs: Partial<AppelVitrine> = {}): AppelVitrine => ({
  id,
  titre: `Appel ${id}`,
  financeur: 'ARS Île-de-France',
  cloture: jour(60),
  montantMax: null,
  territoires: ['ile-de-france'],
  destinataires: ['public'],
  objets: [],
  types: [],
  champ: 'medico-social',
  ...modifs,
});
const vitrine = (appels: AppelVitrine[], modifs: Partial<Vitrine> = {}): Vitrine => ({
  publieLe: ilYA(2),
  financeurs: 7,
  appels,
  ...modifs,
});
const lue = (v: Vitrine) => base.getDoc.mockResolvedValue({ exists: () => true, data: () => v });

// Cinq appels retenus pour un EHPAD public de l'Essonne (deux sous 30 jours, un sans date, trois montants connus) et
// deux écartés (autre région, statut contraire)
const CINQ = [
  entree('proche', { titre: 'Prévention des chutes en EHPAD', cloture: jour(10), montantMax: 300000 }),
  entree('bientot', { cloture: jour(20), montantMax: 50000 }),
  entree('loin', { cloture: jour(45), montantMax: 120000 }),
  entree('sansdate', { cloture: null }),
  entree('national', { territoires: ['france'], financeur: 'CNSA', cloture: jour(90) }),
  entree('bretagne', { territoires: ['bretagne'] }),
  entree('lucratif', { destinataires: ['prive-lucratif'] }),
];

function afficher({ strict = false } = {}) {
  const arbre = (
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/signup" element={<p>Page d'inscription</p>} />
        <Route path="/aap/search" element={<p>Page de recherche</p>} />
      </Routes>
    </MemoryRouter>
  );
  return render(strict ? <StrictMode>{arbre}</StrictMode> : arbre);
}

function diagnostiquer(type: string, statut: string, codePostal: string) {
  fireEvent.change(screen.getByLabelText(/Type d'établissement/), { target: { value: type } });
  fireEvent.change(screen.getByLabelText(/Statut de la structure/), { target: { value: statut } });
  fireEvent.change(screen.getByLabelText(/Code postal de l'établissement/), { target: { value: codePostal } });
  fireEvent.click(screen.getByRole('button', { name: 'Voir mes appels' }));
}

beforeEach(() => {
  base.getDoc.mockReset();
  base.getDocs.mockReset();
  base.compte.currentUser = null;
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('accueil, diagnostic sans compte', () => {
  it("EHPAD public de l'Essonne : titre, échéances, montants, sans date, trois cartes et leurs raisons", async () => {
    lue(vitrine(CINQ));
    afficher();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Quels appels à projets pour votre établissement ?',
    );
    expect(
      screen.getByText(
        'Trois réponses, vingt secondes, sans compte : nous vous montrons les appels ouverts en santé et médico-social qui concernent votre structure.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Il sert à trouver votre région. Il n'est pas enregistré.")).toBeInTheDocument();
    await waitFor(() => expect(base.getDoc).toHaveBeenCalled());
    diagnostiquer('ehpad', 'etablissement-public', '91000');

    expect(
      await screen.findByRole('heading', { name: 'Pour votre structure (EHPAD, Île-de-France) : 5 appels ouverts' }),
    ).toBeInTheDocument();
    expect(screen.getByText('2 clôturent dans les 30 jours')).toBeInTheDocument();
    expect(screen.getByText("Jusqu'à 300 000 euros annoncés (montant connu pour 3 appels sur 5)")).toBeInTheDocument();
    expect(screen.getByText('1 sans date de clôture précisée par le financeur')).toBeInTheDocument();

    const cartes = screen.getAllByRole('listitem').filter((li) => li.textContent?.includes('Pourquoi cet appel'));
    expect(cartes).toHaveLength(3);
    expect(within(cartes[0]).getByRole('heading', { name: 'Prévention des chutes en EHPAD' })).toBeInTheDocument();
    expect(cartes[0]).toHaveTextContent(
      'Pourquoi cet appel : Appel de votre région (Île-de-France) ; Ouvert aux Établissements publics, votre statut',
    );
    expect(cartes[0]).toHaveTextContent('ARS Île-de-France');
    expect(cartes.map((c) => within(c).getByRole('heading').textContent)).toEqual([
      'Prévention des chutes en EHPAD',
      'Appel bientot',
      'Appel loin',
    ]);
    expect(
      screen.getByText(
        'Et 2 autres appels. Créez votre compte pour les voir tous et recevoir les nouveaux chaque lundi.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Essai gratuit de 14 jours, sans carte bancaire.')).toBeInTheDocument();
    expect(screen.getByText(/^Chiffres du \d{2}\/\d{2}\/\d{4}\. Source : sites officiels des financeurs, fiches contrôlées\.$/)).toBeInTheDocument();
    const connexion = screen.getByText(/Déjà un compte \?/, { selector: '[data-diagnostic] *' });
    expect(within(connexion).getByRole('link', { name: 'Se connecter' })).toHaveAttribute('href', '/login');

    fireEvent.click(screen.getByRole('button', { name: 'Créer mon compte et voir les 5 appels' }));
    expect(JSON.parse(sessionStorage.getItem('diagnostic') ?? 'null')).toEqual({
      type: 'ehpad',
      statut: 'etablissement-public',
      codePostal: '91000',
    });
    expect(screen.getByText("Page d'inscription")).toBeInTheDocument();
  });

  it('carte sans date : « Date de clôture non précisée »', async () => {
    lue(vitrine([entree('sansdate', { cloture: null })]));
    afficher();
    diagnostiquer('ehpad', 'etablissement-public', '91000');
    expect(await screen.findByText('Date de clôture non précisée')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pour votre structure (EHPAD, Île-de-France) : 1 appel ouvert' })).toBeInTheDocument();
  });

  it('aucun appel : message, bouton de création de compte conservé', async () => {
    lue(vitrine([entree('bretagne', { territoires: ['bretagne'] })]));
    afficher();
    diagnostiquer('ehpad', 'etablissement-public', '91000');
    expect(
      await screen.findByText(
        "Aucun appel ouvert ne correspond aujourd'hui à votre structure (EHPAD, Île-de-France). La veille tourne chaque lundi : créez votre compte pour être prévenu dès qu'un appel paraît.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Pourquoi cet appel/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Créer mon compte' }));
    expect(screen.getByText("Page d'inscription")).toBeInTheDocument();
  });

  it('un à trois appels : toutes les cartes, sans bloc « Et ... autres appels », sans ligne de montants', async () => {
    lue(vitrine([entree('a', { montantMax: 10000 }), entree('b', { montantMax: 20000 })]));
    afficher();
    diagnostiquer('ehpad', 'etablissement-public', '91000');
    expect(
      await screen.findByRole('heading', { name: 'Pour votre structure (EHPAD, Île-de-France) : 2 appels ouverts' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/^Pourquoi cet appel/)).toHaveLength(2);
    expect(screen.queryByText(/^Et \d+ autres? appels?/)).toBeNull();
    expect(screen.queryByText(/euros annoncés/)).toBeNull();
    expect(
      screen.getByText('Créez votre compte pour ouvrir les fiches et recevoir les prochains appels chaque lundi.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Créer mon compte et voir les 2 appels' })).toBeInTheDocument();
  });

  it('code postal invalide : message sous le champ, aucun résultat calculé', async () => {
    lue(vitrine(CINQ));
    afficher();
    await waitFor(() => expect(base.getDoc).toHaveBeenCalled());
    diagnostiquer('ehpad', 'etablissement-public', '910');
    expect(await screen.findByText('Code postal à cinq chiffres attendu (exemple : 91000).')).toBeInTheDocument();
    expect(screen.queryByText(/^Pour votre structure/)).toBeNull();
    expect(screen.queryByText(/Pourquoi cet appel/)).toBeNull();
  });

  it('région inconnue (98000) : appels nationaux seulement, dit dans le titre', async () => {
    lue(vitrine(CINQ));
    afficher();
    diagnostiquer('ehpad', 'etablissement-public', '98000');
    expect(
      await screen.findByRole('heading', {
        name: 'Pour votre structure (EHPAD, région non reconnue, appels nationaux seulement) : 1 appel ouvert',
      }),
    ).toBeInTheDocument();
  });

  it('lecture en échec : diagnostic indisponible, création de compte possible, reste de l’accueil affiché', async () => {
    const silence = vi.spyOn(console, 'error').mockImplementation(() => {});
    base.getDoc.mockRejectedValue(new Error('quota épuisé'));
    afficher();
    expect(
      await screen.findByText(
        'Le diagnostic est momentanément indisponible. Vous pouvez créer votre compte : la recherche complète vous attend.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Voir mes appels' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Pour les porteurs de projets' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Créer mon compte' }));
    expect(screen.getByText("Page d'inscription")).toBeInTheDocument();
    silence.mockRestore();
  });

  it('document de la vitrine absent : diagnostic indisponible, aucun chiffre inventé', async () => {
    base.getDoc.mockResolvedValue({ exists: () => false, data: () => undefined });
    afficher();
    expect(await screen.findByText(/Le diagnostic est momentanément indisponible/)).toBeInTheDocument();
    expect(screen.queryByText(/appels ouverts ·/)).toBeNull();
  });

  it('une seule lecture, celle de la vitrine, même en mode strict et après un diagnostic', async () => {
    lue(vitrine(CINQ));
    afficher({ strict: true });
    diagnostiquer('ehpad', 'etablissement-public', '91000');
    await screen.findByRole('heading', { name: /^Pour votre structure/ });
    diagnostiquer('ehpad', 'etablissement-public', '75001');
    await screen.findByRole('heading', { name: /^Pour votre structure/ });
    expect(base.getDoc).toHaveBeenCalledTimes(1);
    expect(base.getDoc).toHaveBeenCalledWith({ chemin: 'statistiquesPubliques/vitrine' });
    expect(base.getDocs).not.toHaveBeenCalled();
  });

  it('visiteur connecté : le bouton ouvre la recherche, sans garder les réponses', async () => {
    base.compte.currentUser = { uid: 'u1' };
    lue(vitrine(CINQ));
    afficher();
    diagnostiquer('ehpad', 'etablissement-public', '91000');
    fireEvent.click(await screen.findByRole('button', { name: 'Voir mes appels dans la recherche' }));
    expect(screen.getByText('Page de recherche')).toBeInTheDocument();
    expect(sessionStorage.getItem('diagnostic')).toBeNull();
  });
});

describe('accueil, bandeau de chiffres et corrections', () => {
  it('bandeau calculé de la vitrine, avec la mention « mis à jour chaque lundi » quand le document est récent', async () => {
    lue(vitrine(CINQ, { publieLe: '2026-11-23T08:00:00Z', financeurs: 7 }));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-27T10:00:00Z'));
    afficher();
    expect(await screen.findByText('7 appels ouverts · 7 financeurs suivis · mis à jour le 23/11/2026')).toBeInTheDocument();
    expect(screen.getByText(/mis à jour chaque lundi/)).toBeInTheDocument();
  });

  it('document de plus de dix jours : la date reste, la mention « mis à jour chaque lundi » disparaît', async () => {
    lue(vitrine(CINQ, { publieLe: '2026-11-09T08:00:00Z', financeurs: 4 }));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-27T10:00:00Z'));
    afficher();
    expect(await screen.findByText('7 appels ouverts · 4 financeurs suivis · mis à jour le 09/11/2026')).toBeInTheDocument();
    expect(screen.queryByText(/mis à jour chaque lundi/)).toBeNull();
  });

  it('deux textes corrigés, carte administrateur retirée, carte « Je finance des projets » sous le diagnostic', async () => {
    lue(vitrine(CINQ));
    const { container } = afficher();
    await waitFor(() => expect(base.getDoc).toHaveBeenCalled());
    expect(
      screen.getByText(
        'Chaque lundi, un courriel avec les nouveaux appels qui correspondent à votre structure et à vos recherches sauvegardées.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Candidatez sur le site officiel du financeur et suivez tous vos dossiers au même endroit.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Recevez des notifications/)).toBeNull();
    expect(screen.queryByText(/pré-remplissez le dossier/)).toBeNull();
    expect(screen.queryByText("J'administre la plateforme")).toBeNull();
    expect(screen.queryByText('Connexion administrateur')).toBeNull();
    const diagnostic = container.querySelector('[data-diagnostic]');
    const financeur = screen.getByRole('heading', { name: 'Je finance des projets' });
    expect(diagnostic).not.toBeNull();
    // Node.DOCUMENT_POSITION_FOLLOWING : la carte vient après le diagnostic dans la page
    expect(diagnostic!.compareDocumentPosition(financeur) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('pied de page : lien « Administration »', () => {
    render(
      <MemoryRouter>
        <PiedDePage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Administration' })).toHaveAttribute('href', '/admin');
  });
});
