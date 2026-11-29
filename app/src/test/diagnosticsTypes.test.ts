// Dix diagnostics types sur la vraie vitrine du 2026-11-29 (changement diagnostic-public, tâche 7.1, partie contenu ;
// jugement de chaque carte dans docs/DIAGNOSTICS_TYPES.md). Pourquoi une vitrine figée plutôt que des appels inventés :
// la règle de sélection se juge sur les fiches réellement publiées (298 appels publiés, validés et non clos au jour de
// la publication, document public statistiquesPubliques/vitrine). Pourquoi la date figée au 2026-11-29 : sans elle, les
// appels se clôturent au fil des jours et le résultat changerait d'une exécution à l'autre.
// Les propriétés vérifiées sont celles de la décision D1 (design.md) : territoire égal à la région ou « france »,
// destinataires compatibles avec le statut (« tous » ou non précisés gardés ; « tous » seul pour un profil
// indéterminé), champ compatible avec le type, appel non clos, cartes de la région d'abord. Le total, les échéances sous
// 30 jours et les trois appels montrés sont aussi fixés, pour que le document reste vrai : une modification de la règle
// qui les change doit mettre à jour le document dans le même commit.
// Pistes 3 (« autre » parmi les types cités) et 4 (appels de recherche pour un profil indéterminé) appliquées le
// 2026-11-29 au soir (choix D19) : chaque chiffre changé garde son ancienne valeur en commentaire, et le document compte
// désormais 9 cartes pertinentes, 10 discutables et 11 hors sujet (8, 7 et 15 avant).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import vitrineFigee from './donnees/vitrine_2026-11-29.json';
import {
  appelDepuisVitrine,
  diagnostiquer,
  profilDepuisReponses,
  retenuPourLaStructure,
  type ReponsesDiagnostic,
  type Vitrine,
} from '../utils/diagnostic';
import { champDuProfil, destinatairesDuProfil } from '../utils/recommandations';
import { regionDepuisCodePostal } from '../pages/onboarding/parcours';

const vitrine = vitrineFigee as Vitrine;
const JOUR_DE_LA_VITRINE = '2026-11-29';

interface CasType {
  nom: string;
  reponses: ReponsesDiagnostic;
  total: number;
  sous30: number;
  cartes: string[]; // identifiants des appels montrés, dans l'ordre de l'écran
}

