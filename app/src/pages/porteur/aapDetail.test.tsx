// Page de la fiche. Compteur de vues (décision 35 du 2026-11-24) : il restait à 0 faute d'écriture, d'où un taux de
// conversion à 0 % chez le financeur. L'ouverture d'une fiche publiée par un compte connecté ajoute une vue, une seule même quand React rejoue
// l'effet (mode strict) ; l'auteur de l'appel et l'administrateur ne comptent pas.
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const etat = vi.hoisted(() => ({
  compte: {
    currentUser: { uid: 'p1' },
    userProfile: { userType: 'porteur' },
    refreshUserProfile: () => Promise.resolve(),
  },
  fiche: {} as Record<string, unknown>,
  // Lecture de la fiche en échec (réseau coupé, quota épuisé), point 7 de la note du 2026-11-29
  ficheEnPanne: false,
  // Lecture refusée par les règles (fiche archivée, rejetée, « Proposée », brouillon ou supprimée, ouverte par un
  // candidat ou un visiteur) : Firestore rejette avec le code permission-denied, il ne rend aucun document
  ficheRefusee: false,
  incrementViews: (() => Promise.resolve()) as (id: string, uid: string) => Promise<void>,
}));
vi.mock('../../config/firebase', () => ({ db: {}, storage: {} }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => etat.compte }));
vi.mock('../../services/journalService', () => ({ journaliser: vi.fn() }));
vi.mock('../../hooks/useMarquerDemarrage', () => ({ useMarquerDemarrage: vi.fn() }));
vi.mock('../../services/aapService', () => ({
  aapService: { incrementViews: (id: string, uid: string) => etat.incrementViews(id, uid) },
}));
const favoris = vi.hoisted(() => ({
  basculer: vi.fn<(uid: string, id: string, actif: boolean) => Promise<void>>(() => Promise.resolve()),
}));
vi.mock('../../services/favorisService', () => ({
  lireFavoris: () => Promise.resolve(new Set<string>()),
  basculerFavori: (uid: string, id: string, actif: boolean) => favoris.basculer(uid, id, actif),
}));
vi.mock('firebase/storage', () => ({ ref: vi.fn(), getDownloadURL: vi.fn() }));
// Suivi d'une candidature déposée sur le site officiel (point 10 de la note du 2026-11-29) : suivis déjà notés par le
// compte pour l'appel, et écritures de la page
const suivi = vi.hoisted(() => ({
  existants: [] as { id: string }[],
  lecture: null as Promise<void> | null,
  setDoc: vi.fn<(chemin: string, donnees: Record<string, unknown>) => Promise<void>>(() => Promise.resolve()),
  addDoc: vi.fn(() => Promise.resolve()),
}));
vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db: unknown, ...chemin: string[]) => chemin.join('/')),
  collection: vi.fn((_db: unknown, nom: string) => nom),
  query: vi.fn((source: string, ...filtres: unknown[]) => ({ source, filtres })),
  where: vi.fn((...a: unknown[]) => a),
  addDoc: suivi.addDoc,
  setDoc: (chemin: string, donnees: Record<string, unknown>) => suivi.setDoc(chemin, donnees),
  getDocs: async () => {
    if (suivi.lecture) await suivi.lecture;
    return { empty: suivi.existants.length === 0, docs: suivi.existants };
  },
  getDoc: vi.fn(() =>
    etat.ficheRefusee
      ? Promise.reject(Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' }))
      : etat.ficheEnPanne
        ? Promise.reject(Object.assign(new Error('Lecture impossible'), { code: 'unavailable' }))
        : Promise.resolve({ exists: () => true, data: () => etat.fiche }),
  ),
  Timestamp: class {
    static now() {
      return 'maintenant';
    }
  },
  serverTimestamp: () => 'date-du-serveur',
}));
import { query, where } from 'firebase/firestore';

import AapDetailPage from './AapDetailPage';
import { journaliser } from '../../services/journalService';

const ouvrir = () =>
  render(
    <StrictMode>
      <MemoryRouter initialEntries={['/aap/a1']}>
        <Routes>
          <Route path="/aap/:aapId" element={<AapDetailPage />} />
        </Routes>
      </MemoryRouter>
    </StrictMode>,
  );

