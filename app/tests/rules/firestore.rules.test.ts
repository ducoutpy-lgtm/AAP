// Tests des règles Firestore (lot 0 du 2026-10-14, puis dégel des modules du 2026-10-19, changement
// degel-application-complete), joués sur l'émulateur :
//   npm run test:rules   (firebase emulators:exec --only firestore --project demo-aap "npx vitest run tests/rules")
// Chaque test porte le nom de la règle qu'il protège. Le jeu de données est écrit sans règles avant chaque test.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  type Firestore,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { finDeLEssai as finDeLEssaiApplication } from '../../src/services/essaiService';
import { FORMES_JURIDIQUES, TYPES_ETABLISSEMENT } from '../../src/pages/onboarding/parcours';
import { REGIONS } from '../../src/pages/profile/profilFormulaire';
import { STATUTS_ENVOYES } from '../../src/utils/candidat';

const regles = readFileSync(fileURLToPath(new URL('../../firestore.rules', import.meta.url)), 'utf8');

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-aap',
    firestore: { rules: regles, host: '127.0.0.1', port: 8080 },
  });
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/admin1'), { userType: 'admin', subscriptionStatus: 'active' });
    await setDoc(doc(db, 'users/porteur1'), { userType: 'porteur', subscriptionStatus: 'trial' });
    await setDoc(doc(db, 'users/porteur2'), { userType: 'porteur', subscriptionStatus: 'trial' });
    await setDoc(doc(db, 'users/expire'), { userType: 'porteur', subscriptionStatus: 'expired' });
    await setDoc(doc(db, 'users/f1'), { userType: 'financeur', subscriptionStatus: 'active' });
    await setDoc(doc(db, 'aap/publie'), { status: 'published', financeurId: 'scraped', title: 'Publié' });
    await setDoc(doc(db, 'aap/brouillon'), { status: 'draft', financeurId: 'scraped', title: 'Brouillon' });
    await setDoc(doc(db, 'aap/du-financeur'), { status: 'draft', financeurId: 'f1', title: 'Appel du financeur' });
    await setDoc(doc(db, 'aap/archive-f1'), {
      status: 'archived',
      financeurId: 'f1',
      title: 'Archivé par l’administrateur',
    });
    await setDoc(doc(db, 'aap/ouvert-f1'), {
      status: 'published',
      financeurId: 'f1',
      title: 'Appel ouvert du financeur',
      validation: { statut: 'validee', par: 'Monsieur DUCOUT' },
    });
    // Brouillon rattaché à un appel ouvert de f1 : son envoi relit l'appel (points restants 3 et 11 de la note du 29/11)
    await setDoc(doc(db, 'applications/c1'), {
      porteurId: 'porteur1',
      financeurId: 'f1',
      aapId: 'ouvert-f1',
      status: 'draft',
    });
    await setDoc(doc(db, 'applications/c2'), { porteurId: 'porteur1', financeurId: 'f1', status: 'submitted' });
    await setDoc(doc(db, 'savedSearches/s1'), { userId: 'porteur1', name: 'ma recherche' });
    await setDoc(doc(db, 'notifications/n1'), { userId: 'porteur1', read: false });
    await setDoc(doc(db, 'messages/m1'), { senderId: 'f1', receiverId: 'porteur1', read: false });
  });
});

const A_VALIDER = { statut: 'proposee', par: '' };
const visiteur = () => env.unauthenticatedContext().firestore();
const admin = () => env.authenticatedContext('admin1').firestore();
const porteur = () => env.authenticatedContext('porteur1').firestore();
const porteur2 = () => env.authenticatedContext('porteur2').firestore();
const expire = () => env.authenticatedContext('expire').firestore();
const financeur = () => env.authenticatedContext('f1').firestore();

// Création d'un document users comme AuthContext depuis la correction C2 (2026-11-27) : fin de l'essai lue de la trace
// essais/{uid}, datée par le serveur ; date de création du serveur (relecture du 2026-12-01, constat 1)
type Base = ReturnType<typeof porteur>;
// Contrôle des types de ce fichier (point 14 de la note du 2026-11-29) : finDeLEssai de l'application attend le type
// Firestore de l'API modulaire, alors que ctx.firestore() est déclaré avec le type de l'API « compat ». À l'exécution,
// c'est le même objet, que les fonctions modulaires acceptent (documentation de @firebase/rules-unit-testing) : seule
// la déclaration de type est convertie, et c'est toujours la fonction de l'application qui est appelée.
const finDeLEssai = (db: Base, uid: string) => finDeLEssaiApplication(db as unknown as Firestore, uid);
const creerCompte = async (db: Base, uid: string, champs: Record<string, unknown>) =>
  setDoc(doc(db, `users/${uid}`), { ...champs, trialEndsAt: await finDeLEssai(db, uid), createdAt: serverTimestamp() });

describe('aap : consultation publique et actions de l’administrateur', () => {
  // Changement securite-vues-messagerie (question 49, 2026-11-26) : la liste des appels publiés porte aussi la contrainte
  // de validation ; « status == 'published' » seule ouvrirait les appels « Proposée » et la règle la refuse
  it('un visiteur lit un AAP publié et liste les AAP publiés et validés', async () => {
    await assertSucceeds(getDoc(doc(visiteur(), 'aap/publie')));
    await assertSucceeds(
      getDocs(
        query(
          collection(visiteur(), 'aap'),
          where('status', '==', 'published'),
          where('validation.statut', '==', 'validee'),
        ),
      ),
    );
  });

  it('un visiteur ne lit pas un brouillon', async () => {
    await assertFails(getDoc(doc(visiteur(), 'aap/brouillon')));
  });

  it('l’administrateur lit un brouillon et toute la collection', async () => {
    await assertSucceeds(getDoc(doc(admin(), 'aap/brouillon')));
    await assertSucceeds(getDocs(collection(admin(), 'aap')));
  });

  it('l’administrateur publie, clôture, archive et supprime', async () => {
    await assertSucceeds(updateDoc(doc(admin(), 'aap/brouillon'), { status: 'published' }));
    await assertSucceeds(updateDoc(doc(admin(), 'aap/publie'), { status: 'closed' }));
    await assertSucceeds(updateDoc(doc(admin(), 'aap/publie'), { status: 'archived' }));
    await assertSucceeds(deleteDoc(doc(admin(), 'aap/publie')));
  });

  it('un porteur ne modifie ni ne crée un AAP', async () => {
    await assertFails(updateDoc(doc(porteur(), 'aap/publie'), { status: 'archived' }));
    // Bloc de validation et source « manual » joints (relecture du 2026-11-25, constats 38 et 6) : seul le rôle produit
    // le refus
    await assertFails(
      setDoc(doc(porteur(), 'aap/nouveau'), {
        status: 'draft',
        financeurId: 'porteur1',
        source: 'manual',
        validation: A_VALIDER,
      }),
    );
  });

  it('un visiteur ne crée pas un AAP', async () => {
    await assertFails(setDoc(doc(visiteur(), 'aap/nouveau'), { status: 'published' }));
  });
});

describe('users : propriétaire et administrateur', () => {
  it('l’administrateur suspend et active un utilisateur', async () => {
    await assertSucceeds(updateDoc(doc(admin(), 'users/porteur1'), { subscriptionStatus: 'cancelled' }));
    await assertSucceeds(updateDoc(doc(admin(), 'users/porteur1'), { subscriptionStatus: 'active' }));
  });

  it('un utilisateur met à jour son propre document, pas celui d’un autre', async () => {
    await assertSucceeds(updateDoc(doc(porteur(), 'users/porteur1'), { profileComplete: true }));
    await assertFails(updateDoc(doc(porteur(), 'users/admin1'), { userType: 'porteur' }));
  });

  it('un compte crée seulement son propre document', async () => {
    const nouveau = env.authenticatedContext('nouveau').firestore();
    await assertSucceeds(creerCompte(nouveau, 'nouveau', { userType: 'porteur', subscriptionStatus: 'trial' }));
    const fin = await finDeLEssai(nouveau, 'nouveau');
    await assertFails(
      setDoc(doc(nouveau, 'users/autre'), {
        userType: 'porteur',
        subscriptionStatus: 'trial',
        trialEndsAt: fin,
        createdAt: serverTimestamp(),
      }),
    );
  });

  it('un visiteur ne lit pas un utilisateur', async () => {
    await assertFails(getDoc(doc(visiteur(), 'users/porteur1')));
  });

  // Faille relevée le 2026-11-13 (question 20, « Oui, corriger ») : un compte pouvait se donner le rôle administrateur
  it('un compte ne se donne jamais le rôle administrateur', async () => {
    await assertFails(updateDoc(doc(porteur(), 'users/porteur1'), { userType: 'admin' }));
    const nouveau = env.authenticatedContext('pirate').firestore();
    const fin = await finDeLEssai(nouveau, 'pirate');
    await assertFails(
      setDoc(doc(nouveau, 'users/pirate'), {
        userType: 'admin',
        subscriptionStatus: 'trial',
        trialEndsAt: fin,
        createdAt: serverTimestamp(),
      }),
    );
  });

  it('le parcours peut encore passer de porteur à financeur, l’administrateur garde la main', async () => {
    await assertSucceeds(updateDoc(doc(porteur(), 'users/porteur1'), { userType: 'financeur' }));
    await assertSucceeds(updateDoc(doc(admin(), 'users/porteur1'), { userType: 'porteur' }));
  });
});

describe('aap : création et modification par un financeur (dégel du 2026-10-19)', () => {
  it('un financeur abonné crée un appel à son nom, pas au nom d’un autre', async () => {
    await assertSucceeds(
      setDoc(doc(financeur(), 'aap/nouveau'), {
        status: 'draft',
        financeurId: 'f1',
        title: 'Mon appel',
        source: 'manual',
        validation: A_VALIDER,
      }),
    );
    // Les refus de ce bloc joignent le bloc de validation (relecture du 2026-11-25, constat 38) et la source « manual »
    // (constat 6) : sans eux, ils échouaient sur aValiderSansRelecteur ou sur la source, quel que soit le contrôle visé
    await assertFails(
      setDoc(doc(financeur(), 'aap/usurpe'), {
        status: 'draft',
        financeurId: 'autre',
        title: 'x',
        source: 'manual',
        validation: A_VALIDER,
      }),
    );
  });

  it('le financeur modifie et supprime son appel, pas celui d’un autre ni une fiche importée', async () => {
    await assertSucceeds(
      updateDoc(doc(financeur(), 'aap/du-financeur'), { status: 'published', validation: A_VALIDER }),
    );
    await assertFails(updateDoc(doc(financeur(), 'aap/publie'), { title: 'détourné', validation: A_VALIDER }));
    await assertSucceeds(deleteDoc(doc(financeur(), 'aap/du-financeur')));
  });

  // Question 49 (2026-11-26) : le porteur en essai lisait ce brouillon par son abonnement ; il ne le lit plus
  it('le financeur lit son brouillon ; ni un porteur en essai ni un compte expiré', async () => {
    await assertSucceeds(getDoc(doc(financeur(), 'aap/du-financeur')));
    await assertFails(getDoc(doc(porteur(), 'aap/du-financeur')));
    await assertFails(getDoc(doc(expire(), 'aap/brouillon')));
  });
});

describe('profils : le propriétaire écrit, l’administrateur lit', () => {
  it('un porteur écrit son profil, pas celui d’un autre', async () => {
    await assertSucceeds(
      setDoc(doc(porteur(), 'porteurProfiles/porteur1'), { userId: 'porteur1', structureName: 'EHPAD Test' }),
    );
    await assertFails(setDoc(doc(porteur(), 'porteurProfiles/porteur2'), { userId: 'porteur2', structureName: 'x' }));
    await assertSucceeds(getDoc(doc(admin(), 'porteurProfiles/porteur1')));
  });

  it('un financeur écrit son profil financeur', async () => {
    await assertSucceeds(
      setDoc(doc(financeur(), 'financeurProfiles/f1'), { userId: 'f1', organizationName: 'ARS Test' }),
    );
    await assertFails(getDoc(doc(porteur(), 'financeurProfiles/f1')));
  });
});

