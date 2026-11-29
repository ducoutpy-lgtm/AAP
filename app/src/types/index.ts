import { Timestamp } from 'firebase/firestore';

export type UserType = 'porteur' | 'financeur' | 'admin';
export type SubscriptionStatus = 'active' | 'trial' | 'expired' | 'cancelled';
export type SubscriptionPlan = 'monthly' | 'annual' | null;

export interface User {
  uid: string;
  email: string;
  userType: UserType;
  subscriptionStatus: SubscriptionStatus;
  subscriptionPlan: SubscriptionPlan;
  subscriptionId?: string;
  stripeCustomerId?: string;
  createdAt: Timestamp | Date;
  profileComplete: boolean;
  trialEndsAt?: Timestamp | Date | null;
  currentPeriodEnd?: Timestamp | Date;
  notificationPreferences?: NotificationPreferences;
  // Horodatage de la case « J'accepte les conditions générales » du parcours d'intégration (parcours-integration,
  // 2026-10-20) ; absent pour les comptes créés avant
  cguAccepteLe?: Timestamp | Date;
  // Liste de démarrage (liste-demarrage, 2026-10-20) : actions faites, écrites par les pages ouvertes
  demarrage?: Partial<Record<'profil' | 'recherche' | 'fiche' | 'candidature' | 'appel', boolean>>;
}

export interface NotificationPreferences {
  email: boolean;
  inApp: boolean;
  frequency: 'realtime' | 'daily' | 'weekly';
}

export interface PorteurProfile {
  userId: string;
  structureName: string;
  siret?: string;
  // Forme juridique : identifiants de FORMES_JURIDIQUES (pages/onboarding/parcours.ts) depuis le 2026-10-20 ; les
  // anciennes valeurs (entreprise, association, collectivite, laboratoire, autre) y figurent toujours
  structureType: string;
  secteurActivite: string;
  domainesIntervention: string[];
  // Champs du parcours d'intégration (parcours-integration, 2026-10-20), absents des profils antérieurs : type
  // d'établissement (TYPES_ETABLISSEMENT), tranches de taille (TAILLES) et de budget (BUDGETS), publics (PUBLICS)
  typeEtablissement?: string;
  tailleTranche?: string | null;
  budgetTranche?: string | null;
  publics?: string[];
  // Fenêtre « Préciser mon profil » de la liste de démarrage (liste-demarrage, 2026-10-20)
  objetsProjet?: string[];
  // Textes réutilisables d'une candidature à l'autre (changement textes-reutilisables, 2026-11-19)
  textesReutilisables?: { presentation?: string; references?: string; moyens?: string };
  anneeOuverture?: number | null;
  rayonAction?: string | null;
  address?: Address;
  contactPerson?: ContactPerson;
  teamSize?: number;
  website?: string;
  description?: string;
  updatedAt: Timestamp | Date;
}

export interface FinanceurProfile {
  userId: string;
  organisationName: string;
  organisationType: 'ministere' | 'agence' | 'fondation' | 'entreprise' | 'collectivite';
  sectorsSupported: string[];
  address?: Address;
  contactPerson?: ContactPerson;
  website?: string;
  logo?: string;
  description?: string;
  updatedAt: Timestamp | Date;
}

export interface Address {
  street?: string;
  city: string;
  postalCode: string;
  region: string;
  country: string;
}

export interface ContactPerson {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  position?: string;
}

export type AapStatus = 'draft' | 'published' | 'closed' | 'archived';

// Fiabilité d'une fiche, seule source de vérité (rapport de critique validé le 2026-10-14, instruction 3) :
// écrite par scripts/import_to_firestore.py à partir des verdicts humains de scraping/sources/verdicts_fiches.json,
// jamais par l'application. L'étiquette a-verifier des tags en découle (proposee ou a_corriger).
export type ValidationStatut = 'proposee' | 'a_corriger' | 'validee' | 'rejetee';

export interface AapValidation {
  statut: ValidationStatut;
  commentaire: string;
  date: string;
  // Relecteur : « Monsieur DUCOUT » après un verdict humain, « import (date absente) » pour une fiche sans date
  par: string;
}