describe('compteur de vues de la fiche', () => {
  const appels: string[] = [];
  beforeEach(() => {
    appels.length = 0;
    // Question 52 (2026-11-26) : la vue part avec la marque du compte qui ouvre la fiche, d'où son identifiant
    etat.incrementViews = (id: string, uid: string) => {
      appels.push(`${id}:${uid}`);
      return Promise.resolve();
    };
    etat.fiche = {
      title: 'Appel test',
      status: 'published',
      financeurId: 'f1',
      deadline: null,
      territoriesEligible: [],
    };
    // Compte candidat remis à chaque test (relecture du 2026-11-25, constat 42) : le test de l'auteur et de
    // l'administrateur laissait le compte administrateur, et l'ordre mélangé faisait échouer le premier test
    etat.compte = { ...etat.compte, currentUser: { uid: 'p1' }, userProfile: { userType: 'porteur' } };
  });
  afterEach(cleanup);

  it('un candidat ouvre la fiche : une vue, une seule', async () => {
    ouvrir();
    expect(await screen.findByRole('heading', { name: 'Appel test' })).toBeInTheDocument();
    await vi.waitFor(() => expect(appels).toEqual(['a1:p1']));
    await new Promise((r) => setTimeout(r, 20));
    expect(appels).toEqual(['a1:p1']);
  });

  // Question 52 : une fiche déjà vue par ce compte est refusée par les règles (marque déjà écrite) ; ce refus attendu
  // ne s'affiche pas comme une erreur, une autre erreur reste signalée
  it('vue déjà comptée : le refus des règles reste silencieux, une autre erreur est signalée', async () => {
    // Seul l'avertissement du compteur compte : React Router émet les siens au premier rendu (test lancé seul)
    const avertir = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const duCompteur = () => avertir.mock.calls.filter((c) => c[0] === 'Vue non comptée :');
    etat.incrementViews = () => Promise.reject(Object.assign(new Error('refus'), { code: 'permission-denied' }));
    ouvrir();
    expect(await screen.findByRole('heading', { name: 'Appel test' })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 20));
    expect(duCompteur()).toHaveLength(0);
    cleanup();
    etat.incrementViews = () => Promise.reject(Object.assign(new Error('réseau'), { code: 'unavailable' }));
    ouvrir();
    expect(await screen.findByRole('heading', { name: 'Appel test' })).toBeInTheDocument();
    await vi.waitFor(() => expect(duCompteur()).toHaveLength(1));
    avertir.mockRestore();
  });

  it('l’auteur de l’appel et l’administrateur ne comptent pas', async () => {
    etat.compte = { ...etat.compte, currentUser: { uid: 'f1' }, userProfile: { userType: 'financeur' } };
    ouvrir();
    expect(await screen.findByRole('heading', { name: 'Appel test' })).toBeInTheDocument();
    cleanup();
    etat.compte = { ...etat.compte, currentUser: { uid: 'admin1' }, userProfile: { userType: 'admin' } };
    ouvrir();
    expect(await screen.findByRole('heading', { name: 'Appel test' })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 20));
    expect(appels).toEqual([]);
  });
});

// Plan niveau A, lot 3.4 (2026-11-25) : une fiche proposée s'ouvrait par son adresse directe
describe('fiche non visible du public', () => {
  const appels: string[] = [];
  beforeEach(() => {
    appels.length = 0;
    etat.incrementViews = (id: string) => {
      appels.push(id);
      return Promise.resolve();
    };
    vi.mocked(journaliser).mockClear();
    etat.fiche = {
      title: 'Appel proposé',
      status: 'published',
      financeurId: 'f1',
      deadline: null,
      territoriesEligible: [],
      validation: { statut: 'proposee', commentaire: '', date: '2026-11-25', par: '' },
    };
  });
  afterEach(cleanup);

  // Relecture du 2026-11-25 (constats 2 et 43) : l'ouverture refusée comptait une vue et s'écrivait au journal
  it('un candidat voit « AAP non trouvé », sans vue comptée ni ligne au journal', async () => {
    etat.compte = { ...etat.compte, currentUser: { uid: 'p1' }, userProfile: { userType: 'porteur' } };
    ouvrir();
    expect(await screen.findByText('AAP non trouvé')).toBeInTheDocument();
    expect(screen.queryByText('Appel proposé')).toBeNull();
    await new Promise((r) => setTimeout(r, 20));
    expect(appels).toEqual([]);
    expect(journaliser).not.toHaveBeenCalled();
  });

  it('son auteur la lit, pour l’aperçu', async () => {
    etat.compte = { ...etat.compte, currentUser: { uid: 'f1' }, userProfile: { userType: 'financeur' } };
    ouvrir();
    expect(await screen.findByRole('heading', { name: 'Appel proposé' })).toBeInTheDocument();
  });

  // Second tour (relecture du lot « règles et dates », problème 3) : une date de publication illisible (texte écrit par
  // un financeur avant le typage par les règles) faisait échouer la fiche ouverte par l'administrateur
  it('date de publication illisible : la fiche s’affiche, sans ligne de publication', async () => {
    etat.compte = { ...etat.compte, currentUser: { uid: 'f1' }, userProfile: { userType: 'financeur' } };
    etat.fiche = { ...etat.fiche, publishedAt: 'x' };
    ouvrir();
    expect(await screen.findByRole('heading', { name: 'Appel proposé' })).toBeInTheDocument();
    expect(screen.queryByText('Date de publication:')).toBeNull();
  });
});