describe('candidatures : porteur en brouillon, financeur en évaluation', () => {
  it('un porteur en essai crée une candidature à son nom et la modifie en brouillon', async () => {
    await assertSucceeds(
      setDoc(doc(porteur(), 'applications/nouvelle'), {
        porteurId: 'porteur1',
        financeurId: 'f1',
        aapId: 'ouvert-f1',
        status: 'draft',
      }),
    );
    await assertFails(
      setDoc(doc(porteur(), 'applications/usurpee'), {
        porteurId: 'porteur2',
        financeurId: 'f1',
        aapId: 'ouvert-f1',
        status: 'draft',
      }),
    );
    await assertSucceeds(updateDoc(doc(porteur(), 'applications/c1'), { projectTitle: 'Projet' }));
    await assertFails(updateDoc(doc(porteur2(), 'applications/c1'), { projectTitle: 'volé' }));
  });

  it('une candidature soumise n’est plus modifiable par le porteur, le financeur l’évalue', async () => {
    await assertFails(updateDoc(doc(porteur(), 'applications/c2'), { projectTitle: 'trop tard' }));
    await assertSucceeds(updateDoc(doc(financeur(), 'applications/c2'), { status: 'accepted' }));
    await assertSucceeds(getDoc(doc(financeur(), 'applications/c2')));
  });

  // Troisième passe (2026-11-27, points 5 et 6 de la note du 2026-11-25) : le financeur lisait les brouillons de
  // candidature et pouvait rendre à une candidature n'importe quel statut, « brouillon » compris (ce qui rouvrait la
  // modification par le candidat). Ses requêtes de liste filtrent sur les statuts d'une candidature envoyée.
  // Statuts lus depuis l'application (point 14 de la note du 2026-11-29) plutôt que recopiés : si la liste des pages du
  // financeur change, ce test rejoue la nouvelle liste contre les règles.
  it('le financeur ne lit ni ne modifie un brouillon, et ne remet jamais une candidature en brouillon ou envoyée', async () => {
    await assertFails(getDoc(doc(financeur(), 'applications/c1')));
    await assertSucceeds(getDoc(doc(financeur(), 'applications/c2')));
    await assertFails(getDocs(query(collection(financeur(), 'applications'), where('financeurId', '==', 'f1'))));
    await assertSucceeds(
      getDocs(
        query(
          collection(financeur(), 'applications'),
          where('financeurId', '==', 'f1'),
          where('status', 'in', STATUTS_ENVOYES),
        ),
      ),
    );
    await assertFails(updateDoc(doc(financeur(), 'applications/c1'), { status: 'under_review' }));
    await assertFails(updateDoc(doc(financeur(), 'applications/c2'), { status: 'draft' }));
    await assertFails(updateDoc(doc(financeur(), 'applications/c2'), { status: 'nimporte' }));
    // Évaluation enregistrée sans changer de statut (« Sauvegarder le brouillon » de l'évaluation) : permise
    await assertSucceeds(updateDoc(doc(financeur(), 'applications/c2'), { status: 'submitted', financeurScore: 1 }));
    await assertSucceeds(updateDoc(doc(financeur(), 'applications/c2'), { status: 'pending_info' }));
    await assertFails(updateDoc(doc(financeur(), 'applications/c2'), { status: 'submitted' }));
    await assertSucceeds(getDoc(doc(porteur(), 'applications/c1')));
  });

  it('le porteur supprime un brouillon, pas une candidature soumise ; un compte expiré ne crée rien', async () => {
    await assertSucceeds(deleteDoc(doc(porteur(), 'applications/c1')));
    await assertFails(deleteDoc(doc(porteur(), 'applications/c2')));
    await assertFails(
      setDoc(doc(expire(), 'applications/x'), {
        porteurId: 'expire',
        financeurId: 'f1',
        aapId: 'ouvert-f1',
        status: 'draft',
      }),
    );
  });

  // Relecture du 2026-11-25 (constat 14) : par le SDK, un candidat écrivait à un appel non visible (brouillon, encore
  // « Proposée », archivé) ; la règle lit l'appel comme candidatureOuverte le fait à l'écran
  it('le candidat ne candidate qu’à un appel publié et visible', async () => {
    await env.withSecurityRulesDisabled(async (ctx) =>
      setDoc(doc(ctx.firestore(), 'aap/propose-f1'), {
        status: 'published',
        financeurId: 'f1',
        title: 'Proposé',
        validation: { statut: 'proposee', par: '' },
      }),
    );
    const vers = (aapId: string) => ({
      porteurId: 'porteur1',
      financeurId: 'f1',
      aapId,
      status: 'submitted',
      submittedAt: serverTimestamp(),
    });
    await assertFails(setDoc(doc(porteur(), 'applications/vers-brouillon'), vers('du-financeur')));
    await assertFails(setDoc(doc(porteur(), 'applications/vers-propose'), vers('propose-f1')));
    await assertFails(setDoc(doc(porteur(), 'applications/vers-archive'), vers('archive-f1')));
    await assertSucceeds(setDoc(doc(porteur(), 'applications/vers-ouvert'), vers('ouvert-f1')));
  });

  // Relecture du 2026-11-25 (remarque sur le constat 14) : une fiche importée clôturée mais contrôlée reste ouverte au
  // candidat (ficheConsultable) avec le bouton « J'ai déposé ma candidature : la suivre ici » ; ce seul suivi y est admis
  it('sur une fiche importée clôturée et visible, seul le suivi externe se crée', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'aap/close-importee'), {
        status: 'closed',
        financeurId: 'scraped',
        title: 'Clôturée',
        validation: { statut: 'validee', par: 'claude-haiku-5-5' },
      });
      await setDoc(doc(db, 'aap/close-proposee'), {
        status: 'closed',
        financeurId: 'scraped',
        title: 'Clôturée, non relue',
        validation: { statut: 'proposee', par: '' },
      });
      await setDoc(doc(db, 'aap/close-f1'), {
        status: 'closed',
        financeurId: 'f1',
        title: 'Clôturée par son financeur',
        validation: { statut: 'validee', par: 'Monsieur DUCOUT' },
      });
      await setDoc(doc(db, 'aap/archive-importee'), { status: 'archived', financeurId: 'scraped', title: 'Archivée' });
    });
    const dossier = (aapId: string, financeurId = 'scraped') => ({
      porteurId: 'porteur1',
      financeurId,
      aapId,
      status: 'submitted',
      submittedAt: serverTimestamp(),
    });
    const suivi = (aapId: string, financeurId = 'scraped') => ({ ...dossier(aapId, financeurId), externe: true });
    await assertSucceeds(setDoc(doc(porteur(), 'applications/suivi-close'), suivi('close-importee')));
    await assertFails(setDoc(doc(porteur(), 'applications/dossier-close'), dossier('close-importee')));
    await assertFails(
      setDoc(doc(porteur(), 'applications/faux-suivi'), { ...dossier('close-importee'), externe: false }),
    );
    await assertFails(setDoc(doc(porteur(), 'applications/suivi-proposee'), suivi('close-proposee')));
    await assertFails(setDoc(doc(porteur(), 'applications/suivi-close-f1'), suivi('close-f1', 'f1')));
    await assertFails(setDoc(doc(porteur(), 'applications/suivi-archive'), suivi('archive-importee')));
    // Contre-vérification : un suivi en brouillon devenait ensuite, en retirant « externe », un dossier ordinaire
    // (brouillon sans date d'envoi, comme l'exige la règle depuis le 2026-12-01 : seul le statut produit le refus)
    await assertFails(
      setDoc(doc(porteur(), 'applications/suivi-brouillon'), {
        porteurId: 'porteur1',
        financeurId: 'scraped',
        aapId: 'close-importee',
        status: 'draft',
        externe: true,
      }),
    );
  });
});

describe('recherches sauvegardées, favoris, notifications, messages', () => {
  it('le porteur crée, modifie et supprime sa recherche sauvegardée, pas celle d’un autre', async () => {
    await assertSucceeds(setDoc(doc(porteur(), 'savedSearches/s2'), { userId: 'porteur1', name: 'nouvelle' }));
    await assertSucceeds(updateDoc(doc(porteur(), 'savedSearches/s1'), { name: 'renommée' }));
    await assertFails(updateDoc(doc(porteur2(), 'savedSearches/s1'), { name: 'volée' }));
    await assertSucceeds(deleteDoc(doc(porteur(), 'savedSearches/s1')));
  });

  it('un favori se crée au nom de son propriétaire seulement', async () => {
    await assertSucceeds(
      setDoc(doc(porteur(), 'favoriteAap/porteur1_publie'), { userId: 'porteur1', aapId: 'publie' }),
    );
    await assertFails(setDoc(doc(porteur(), 'favoriteAap/porteur2_publie'), { userId: 'porteur2', aapId: 'publie' }));
  });

  // Relecture du 2026-11-25 (constat 11) : l'identifiant « compte_appel » écrit par favorisService est lié au compte et à
  // l'appel ; un autre compte ne l'occupe pas d'avance pour bloquer le favori
  it('l’identifiant d’un favori vaut « compte_appel » ; un autre compte ne l’occupe pas', async () => {
    await assertFails(setDoc(doc(porteur2(), 'favoriteAap/porteur1_publie'), { userId: 'porteur2', aapId: 'publie' }));
    await assertFails(
      setDoc(doc(porteur(), 'favoriteAap/porteur1_publie'), { userId: 'porteur1', aapId: 'brouillon' }),
    );
    await assertFails(setDoc(doc(porteur(), 'favoriteAap/fav1'), { userId: 'porteur1', aapId: 'publie' }));
    await assertSucceeds(
      setDoc(doc(porteur(), 'favoriteAap/porteur1_publie'), { userId: 'porteur1', aapId: 'publie' }),
    );
  });

  it('le destinataire lit et marque lue sa notification ; l’administrateur en crée une', async () => {
    await assertSucceeds(getDoc(doc(porteur(), 'notifications/n1')));
    await assertSucceeds(updateDoc(doc(porteur(), 'notifications/n1'), { read: true }));
    await assertFails(getDoc(doc(porteur2(), 'notifications/n1')));
    await assertSucceeds(setDoc(doc(admin(), 'notifications/n2'), { userId: 'porteur1', read: false }));
  });

  // Question 50 (2026-11-26, « construire ») : un message sans conversation n'est plus accepté (bloc « messagerie »)
  it('un message sans conversation est refusé ; le destinataire le lit et le marque lu', async () => {
    await assertFails(
      setDoc(doc(porteur(), 'messages/m2'), { senderId: 'porteur1', receiverId: 'f1', content: 'Bonjour' }),
    );
    await assertFails(
      setDoc(doc(porteur(), 'messages/m3'), { senderId: 'f1', receiverId: 'porteur1', content: 'usurpé' }),
    );
    await assertSucceeds(getDoc(doc(porteur(), 'messages/m1')));
    await assertSucceeds(updateDoc(doc(porteur(), 'messages/m1'), { read: true }));
    await assertFails(getDoc(doc(porteur2(), 'messages/m1')));
  });
});

describe('propriétaire figé et financeur suspendu (corrections-relecture-16-novembre)', () => {
  it('une recherche, un favori, une notification ne changent pas de propriétaire', async () => {
    await env.withSecurityRulesDisabled(async (ctx) =>
      setDoc(doc(ctx.firestore(), 'favoriteAap/fav1'), { userId: 'porteur1', aapId: 'publie' }),
    );
    await assertFails(updateDoc(doc(porteur(), 'savedSearches/s1'), { userId: 'porteur2', name: 'piège' }));
    await assertFails(updateDoc(doc(porteur(), 'favoriteAap/fav1'), { userId: 'porteur2' }));
    await assertFails(updateDoc(doc(porteur(), 'notifications/n1'), { userId: 'porteur2' }));
    await assertSucceeds(updateDoc(doc(porteur(), 'savedSearches/s1'), { alertEnabled: false }));
    await assertSucceeds(updateDoc(doc(porteur(), 'notifications/n1'), { read: true }));
  });

  it('un financeur suspendu lit encore la liste de ses appels, pas ceux d’un autre', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users/f2'), { userType: 'financeur', subscriptionStatus: 'cancelled' });
      await setDoc(doc(db, 'aap/du-f2'), { status: 'draft', financeurId: 'f2', title: 'Brouillon de f2' });
    });
    const f2 = env.authenticatedContext('f2').firestore();
    await assertSucceeds(getDocs(query(collection(f2, 'aap'), where('financeurId', '==', 'f2'))));
    await assertFails(getDoc(doc(f2, 'aap/du-financeur')));
  });
});

describe('suppression du compte (question 25, 2026-11-19)', () => {
  it('le candidat supprime sa candidature à un appel importé, pas une candidature envoyée à un financeur inscrit', async () => {
    await env.withSecurityRulesDisabled(async (ctx) =>
      setDoc(doc(ctx.firestore(), 'applications/c3'), {
        porteurId: 'porteur1',
        financeurId: 'scraped',
        status: 'submitted',
      }),
    );
    await assertSucceeds(deleteDoc(doc(porteur(), 'applications/c3')));
    await assertFails(deleteDoc(doc(porteur(), 'applications/c2')));
  });

  it('sur une candidature envoyée, il ne peut que remplacer son identifiant par « compte-supprime »', async () => {
    await assertFails(updateDoc(doc(porteur(), 'applications/c2'), { porteurId: 'porteur2' }));
    await assertFails(
      updateDoc(doc(porteur(), 'applications/c2'), { porteurId: 'compte-supprime', status: 'accepted' }),
    );
    await assertFails(updateDoc(doc(porteur2(), 'applications/c2'), { porteurId: 'compte-supprime' }));
    await assertSucceeds(updateDoc(doc(porteur(), 'applications/c2'), { porteurId: 'compte-supprime' }));
  });
});

describe('champs propriétaires figés (relecture du 2026-11-17, suite)', () => {
  it('un financeur ne transfère pas son appel à un autre compte', async () => {
    await assertFails(
      updateDoc(doc(financeur(), 'aap/du-financeur'), { financeurId: 'porteur1', validation: A_VALIDER }),
    );
    await assertSucceeds(
      updateDoc(doc(financeur(), 'aap/du-financeur'), { title: 'Titre modifié', validation: A_VALIDER }),
    );
  });

  it('ni le porteur ni le financeur ne changent les comptes d’une candidature', async () => {
    await assertFails(updateDoc(doc(porteur(), 'applications/c1'), { porteurId: 'porteur2' }));
    await assertFails(updateDoc(doc(porteur(), 'applications/c1'), { financeurId: 'autre' }));
    await assertFails(updateDoc(doc(financeur(), 'applications/c2'), { porteurId: 'porteur2' }));
    await assertSucceeds(updateDoc(doc(porteur(), 'applications/c1'), { projectTitle: 'Nouveau titre' }));
    await assertSucceeds(updateDoc(doc(financeur(), 'applications/c2'), { status: 'under_review' }));
  });

  it('le destinataire d’un message ne change ni l’expéditeur ni le destinataire', async () => {
    await assertFails(updateDoc(doc(porteur(), 'messages/m1'), { senderId: 'porteur2' }));
    await assertFails(updateDoc(doc(porteur(), 'messages/m1'), { receiverId: 'porteur2' }));
    await assertSucceeds(updateDoc(doc(porteur(), 'messages/m1'), { read: true }));
  });
});

describe('paiements et statistiques : fonctions serveur seulement', () => {
  it('même l’administrateur n’écrit pas dans payments ni analytics', async () => {
    await assertFails(setDoc(doc(admin(), 'payments/p1'), { userId: 'porteur1', amount: 1 }));
    await assertFails(setDoc(doc(admin(), 'analytics/a1'), { totalUsers: 1 }));
  });
});

