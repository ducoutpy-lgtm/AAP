// Messages d'erreur compréhensibles (plan niveau A, lot 3.1, 2026-11-24) : les écrans montraient tel quel le texte
// anglais de Firebase (« Firebase: Error (auth/invalid-credential). »).
import { describe, expect, it } from 'vitest';
import { messageErreur, refusDesRegles } from './erreurs';

const firebase = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });

describe('messageErreur', () => {
  it('traduit les codes Firebase courants', () => {
    expect(messageErreur(firebase('auth/invalid-credential'), 'x')).toBe('Adresse ou mot de passe incorrect.');
    expect(messageErreur(firebase('auth/email-already-in-use'), 'x')).toBe('Un compte existe déjà avec cette adresse.');
    expect(messageErreur(firebase('auth/popup-closed-by-user'), 'x')).toMatch(/fermée/);
    expect(messageErreur(firebase('permission-denied'), 'x')).toMatch(/droits/);
    expect(messageErreur(firebase('unavailable'), 'x')).toMatch(/connexion/i);
    // Inscription refusée par le registre des suspensions (question 51, 2026-11-26), code posé par AuthContext
    expect(messageErreur(firebase('compte-suspendu'), 'x')).toMatch(/suspendu/);
    // Point 9 de la troisième passe (2026-11-27) : le message annonce la limite de l'inscription (8), pas celle de Firebase (6)
    expect(messageErreur(firebase('auth/weak-password'), 'x')).toBe(
      'Mot de passe trop faible : 8 caractères au moins.',
    );
  });

  it('garde un message français écrit par l’application, remplace un message technique par le message prévu', () => {
    expect(messageErreur(new Error('Non authentifié'), 'Erreur')).toBe('Non authentifié');
    expect(messageErreur(firebase('auth/code-inconnu'), 'Échec de la connexion')).toBe('Échec de la connexion');
    expect(messageErreur(new Error('Firebase: Error (internal).'), 'Échec')).toBe('Échec');
    expect(messageErreur('texte', 'Échec')).toBe('Échec');
    expect(messageErreur(new Error(''), 'Échec')).toBe('Échec');
  });
});

// Relecture du 2026-11-29, constats 1, 3 et 4 : une lecture refusée par les règles (document d'un autre compte, non
// publié ou supprimé) n'est pas une panne de connexion
describe('refusDesRegles', () => {
  it('vrai pour le seul code permission-denied', () => {
    expect(refusDesRegles(firebase('permission-denied'))).toBe(true);
    expect(refusDesRegles(firebase('unavailable'))).toBe(false);
    expect(refusDesRegles(firebase('resource-exhausted'))).toBe(false);
    expect(refusDesRegles(new Error('permission-denied'))).toBe(false);
    expect(refusDesRegles(null)).toBe(false);
    expect(refusDesRegles(undefined)).toBe(false);
  });
});
