// Accessibilité contrôlée dans les sources (troisième passe du plan niveau A, point 13 de la note du 2026-11-29). Sur le
// modèle de sansEmoji.test.ts : le contrôle lit toutes les sources .tsx de src, tests exceptés, pour qu'un défaut
// corrigé ne revienne pas dans une autre page. Les tests Testing Library des pages vérifient le rendu ; ce fichier
// vérifie qu'aucune page n'a été oubliée.
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob(['../**/*.tsx', '!../**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

// Fin de la balise ouvrante qui commence à `debut` : le premier « > » hors des accolades JSX et des chaînes (une
// flèche « => » dans un onClick ne ferme pas la balise). Rend l'indice du « > » et si la balise se ferme d'elle-même.
function finDeBalise(texte: string, debut: number): { fin: number; autoFermante: boolean } | null {
  let accolades = 0;
  let guillemet: string | null = null;
  for (let i = debut; i < texte.length; i += 1) {
    const c = texte[i];
    if (guillemet) {
      if (c === guillemet) guillemet = null;
    } else if (accolades > 0 && (c === '"' || c === "'" || c === '`')) {
      guillemet = c;
    } else if (c === '{') {
      accolades += 1;
    } else if (c === '}') {
      accolades -= 1;
    } else if (c === '>' && accolades === 0) {
      return { fin: i, autoFermante: texte[i - 1] === '/' };
    }
  }
  return null;
}

interface Element {
  chemin: string;
  ligne: number;
  balise: string;
  contenu: string;
}

// Chaque élément `<nom ...>...</nom>` des sources (les éléments de même nom ne sont pas imbriqués dans ces contrôles)
function elements(nom: string): Element[] {
  const ouverture = new RegExp(`<${nom}(?=[\\s>])`, 'g');
  return Object.entries(SOURCES).flatMap(([chemin, texte]) => {
    const trouves: Element[] = [];
    for (const m of texte.matchAll(ouverture)) {
      const debut = m.index ?? 0;
      const fin = finDeBalise(texte, debut);
      if (!fin || fin.autoFermante) continue;
      const fermeture = texte.indexOf(`</${nom}>`, fin.fin);
      trouves.push({
        chemin,
        ligne: texte.slice(0, debut).split('\n').length,
        balise: texte.slice(debut, fin.fin + 1),
        contenu: fermeture === -1 ? '' : texte.slice(fin.fin + 1, fermeture),
      });
    }
    return trouves;
  });
}

const repere = (e: Element) => `${e.chemin}:${e.ligne}`;

describe('sources : accessibilité', () => {
  it('la lecture couvre bien les pages et les composants, tests exceptés', () => {
    expect(Object.keys(SOURCES)).toEqual(
      expect.arrayContaining(['./porteur/SearchAapPage.tsx', '../components/layout/Gabarit.tsx', '../App.tsx']),
    );
    expect(Object.keys(SOURCES).some((chemin) => chemin.includes('.test.'))).toBe(false);
    expect(elements('Button').length).toBeGreaterThan(50);
  });

  // Un bouton qui ne contient qu'une icône (corbeille, chevrons, suspension d'un compte) était annoncé « bouton » sans
  // rien dire de son effet. Limite : un contenu calculé ({...}) compte comme du texte.
  it('un bouton sans texte visible porte un nom (aria-label)', () => {
    const sansNom = [...elements('Button'), ...elements('button')].filter((e) => {
      const texte = e.contenu
        .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
        .replace(/<[A-Z][\w.]*\b[^<]*?\/>/g, '')
        .trim();
      return texte === '' && !/\baria-label(ledby)?=/.test(e.balise);
    });
    expect(sansNom.map(repere)).toEqual([]);
  });

  // Un bouton placé dans un lien (une vingtaine de « Voir tous », « Publier un appel », « Revenir »...) faisait deux
  // éléments interactifs imbriqués : deux arrêts de la touche Tab pour une seule action, annoncés « lien, bouton ».
  // Un seul élément : le lien, à l'apparence d'un bouton (LienBouton, LienExterneBouton).
  it('aucun bouton dans un lien', () => {
    const imbriques = [...elements('Link'), ...elements('a')].filter((e) =>
      /<(Button|button)(?=[\s>])/.test(e.contenu),
    );
    expect(imbriques.map(repere)).toEqual([]);
  });

  // Carte cliquable (rôle de bouton, activableAuClavier) qui contient un bouton ou un lien (cœur des favoris, « Annonce
  // officielle », « Évaluer ») : éléments interactifs imbriqués, annoncés « bouton » avec tout le texte de la carte, et
  // une frappe dans l'élément intérieur qui remontait à la carte (note du 2026-11-29, application, constat 10). Le lien
  // du titre couvre la carte (after:absolute after:inset-0), les autres commandes passent au-dessus (relative z-10).
  it('aucune carte cliquable ne contient de bouton ni de lien', () => {
    const imbriques = elements('Card').filter(
      (e) =>
        /\bonClick=/.test(e.balise) && /<(Button|button|a|Link|LienBouton|LienExterneBouton)(?=[\s>])/.test(e.contenu),
    );
    expect(imbriques.map(repere)).toEqual([]);
  });

  // Bandeau d'erreur (fond rouge clair, texte rouge) : affiché sans rôle, il n'était pas lu par un lecteur d'écran à son
  // apparition ; l'utilisateur aveugle ne savait pas pourquoi rien ne se passait. Rôle « alert », ou un rôle calculé
  // quand le même bandeau dit aussi un succès (« status »).
  it('un bandeau d’erreur est annoncé (role="alert")', () => {
    const muets = ['div', 'p', 'span']
      .flatMap((nom) => elements(nom))
      .filter((e) => /bg-error-50/.test(e.balise) && /text-error-/.test(e.balise) && !/\brole=/.test(e.balise));
    expect(muets.map(repere)).toEqual([]);
  });
});