describe('journal des actions (suivi-testeurs, 2026-10-21)', () => {
  const ligne = (userId: string) => ({
    userId,
    role: 'porteur',
    action: 'fiche',
    cible: 'publie',
    libelle: 'Publié',
    le: serverTimestamp(),
  });

  it('un candidat crée sa propre ligne, pas celle d’un autre, et ne lit pas le journal', async () => {
    await assertSucceeds(setDoc(doc(porteur(), 'journal/j1'), ligne('porteur1')));
    await assertFails(setDoc(doc(porteur(), 'journal/j2'), ligne('porteur2')));
    await assertFails(setDoc(doc(porteur(), 'journal/j3'), { ...ligne('porteur1'), motDePasse: 'x' }));
    await assertFails(getDoc(doc(porteur(), 'journal/j1')));
  });

  it('l’administrateur lit le journal, personne ne le modifie', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'journal/j1'), ligne('porteur1')));
    await assertSucceeds(getDoc(doc(admin(), 'journal/j1')));
    await assertFails(updateDoc(doc(admin(), 'journal/j1'), { libelle: 'autre' }));
    await assertFails(setDoc(doc(visiteur(), 'journal/j9'), ligne('porteur1')));
  });
});

describe('chiffres publics (financeur-vendable, 2026-10-21)', () => {
  it('tout le monde lit statistiquesPubliques/accueil, personne ne l’écrit, même l’administrateur', async () => {
    await env.withSecurityRulesDisabled(async (ctx) =>
      setDoc(doc(ctx.firestore(), 'statistiquesPubliques/accueil'), { etablissementsInscrits: 3, appelsSuivis: 10 }),
    );
    await assertSucceeds(getDoc(doc(visiteur(), 'statistiquesPubliques/accueil')));
    await assertSucceeds(getDoc(doc(porteur(), 'statistiquesPubliques/accueil')));
    await assertFails(updateDoc(doc(admin(), 'statistiquesPubliques/accueil'), { appelsSuivis: 999 }));
    await assertFails(setDoc(doc(porteur(), 'statistiquesPubliques/autre'), { appelsSuivis: 1 }));
  });
});

describe('retours des testeurs (mise-en-ligne-testeurs, 2026-10-21)', () => {
  const retour = (userId: string, message = 'La date de clôture manque sur cette fiche') => ({
    userId,
    role: 'porteur',
    email: 'p@test.local',
    type: 'anomalie',
    page: '/aap/x',
    message,
    le: serverTimestamp(),
  });

  it('un compte crée son propre retour, pas celui d’un autre, pas trop court, pas avec un champ en plus', async () => {
    await assertSucceeds(setDoc(doc(porteur(), 'retours/r1'), retour('porteur1')));
    await assertFails(setDoc(doc(porteur(), 'retours/r2'), retour('porteur2')));
    await assertFails(setDoc(doc(porteur(), 'retours/r3'), retour('porteur1', 'court')));
    await assertFails(setDoc(doc(porteur(), 'retours/r6'), retour('porteur1', 'x'.repeat(4001))));
    await assertFails(setDoc(doc(porteur(), 'retours/r4'), { ...retour('porteur1'), traite: true }));
    await assertFails(setDoc(doc(visiteur(), 'retours/r5'), retour('porteur1')));
  });

  it('l’administrateur lit les retours, personne ne les modifie ni ne les lit sans être administrateur', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'retours/r1'), retour('porteur1')));
    await assertSucceeds(getDoc(doc(admin(), 'retours/r1')));
    await assertFails(getDoc(doc(porteur(), 'retours/r1')));
    await assertFails(updateDoc(doc(admin(), 'retours/r1'), { message: 'modifié par erreur' }));
    await assertFails(deleteDoc(doc(admin(), 'retours/r1')));
  });
});

// Corrections-relecture 2.4 (2026-11-20) : champs et statuts bornés. Avant, le financeur pouvait réécrire le dossier du
// candidat, le candidat créer une candidature déjà acceptée, et l'auteur d'un appel republier un appel archivé par
// l'administrateur ou se poser un verdict de relecture.
describe('candidatures : champs et statuts bornés', () => {
  const maintenant = new Date();
  it('le financeur évalue (statut, note, avis) mais ne réécrit pas le dossier du candidat', async () => {
    await assertFails(updateDoc(doc(financeur(), 'applications/c2'), { projectDescription: 'texte modifié' }));
    await assertFails(updateDoc(doc(financeur(), 'applications/c2'), { budget: { total: 1, breakdown: '' } }));
    await assertSucceeds(
      updateDoc(doc(financeur(), 'applications/c2'), {
        status: 'accepted',
        financeurScore: 80,
        financeurFeedback: 'Bon dossier',
        evaluatedAt: maintenant,
        updatedAt: maintenant,
      }),
    );
  });

  it('le candidat ne crée pas une candidature déjà évaluée, ni adressée à un autre financeur que celui de l’appel', async () => {
    const base = { porteurId: 'porteur1', financeurId: 'f1', aapId: 'ouvert-f1' };
    await assertFails(setDoc(doc(porteur(), 'applications/acceptee'), { ...base, status: 'accepted' }));
    await assertFails(
      setDoc(doc(porteur(), 'applications/notee'), {
        ...base,
        status: 'submitted',
        submittedAt: serverTimestamp(),
        financeurScore: 100,
      }),
    );
    await assertFails(
      setDoc(doc(porteur(), 'applications/detournee'), {
        ...base,
        financeurId: 'autre',
        status: 'submitted',
        submittedAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(
      setDoc(doc(porteur(), 'applications/envoyee'), { ...base, status: 'submitted', submittedAt: serverTimestamp() }),
    );
    await assertSucceeds(
      setDoc(doc(porteur(), 'applications/externe'), {
        porteurId: 'porteur1',
        financeurId: 'scraped',
        aapId: 'publie',
        status: 'submitted',
        submittedAt: serverTimestamp(),
        externe: true,
      }),
    );
  });

  it('en brouillon, le candidat ne se donne pas lui-même une décision', async () => {
    await assertFails(updateDoc(doc(porteur(), 'applications/c1'), { status: 'accepted' }));
    await assertFails(updateDoc(doc(porteur(), 'applications/c1'), { financeurFeedback: 'parfait' }));
    await assertSucceeds(
      updateDoc(doc(porteur(), 'applications/c1'), { status: 'submitted', submittedAt: serverTimestamp() }),
    );
  });
});

describe('appels : statut et relecture réservés à l’administrateur', () => {
  // Les refus de ce bloc joignent le bloc de validation (relecture du 2026-11-25, constat 38) : seul le contrôle visé
  // (statut, verdict, source) produit le refus
  it('l’auteur ne republie pas un appel archivé ; l’administrateur le peut', async () => {
    await assertFails(updateDoc(doc(financeur(), 'aap/archive-f1'), { status: 'published', validation: A_VALIDER }));
    await assertSucceeds(updateDoc(doc(admin(), 'aap/archive-f1'), { status: 'published' }));
  });

  it('l’auteur publie son brouillon, le corrige, le clôture, mais ne revient pas en arrière', async () => {
    await assertSucceeds(
      updateDoc(doc(financeur(), 'aap/du-financeur'), {
        status: 'published',
        publishedAt: maintenantAap(),
        validation: A_VALIDER,
      }),
    );
    await assertSucceeds(updateDoc(doc(financeur(), 'aap/du-financeur'), { title: 'Corrigé', validation: A_VALIDER }));
    await assertSucceeds(updateDoc(doc(financeur(), 'aap/du-financeur'), { status: 'closed' }));
    await assertFails(updateDoc(doc(financeur(), 'aap/du-financeur'), { status: 'published', validation: A_VALIDER }));
  });

  it('l’auteur n’écrit ni verdict de relecture ni source', async () => {
    await assertFails(
      updateDoc(doc(financeur(), 'aap/du-financeur'), { validation: { statut: 'validee', par: 'Monsieur DUCOUT' } }),
    );
    await assertFails(updateDoc(doc(financeur(), 'aap/du-financeur'), { source: 'scraped', validation: A_VALIDER }));
    await assertFails(
      setDoc(doc(financeur(), 'aap/avec-verdict'), {
        status: 'draft',
        financeurId: 'f1',
        title: 'x',
        source: 'manual',
        validation: { statut: 'validee' },
      }),
    );
    await assertFails(
      setDoc(doc(financeur(), 'aap/faux-import'), {
        status: 'draft',
        financeurId: 'f1',
        title: 'x',
        source: 'scraped',
        validation: A_VALIDER,
      }),
    );
    await assertSucceeds(
      setDoc(doc(financeur(), 'aap/saisi'), {
        status: 'draft',
        financeurId: 'f1',
        title: 'x',
        source: 'manual',
        validation: A_VALIDER,
      }),
    );
  });
});

function maintenantAap() {
  return new Date();
}

// Plan niveau A, lot 1 (2026-11-24) : faille P0 de l'audit. Un compte réécrivait son adresse (le courriel du lundi la
// lisait) et pouvait se donner un abonnement actif ou prolonger son essai.
describe('users : le propriétaire ne modifie que ses champs de parcours', () => {
  it('ni adresse, ni abonnement, ni fin d’essai ; démarrage, profil complété et CGU passent', async () => {
    await assertFails(updateDoc(doc(porteur(), 'users/porteur1'), { email: 'victime@exemple.fr' }));
    await assertFails(updateDoc(doc(porteur(), 'users/porteur1'), { subscriptionStatus: 'active' }));
    await assertFails(updateDoc(doc(porteur(), 'users/porteur1'), { trialEndsAt: new Date(2030, 0, 1) }));
    await assertSucceeds(updateDoc(doc(porteur(), 'users/porteur1'), { demarrage: { recherche: true } }));
    await assertSucceeds(
      updateDoc(doc(porteur(), 'users/porteur1'), { profileComplete: true, cguAccepteLe: serverTimestamp() }),
    );
    await assertSucceeds(updateDoc(doc(porteur(), 'users/porteur1'), { notificationPreferences: { email: false } }));
  });

  it('un compte neuf naît en essai, pas abonné', async () => {
    const neuf = env.authenticatedContext('neuf').firestore();
    const fin = await finDeLEssai(neuf, 'neuf');
    await assertFails(
      setDoc(doc(neuf, 'users/neuf'), {
        userType: 'porteur',
        subscriptionStatus: 'active',
        trialEndsAt: fin,
        createdAt: serverTimestamp(),
      }),
    );
    await assertSucceeds(creerCompte(neuf, 'neuf', { userType: 'porteur', subscriptionStatus: 'trial' }));
  });
});

// Plan niveau A, lot 1.2 (2026-11-24, décision « Validation admin ») : un financeur inscrit seul publiait aussitôt, sans
// contrôle, un appel au nom et au lien de son choix ; une modification d'un appel validé paraissait sans nouveau contrôle.
describe('appels de financeurs : validation par l’administrateur', () => {
  it('l’appel naît « Proposée » ; sans validation ou déjà validé, la création est refusée', async () => {
    await assertFails(
      setDoc(doc(financeur(), 'aap/sans'), { status: 'draft', financeurId: 'f1', title: 'x', source: 'manual' }),
    );
    await assertFails(
      setDoc(doc(financeur(), 'aap/auto'), {
        status: 'draft',
        financeurId: 'f1',
        title: 'x',
        source: 'manual',
        validation: { statut: 'proposee', par: 'Monsieur DUCOUT' },
      }),
    );
  });

  it('l’auteur ne publie ni ne modifie sans repasser l’appel « Proposée » ; il peut seulement le clôturer tel quel', async () => {
    await env.withSecurityRulesDisabled(async (ctx) =>
      setDoc(doc(ctx.firestore(), 'aap/valide-f1'), {
        status: 'published',
        financeurId: 'f1',
        title: 'Validé',
        validation: { statut: 'validee', par: 'Monsieur DUCOUT' },
      }),
    );
    await assertFails(updateDoc(doc(financeur(), 'aap/valide-f1'), { title: 'Gagnez de l’argent sur http://x.fr' }));
    await assertFails(updateDoc(doc(financeur(), 'aap/du-financeur'), { status: 'published' }));
    await assertSucceeds(
      updateDoc(doc(financeur(), 'aap/valide-f1'), { title: 'Titre corrigé', validation: A_VALIDER }),
    );
    await env.withSecurityRulesDisabled(async (ctx) =>
      setDoc(doc(ctx.firestore(), 'aap/valide-f2'), {
        status: 'published',
        financeurId: 'f1',
        title: 'Validé',
        validation: { statut: 'validee', par: 'Monsieur DUCOUT' },
      }),
    );
    await assertSucceeds(updateDoc(doc(financeur(), 'aap/valide-f2'), { status: 'closed' }));
  });
});

// Relecture du 2026-11-25 (constat 6, volet règles) : le bloc scrapeMetadata est réservé à l'import (SDK admin) ; le tri
// (scripts/trier_file.py) y lit le contrôle du modèle et l'écran la thématique. Un financeur ne l'écrit ni à la création
// ni en modifiant son appel, et son appel naît avec la source « manual », comme l'écrit aapService.createAap.
describe('appels de financeurs : champs réservés à l’import', () => {
  const saisi = { status: 'draft', financeurId: 'f1', title: 'x', source: 'manual', validation: A_VALIDER };
  const faux = { source: 'ars_test', signature: 'x', champ: 'sante', verification: { estUnAppel: true, douteux: [] } };

  it('à la création : ni bloc scrapeMetadata, ni source absente', async () => {
    await assertFails(setDoc(doc(financeur(), 'aap/faux-controle'), { ...saisi, scrapeMetadata: faux }));
    await assertFails(
      setDoc(doc(financeur(), 'aap/sans-source'), {
        status: 'draft',
        financeurId: 'f1',
        title: 'x',
        validation: A_VALIDER,
      }),
    );
    await assertSucceeds(setDoc(doc(financeur(), 'aap/saisi-main'), saisi));
  });

  it('en modifiant son appel, l’auteur n’ajoute pas de bloc scrapeMetadata', async () => {
    await assertFails(updateDoc(doc(financeur(), 'aap/du-financeur'), { scrapeMetadata: faux, validation: A_VALIDER }));
    await assertFails(
      updateDoc(doc(financeur(), 'aap/du-financeur'), { 'scrapeMetadata.champ': 'sante', validation: A_VALIDER }),
    );
    await assertSucceeds(updateDoc(doc(financeur(), 'aap/du-financeur'), { title: 'Corrigé', validation: A_VALIDER }));
  });
});

// Plan niveau A, lot 1.3 (2026-11-24) : formulaire de contact ouvert aux visiteurs, champs bornés ; messagerie, le
// destinataire ne fait que marquer lu.
describe('contact et messagerie : champs bornés', () => {
  const message = { sujet: 'question', email: 'a@exemple.fr', message: 'Bonjour', userId: null, createdAt: new Date() };
  it('le contact accepte un message normal, refuse un sujet inconnu, une adresse géante et un compte usurpé', async () => {
    await assertSucceeds(setDoc(doc(visiteur(), 'messagesContact/ok'), message));
    await assertFails(setDoc(doc(visiteur(), 'messagesContact/sujet'), { ...message, sujet: 'publicité' }));
    await assertFails(setDoc(doc(visiteur(), 'messagesContact/adresse'), { ...message, email: 'a'.repeat(300) }));
    await assertFails(setDoc(doc(visiteur(), 'messagesContact/compte'), { ...message, userId: 'porteur1' }));
    await assertSucceeds(setDoc(doc(porteur(), 'messagesContact/connecte'), { ...message, userId: 'porteur1' }));
  });
  it('le destinataire marque un message lu, sans en réécrire le contenu', async () => {
    await env.withSecurityRulesDisabled(async (ctx) =>
      setDoc(doc(ctx.firestore(), 'messages/m2'), {
        senderId: 'f1',
        receiverId: 'porteur1',
        content: 'Bonjour',
        read: false,
      }),
    );
    await assertFails(updateDoc(doc(porteur(), 'messages/m2'), { content: 'Texte réécrit' }));
    await assertSucceeds(updateDoc(doc(porteur(), 'messages/m2'), { read: true }));
  });
});

// Question 50 (« construire » de Monsieur DUCOUT, 2026-11-26) : la page Messages lisait une collection `conversations`
// que rien n'écrivait ni ne couvrait. Une conversation par candidature envoyée (identifiant = celui de la candidature),
// entre ses deux seuls participants ; les messages restent dans `messages` (export des données personnelles).
// Troisième passe (2026-11-27, point 8, « L'imposer maintenant ») : un essai dont la date de fin est passée ne compte
// plus comme un abonnement actif (il n'était appliqué nulle part) ; un essai sans date de fin connue reste ouvert.
describe('essai de 14 jours', () => {
  it('essai terminé : plus de création de candidature ; essai en cours : création acceptée', async () => {
    const candidature = {
      porteurId: 'porteur1',
      financeurId: 'f1',
      aapId: 'ouvert-f1',
      status: 'draft',
      projectTitle: 'Projet',
    };
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'users/porteur1'), { trialEndsAt: new Date(Date.now() - 86_400_000) });
    });
    await assertFails(setDoc(doc(porteur(), 'applications/essai-fini'), candidature));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'users/porteur1'), { trialEndsAt: new Date(Date.now() + 3 * 86_400_000) });
    });
    await assertSucceeds(setDoc(doc(porteur(), 'applications/essai-en-cours'), candidature));
  });
});

