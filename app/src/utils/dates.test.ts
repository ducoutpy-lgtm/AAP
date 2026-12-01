// Lecture tolérante des dates (relecture critique finale du 2026-12-01, sécurité, constat 1) : une valeur écrite par le
// kit Firebase sans contrôle de type (createdAt: "x", le: "x", deadline: "2026-12-31") faisait échouer l'appel à toDate()
// pendant l'affichage, et la page entière tombait (utilisateurs, tableau de bord, testeurs, contrôle des appels).
import { describe, expect, it } from 'vitest';
import { Timestamp } from 'firebase/firestore';
import { enDate } from './dates';

describe('enDate', () => {
  it('rend la date d’un Timestamp ou d’une Date', () => {
    const d = new Date(2026, 11, 1);
    expect(enDate(d)).toBe(d);
    expect(enDate(Timestamp.fromDate(d))?.getTime()).toBe(d.getTime());
  });

  it('valeur absente ou illisible (texte, nombre, objet sans toDate) : null, sans erreur', () => {
    expect(enDate(null)).toBeNull();
    expect(enDate(undefined)).toBeNull();
    for (const illisible of ['x', '2026-12-31', 42, {}]) {
      expect(enDate(illisible as unknown as Timestamp)).toBeNull();
    }
  });
});
