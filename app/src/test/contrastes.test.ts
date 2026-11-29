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
// - un texte sans fond dans sa chaîne de classes atteint 4,5:1 contre le fond de l'élément parent qui en déclare un
//   (arbre JSX du fichier, voir fautesDeFondHerite) ;
// - chaque variante du composant Button atteint 4,5:1 entre son texte et son fond, au repos et au survol.
// Limite connue : un fond posé par un autre composant, ou calculé par une fonction d'un autre fichier, n'est pas
// contrôlé ici.
import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import couleursTailwind from 'tailwindcss/colors';
import configuration from '../../tailwind.config.js?raw';
import bouton from '../components/ui/Button.tsx?raw';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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

// Fond hérité (relecture adverse du 2026-11-29) : un texte gris de colonne « Aucune » sur bg-gray-100 (4,39:1) ou de
// ligne choisie sur bg-primary-50 (4,44:1) passait, sa chaîne de classes ne déclarant aucun fond. Lecture de l'arbre
// JSX de chaque fichier : un texte sans fond dans sa chaîne est contrôlé contre le fond posé à part sur le même
// élément (« ${actif ? 'bg-primary-50' : ''} »), sinon contre celui de l'élément parent le plus proche qui en
// déclare un ; une carte (composant Card, classe card, fond blanc) remet le fond au blanc. Sans fond trouvé, le
// contrôle sur blanc reste celui du test précédent. Les conditions sont suivies : un fond posé quand « actif » est
// vrai n'est pas opposé à un texte écrit quand « actif » est faux (message envoyé en blanc sur bleu, reçu en gris
// sur blanc). Le texte blanc est compris, et un fond rendu par une fonction du même fichier est lu (étiquettes du
// calendrier). Limite : un fond posé par un autre composant ou une fonction d'un autre fichier n'est pas vu.
type Conditions = Record<string, boolean>;
interface ChaineDeClasses {
  texte: string;
  conditions: Conditions;
}

const avec = (conditions: Conditions, condition: ts.Node, valeur: boolean): Conditions => ({
  ...conditions,
  [condition.getText()]: valeur,
});
const compatibles = (a: Conditions, b: Conditions): boolean =>
  Object.keys(a).every((cle) => !(cle in b) || b[cle] === a[cle]);

// Texte blanc compris : « text-white » posé sur un fond coloré (étiquettes du calendrier sur bg-warning-500, 2,15:1)
const CLASSE_TEXTE_OU_BLANC = new RegExp(
  String.raw`(?<![\w-])(?:[\w-]+:)*text-(white|(?:${FAMILLES_SURVEILLEES.join('|')})-\d+)\b`,
  'g',
);

// Fonds d'une chaîne : classes bg-…, et couleurs d'un dégradé (bg-gradient-to-r from-secondary-600 to-primary-600)
const ARRET_DEGRADE = /(?<![\w:-])(?:from|via|to)-([a-z]+-\d+)\b/g;
function fondsDe(chaine: string): string[] {
  const degrade = /bg-gradient-/.test(chaine) ? [...chaine.matchAll(ARRET_DEGRADE)] : [];
  return [...chaine.matchAll(CLASSE_FOND), ...degrade]
    .map((m) => couleur(m[1]))
    .filter((c): c is string => c !== undefined);
}