// Correction C2 de la relecture du diagnostic public (2026-11-27, décision « Ce soir ») : la création du document users
// ne bornait pas la fin de l'essai (date choisie par le compte, ou absente : essai sans fin) et effacer puis recréer son
// document redonnait 14 jours. La fin vaut désormais la date de la trace essais/{uid}, posée par le serveur, plus 14 jours.
describe('essai de 14 jours : fin bornée à la création (correction C2)', () => {
  const essai = { userType: 'porteur', subscriptionStatus: 'trial', createdAt: serverTimestamp() };
  const jours = (n: number) => Timestamp.fromMillis(Date.now() + n * 86_400_000);

  it('sans date de fin, ou avec une date choisie par le compte : création refusée', async () => {
    const neuf = env.authenticatedContext('c2-neuf').firestore();
    await assertFails(setDoc(doc(neuf, 'users/c2-neuf'), essai));
    await assertFails(setDoc(doc(neuf, 'users/c2-neuf'), { ...essai, trialEndsAt: null }));
    await assertFails(setDoc(doc(neuf, 'users/c2-neuf'), { ...essai, trialEndsAt: jours(365) }));
    await assertFails(setDoc(doc(neuf, 'users/c2-neuf'), { ...essai, trialEndsAt: jours(14) }));
  });

  it('fin calculée depuis la trace : création acceptée, essai de 14 jours exactement', async () => {
    const neuf = env.authenticatedContext('c2-ok').firestore();
    await assertSucceeds(creerCompte(neuf, 'c2-ok', essai));
    const trace = await getDoc(doc(neuf, 'essais/c2-ok'));
    const compte = await getDoc(doc(neuf, 'users/c2-ok'));
    const ecart = (compte.get('trialEndsAt') as Timestamp).toMillis() - (trace.get('debut') as Timestamp).toMillis();
    expect(ecart).toBe(14 * 86_400_000);
    // une fin d'une seconde plus tardive est refusée
    const fin = compte.get('trialEndsAt') as Timestamp;
    // Effacé par l'administrateur : le compte n'efface son document qu'avec la marque de suppression (constat 6)
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'users/c2-ok')));
    await assertFails(
      setDoc(doc(neuf, 'users/c2-ok'), { ...essai, trialEndsAt: new Timestamp(fin.seconds + 1, fin.nanoseconds) }),
    );
  });

  it('effacer puis recréer son document ne redonne pas 14 jours', async () => {
    const malin = env.authenticatedContext('c2-boucle').firestore();
    await assertSucceeds(creerCompte(malin, 'c2-boucle', essai));
    const premiere = (await getDoc(doc(malin, 'users/c2-boucle'))).get('trialEndsAt') as Timestamp;
    // Effacé par l'administrateur : le compte n'efface son document qu'avec la marque de suppression (constat 6)
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'users/c2-boucle')));
    // la trace ne s'efface ni ne se réécrit
    await assertFails(deleteDoc(doc(malin, 'essais/c2-boucle')));
    await assertFails(setDoc(doc(malin, 'essais/c2-boucle'), { debut: serverTimestamp() }));
    await assertFails(updateDoc(doc(malin, 'essais/c2-boucle'), { debut: serverTimestamp() }));
    await assertFails(setDoc(doc(malin, 'users/c2-boucle'), { ...essai, trialEndsAt: jours(14) }));
    // la recréation reste possible, avec la même fin
    await assertSucceeds(creerCompte(malin, 'c2-boucle', essai));
    const seconde = (await getDoc(doc(malin, 'users/c2-boucle'))).get('trialEndsAt') as Timestamp;
    expect(seconde.isEqual(premiere)).toBe(true);
  });

  it('la trace : date du serveur seule, à son nom seulement, lue par son titulaire et l’administrateur', async () => {
    const neuf = env.authenticatedContext('c2-trace').firestore();
    await assertFails(setDoc(doc(neuf, 'essais/c2-trace'), { debut: jours(-30) }));
    await assertFails(setDoc(doc(neuf, 'essais/c2-trace'), { debut: serverTimestamp(), fin: jours(365) }));
    await assertFails(setDoc(doc(neuf, 'essais/autre'), { debut: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(neuf, 'essais/c2-trace'), { debut: serverTimestamp() }));
    await assertSucceeds(getDoc(doc(neuf, 'essais/c2-trace')));
    await assertSucceeds(getDoc(doc(admin(), 'essais/c2-trace')));
    await assertFails(getDoc(doc(porteur(), 'essais/c2-trace')));
    await assertFails(getDoc(doc(visiteur(), 'essais/c2-trace')));
  });
});

describe('messagerie : une conversation par candidature (question 50)', () => {
  const conversation = {
    participants: ['porteur1', 'f1'],
    applicationId: 'c2',
    titre: 'Projet de test',
    appel: 'Appel de test',
    lastMessage: '',
    lastMessageAt: serverTimestamp(),
    nonLuPar: null,
  };
  const semer = () =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'conversations/c2'), { ...conversation, lastMessageAt: new Date() });
    });
  const message = (
    db: ReturnType<typeof porteur>,
    id: string,
    de: string,
    a: string,
    contenu = 'Bonjour',
    fil = 'c2',
  ) =>
    setDoc(doc(db, `messages/${id}`), {
      conversationId: fil,
      senderId: de,
      receiverId: a,
      content: contenu,
      createdAt: serverTimestamp(),
      read: false,
    });

  it('un participant ouvre la conversation d’une candidature envoyée ; ni tiers, ni brouillon, ni suivi externe', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'applications/c3'), {
        porteurId: 'porteur1',
        financeurId: 'f1',
        status: 'submitted',
        externe: true,
      });
    });
    await assertFails(
      setDoc(doc(porteur2(), 'conversations/c2'), { ...conversation, participants: ['porteur2', 'f1'] }),
    );
    await assertFails(
      setDoc(doc(porteur(), 'conversations/c2'), { ...conversation, participants: ['porteur1', 'porteur2'] }),
    );
    await assertFails(setDoc(doc(porteur(), 'conversations/c1'), { ...conversation, applicationId: 'c1' }));
    await assertFails(setDoc(doc(porteur(), 'conversations/c3'), { ...conversation, applicationId: 'c3' }));
    await assertFails(setDoc(doc(porteur(), 'conversations/c2'), { ...conversation, nonLuPar: 'f1', autre: 1 }));
    await assertSucceeds(setDoc(doc(financeur(), 'conversations/c2'), conversation));
  });

  it('seuls les deux participants la lisent, aussi par la liste ; une conversation absente se constate', async () => {
    await semer();
    await assertSucceeds(getDoc(doc(porteur(), 'conversations/c2')));
    await assertSucceeds(
      getDocs(query(collection(financeur(), 'conversations'), where('participants', 'array-contains', 'f1'))),
    );
    await assertFails(getDoc(doc(porteur2(), 'conversations/c2')));
    await assertFails(
      getDocs(query(collection(porteur2(), 'conversations'), where('participants', 'array-contains', 'porteur1'))),
    );
    await assertSucceeds(getDoc(doc(porteur(), 'conversations/absente')));
  });

  it('un message va de l’expéditeur connecté à l’autre participant, de 1 à 5 000 caractères', async () => {
    await semer();
    await assertSucceeds(message(financeur(), 'm10', 'f1', 'porteur1', 'Pouvez-vous préciser votre budget ?'));
    await assertSucceeds(message(porteur(), 'm11', 'porteur1', 'f1', 'a'.repeat(5000)));
    await assertFails(message(porteur(), 'm12', 'f1', 'porteur1'));
    await assertFails(message(porteur(), 'm13', 'porteur1', 'porteur2'));
    await assertFails(message(porteur2(), 'm14', 'porteur2', 'f1'));
    await assertFails(message(porteur(), 'm15', 'porteur1', 'f1', ''));
    await assertFails(message(porteur(), 'm16', 'porteur1', 'f1', 'a'.repeat(5001)));
    await assertFails(message(porteur(), 'm17', 'porteur1', 'f1', 'Bonjour', 'c1'));
    await assertSucceeds(
      getDocs(
        query(
          collection(porteur(), 'messages'),
          where('conversationId', '==', 'c2'),
          where('receiverId', '==', 'porteur1'),
        ),
      ),
    );
    await assertFails(
      getDocs(
        query(
          collection(porteur2(), 'messages'),
          where('conversationId', '==', 'c2'),
          where('receiverId', '==', 'porteur1'),
        ),
      ),
    );
  });

  // Relecture adverse du chantier 50 (2026-11-27, constats confirmés)
  it('relecture : date du serveur, compte actif, participants réels, tiers refusé même avec les bons participants', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'applications/importee'), {
        porteurId: 'porteur1',
        financeurId: 'scraped',
        status: 'submitted',
      });
      await setDoc(doc(db, 'applications/anonyme'), {
        porteurId: 'compte-supprime',
        financeurId: 'f1',
        status: 'submitted',
      });
      await setDoc(doc(db, 'applications/sans-financeur'), {
        porteurId: 'porteur1',
        financeurId: '',
        status: 'submitted',
      });
    });
    await assertFails(setDoc(doc(porteur2(), 'conversations/c2'), conversation));
    await assertFails(setDoc(doc(financeur(), 'conversations/c2'), { ...conversation, lastMessageAt: 'x' }));
    await assertFails(
      setDoc(doc(financeur(), 'conversations/c2'), { ...conversation, lastMessageAt: new Date('9999-01-01') }),
    );
    await assertFails(
      setDoc(doc(porteur(), 'conversations/importee'), {
        ...conversation,
        applicationId: 'importee',
        participants: ['porteur1', 'scraped'],
      }),
    );
    await assertFails(
      setDoc(doc(financeur(), 'conversations/anonyme'), {
        ...conversation,
        applicationId: 'anonyme',
        participants: ['compte-supprime', 'f1'],
      }),
    );
    await assertFails(
      setDoc(doc(porteur(), 'conversations/sans-financeur'), {
        ...conversation,
        applicationId: 'sans-financeur',
        participants: ['porteur1', ''],
      }),
    );
    await semer();
    await assertFails(updateDoc(doc(financeur(), 'conversations/c2'), { lastMessageAt: 'x' }));
    await assertFails(updateDoc(doc(financeur(), 'conversations/c2'), { lastMessageAt: new Date('9999-01-01') }));
    // Compte suspendu ou expiré : plus d'écriture par la conversation, sauf effacer sa marque « non lu »
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'users/f1'), { subscriptionStatus: 'cancelled' });
      await updateDoc(doc(ctx.firestore(), 'conversations/c2'), { nonLuPar: 'f1' });
    });
    await assertFails(
      updateDoc(doc(financeur(), 'conversations/c2'), {
        lastMessage: 'Rappelez-moi',
        lastMessageAt: serverTimestamp(),
        nonLuPar: 'porteur1',
      }),
    );
    await assertSucceeds(updateDoc(doc(financeur(), 'conversations/c2'), { nonLuPar: null }));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), 'conversations/c2'));
    });
    await assertFails(setDoc(doc(financeur(), 'conversations/c2'), conversation));
  });

  // Question 54 (« Effacer », 2026-11-27) : à la suppression du compte, ses messages envoyés disparaissent, l'autre
  // garde les siens ; l'aperçu du dernier message est vidé. Jamais avant la suppression (document users effacé).
  it('messages envoyés effacés avec le compte, jamais avant ; ni ceux reçus ; aperçu vidé', async () => {
    await semer();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'messages/envoye'), {
        conversationId: 'c2',
        senderId: 'porteur1',
        receiverId: 'f1',
        content: 'Mon budget',
        read: false,
      });
      await setDoc(doc(db, 'messages/recu'), {
        conversationId: 'c2',
        senderId: 'f1',
        receiverId: 'porteur1',
        content: 'Question',
        read: false,
      });
      await updateDoc(doc(db, 'conversations/c2'), { lastMessage: 'Mon budget' });
    });
    await assertFails(deleteDoc(doc(porteur(), 'messages/envoye')));
    // Suppression du compte : document users effacé et marque posée (second tour, sécurité, constat 6)
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), 'users/porteur1'));
      await setDoc(doc(ctx.firestore(), 'comptesSupprimes/porteur1'), { le: new Date() });
    });
    await assertFails(deleteDoc(doc(porteur(), 'messages/recu')));
    await assertSucceeds(deleteDoc(doc(porteur(), 'messages/envoye')));
    await assertFails(updateDoc(doc(porteur(), 'conversations/c2'), { lastMessage: 'autre texte' }));
    await assertSucceeds(updateDoc(doc(porteur(), 'conversations/c2'), { lastMessage: '' }));
  });

  it('la conversation garde ses participants ; l’envoi la met en non lue pour l’autre, la lecture l’efface', async () => {
    await semer();
    await assertSucceeds(
      updateDoc(doc(porteur(), 'conversations/c2'), {
        lastMessage: 'Oui',
        lastMessageAt: serverTimestamp(),
        nonLuPar: 'f1',
      }),
    );
    await assertSucceeds(updateDoc(doc(financeur(), 'conversations/c2'), { nonLuPar: null }));
    await assertFails(updateDoc(doc(porteur(), 'conversations/c2'), { participants: ['porteur1', 'porteur2'] }));
    await assertFails(updateDoc(doc(porteur(), 'conversations/c2'), { nonLuPar: 'porteur2' }));
    await assertFails(updateDoc(doc(porteur(), 'conversations/c2'), { lastMessage: 'a'.repeat(201) }));
    await assertFails(updateDoc(doc(porteur2(), 'conversations/c2'), { nonLuPar: null }));
    await assertFails(deleteDoc(doc(porteur(), 'conversations/c2')));
  });
});

