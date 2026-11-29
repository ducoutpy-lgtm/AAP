// Messages du journal en français (plan niveau A, point 17, tâche 4.4, 2026-11-29) : une cinquantaine d'appels
// console.error, console.warn et console.log de src gardaient un message anglais (« Error loading AAPs: »,
// « Error saving search: »...), mêlé aux messages français des autres pages. Chaque message littéral passé en premier
// argument doit commencer par un mot français.
// Ce test est rangé dans src/test, et non à côté du code de configuration, parce que la mesure de couverture
// (« npm run test:couverture ») écarte déjà ce dossier : un test qui lit le code comme du texte y ferait compter chaque
// fichier lu comme « chargé » (voir vitest.config.ts).
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob(['../**/*.tsx', '../**/*.ts', '!../**/*.test.tsx', '!../**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

// Premier mot du message entre apostrophes, guillemets ou accents graves, juste après console.error(, console.warn( ou
// console.log( ; \p{L} lit aussi les lettres accentuées (« Échec »), qui ne sont jamais des mots anglais de la liste.
const APPEL = /console\.(?:error|warn|log)\(\s*(["'`])\s*(\p{L}+)/gu;

// Mots anglais par lesquels commençaient les messages, et quelques voisins courants. « Message » n'y figure pas : le
// mot est aussi français (« Message non envoyé »).
const MOTS_ANGLAIS = new Set([
  'error',
  'errors',
  'failed',
  'failure',
  'cannot',
  'could',
  'unable',
  'loading',
  'fetching',
  'saving',
  'updating',
  'deleting',
  'creating',
  'sending',
  'invalid',
  'missing',
  'no',
  'not',
  'user',
  'profile',
  'warning',
  'unexpected',
  'unknown',
]);

type Message = { ligne: number; mot: string };

function premiersMots(texte: string): Message[] {
  return [...texte.matchAll(APPEL)].map((m) => ({
    ligne: texte.slice(0, m.index).split('\n').length,
    mot: m[2],
  }));
}

const anglais = (mot: string) => MOTS_ANGLAIS.has(mot.toLowerCase());

describe('messages du journal en français', () => {
  it('le repérage lit les trois appels, les trois sortes de guillemets et les lettres accentuées', () => {
    const exemple = [
      "console.error('Error loading AAPs:', err);",
      'console.warn("Failed to count");',
      'console.log(`Loading ${id}`);',
      "console.error('Échec de la lecture :', err);",
      "console.error('Profil non relu :', err);",
    ].join('\n');
    expect(premiersMots(exemple)).toEqual([
      { ligne: 1, mot: 'Error' },
      { ligne: 2, mot: 'Failed' },
      { ligne: 3, mot: 'Loading' },
      { ligne: 4, mot: 'Échec' },
      { ligne: 5, mot: 'Profil' },
    ]);
    expect(
      premiersMots(exemple)
        .filter((m) => anglais(m.mot))
        .map((m) => m.mot),
    ).toEqual(['Error', 'Failed', 'Loading']);
  });

  const lus = Object.entries(SOURCES).flatMap(([fichier, texte]) =>
    premiersMots(texte).map((m) => ({ fichier, ...m })),
  );

  it('des messages ont bien été lus dans tout src, tests exceptés', () => {
    expect(Object.keys(SOURCES).some((chemin) => chemin.includes('.test.'))).toBe(false);
    expect(lus.length).toBeGreaterThan(50);
  });

  it('aucun message du journal ne commence par un mot anglais', () => {
    expect(lus.filter((m) => anglais(m.mot)).map((m) => `${m.fichier}:${m.ligne} ${m.mot}`)).toEqual([]);
  });
});
