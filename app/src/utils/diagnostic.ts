// Diagnostic sans compte de l'accueil (changement diagnostic-public, 2026-11-27). Fichier pur, testable par Vitest sans
// React ni Firebase : l'accueil lit une seule fois le document public statistiquesPubliques/vitrine (quota gratuit de
// lectures épuisé le 2026-11-26) et ce fichier calcule le résultat. Pourquoi evaluerAppel en option « diagnostic »
// (décision D1) plutôt qu'une règle à part : une seule version des règles de sélection, partagée avec les
// recommandations (deux copies d'une règle divergent : cas vu entre recherche.ts et scraping/alertes.py).
import { getDaysUntilDeadline } from './deadline';
import {
  destinatairesDuProfil,
  evaluerAppel,
  profilDeRecherche,
  type AppelReco,
  type ProfilReco,
} from './recommandations';
import { regionDepuisCodePostal } from '../pages/onboarding/parcours';

// Réponses du visiteur, valeurs des listes TYPES_ETABLISSEMENT et FORMES_JURIDIQUES du parcours ; gardées aussi dans
// sessionStorage (clé « diagnostic ») pour l'inscription (décision D4)
export interface ReponsesDiagnostic {
  type: string;
  statut: string;
  codePostal: string;
}

// Une entrée du document statistiquesPubliques/vitrine (écrit par scripts/vitrine.py) : appel publié, validé, non clos
// au jour de la publication
export interface AppelVitrine {
  id: string;
  titre: string;
  financeur: string;
  cloture: string | null; // AAAA-MM-JJ, null sans date
  montantMax: number | null;
  territoires: string[];
  destinataires: string[];
  objets: string[];
  types: string[];
  champ: string;
}

export interface Vitrine {
  publieLe: string;
  financeurs: number;
  appels: AppelVitrine[];
}

export interface CarteDiagnostic {
  appel: AppelVitrine;
  jours: number | null; // jours avant la clôture, null sans date
  raisons: string[];
}

export interface ResultatDiagnostic {
  region: string; // '' : région inconnue (98000 par exemple), seuls les appels nationaux sont comptés
  total: number;
  clotureSous30Jours: number;
  sansDate: number;
  // null sous trois montants connus : aucun chiffre tiré d'un ou deux appels (spec diagnostic-public)
  montants: { max: number; connus: number } | null;
  cartes: CarteDiagnostic[];
  autres: number;
}

export const CARTES_MONTREES = 3;
export const MONTANTS_MINIMUM = 3;

// Le code postal ne sert qu'à déduire la région : il reste dans ce profil en mémoire, jamais enregistré
export function profilDepuisReponses(r: ReponsesDiagnostic): ProfilReco {
  return {
    structureType: r.statut,
    typeEtablissement: r.type,
    objetsProjet: [],
    address: {
      city: '',
      postalCode: r.codePostal.trim(),
      region: regionDepuisCodePostal(r.codePostal),
      country: 'France',
    },
  };
}

export function appelDepuisVitrine(e: AppelVitrine): AppelReco {
  return {
    title: e.titre,
    financeurName: e.financeur,
    territoriesEligible: e.territoires,
    // Minuit UTC du jour de clôture, comme l'import (décision 38) : getDaysUntilDeadline compte en jours du calendrier
    deadline: e.cloture ? new Date(`${e.cloture}T00:00:00Z`) : null,
    structureTypeEligible: e.types,
    qualification: {
      destinataires: e.destinataires,
      objets: e.objets,
      typeAppel: '',
      dateOuverture: null,
      par: '',
      le: '',
    },
    scrapeMetadata: { source: '', signature: '', champ: e.champ },
    // La vitrine ne contient que des appels validés (spec vitrine-publique)
    validation: { statut: 'validee', commentaire: '', date: '', par: '' },
  };
}

