// Ligne des diagnostics de la page Testeurs (changement diagnostic-public, tâche 5.2, 2026-11-27) : nombre de
// diagnostics de l'accueil, part sans résultat et comptes créés après un diagnostic (marque origine « diagnostic » du
// profil, décision D6). Scénario « Suivi par l'administrateur » de la spec : trois diagnostics dont un sans résultat.
// Firestore est remplacé par une doublure.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

type Requete = string | { nom: string; contraintes: unknown[] };
const nomDe = (r: Requete) => (typeof r === 'string' ? r : r.nom);

const firestore = vi.hoisted(() => ({
  comptes: { tous: 3, sansResultat: 1 } as { tous: number; sansResultat: number } | null,
  requetesComptees: [] as unknown[],
  // Lignes du journal en base (comptage) et documents rendus par chaque lecture du journal
  journalTotal: 0,
  lecturesJournal: [] as number[],
  // Première ligne du journal écrite avec le: "x" (relecture du 2026-12-01, constat 1)
  leIllisible: false,
}));
vi.mock('../../config/firebase', () => ({ db: {} }));

// Lecture du journal : autant de lignes que la base en contient, dans la limite demandée (une lecture sans limite rend
// tout) ; une connexion de p1 par minute, la plus récente d'abord
function lignesJournal(r: Requete) {
  const contraintes = typeof r === 'string' ? [] : r.contraintes;
  const borne = contraintes.find((c): c is { limit: number } => typeof c === 'object' && c !== null && 'limit' in c);
  const n = Math.min(firestore.journalTotal, borne ? borne.limit : Infinity);
  firestore.lecturesJournal.push(n);
  return Array.from({ length: n }, (_, i) => ({
    id: `j${i}`,
    data: () => ({
      userId: 'p1',
      role: 'porteur',
      action: 'connexion',
      le: firestore.leIllisible && i === 0 ? 'x' : new Date(Date.now() - i * 60_000),
    }),
  }));
}
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nom: string) => nom,
  query: (nom: string, ...contraintes: unknown[]) => ({ nom, contraintes }),
  orderBy: (champ: string, sens: string) => ({ orderBy: champ, sens }),
  limit: (n: number) => ({ limit: n }),
  where: (champ: string, op: string, valeur: unknown) => ({ champ, op, valeur }),
  getDocs: (r: Requete) => {
    const nom = nomDe(r);
    const docs =
      nom === 'users'
        ? [
            {
              id: 'p1',
              data: () => ({ email: 'p1@exemple.fr', userType: 'porteur', createdAt: new Date(2026, 10, 1) }),
            },
            {
              id: 'p2',
              data: () => ({ email: 'p2@exemple.fr', userType: 'porteur', createdAt: new Date(2026, 10, 2) }),
            },
          ]
        : nom === 'porteurProfiles'
          ? [
              { id: 'p1', data: () => ({ structureName: 'EHPAD Les Tilleuls', origine: 'diagnostic' }) },
              { id: 'p2', data: () => ({ structureName: 'SSIAD du Val' }) },
            ]
          : nom === 'journal'
            ? lignesJournal(r)
            : [];
    return Promise.resolve({ docs });
  },
  // Comptage par agrégat (une lecture par tranche de 1 000 documents) plutôt que la lecture de chaque diagnostic
  getCountFromServer: (r: Requete) => {
    firestore.requetesComptees.push(r);
    if (nomDe(r) === 'journal') return Promise.resolve({ data: () => ({ count: firestore.journalTotal }) });
    if (!firestore.comptes) return Promise.reject(new Error('Missing or insufficient permissions.'));
    const sansResultat = typeof r !== 'string' && r.contraintes.length > 0;
    const count = sansResultat ? firestore.comptes.sansResultat : firestore.comptes.tous;
    return Promise.resolve({ data: () => ({ count }) });
  },
}));

import TesteursPage from './TesteursPage';

const afficher = () =>
  render(
    <MemoryRouter>
      <TesteursPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  firestore.comptes = { tous: 3, sansResultat: 1 };
  firestore.requetesComptees = [];
  firestore.journalTotal = 0;
  firestore.lecturesJournal = [];
  firestore.leIllisible = false;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('TesteursPage : diagnostics de l’accueil', () => {
  it('trois diagnostics dont un sans résultat, un compte créé après un diagnostic', async () => {
    afficher();
    const ligne = await screen.findByText(/diagnostics? de l'accueil/);
    expect(ligne).toHaveTextContent("3 diagnostics de l'accueil, dont 1 sans résultat (33 %)");
    expect(ligne).toHaveTextContent('1 compte créé après un diagnostic');
    // Le comptage « sans résultat » porte sur trouves == 0, dans la collection diagnostics
    expect(firestore.requetesComptees).toContainEqual({
      nom: 'diagnostics',
      contraintes: [{ champ: 'trouves', op: '==', valeur: 0 }],
    });
  });

  it('aucun diagnostic : pas de pourcentage inventé', async () => {
    firestore.comptes = { tous: 0, sansResultat: 0 };
    afficher();
    const ligne = await screen.findByText(/diagnostics? de l'accueil/);
    expect(ligne).toHaveTextContent("0 diagnostic de l'accueil");
    expect(ligne).not.toHaveTextContent('%');
  });

  it('compteur illisible (règle pas encore en ligne) : le reste de la page s’affiche', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    firestore.comptes = null;
    afficher();
    expect(await screen.findByText('Compteur des diagnostics non chargé.')).toBeInTheDocument();
    expect(screen.getByText('p1@exemple.fr')).toBeInTheDocument();
    expect(screen.getByText('EHPAD Les Tilleuls')).toBeInTheDocument();
  });
});

// Quota de lectures (note du 2026-11-29, application, constat 4) : la page lisait jusqu'à 5 000 lignes du journal et
// prenait leur nombre pour le total. Le total vient d'un comptage, le détail d'une fenêtre bornée, signalée à l'écran.
describe('TesteursPage : journal lu sur une fenêtre bornée', () => {
  it('5 000 actions en base : total par comptage, 1 000 lignes lues au plus, fenêtre signalée', async () => {
    firestore.journalTotal = 5000;
    afficher();
    expect(await screen.findByText(/5\s000 actions journalisées/)).toBeInTheDocument();
    expect(firestore.requetesComptees).toContain('journal');
    expect(firestore.lecturesJournal.length).toBeGreaterThan(0);
    expect(Math.max(...firestore.lecturesJournal)).toBeLessThanOrEqual(1000);
    expect(screen.getByText(/Détail calculé sur les 1\s000 dernières actions/)).toBeInTheDocument();
  });

  it('peu d’actions : tout est lu, aucune mention de fenêtre', async () => {
    firestore.journalTotal = 3;
    afficher();
    expect(await screen.findByText(/3 actions journalisées/)).toBeInTheDocument();
    expect(screen.queryByText(/Détail calculé sur les/)).not.toBeInTheDocument();
  });
});

// Relecture critique finale du 2026-12-01 (sécurité, constat 1) : une ligne écrite avec le: "x" par le kit Firebase
// faisait échouer la page à chaque ouverture, et la ligne ne s'efface pas depuis l'application
describe('TesteursPage : date de ligne illisible', () => {
  it('la page s’affiche malgré une ligne du journal à la date illisible', async () => {
    firestore.journalTotal = 3;
    firestore.leIllisible = true;
    afficher();
    expect(await screen.findByText(/3 actions journalisées/)).toBeInTheDocument();
    expect(screen.getByText('p1@exemple.fr')).toBeInTheDocument();
  });
});
