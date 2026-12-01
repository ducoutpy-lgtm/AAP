import { pourMiseAJour } from '../utils/firestore';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
  increment,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { db, storage } from '../config/firebase';
import { AAP, AapStatus } from '../types';
// Copie des fiches publiées gardée par la recherche : vidée après chaque écriture qui change ce que la recherche montre
// (modification, publication, statut, suppression), pour que l'onglet qui a écrit voie le résultat sans attendre les
// quinze minutes de vie de la copie (relecture du 2026-11-29, constat 2). La création n'y touche pas : un appel créé
// naît « Proposée », hors de la recherche.
import { viderCacheAppels } from './appelsPublies';

export interface CreateAapData {
  title: string;
  description: string;
  sectorsTargeted: string[];
  territoriesEligible: string[];
  structureTypeEligible?: string[];
  budgetMin?: number;
  budgetMax?: number;
  budgetTotal?: number;
  deadline: Date | null;
  publicationDate?: Date;
  startDate?: Date;
  endDate?: Date;
  eligibilityCriteria?: string;
  evaluationCriteria?: string;
  requiredDocuments?: string[];
  externalUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
  tags?: string[];
}

// Bloc de validation d'un appel saisi ou modifié par un financeur (plan niveau A, lot 1.2, décision « Validation admin »
// du 2026-11-24) : « Proposée », sans relecteur ; l'appel ne paraît qu'après validation par l'administrateur
const aValider = (commentaire = 'Appel saisi par un financeur : à valider avant publication') => ({
  statut: 'proposee' as const,
  par: '',
  date: new Date().toISOString().slice(0, 10),
  commentaire,
});
const COMMENTAIRE_BROUILLON = 'Brouillon du financeur : pas encore soumis à la publication';