// Chaînes de classes d'un attribut className, chacune avec les conditions qui l'appliquent : littéraux, parties
// fixes d'un gabarit réunies (toujours appliquées ensemble), branches de « c ? a : b » et de « c && a », valeurs
// rendues par une fonction du même fichier (« ${getUrgencyColor(urgence)} »)
function chainesDeClasses(
  valeur: ts.Node,
  conditions: Conditions = {},
  fonctions = new Map<string, string[]>(),
): ChaineDeClasses[] {
  const suite = (n: ts.Node, c: Conditions = conditions) => chainesDeClasses(n, c, fonctions);
  if (ts.isCallExpression(valeur) && ts.isIdentifier(valeur.expression) && fonctions.has(valeur.expression.text)) {
    return fonctions.get(valeur.expression.text)!.map((texte) => ({ texte, conditions }));
  }
  if (ts.isStringLiteral(valeur) || ts.isNoSubstitutionTemplateLiteral(valeur))
    return [{ texte: valeur.text, conditions }];
  if (ts.isTemplateExpression(valeur)) {
    const fixe = [valeur.head.text, ...valeur.templateSpans.map((s) => s.literal.text)].join(' ');
    return [{ texte: fixe, conditions }, ...valeur.templateSpans.flatMap((s) => suite(s.expression))];
  }
  if (ts.isConditionalExpression(valeur)) {
    return [
      ...suite(valeur.whenTrue, avec(conditions, valeur.condition, true)),
      ...suite(valeur.whenFalse, avec(conditions, valeur.condition, false)),
    ];
  }
  if (ts.isBinaryExpression(valeur) && valeur.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
    return suite(valeur.right, avec(conditions, valeur.left, true));
  }
  const chaines: ChaineDeClasses[] = [];
  valeur.forEachChild((enfant) => chaines.push(...suite(enfant)));
  return chaines;
}

// Valeurs rendues par les fonctions du fichier (« const f = (…) => { switch … return 'bg-error-500'; } »)
function valeursRendues(arbre: ts.SourceFile): Map<string, string[]> {
  const fonctions = new Map<string, string[]>();
  const visiter = (n: ts.Node): void => {
    const fonction =
      ts.isVariableDeclaration(n) && n.initializer && ts.isArrowFunction(n.initializer)
        ? n.initializer
        : ts.isFunctionDeclaration(n)
          ? n
          : undefined;
    const nom = ts.isVariableDeclaration(n) || ts.isFunctionDeclaration(n) ? n.name : undefined;
    if (fonction?.body && nom && ts.isIdentifier(nom)) {
      const valeurs: string[] = [];
      const retours = (m: ts.Node): void => {
        if (ts.isReturnStatement(m) && m.expression)
          valeurs.push(...chainesDeClasses(m.expression).map((c) => c.texte));
        else if (!ts.isFunctionLike(m)) m.forEachChild(retours);
      };
      if (ts.isBlock(fonction.body)) retours(fonction.body);
      else valeurs.push(...chainesDeClasses(fonction.body).map((c) => c.texte));
      fonctions.set(nom.text, valeurs);
    }
    n.forEachChild(visiter);
  };
  visiter(arbre);
  return fonctions;
}

interface Fond {
  couleur: string;
  conditions: Conditions;
}

