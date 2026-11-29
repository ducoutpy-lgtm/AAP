// Fenêtre « Qualifier » (jour 2 du plan MVP) : correction à la main des destinataires, du type, des objets, de la date.
// État et enregistrement de la fenêtre, sortis de la page de contrôle des appels (point 15, tâche 4.2, 2026-11-29) sans
// changement de comportement ; l'affichage est dans FenetreQualification.tsx.
import { useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../../config/firebase';
import type { AapAvecId } from '../../../types';
import { RELECTEUR_HUMAIN } from '../../../utils/relecture';
import { qualificationManuelle } from '../../../utils/qualification';
import { annoncer } from '../../../utils/annonces';

export function useQualification(recharger: () => Promise<void>) {
  const [aQualifier, setAQualifier] = useState<AapAvecId | null>(null);
  const [destinataires, setDestinataires] = useState<string[]>([]);
  const [typeAppel, setTypeAppel] = useState('');
  const [objets, setObjets] = useState<string[]>([]);
  const [dateOuverture, setDateOuverture] = useState('');
  const [enregistrement, setEnregistrement] = useState(false);

  const ouvrir = (aap: AapAvecId) => {
    setAQualifier(aap);
    setDestinataires(aap.qualification?.destinataires ?? []);
    setTypeAppel(aap.qualification?.typeAppel ?? '');
    setObjets(aap.qualification?.objets ?? []);
    setDateOuverture(aap.qualification?.dateOuverture ?? '');
  };
  const fermer = () => setAQualifier(null);

  const enregistrer = async () => {
    if (!aQualifier) return;
    setEnregistrement(true);
    try {
      await updateDoc(doc(db, 'aap', aQualifier.id), {
        qualification: qualificationManuelle(
          { destinataires, typeAppel, objets, dateOuverture: dateOuverture || null },
          RELECTEUR_HUMAIN,
        ),
      });
      setAQualifier(null);
      await recharger();
    } catch (err) {
      console.error('Erreur de qualification :', err);
      annoncer("Erreur lors de l'enregistrement de la qualification", 'erreur');
    } finally {
      setEnregistrement(false);
    }
  };

  return {
    aQualifier,
    destinataires,
    setDestinataires,
    typeAppel,
    setTypeAppel,
    objets,
    setObjets,
    dateOuverture,
    setDateOuverture,
    enregistrement,
    ouvrir,
    fermer,
    enregistrer,
  };
}

export type Qualification = ReturnType<typeof useQualification>;
