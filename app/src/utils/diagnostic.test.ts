// Tests du diagnostic sans compte de l'accueil (changement diagnostic-public, tâches 2.1 et 2.2, 2026-11-27) : option
// « diagnostic » de evaluerAppel (décision D1) et calcul du résultat depuis le document statistiquesPubliques/vitrine.
import { describe, expect, it } from 'vitest';
import { evaluerAppel } from './recommandations';
import {
  adaptesAMaStructure,
  appelDepuisVitrine,
  diagnostiquer,
  profilDepuisReponses,
  type AppelVitrine,
  type ReponsesDiagnostic,
} from './diagnostic';

// Date de clôture « AAAA-MM-JJ » d'un jour du calendrier compté depuis la date locale, comme l'écrit la vitrine : le
// décompte ne dépend ni de l'heure ni du fuseau du poste (même principe que recommandations.test.ts)
const jour = (jours: number) => {
  const auj = new Date();
  return new Date(Date.UTC(auj.getFullYear(), auj.getMonth(), auj.getDate() + jours)).toISOString().slice(0, 10);
};
const entree = (id: string, modifs: Partial<AppelVitrine> = {}): AppelVitrine => ({
  id,
  titre: `Appel ${id}`,
  financeur: 'ARS Île-de-France',
  cloture: jour(60),
  montantMax: null,
  territoires: ['ile-de-france'],
  destinataires: ['public'],
  objets: [],
  types: [],
  champ: 'medico-social',
  ...modifs,
});
const ehpadPublic91: ReponsesDiagnostic = { type: 'ehpad', statut: 'etablissement-public', codePostal: '91000' };
const ids = (cartes: { appel: AppelVitrine }[]) => cartes.map((c) => c.appel.id);
const national = (id: string, modifs: Partial<AppelVitrine> = {}) =>
  entree(id, { territoires: ['france'], financeur: 'CNSA', ...modifs });

describe('profil et appel depuis le diagnostic', () => {
  it('construit le profil des trois réponses, région déduite du code postal, sans objets du projet', () => {
    const p = profilDepuisReponses(ehpadPublic91);
    expect(p.typeEtablissement).toBe('ehpad');
    expect(p.structureType).toBe('etablissement-public');
    expect(p.address?.region).toBe('ile-de-france');
    expect(p.objetsProjet).toEqual([]);
    expect(profilDepuisReponses({ ...ehpadPublic91, codePostal: '20000' }).address?.region).toBe('corse');
    expect(profilDepuisReponses({ ...ehpadPublic91, codePostal: '97400' }).address?.region).toBe('la-reunion');
    expect(profilDepuisReponses({ ...ehpadPublic91, codePostal: '98000' }).address?.region).toBe('');
  });

  it("convertit une entrée de la vitrine en appel lisible par evaluerAppel (clôture à minuit UTC, comme l'import)", () => {
    const a = appelDepuisVitrine(
      entree('a', { cloture: '2026-12-15', types: ['EHPAD'], objets: ['prevention'], champ: 'sante' }),
    );
    expect(a.deadline).toEqual(new Date(Date.UTC(2026, 11, 15)));
    expect(a.title).toBe('Appel a');
    expect(a.financeurName).toBe('ARS Île-de-France');
    expect(a.territoriesEligible).toEqual(['ile-de-france']);
    expect(a.structureTypeEligible).toEqual(['EHPAD']);
    expect(a.qualification?.destinataires).toEqual(['public']);
    expect(a.qualification?.objets).toEqual(['prevention']);
    expect(a.scrapeMetadata?.champ).toBe('sante');
    expect(a.validation?.statut).toBe('validee');
    expect(appelDepuisVitrine(entree('b', { cloture: null })).deadline).toBeNull();
  });
});

