// Tests des règles du stockage de fichiers (changement regles-stockage-durcies, 2026-11-16), joués sur les émulateurs
// Firestore et Storage (la lecture des documents d'appel consulte l'abonnement dans Firestore) :
//   npm run test:rules
// Les fichiers de test sont exécutés l'un après l'autre (--no-file-parallelism) : ils partagent les émulateurs.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, setDoc, Timestamp } from 'firebase/firestore';
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage';

const lire = (fichier: string) => readFileSync(fileURLToPath(new URL(`../../${fichier}`, import.meta.url)), 'utf8');
let env: RulesTestEnvironment;
const contenu = new Uint8Array([37, 80, 68, 70]); // « %PDF »

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-aap',
    firestore: { rules: lire('firestore.rules'), host: '127.0.0.1', port: 8080 },
    storage: { rules: lire('storage.rules'), host: '127.0.0.1', port: 9199 },
  });
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.clearStorage();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/admin1'), { userType: 'admin', subscriptionStatus: 'active' });
    await setDoc(doc(db, 'users/porteur1'), { userType: 'porteur', subscriptionStatus: 'trial' });
    await setDoc(doc(db, 'users/porteur2'), { userType: 'porteur', subscriptionStatus: 'trial' });
    await setDoc(doc(db, 'users/expire'), { userType: 'porteur', subscriptionStatus: 'expired' });
    const st = ctx.storage();
    await uploadBytes(ref(st, 'uploads/applications/porteur1/statuts.pdf'), contenu);
    await uploadBytes(ref(st, 'uploads/aap-documents/appel1/cahier.pdf'), contenu);
    await uploadBytes(ref(st, 'uploads/application-documents/c1/budget.pdf'), contenu);
  });
});

const stockage = (uid?: string) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).storage();

describe('pièces de candidature : leur seul auteur', () => {
  it('porteur1 lit, écrit et supprime ses pièces ; porteur2 ne fait rien de cela', async () => {
    await assertFails(getBytes(ref(stockage('porteur2'), 'uploads/applications/porteur1/statuts.pdf')));
    await assertFails(uploadBytes(ref(stockage('porteur2'), 'uploads/applications/porteur1/autre.pdf'), contenu));
    await assertFails(deleteObject(ref(stockage('porteur2'), 'uploads/applications/porteur1/statuts.pdf')));
    await assertSucceeds(getBytes(ref(stockage('porteur1'), 'uploads/applications/porteur1/statuts.pdf')));
    await assertSucceeds(uploadBytes(ref(stockage('porteur1'), 'uploads/applications/porteur1/budget.pdf'), contenu));
    await assertSucceeds(deleteObject(ref(stockage('porteur1'), 'uploads/applications/porteur1/statuts.pdf')));
  });
});

describe('documents d’appel : lecture seule depuis l’application', () => {
  it('un porteur en essai lit ; un visiteur et un compte expiré ne lisent pas', async () => {
    await assertSucceeds(getBytes(ref(stockage('porteur1'), 'uploads/aap-documents/appel1/cahier.pdf')));
    await assertFails(getBytes(ref(stockage(), 'uploads/aap-documents/appel1/cahier.pdf')));
    await assertFails(getBytes(ref(stockage('expire'), 'uploads/aap-documents/appel1/cahier.pdf')));
  });

  it('personne n’écrit ni ne supprime, même l’administrateur', async () => {
    await assertFails(deleteObject(ref(stockage('porteur1'), 'uploads/aap-documents/appel1/cahier.pdf')));
    await assertFails(uploadBytes(ref(stockage('porteur1'), 'uploads/aap-documents/appel1/faux.pdf'), contenu));
    await assertFails(deleteObject(ref(stockage('admin1'), 'uploads/aap-documents/appel1/cahier.pdf')));
    await assertFails(uploadBytes(ref(stockage('admin1'), 'uploads/aap-documents/appel1/faux.pdf'), contenu));
  });
});

describe('chemins inutilisés fermés', () => {
  it('uploads/application-documents : ni lecture ni suppression', async () => {
    await assertFails(getBytes(ref(stockage('porteur1'), 'uploads/application-documents/c1/budget.pdf')));
    await assertFails(deleteObject(ref(stockage('porteur1'), 'uploads/application-documents/c1/budget.pdf')));
  });
});