// Décision 35 du 2026-11-24 : l'ouverture d'une fiche par un compte connecté ajoute 1 à son compteur de vues ; cette
// écriture ne permet rien d'autre. Question 52 (« oui » du 2026-11-26) : une vue par compte et par appel ; l'ajout
// s'accompagne, dans la même écriture, de la marque de vue du compte (`aap/{id}/vues/{uid}`), qui ne s'écrit qu'une fois.
function ecrireUneVue(
  db: ReturnType<typeof porteur>,
  id: string,
  uid: string,
  donnees: object = { views: increment(1) },
) {
  const lot = writeBatch(db);
  lot.set(doc(db, `aap/${id}/vues/${uid}`), { vueLe: serverTimestamp(), uid });
  lot.update(doc(db, `aap/${id}`), donnees);
  return lot.commit();
}

describe('aap : compteur de vues', () => {
  it('une vue par compte : la première ouverture compte, la seconde est refusée, un autre compte compte', async () => {
    await assertSucceeds(ecrireUneVue(porteur(), 'publie', 'porteur1'));
    await assertFails(ecrireUneVue(porteur(), 'publie', 'porteur1'));
    // Marque déjà écrite : un ajout seul la trouve « présente après » ; seule la condition « absente avant » le refuse
    await assertFails(updateDoc(doc(porteur(), 'aap/publie'), { views: increment(1) }));
    await assertSucceeds(ecrireUneVue(porteur2(), 'publie', 'porteur2'));
    await env.withSecurityRulesDisabled(async (ctx) => {
      expect((await getDoc(doc(ctx.firestore(), 'aap/publie'))).data()?.views).toBe(2);
    });
  });
  it('ni vue sans marque, ni marque sans vue, ni marque d’un autre compte ; marque ni lue, ni réécrite, ni effacée', async () => {
    await assertFails(updateDoc(doc(porteur(), 'aap/publie'), { views: increment(1) }));
    await assertFails(setDoc(doc(porteur(), 'aap/publie/vues/porteur1'), { vueLe: serverTimestamp() }));
    await assertFails(ecrireUneVue(porteur(), 'publie', 'porteur2'));
    const db = porteur();
    const lot = writeBatch(db);
    lot.set(doc(db, 'aap/publie/vues/porteur1'), { vueLe: serverTimestamp(), uid: 'porteur1', autre: 1 });
    lot.update(doc(db, 'aap/publie'), { views: increment(1) });
    await assertFails(lot.commit());
    await assertSucceeds(ecrireUneVue(porteur(), 'publie', 'porteur1'));
    await assertFails(getDoc(doc(porteur(), 'aap/publie/vues/porteur1')));
    await assertFails(updateDoc(doc(porteur(), 'aap/publie/vues/porteur1'), { vueLe: serverTimestamp() }));
    await assertFails(deleteDoc(doc(porteur(), 'aap/publie/vues/porteur1')));
  });
  // Décision « Effacer avec le compte » (2026-11-27, RGPD) : la marque porte l'identifiant du compte, qui retrouve ses
  // seules marques et les efface avec son compte (document users déjà effacé), jamais avant : il recompterait sa vue
  it('marques effacées avec le compte, jamais avant ; celles des autres ni lues ni effacées', async () => {
    const db = porteur();
    const sansIdentifiant = writeBatch(db);
    sansIdentifiant.set(doc(db, 'aap/publie/vues/porteur1'), { vueLe: serverTimestamp(), uid: 'porteur2' });
    sansIdentifiant.update(doc(db, 'aap/publie'), { views: increment(1) });
    await assertFails(sansIdentifiant.commit());
    await assertSucceeds(ecrireUneVue(porteur(), 'publie', 'porteur1'));
    await assertSucceeds(ecrireUneVue(porteur2(), 'publie', 'porteur2'));
    const marquesDe = (base: ReturnType<typeof porteur>, uid: string) =>
      getDocs(query(collectionGroup(base, 'vues'), where('uid', '==', uid)));
    await assertSucceeds(marquesDe(porteur(), 'porteur1'));
    await assertFails(marquesDe(porteur2(), 'porteur1'));
    await assertFails(deleteDoc(doc(porteur(), 'aap/publie/vues/porteur1')));
    // Suppression du compte : document users effacé et marque posée (second tour, sécurité, constat 6)
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), 'users/porteur1'));
      await setDoc(doc(ctx.firestore(), 'comptesSupprimes/porteur1'), { le: new Date() });
    });
    await assertFails(deleteDoc(doc(porteur(), 'aap/publie/vues/porteur2')));
    await assertSucceeds(deleteDoc(doc(porteur(), 'aap/publie/vues/porteur1')));
    // Sans document users, plus de vue comptée : effacer ses marques ne permet pas de recompter
    await assertFails(ecrireUneVue(porteur(), 'publie', 'porteur1'));
  });
  // Relecture du chantier 52 (2026-11-26, constat confirmé) : le financeur auteur écrivait lui-même `views`, sans
  // marque, à la création comme à la modification de son appel ; la spec n'accepte une vue qu'avec sa marque
  it('le financeur auteur ne fixe pas lui-même le compteur de vues', async () => {
    await assertFails(updateDoc(doc(financeur(), 'aap/ouvert-f1'), { views: 5000, validation: A_VALIDER }));
    const appel = { status: 'draft', financeurId: 'f1', title: 'x', source: 'manual', validation: A_VALIDER };
    await assertFails(setDoc(doc(financeur(), 'aap/gonfle'), { ...appel, views: 5000 }));
    await assertSucceeds(setDoc(doc(financeur(), 'aap/neuf'), { ...appel, views: 0 }));
    await assertSucceeds(updateDoc(doc(financeur(), 'aap/ouvert-f1'), { title: 'retouché', validation: A_VALIDER }));
  });
  it('ni deux vues d’un coup, ni un nombre choisi, ni un autre champ, ni un brouillon, ni sans compte', async () => {
    await assertFails(ecrireUneVue(porteur(), 'publie', 'porteur1', { views: increment(2) }));
    await assertFails(ecrireUneVue(porteur(), 'publie', 'porteur1', { views: 1000 }));
    await assertFails(ecrireUneVue(porteur(), 'publie', 'porteur1', { views: increment(1), title: 'Réécrit' }));
    await assertFails(ecrireUneVue(porteur(), 'brouillon', 'porteur1'));
    await assertFails(ecrireUneVue(visiteur(), 'publie', 'porteur1'));
  });
  // Relecture du 2026-11-25 (constats 2 et 43) : un appel publié encore « Proposée » ou « à corriger » est fermé au
  // candidat (« AAP non trouvé ») ; il ne compte pas de vue, comme visiblePubliquement à l'écran
  it('pas de vue sur un appel publié encore « Proposée » ou « à corriger » ; une vue sur un appel validé', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'aap/propose'), {
        status: 'published',
        financeurId: 'f1',
        title: 'Proposé',
        validation: { statut: 'proposee', par: '' },
      });
      await setDoc(doc(db, 'aap/a-corriger'), {
        status: 'published',
        financeurId: 'scraped',
        title: 'À corriger',
        validation: { statut: 'a_corriger', par: 'claude-haiku-5-5' },
      });
    });
    await assertFails(ecrireUneVue(porteur(), 'propose', 'porteur1'));
    await assertFails(ecrireUneVue(porteur(), 'a-corriger', 'porteur1'));
    await assertSucceeds(ecrireUneVue(porteur(), 'ouvert-f1', 'porteur1'));
  });
});

