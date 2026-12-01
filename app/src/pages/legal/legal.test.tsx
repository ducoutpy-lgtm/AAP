// Tests de rendu des pages légales (changement degel-application-complete 5.1) : texte présent, aucune mention
// « en cours de développement », champs à valider signalés. Rendu dans jsdom avec un routeur en mémoire.
import { describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MentionsLegalesPage from './MentionsLegalesPage';
import CguPage from './CguPage';
import ConfidentialitePage from './ConfidentialitePage';
import { EDITEUR } from './editeur';

const rendre = (page: React.ReactElement) => render(<MemoryRouter>{page}</MemoryRouter>);
// Paragraphe d'un traitement, trouvé par son titre en gras (le même nom revient dans les durées de conservation)
const titre = (nom: RegExp) => screen.getByText(nom, { selector: 'strong' }).parentElement!;

describe('pages légales', () => {
  it('les mentions légales nomment l’éditeur, le directeur de la publication et l’hébergeur', () => {
    rendre(<MentionsLegalesPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Mentions légales' })).toBeInTheDocument();
    expect(screen.getAllByText(/ARCADIA SASU/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Directeur de la publication/)).toHaveTextContent(EDITEUR.directeurPublication);
    expect(screen.getByText(/Firebase Hosting/)).toBeInTheDocument();
    expect(screen.getByText(/102 024 460/)).toBeInTheDocument();
    expect(screen.queryByText(/en cours de développement/)).toBeNull();
  });

  it('les CGU décrivent la période d’essai et le rôle de l’annonce officielle', () => {
    rendre(<CguPage />);
    expect(screen.getByRole('heading', { level: 1, name: "Conditions générales d'utilisation" })).toBeInTheDocument();
    expect(screen.getByText(/quatorze jours/)).toBeInTheDocument();
    expect(screen.getByText(/Seule l'annonce officielle fait foi/)).toBeInTheDocument();
  });

  it('la politique de confidentialité nomme le délégué à la protection des données et la CNIL', () => {
    rendre(<ConfidentialitePage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Politique de confidentialité' })).toBeInTheDocument();
    expect(screen.getAllByText(new RegExp(EDITEUR.dpo)).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/CNIL/).length).toBeGreaterThan(0);
    // Décisions de Monsieur DUCOUT du 2026-11-13 appliquées : plus rien en suspens, emplacement vérifié écrit en clair
    expect(screen.queryAllByText(/À VALIDER/)).toHaveLength(0);
    expect(screen.getAllByText(/comptes de connexion .* États-Unis/).length).toBeGreaterThan(0);
  });

  // Changement diagnostic-public (tâche 6.4, 2026-11-27) : deux traitements nouveaux, le compteur anonyme des
  // diagnostics de l'accueil et la marque d'origine du profil d'un compte créé après un diagnostic
  it('la politique de confidentialité décrit le compteur anonyme des diagnostics et la marque d’origine', () => {
    // Les rendus des tests précédents restent dans le document (pas de nettoyage automatique, globals: false)
    cleanup();
    rendre(<ConfidentialitePage />);
    expect(screen.getByText(/Diagnostic de l'accueil et compteur des diagnostics/).parentElement).toHaveTextContent(
      /code postal .* n'est pas enregistré.*ni code postal, ni identifiant de compte, ni adresse IP/,
    );
    // Constat C3 (relecture du 2026-11-27) : la ligne n'est pas anonyme au sens du RGPD (rapprochable d'un profil créé
    // juste après, mêmes réponses et dates proches) ; la date gardée dans le profil est celle de son enregistrement
    expect(screen.queryByText(/compteur anonyme/i)).toBeNull();
    expect(screen.getByText(/Diagnostic de l'accueil et compteur des diagnostics/).parentElement).toHaveTextContent(
      /pourrait être rapprochée.*l'éditeur ne fait pas ce rapprochement/,
    );
    expect(screen.getByText(/Origine du compte/).parentElement).toHaveTextContent(
      /après un diagnostic.*date d'enregistrement du profil/,
    );
    expect(screen.getByText(/Origine du compte/).parentElement).not.toHaveTextContent(/date du diagnostic/);
    // Correction C2 : trace de l'essai gardée après la suppression du compte (question 55, « La garder », 2026-11-28 :
    // « Elle ne contient ni nom ni adresse ... La page Confidentialité le dira »)
    expect(screen.getByText(/Abonnement et paiement/).parentElement).toHaveTextContent(
      /date de début de l'essai.*sans nom ni adresse.*après la suppression du compte/,
    );
    // Réponses gardées dans la mémoire de session de l'onglet pour l'inscription, effacées ensuite
    expect(screen.getByText(/mémoire de session/)).toHaveTextContent(/fermeture de l'onglet/);
  });

  // Relecture du 2026-11-27 : la section des témoins se contredisait (« n'utilise que les témoins ... de
  // l'authentification », « aucun témoin ... de mesure d'audience ») alors que la mémoire de session sert aussi à ne
  // compter qu'une fois un diagnostic ; aucune durée n'était donnée pour le compteur ; la date de mise à jour, commune
  // aux trois pages, n'avait pas suivi les changements de cette page
  it('confidentialité : témoins sans contradiction, durée du compteur, date de mise à jour de la page', () => {
    cleanup();
    rendre(<ConfidentialitePage />);
    const temoins = screen.getByRole('heading', { name: 'Témoins de connexion' }).parentElement!;
    expect(temoins).not.toHaveTextContent(/n'utilise que les témoins strictement nécessaires/);
    expect(temoins).not.toHaveTextContent(/ni de mesure d'audience n'est déposé/);
    expect(temoins).toHaveTextContent(/ne compter qu'une fois.*mesure de l'usage du diagnostic/);
    const durees = screen.getByRole('heading', { name: 'Durées de conservation' }).parentElement!;
    // Question 56 (« Un script, lancé par la veille », 2026-11-28, changement purge-compteur-diagnostics) : suppression
    // automatique chaque lundi, plus de geste à la main
    expect(durees).toHaveTextContent(/Compteur des diagnostics : un an.*supprimées automatiquement chaque lundi/);
    expect(durees).not.toHaveTextContent(/à la main/);
    expect(screen.getByText(/Dernière mise à jour/)).toHaveTextContent('Dernière mise à jour : 1er décembre 2026.');
    // Les deux autres pages gardent leur date
    cleanup();
    rendre(<CguPage />);
    expect(screen.getByText(/Dernière mise à jour/)).toHaveTextContent(
      `Dernière mise à jour : ${EDITEUR.dateMiseAJour}.`,
    );
  });

  // Point 12 de la note du 2026-11-29, choix D13 : le courriel du lundi, coché par défaut, était dit « sur
  // consentement » ; il repose sur l'intérêt légitime (alerte d'un service demandé, désactivable dans Mon profil)
  it('confidentialité : courriel du lundi sur intérêt légitime, désactivable dans Mon profil', () => {
    cleanup();
    rendre(<ConfidentialitePage />);
    const donnees = screen.getByRole('heading', { name: 'Données traitées et finalités' }).parentElement!;
    expect(donnees).not.toHaveTextContent(/consentement/);
    expect(titre(/^Courriel du lundi\./)).toHaveTextContent(
      /Base légale : intérêt légitime.*service demandé.*désactivable à tout moment.*Mon profil.*Recevoir le courriel du lundi/,
    );
    // Envoi par la boîte d'ARCADIA (scraping/courriel.py, Zoho Mail) : destinataire des adresses, nommé
    const destinataires = screen.getByRole('heading', { name: 'Destinataires et sous-traitants' }).parentElement!;
    expect(destinataires).toHaveTextContent(/Zoho Mail/);
  });

  // Point 12 de la note du 2026-11-29 : traitements réels absents de la page (marques de vue, recherches enregistrées,
  // retours de test, formulaire de contact, registre des suspensions) et durées manquantes pour eux, pour la trace
  // d'essai et pour les conversations
  it('confidentialité : traitements réels et leurs durées de conservation', () => {
    cleanup();
    rendre(<ConfidentialitePage />);
    expect(titre(/^Marques de vue\./)).toHaveTextContent(
      /identifiant technique du compte.*date.*une seule vue par compte et par appel/,
    );
    expect(titre(/^Recherches enregistrées, favoris et notifications\./)).toHaveTextContent(
      /Base légale : exécution du contrat/,
    );
    expect(titre(/^Retours de test et formulaire de contact\./)).toHaveTextContent(
      /adresse e-mail.*lus par l'éditeur seul/,
    );
    expect(titre(/^Registre des suspensions\./)).toHaveTextContent(
      /adresse e-mail.*statut d'abonnement.*intérêt légitime/,
    );
    expect(titre(/^Messagerie\./)).toHaveTextContent(
      /Conversations liées à une candidature.*aperçu du dernier message/,
    );
    const durees = screen.getByRole('heading', { name: 'Durées de conservation' }).parentElement!;
    expect(durees).toHaveTextContent(/aperçu du dernier message de ses conversations est vidé/);
    // Relecture finale du 2026-12-01 (donnees-rgpd 5) : la conversation garde l'identifiant du compte supprimé
    expect(durees).toHaveTextContent(/conversation garde l'identifiant technique du compte supprimé/);
    expect(durees).toHaveTextContent(/Marques de vue : effacées avec le compte/);
    expect(durees).toHaveTextContent(/Recherches enregistrées, favoris et notifications : .*effacés avec le compte/);
    expect(durees).toHaveTextContent(/Trace de début d'essai : conservée après la suppression du compte/);
    expect(durees).toHaveTextContent(/Registre des suspensions : jusqu'à la levée de la suspension/);
    expect(durees).toHaveTextContent(/Retours de test et messages du formulaire de contact : .*sur demande/);
  });

  // Relecture finale du 2026-12-01 (securite 3, donnees-rgpd 1) : la page ne disait pas ce que deviennent les appels
  // d'un financeur qui supprime son compte
  it('confidentialité : sort des appels d’un financeur qui supprime son compte', () => {
    cleanup();
    rendre(<ConfidentialitePage />);
    const droits = screen.getByRole('heading', { name: 'Vos droits' }).parentElement!;
    expect(droits).toHaveTextContent(
      /financeur.*appels publiés sont clôturés.*brouillons et ses appels en attente de validation sont supprimés/,
    );
  });

  // Relecture finale du 2026-12-01 (donnees-rgpd 9) : historique local des fiches consultées non déclaré, téléphone du
  // contact absent de l'inventaire, coordonnées d'un appel saisi par un financeur dites réservées aux porteurs alors
  // qu'elles sont publiques, destinataire Anthropic (extraction par l'API) non cité
  it('confidentialité : fiches consultées, téléphone, coordonnées publiques des appels, Anthropic', () => {
    cleanup();
    rendre(<ConfidentialitePage />);
    expect(titre(/^Comptes et profils\./)).toHaveTextContent(/téléphone/);
    expect(titre(/^Appels saisis par un financeur\./)).toHaveTextContent(
      /adresse e-mail et téléphone de contact.*lisibles par tous, sans compte/,
    );
    expect(titre(/^Fiches d'appels à projets\./)).toHaveTextContent(/Anthropic.*États-Unis/);
    const destinataires = screen.getByRole('heading', { name: 'Destinataires et sous-traitants' }).parentElement!;
    expect(destinataires).not.toHaveTextContent(/aux porteurs pour les appels publiés/);
    expect(destinataires).toHaveTextContent(/à tous, sans compte, pour les appels publiés/);
    expect(destinataires).toHaveTextContent(/Anthropic/);
    const temoins = screen.getByRole('heading', { name: 'Témoins de connexion' }).parentElement!;
    expect(temoins).toHaveTextContent(
      /mémoire locale du navigateur.*vingt dernières fiches consultées.*après la fermeture du navigateur et la déconnexion.*suppression du compte/,
    );
  });

  it('les conditions générales et les mentions légales ne laissent plus rien en suspens', () => {
    rendre(<CguPage />);
    expect(screen.queryAllByText(/À VALIDER/)).toHaveLength(0);
    expect(screen.getAllByText(/tarifs affichés sont provisoires/).length).toBeGreaterThan(0);
    rendre(<MentionsLegalesPage />);
    expect(screen.queryAllByText(/À VALIDER/)).toHaveLength(0);
  });
});