describe('evaluerAppel, option diagnostic (D1)', () => {
  const profil = profilDepuisReponses(ehpadPublic91);

  it('garde un appel national non contredit, que le mode des recommandations écarte', () => {
    const appel = appelDepuisVitrine(national('n'));
    expect(evaluerAppel(appel, profil)).toBeNull();
    const r = evaluerAppel(appel, profil, { diagnostic: true });
    expect(r).not.toBeNull();
    expect(r?.raisons).toContain('Appel national, ouvert à toutes les régions');
  });

  it('écarte encore un appel national contredit : champ, statut, recherche seule, Horizon Europe', () => {
    const diag = (e: AppelVitrine) => evaluerAppel(appelDepuisVitrine(e), profil, { diagnostic: true });
    expect(diag(national('champ', { champ: 'sante' }))).toBeNull();
    expect(diag(national('statut', { destinataires: ['prive-lucratif'] }))).toBeNull();
    expect(diag(national('recherche', { objets: ['recherche-innovation'] }))).toBeNull();
    const horizon = national('horizon', { titre: 'HORIZON-HLTH-2027-01 : vieillissement', destinataires: ['tous'] });
    expect(diag(horizon)).toBeNull();
    expect(diag(national('type', { types: ['IME', 'MAS'] }))).toBeNull();
  });

  it('ne dépend pas des objets du projet', () => {
    const appel = appelDepuisVitrine(entree('a', { objets: ['prevention'] }));
    const avecObjets = evaluerAppel(appel, { ...profil, objetsProjet: ['prevention'] }, { diagnostic: true });
    const sansObjets = evaluerAppel(appel, profil, { diagnostic: true });
    expect(avecObjets).toEqual(sansObjets);
    expect(avecObjets?.raisons.some((r) => r.startsWith('Finance : '))).toBe(false);
    // un appel national au champ contraire reste écarté, même si un objet du profil y figure
    const contredit = appelDepuisVitrine(national('n', { champ: 'sante', objets: ['prevention'] }));
    expect(evaluerAppel(contredit, { ...profil, objetsProjet: ['prevention'] }, { diagnostic: true })).toBeNull();
  });

  it('ne compte que la région ou « france » : autre région et territoire non précisé écartés', () => {
    const diag = (e: AppelVitrine) => evaluerAppel(appelDepuisVitrine(e), profil, { diagnostic: true });
    expect(diag(entree('bretagne', { territoires: ['bretagne'] }))).toBeNull();
    expect(diag(entree('vide', { territoires: [] }))).toBeNull();
  });
});