export const aapService = {
  // Créer un AAP
  async createAap(financeurId: string, financeurName: string, data: CreateAapData): Promise<string> {
    const aapData: Omit<AAP, 'id'> = {
      ...data,
      financeurId,
      financeurName,
      deadline: data.deadline ? Timestamp.fromDate(data.deadline) : null,
      publicationDate: data.publicationDate ? Timestamp.fromDate(data.publicationDate) : undefined,
      startDate: data.startDate ? Timestamp.fromDate(data.startDate) : undefined,
      endDate: data.endDate ? Timestamp.fromDate(data.endDate) : undefined,
      status: 'draft',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      views: 0,
      applicationsCount: 0,
      source: 'manual',
      // Relecture finale du 2026-12-01 (interface 3) : un brouillon n'est pas soumis au contrôle ; « à valider avant
      // publication » n'est écrit qu'à la publication par l'auteur (publishAap). Les règles exigent « Proposée » dès la
      // création : seul le commentaire change
      validation: aValider(COMMENTAIRE_BROUILLON),
    };

    // Champs facultatifs vides omis par le réglage ignoreUndefinedProperties (config/firebase.ts)
    const docRef = await addDoc(collection(db, 'aap'), aapData);
    return docRef.id;
  },

  // Récupérer un AAP par ID
  async getAapById(aapId: string): Promise<AAP | null> {
    const aapDoc = await getDoc(doc(db, 'aap', aapId));
    if (!aapDoc.exists()) return null;

    return { id: aapDoc.id, ...aapDoc.data() } as AAP;
  },

  // Récupérer tous les AAP d'un financeur
  async getFinanceurAaps(financeurId: string): Promise<AAP[]> {
    const q = query(collection(db, 'aap'), where('financeurId', '==', financeurId), orderBy('createdAt', 'desc'));

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as AAP);
  },

  // Récupérer les AAP publiés (pour la recherche) ; contrainte de validation exigée par la règle de lecture des listes
  // (question 49, 2026-11-26)
  async getPublishedAaps(limitCount: number = 20): Promise<AAP[]> {
    const q = query(
      collection(db, 'aap'),
      where('status', '==', 'published'),
      where('validation.statut', '==', 'validee'),
      orderBy('publishedAt', 'desc'),
      limit(limitCount),
    );

    const snapshot = await getDocs(q);
    return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as AAP);
  },

  // Mettre à jour un AAP
  // revalider : modification par le financeur auteur, qui repasse l'appel « Proposée » (pas par l'administrateur)
  // brouillon : l'appel reste un brouillon ; son commentaire n'est pas « à valider avant publication », réservé à la
  // publication (relecture du lot « application » du 2026-12-01, problème 3)
  async updateAap(aapId: string, data: Partial<CreateAapData>, revalider = false, brouillon = false): Promise<void> {
    const updateData: Record<string, unknown> = {
      ...data,
      ...(revalider ? { validation: brouillon ? aValider(COMMENTAIRE_BROUILLON) : aValider() } : {}),
      updatedAt: Timestamp.now(),
    };

    if (data.deadline) {
      updateData.deadline = Timestamp.fromDate(data.deadline);
    }
    if (data.publicationDate) {
      updateData.publicationDate = Timestamp.fromDate(data.publicationDate);
    }
    if (data.startDate) {
      updateData.startDate = Timestamp.fromDate(data.startDate);
    }
    if (data.endDate) {
      updateData.endDate = Timestamp.fromDate(data.endDate);
    }

    await updateDoc(doc(db, 'aap', aapId), pourMiseAJour(updateData));
    viderCacheAppels();
  },

  // Publier un AAP
  async publishAap(aapId: string, revalider = false): Promise<void> {
    await updateDoc(doc(db, 'aap', aapId), {
      ...(revalider ? { validation: aValider() } : {}),
      status: 'published',
      publishedAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    viderCacheAppels();
  },

  // Changer le statut d'un AAP
  async updateAapStatus(aapId: string, status: AapStatus): Promise<void> {
    const updateData: Record<string, unknown> = {
      status,
      updatedAt: Timestamp.now(),
    };

    if (status === 'published') {
      updateData.publishedAt = Timestamp.now();
    }

    await updateDoc(doc(db, 'aap', aapId), updateData);
    viderCacheAppels();
  },

  // Supprimer un AAP
  async deleteAap(aapId: string): Promise<void> {
    await deleteDoc(doc(db, 'aap', aapId));
    viderCacheAppels();
  },

  // Incrémenter le nombre de vues. Question 52 (2026-11-26) : une vue par compte et par appel ; la marque de vue du
  // compte et l'ajout partent dans la même écriture, que les règles refusent en entier si la marque existe déjà
  async incrementViews(aapId: string, userId: string): Promise<void> {
    const lot = writeBatch(db);
    // Identifiant du compte dans la marque : il la retrouve pour l'effacer avec son compte (décision du 2026-11-27)
    lot.set(doc(db, 'aap', aapId, 'vues', userId), { vueLe: serverTimestamp(), uid: userId });
    lot.update(doc(db, 'aap', aapId), { views: increment(1) });
    await lot.commit();
  },

  // Upload d'un document pour un AAP
  async uploadDocument(aapId: string, file: File): Promise<string> {
    const storageRef = ref(storage, `uploads/aap-documents/${aapId}/${Date.now()}_${file.name}`);
    await uploadBytes(storageRef, file);
    const url = await getDownloadURL(storageRef);
    return url;
  },

  // Supprimer un document
  async deleteDocument(documentUrl: string): Promise<void> {
    const storageRef = ref(storage, documentUrl);
    await deleteObject(storageRef);
  },

  // Rechercher des AAP avec filtres
  async searchAaps(filters: {
    sectors?: string[];
    territories?: string[];
    budgetMin?: number;
    budgetMax?: number;
  }): Promise<AAP[]> {
    // Contrainte de validation exigée par la règle de lecture des listes (question 49, 2026-11-26)
    const q = query(
      collection(db, 'aap'),
      where('status', '==', 'published'),
      where('validation.statut', '==', 'validee'),
      orderBy('publishedAt', 'desc'),
    );

    // Note: Firestore a des limitations sur les requêtes complexes
    // Pour une recherche plus avancée, il faudrait utiliser Algolia ou Elasticsearch

    const snapshot = await getDocs(q);
    let results = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as AAP);

    // Filtrage côté client pour les critères complexes
    if (filters.sectors && filters.sectors.length > 0) {
      results = results.filter((aap) => aap.sectorsTargeted.some((sector) => filters.sectors!.includes(sector)));
    }

    if (filters.territories && filters.territories.length > 0) {
      results = results.filter((aap) =>
        aap.territoriesEligible.some((territory) => filters.territories!.includes(territory)),
      );
    }

    if (filters.budgetMin !== undefined) {
      results = results.filter((aap) => aap.budgetMax === undefined || aap.budgetMax >= filters.budgetMin!);
    }

    if (filters.budgetMax !== undefined) {
      results = results.filter((aap) => aap.budgetMin === undefined || aap.budgetMin <= filters.budgetMax!);
    }

    return results;
  },
};