export interface AAP {
  id?: string;
  financeurId: string;
  financeurName?: string;
  financeurLogo?: string;
  title: string;
  description: string;
  sectorsTargeted: string[];
  territoriesEligible: string[];
  structureTypeEligible?: string[];
  budgetMin?: number;
  budgetMax?: number;
  budgetTotal?: number;
  // null = date de clôture non précisée (réponse Q4 du rapport du 2026-10-14) : plus d'échéance fictive ;
  // une telle fiche reste en brouillon, à corriger, jusqu'à un verdict humain.
  deadline: Timestamp | Date | null;
  publicationDate?: Timestamp | Date;
  startDate?: Timestamp | Date;
  endDate?: Timestamp | Date;
  eligibilityCriteria?: string;
  evaluationCriteria?: string;
  requiredDocuments?: string[];
  externalUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
  tags?: string[];
  status: AapStatus;
  publishedAt?: Timestamp | Date;
  createdAt: Timestamp | Date;
  updatedAt: Timestamp | Date;
  views?: number;
  applicationsCount?: number;
  source?: 'manual' | 'scraped';
  // Bloc écrit par scripts/import_to_firestore.py pour les AAP scrapés (absent pour les AAP saisis à la main)
  scrapeMetadata?: {
    source: string;
    signature: string;
    // fichierLocal : chemin relatif à scraping/downloads, servi sous /documents/ en développement
    // storagePath : copie dans Firebase Storage (présent seulement après un import --vers-storage)
    fichiersJoints?: { url: string; filename: string; fichierLocal?: string; storagePath?: string }[];
    // champ : réponse du modèle à « de quel champ relève cet appel ? » (sante, medico-social, hors-champ, incertain),
    // changement filtre-champ-sante du 2026-10-14 ; absent tant que la fiche n'est pas classée
    champ?: string;
    champRaison?: string;
    // Changement nettoyage-financeurs-territoires (2026-10-14) : source = identifiant de l'émetteur du registre,
    // sourceNom son nom lisible, fichier le fichier de résultats d'origine, financeurExtrait le nom du financeur
    // tel que l'IA l'a lu (financeurName porte le nom canonique)
    sourceNom?: string;
    fichier?: string;
    financeurExtrait?: string;
    // Contrôle de la fiche par le modèle (changement verification-assistee-haiku, 2026-10-15) : champs jugés douteux,
    // résumé seulement ; ne vaut pas relecture humaine (validation.statut reste la seule source de fiabilité)
    verification?: { modele: string; le: string; douteux: string[]; estUnAppel?: boolean | null };
    // Date à laquelle le moteur a lu la page (produite_le du passage local ou API, scraped_at d'un connecteur), ISO ;
    // changement mention-relecture-fiches (2026-10-19), affichée « Informations extraites le ... »
    extraitLe?: string;
    // Lot 2 (fraicheur-dates-collecte, 2026-10-19) : date de collecte du texte de la page, et date du dernier import où
    // la fiche figurait encore dans un fichier de résultats (réécrite à chaque import)
    collecteLe?: string;
    derniereVueLe?: string;
    // Rejeu (rejeu-collecte-veille, 2026-10-20) : rejeux consécutifs sans voir l'appel sur sa page source ; 2 = à corriger
    absences?: number;
  };
  // Bloc écrit par l'import pour les AAP scrapés (absent pour les AAP saisis à la main)
  validation?: AapValidation;
  // Qualification à choix fermés (jour 2 du plan MVP, changement qualification-appels, 2026-10-20) : écrite par
  // l'import d'après le modèle, ou à la main depuis l'administration (par = Monsieur DUCOUT, jamais écrasée)
  qualification?: AapQualification;
}

// Appel lu dans Firestore avec l'identifiant de son document ({ id: doc.id, ...doc.data() }) : alias unique (audit
// niveau A, point 14, tâche 4.1) qui remplace les variantes AAP & { id: string }, AAPWithId, AapAvecId et Appel des
// pages. Le type AAP lui-même n'est pas modifié (son id reste facultatif).
export type AapAvecId = AAP & { id: string };

export interface AapQualification {
  // Identifiants de utils/qualification.ts : public, prive-non-lucratif, prive-lucratif, collectivites, recherche, tous
  destinataires: string[];
  typeAppel: string;
  objets: string[];
  dateOuverture: string | null;
  par: string;
  le: string;
}

export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'shortlisted' // présélectionnée (déjà utilisé par l'évaluation ; ajouté au type le 2026-10-21, financeur-vendable)
  | 'accepted'
  | 'rejected'
  | 'pending_info';

export interface Application {
  id?: string;
  aapId: string;
  aapTitle?: string;
  porteurId: string;
  porteurName?: string;
  financeurId: string;

  // Project information
  projectTitle: string;
  projectDescription: string;
  objectives: string;
  methodology: string;
  timeline: string;
  expectedImpact: string;

  // Budget. Répartition écrite en texte par toutes les écritures de l'application (point 14, tâche 4.1) : formulaire
  // d'avril, formulaire réécrit le 2026-10-20 et suivi externe (''), jamais en liste ; seul le semis des émulateurs
  // (scripts/semer_emulateurs.py) écrit une liste vide.
  budget: {
    total: number;
    breakdown: string;
  };

  // Champs en texte du formulaire d'avril (six étapes, remplacé le 2026-10-20), présents sur les candidatures écrites
  // avant et lus par l'évaluation et le détail ; le formulaire actuel ne les écrit plus. Remplacent le champ team (liste
  // de membres), qu'aucune écriture n'a jamais produit.
  teamMembers?: string;
  partnersInvolved?: string;
  riskManagement?: string;
  sustainabilityPlan?: string;