describe('diagnostiquer', () => {
  it("EHPAD public de l'Essonne : décompte, échéances, fiches sans date, cartes de la région d'abord", () => {
    const r = diagnostiquer(
      [
        entree('proche', { cloture: jour(10) }),
        entree('sansdate', { cloture: null }),
        national('national', { cloture: jour(5) }),
        entree('loin', { cloture: jour(45) }),
        entree('bretagne', { territoires: ['bretagne'] }),
        entree('lucratif', { destinataires: ['prive-lucratif'] }),
        // vitrine publiée le lundi : un appel clos depuis n'est plus compté
        entree('clos', { cloture: jour(-1) }),
        national('sante', { champ: 'sante' }),
      ],
      ehpadPublic91,
    );
    expect(r.region).toBe('ile-de-france');
    expect(r.total).toBe(4);
    expect(r.clotureSous30Jours).toBe(2);
    expect(r.sansDate).toBe(1);
    expect(ids(r.cartes)).toEqual(['proche', 'loin', 'sansdate']);
    expect(r.autres).toBe(1);
    expect(r.cartes[0].jours).toBe(10);
    expect(r.cartes[2].jours).toBeNull();
    expect(r.cartes[0].raisons).toContain('Appel de votre région (Île-de-France)');
    expect(r.cartes[0].raisons).toContain('Ouvert à votre statut : établissements publics');
  });

  it("place les appels nationaux après ceux de la région, la clôture la plus proche d'abord", () => {
    const r = diagnostiquer(
      [
        national('n-sansdate', { cloture: null }),
        national('n-loin', { cloture: jour(40) }),
        national('n-proche', { cloture: jour(3) }),
        entree('region', { cloture: jour(80) }),
      ],
      ehpadPublic91,
    );
    expect(ids(r.cartes)).toEqual(['region', 'n-proche', 'n-loin']);
  });

  it('plus de trois appels : trois cartes et le nombre des autres', () => {
    const appels = Array.from({ length: 12 }, (_, i) => entree(`a${i}`, { cloture: jour(i + 1) }));
    const r = diagnostiquer(appels, ehpadPublic91);
    expect(r.total).toBe(12);
    expect(r.cartes).toHaveLength(3);
    expect(r.autres).toBe(9);
  });

  it('un à trois appels : toutes les cartes, aucun autre', () => {
    const r = diagnostiquer([entree('a'), entree('b')], ehpadPublic91);
    expect(r.total).toBe(2);
    expect(r.cartes).toHaveLength(2);
    expect(r.autres).toBe(0);
  });

  it('aucun appel : décompte nul, aucune carte, aucune ligne de montants', () => {
    for (const appels of [[], [entree('bretagne', { territoires: ['bretagne'] })]]) {
      const r = diagnostiquer(appels, ehpadPublic91);
      expect(r).toEqual({
        region: 'ile-de-france',
        total: 0,
        clotureSous30Jours: 0,
        sansDate: 0,
        montants: null,
        cartes: [],
        autres: 0,
      });
    }
  });

  it('montants : ligne seulement à partir de trois montants connus, sur les appels retenus', () => {
    const rares = diagnostiquer(
      [
        entree('a', { montantMax: 10000 }),
        entree('b', { montantMax: 50000 }),
        entree('c'),
        entree('d', { montantMax: 0 }),
        // montant d'un appel écarté : jamais compté
        entree('e', { montantMax: 900000, territoires: ['bretagne'] }),
      ],
      ehpadPublic91,
    );
    expect(rares.montants).toBeNull();
    const connus = diagnostiquer(
      [
        entree('a', { montantMax: 10000 }),
        entree('b', { montantMax: 50000 }),
        entree('c', { montantMax: 30000 }),
        entree('d'),
        entree('e', { montantMax: 900000, territoires: ['bretagne'] }),
      ],
      ehpadPublic91,
    );
    expect(connus.montants).toEqual({ max: 50000, connus: 3 });
    expect(connus.total).toBe(4);
  });

  it('région inconnue (98000) : appels nationaux seulement', () => {
    const r = diagnostiquer(
      [
        entree('idf'),
        entree('bretagne', { territoires: ['bretagne'] }),
        entree('vide', { territoires: [] }),
        national('national'),
      ],
      { ...ehpadPublic91, codePostal: '98000' },
    );
    expect(r.region).toBe('');
    expect(r.total).toBe(1);
    expect(ids(r.cartes)).toEqual(['national']);
    expect(r.cartes[0].raisons).toContain('Appel national, ouvert à toutes les régions');
  });

  it('type « autre » : appels ouverts à toute structure seulement, raison dite', () => {
    const r = diagnostiquer(
      [
        entree('tous', { destinataires: ['tous'] }),
        entree('associations', { destinataires: ['prive-non-lucratif'] }),
        entree('non-precise', { destinataires: [] }),
      ],
      { type: 'autre', statut: 'association', codePostal: '91000' },
    );
    expect(ids(r.cartes)).toEqual(['tous']);
    expect(r.cartes[0].raisons).toContain('Ouvert à toute structure');
  });

  it('statut sans destinataire déduit (exercice coordonné) : appels ouverts à toute structure seulement', () => {
    const r = diagnostiquer(
      [entree('tous', { destinataires: ['tous'], champ: 'sante' }), entree('public', { champ: 'sante' })],
      { type: 'msp', statut: 'exercice-coordonne', codePostal: '91000' },
    );
    expect(r.total).toBe(1);
    expect(ids(r.cartes)).toEqual(['tous']);
    expect(r.cartes[0].raisons).toContain('Ouvert à toute structure');
  });
});

