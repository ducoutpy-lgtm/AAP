// Carte des appels ouverts par région (changement OpenSpec carte-des-appels, 2026-12-07) : page publique, sans compte.
// Une seule lecture de la base par visite, celle du document public de la vitrine (comme l'accueil) ; la carte Leaflet
// est chargée avec cette page seulement (App.tsx, import différé).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';
import CarteLeaflet from '../../components/carte/CarteLeaflet';
import { MessageErreur } from '../../components/ui/MessageErreur';
import { BORNES_CLASSES, compterParRegion, financeursDe, libelleNombre, REGIONS_CARTE, TEINTES } from '../../utils/carte';
import type { AppelVitrine, Vitrine } from '../../utils/diagnostic';
import { libelleTerritoire } from '../../utils/territoires';

type Lecture = { etat: 'en-cours' } | { etat: 'lue'; vitrine: Vitrine } | { etat: 'echec' };

const NATIONAUX = 'france';
const dateFr = (iso: string) => iso.split('-').reverse().join('/');
const LEGENDE = BORNES_CLASSES.map((b, i) => {
  const suivante = BORNES_CLASSES[i + 1];
  return suivante === undefined ? `${b} et plus` : suivante - 1 === b ? `${b}` : `${b} à ${suivante - 1}`;
});

function Detail({ titre, appels }: { titre: string; appels: AppelVitrine[] }) {
  return (
    <section aria-label={titre} className="bg-white rounded-lg border border-gray-200 p-4">
      <h2 className="text-xl font-semibold text-gray-900">{titre}</h2>
      <p className="text-sm text-gray-600 mb-3">{libelleNombre(appels.length)}</p>
      {appels.length > 0 && (
        <>
          <ul className="space-y-3 mb-4">
            {appels.map((a) => (
              <li key={a.id} className="border-b border-gray-100 pb-2">
                <Link to={`/aap/${a.id}`} className="font-medium text-primary-700 hover:underline">
                  {a.titre}
                </Link>
                <p className="text-sm text-gray-600">
                  {a.financeur} · {a.cloture ? `clôture le ${dateFr(a.cloture)}` : 'date de clôture non précisée'}
                </p>
              </li>
            ))}
          </ul>
          <h3 className="font-semibold text-gray-900 mb-1">Financeurs</h3>
          <ul aria-label={titre === 'Appels nationaux' ? 'Financeurs nationaux' : 'Financeurs de la région'} className="text-sm text-gray-700 space-y-1">
            {financeursDe(appels).map((f) => (
              <li key={f.nom}>
                {f.nom} ({f.nombre})
              </li>
            ))}
          </ul>
          <p className="text-xs text-gray-600 mt-4">La fiche complète d'un appel s'ouvre après connexion (essai gratuit de 14 jours).</p>
        </>
      )}
    </section>
  );
}

export default function CartePage() {
  const [lecture, setLecture] = useState<Lecture>({ etat: 'en-cours' });
  const [choix, setChoix] = useState<string | null>(null);
  const enCours = useRef(false);

  const lire = useCallback(() => {
    // React.StrictMode lance deux fois l'effet en développement : une seule lecture à la fois
    if (enCours.current) return;
    enCours.current = true;
    setLecture({ etat: 'en-cours' });
    getDoc(doc(db, 'statistiquesPubliques', 'vitrine'))
      .then((s) => setLecture(s.exists() ? { etat: 'lue', vitrine: s.data() as Vitrine } : { etat: 'echec' }))
      .catch((err) => {
        console.error('Vitrine non lue :', err);
        setLecture({ etat: 'echec' });
      })
      .finally(() => {
        enCours.current = false;
      });
  }, []);

  const premiere = useRef(false);
  useEffect(() => {
    if (premiere.current) return;
    premiere.current = true;
    lire();
  }, [lire]);

  const comptage = useMemo(() => (lecture.etat === 'lue' ? compterParRegion(lecture.vitrine.appels) : null), [lecture]);
  const comptes = useMemo(
    () => (comptage ? Object.fromEntries(REGIONS_CARTE.map((r) => [r, comptage.regions[r].length])) : {}),
    [comptage],
  );

  if (lecture.etat === 'echec') return <MessageErreur onReessayer={lire} />;

  return (
    <div className="container mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">Carte des appels ouverts</h1>
      <p className="text-gray-600 mb-6">
        Les appels à projets ouverts en santé et médico-social, région par région. Choisissez une région pour voir ses
        appels et ses financeurs.
      </p>
      {lecture.etat === 'en-cours' || !comptage ? (
        <p role="status" className="text-gray-600">
          Chargement de la carte...
        </p>
      ) : (
        <div className="grid lg:grid-cols-[3fr_2fr] gap-6">
          <div>
            <CarteLeaflet comptes={comptes} onChoisir={setChoix} />
            <div className="flex flex-wrap items-center gap-3 mt-3 text-sm text-gray-700" aria-label="Légende">
              {LEGENDE.map((libelle, i) => (
                <span key={libelle} className="inline-flex items-center gap-1">
                  <span aria-hidden="true" className="inline-block w-4 h-4 rounded border border-gray-400" style={{ backgroundColor: TEINTES[i] }} />
                  {libelle}
                </span>
              ))}
              <span className="text-gray-600">appels ouverts</span>
            </div>
            <p className="text-xs text-gray-600 mt-2">
              Un appel ouvert à plusieurs régions compte dans chacune. Mis à jour le{' '}
              {new Date(lecture.vitrine.publieLe).toLocaleDateString('fr-FR')}
              {comptage.sansTerritoire > 0 && ` ; ${comptage.sansTerritoire} appel(s) sans territoire précisé n'apparaissent pas sur la carte`}.
            </p>
            <ul aria-label="Régions" className="grid sm:grid-cols-2 gap-2 mt-4">
              {REGIONS_CARTE.map((r) => (
                <li key={r}>
                  <button
                    type="button"
                    onClick={() => setChoix(r)}
                    aria-pressed={choix === r}
                    className="w-full text-left px-3 py-2 rounded border border-gray-200 hover:bg-gray-50 text-sm"
                  >
                    {`${libelleTerritoire(r)} : ${libelleNombre(comptes[r] ?? 0)}`}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setChoix(NATIONAUX)}
              aria-pressed={choix === NATIONAUX}
              className="w-full text-left p-4 rounded-lg border border-primary-200 bg-primary-50 hover:bg-primary-100"
            >
              <span className="font-semibold text-gray-900">{`Appels nationaux : ${libelleNombre(comptage.nationaux.length)}`}</span>
              <span className="block text-sm text-gray-700">Ouverts dans toutes les régions, ils ne colorent pas la carte.</span>
            </button>
            {choix === NATIONAUX ? (
              <Detail titre="Appels nationaux" appels={comptage.nationaux} />
            ) : choix ? (
              <Detail titre={libelleTerritoire(choix)} appels={comptage.regions[choix] ?? []} />
            ) : (
              <p className="text-gray-600">Choisissez une région sur la carte ou dans la liste.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