// Changement securite-vues-messagerie, question 49 (décision « maintenant » de Monsieur DUCOUT, 2026-11-26) : un compte
// en période d'essai lisait par le kit Firebase les brouillons et les appels rejetés, un visiteur un appel publié encore
// « Proposée » ; l'écran ne les montrait pas, mais les données sortaient. Seuls l'administrateur et le financeur auteur
// lisent un appel qui n'est pas publié (ou clôturé) et visible. Firestore ne filtre pas : une requête de liste que la
// règle ne peut pas prouver est refusée en entier, d'où une requête par forme écrite par les pages.
describe('aap : lecture réservée aux appels publiés et visibles (question 49)', () => {
  const debut = new Date(Date.UTC(2026, 11, 1));
  const fin = new Date(Date.UTC(2026, 11, 31, 23, 59, 59));
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'aap/propose-f1'), {
        status: 'published',
        financeurId: 'f1',
        title: 'Proposé',
        validation: { statut: 'proposee', par: '' },
      });
      await setDoc(doc(db, 'aap/a-corriger'), {
        status: 'published',
        financeurId: 'scraped',
        title: 'À corriger',
        validation: { statut: 'a_corriger', par: 'claude-haiku-5-5' },
      });
      await setDoc(doc(db, 'aap/rejete'), {
        status: 'archived',
        financeurId: 'scraped',
        title: 'Rejeté',
        validation: { statut: 'rejetee', par: 'Monsieur DUCOUT' },
      });
      await setDoc(doc(db, 'aap/valide'), {
        status: 'published',
        financeurId: 'scraped',
        title: 'Validé',
        validation: { statut: 'validee', par: 'claude-haiku-5-5' },
        publishedAt: new Date(Date.UTC(2026, 10, 20)),
        createdAt: new Date(Date.UTC(2026, 10, 20)),
        deadline: new Date(Date.UTC(2026, 11, 15)),
      });
      await setDoc(doc(db, 'aap/close-valide'), {
        status: 'closed',
        financeurId: 'scraped',
        title: 'Clôturé, validé',
        validation: { statut: 'validee', par: 'claude-haiku-5-5' },
      });
      // Contre-vérification : un appel clôturé mais non validé reste fermé
      await setDoc(doc(db, 'aap/close-propose'), {
        status: 'closed',
        financeurId: 'scraped',
        title: 'Clôturé, non validé',
        validation: { statut: 'proposee', par: '' },
      });
    });
  });

  const NON_VISIBLES = [
    'brouillon',
    'du-financeur',
    'rejete',
    'archive-f1',
    'propose-f1',
    'a-corriger',
    'close-propose',
  ];

  it('un candidat en essai et un visiteur ne lisent ni brouillon, ni appel rejeté, ni appel publié « Proposée » ou « à corriger »', async () => {
    for (const lecteur of [porteur(), visiteur()]) {
      for (const id of NON_VISIBLES) await assertFails(getDoc(doc(lecteur, `aap/${id}`)));
    }
  });

  it('ni en requête de liste : brouillons, archivés, publiés sans contrainte de validation, « Proposée », collection entière', async () => {
    for (const lecteur of [porteur(), visiteur()]) {
      const aap = collection(lecteur, 'aap');
      await assertFails(getDocs(query(aap, where('status', '==', 'draft'))));
      await assertFails(getDocs(query(aap, where('status', '==', 'archived'))));
      await assertFails(getDocs(query(aap, where('status', '==', 'published'))));
      await assertFails(
        getDocs(query(aap, where('status', '==', 'published'), where('validation.statut', '==', 'proposee'))),
      );
      await assertFails(getDocs(query(aap, where('validation.statut', '==', 'validee'))));
      await assertFails(getDocs(aap));
    }
  });

  it('un appel publié ou clôturé et validé se lit sans compte ; un appel publié sans bloc de validation aussi', async () => {
    for (const lecteur of [visiteur(), porteur(), expire()]) {
      await assertSucceeds(getDoc(doc(lecteur, 'aap/valide')));
      await assertSucceeds(getDoc(doc(lecteur, 'aap/ouvert-f1')));
      await assertSucceeds(getDoc(doc(lecteur, 'aap/close-valide')));
      // Appel saisi à la main avant la validation obligatoire du 2026-11-24 (scripts/valider_publiees_sans_bloc.py)
      await assertSucceeds(getDoc(doc(lecteur, 'aap/publie')));
    }
  });

  it('le financeur auteur et l’administrateur lisent tous les appels qui leur reviennent', async () => {
    for (const id of ['du-financeur', 'archive-f1', 'propose-f1', 'ouvert-f1']) {
      await assertSucceeds(getDoc(doc(financeur(), `aap/${id}`)));
    }
    await assertFails(getDoc(doc(financeur(), 'aap/brouillon')));
    for (const id of [...NON_VISIBLES, 'valide', 'publie']) await assertSucceeds(getDoc(doc(admin(), `aap/${id}`)));
  });

  // Une requête par forme écrite par les pages après la correction (les mêmes filtres et le même tri)
  it('recherche, tableau de bord du candidat et service des appels : publiés et validés, triés par publication', async () => {
    for (const lecteur of [visiteur(), porteur(), financeur(), admin()]) {
      const aap = collection(lecteur, 'aap');
      const publiesValides = [where('status', '==', 'published'), where('validation.statut', '==', 'validee')];
      // SearchAapPage, PorteurDashboard, aapService.searchAaps
      await assertSucceeds(getDocs(query(aap, ...publiesValides, orderBy('publishedAt', 'desc'))));
      // aapService.getPublishedAaps
      await assertSucceeds(getDocs(query(aap, ...publiesValides, orderBy('publishedAt', 'desc'), limit(20))));
    }
  });

  it('recommandations : publiés et validés, sans tri ; le résultat ne contient que les appels visibles', async () => {
    for (const lecteur of [visiteur(), porteur()]) {
      const lus = await assertSucceeds(
        getDocs(
          query(
            collection(lecteur, 'aap'),
            where('status', '==', 'published'),
            where('validation.statut', '==', 'validee'),
          ),
        ),
      );
      // « publie » (sans bloc de validation) ne sort pas de cette requête : il attend la migration
      expect(lus.docs.map((d) => d.id).sort()).toEqual(['ouvert-f1', 'valide']);
    }
  });

  it('calendrier du candidat : publiés, validés, clôture dans le mois', async () => {
    const lus = await assertSucceeds(
      getDocs(
        query(
          collection(porteur(), 'aap'),
          where('status', '==', 'published'),
          where('validation.statut', '==', 'validee'),
          where('deadline', '>=', debut),
          where('deadline', '<=', fin),
        ),
      ),
    );
    expect(lus.docs.map((d) => d.id)).toEqual(['valide']);
  });

  it('pages du financeur : ses appels, avec ou sans statut, tri et bornes du calendrier', async () => {
    const aap = collection(financeur(), 'aap');
    // FinanceurDashboard, StatisticsPage, export des données
    const siens = await assertSucceeds(getDocs(query(aap, where('financeurId', '==', 'f1'))));
    expect(siens.docs.map((d) => d.id).sort()).toEqual(['archive-f1', 'du-financeur', 'ouvert-f1', 'propose-f1']);
    // Mes appels (aapService.getFinanceurAaps)
    await assertSucceeds(getDocs(query(aap, where('financeurId', '==', 'f1'), orderBy('createdAt', 'desc'))));
    // Calendrier du financeur
    await assertSucceeds(
      getDocs(
        query(
          aap,
          where('financeurId', '==', 'f1'),
          where('status', '==', 'published'),
          where('deadline', '>=', debut),
          where('deadline', '<=', fin),
        ),
      ),
    );
    // Les appels d'un autre compte ne se listent pas par ce chemin
    await assertFails(getDocs(query(aap, where('financeurId', '==', 'scraped'))));
  });

  it('administration : collection entière, derniers appels créés, appels publiés', async () => {
    const aap = collection(admin(), 'aap');
    await assertSucceeds(getDocs(aap));
    await assertSucceeds(getDocs(query(aap, orderBy('createdAt', 'desc'), limit(3))));
    await assertSucceeds(getDocs(query(aap, where('status', '==', 'published'))));
  });
});

// Changement securite-vues-messagerie (question 51, décision « Registre des suspensions » de Monsieur DUCOUT du
// 2026-11-26) : un compte suspendu supprimait son document users puis le recréait en essai, ou créait un nouveau compte
// avec la même adresse. La suspension laisse deux fiches, suspensions/{uid} et suspensions/email:<adresse en minuscules>,
// que seul l'administrateur lit, écrit ou efface.
describe('comptes suspendus : registre des suspensions (question 51)', () => {
  const ADRESSE = 'porteur1@exemple.fr';
  const FICHE = { uid: 'porteur1', email: ADRESSE, le: new Date(2026, 10, 26), par: 'admin1' };
  const suspendu = () => env.authenticatedContext('porteur1', { email: ADRESSE }).firestore();

  // État après une suspension par l'administrateur : document en « cancelled » et ses deux fiches
  const suspendre = () =>
    env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users/porteur1'), { userType: 'porteur', subscriptionStatus: 'cancelled', email: ADRESSE });
      await setDoc(doc(db, 'suspensions/porteur1'), FICHE);
      await setDoc(doc(db, `suspensions/email:${ADRESSE}`), FICHE);
    });

  it('l’administrateur lit, liste, écrit et efface les fiches de suspension', async () => {
    await assertSucceeds(setDoc(doc(admin(), 'suspensions/porteur2'), { ...FICHE, uid: 'porteur2' }));
    await assertSucceeds(setDoc(doc(admin(), 'suspensions/email:porteur2@exemple.fr'), { ...FICHE, uid: 'porteur2' }));
    await assertSucceeds(getDoc(doc(admin(), 'suspensions/porteur2')));
    await assertSucceeds(getDocs(collection(admin(), 'suspensions')));
    await assertSucceeds(deleteDoc(doc(admin(), 'suspensions/porteur2')));
    await assertSucceeds(deleteDoc(doc(admin(), 'suspensions/email:porteur2@exemple.fr')));
  });

  it('le compte suspendu ne lit ni n’efface sa fiche ; personne d’autre n’en écrit', async () => {
    await suspendre();
    await assertFails(getDoc(doc(suspendu(), 'suspensions/porteur1')));
    await assertFails(getDoc(doc(suspendu(), `suspensions/email:${ADRESSE}`)));
    await assertFails(deleteDoc(doc(suspendu(), 'suspensions/porteur1')));
    await assertFails(deleteDoc(doc(suspendu(), `suspensions/email:${ADRESSE}`)));
    await assertFails(getDocs(collection(porteur2(), 'suspensions')));
    await assertFails(setDoc(doc(porteur2(), 'suspensions/porteur2'), { ...FICHE, uid: 'porteur2' }));
    await assertFails(getDoc(doc(visiteur(), 'suspensions/porteur1')));
  });

  it('document users effacé : le compte suspendu ne le recrée pas en essai', async () => {
    await suspendre();
    // Effacé par l'administrateur : le compte n'efface son document qu'avec la marque de suppression (constat 6)
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'users/porteur1')));
    const fin = await finDeLEssai(suspendu(), 'porteur1');
    await assertFails(
      setDoc(doc(suspendu(), 'users/porteur1'), {
        userType: 'porteur',
        subscriptionStatus: 'trial',
        email: ADRESSE,
        trialEndsAt: fin,
        createdAt: serverTimestamp(),
      }),
    );
  });

  it('par son identifiant seul : fiche suspensions/{uid} sans fiche d’adresse, création refusée', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'suspensions/porteur9'), FICHE));
    const sansAdresse = env.authenticatedContext('porteur9').firestore();
    const fin = await finDeLEssai(sansAdresse, 'porteur9');
    await assertFails(
      setDoc(doc(sansAdresse, 'users/porteur9'), {
        userType: 'porteur',
        subscriptionStatus: 'trial',
        trialEndsAt: fin,
        createdAt: serverTimestamp(),
      }),
    );
  });

  // Document écrit avec l'adresse du jeton, comme AuthContext : seule la suspension produit le refus
  it('nouvel identifiant, même adresse (casse comprise) : création refusée', async () => {
    await suspendre();
    const meme = env.authenticatedContext('nouvel-id', { email: ADRESSE }).firestore();
    const finMeme = await finDeLEssai(meme, 'nouvel-id');
    await assertFails(
      setDoc(doc(meme, 'users/nouvel-id'), {
        userType: 'porteur',
        subscriptionStatus: 'trial',
        email: ADRESSE,
        trialEndsAt: finMeme,
        createdAt: serverTimestamp(),
      }),
    );
    const majuscules = env.authenticatedContext('autre-id', { email: 'Porteur1@Exemple.FR' }).firestore();
    const finMajuscules = await finDeLEssai(majuscules, 'autre-id');
    await assertFails(
      setDoc(doc(majuscules, 'users/autre-id'), {
        userType: 'financeur',
        subscriptionStatus: 'trial',
        email: 'Porteur1@Exemple.FR',
        trialEndsAt: finMajuscules,
        createdAt: serverTimestamp(),
      }),
    );
  });

  // Contre-vérification du 2026-11-26 : le compte écrivait une adresse leurre dans le champ email de son document ;
  // la suspension inscrivait alors la fiche suspensions/email:<leurre>, et un nouvel identifiant sous la vraie adresse
  // recréait un compte en essai (et le vrai titulaire de l'adresse leurre se trouvait bloqué)
  it('le champ email du document est l’adresse de connexion : adresse leurre ou absente refusée', async () => {
    const malin = env.authenticatedContext('malin', { email: 'malin@exemple.fr' }).firestore();
    const essai = {
      userType: 'porteur',
      subscriptionStatus: 'trial',
      trialEndsAt: await finDeLEssai(malin, 'malin'),
      createdAt: serverTimestamp(),
    };
    await assertFails(setDoc(doc(malin, 'users/malin'), { ...essai, email: 'leurre@exemple.fr' }));
    await assertFails(setDoc(doc(malin, 'users/malin'), essai));
    await assertSucceeds(setDoc(doc(malin, 'users/malin'), { ...essai, email: 'malin@exemple.fr' }));
    // Compte de test sans adresse dans son jeton : document sans adresse (ou adresse nulle) accepté, adresse inventée
    // refusée
    const sansAdresse = env.authenticatedContext('sans-adresse').firestore();
    const essaiSansAdresse = { ...essai, trialEndsAt: await finDeLEssai(sansAdresse, 'sans-adresse') };
    await assertFails(
      setDoc(doc(sansAdresse, 'users/sans-adresse'), { ...essaiSansAdresse, email: 'leurre@exemple.fr' }),
    );
    await assertSucceeds(setDoc(doc(sansAdresse, 'users/sans-adresse'), { ...essaiSansAdresse, email: null }));
    // Effacé par l'administrateur : le compte n'efface son document qu'avec la marque de suppression (constat 6)
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'users/sans-adresse')));
    await assertSucceeds(setDoc(doc(sansAdresse, 'users/sans-adresse'), essaiSansAdresse));
  });

  it('compte rétabli : fiches effacées par l’administrateur, le compte recrée son document', async () => {
    await suspendre();
    // Effacé par l'administrateur : le compte n'efface son document qu'avec la marque de suppression (constat 6)
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'users/porteur1')));
    await assertSucceeds(deleteDoc(doc(admin(), 'suspensions/porteur1')));
    await assertSucceeds(deleteDoc(doc(admin(), `suspensions/email:${ADRESSE}`)));
    await assertSucceeds(
      creerCompte(suspendu(), 'porteur1', { userType: 'porteur', subscriptionStatus: 'trial', email: ADRESSE }),
    );
  });

  it('document d’un compte non suspendu effacé : recréé ; une autre adresse n’est pas bloquée', async () => {
    await suspendre();
    const libre = env.authenticatedContext('porteur2', { email: 'porteur2@exemple.fr' }).firestore();
    // Effacé par l'administrateur : le compte n'efface son document qu'avec la marque de suppression (constat 6)
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'users/porteur2')));
    await assertSucceeds(
      creerCompte(libre, 'porteur2', {
        userType: 'porteur',
        subscriptionStatus: 'trial',
        email: 'porteur2@exemple.fr',
      }),
    );
  });
});

