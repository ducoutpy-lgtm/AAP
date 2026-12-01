// Actions de modération de la page de contrôle des appels : traitement de la sélection, validation, rejet,
// publication, clôture, archivage et suppression d'une fiche. Sorties de la page (point 15, tâche 4.2, 2026-11-29) sans
// changement : mêmes confirmations, mêmes écritures, mêmes annonces. Les règles pures sont dans moderation.ts.
// Quota de lectures (note du 2026-11-29, point 1) : après une écriture réussie, la fiche est mise à jour en mémoire
// (appliquer) au lieu de relire toute la collection aap, un millier de lectures par verdict.
import { useState } from 'react';
import { doc, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import type { AapAvecId } from '../../../types';
import { horsChamp, messageHorsChamp } from '../../../utils/relecture';
import { annoncer } from '../../../utils/annonces';
import {
  ecritureRejetee,
  ecritureValidee,
  ficheImportee,
  noteIgnorees,
  selectionModeree,
  type AppliquerEcriture,
} from './moderation';

// Date du jour du verdict (AAAA-MM-JJ)
const aujourdHui = () => new Date().toISOString().slice(0, 10);

interface Parametres {
  aaps: AapAvecId[];
  selection: Set<string>;
  setSelection: (selection: Set<string>) => void;
  appliquer: AppliquerEcriture;
  // Fenêtres de l'application (useFenetreConfirmation) : saisir rend null sur « Annuler »
  confirmer: (message: string) => Promise<boolean>;
  saisir: (message: string) => Promise<string | null>;
}

export function useModeration({ aaps, selection, setSelection, appliquer, confirmer, saisir }: Parametres) {
  const [traitement, setTraitement] = useState(false);

  // Valider ou rejeter toutes les fiches cochées (une écriture par fiche, même verdict que les boutons unitaires)
  // Fiches ignorées comme le feraient les boutons unitaires (corrections-relecture 2.3) ; « Annuler » sur le motif arrête
  // le rejet groupé
  const traiterSelection = async (verdict: 'validee' | 'rejetee') => {
    if (selection.size === 0) return;
    const { aTraiter, ignorees } = selectionModeree(
      aaps.filter((a) => selection.has(a.id)),
      verdict,
    );
    const libelle = verdict === 'validee' ? 'valider et publier' : 'rejeter';
    const note = noteIgnorees(ignorees, verdict);
    if (aTraiter.length === 0) {
      annoncer(`Aucune fiche à ${libelle}${note}.`, 'info');
      return;
    }
    // Fiches hors champ de la sélection signalées avant de valider (selection-des-appels, 2026-11-26)
    const alerte = verdict === 'validee' ? messageHorsChamp(aaps.filter((a) => aTraiter.includes(a.id))) : '';
    if (
      !(await confirmer(
        `Confirmer : ${libelle} ${aTraiter.length} fiche${aTraiter.length > 1 ? 's' : ''}${note} ?${alerte}`,
      ))
    )
      return;
    const commentaire =
      verdict === 'rejetee' ? await saisir('Motif du rejet (facultatif), appliqué à toute la sélection :') : '';
    if (commentaire === null) return;
    setTraitement(true);
    try {
      // Chaque fiche écrite est mise à jour aussitôt : en cas d'échec en cours de route, l'écran montre les fiches
      // réellement traitées
      for (const id of aTraiter) {
        const ecriture =
          verdict === 'validee'
            ? ecritureValidee(aujourdHui(), new Date())
            : ecritureRejetee(commentaire, aujourdHui());
        await updateDoc(doc(db, 'aap', id), ecriture);
        appliquer(id, ecriture);
      }
      setSelection(new Set());
    } catch (err) {
      console.error('Erreur de traitement en masse :', err);
      annoncer('Erreur pendant le traitement : certaines fiches ont pu être traitées, rechargez la page', 'erreur');
    } finally {
      setTraitement(false);
    }
  };

  const archiver = async (aapId: string) => {
    if (!(await confirmer('Êtes-vous sûr de vouloir archiver cet AAP ?'))) return;

    try {
      await updateDoc(doc(db, 'aap', aapId), {
        status: 'archived',
      });
      appliquer(aapId, { status: 'archived' });
      annoncer('AAP archivé avec succès');
    } catch (err) {
      console.error('Appel non archivé :', err);
      annoncer("Erreur lors de l'archivage", 'erreur');
    }
  };

  const supprimer = async (aapId: string) => {
    // Fiche importée : rejetée et archivée au lieu d'être effacée (voir ficheImportee, relecture finale du 2026-12-01)
    const fiche = aaps.find((a) => a.id === aapId);
    if (fiche && ficheImportee(fiche)) {
      if (
        !(await confirmer(
          "Fiche importée : supprimée, elle serait recréée par l'import suivant. Elle sera rejetée et archivée à la place, et l'import ne la republiera pas. Confirmer ?",
        ))
      )
        return;
      try {
        const ecriture = ecritureRejetee("supprimée depuis l'administration", aujourdHui());
        await updateDoc(doc(db, 'aap', aapId), ecriture);
        appliquer(aapId, ecriture);
        annoncer('Fiche importée rejetée et archivée');
      } catch (err) {
        console.error('Fiche importée non rejetée :', err);
        annoncer('Erreur lors du rejet', 'erreur');
      }
      return;
    }
    if (
      !(await confirmer('Êtes-vous sûr de vouloir supprimer définitivement cet AAP ? Cette action est irréversible.'))
    )
      return;

    try {
      await deleteDoc(doc(db, 'aap', aapId));
      appliquer(aapId, null);
      annoncer('AAP supprimé avec succès');
    } catch (err) {
      console.error('Appel non supprimé :', err);
      annoncer('Erreur lors de la suppression', 'erreur');
    }
  };

  const publier = async (aapId: string) => {
    try {
      const ecriture = { status: 'published' as const, publishedAt: new Date() };
      await updateDoc(doc(db, 'aap', aapId), ecriture);
      appliquer(aapId, ecriture);
      annoncer('AAP publié avec succès');
    } catch (err) {
      console.error('Appel non publié :', err);
      annoncer('Erreur lors de la publication', 'erreur');
    }
  };

  const validerEtPublier = async (aapId: string) => {
    const fiche = aaps.find((a) => a.id === aapId);
    if (
      fiche &&
      horsChamp(fiche) &&
      !(await confirmer('Cette fiche est classée hors champ par le modèle. La valider et la publier quand même ?'))
    )
      return;
    try {
      const ecriture = ecritureValidee(aujourdHui(), new Date());
      await updateDoc(doc(db, 'aap', aapId), ecriture);
      appliquer(aapId, ecriture);
    } catch (err) {
      console.error('Erreur de validation :', err);
      annoncer('Erreur lors de la validation', 'erreur');
    }
  };

  const rejeter = async (aapId: string) => {
    const commentaire = await saisir('Motif du rejet (facultatif) : pas un appel, hors champ, doublon, expiré...');
    if (commentaire === null) return;
    try {
      const ecriture = ecritureRejetee(commentaire, aujourdHui());
      await updateDoc(doc(db, 'aap', aapId), ecriture);
      appliquer(aapId, ecriture);
    } catch (err) {
      console.error('Erreur de rejet :', err);
      annoncer('Erreur lors du rejet', 'erreur');
    }
  };

  const cloturer = async (aapId: string) => {
    if (!(await confirmer('Êtes-vous sûr de vouloir clôturer cet AAP ?'))) return;

    try {
      await updateDoc(doc(db, 'aap', aapId), {
        status: 'closed',
      });
      appliquer(aapId, { status: 'closed' });
      annoncer('AAP clôturé avec succès');
    } catch (err) {
      console.error('Appel non clôturé :', err);
      annoncer('Erreur lors de la clôture', 'erreur');
    }
  };

  return { traitement, traiterSelection, archiver, supprimer, publier, validerEtPublier, rejeter, cloturer };
}
