// Suppression du compte en libre-service (changement suppression-compte, question 25, 2026-11-19 ; RGPD article 17).
// Fonctions pures, testables sans Firebase.

// Identifiant mis à la place du candidat sur une candidature gardée par un financeur inscrit
export const ANONYME = 'compte-supprime';

interface CandidatureResumee {
  id: string;
  financeurId: string;
  status: string;
}

// Candidatures aux appels importés et brouillons : supprimées ; envoyées à un financeur inscrit : gardées sans identifiant
export function planDeSuppression(candidatures: CandidatureResumee[]): { supprimer: string[]; anonymiser: string[] } {
  const supprimer = candidatures.filter((c) => c.financeurId === 'scraped' || c.status === 'draft').map((c) => c.id);
  return { supprimer, anonymiser: candidatures.map((c) => c.id).filter((id) => !supprimer.includes(id)) };
}

// Firebase n'efface un compte qu'après une connexion récente : cinq minutes au plus
export function connexionRecente(derniereConnexion: string | undefined, maintenant: Date): boolean {
  if (!derniereConnexion) return false;
  const ecart = maintenant.getTime() - new Date(derniereConnexion).getTime();
  return ecart >= 0 && ecart <= 5 * 60 * 1000;
}

// Connexion récente jugée sur deux heures du serveur Firebase (corrections-relecture 3.5, 2026-11-20) : l'heure de la
// connexion (authTime) et l'heure d'émission d'un jeton tout juste renouvelé (issuedAtTime). L'horloge du poste, qui
// pouvait avancer ou retarder de quelques minutes, n'intervient plus. Le contrôle reste préalable : le compte de
// connexion est effacé en dernier, et un refus de Firebase à cette étape laisserait un compte sans données.
// Marge (point 9 de la note du 2026-11-29) : temps réservé aux effacements qui précèdent celui du compte de connexion ;
// la connexion doit rester récente jusqu'à cette dernière étape, pas seulement au moment du contrôle.
// Temps réservé aux effacements des données avant celui du compte de connexion (une minute, large : quelques secondes
// suffisent d'ordinaire). La même marge sert au contrôle de la page, avant la fenêtre de confirmation, et à celui du
// service, après (relecture du 2026-11-29, constat 6 : sans marge côté page, la fenêtre s'ouvrait entre la 4e et la 5e
// minute puis le service refusait). La suppression doit donc être confirmée dans les quatre minutes qui suivent la
// connexion.
export const MARGE_EFFACEMENTS_MS = 60 * 1000;

export function connexionRecenteSelonServeur(jeton: { authTime: string; issuedAtTime: string }, margeMs = 0): boolean {
  return connexionRecente(jeton.authTime, new Date(new Date(jeton.issuedAtTime).getTime() + margeMs));
}