// Liens sûrs (relecture du 2026-11-25, constat 46) : l'adresse d'une pièce jointe collectée passait telle quelle dans le
// lien ; une adresse « javascript: » qui finit par « .pdf » franchit le filtre du scraping
describe('pièces jointes de la fiche', () => {
  beforeEach(() => {
    etat.fiche = {
      title: 'Appel test',
      status: 'published',
      financeurId: 'scraped',
      deadline: null,
      territoriesEligible: [],
      scrapeMetadata: {
        fichiersJoints: [
          { url: 'javascript:alert(1)//cahier.pdf', filename: 'cahier.pdf' },
          { url: 'https://www.ars.sante.fr/reglement.pdf', filename: 'reglement.pdf' },
        ],
      },
    };
    etat.compte = { ...etat.compte, currentUser: { uid: 'p1' }, userProfile: { userType: 'porteur' } };
  });
  afterEach(cleanup);

  it('une adresse qui n’est pas une adresse web ne devient pas un lien', async () => {
    ouvrir();
    const piege = await screen.findByText('cahier.pdf');
    expect(piege.closest('a')).not.toHaveAttribute('href');
    expect(screen.getByText('reglement.pdf').closest('a')).toHaveAttribute(
      'href',
      'https://www.ars.sante.fr/reglement.pdf',
    );
  });
});

// Dates de la fiche outre-mer (relecture du 2026-11-25, constat 4) : la clôture et l'ouverture, enregistrées à minuit UTC,
// s'affichaient en heure locale, donc la veille aux Antilles (« Clôture le 30 novembre » à côté de « 3 jours restants »
// pour un appel du 1er décembre). Seule la date (Date) est simulée, pas les minuteries.
describe('dates de la fiche en Martinique', () => {
  const fuseauInitial = process.env.TZ;
  beforeEach(() => {
    process.env.TZ = 'America/Martinique';
    // Le 28 novembre 2026 à 10 h en Martinique : l'appel est ouvert, à trois jours de sa clôture
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-28T10:00:00-04:00'));
    etat.incrementViews = () => Promise.resolve();
    etat.fiche = {
      title: 'Appel test',
      status: 'published',
      financeurId: 'f1',
      deadline: new Date(Date.UTC(2026, 11, 1)),
      startDate: new Date(Date.UTC(2026, 9, 15)),
      territoriesEligible: [],
    };
    etat.compte = { ...etat.compte, currentUser: { uid: 'p1' }, userProfile: { userType: 'porteur' } };
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    if (fuseauInitial === undefined) delete process.env.TZ;
    else process.env.TZ = fuseauInitial;
  });

  it('clôture et ouverture au jour enregistré, le même que le décompte', async () => {
    // Garde-fou : le fuseau est bien appliqué (minuit UTC du 1er décembre tombe le 30 novembre en heure locale)
    expect(new Date(Date.UTC(2026, 11, 1)).getDate()).toBe(30);
    ouvrir();
    expect((await screen.findByText(/^Clôture le/)).textContent).toBe('Clôture le 1 décembre 2026');
    expect(screen.getByText(/jours restants/).textContent).toBe('3 jours restants · ouvert depuis le 15 octobre 2026');
    expect(screen.getByText('Date limite de candidature:').nextElementSibling?.textContent).toBe('1 décembre 2026');
  });
});

