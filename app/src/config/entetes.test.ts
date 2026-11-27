// En-têtes de sécurité de l'hébergement (troisième passe du plan niveau A, point 4, 2026-11-27).
// Pourquoi lire firebase.json : ces en-têtes ne sont envoyés que par Firebase Hosting, aucun test de rendu ne les voit ;
// le fichier de configuration est la seule source qui les décrit avant une mise en ligne.
//
// firebase.json n'admet pas de commentaire ; d'où vient chaque adresse de la politique de sécurité du contenu
// (relevé du 2026-11-27 dans le code et dans la construction dist/) :
// - apis.google.com (script) : chargeur gapi de signInWithPopup (connexion Google, AuthContext.tsx) ;
// - aapi-11bc3.firebaseapp.com (cadre) : authDomain du projet, page /__/auth/iframe de la connexion ;
// - identitytoolkit et securetoken.googleapis.com : connexion et renouvellement du jeton (Firebase Auth) ;
// - firestore.googleapis.com : base ; firebasestorage.googleapis.com : pièces jointes, dossiers, logo (aussi image) ;
// - europe-west1-aapi-11bc3.cloudfunctions.net : fonctions appelables (lecture d'un PDF, paiement) ;
// - js.stripe.com, hooks.stripe.com, api.stripe.com : Stripe.js, chargé au paiement seulement (SelectPlanPage) ;
// - fonts.googleapis.com et fonts.gstatic.com : police Inter de index.html ;
// - blob: (image) : aperçu du logo choisi avant envoi (CompleteFinanceurProfile).
// Les fiches n'affichent aucune image ; les liens et téléchargements sont des navigations, hors de cette politique.
import { describe, expect, it } from 'vitest';
import config from '../../firebase.json';
import indexHtml from '../../index.html?raw';
import configFirebase from './firebase.ts?raw';

type Regle = { source?: string; regex?: string; headers: { key: string; value: string }[] };
const REGLES = config.hosting.headers as Regle[];

// Règle qui porte les en-têtes de sécurité : celle qui pose X-Frame-Options
const SECURITE = REGLES.find((regle) => regle.headers.some((entete) => entete.key === 'X-Frame-Options'));

function valeur(cle: string): string | undefined {
  return SECURITE?.headers.find((entete) => entete.key === cle)?.value;
}

// Politique découpée en directives : { 'script-src': ["'self'", 'https://apis.google.com'], ... }
function directives(politique: string): Record<string, string[]> {
  return Object.fromEntries(
    politique
      .split(';')
      .map((morceau) => morceau.trim().split(/\s+/))
      .filter((mots) => mots[0])
      .map(([nom, ...sources]) => [nom, sources]),
  );
}

describe('en-têtes de sécurité de l’hébergement', () => {
  it('pose les quatre en-têtes de protection', () => {
    expect(valeur('X-Frame-Options')).toBe('DENY');
    expect(valeur('X-Content-Type-Options')).toBe('nosniff');
    expect(valeur('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    const permissions = valeur('Permissions-Policy') ?? '';
    for (const fonction of ['camera=()', 'microphone=()', 'geolocation=()']) {
      expect(permissions).toContain(fonction);
    }
  });

  it('couvre toutes les pages, pas les adresses réservées de Firebase', () => {
    // Expression régulière, pas un motif « ** » : la page /__/auth/iframe de la connexion Google est servie par le
    // même hébergement et s'affiche dans un cadre ; X-Frame-Options DENY la bloquerait.
    const regex = SECURITE?.regex ?? '';
    // Firebase lit l'expression en RE2, qui refuse les assertions (?= et (?! ; le test la lit en JavaScript
    expect(regex).not.toMatch(/\(\?[=!<]/);
    const motif = new RegExp(regex);
    for (const chemin of ['/', '/aap/search', '/aap/abc123', '/login', '/admin/aaps', '/assets/index-x.js', '/_x']) {
      expect(motif.test(chemin), chemin).toBe(true);
    }
    for (const chemin of ['/__/auth/iframe', '/__/auth/handler', '/__/firebase/init.js']) {
      expect(motif.test(chemin), chemin).toBe(false);
    }
  });

  it('pose la politique de sécurité du contenu en mode signalement seulement', () => {
    // Mode imposé après un contrôle sur le vrai site : il bloquerait ce que la liste aurait oublié
    expect(valeur('Content-Security-Policy')).toBeUndefined();
    const politique = valeur('Content-Security-Policy-Report-Only') ?? '';
    const d = directives(politique);
    expect(d['default-src']).toEqual(["'self'"]);
    expect(d['script-src']).toEqual(
      expect.arrayContaining(["'self'", 'https://apis.google.com', 'https://js.stripe.com']),
    );
    expect(d['script-src']).not.toContain("'unsafe-inline'");
    expect(d['script-src']).not.toContain("'unsafe-eval'");
    expect(d['style-src']).toContain('https://fonts.googleapis.com');
    expect(d['font-src']).toContain('https://fonts.gstatic.com');
    expect(d['img-src']).toEqual(expect.arrayContaining(["'self'", 'blob:', 'https://firebasestorage.googleapis.com']));
    expect(d['connect-src']).toEqual(
      expect.arrayContaining([
        'https://firestore.googleapis.com',
        'https://identitytoolkit.googleapis.com',
        'https://securetoken.googleapis.com',
        'https://firebasestorage.googleapis.com',
        'https://api.stripe.com',
      ]),
    );
    expect(d['frame-src']).toEqual(
      expect.arrayContaining(['https://aapi-11bc3.firebaseapp.com', 'https://js.stripe.com']),
    );
    expect(d['object-src']).toEqual(["'none'"]);
    expect(d['base-uri']).toEqual(["'self'"]);
    expect(d['frame-ancestors']).toEqual(["'none'"]);
    // Émulateurs exclus : ils ne tournent que sur le poste, derrière le serveur de Vite, sans ces en-têtes
    expect(politique).not.toMatch(/localhost|127\.0\.0\.1/);
  });

  it('autorise ce que index.html et la configuration Firebase chargent', () => {
    const d = directives(valeur('Content-Security-Policy-Report-Only') ?? '');
    // Feuilles de style et scripts externes de index.html (les liens « preconnect » ne chargent rien)
    for (const balise of indexHtml.match(/<(link|script)\b[^>]*>/g) ?? []) {
      const adresse = balise.match(/(?:href|src)="(https:\/\/[^"]+)"/)?.[1];
      if (!adresse) continue;
      const origine = new URL(adresse).origin;
      if (balise.startsWith('<script')) expect(d['script-src']).toContain(origine);
      else if (/rel="stylesheet"/.test(balise)) expect(d['style-src']).toContain(origine);
    }
    // Région des fonctions serveur déclarée dans firebase.ts
    const region = configFirebase.match(/getFunctions\(app, '([a-z0-9-]+)'\)/)?.[1];
    expect(region).toBeTruthy();
    expect(d['connect-src']).toContain(`https://${region}-aapi-11bc3.cloudfunctions.net`);
  });
});