// Compteur anonyme des diagnostics de l'accueil (changement diagnostic-public, décision D7, tâche 5.1, 2026-11-27) :
// un visiteur sans compte crée un document par diagnostic calculé ; ni identifiant, ni code postal, ni texte libre.
// Les listes viennent du parcours d'intégration et de Mon profil : si une valeur y est ajoutée sans l'être à la règle,
// le test « toutes les valeurs des listes » échoue, au lieu d'un compteur muet en ligne.
describe('diagnostics : compteur anonyme (diagnostic-public, D7)', () => {
  const diagnostic = (champs: Record<string, unknown> = {}) => ({
    type: 'ehpad',
    statut: 'etablissement-public',
    region: 'ile-de-france',
    trouves: 12,
    creeLe: serverTimestamp(),
    ...champs,
  });

  it('un visiteur sans compte et un compte connecté créent un diagnostic valide', async () => {
    await assertSucceeds(setDoc(doc(visiteur(), 'diagnostics/d1'), diagnostic()));
    await assertSucceeds(setDoc(doc(porteur(), 'diagnostics/d2'), diagnostic()));
    // Région inconnue (98000) : région vide, appels nationaux seulement ; aucun appel trouvé : 0
    await assertSucceeds(setDoc(doc(visiteur(), 'diagnostics/d3'), diagnostic({ region: '', trouves: 0 })));
    await assertSucceeds(setDoc(doc(visiteur(), 'diagnostics/d4'), diagnostic({ trouves: 2000 })));
  });

  it('toutes les valeurs des listes du parcours et de Mon profil sont acceptées', async () => {
    const types = TYPES_ETABLISSEMENT.flatMap((g) => g.options.map((o) => o.value));
    const statuts = FORMES_JURIDIQUES.map((o) => o.value);
    const regions = REGIONS.map((r) => r.value);
    for (const type of types)
      await assertSucceeds(setDoc(doc(visiteur(), `diagnostics/t-${type}`), diagnostic({ type })));
    for (const statut of statuts)
      await assertSucceeds(setDoc(doc(visiteur(), `diagnostics/s-${statut}`), diagnostic({ statut })));
    for (const region of regions)
      await assertSucceeds(setDoc(doc(visiteur(), `diagnostics/r-${region}`), diagnostic({ region })));
  });

  it('clé hors liste ou clé manquante refusée (code postal, identifiant de compte)', async () => {
    await assertFails(setDoc(doc(visiteur(), 'diagnostics/cp'), diagnostic({ codePostal: '91000' })));
    await assertFails(setDoc(doc(porteur(), 'diagnostics/uid'), diagnostic({ userId: 'porteur1' })));
    const incomplet: Record<string, unknown> = diagnostic();
    delete incomplet.trouves;
    await assertFails(setDoc(doc(visiteur(), 'diagnostics/incomplet'), incomplet));
  });

  it('valeur hors des listes fermées refusée', async () => {
    await assertFails(setDoc(doc(visiteur(), 'diagnostics/type'), diagnostic({ type: 'clinique-de-luxe' })));
    await assertFails(setDoc(doc(visiteur(), 'diagnostics/statut'), diagnostic({ statut: 'secte' })));
    await assertFails(setDoc(doc(visiteur(), 'diagnostics/region'), diagnostic({ region: 'france' })));
    await assertFails(setDoc(doc(visiteur(), 'diagnostics/vide'), diagnostic({ type: '' })));
  });

  it('nombre d’appels trouvés : entier de 0 à 2 000 seulement', async () => {
    await assertFails(setDoc(doc(visiteur(), 'diagnostics/negatif'), diagnostic({ trouves: -1 })));
    await assertFails(setDoc(doc(visiteur(), 'diagnostics/trop'), diagnostic({ trouves: 2001 })));
    await assertFails(setDoc(doc(visiteur(), 'diagnostics/decimal'), diagnostic({ trouves: 1.5 })));
    await assertFails(setDoc(doc(visiteur(), 'diagnostics/texte'), diagnostic({ trouves: '12' })));
  });

  it('date de création : celle du serveur seulement', async () => {
    await assertFails(setDoc(doc(visiteur(), 'diagnostics/date'), diagnostic({ creeLe: new Date(2026, 0, 1) })));
  });

  it('lecture, modification et suppression refusées hors administrateur ; l’administrateur lit et compte', async () => {
    await env.withSecurityRulesDisabled(async (ctx) =>
      setDoc(doc(ctx.firestore(), 'diagnostics/d1'), { ...diagnostic(), creeLe: new Date() }),
    );
    await assertFails(getDoc(doc(visiteur(), 'diagnostics/d1')));
    await assertFails(getDoc(doc(porteur(), 'diagnostics/d1')));
    await assertFails(getDocs(collection(porteur(), 'diagnostics')));
    await assertFails(getCountFromServer(collection(financeur(), 'diagnostics')));
    await assertFails(updateDoc(doc(porteur(), 'diagnostics/d1'), { trouves: 0 }));
    await assertFails(deleteDoc(doc(visiteur(), 'diagnostics/d1')));
    await assertSucceeds(getDoc(doc(admin(), 'diagnostics/d1')));
    await assertSucceeds(getDocs(collection(admin(), 'diagnostics')));
    // Comptage par agrégat (page Testeurs) : une lecture facturée par tranche de 1 000 documents, pas une par document
    await assertSucceeds(getCountFromServer(query(collection(admin(), 'diagnostics'), where('trouves', '==', 0))));
    // Même l'administrateur ne réécrit ni n'efface un compteur
    await assertFails(updateDoc(doc(admin(), 'diagnostics/d1'), { trouves: 0 }));
    await assertFails(deleteDoc(doc(admin(), 'diagnostics/d1')));
  });
});

// Points restants de la note du 2026-11-29 (troisième passe), joués le 2026-11-30 : brouillon de candidature envoyé
// sans revérification (point 3), suspension qui laisse écrire le financeur (point 11), identifiant du suivi externe
// occupable par un autre compte (point 19 de la liste de lundi)
describe('candidatures et suspension : points restants de la note du 2026-11-29', () => {
  const ADRESSE = 'porteur1@exemple.fr';
  const brouillon = (champs: Record<string, unknown>) =>
    env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'aap/clos-f1'), {
        status: 'closed',
        financeurId: 'f1',
        title: 'Clôturé par son financeur',
        validation: { statut: 'validee', par: 'Monsieur DUCOUT' },
      });
      await setDoc(doc(db, 'applications/b1'), {
        porteurId: 'porteur1',
        financeurId: 'f1',
        aapId: 'ouvert-f1',
        status: 'draft',
        ...champs,
      });
    });

  it('un brouillon ne change ni d’appel ni de nature (aapId et externe figés)', async () => {
    await brouillon({});
    await assertFails(updateDoc(doc(porteur(), 'applications/b1'), { aapId: 'du-financeur' }));
    await assertFails(
      updateDoc(doc(porteur(), 'applications/b1'), {
        aapId: 'archive-f1',
        status: 'submitted',
        submittedAt: serverTimestamp(),
      }),
    );
    await assertFails(updateDoc(doc(porteur(), 'applications/b1'), { externe: true }));
    await assertSucceeds(updateDoc(doc(porteur(), 'applications/b1'), { projectTitle: 'Titre' }));
  });

  it('un brouillon sur un appel clôturé depuis ne s’envoie plus', async () => {
    await brouillon({ aapId: 'clos-f1' });
    await assertFails(
      updateDoc(doc(porteur(), 'applications/b1'), { status: 'submitted', submittedAt: serverTimestamp() }),
    );
  });

  it('un brouillon ne s’envoie plus après la fin de l’essai', async () => {
    await brouillon({ porteurId: 'expire' });
    await assertFails(
      updateDoc(doc(expire(), 'applications/b1'), { status: 'submitted', submittedAt: serverTimestamp() }),
    );
  });

  it('un compte suspendu n’envoie plus son brouillon', async () => {
    await brouillon({});
    await env.withSecurityRulesDisabled(async (ctx) =>
      setDoc(doc(ctx.firestore(), 'suspensions/porteur1'), { uid: 'porteur1', email: ADRESSE, par: 'admin1' }),
    );
    await assertFails(
      updateDoc(doc(porteur(), 'applications/b1'), { status: 'submitted', submittedAt: serverTimestamp() }),
    );
  });

  it('témoin : un brouillon sur un appel ouvert s’envoie pendant l’essai', async () => {
    await brouillon({});
    await assertSucceeds(
      updateDoc(doc(porteur(), 'applications/b1'), { status: 'submitted', submittedAt: serverTimestamp() }),
    );
  });

  it('un financeur suspendu n’évalue plus, ne modifie ni ne supprime plus ses appels', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users/f1'), { userType: 'financeur', subscriptionStatus: 'cancelled' });
      await setDoc(doc(db, 'suspensions/f1'), { uid: 'f1', email: '', par: 'admin1' });
    });
    await assertFails(updateDoc(doc(financeur(), 'applications/c2'), { status: 'accepted' }));
    await assertFails(updateDoc(doc(financeur(), 'aap/ouvert-f1'), { status: 'closed', updatedAt: new Date() }));
    // Écritures acceptées pour un auteur non suspendu (blocs « dégel » et « validation par l'administrateur »)
    await assertFails(updateDoc(doc(financeur(), 'aap/du-financeur'), { title: 'Modifié', validation: A_VALIDER }));
    await assertFails(deleteDoc(doc(financeur(), 'aap/du-financeur')));
  });

  it('l’identifiant « compte_appel » d’un suivi n’est pas occupable par un autre compte', async () => {
    await env.withSecurityRulesDisabled(async (ctx) =>
      setDoc(doc(ctx.firestore(), 'aap/importe-ouvert'), {
        status: 'published',
        financeurId: 'scraped',
        title: 'Fiche importée ouverte',
        validation: { statut: 'validee', par: 'claude-haiku-5-5' },
      }),
    );
    const suivi = (porteurId: string) => ({
      porteurId,
      financeurId: 'scraped',
      aapId: 'importe-ouvert',
      status: 'submitted',
      submittedAt: serverTimestamp(),
      externe: true,
    });
    // Ni en suivi, ni en dossier ordinaire, sous l'identifiant de porteur1
    await assertFails(setDoc(doc(porteur2(), 'applications/porteur1_importe-ouvert'), suivi('porteur2')));
    await assertFails(
      setDoc(doc(porteur2(), 'applications/porteur1_importe-ouvert'), { ...suivi('porteur2'), externe: false }),
    );
    // Identifiant écrit par AapDetailPage : le sien, sur cet appel
    await assertFails(setDoc(doc(porteur(), 'applications/porteur1_autre-appel'), suivi('porteur1')));
    await assertSucceeds(setDoc(doc(porteur(), 'applications/porteur1_importe-ouvert'), suivi('porteur1')));
  });
});

// Relecture critique finale du 2026-12-01 (sécurité, constat 1) : les champs de date n'étaient pas typés. Un compte
// écrivait createdAt: "x" dans son document users, un financeur deadline: "2026-12-31" dans son appel, tout compte
// connecté le: "x" dans le journal ou un retour ; les pages d'administration (utilisateurs, tableau de bord, contrôle
// des appels, testeurs) échouaient alors à l'affichage. Dates du serveur pour createdAt, le journal et les retours ;
// date de clôture nulle ou de type date.
describe('dates typées : createdAt, deadline, journal et retours (relecture du 2026-12-01, constat 1)', () => {
  const essai = { userType: 'porteur', subscriptionStatus: 'trial' };
  const appel = { status: 'draft', financeurId: 'f1', title: 'x', source: 'manual', validation: A_VALIDER };

  it('users : createdAt vaut la date du serveur, ni texte, ni date du poste, ni absent', async () => {
    const neuf = env.authenticatedContext('dates-neuf').firestore();
    const fin = await finDeLEssai(neuf, 'dates-neuf');
    await assertFails(setDoc(doc(neuf, 'users/dates-neuf'), { ...essai, trialEndsAt: fin, createdAt: 'x' }));
    await assertFails(
      setDoc(doc(neuf, 'users/dates-neuf'), { ...essai, trialEndsAt: fin, createdAt: new Date(2020, 0, 1) }),
    );
    await assertFails(setDoc(doc(neuf, 'users/dates-neuf'), { ...essai, trialEndsAt: fin }));
    await assertSucceeds(
      setDoc(doc(neuf, 'users/dates-neuf'), { ...essai, trialEndsAt: fin, createdAt: serverTimestamp() }),
    );
    // le propriétaire ne la réécrit pas ensuite
    await assertFails(updateDoc(doc(neuf, 'users/dates-neuf'), { createdAt: 'x' }));
  });

  it('aap : clôture nulle ou de type date, createdAt de type date, à la création et en modification', async () => {
    await assertFails(setDoc(doc(financeur(), 'aap/date-texte'), { ...appel, deadline: '2026-12-31' }));
    await assertFails(setDoc(doc(financeur(), 'aap/creation-texte'), { ...appel, createdAt: 'x' }));
    await assertSucceeds(
      setDoc(doc(financeur(), 'aap/date-ok'), { ...appel, deadline: new Date(2026, 11, 31), createdAt: new Date() }),
    );
    await assertSucceeds(setDoc(doc(financeur(), 'aap/sans-date'), { ...appel, deadline: null }));
    await assertFails(
      updateDoc(doc(financeur(), 'aap/du-financeur'), { deadline: '2026-12-31', validation: A_VALIDER }),
    );
    await assertFails(updateDoc(doc(financeur(), 'aap/du-financeur'), { createdAt: 'x', validation: A_VALIDER }));
    await assertSucceeds(
      updateDoc(doc(financeur(), 'aap/du-financeur'), { deadline: new Date(2027, 0, 15), validation: A_VALIDER }),
    );
    await assertSucceeds(updateDoc(doc(financeur(), 'aap/du-financeur'), { deadline: null, validation: A_VALIDER }));
  });

  // Second tour (relecture du lot « règles et dates », problème 3) : les autres dates d'un appel restaient libres ; un
  // texte en date de publication faisait échouer la fiche ouverte par l'administrateur depuis « Voir »
  it('aap : dates de publication, d’ouverture et de fin nulles ou de type date, à la création et en modification', async () => {
    for (const champ of ['publishedAt', 'startDate', 'endDate', 'publicationDate']) {
      await assertFails(setDoc(doc(financeur(), `aap/texte-${champ}`), { ...appel, [champ]: 'x' }));
      await assertFails(updateDoc(doc(financeur(), 'aap/du-financeur'), { [champ]: 'x', validation: A_VALIDER }));
      await assertSucceeds(setDoc(doc(financeur(), `aap/date-${champ}`), { ...appel, [champ]: new Date(2026, 11, 1) }));
      await assertSucceeds(updateDoc(doc(financeur(), 'aap/du-financeur'), { [champ]: null, validation: A_VALIDER }));
    }
  });

  it('journal : la date de la ligne est celle du serveur', async () => {
    const ligne = { userId: 'porteur1', role: 'porteur', action: 'fiche', cible: 'publie', libelle: 'Publié' };
    await assertFails(setDoc(doc(porteur(), 'journal/texte'), { ...ligne, le: 'x' }));
    await assertFails(setDoc(doc(porteur(), 'journal/poste'), { ...ligne, le: new Date(2020, 0, 1) }));
    await assertFails(setDoc(doc(porteur(), 'journal/sans'), ligne));
    await assertSucceeds(setDoc(doc(porteur(), 'journal/serveur'), { ...ligne, le: serverTimestamp() }));
  });

  it('retours : la date du retour est celle du serveur', async () => {
    const retour = {
      userId: 'porteur1',
      role: 'porteur',
      email: 'p@test.local',
      type: 'anomalie',
      page: '/aap/x',
      message: 'La date de clôture manque sur cette fiche',
    };
    await assertFails(setDoc(doc(porteur(), 'retours/texte'), { ...retour, le: 'x' }));
    await assertFails(setDoc(doc(porteur(), 'retours/poste'), { ...retour, le: new Date(2020, 0, 1) }));
    await assertFails(setDoc(doc(porteur(), 'retours/sans'), retour));
    await assertSucceeds(setDoc(doc(porteur(), 'retours/serveur'), { ...retour, le: serverTimestamp() }));
  });
});