// Favori (décision du 2026-11-24 « Le brancher », plan niveau A, lot 3.7) : le cœur de la fiche ne faisait rien
describe('favori de la fiche', () => {
  beforeEach(() => {
    etat.fiche = {
      title: 'Appel test',
      status: 'published',
      financeurId: 'f1',
      deadline: null,
      territoriesEligible: [],
    };
    etat.compte = { ...etat.compte, currentUser: { uid: 'p1' }, userProfile: { userType: 'porteur' } };
    favoris.basculer.mockClear();
  });
  afterEach(cleanup);

  it('ajouter puis retirer : enregistré dans les favoris du compte, bouton à jour', async () => {
    ouvrir();
    const bouton = await screen.findByRole('button', { name: 'Ajouter aux favoris' });
    expect(bouton).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(bouton);
    await vi.waitFor(() => expect(favoris.basculer).toHaveBeenCalledWith('p1', 'a1', false));
    const retirer = await screen.findByRole('button', { name: 'Retirer des favoris' });
    expect(retirer).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(retirer);
    await vi.waitFor(() => expect(favoris.basculer).toHaveBeenLastCalledWith('p1', 'a1', true));
  });
});

// Lecture en échec n'est pas « introuvable » (point 7 de la note du 2026-11-29) : une panne de lecture de la fiche
// s'affichait « AAP non trouvé », comme si l'appel n'existait pas, sans proposer de réessayer
describe('fiche illisible', () => {
  beforeEach(() => {
    etat.fiche = {
      title: 'Appel test',
      status: 'published',
      financeurId: 'f1',
      deadline: null,
      territoriesEligible: [],
    };
    etat.compte = { ...etat.compte, currentUser: { uid: 'p1' }, userProfile: { userType: 'porteur' } };
  });
  afterEach(() => {
    cleanup();
    etat.ficheEnPanne = false;
  });

  it('lecture en échec : un message d’erreur avec « Réessayer », pas « AAP non trouvé » ; « Réessayer » relit', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.ficheEnPanne = true;
    ouvrir();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('AAP non trouvé')).toBeNull();
    etat.ficheEnPanne = false;
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByRole('heading', { name: 'Appel test' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    erreur.mockRestore();
  });
});

// Refus des règles (relecture du 2026-11-29, constats 1 et 3) : une fiche archivée, rejetée, « Proposée », en brouillon
// ou supprimée est refusée par les règles à un candidat ou à un visiteur. Ce refus s'affichait comme une panne de
// connexion, avec un « Réessayer » qui échouait à chaque clic, au lieu de « AAP non trouvé ».
describe('fiche refusée par les règles', () => {
  beforeEach(() => {
    etat.compte = { ...etat.compte, currentUser: { uid: 'p1' }, userProfile: { userType: 'porteur' } };
    vi.mocked(journaliser).mockClear();
  });
  afterEach(() => {
    cleanup();
    etat.ficheRefusee = false;
  });

  it('lecture refusée : « AAP non trouvé » et « Retour à la recherche », sans message de panne', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    etat.ficheRefusee = true;
    ouvrir();
    expect(await screen.findByText('AAP non trouvé')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retour à la recherche' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
    expect(journaliser).not.toHaveBeenCalled();
    erreur.mockRestore();
  });
});