// Piste 4 des dix diagnostics types (docs/DIAGNOSTICS_TYPES.md, choix D19 du 2026-11-29) : pour un profil indéterminé,
// seuls les appels « ouverts à toute structure » restaient, dont des appels de recherche (équipements de recherche en
// cancérologie proposés à une association de Guadeloupe de type « autre »)
describe('profil indéterminé : appels de recherche écartés (piste 4)', () => {
  const appels = [
    entree('soins', { destinataires: ['tous'], champ: 'sante', objets: ['coordination-parcours'] }),
    entree('recherche-seule', { destinataires: ['tous'], champ: 'sante', objets: ['recherche-innovation'] }),
    entree('recherche-equipement', {
      destinataires: ['tous'],
      champ: 'sante',
      objets: ['equipement', 'recherche-innovation'],
    }),
  ];
  const indetermines: [string, ReponsesDiagnostic][] = [
    ['type « autre »', { type: 'autre', statut: 'association', codePostal: '91000' }],
    ['statut sans destinataire', { type: 'msp', statut: 'exercice-coordonne', codePostal: '91000' }],
  ];
  it.each(indetermines)('%s : diagnostic et filtre écartent un appel qui finance la recherche', (_nom, reponses) => {
    expect(ids(diagnostiquer(appels, reponses).cartes)).toEqual(['soins']);
    const filtres = adaptesAMaStructure(appels.map(appelDepuisVitrine), profilDepuisReponses(reponses));
    expect(filtres.map((a) => a.title)).toEqual(['Appel soins']);
  });

  it('profil de recherche indéterminé, ou profil déterminé : inchangé', () => {
    // laboratoire de type « autre », type « recherche » en exercice coordonné : les trois appels restent
    expect(diagnostiquer(appels, { type: 'autre', statut: 'laboratoire', codePostal: '91000' }).total).toBe(3);
    expect(diagnostiquer(appels, { type: 'recherche', statut: 'exercice-coordonne', codePostal: '91000' }).total).toBe(
      3,
    );
    // EHPAD public : un appel de recherche et d'équipement du médico-social reste (règle de D1, objets non comparés)
    const ehpad = [
      entree('recherche-equipement', { destinataires: ['tous'], objets: ['equipement', 'recherche-innovation'] }),
    ];
    expect(diagnostiquer(ehpad, ehpadPublic91).total).toBe(1);
  });

  // Relecture adverse du 2026-11-29 (choix par défaut D19, à revoir) : un compte indéterminé (MSP en exercice coordonné)
  // qui a déclaré « recherche et innovation » dans ses objets perdait, dans le filtre « Adaptés à votre structure », tout
  // appel mixte qui compte la recherche. L'appel de recherche seule reste écarté par evaluerAppel en mode diagnostic, qui
  // ignore les objets du projet (décision D1)
  it('compte indéterminé qui déclare la recherche dans ses objets : le filtre garde les appels mixtes', () => {
    const msp = profilDepuisReponses({ type: 'msp', statut: 'exercice-coordonne', codePostal: '91000' });
    const titres = (objetsProjet: string[]) =>
      adaptesAMaStructure(appels.map(appelDepuisVitrine), { ...msp, objetsProjet }).map((a) => a.title);
    expect(titres(['recherche-innovation', 'coordination-parcours'])).toEqual([
      'Appel soins',
      'Appel recherche-equipement',
    ]);
    // Sans la recherche dans ses objets, ou sans objets (diagnostic de l'accueil) : inchangé
    expect(titres(['coordination-parcours'])).toEqual(['Appel soins']);
    expect(titres([])).toEqual(['Appel soins']);
    expect(
      ids(diagnostiquer(appels, { type: 'msp', statut: 'exercice-coordonne', codePostal: '91000' }).cartes),
    ).toEqual(['soins']);
  });
});

// Correction C4 de la relecture du diagnostic public (2026-11-27, décision « Ce soir ») : pour le type « Autre » ou un
// statut sans destinataire déduit, le diagnostic ne comptait que les appels ouverts à toute structure, mais le filtre
// « Adaptés à votre structure » de la recherche gardait aussi les autres : le nombre annoncé et la liste montrée
// différaient pour le même profil
describe('diagnostic et filtre « Adaptés à votre structure » : même nombre', () => {
  const appels = [
    entree('tous', { destinataires: ['tous'], champ: 'sante' }),
    entree('associations', { destinataires: ['prive-non-lucratif'], champ: 'sante' }),
    entree('public', { champ: 'sante' }),
    entree('non-precise', { destinataires: [], champ: 'sante' }),
    national('national', { destinataires: ['tous'], champ: 'sante' }),
    entree('bretagne', { territoires: ['bretagne'], destinataires: ['tous'] }),
  ];
  const cas: [string, ReponsesDiagnostic][] = [
    ['type « autre »', { type: 'autre', statut: 'association', codePostal: '91000' }],
    ['statut sans destinataire', { type: 'msp', statut: 'exercice-coordonne', codePostal: '91000' }],
    ['EHPAD public', ehpadPublic91],
    ['centre de santé associatif', { type: 'centre-sante', statut: 'association', codePostal: '91000' }],
  ];
  it.each(cas)('%s : le filtre retient les appels comptés par le diagnostic', (_nom, reponses) => {
    const diagnostic = diagnostiquer(appels, reponses);
    const parId = new Map(appels.map((e) => [appelDepuisVitrine(e), e.id]));
    const filtres = adaptesAMaStructure([...parId.keys()], profilDepuisReponses(reponses)).map((a) => parId.get(a));
    expect(filtres).toHaveLength(diagnostic.total);
    expect(filtres).toEqual(expect.arrayContaining(ids(diagnostic.cartes)));
  });
});