// Règle de sélection commune au diagnostic et à la recherche « Adaptés à votre structure » : une seule fonction, pour
// que le nombre annoncé par le diagnostic soit celui de la liste montrée (correction C4 du 2026-11-27 : le cas
// indéterminé n'était appliqué que par le diagnostic).
// Type « autre » ou statut sans destinataire déduit (exercice coordonné, autre) : rien ne permet de comparer l'appel à
// la structure ; seuls les appels ouverts à toute structure sont retenus (brief, section 4.3), et evaluerAppel en
// donne la raison « Ouvert à toute structure ».
// Piste 4 des dix diagnostics types (docs/DIAGNOSTICS_TYPES.md, choix D19 du 2026-11-29) : pour ce profil, un appel dont
// les objets comptent la recherche et l'innovation est écarté aussi, même avec d'autres objets (les appels de recherche
// seule le sont déjà par evaluerAppel), sauf profil de recherche ; sans quoi les appels de recherche « ouverts à toute
// structure » prenaient les cartes d'une MSP ou d'une structure « autre ».
// Relecture adverse du 2026-11-29 (choix par défaut D19, à revoir) : un compte qui déclare la recherche dans ses objets
// du projet est un profil de recherche ; le diagnostic de l'accueil n'a pas d'objets et ne change pas. Pour ce compte,
// le filtre montre donc plus d'appels que le nombre annoncé par le diagnostic de l'accueil (égalité du constat C4)
export function retenuPourLaStructure<T extends AppelReco>(aap: T, profil: ProfilReco) {
  const indetermine = profil.typeEtablissement === 'autre' || destinatairesDuProfil(profil.structureType).length === 0;
  if (indetermine && !(aap.qualification?.destinataires ?? []).includes('tous')) return null;
  const recherche = (aap.qualification?.objets ?? []).includes('recherche-innovation');
  if (indetermine && recherche && !profilDeRecherche(profil, profil.objetsProjet ?? [])) return null;
  return evaluerAppel(aap, profil, { diagnostic: true });
}

export function diagnostiquer(appels: AppelVitrine[], r: ReponsesDiagnostic): ResultatDiagnostic {
  const profil = profilDepuisReponses(r);
  const region = profil.address?.region ?? '';
  const retenus: CarteDiagnostic[] = appels.flatMap((e) => {
    const reco = retenuPourLaStructure(appelDepuisVitrine(e), profil);
    return reco ? [{ appel: e, jours: getDaysUntilDeadline(reco.aap.deadline), raisons: reco.raisons }] : [];
  });

  // Cartes : la région d'abord, puis les nationaux ; à rang égal la clôture la plus proche, une fiche sans date après
  const horsRegion = (c: CarteDiagnostic) => (region !== '' && c.appel.territoires.includes(region) ? 0 : 1);
  const echeance = (c: CarteDiagnostic) => c.jours ?? Number.MAX_SAFE_INTEGER;
  const tries = [...retenus].sort((a, b) => horsRegion(a) - horsRegion(b) || echeance(a) - echeance(b));

  const montants = retenus.map((c) => c.appel.montantMax ?? 0).filter((m) => m > 0);
  const cartes = tries.slice(0, CARTES_MONTREES);
  return {
    region,
    total: retenus.length,
    clotureSous30Jours: retenus.filter((c) => c.jours !== null && c.jours <= 30).length,
    sansDate: retenus.filter((c) => c.jours === null).length,
    montants: montants.length >= MONTANTS_MINIMUM ? { max: Math.max(...montants), connus: montants.length } : null,
    cartes,
    autres: retenus.length - cartes.length,
  };
}

// Recherche « Adaptés à votre structure » (décision « Mêmes filtres à l'arrivée » de Monsieur DUCOUT, 2026-11-27) :
// la même règle que le diagnostic (mode diagnostic de evaluerAppel), appliquée au profil du compte, pour que la
// recherche montre les appels annoncés par le diagnostic ; un seul paramètre d'adresse, retirable pour élargir.
export const PARAM_POUR_MA_STRUCTURE = 'pourMaStructure';

export function adaptesAMaStructure<T extends AppelReco>(aaps: T[], profil: ProfilReco): T[] {
  return aaps.filter((aap) => retenuPourLaStructure(aap, profil) !== null);
}