// Point 10 de la note du 2026-11-29 : « J'ai déposé ma candidature : la suivre ici » écrivait sans vérifier l'essai
// (la règle refusait, l'échec restait muet) et chaque clic créait un document de plus. L'essai est vérifié avant
// d'écrire, l'échec est dit, un suivi déjà noté n'est pas recréé et le document porte l'identifiant compte_appel.
describe('suivi d’une candidature déposée sur le site officiel', () => {
  const DEMAIN = new Date(Date.now() + 24 * 3600 * 1000);
  const HIER = new Date(Date.now() - 24 * 3600 * 1000);
  const ouvrirAvecSuivi = () =>
    render(
      <MemoryRouter initialEntries={['/aap/a1']}>
        <Routes>
          <Route path="/aap/:aapId" element={<AapDetailPage />} />
          <Route path="/mes-candidatures" element={<p>Page Mes candidatures</p>} />
        </Routes>
      </MemoryRouter>,
    );
  const cliquerSuivi = async () =>
    fireEvent.click(await screen.findByRole('button', { name: "J'ai déposé ma candidature : la suivre ici" }));
  beforeEach(() => {
    etat.incrementViews = () => Promise.resolve();
    etat.fiche = {
      title: 'Appel importé',
      status: 'published',
      source: 'scraped',
      financeurId: 'scraped',
      financeurName: 'ARS Normandie',
      externalUrl: 'https://www.ars.sante.fr/appel',
      deadline: null,
      territoriesEligible: [],
    };
    etat.compte = {
      ...etat.compte,
      currentUser: { uid: 'p1' },
      userProfile: { userType: 'porteur', subscriptionStatus: 'trial', trialEndsAt: DEMAIN } as never,
    };
    suivi.existants = [];
    suivi.lecture = null;
    suivi.setDoc.mockReset();
    suivi.setDoc.mockResolvedValue(undefined);
    suivi.addDoc.mockClear();
    vi.mocked(query).mockClear();
    vi.mocked(where).mockClear();
  });
  afterEach(cleanup);

  it('premier suivi : un document à l’identifiant compte_appel, puis Mes candidatures', async () => {
    ouvrirAvecSuivi();
    await cliquerSuivi();
    expect(await screen.findByText('Page Mes candidatures')).toBeInTheDocument();
    expect(suivi.setDoc).toHaveBeenCalledTimes(1);
    expect(suivi.setDoc).toHaveBeenCalledWith(
      'applications/p1_a1',
      expect.objectContaining({ aapId: 'a1', porteurId: 'p1', status: 'submitted', externe: true }),
    );
    // Date d'envoi du serveur, seule valeur que la règle accepte (relecture du 2026-12-01, constat 2)
    expect(suivi.setDoc).toHaveBeenCalledWith(
      'applications/p1_a1',
      expect.objectContaining({ submittedAt: 'date-du-serveur' }),
    );
    expect(suivi.addDoc).not.toHaveBeenCalled();
    // Lecture préalable bornée au compte et à l'appel (la règle de lecture exige le filtre sur porteurId)
    expect(where).toHaveBeenCalledWith('porteurId', '==', 'p1');
    expect(where).toHaveBeenCalledWith('aapId', '==', 'a1');
  });

  it('suivi déjà noté pour cet appel : aucun second document, renvoi vers Mes candidatures', async () => {
    suivi.existants = [{ id: 'ancien-aleatoire' }];
    ouvrirAvecSuivi();
    await cliquerSuivi();
    expect(await screen.findByText('Page Mes candidatures')).toBeInTheDocument();
    expect(suivi.setDoc).not.toHaveBeenCalled();
    expect(suivi.addDoc).not.toHaveBeenCalled();
  });

  it('double clic pendant l’écriture : un seul document', async () => {
    let lire = () => {};
    suivi.lecture = new Promise<void>((r) => (lire = r));
    ouvrirAvecSuivi();
    await cliquerSuivi();
    await cliquerSuivi();
    lire();
    expect(await screen.findByText('Page Mes candidatures')).toBeInTheDocument();
    expect(suivi.setDoc).toHaveBeenCalledTimes(1);
  });

  it('essai terminé : rien n’est écrit, un message le dit, la page reste', async () => {
    etat.compte = {
      ...etat.compte,
      userProfile: { userType: 'porteur', subscriptionStatus: 'trial', trialEndsAt: HIER } as never,
    };
    ouvrirAvecSuivi();
    await cliquerSuivi();
    expect(await screen.findByRole('alert')).toHaveTextContent(/période d'essai est terminée/);
    expect(screen.getByRole('link', { name: 'Voir les offres' })).toHaveAttribute('href', '/abonnement/choisir');
    expect(suivi.setDoc).not.toHaveBeenCalled();
    expect(suivi.addDoc).not.toHaveBeenCalled();
    expect(screen.queryByText('Page Mes candidatures')).toBeNull();
  });

  it('compte suspendu (abonnement résilié) : rien n’est écrit, un message le dit', async () => {
    etat.compte = { ...etat.compte, userProfile: { userType: 'porteur', subscriptionStatus: 'cancelled' } as never };
    ouvrirAvecSuivi();
    await cliquerSuivi();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(suivi.setDoc).not.toHaveBeenCalled();
    expect(suivi.addDoc).not.toHaveBeenCalled();
  });

  it('écriture refusée : un message d’échec, pas de renvoi vers Mes candidatures', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    suivi.setDoc.mockRejectedValue(Object.assign(new Error('refus'), { code: 'permission-denied' }));
    ouvrirAvecSuivi();
    await cliquerSuivi();
    expect(await screen.findByRole('alert')).toHaveTextContent(/n'a pas pu être notée/);
    expect(screen.queryByText('Page Mes candidatures')).toBeNull();
    erreur.mockRestore();
  });
});