// Relecture critique finale du 2026-12-01 (sécurité, constat 2) : le candidat écrivait lui-même prequalificationScore,
// completenessScore (réservés aux fonctions serveur, non déployées) et une date d'envoi de son choix ; le financeur
// voyait « Score de préqualification 100/100 », et un texte en date d'envoi faisait échouer ses pages
describe('candidatures : scores réservés au serveur et date d’envoi du serveur (relecture du 2026-12-01, constat 2)', () => {
  const envoyee = { porteurId: 'porteur1', financeurId: 'f1', aapId: 'ouvert-f1', status: 'submitted' };

  it('à la création : ni score de préqualification ni complétude, date d’envoi du serveur', async () => {
    const maintenant = serverTimestamp();
    await assertFails(
      setDoc(doc(porteur(), 'applications/score'), { ...envoyee, submittedAt: maintenant, prequalificationScore: 100 }),
    );
    await assertFails(
      setDoc(doc(porteur(), 'applications/complet'), { ...envoyee, submittedAt: maintenant, completenessScore: 100 }),
    );
    await assertFails(
      setDoc(doc(porteur(), 'applications/antidatee'), { ...envoyee, submittedAt: new Date(2020, 0, 1) }),
    );
    await assertFails(setDoc(doc(porteur(), 'applications/texte'), { ...envoyee, submittedAt: 'x' }));
    await assertFails(setDoc(doc(porteur(), 'applications/sans-date'), envoyee));
    // Un brouillon n'a pas encore de date d'envoi
    await assertFails(
      setDoc(doc(porteur(), 'applications/brouillon-date'), { ...envoyee, status: 'draft', submittedAt: maintenant }),
    );
    await assertSucceeds(setDoc(doc(porteur(), 'applications/ok'), { ...envoyee, submittedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(porteur(), 'applications/brouillon-ok'), { ...envoyee, status: 'draft' }));
  });

  it('à l’envoi d’un brouillon : ni score, date d’envoi du serveur ; en brouillon, pas de date d’envoi', async () => {
    await assertFails(updateDoc(doc(porteur(), 'applications/c1'), { prequalificationScore: 100 }));
    await assertFails(updateDoc(doc(porteur(), 'applications/c1'), { completenessScore: 100 }));
    await assertFails(updateDoc(doc(porteur(), 'applications/c1'), { submittedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(porteur(), 'applications/c1'), { status: 'submitted' }));
    await assertFails(
      updateDoc(doc(porteur(), 'applications/c1'), { status: 'submitted', submittedAt: new Date(2020, 0, 1) }),
    );
    await assertFails(
      updateDoc(doc(porteur(), 'applications/c1'), {
        status: 'submitted',
        submittedAt: serverTimestamp(),
        prequalificationScore: 100,
      }),
    );
    await assertSucceeds(
      updateDoc(doc(porteur(), 'applications/c1'), { status: 'submitted', submittedAt: serverTimestamp() }),
    );
  });

  // Second tour (relecture du lot « règles et dates », problème 2) : la fonction serveur écrit aussi conformityFlags et
  // suggestions, et le type déclare conformityScore et qualityScore ; le candidat se donnait « Dossier vérifié
  // conforme » dans les points d'attention lus par le financeur
  it('ni points d’attention, ni suggestions, ni scores de conformité ou de qualité écrits par le candidat', async () => {
    const champs = [
      { conformityFlags: ['Dossier vérifié conforme'] },
      { suggestions: ['Aucune'] },
      { conformityScore: 100 },
      { qualityScore: 100 },
    ];
    for (const champ of champs) {
      await assertFails(
        setDoc(doc(porteur(), `applications/serveur-${Object.keys(champ)[0]}`), {
          ...envoyee,
          submittedAt: serverTimestamp(),
          ...champ,
        }),
      );
      await assertFails(updateDoc(doc(porteur(), 'applications/c1'), champ));
    }
  });
});

// Relecture critique finale du 2026-12-01 (sécurité, constat 9) : cguAccepteLe était un champ libre du propriétaire ; le
// compte l'effaçait (null) ou y écrivait la date de son choix, et la valeur venait de l'horloge du poste. Seule trace
// de l'acceptation des conditions générales, elle n'avait aucune valeur probante.
describe('acceptation des CGU : une fois, à la date du serveur (relecture du 2026-12-01, constat 9)', () => {
  it('ni date du poste, ni texte, ni null ; la date du serveur une fois, puis plus de réécriture', async () => {
    await assertFails(updateDoc(doc(porteur(), 'users/porteur1'), { cguAccepteLe: new Date(2020, 0, 1) }));
    await assertFails(updateDoc(doc(porteur(), 'users/porteur1'), { cguAccepteLe: 'x' }));
    await assertFails(updateDoc(doc(porteur(), 'users/porteur1'), { cguAccepteLe: null }));
    await assertSucceeds(
      updateDoc(doc(porteur(), 'users/porteur1'), { profileComplete: true, cguAccepteLe: serverTimestamp() }),
    );
    await assertFails(updateDoc(doc(porteur(), 'users/porteur1'), { cguAccepteLe: null }));
    await assertFails(updateDoc(doc(porteur(), 'users/porteur1'), { cguAccepteLe: serverTimestamp() }));
    // les autres champs de parcours restent modifiables
    await assertSucceeds(updateDoc(doc(porteur(), 'users/porteur1'), { demarrage: { recherche: true } }));
  });

  // Second tour (relecture du lot « règles et dates », problème 1) : la création du document ne contrôlait pas le champ ;
  // effacer puis recréer son document y remettait une date choisie. L'application ne l'écrit jamais à la création
  // (AuthContext), seulement à la fin du parcours d'intégration
  it('à la création du document users : aucune acceptation des CGU, ni date choisie, ni date du serveur', async () => {
    const neuf = env.authenticatedContext('cgu-neuf').firestore();
    const fin = await finDeLEssai(neuf, 'cgu-neuf');
    const compte = { userType: 'porteur', subscriptionStatus: 'trial', trialEndsAt: fin, createdAt: serverTimestamp() };
    for (const cguAccepteLe of [new Date(2020, 0, 1), 'x', null, serverTimestamp()])
      await assertFails(setDoc(doc(neuf, 'users/cgu-neuf'), { ...compte, cguAccepteLe }));
    await assertSucceeds(setDoc(doc(neuf, 'users/cgu-neuf'), compte));
  });
});

// Relecture critique finale du 2026-12-01 (sécurité, constat 6), second tour : un compte effaçait son document users,
// puis ses messages envoyés (permis dès que ce document manquait), puis recréait son document ; il gardait son compte
// après avoir retiré ses propos du fil de l'autre participant. « Supprimer mon compte » pose une marque
// comptesSupprimes/{uid} dans la même écriture que l'effacement du document users ; elle est exigée pour effacer ce
// document, ses messages envoyés et ses marques de vue, et le document users ne se recrée plus quand elle existe.
describe('marque de suppression du compte (relecture du 2026-12-01, sécurité, constat 6)', () => {
  const MARQUE = 'comptesSupprimes/porteur1';
  const semer = () =>
    env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'messages/envoye'), {
        conversationId: 'c2',
        senderId: 'porteur1',
        receiverId: 'f1',
        content: 'Mon budget',
        read: false,
      });
      await setDoc(doc(db, 'aap/publie/vues/porteur1'), { vueLe: new Date(), uid: 'porteur1' });
    });
  // Écriture de suppressionService : la marque et l'effacement du document users, ensemble
  const supprimerLeCompte = (db: Base, marque: Record<string, unknown> = { le: serverTimestamp() }) => {
    const lot = writeBatch(db);
    lot.set(doc(db, MARQUE), marque);
    lot.delete(doc(db, 'users/porteur1'));
    return lot.commit();
  };

  it('effacer son document users puis ses messages envoyés sans supprimer son compte : refusé', async () => {
    await semer();
    await assertFails(deleteDoc(doc(porteur(), 'users/porteur1')));
    // Document effacé sans marque (par l'administrateur) : le compte n'efface ni ses messages ni ses marques de vue
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'users/porteur1')));
    await assertFails(deleteDoc(doc(porteur(), 'messages/envoye')));
    await assertFails(deleteDoc(doc(porteur(), 'aap/publie/vues/porteur1')));
  });

  it('suppression du compte : marque et effacement ensemble, puis messages et vues ; plus de recréation', async () => {
    await semer();
    await assertSucceeds(supprimerLeCompte(porteur()));
    await assertSucceeds(deleteDoc(doc(porteur(), 'messages/envoye')));
    await assertSucceeds(deleteDoc(doc(porteur(), 'aap/publie/vues/porteur1')));
    await assertFails(creerCompte(porteur(), 'porteur1', { userType: 'porteur', subscriptionStatus: 'trial' }));
    // La marque se lit par son titulaire, ne se réécrit ni ne s'efface
    await assertSucceeds(getDoc(doc(porteur(), MARQUE)));
    await assertFails(getDoc(doc(porteur2(), MARQUE)));
    await assertFails(updateDoc(doc(porteur(), MARQUE), { le: serverTimestamp() }));
    await assertFails(deleteDoc(doc(porteur(), MARQUE)));
  });

  it('la marque : à son nom, date du serveur seule, avec l’effacement de son document users seulement', async () => {
    // seule, document users gardé
    await assertFails(setDoc(doc(porteur(), MARQUE), { le: serverTimestamp() }));
    await assertFails(supprimerLeCompte(porteur(), { le: new Date(2020, 0, 1) }));
    await assertFails(supprimerLeCompte(porteur(), { le: serverTimestamp(), motif: 'x' }));
    await assertFails(supprimerLeCompte(porteur2()));
    await assertSucceeds(supprimerLeCompte(porteur()));
  });
});

// Second tour, relecture du lot « application » (problème 4) : après la suppression du compte d'un financeur, ses
// candidatures reçues gardaient son identifiant ; « Écrire au financeur » ouvrait une conversation avec un compte qui
// n'existait plus. Il remplace son identifiant par « compte-supprime » sur ses candidatures reçues, rien d'autre, et
// aucune conversation ne s'ouvre plus avec ce participant
describe('suppression du compte d’un financeur : candidatures reçues (second tour, application 4)', () => {
  it('sur une candidature reçue, le financeur ne peut que remplacer son identifiant par « compte-supprime »', async () => {
    await assertFails(updateDoc(doc(financeur(), 'applications/c2'), { financeurId: 'autre' }));
    await assertFails(
      updateDoc(doc(financeur(), 'applications/c2'), { financeurId: 'compte-supprime', status: 'accepted' }),
    );
    await assertFails(updateDoc(doc(porteur2(), 'applications/c2'), { financeurId: 'compte-supprime' }));
    // Brouillon : le financeur ne le lit pas, il n'y touche pas
    await assertFails(updateDoc(doc(financeur(), 'applications/c1'), { financeurId: 'compte-supprime' }));
    // Requête de suppressionService : ses candidatures envoyées seulement
    await assertSucceeds(
      getDocs(
        query(
          collection(financeur(), 'applications'),
          where('financeurId', '==', 'f1'),
          where('status', 'in', STATUTS_ENVOYES),
        ),
      ),
    );
    await assertSucceeds(updateDoc(doc(financeur(), 'applications/c2'), { financeurId: 'compte-supprime' }));
  });

  it('pas de conversation avec un financeur supprimé', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'applications/sans-financeur-inscrit'), {
        porteurId: 'porteur1',
        financeurId: 'compte-supprime',
        status: 'submitted',
      }),
    );
    await assertFails(
      setDoc(doc(porteur(), 'conversations/sans-financeur-inscrit'), {
        participants: ['porteur1', 'compte-supprime'],
        applicationId: 'sans-financeur-inscrit',
        titre: 'Projet de test',
        appel: 'Appel de test',
        lastMessage: '',
        lastMessageAt: serverTimestamp(),
        nonLuPar: null,
      }),
    );
  });
});
