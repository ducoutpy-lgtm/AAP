// Tests des recommandations depuis le profil (changement recommandations-profil, semaine 2 du plan, 2026-11-13).
import { describe, expect, it } from 'vitest';
import {
  champDuProfil,
  destinatairesDuProfil,
  evaluerAppel,
  manquesDuProfil,
  recommander,
  regionDuProfil,
} from './recommandations';

// Échéance à minuit UTC d'un jour du calendrier compté depuis la date locale, comme l'import (décision 38) : le décompte
// ne dépend ni de l'heure ni du fuseau du poste (relecture, constat 40)
const dans = (jours: number) => {
  const auj = new Date();
  return new Date(Date.UTC(auj.getFullYear(), auj.getMonth(), auj.getDate() + jours));
};
const ehpad = {
  structureType: 'association',
  typeEtablissement: 'ehpad',
  objetsProjet: ['prevention'],
  address: { street: '', city: '', postalCode: '91000', region: 'ile-de-france' },
};
const appel = (id: string, modifs: Record<string, unknown> = {}) =>
  ({
    id,
    territoriesEligible: ['ile-de-france'],
    deadline: dans(60),
    validation: { statut: 'validee' },
    qualification: undefined,
    structureTypeEligible: undefined,
    scrapeMetadata: undefined,
    ...modifs,
  }) as never;

describe('profil', () => {
  it('déduit le statut, la région et le champ, et dit ce qui manque', () => {
    expect(destinatairesDuProfil('association')).toEqual(['prive-non-lucratif']);
    expect(destinatairesDuProfil('exercice-coordonne')).toEqual([]);
    expect(regionDuProfil({ address: { street: '', city: '', postalCode: '76000', region: '' } } as never)).toBe(
      'normandie',
    );
    expect(champDuProfil('ehpad')).toBe('medico-social');
    expect(champDuProfil('mco')).toBe('sante');
    expect(manquesDuProfil({} as never)).toEqual(['région', 'statut juridique', "type d'établissement"]);
    expect(manquesDuProfil(ehpad as never)).toEqual([]);
  });
});