// Types et statuts pris dans TYPES_ETABLISSEMENT et FORMES_JURIDIQUES ; dix régions différentes, dont la Guadeloupe
const CAS: CasType[] = [
  {
    nom: 'EHPAD public, Évry (91)',
    reponses: { type: 'ehpad', statut: 'etablissement-public', codePostal: '91000' },
    total: 12, // 13 avant la piste 3 : UEEA des Hauts-de-Seine (« IME, autre ») écartée
    sous30: 2,
    cartes: ['scraped-2a9520a7545de3b8', 'scraped-1d9df07eaa59b5e9', 'scraped-d7dd5770f98f448c'],
  },
  {
    nom: 'SSIAD associatif, Lyon (69)',
    reponses: { type: 'ssiad', statut: 'association', codePostal: '69003' },
    total: 15, // 16 avant la piste 3 : plateformes de répit (« EHPAD, autre ») écartées
    sous30: 2,
    cartes: ['scraped-0e3bbefb31a7881f', 'scraped-2e93f4cbcafbd970', 'scraped-ce6c83274c5661db'],
  },
  {
    nom: 'IME associatif, Marseille (13)',
    reponses: { type: 'ime', statut: 'association', codePostal: '13008' },
    total: 13, // 14 avant la piste 3 : SAFEE (« EHPAD, autre »), qui clôturait sous 30 jours, écartée
    sous30: 1,
    cartes: ['scraped-918a947ea3bbc3a6', 'scraped-cda9442ced57dbd2', 'scraped-01bc31063285438a'],
  },
  {
    nom: 'Centre de santé municipal, Toulouse (31)',
    reponses: { type: 'centre-sante', statut: 'collectivite', codePostal: '31000' },
    total: 33,
    sous30: 6,
    cartes: ['scraped-8971175309364ead', 'scraped-9a1ed65c7fc4e18a', 'scraped-308f665dbf6790bb'],
  },
  {
    nom: 'ESAT associatif, Lille (59)',
    reponses: { type: 'esat', statut: 'association', codePostal: '59000' },
    total: 12,
    sous30: 6,
    cartes: ['scraped-0f9bac3c0014c6f7', 'scraped-8b26c926a10611c9', 'scraped-e4faaded28356ee8'],
  },
  {
    nom: 'Clinique privée lucrative MCO, Bordeaux (33)',
    reponses: { type: 'mco', statut: 'prive-lucratif', codePostal: '33000' },
    // 35 après la piste 3 (deux fiches de la Fondation de France « SSIAD, IME, autre » et « EHPAD, SSIAD, HAD, IME,
    // autre » écartées), 37 de nouveau avec sa lecture stricte : ces fiches nomment plusieurs types connus
    total: 37,
    sous30: 5,
    cartes: ['scraped-1fef1fae4d8f0c79', 'scraped-5cbc9dd207b36b15', 'scraped-64df8d9856507a8d'],
  },
  {
    nom: 'MSP en exercice coordonné, Rennes (35)',
    reponses: { type: 'msp', statut: 'exercice-coordonne', codePostal: '35000' },
    // 21 appels et 5 sous 30 jours avant la piste 4 : les 16 appels « ouverts à toute structure » dont les objets
    // comptent la recherche (EIT Health, THCS, Health Data Hub, ReSP-Ir...) sont écartés pour ce profil indéterminé
    total: 5,
    sous30: 0,
    cartes: ['scraped-79d335f19b8baa2e', 'scraped-8b9106bd9dd7cfeb', 'scraped-2d95687e3a71a8dd'],
  },
  {
    nom: 'Centre hospitalier public MCO, Strasbourg (67)',
    reponses: { type: 'mco', statut: 'etablissement-public', codePostal: '67000' },
    total: 51, // 49 après la piste 3, 51 de nouveau avec sa lecture stricte : les deux mêmes fiches que la clinique
    sous30: 6,
    cartes: ['scraped-041501c1d991c078', 'scraped-460e1b98948c4125', 'scraped-478e599ae148b91f'],
  },
  {
    nom: 'SMR privé non lucratif (ESPIC), Rouen (76)',
    reponses: { type: 'smr', statut: 'espic', codePostal: '76000' },
    total: 44, // 42 après la piste 3, 44 de nouveau avec sa lecture stricte : les deux mêmes fiches que la clinique
    sous30: 9,
    cartes: ['scraped-25759148cf8e5c65', 'scraped-abbcd23dff386ceb', 'scraped-e17f9fc8688e0109'],
  },
  {
    nom: 'Structure « autre », association, Pointe-à-Pitre (971)',
    reponses: { type: 'autre', statut: 'association', codePostal: '97110' },
    // 19 appels et 5 sous 30 jours avant la piste 4 : 16 appels de recherche écartés (Adoption des Innovations,
    // TREK, LABREXCLI26, THCS...)
    total: 3,
    sous30: 0,
    cartes: ['scraped-2d95687e3a71a8dd', 'scraped-5d0aa12d7e33338f', 'scraped-f6f0c6df09a6ebe8'],
  },
];