// Point 16 de la liste de lundi (constat 9 de l'axe sécurité, note du 2026-11-29), joué le 2026-11-30 : le stockage
// ignorait la fin de l'essai et acceptait tout fichier, de toute taille (hébergement libre sur les logos publics)
describe('fin de l’essai, taille et type des fichiers déposés', () => {
  const VINGT_MO = 20 * 1024 * 1024;
  const passe = Timestamp.fromDate(new Date(2026, 0, 1));

  it('un essai dont la date de fin est passée ne lit plus les documents d’appel', async () => {
    await env.withSecurityRulesDisabled(async (ctx) =>
      setDoc(doc(ctx.firestore(), 'users/essai-fini'), {
        userType: 'porteur',
        subscriptionStatus: 'trial',
        trialEndsAt: passe,
      }),
    );
    await assertFails(getBytes(ref(stockage('essai-fini'), 'uploads/aap-documents/appel1/cahier.pdf')));
  });

  it('pièces de candidature : compte actif, 20 Mo au plus, formats du formulaire', async () => {
    await assertFails(uploadBytes(ref(stockage('expire'), 'uploads/applications/expire/statuts.pdf'), contenu));
    await assertFails(
      uploadBytes(ref(stockage('porteur1'), 'uploads/applications/porteur1/gros.pdf'), new Uint8Array(VINGT_MO + 1)),
    );
    await assertFails(uploadBytes(ref(stockage('porteur1'), 'uploads/applications/porteur1/page.html'), contenu));
    await assertSucceeds(
      uploadBytes(ref(stockage('porteur1'), 'uploads/applications/porteur1/1_Budget.XLSX'), contenu),
    );
  });

  it('logos et avatars publics : images de 2 Mo au plus', async () => {
    const image = { contentType: 'image/png' };
    await assertFails(
      uploadBytes(ref(stockage('f1'), 'uploads/logos/financeurs/f1/logo.html'), contenu, { contentType: 'text/html' }),
    );
    await assertFails(
      uploadBytes(
        ref(stockage('f1'), 'uploads/logos/financeurs/f1/logo.png'),
        new Uint8Array(2 * 1024 * 1024 + 1),
        image,
      ),
    );
    await assertFails(
      uploadBytes(ref(stockage('p1'), 'uploads/profiles/avatars/p1/a.svg'), contenu, {
        contentType: 'application/pdf',
      }),
    );
    await assertSucceeds(uploadBytes(ref(stockage('f1'), 'uploads/logos/financeurs/f1/logo.png'), contenu, image));
    await assertSucceeds(uploadBytes(ref(stockage('p1'), 'uploads/profiles/avatars/p1/a.png'), contenu, image));
  });

  // Relecture adverse du 2026-11-30 : l'extension seule laissait déposer une page HTML nommée « .pdf », et le motif
  // image/.* acceptait le SVG (contenu actif) sur un logo lisible de tous
  it('type annoncé borné : bureautique pour les pièces, images matricielles pour les logos', async () => {
    const piece = (nom: string) => ref(stockage('porteur1'), `uploads/applications/porteur1/${nom}`);
    await assertFails(uploadBytes(piece('1_page.pdf'), contenu, { contentType: 'text/html' }));
    await assertFails(
      uploadBytes(ref(stockage('f1'), 'uploads/logos/financeurs/f1/logo.svg'), contenu, {
        contentType: 'image/svg+xml',
      }),
    );
    // Type vide côté navigateur : le kit envoie application/octet-stream, accepté
    await assertSucceeds(uploadBytes(piece('2_notes.odt'), contenu));
    await assertSucceeds(
      uploadBytes(piece('3_notes.odt'), contenu, { contentType: 'application/vnd.oasis.opendocument.text' }),
    );
    await assertSucceeds(
      uploadBytes(ref(stockage('f1'), 'uploads/logos/financeurs/f1/logo.jpg'), contenu, { contentType: 'image/jpeg' }),
    );
  });
});
