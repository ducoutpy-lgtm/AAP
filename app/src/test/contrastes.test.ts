// Contrastes des textes (plan niveau A, point 11, tâche 3.1, 2026-11-29). L'audit du 2026-11-24 (« Contrastes
// insuffisants ») relevait des messages d'erreur en text-error-500 (environ 3,8:1 sur blanc), le bouton danger en
// texte blanc sur bg-error-500, les dates urgentes en text-warning-600 (environ 3,2:1) et text-gray-400 (environ
// 2,5:1) employé pour du texte. Les règles d'accessibilité WCAG 2.1 (critère 1.4.3, niveau AA) demandent 4,5:1 pour
// un texte courant.
//
// Règle vérifiée ici, avec les couleurs de la palette réelle (tailwind.config.js, et le gris par défaut de Tailwind,
// que la configuration ne redéfinit pas) :
// - familles surveillées : toutes celles de la palette du projet et des palettes par défaut de Tailwind (relecture
//   adverse du 2026-11-29 : la règle ne voyait que error, warning et gray ; text-yellow-600, 2,94:1, et
//   text-amber-600, même teinte que warning-600, passaient) ;
// - dans les sources .tsx de src (tests exceptés), une classe text-<famille>-<teinte> de ces familles dont le
//   contraste sur blanc est inférieur à 4,5:1 est refusée ;
// - exception 1 : la ligne rend une icône (balise d'un composant importé de 'lucide-react') ou un élément
//   aria-hidden ; une icône décorative n'est pas un texte et peut garder une teinte claire ;
// - exception 2 : la ligne déclare son propre fond (classe bg-… sans préfixe de variante) et la teinte atteint
//   4,5:1 contre chacun de ces fonds (pied de page sombre en text-gray-400 sur bg-gray-900) ;
// - chaque variante du composant Button atteint 4,5:1 entre son texte et son fond, au repos et au survol.
// Limite connue : une teinte lisible sur blanc mais posée sur un fond clair coloré déclaré ailleurs n'est pas
// contrôlée ici (par exemple text-error-600 sur bg-error-50 des bandeaux d'erreur, environ 4,4:1).
import { describe, expect, it } from 'vitest';
import couleursTailwind from 'tailwindcss/colors';
import configuration from '../../tailwind.config.js?raw';
import bouton from '../components/ui/Button.tsx?raw';