function fautesDeFondHerite(chemin: string, source: string): string[] {
  const icones = iconesImportees(source);
  const arbre = ts.createSourceFile(chemin, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const fonctions = valeursRendues(arbre);
  const fautes: string[] = [];
  // contexte : conditions des branches JSX (« c ? <a/> : <b/> », « c && <a/> ») qui mènent à l'élément
  const parcourir = (n: ts.Node, fondsParent: Fond[], contexte: Conditions): void => {
    if (ts.isConditionalExpression(n) && !ts.isJsxAttribute(n.parent)) {
      parcourir(n.whenTrue, fondsParent, avec(contexte, n.condition, true));
      parcourir(n.whenFalse, fondsParent, avec(contexte, n.condition, false));
      return;
    }
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
      parcourir(n.right, fondsParent, avec(contexte, n.left, true));
      return;
    }
    const balise = ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null;
    if (!balise) {
      n.forEachChild((enfant) => parcourir(enfant, fondsParent, contexte));
      return;
    }
    const nom = balise.tagName.getText(arbre);
    const attributs = balise.attributes.properties.filter(ts.isJsxAttribute);
    const decorative = icones.includes(nom) || attributs.some((a) => a.name.getText(arbre) === 'aria-hidden');
    const classe = attributs.find((a) => a.name.getText(arbre) === 'className')?.initializer;
    const chaines = (classe ? chainesDeClasses(classe, contexte, fonctions) : []).map((c) => ({
      ...c,
      fonds: fondsDe(c.texte),
    }));
    const fondsPropres = chaines.flatMap((c) => c.fonds.map((couleur) => ({ couleur, conditions: c.conditions })));
    const aPart = chaines.filter((c) => c.fonds.length > 0 && ![...c.texte.matchAll(CLASSE_TEXTE_OU_BLANC)].length);
    const fondsAPart = aPart.flatMap((c) => c.fonds.map((couleur) => ({ couleur, conditions: c.conditions })));
    const fondsDuTexte = fondsAPart.length > 0 ? fondsAPart : fondsParent;
    for (const chaine of decorative ? [] : chaines.filter((c) => c.fonds.length === 0)) {
      for (const m of chaine.texte.matchAll(CLASSE_TEXTE_OU_BLANC)) {
        const teinte = couleur(m[1]);
        const faibles = fondsDuTexte
          .filter((fond) => compatibles(fond.conditions, chaine.conditions))
          .filter((fond) => teinte !== undefined && contraste(teinte, fond.couleur) < SEUIL);
        if (faibles.length === 0) continue;
        const ligne = arbre.getLineAndCharacterOfPosition(balise.getStart(arbre)).line + 1;
        fautes.push(`${chemin}:${ligne} ${m[0]} sur ${faibles.map((f) => f.couleur).join(', ')}`);
      }
    }
    const carte = nom === 'Card' || chaines.some((c) => /(?<![\w-])card(?![\w-])/.test(c.texte));
    const blanc = [{ couleur: BLANC, conditions: contexte }];
    const fondsEnfants = fondsPropres.length > 0 ? fondsPropres : carte ? blanc : fondsParent;
    balise.attributes.forEachChild((enfant) => parcourir(enfant, fondsParent, contexte));
    if (ts.isJsxElement(n)) n.children.forEach((enfant) => parcourir(enfant, fondsEnfants, contexte));
  };
  parcourir(arbre, [], {});
  return fautes;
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

  it('un texte sans fond propre est lisible sur le fond de l’élément parent', () => {
    // Garde-fou : le contrôle voit le fond d'un parent, et pas celui d'une branche contraire de la même condition
    const parent = `const A = () => <div className="bg-gray-100"><p className="text-gray-500">x</p></div>;`;
    expect(fautesDeFondHerite('essai.tsx', parent)).toHaveLength(1);
    const branches = `const B = ({ v }: { v: boolean }) => (
      <div className={v ? 'bg-primary-600' : 'bg-white'}><span className={v ? 'text-white' : 'text-gray-500'}>x</span></div>
    );`;
    expect(fautesDeFondHerite('essai.tsx', branches)).toEqual([]);
    // ... et le fond rendu par une fonction du même fichier, sous un texte blanc
    const calcule = [
      'const C = () => {',
      "  const f = (u: string) => (u === 'a' ? 'bg-warning-500' : 'bg-error-700');",
      "  return <div className={`p-1 ${f('a')} text-white`}>x</div>;",
      '};',
    ].join('\n');
    expect(fautesDeFondHerite('essai.tsx', calcule)).toEqual([expect.stringContaining('text-white sur #f59e0b')]);
    const fautes = Object.entries(SOURCES).flatMap(([chemin, source]) => fautesDeFondHerite(chemin, source));
    expect(fautes).toEqual([]);
  });

  it('les textes indicatifs (placeholder) sont lisibles sur blanc', () => {
    // Relecture du 2026-11-29 : le preflight de Tailwind les écrit en gris 400 (2,54:1), teinte refusée pour du texte ;
    // la dernière règle ::placeholder lue l'emporte (celle de index.css vient après le preflight dans la couche base)
    // Lecture par le disque : importé avec ?raw, le preflight n'a livré aucune règle sous Vitest (essai du 2026-11-29)
    const preflight = readFileSync(createRequire(import.meta.url).resolve('tailwindcss/src/css/preflight.css'), 'utf8');
    const styles = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'index.css'), 'utf8');
    const regles = [preflight, styles].flatMap((css) => [...css.matchAll(/::placeholder[^{]*\{([^}]*)\}/g)]);
    const teintes = regles.flatMap((regle) => {
      const m = regle[1].match(/color:\s*theme\('colors\.(\w+)\.(\d+)'/);
      return m ? [`${m[1]}-${m[2]}`] : [];
    });
    expect(teintes.length).toBeGreaterThan(0);
    const teinte = teintes[teintes.length - 1];
    expect(contraste(couleur(teinte)!, BLANC)).toBeGreaterThanOrEqual(SEUIL);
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
