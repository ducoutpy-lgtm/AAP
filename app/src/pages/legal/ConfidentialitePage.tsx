// Politique de confidentialité (RGPD, articles 13 et 14). Rédigée le 2026-10-19 (changement
// degel-application-complete) à partir des traitements réels de l'application ; DPO : Monsieur DUCOUT ; analyse
// d'impact reportée après le MVP (CLAUDE.md). À relire par Monsieur DUCOUT.
import { LegalLayout, Section } from './LegalLayout';
import { EDITEUR } from './editeur';

export default function ConfidentialitePage() {
  return (
    // Date propre à cette page : modifiée seule les 16, 19, 27 et 29 novembre et le 1er décembre 2026, sans que la date
    // commune ait suivi
    <LegalLayout titre="Politique de confidentialité" miseAJour="1er décembre 2026">
      <Section titre="Responsable du traitement">
        <p>
          {EDITEUR.raisonSociale}, {EDITEUR.siege}, représentée par son président, est responsable des traitements
          décrits ci-dessous. Délégué à la protection des données : {EDITEUR.dpo}, joignable à {EDITEUR.contact}.
        </p>
      </Section>

      <Section titre="Données traitées et finalités">
        <p>
          <strong>Comptes et profils.</strong> Adresse e-mail, mot de passe (jamais lisible par l'éditeur, géré par
          Firebase Authentication), type de compte, nom de la structure, numéro SIRET, adresse, nom, fonction et
          téléphone du contact, domaines d'intérêt, territoire. Finalité : fournir le service, personnaliser les
          recommandations, contacter l'utilisateur. Base légale : exécution du contrat (conditions générales
          d'utilisation).
        </p>
        <p>
          <strong>Candidatures.</strong> Contenu des dossiers déposés par un porteur, pièces jointes, échanges avec le
          financeur, évaluations. Finalité : transmettre et instruire les candidatures. Base légale : exécution du
          contrat.
        </p>
        {/* Point 12 de la note du 2026-11-29 : la page omettait des traitements réels (marques de vue, recherches
            enregistrées et favoris, retours de test, formulaire de contact, registre des suspensions). Choix D13 : le
            courriel du lundi, coché par défaut à l'inscription, repose sur l'intérêt légitime et non sur le
            consentement. [À VALIDER — Monsieur DUCOUT, DPO] : base légale du courriel du lundi (choix par défaut D13) */}
        <p>
          <strong>Messagerie.</strong> Conversations liées à une candidature, entre le porteur et le financeur :
          participants, titre, aperçu du dernier message et messages échangés. Finalité : échanger sur une candidature.
          Base légale : exécution du contrat.
        </p>
        <p>
          <strong>Recherches enregistrées, favoris et notifications.</strong> Critères des recherches enregistrées et
          réglage de leur alerte, appels mis en favori, notifications du service. Finalité : retrouver ses recherches et
          ses appels, être prévenu des nouveaux appels. Base légale : exécution du contrat.
        </p>
        <p>
          <strong>Courriel du lundi.</strong> Chaque lundi, un courriel est envoyé à l'adresse du compte avec les
          nouveaux appels pour sa structure et les alertes de ses recherches enregistrées ; un compte suspendu ne le
          reçoit pas. Base légale : intérêt légitime (alerte d'un service demandé par l'utilisateur). L'envoi est
          désactivable à tout moment dans Mon profil, case « Recevoir le courriel du lundi ».
        </p>
        <p>
          <strong>Marques de vue.</strong> Quand un compte connecté ouvre la fiche d'un appel publié, une marque
          contenant l'identifiant technique du compte et la date d'ouverture est enregistrée avec la fiche, pour ne
          compter qu'une seule vue par compte et par appel. Seul le nombre de vues est affiché, au financeur de l'appel
          et à l'éditeur ; dans le service, la marque n'est lue que par le compte lui-même (export de ses données,
          suppression du compte). Finalité : mesurer la consultation des appels. Base légale : intérêt légitime.
        </p>
        <p>
          <strong>Abonnement et paiement.</strong> Statut de l'essai et de l'abonnement, historique de facturation. Le
          paiement en ligne, lorsqu'il sera ouvert, sera confié à Stripe, qui traite seul les données bancaires ;
          l'éditeur n'y a pas accès. Base légale : exécution du contrat et obligations comptables. La date de début de
          l'essai gratuit est gardée seule, sans nom ni adresse, y compris après la suppression du compte, pour qu'un
          même compte ne puisse pas recommencer un essai de 14 jours. Base légale : intérêt légitime.
        </p>
        {/* Correction C2 du 2026-11-27 (trace essais/{uid}) ; conservation après la suppression du compte décidée par
            Monsieur DUCOUT le 2026-11-28 (question 55, « La garder ») */}
        <p>
          <strong>Données de connexion.</strong> Journaux techniques de Firebase (date de connexion, identifiant
          technique, adresse IP). Finalité : sécurité du service. Base légale : intérêt légitime.
        </p>
        <p>
          <strong>Journal d'usage.</strong> Actions faites dans le service (connexion, recherche et ses filtres, fiche
          consultée, recherche sauvegardée, candidature envoyée, appel publié), avec la date et le compte. Finalité :
          suivre la phase de test, améliorer le service et assister les utilisateurs. Base légale : intérêt légitime. Ce
          journal n'est lu que par l'éditeur.
        </p>
        <p>
          <strong>Retours de test et formulaire de contact.</strong> Avis envoyé depuis la page « Donner mon avis »
          (adresse e-mail et rôle du compte, page concernée, type de retour, message) et message du formulaire de
          contact (sujet, adresse e-mail, message, compte le cas échéant). Finalité : répondre aux demandes et corriger
          le service pendant la phase de test. Base légale : intérêt légitime. Ces messages sont lus par l'éditeur seul.
        </p>
        <p>
          <strong>Registre des suspensions.</strong> Quand l'éditeur suspend un compte, il garde son identifiant
          technique, son adresse e-mail, la date de la suspension et le statut d'abonnement d'avant, rendu au
          rétablissement. Finalité : empêcher un compte suspendu de se réinscrire avec la même adresse. Base légale :
          intérêt légitime (sécurité du service et respect des conditions générales).
        </p>
        {/* Changement diagnostic-public (tâche 6.4, 2026-11-27) : compteur des diagnostics (décision D7) et marque
            d'origine du profil (décision D6). Constat C3 de la relecture du 2026-11-27 : la ligne était dite
            « anonyme », alors qu'elle peut être rapprochée d'un profil créé juste après (mêmes réponses, dates
            proches) ; la date gardée dans le profil est celle de son enregistrement, pas celle du diagnostic */}
        <p>
          <strong>Diagnostic de l'accueil et compteur des diagnostics.</strong> Le diagnostic proposé sans compte sur
          l'accueil demande le type d'établissement, le statut de la structure et le code postal ; le code postal sert
          seulement à trouver la région, dans le navigateur, et n'est pas enregistré par le diagnostic. Chaque
          diagnostic calculé ajoute une ligne à un compteur sans identifiant : type d'établissement, statut, région,
          nombre d'appels trouvés et date ; cette ligne ne contient ni code postal, ni identifiant de compte, ni adresse
          IP. Elle pourrait être rapprochée d'un profil créé juste après le diagnostic (mêmes réponses, dates proches) :
          l'éditeur ne fait pas ce rapprochement. Finalité : mesurer l'usage du diagnostic et la part des diagnostics
          sans résultat. Base légale : intérêt légitime. Ce compteur n'est lu que par l'éditeur.
        </p>
        <p>
          <strong>Origine du compte.</strong> Quand un compte est créé après un diagnostic, ses réponses (type
          d'établissement, statut, code postal et région) sont reprises dans son profil comme si elles avaient été
          saisies à l'inscription, et le profil garde la mention « créé après un diagnostic » avec la date
          d'enregistrement du profil. Finalité : mesurer la part des comptes créés après un diagnostic. Base légale :
          intérêt légitime. Cette mention est conservée et supprimée avec le profil.
        </p>
        <p>
          <strong>Fiches d'appels à projets.</strong> Les fiches sont extraites de pages publiques des financeurs. Elles
          peuvent contenir le nom et les coordonnées professionnelles d'un contact désigné par le financeur. Finalité :
          informer les porteurs de projets. Base légale : intérêt légitime (information professionnelle issue d'une
          source publique). Toute personne citée peut demander le retrait de ses coordonnées. Lorsque l'éditeur utilise
          l'interface de programmation d'Anthropic pour extraire les fiches, le texte des pages collectées, contacts
          compris, est transmis à Anthropic, aux États-Unis.
        </p>
        {/* Relecture finale du 2026-12-01 (donnees-rgpd 9) : coordonnées de contact d'un appel saisi par un financeur,
            lisibles sans compte (firestore.rules, lecture publique d'un appel publié et validé ; CreateAapPage, e-mail
            obligatoire et téléphone facultatif). [À VALIDER — Monsieur DUCOUT, DPO] : base légale retenue (exécution du
            contrat) */}
        <p>
          <strong>Appels saisis par un financeur.</strong> Contenu de l'appel, nom de l'organisme, adresse e-mail et
          téléphone de contact saisis par le financeur. Une fois l'appel validé par l'éditeur et publié, ces données,
          adresse e-mail et téléphone de contact compris, sont lisibles par tous, sans compte. Finalité : faire
          connaître l'appel et permettre aux porteurs de joindre le financeur. Base légale : exécution du contrat. Quand
          le financeur supprime son compte, ses appels publiés sont clôturés et restent consultables ; les coordonnées
          de contact sont retirées sur demande au délégué à la protection des données.
        </p>
      </Section>

      <Section titre="Destinataires et sous-traitants">
        <p>
          Les données sont accessibles au personnel habilité de l'éditeur, aux financeurs pour les candidatures qui leur
          sont adressées, et à tous, sans compte, pour les appels publiés (contenu et coordonnées de contact).
          Sous-traitants : Google Cloud EMEA Limited (Firebase : authentification, base de données, stockage des
          fichiers, fonctions serveur, hébergement du site), et, lorsque le paiement sera ouvert, Stripe Payments Europe
          Ltd. Des transferts hors de l'Union européenne peuvent avoir lieu vers les États-Unis (Google, Stripe) ; ils
          sont encadrés par les clauses contractuelles types de la Commission européenne et, le cas échéant, le cadre de
          protection des données UE-États-Unis. La base de données est stockée dans l'Union européenne (région Firebase
          eur3, Belgique et Pays-Bas). Les comptes de connexion (adresse électronique, nom, identifiant Google le cas
          échéant) sont traités par Firebase Authentication aux États-Unis ; les fichiers déposés dans le service
          (pièces de candidature, logos) sont stockés aux États-Unis (région US-CENTRAL1). Le courriel du lundi est
          envoyé par la messagerie de l'éditeur, Zoho Mail (serveur d'envoi européen), qui reçoit l'adresse du
          destinataire et le contenu du courriel. Aucune donnée n'est vendue ni cédée à des tiers à des fins
          commerciales. Lorsque l'éditeur s'en sert pour extraire les fiches d'appels à projets, Anthropic (interface de
          programmation de ses modèles, États-Unis) reçoit le texte des pages publiques collectées, qui peut contenir
          les coordonnées d'un contact. La carte des appels (page « Carte des appels ») affiche le fond de carte de
          l'Institut national de l'information géographique et forestière (IGN, Géoplateforme, serveurs en France) :
          votre navigateur le télécharge directement auprès de l'IGN, qui reçoit alors votre adresse IP, comme pour
          toute image chargée depuis un site tiers.
        </p>
        {/* Relecture finale du 2026-12-01 (donnees-rgpd 9) : extraction par l'API d'Anthropic (scraping/extractor.py,
            V4 du 2026-10-19, extractions payantes sur accord). [À VALIDER — Monsieur DUCOUT, DPO] : entité contractante,
            accord de traitement et encadrement du transfert vers les États-Unis */}
        {/* Point 12 de la note du 2026-11-29 : envoi par SMTP depuis scraping/courriel.py (smtp.zoho.eu par défaut,
            « boîte d'envoi celle d'ARCADIA (Zoho Mail) ») ; scraping/.env non lu par la session. [À VALIDER — Monsieur
            DUCOUT] : entité contractante de Zoho et accord de sous-traitance */}
      </Section>

      <Section titre="Durées de conservation">
        <p>
          Compte et profil : pendant la durée de l'abonnement, puis trois ans après la dernière connexion, sauf
          suppression demandée plus tôt. Candidatures et évaluations : cinq ans après la clôture de l'appel, au titre de
          la preuve. Messages : trois ans après le dernier échange ; ceux qu'un compte a envoyés sont effacés à sa
          suppression, et l'aperçu du dernier message de ses conversations est vidé ; la conversation garde
          l'identifiant technique du compte supprimé parmi ses participants ; quand c'est un candidat, l'application n'y
          permet plus d'envoi. Données de facturation : dix ans (obligation comptable). Journaux de connexion et journal
          d'usage : un an. Compteur des diagnostics : un an ; les lignes de plus d'un an sont supprimées automatiquement
          chaque lundi. Fiches d'appels à projets : tant que l'appel est utile aux utilisateurs ; les coordonnées d'un
          contact sont retirées sur demande.
        </p>
        {/* Point 12 de la note du 2026-11-29 : durées écrites d'après le code (services/suppressionService.ts,
            firestore.rules, pages/admin/ManageUsersPage.tsx). [À VALIDER — Monsieur DUCOUT, DPO] : durée maximale de la
            trace d'essai, des retours de test et des messages du formulaire de contact, aujourd'hui sans effacement
            automatique */}
        <p>
          Marques de vue : effacées avec le compte. Recherches enregistrées, favoris et notifications : jusqu'à leur
          suppression par l'utilisateur, au plus tard effacés avec le compte. Trace de début d'essai : conservée après
          la suppression du compte, pour qu'un même compte ne recommence pas un essai ; aucune durée maximale n'est
          encore fixée. Registre des suspensions : jusqu'à la levée de la suspension par l'éditeur, y compris après la
          suppression du compte. Retours de test et messages du formulaire de contact : ils ne sont pas effacés avec le
          compte ni automatiquement ; ils sont supprimés sur demande au délégué à la protection des données.
        </p>
      </Section>

      <Section titre="Vos droits">
        <p>
          Vous disposez d'un droit d'accès, de rectification, d'effacement, de limitation, d'opposition et de
          portabilité de vos données, ainsi que du droit de définir des directives sur leur sort après votre décès. Pour
          l'exercer, écrivez au délégué à la protection des données à {EDITEUR.contact} ; une réponse vous est apportée
          dans un délai d'un mois. Vous pouvez introduire une réclamation auprès de la Commission nationale de
          l'informatique et des libertés (CNIL, 3 place de Fontenoy, 75007 Paris, www.cnil.fr).
        </p>
        <p className="mt-2">
          Pour l'accès et la portabilité, un compte dont le profil est complété peut aussi télécharger lui-même ses
          données dans un fichier JSON, depuis Mon profil, bouton « Télécharger mes données » ; il peut aussi supprimer
          son compte depuis Mon profil (les candidatures déjà reçues par un financeur restent chez lui, sans identifiant
          du candidat ; quand un financeur supprime son compte, ses appels publiés sont clôturés et restent
          consultables, ses brouillons et ses appels en attente de validation sont supprimés, et les candidatures qu'il
          a reçues restent visibles de leurs candidats) ; à défaut, écrivez au délégué à la protection des données. Le
          fichier contient aussi les marques de vue et la trace de début d'essai du compte ; le journal d'usage, les
          retours de test et les messages du formulaire de contact, que le compte ne lit pas lui-même, sont communiqués
          sur demande au délégué.
        </p>
      </Section>

      <Section titre="Sécurité">
        <p>
          Les accès sont protégés par mot de passe et, à terme, par une authentification à plusieurs facteurs. Les
          données transitent chiffrées (HTTPS) et sont stockées chez des prestataires certifiés ISO 27001. Les règles
          d'accès à la base de données limitent chaque utilisateur à ses propres données ; elles sont testées à chaque
          modification. Toute violation de données susceptible d'engendrer un risque pour les personnes est notifiée à
          la CNIL dans les 72 heures et aux personnes concernées lorsque la loi l'exige.
        </p>
      </Section>

      {/* Relecture du 2026-11-27 : la section affirmait des témoins limités à l'authentification et aucun témoin de
          mesure, alors que la mémoire de session sert aussi à ne compter qu'une fois un diagnostic. [À VALIDER — Monsieur
          DUCOUT] : qualification au regard de l'article 82 de la loi Informatique et Libertés non tranchée (réponses
          gardées à la demande du visiteur ; marque de comptage pour la mesure de l'éditeur seul, sans identifiant), et
          durée d'un an du compteur anonyme proposée, alignée sur le journal d'usage. */}
      <Section titre="Témoins de connexion">
        <p>
          Le service utilise les témoins strictement nécessaires à l'authentification et au maintien de la session.
          Aucun témoin publicitaire n'est déposé, et aucun outil de mesure d'audience d'un tiers n'est utilisé pendant
          la phase de test.
        </p>
        <p>
          Le diagnostic de l'accueil se sert aussi de la mémoire de session du navigateur, à deux fins : garder les
          trois réponses jusqu'à l'inscription, pour le visiteur qui crée son compte ; noter les diagnostics déjà
          comptés, pour ne compter qu'une fois un même diagnostic dans le compteur des diagnostics décrit plus haut.
          Cette seconde marque sert donc à la mesure de l'usage du diagnostic, par l'éditeur seul : elle ne contient que
          le type d'établissement, le statut et la région, aucun identifiant, et ne quitte pas le navigateur. Ces
          données disparaissent à la fermeture de l'onglet ; les réponses sont effacées dès que le profil est
          enregistré.
        </p>
        {/* Relecture finale du 2026-12-01 (donnees-rgpd 9) : historique local des fiches consultées (utils/recherche.ts,
            clé aap-fiches-consultees), vidé à la suppression du compte (services/suppressionService.ts), pas à la
            déconnexion. [À VALIDER — Monsieur DUCOUT, DPO] : qualification au regard de l'article 82 de la loi
            Informatique et Libertés (commodité demandée par l'utilisateur) et effacement à la déconnexion */}
        <p>
          La recherche garde aussi, dans la mémoire locale du navigateur, les identifiants des vingt dernières fiches
          consultées, pour l'onglet « Consultées ». Cette liste ne quitte pas le navigateur ; elle reste après la
          fermeture du navigateur et la déconnexion, et elle est effacée à la suppression du compte faite depuis ce
          navigateur, ou quand l'utilisateur efface les données du site dans son navigateur. Sur un poste partagé,
          l'utilisateur suivant peut la voir.
        </p>
      </Section>

      <Section titre="Mise à jour">
        <p>
          Cette politique est mise à jour à chaque évolution des traitements ; la date de dernière mise à jour figure en
          tête de page. Une analyse d'impact relative à la protection des données sera conduite avant l'ouverture du
          service au-delà de la phase de test.
        </p>
      </Section>
    </LegalLayout>
  );
}