  // Partners
  partners?: Partner[];

  // Documents
  documents?: ApplicationDocument[];

  // Candidature déposée sur le site du financeur et suivie par le candidat seul (utils/candidat.ts,
  // suiviCandidatureExterne, 2026-11-13)
  externe?: boolean;

  // Scores
  prequalificationScore?: number;
  completenessScore?: number;
  conformityScore?: number;
  qualityScore?: number;
  conformityFlags?: string[];
  suggestions?: string[];

  // Financeur evaluation
  financeurScore?: number;
  financeurNotes?: string;
  financeurComments?: string;
  // Avis écrit sur la page d'évaluation (EvaluateApplicationPage), lu par le candidat (décision 40 du 2026-11-24)
  financeurFeedback?: string;
  // Date de la dernière décision du financeur, écrite par EvaluateApplicationPage
  evaluatedAt?: Timestamp | Date;

  // Status
  status: ApplicationStatus;
  statusHistory?: StatusChange[];

  // Metadata
  createdAt: Timestamp | Date;
  updatedAt: Timestamp | Date;
  submittedAt?: Timestamp | Date;
}

// Candidature reçue par le financeur, lue dans Firestore (point 14, tâche 4.1) : identifiant du document et date d'envoi
// telle que Firestore la rend (Timestamp), écrite par le formulaire et par le suivi externe ; le financeur ne lit pas
// les brouillons (règle Firestore). Remplace les interfaces Application locales des pages du financeur.
export type CandidatureRecue = Application & { id: string; submittedAt: Timestamp };

export interface Partner {
  name: string;
  type: string;
  contribution: string;
}

// Pièce jointe telle que l'écrit le formulaire (ApplicationFormPage, pieceNonDeposee), sans identifiant ni taille
// (point 14, tâche 4.1) ; nonDeposee quand le stockage a refusé le fichier (parcours-candidat-sans-impasse, 2026-11-13)
export interface ApplicationDocument {
  name: string;
  type: string;
  url: string;
  uploadedAt: Timestamp | Date;
  nonDeposee?: boolean;
}

export interface StatusChange {
  status: ApplicationStatus;
  changedBy: string;
  changedAt: Timestamp | Date;
  comment?: string;
}

export interface SavedSearch {
  id?: string;
  userId: string;
  name: string;
  filters: SearchFilters;
  alertEnabled: boolean;
  alertFrequency?: 'realtime' | 'daily' | 'weekly';
  createdAt: Timestamp | Date;
  lastExecutedAt?: Timestamp | Date;
}

export interface SearchFilters {
  keywords?: string;
  sectors?: string[];
  territories?: string[];
  budgetMin?: number;
  budgetMax?: number;
  deadlineAfter?: Date;
  deadlineBefore?: Date;
  structureTypes?: string[];
}

export interface FavoriteAap {
  id?: string;
  userId: string;
  aapId: string;
  savedAt: Timestamp | Date;
}

// Types de notification (point 14, tâche 4.1) : 'deadline_reminder' est la valeur que lit la page des notifications
// (icône et libellé « Rappel deadline ») ; ce type disait 'deadline'. Aucune écriture ne produit l'une ou l'autre : seules
// les fonctions serveur, non déployées, écrivent une notification (new_aap, status_change, new_message).
export type NotificationType = 'system' | 'new_aap' | 'deadline_reminder' | 'status_change' | 'new_message';

export interface Notification {
  id?: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  relatedEntityId?: string;
  relatedEntityType?: 'aap' | 'application' | 'message';
  actionUrl?: string;
  createdAt: Timestamp | Date;
}

export interface Message {
  id?: string;
  applicationId: string;
  senderId: string;
  senderName: string;
  senderType: UserType;
  receiverId: string;
  content: string;
  attachments?: MessageAttachment[];
  read: boolean;
  createdAt: Timestamp | Date;
}

export interface MessageAttachment {
  name: string;
  url: string;
  size: number;
}

export interface Payment {
  id?: string;
  userId: string;
  stripePaymentId?: string;
  stripeSubscriptionId?: string;
  amount: number;
  currency: string;
  plan: 'monthly' | 'annual';
  status: 'succeeded' | 'failed' | 'pending';
  invoiceUrl?: string;
  paidAt?: Timestamp | Date;
  periodStart: Timestamp | Date;
  periodEnd: Timestamp | Date;
}

export interface Analytics {
  id?: string;
  date: Timestamp | Date;
  totalUsers: number;
  totalPorteurs: number;
  totalFinanceurs: number;
  totalAap: number;
  totalApplications: number;
  activeSubscriptions: number;
  trialUsers: number;
  revenue: number;
}
