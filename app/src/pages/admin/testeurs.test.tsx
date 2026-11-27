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
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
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
          : [];
    return Promise.resolve({ docs });
  },
  // Comptage par agrégat (une lecture par tranche de 1 000 documents) plutôt que la lecture de chaque diagnostic
  getCountFromServer: (r: Requete) => {
    firestore.requetesComptees.push(r);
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