const SOURCES = import.meta.glob(['../**/*.tsx', '!../**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const BLANC = '#ffffff';
const SEUIL = 4.5;

// Familles de la configuration : blocs « nom: { 50: '#…', … } » sans accolade intérieure (colors, extend et theme,
// qui en contiennent, sont écartés d'office)
function paletteDuProjet(): Record<string, Record<string, string>> {
  const palette: Record<string, Record<string, string>> = {};
  for (const [, nom, corps] of configuration.matchAll(/\b(\w+): \{([^{}]*)\}/g)) {
    const teintes = Object.fromEntries([...corps.matchAll(/(\d+): '(#[0-9a-fA-F]{6})'/g)].map((m) => [m[1], m[2]]));
    if (Object.keys(teintes).length > 0) palette[nom] = teintes;
  }
  return palette;
}

// Palettes par défaut de Tailwind, sauf les noms dépréciés (leur lecture écrit un avertissement) et les couleurs sans
// teinte ; celles du projet l'emportent (error, warning, primary, success redéfinies dans tailwind.config.js)
const DEPRECIEES = ['lightBlue', 'warmGray', 'trueGray', 'coolGray', 'blueGray'];
const SANS_TEINTE = ['inherit', 'current', 'transparent', 'black', 'white'];
const PALETTE: Record<string, Record<string, string>> = {};
for (const nom of Object.keys(couleursTailwind)) {
  if (DEPRECIEES.includes(nom) || SANS_TEINTE.includes(nom)) continue;
  PALETTE[nom] = (couleursTailwind as unknown as Record<string, Record<string, string>>)[nom];
}
Object.assign(PALETTE, paletteDuProjet());
const FAMILLES_SURVEILLEES = Object.keys(PALETTE);

// « error-500 » -> '#ef4444' ; « white » -> blanc ; teinte inconnue -> undefined
function couleur(nom: string): string | undefined {
  if (nom === 'white') return BLANC;
  const [famille, teinte] = nom.split('-');
  return PALETTE[famille]?.[teinte];
}

// Luminance relative et rapport de contraste, formules des WCAG 2.1
function luminance(hex: string): number {
  const [r, v, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
}

function contraste(a: string, b: string): number {
  const [clair, sombre] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (clair + 0.05) / (sombre + 0.05);
}

// Noms locaux des composants importés de lucide-react (« X as Fermer » donne « Fermer »)
function iconesImportees(source: string): string[] {
  const bloc = source.match(/import\s*\{([^}]*)\}\s*from\s*'lucide-react'/);
  if (!bloc) return [];
  return bloc[1]
    .split(',')
    .map((nom) => nom.replace(/^.*\sas\s/, '').trim())
    .filter((nom) => nom !== '');
}

const CLASSE_TEXTE = new RegExp(
  String.raw`(?<![\w-])(?:[\w-]+:)*text-((?:${FAMILLES_SURVEILLEES.join('|')})-\d+)\b`,
  'g',
);
// Fond déclaré sans préfixe de variante (hover:bg-… est écarté par le refus des deux-points devant)
const CLASSE_FOND = /(?<![\w:-])bg-(white|[a-z]+-\d+)\b/g;

function fautesDuFichier(chemin: string, source: string): string[] {
  const icones = iconesImportees(source);
  const balise = icones.length > 0 ? new RegExp(String.raw`<(?:${icones.join('|')})\b`) : null;
  return source.split('\n').flatMap((ligne, i) => {
    if (/aria-hidden/.test(ligne) || balise?.test(ligne)) return [];
    // Fond contrôlé : celui que déclare la même chaîne de classes (entre guillemets ou accents graves), sinon le blanc
    // (2026-11-29 : un bandeau text-error-600 sur bg-error-50, 4,41:1, passait parce que la teinte était lisible sur
    // blanc). Par chaîne et non par ligne : « actif ? 'bg-primary-600 text-white' : 'bg-white text-gray-700' » porte
    // deux fonds, chacun pour son texte.
    return ligne.split(/['"`]/).flatMap((chaine) => {
      const fonds = [...chaine.matchAll(CLASSE_FOND)]
        .map((m) => couleur(m[1]))
        .filter((c): c is string => c !== undefined);
      const fondsControles = fonds.length > 0 ? fonds : [BLANC];
      return [...chaine.matchAll(CLASSE_TEXTE)].flatMap((m) => {
        const teinte = couleur(m[1]);
        if (teinte === undefined || fondsControles.every((fond) => contraste(teinte, fond) >= SEUIL)) return [];
        return [`${chemin}:${i + 1} ${m[0]}`];
      });
    });
  });
}

describe('contrastes des textes', () => {
  it('la formule et la palette donnent les rapports attendus', () => {
    // Valeur de référence connue : #767676 est le gris le plus clair qui atteint 4,5:1 sur blanc
    expect(contraste('#767676', BLANC)).toBeCloseTo(4.54, 2);
    // Teintes relevées par l'audit, sous le seuil
    expect(contraste(couleur('error-500')!, BLANC)).toBeCloseTo(3.76, 2);
    expect(contraste(couleur('warning-600')!, BLANC)).toBeCloseTo(3.19, 2);
    expect(contraste(couleur('gray-400')!, BLANC)).toBeCloseTo(2.54, 2);
    // Teintes de remplacement, au-dessus du seuil
    expect(contraste(couleur('error-600')!, BLANC)).toBeGreaterThanOrEqual(SEUIL);
    expect(contraste(couleur('warning-700')!, BLANC)).toBeGreaterThanOrEqual(SEUIL);
    expect(contraste(couleur('gray-500')!, BLANC)).toBeGreaterThanOrEqual(SEUIL);
  });

  it('aucun texte d’une famille de couleur sous 4,5:1, icônes exceptées', () => {
    // Garde-fou : la lecture couvre bien les composants et les pages, tests exceptés
    expect(Object.keys(SOURCES)).toEqual(
      expect.arrayContaining(['../components/ui/Input.tsx', '../pages/porteur/SearchAapPage.tsx']),
    );
    expect(Object.keys(SOURCES).some((chemin) => chemin.includes('.test.'))).toBe(false);
    const fautes = Object.entries(SOURCES).flatMap(([chemin, source]) => fautesDuFichier(chemin, source));
    expect(fautes).toEqual([]);
  });

  it('chaque variante du bouton a un texte lisible sur son fond, au repos et au survol', () => {
    const bloc = bouton.match(/const variantClasses = \{([^}]*)\}/);
    expect(bloc).not.toBeNull();
    const variantes = [...bloc![1].matchAll(/(\w+): '([^']*)'/g)];
    expect(variantes.map((v) => v[1])).toEqual(['primary', 'secondary', 'danger', 'ghost']);
    const fautes = variantes.flatMap(([, nom, classes]) => {
      const texte = couleur(classes.match(/(?<![\w:-])text-(white|[a-z]+-\d+)\b/)?.[1] ?? '');
      const fonds = [...classes.matchAll(/(?<![\w-])(?:hover:)?bg-(white|[a-z]+-\d+)\b/g)].map((m) => m[1]);
      // Sans fond au repos (variante ghost), le bouton est posé sur la page blanche
      if (!/(?<![\w:-])bg-/.test(classes)) fonds.push('white');
      expect(texte).toBeDefined();
      return fonds
        .filter((fond) => contraste(texte!, couleur(fond)!) < SEUIL)
        .map((fond) => `${nom} : texte sur bg-${fond} (${contraste(texte!, couleur(fond)!).toFixed(2)}:1)`);
    });
    expect(fautes).toEqual([]);
  });
});