describe('evaluerAppel', () => {
  it('garde la région avec sa raison, écarte une autre région, un appel clos ou non contrôlé', () => {
    const r = evaluerAppel(appel('a'), ehpad as never);
    expect(r?.points).toBe(3);
    expect(r?.raisons).toContain('Appel de votre région (Île-de-France)');
    expect(evaluerAppel(appel('b', { territoriesEligible: ['bretagne'] }), ehpad as never)).toBeNull();
    expect(evaluerAppel(appel('c', { deadline: dans(-2) }), ehpad as never)).toBeNull();
    expect(evaluerAppel(appel('d', { validation: { statut: 'proposee' } }), ehpad as never)).toBeNull();
  });

  it("compare le statut aux destinataires de l'appel", () => {
    const ouvert = evaluerAppel(
      appel('a', { qualification: { destinataires: ['prive-non-lucratif', 'public'], objets: [] } }),
      ehpad as never,
    );
    expect(ouvert?.points).toBe(6);
    // Piste 7 des dix diagnostics types (choix D19 du 2026-11-29) : « Ouvert aux Privé non lucratif (...), votre statut »
    // se lisait mal (accord, majuscule) ; même sens, formule correcte
    expect(ouvert?.raisons).toContain('Ouvert à votre statut : privé non lucratif (associations, fondations, ESPIC)');
    const gcs = evaluerAppel(
      appel('g', { qualification: { destinataires: ['public', 'prive-non-lucratif'], objets: [] } }),
      { ...ehpad, structureType: 'gcs' } as never,
    );
    expect(gcs?.raisons).toContain(
      'Ouvert à votre statut : établissements publics, privé non lucratif (associations, fondations, ESPIC)',
    );
    expect(
      evaluerAppel(appel('b', { qualification: { destinataires: ['recherche'], objets: [] } }), ehpad as never),
    ).toBeNull();
    const tous = evaluerAppel(appel('c', { qualification: { destinataires: ['tous'], objets: [] } }), ehpad as never);
    expect(tous?.raisons).toContain('Ouvert à toute structure');
    expect(evaluerAppel(appel('d'), ehpad as never)?.aVerifier).toContain("À qui s'adresse l'appel : non précisé");
  });

  it("compare le type d'établissement, les objets et le champ", () => {
    const cite = evaluerAppel(appel('a', { structureTypeEligible: ['EHPAD', 'autre'] }), ehpad as never);
    expect(cite?.raisons).toContain("Cite votre type d'établissement (EHPAD)");
    expect(evaluerAppel(appel('b', { structureTypeEligible: ['IME', 'MAS'] }), ehpad as never)).toBeNull();
    const objets = evaluerAppel(
      appel('c', { qualification: { destinataires: [], objets: ['prevention'] } }),
      ehpad as never,
    );
    expect(objets?.raisons.some((r) => r.startsWith('Finance : '))).toBe(true);
    const champ = evaluerAppel(appel('d', { scrapeMetadata: { champ: 'medico-social' } }), ehpad as never);
    expect(champ?.raisons).toContain('Appel du médico-social, comme votre établissement');
  });

  // Piste 3 des dix diagnostics types (docs/DIAGNOSTICS_TYPES.md, choix D19 du 2026-11-29) : « autre » parmi les types
  // cités empêchait l'exclusion par type (unité pour enfants autistes « IME, autre » montrée à un EHPAD)
  it("« autre » parmi les types cités n'empêche plus l'exclusion par un type connu d'un autre établissement", () => {
    expect(evaluerAppel(appel('a', { structureTypeEligible: ['IME', 'autre'] }), ehpad as never)).toBeNull();
    expect(evaluerAppel(appel('b', { structureTypeEligible: [' Autre ', 'MAS'] }), ehpad as never)).toBeNull();
    // « autre » seul, ou avec un type non répertorié : rien ne contredit le profil, la fiche reste
    expect(evaluerAppel(appel('c', { structureTypeEligible: ['autre'] }), ehpad as never)).not.toBeNull();
    expect(
      evaluerAppel(appel('d', { structureTypeEligible: ['IME', 'handicap', 'autre'] }), ehpad as never),
    ).not.toBeNull();
  });

  // Relecture adverse du 2026-11-29 : la consigne de l'extraction (scraping/extractor.py) ne nomme que MCO, SSR, EHPAD,
  // SSIAD, HAD et IME ; une MAS, un FAM ou un EAM n'y est qu'« autre » (appel de l'ARS Bretagne « MAS tous modes
  // d'accueil, EAM accueil de jour », lu « SSIAD, autre », écarté pour une MAS par la piste 3)
  it('garde pour un FAM, une MAS ou un EAM une fiche qui les range dans « autre »', () => {
    const mas = { ...ehpad, typeEtablissement: 'fam-mas' };
    expect(evaluerAppel(appel('a', { structureTypeEligible: ['SSIAD', 'autre'] }), mas as never)).not.toBeNull();
    expect(evaluerAppel(appel('b', { structureTypeEligible: ['IME', ' Autre '] }), mas as never)).not.toBeNull();
    // Sans « autre », un type connu d'un autre établissement écarte toujours la fiche
    expect(evaluerAppel(appel('c', { structureTypeEligible: ['SSIAD'] }), mas as never)).toBeNull();
  });

  // Relecture adverse du 2026-11-29, lecture stricte de la piste 3 (choix par défaut D19, à revoir) : « autre » n'est
  // ignoré que si la fiche ne nomme qu'un seul type connu ; le label Culture et Santé d'Île-de-France (« SSR, EHPAD, IME,
  // autre ») et le référentiel NF environnement de Nouvelle-Aquitaine (« EHPAD, IME, autre ») étaient retirés aux
  // hôpitaux MCO
  it('garde la fiche qui nomme plusieurs types connus et « autre », écarte celle qui en nomme un seul', () => {
    const mco = { ...ehpad, typeEtablissement: 'mco' };
    const had = { ...ehpad, typeEtablissement: 'had' };
    const ssiad = { ...ehpad, typeEtablissement: 'ssiad' };
    const label = appel('a', { structureTypeEligible: ['SSR', 'EHPAD', 'IME', 'autre'] });
    expect(evaluerAppel(label, mco as never)).not.toBeNull();
    expect(evaluerAppel(label, had as never)).not.toBeNull();
    expect(
      evaluerAppel(appel('b', { structureTypeEligible: ['EHPAD', 'IME', ' Autre '] }), mco as never),
    ).not.toBeNull();
    // Un seul type connu en plus de « autre » : les exclusions visées restent (UEEA et ESMS Numérique « IME, autre » pour
    // un EHPAD, plateformes de répit et SAFEE « EHPAD, autre » pour un SSIAD)
    expect(evaluerAppel(appel('c', { structureTypeEligible: ['IME', 'autre'] }), ehpad as never)).toBeNull();
    expect(evaluerAppel(appel('d', { structureTypeEligible: ['EHPAD', 'autre'] }), ssiad as never)).toBeNull();
    // Sans « autre », plusieurs types connus d'autres établissements écartent toujours la fiche
    expect(evaluerAppel(appel('e', { structureTypeEligible: ['EHPAD', 'IME'] }), mco as never)).toBeNull();
  });

  it('écarte un champ ou un objet qui contredit le profil, garde une fiche sans domaine avec réserve', () => {
    const recherche = { destinataires: ['prive-non-lucratif'], objets: ['recherche-innovation'] };
    expect(
      evaluerAppel(
        appel('a', {
          territoriesEligible: ['france'],
          scrapeMetadata: { champ: 'sante' },
          qualification: { destinataires: ['prive-non-lucratif'], objets: [] },
        }),
        ehpad as never,
      ),
    ).toBeNull();
    expect(evaluerAppel(appel('b', { qualification: recherche }), ehpad as never)).toBeNull();
    expect(
      evaluerAppel(
        appel('c', { scrapeMetadata: { champ: 'sante' }, structureTypeEligible: ['EHPAD'] }),
        ehpad as never,
      ),
    ).not.toBeNull();
    expect(evaluerAppel(appel('d'), ehpad as never)?.aVerifier).toContain("Domaine de l'appel non précisé");
    // clôture ce jour (minuit UTC du jour, comme l'import) : 0 jour, l'appel reste ouvert tout son dernier jour
    expect(evaluerAppel(appel('e', { deadline: dans(0) }), ehpad as never)?.raisons).toContain("Clôture aujourd'hui");
  });

  it('signale les appels nationaux, sans date ou proches de la clôture', () => {
    // Depuis le 2026-11-19 (question 29 a), un appel national a besoin d'un objet commun ou d'un type cité
    const national = evaluerAppel(
      appel('a', {
        territoriesEligible: ['france'],
        deadline: null,
        scrapeMetadata: { champ: 'medico-social' },
        qualification: { destinataires: [], objets: ['prevention'] },
      }),
      ehpad as never,
    );
    expect(national?.points).toBe(4);
    // un appel national sans rien de concret en commun (type, objet, champ) n'est pas recommandé
    expect(
      evaluerAppel(
        appel('n', {
          territoriesEligible: ['france'],
          qualification: { destinataires: ['prive-non-lucratif'], objets: [] },
        }),
        ehpad as never,
      ),
    ).toBeNull();
    expect(national?.aVerifier).toContain('Date de clôture non précisée');
    expect(evaluerAppel(appel('b', { deadline: dans(12) }), ehpad as never)?.raisons).toContain(
      'Clôture dans 12 jours',
    );
  });
});