describe('dix diagnostics types sur la vitrine du 2026-11-29', () => {
  beforeAll(() => {
    // Midi heure locale : le décompte des jours compte en jours du calendrier (décision 38), l'heure ne joue pas
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 29, 12));
  });
  afterAll(() => {
    vi.useRealTimers();
  });

  it('la vitrine figée est celle publiée le 2026-11-29', () => {
    expect(vitrine.publieLe.slice(0, 10)).toBe(JOUR_DE_LA_VITRINE);
    expect(vitrine.appels).toHaveLength(298);
  });

  it.each(CAS)('$nom', ({ nom, reponses, total, sous30, cartes }) => {
    const r = diagnostiquer(vitrine.appels, reponses);
    const region = regionDepuisCodePostal(reponses.codePostal);
    expect(region, nom).not.toBe('');
    expect(r.region, nom).toBe(region);
    expect(r.total, nom).toBe(total);
    expect(r.clotureSous30Jours, nom).toBe(sous30);
    expect(
      r.cartes.map((c) => c.appel.id),
      nom,
    ).toEqual(cartes);

    const statut = destinatairesDuProfil(reponses.statut);
    const indetermine = reponses.type === 'autre' || statut.length === 0;
    const champ = champDuProfil(reponses.type);
    for (const c of r.cartes) {
      const { id, territoires, destinataires, cloture } = c.appel;
      const quoi = `${nom}, ${id}`;
      // Territoire : la région du code postal ou « france »
      expect(territoires.includes(region) || territoires.includes('france'), quoi).toBe(true);
      // Destinataires : « tous » seul pour un profil indéterminé ; sinon « tous », non précisés (gardés par D1) ou un
      // destinataire commun avec le statut. Profil indéterminé : aucun appel dont les objets comptent la recherche
      // (piste 4)
      if (indetermine) {
        expect(destinataires, quoi).toContain('tous');
        expect(c.appel.objets, quoi).not.toContain('recherche-innovation');
      } else
        expect(
          destinataires.length === 0 || destinataires.includes('tous') || destinataires.some((d) => statut.includes(d)),
          quoi,
        ).toBe(true);
      // Champ : égal à celui du type, non précisé, ou contredit seulement quand la fiche cite le type d'établissement
      const citeLeType = c.raisons.some((x) => x.startsWith("Cite votre type d'établissement"));
      expect(champ === '' || citeLeType || [champ, '', 'incertain'].includes(c.appel.champ), quoi).toBe(true);
      // Appel non clos au jour de la vitrine
      expect(cloture === null || cloture >= JOUR_DE_LA_VITRINE, quoi).toBe(true);
      expect(c.jours === null || c.jours >= 0, quoi).toBe(true);
    }
    // Les cartes de la région d'abord, puis les nationales (D1)
    const rangs = r.cartes.map((c) => (c.appel.territoires.includes(region) ? 0 : 1));
    expect(rangs, nom).toEqual([...rangs].sort((a, b) => a - b));
  });

  // Relecture adverse du 2026-11-29 : la piste 3 écartait pour une MAS l'appel de l'ARS Bretagne qui la nomme (types
  // lus « SSIAD, autre », l'extraction ne sachant nommer une MAS que « autre »)
  it("MAS associative, Saint-Brieuc (22) : l'appel « MAS tous modes d'accueil, EAM accueil de jour » est retenu", () => {
    const profil = profilDepuisReponses({ type: 'fam-mas', statut: 'association', codePostal: '22000' });
    const appel = vitrine.appels.find((a) => a.id === 'scraped-1c2df110c228010e')!;
    expect(appel.titre).toContain("MAS tous modes d'accueil");
    expect(appel.types).toEqual(['SSIAD', 'autre']);
    // Même fonction pour le diagnostic et le filtre « Adaptés à votre structure »
    expect(retenuPourLaStructure(appelDepuisVitrine(appel), profil)).not.toBeNull();
  });

  // Relecture adverse du 2026-11-29, lecture stricte de la piste 3 (choix par défaut D19, à revoir) : « autre » n'est
  // ignoré que si la fiche ne nomme qu'un seul type connu. Les hôpitaux retrouvent deux appels qui les concernent ; les
  // fiches qui ne nomment qu'un type, plus « autre », restent écartées (ESMS Numérique « IME, autre » pour un EHPAD)
  const LABEL = { id: 'scraped-2a9520a7545de3b8', titre: 'Label Culture et Santé' };
  const NF = { id: 'scraped-3d8bf1f5304af0a4', titre: 'NF environnement' };
  it.each([
    {
      nom: 'Hôpital MCO public, Paris (75)',
      type: 'mco',
      statut: 'etablissement-public',
      codePostal: '75001',
      ...LABEL,
    },
    { nom: 'HAD associative, Paris (75)', type: 'had', statut: 'association', codePostal: '75001', ...LABEL },
    {
      nom: 'Hôpital MCO public, Bordeaux (33)',
      type: 'mco',
      statut: 'etablissement-public',
      codePostal: '33000',
      ...NF,
    },
    { nom: 'SMR public, Bordeaux (33)', type: 'smr', statut: 'etablissement-public', codePostal: '33000', ...NF },
    { nom: 'HAD publique, Bordeaux (33)', type: 'had', statut: 'etablissement-public', codePostal: '33000', ...NF },
  ])('$nom : « $titre » retenu (plusieurs types connus et « autre »)', ({ type, statut, codePostal, id, titre }) => {
    const profil = profilDepuisReponses({ type, statut, codePostal });
    const appel = vitrine.appels.find((a) => a.id === id)!;
    expect(appel.titre).toContain(titre);
    expect(retenuPourLaStructure(appelDepuisVitrine(appel), profil)).not.toBeNull();
  });

  it('EHPAD public, Bordeaux (33) : « Programme ESMS Numérique » (« IME, autre ») reste écarté', () => {
    const profil = profilDepuisReponses({ type: 'ehpad', statut: 'etablissement-public', codePostal: '33000' });
    const appel = vitrine.appels.find((a) => a.id === 'scraped-f671d33ca3588989')!;
    expect(appel.types).toEqual(['IME', 'autre']);
    expect(retenuPourLaStructure(appelDepuisVitrine(appel), profil)).toBeNull();
  });
});
