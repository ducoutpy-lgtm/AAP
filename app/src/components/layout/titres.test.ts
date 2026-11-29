// Titre de l'onglet par adresse (point 13 de la note du 2026-11-29) : toutes les pages s'appelaient « AAP Santé -
// Trouvez vos appels à projets », un lecteur d'écran ne pouvait pas dire sur quelle page on était arrivé.
import { describe, expect, it } from 'vitest';
import { titrePage } from './titres';

const APP = Object.values(
  import.meta.glob('../../App.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>,
)[0];

describe('titre de la page d’après l’adresse', () => {
  it('pages fixes, pages à paramètre et page introuvable', () => {
    expect(titrePage('/')).toBe('AAP Santé - Trouvez vos appels à projets');
    expect(titrePage('/aap/search')).toBe('Trouver des appels - AAP Santé');
    expect(titrePage('/aap/nouveau')).toBe('Nouvel appel - AAP Santé');
    expect(titrePage('/aap/k7Hx2')).toBe("Fiche de l'appel - AAP Santé");
    expect(titrePage('/aap/k7Hx2/candidater')).toBe('Candidater - AAP Santé');
    expect(titrePage('/aap/k7Hx2/candidature/a9/evaluer')).toBe('Évaluer une candidature - AAP Santé');
    expect(titrePage('/nimporte/quoi')).toBe('Page introuvable - AAP Santé');
  });

  it('barre oblique finale et majuscules : même page, même titre (le routeur les accepte)', () => {
    expect(titrePage('/faq/')).toBe('Questions fréquentes - AAP Santé');
    expect(titrePage('/FAQ')).toBe('Questions fréquentes - AAP Santé');
  });

  // Une page ajoutée à App.tsx sans titre garderait « Page introuvable » dans l'onglet
  it('chaque route de App.tsx a son titre', () => {
    const routes = [...APP.matchAll(/path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== '*');
    expect(routes.length).toBeGreaterThan(40);
    const sansTitre = routes.filter((p) => titrePage(p.replace(/:[^/]+/g, 'x1')).startsWith('Page introuvable'));
    expect(sansTitre).toEqual([]);
  });
});