describe('recommander', () => {
  it("garde les appels au seuil, les plus concordants d'abord, puis la clôture la plus proche", () => {
    const liste = recommander(
      [
        appel('national', {
          territoriesEligible: ['france'],
          scrapeMetadata: { champ: 'medico-social' },
          qualification: { destinataires: ['prive-non-lucratif'], objets: ['prevention'] },
        }),
        appel('loin', { deadline: dans(90) }),
        appel('proche', { deadline: dans(20) }),
        appel('faible', { territoriesEligible: ['france'] }),
        appel('autre', { territoriesEligible: ['bretagne'] }),
      ],
      ehpad as never,
    );
    expect(liste.map((r) => (r.aap as { id: string }).id)).toEqual(['national', 'proche', 'loin']);
  });
});

// Question 29 (a), décision du 2026-11-19 : tirage de vingt recommandations jugé à environ 4 pertinentes sur 20
describe('règles plus strictes (recommandations-plus-strictes)', () => {
  const tousLesStatuts = ['public', 'prive-non-lucratif', 'prive-lucratif', 'collectivites', 'recherche'];

  it('un appel ouvert à toutes les familles ou aux équipes de recherche ne donne pas de point de statut', () => {
    const large = evaluerAppel(
      appel('a', { qualification: { destinataires: tousLesStatuts, objets: [] } }),
      ehpad as never,
    );
    expect(large?.points).toBe(3); // région seulement
    const recherche = evaluerAppel(
      appel('b', { qualification: { destinataires: ['prive-non-lucratif', 'recherche'], objets: [] } }),
      ehpad as never,
    );
    expect(recherche?.points).toBe(3);
    const tous = evaluerAppel(appel('c', { qualification: { destinataires: ['tous'], objets: [] } }), ehpad as never);
    expect(tous?.points).toBe(3);
  });

  it('un appel national n est recommandé que sur un type d établissement cité ou un objet commun', () => {
    const national = { territoriesEligible: ['france'], scrapeMetadata: { champ: 'medico-social' } };
    expect(
      evaluerAppel(
        appel('a', { ...national, qualification: { destinataires: ['prive-non-lucratif'], objets: [] } }),
        ehpad as never,
      ),
    ).toBeNull();
    const avecObjet = evaluerAppel(
      appel('b', { ...national, qualification: { destinataires: ['prive-non-lucratif'], objets: ['prevention'] } }),
      ehpad as never,
    );
    expect(avecObjet).not.toBeNull();
    const avecType = evaluerAppel(
      appel('c', { ...national, structureTypeEligible: ['EHPAD'], qualification: { destinataires: [], objets: [] } }),
      ehpad as never,
    );
    expect(avecType).not.toBeNull();
  });
});

describe('programme européen de recherche (question 29 a, tirage du 2026-11-19)', () => {
  it('un appel Horizon Europe n est recommandé qu à une structure qui fait de la recherche', () => {
    const horizon = {
      territoriesEligible: ['france'],
      title: 'HORIZON-HLTH-2027-01-DISEASE-08 : antimicrobiens',
      financeurName: 'Commission européenne',
      qualification: { destinataires: ['tous'], objets: ['prevention'] },
    };
    expect(evaluerAppel(appel('a', horizon), ehpad as never)).toBeNull();
    expect(
      evaluerAppel(
        appel('b', { ...horizon, title: 'Antimicrobiens', financeurName: 'Horizon Europe – Cluster Santé' }),
        ehpad as never,
      ),
    ).toBeNull();
    const labo = {
      ...ehpad,
      structureType: 'laboratoire',
      typeEtablissement: 'recherche',
      objetsProjet: ['prevention'],
    };
    expect(evaluerAppel(appel('c', horizon), labo as never)).not.toBeNull();
  });
});
