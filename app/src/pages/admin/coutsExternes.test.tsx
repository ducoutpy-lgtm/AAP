// Page « Appels externes » (/admin/couts-ia) : quota de lectures (note du 2026-11-29, point 1). La page lisait jusqu'à
// 10 000 lignes de coutsIa (8 512 documents au 2026-11-26) et toutes les fiches publiées à chaque ouverture, soit près
// d'un cinquième du quota gratuit de 50 000 lectures par jour. Le cumul et le nombre d'appels viennent désormais
// d'agrégats sur toute la collection, le détail des 2 000 derniers appels, les fiches qualifiées d'un comptage.
// Firestore est remplacé par une doublure qui compte les documents rendus par getDocs ; la date du jour est fixée au
// 29 novembre 2026 (seule Date est simulée).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

type Contrainte =
  | { type: 'where'; champ: string; op: string; valeur: unknown }
  | { type: 'orderBy'; champ: string; sens: string }
  | { type: 'limit'; n: number };
type Requete = string | { nom: string; contraintes: Contrainte[] };

const etat = vi.hoisted(() => ({
  donnees: {} as Record<string, Record<string, unknown>[]>,
  // Documents rendus par getDocs, par collection (chacun est une lecture facturée)
  documentsLus: {} as Record<string, number>,
}));
vi.mock('../../config/firebase', () => ({ db: {} }));
// Champ éventuellement imbriqué (« validation.statut »)
const valeur = (d: Record<string, unknown>, champ: string) =>
  champ.split('.').reduce<unknown>((v, cle) => (v as Record<string, unknown> | undefined)?.[cle], d);
const repondre = (requete: Requete) => {
  const { nom, contraintes } = typeof requete === 'string' ? { nom: requete, contraintes: [] } : requete;
  let docs = (etat.donnees[nom] ?? []).map((d, i) => ({ id: `${nom}-${i}`, d }));
  for (const c of contraintes) {
    if (c.type === 'where') {
      if (c.op !== '==') throw new Error(`opérateur non simulé : ${c.op}`);
      docs = docs.filter((x) => valeur(x.d, c.champ) === c.valeur);
    } else if (c.type === 'orderBy') {
      const sens = c.sens === 'desc' ? -1 : 1;
      docs = [...docs].sort((a, b) => sens * ((a.d[c.champ] as Date).getTime() - (b.d[c.champ] as Date).getTime()));
    } else {
      docs = docs.slice(0, c.n);
    }
  }
  return { nom, docs };
};
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, nom: string) => nom,
  query: (nom: string, ...contraintes: Contrainte[]) => ({ nom, contraintes }),
  where: (champ: string, op: string, v: unknown) => ({ type: 'where', champ, op, valeur: v }),
  orderBy: (champ: string, sens = 'asc') => ({ type: 'orderBy', champ, sens }),
  limit: (n: number) => ({ type: 'limit', n }),
  sum: (champ: string) => ({ somme: champ }),
  getDocs: (requete: Requete) => {
    const { nom, docs } = repondre(requete);
    etat.documentsLus[nom] = (etat.documentsLus[nom] ?? 0) + docs.length;
    return Promise.resolve({ size: docs.length, docs: docs.map((x) => ({ id: x.id, data: () => x.d })) });
  },
  getCountFromServer: (requete: Requete) => Promise.resolve({ data: () => ({ count: repondre(requete).docs.length }) }),
  getAggregateFromServer: (requete: Requete, spec: Record<string, { somme: string }>) => {
    const { docs } = repondre(requete);
    const resultat = Object.fromEntries(
      Object.entries(spec).map(([alias, { somme }]) => [
        alias,
        docs.reduce((t, x) => t + (typeof x.d[somme] === 'number' ? (x.d[somme] as number) : 0), 0),
      ]),
    );
    return Promise.resolve({ data: () => resultat });
  },
}));

import CoutsExternesPage from './CoutsExternesPage';

// n lignes d'un millième d'euro, une toutes les « pas » minutes en remontant depuis le 29 novembre 2026 à 10 h
const lignes = (n: number, pasMinutes: number) =>
  Array.from({ length: n }, (_, i) => ({
    source: 'collecte',
    etape: i % 2 ? 'champ' : 'qualification',
    modele: 'claude-haiku-5-5',
    coutEuros: 0.001,
    le: new Date(new Date(2026, 10, 29, 10).getTime() - i * pasMinutes * 60_000),
  }));
const fiche = (status: string, statut?: string) => ({ status, ...(statut ? { validation: { statut } } : {}) });
const carte = (titre: string) => screen.getByText(titre).parentElement as HTMLElement;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 29, 12));
  etat.documentsLus = {};
  etat.donnees = {
    // Publiées et validées : une seule ; une publiée « Proposée », un brouillon validé, une publiée sans bloc
    aap: [fiche('published', 'validee'), fiche('published', 'proposee'), fiche('draft', 'validee'), fiche('published')],
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('appels externes : lectures bornées', () => {
  it('2 500 lignes : cumul et nombre d’appels exacts, 2 000 lignes lues au plus, fiches qualifiées comptées', async () => {
    // Une ligne toutes les 30 minutes : 2 500 lignes depuis début octobre, les 2 000 dernières depuis le 18 octobre
    etat.donnees.coutsIa = lignes(2500, 30);
    render(<CoutsExternesPage />);
    expect(await screen.findByRole('heading', { name: 'Appels externes' })).toBeInTheDocument();
    expect(carte('Cumul depuis le début')).toHaveTextContent('2,500 €');
    expect(carte('Cumul depuis le début')).toHaveTextContent(/2\s500 appels/);
    // Mois en cours exact : la fenêtre remonte avant le 1er novembre (1 365 lignes du 1er au 29 novembre à 10 h)
    expect(carte('Mois en cours, plafond 5 €')).toHaveTextContent('1,365 €');
    expect(carte('Mois en cours, plafond 5 €')).not.toHaveTextContent('au moins');
    expect(carte('Appels qualifiés visibles')).toHaveTextContent('1');
    expect(carte('Coût par appel qualifié')).toHaveTextContent('2,500 €');
    expect(screen.getByText(/Détail calculé sur les 2\s000 derniers appels, sur 2\s500 au total/)).toBeInTheDocument();
    expect(etat.documentsLus).toEqual({ coutsIa: 2000 });
  });

  it('toutes les lignes dans la fenêtre : pas de mention de fenêtre, mois exact', async () => {
    etat.donnees.coutsIa = lignes(30, 60);
    render(<CoutsExternesPage />);
    expect(await screen.findByRole('heading', { name: 'Appels externes' })).toBeInTheDocument();
    expect(carte('Cumul depuis le début')).toHaveTextContent('0,030 €');
    expect(carte('Mois en cours, plafond 5 €')).toHaveTextContent('0,030 €');
    expect(screen.queryByText(/Détail calculé sur les/)).toBeNull();
    expect(etat.documentsLus).toEqual({ coutsIa: 30 });
  });

  it('fenêtre pleine dans le mois : cumul du mois précédé de « au moins »', async () => {
    // Une ligne toutes les 10 minutes : les 2 500 lignes tiennent dans novembre, la fenêtre n'en garde que 2 000
    etat.donnees.coutsIa = lignes(2500, 10);
    render(<CoutsExternesPage />);
    expect(await screen.findByRole('heading', { name: 'Appels externes' })).toBeInTheDocument();
    expect(carte('Mois en cours, plafond 5 €')).toHaveTextContent('au moins 2,000 €');
    expect(etat.documentsLus).toEqual({ coutsIa: 2000 });
  });
});
