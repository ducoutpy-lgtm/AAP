// Titre de l'onglet par adresse (point 13 de la note du 2026-11-29) : le gabarit l'écrit à chaque changement de page,
// pour qu'un lecteur d'écran annonce la page atteinte. Pourquoi une table à part, comme menus.ts : une seule liste à
// compléter quand une route est ajoutée à App.tsx (un test le vérifie), testable sans React.
const SITE = 'AAP Santé';

// Motif de la route (comme dans App.tsx, « :nom » vaut un segment quelconque) -> titre
const TITRES: [string, string][] = [
  ['/fonctionnalites', 'Fonctionnalités'],
  ['/tarifs', 'Tarifs'],
  ['/financeurs', 'Financeurs'],
  ['/carte', 'Carte des appels'],
  ['/faq', 'Questions fréquentes'],
  ['/a-propos', 'À propos'],
  ['/contact', 'Nous contacter'],
  ['/login', 'Connexion'],
  ['/signup', 'Créer un compte'],
  ['/reset-password', 'Mot de passe oublié'],
  ['/complete-profile', 'Compléter mon profil'],
  ['/abonnement/choisir', 'Choisir une formule'],
  ['/abonnement/succes', 'Abonnement activé'],
  ['/abonnement/annule', 'Paiement annulé'],
  ['/aap/search', 'Trouver des appels'],
  ['/aap/nouveau', 'Nouvel appel'],
  ['/aap/:aapId', "Fiche de l'appel"],
  ['/aap/:aapId/candidater', 'Candidater'],
  ['/aap/:aapId/edit', "Modifier l'appel"],
  ['/aap/:aapId/candidatures', "Candidatures de l'appel"],
  ['/aap/:aapId/candidature/:applicationId/evaluer', 'Évaluer une candidature'],
  ['/dashboard/porteur', 'Tableau de bord'],
  ['/mes-candidatures', 'Mes candidatures'],
  ['/candidature/:applicationId', 'Ma candidature'],
  ['/recherches-sauvegardees', 'Recherches sauvegardées'],
  ['/recommandations', 'Recommandations'],
  ['/dashboard/financeur', 'Tableau de bord'],
  ['/candidatures-recues', 'Candidatures reçues'],
  ['/mes-aap', 'Mes appels'],
  ['/statistiques', 'Statistiques'],
  ['/profil', 'Mon profil'],
  ['/calendrier', 'Calendrier'],
  ['/messages', 'Messagerie'],
  ['/notifications', 'Notifications'],
  ['/retour', 'Donner mon avis'],
  ['/admin', "Tableau de bord de l'administration"],
  ['/admin/utilisateurs', 'Utilisateurs'],
  ['/admin/aaps', 'Contrôle des appels'],
  ['/admin/statistiques', 'Statistiques globales'],
  ['/admin/testeurs', 'Testeurs'],
  ['/admin/couts-ia', 'Appels externes'],
  ['/cgu', "Conditions générales d'utilisation"],
  ['/confidentialite', 'Politique de confidentialité'],
  ['/mentions-legales', 'Mentions légales'],
];

function correspond(motif: string, chemin: string): boolean {
  const attendus = motif.split('/');
  const segments = chemin.split('/');
  return attendus.length === segments.length && attendus.every((s, i) => s.startsWith(':') || s === segments[i]);
}

export function titrePage(pathname: string): string {
  // Le routeur accepte « /faq/ » et « /FAQ » pour « /faq » : même titre
  const chemin = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (chemin === '/') return `${SITE} - Trouvez vos appels à projets`;
  // Une adresse fixe d'abord : « /aap/nouveau » n'est pas la fiche d'un appel nommé « nouveau »
  const trouve = TITRES.find(([m]) => m === chemin) ?? TITRES.find(([m]) => correspond(m, chemin));
  return `${trouve ? trouve[1] : 'Page introuvable'} - ${SITE}`;
}
