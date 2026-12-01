// Diagnostic sans compte de l'accueil (changement diagnostic-public, tâches 4.1 et 4.2, 2026-11-27) : trois réponses,
// puis le résultat calculé dans le navigateur par utils/diagnostic.ts. Le document public statistiquesPubliques/vitrine
// est lu une seule fois par l'accueil (LandingPage) et passé ici, pour que le bandeau de chiffres et le diagnostic ne
// coûtent qu'une lecture (quota gratuit épuisé le 2026-11-26). Pourquoi un composant à part : l'accueil dépasserait
// 300 lignes. Textes : section 5 de docs/BRIEF_DIAGNOSTIC_PUBLIC_2026-11-27.md, sauf la mention de l'essai (décision D8).
import { FormEvent, useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { TRIAL_DAYS } from '../../config/stripe';
import { SANS_DATE } from '../../utils/deadline';
import { formatDateFr } from '../../utils/relecture';
import { libelleTerritoire } from '../../utils/territoires';
import {
  diagnostiquer,
  PARAM_POUR_MA_STRUCTURE,
  type ReponsesDiagnostic,
  type ResultatDiagnostic,
  type Vitrine,
} from '../../utils/diagnostic';
import { FORMES_JURIDIQUES, TYPES_ETABLISSEMENT } from '../../pages/onboarding/parcours';
import { compterDiagnostic } from '../../services/compteurDiagnostics';

// « echec » : erreur de lecture, quota épuisé ou document absent (aucune vitrine publiée) ; aucun chiffre n'est alors
// montré, jamais de valeur inventée
export type LectureVitrine = { etat: 'en-cours' } | { etat: 'lue'; vitrine: Vitrine } | { etat: 'echec' };

// Mémoire de session lue par l'inscription (décision D4) : jamais dans l'adresse, qui se partage et se journalise
const CLE_SESSION = 'diagnostic';
// Au-delà, la veille du lundi n'a pas tourné : la date reste affichée, la promesse « chaque lundi » est retirée
const FRAICHEUR_JOURS = 10;
const JOUR_MS = 24 * 60 * 60 * 1000;
const CP_INVALIDE = 'Code postal à cinq chiffres attendu (exemple : 91000).';
const INDISPONIBLE =
  'Le diagnostic est momentanément indisponible. Vous pouvez créer votre compte : la recherche complète vous attend.';

const s = (n: number) => (n > 1 ? 's' : '');
const appelsOuverts = (n: number) => `${n} appel${s(n)} ouvert${s(n)}`;
const dateFr = (iso: string) => new Date(iso).toLocaleDateString('fr-FR');
const libelleType = (v: string) => TYPES_ETABLISSEMENT.flatMap((g) => g.options).find((o) => o.value === v)?.label ?? v;

export function BandeauChiffres({ vitrine }: { vitrine: Vitrine }) {
  const recent = Date.now() - new Date(vitrine.publieLe).getTime() <= FRAICHEUR_JOURS * JOUR_MS;
  const f = vitrine.financeurs;
  return (
    <div className="text-sm text-gray-700 mb-8">
      <p className="font-medium">
        {`${appelsOuverts(vitrine.appels.length)} · ${f} financeur${s(f)} suivi${s(f)} · mis à jour le ${dateFr(vitrine.publieLe)}`}
      </p>
      {recent && <p className="text-gray-500">Chiffres mis à jour chaque lundi.</p>}
    </div>
  );
}

// Bouton principal, mention de l'essai et lien de connexion. Visiteur déjà connecté : la recherche, sans rien garder
// (son profil existe déjà) ; un candidat arrive sur le filtre « Adaptés à votre structure », même règle que le
// diagnostic (constat C10 du 2026-11-27 : sans filtre, la recherche se réduisait à la seule région du profil)
function ActionsCompte({ reponses, total }: { reponses: ReponsesDiagnostic | null; total: number }) {
  const { currentUser, userProfile } = useAuth();
  const navigate = useNavigate();
  if (currentUser)
    return (
      <Button
        type="button"
        className="mt-4"
        onClick={() =>
          navigate(userProfile?.userType === 'porteur' ? `/aap/search?${PARAM_POUR_MA_STRUCTURE}=1` : '/aap/search')
        }
      >
        Voir mes appels dans la recherche
      </Button>
    );
  const creer = () => {
    if (reponses)
      try {
        sessionStorage.setItem(CLE_SESSION, JSON.stringify(reponses));
      } catch {
        // mémoire de session indisponible (navigation privée stricte) : l'inscription suit le parcours à trois écrans
      }
    navigate('/signup');
  };
  const libelle =
    total === 0
      ? 'Créer mon compte'
      : total === 1
        ? "Créer mon compte et voir l'appel"
        : `Créer mon compte et voir les ${total} appels`;
  return (
    <div className="mt-4">
      <Button type="button" onClick={creer}>
        {libelle}
      </Button>
      <p className="mt-2 text-sm text-gray-500">{`Essai gratuit de ${TRIAL_DAYS} jours, sans carte bancaire.`}</p>
      <p className="mt-1 text-sm text-gray-600">
        Déjà un compte ?{' '}
        <Link to="/login" className="text-primary-600 hover:underline">
          Se connecter
        </Link>
      </p>
    </div>
  );
}

function Resultat({
  r,
  reponses,
  publieLe,
  titreRef,
}: {
  r: ResultatDiagnostic;
  reponses: ReponsesDiagnostic;
  publieLe: string;
  // Titre du résultat, qui reçoit le focus à l'affichage (relecture finale du 2026-12-01, interface 8)
  titreRef: RefObject<HTMLHeadingElement & HTMLParagraphElement>;
}) {
  // Région inconnue (98000 par exemple) : seuls les appels nationaux sont comptés, et le titre le dit (spec)
  const region = r.region ? libelleTerritoire(r.region) : 'région non reconnue, appels nationaux seulement';
  const structure = `${libelleType(reponses.type)}, ${region}`;
  const source = (
    <p className="mt-4 text-xs text-gray-500">
      {`Chiffres du ${dateFr(publieLe)}. Source : sites officiels des financeurs, fiches contrôlées.`}
    </p>
  );
  if (r.total === 0)
    return (
      <div className="mt-6 border-t border-gray-200 pt-6">
        <p ref={titreRef} tabIndex={-1} className="text-gray-700 focus:outline-none">
          {`Aucun appel ouvert ne correspond aujourd'hui à votre structure (${structure}). La veille tourne chaque lundi : créez votre compte pour être prévenu dès qu'un appel paraît.`}
        </p>
        <ActionsCompte reponses={reponses} total={0} />
        {source}
      </div>
    );
  const x = r.clotureSous30Jours;
  return (
    <div className="mt-6 border-t border-gray-200 pt-6">
      <h2
        ref={titreRef}
        tabIndex={-1}
        className="text-2xl font-bold text-gray-900 focus:outline-none"
      >{`Pour votre structure (${structure}) : ${appelsOuverts(r.total)}`}</h2>
      <ul className="mt-2 space-y-1 text-gray-700">
        <li>{`${x} clôture${x > 1 ? 'nt' : ''} dans les 30 jours`}</li>
        {r.montants && (
          <li>
            {`Jusqu'à ${r.montants.max.toLocaleString('fr-FR')} euros annoncés (montant connu pour ${r.montants.connus} appels sur ${r.total})`}
          </li>
        )}
        <li>{`${r.sansDate} sans date de clôture précisée par le financeur`}</li>
      </ul>
      {/* Pas de lien vers la fiche : elle demande un compte (décision du 2026-10-20) */}
      <ul className="mt-4 grid md:grid-cols-3 gap-4">
        {r.cartes.map((c) => (
          <li key={c.appel.id} className="border border-gray-200 rounded-lg p-4">
            <h3 className="font-semibold text-gray-900">{c.appel.titre}</h3>
            <p className="text-sm text-gray-600">{c.appel.financeur}</p>
            <p className="mt-2 text-sm text-gray-700">
              {c.appel.cloture ? `Clôture le ${formatDateFr(c.appel.cloture)}` : SANS_DATE}
            </p>
            <p className="mt-2 text-sm text-gray-500">{`Pourquoi cet appel : ${c.raisons.slice(0, 2).join(' ; ')}`}</p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-gray-700">
        {r.autres > 0
          ? `Et ${r.autres} autre${s(r.autres)} appel${s(r.autres)}. Créez votre compte pour les voir tous et recevoir les nouveaux chaque lundi.`
          : 'Créez votre compte pour ouvrir les fiches et recevoir les prochains appels chaque lundi.'}
      </p>
      <ActionsCompte reponses={reponses} total={r.total} />
      {source}
    </div>
  );
}

export function DiagnosticAccueil({ lecture }: { lecture: LectureVitrine }) {
  const idType = useId();
  const [type, setType] = useState('');
  const [statut, setStatut] = useState('');
  const [codePostal, setCodePostal] = useState('');
  const [erreurCp, setErreurCp] = useState('');
  const [soumises, setSoumises] = useState<ReponsesDiagnostic | null>(null);
  // Relecture finale du 2026-12-01 (interface 8) : l'erreur et le résultat s'affichaient sans être lus (focus resté sur
  // le bouton). Le focus va sur le champ en erreur, une fois l'erreur affichée (à chaque essai), puis sur le titre du
  // résultat.
  const champCp = useRef<HTMLInputElement>(null);
  const titreResultat = useRef<HTMLHeadingElement & HTMLParagraphElement>(null);
  const [essaiCp, setEssaiCp] = useState(0);
  const vitrine = lecture.etat === 'lue' ? lecture.vitrine : null;
  // Calcul sans autre lecture de la base ; réponses données pendant la lecture : résultat affiché dès son arrivée
  const resultat = useMemo(
    () => (vitrine && soumises ? diagnostiquer(vitrine.appels, soumises) : null),
    [vitrine, soumises],
  );
  // Compteur anonyme (décision D7, tâche 5.2) : un document par diagnostic calculé et par onglet, ni code postal ni
  // compte ; l'écriture n'est pas attendue, son échec ne change rien à l'affichage
  useEffect(() => {
    if (resultat && soumises)
      void compterDiagnostic({
        type: soumises.type,
        statut: soumises.statut,
        region: resultat.region,
        trouves: resultat.total,
      });
  }, [resultat, soumises]);

  useEffect(() => {
    if (essaiCp > 0 && erreurCp) champCp.current?.focus();
  }, [essaiCp, erreurCp]);

  useEffect(() => {
    if (resultat) titreResultat.current?.focus();
  }, [resultat]);

  const voir = (e: FormEvent) => {
    e.preventDefault();
    const cp = codePostal.trim();
    if (!/^\d{5}$/.test(cp)) {
      setErreurCp(CP_INVALIDE);
      setSoumises(null);
      setEssaiCp((n) => n + 1);
      return;
    }
    setErreurCp('');
    setSoumises({ type, statut, codePostal: cp });
  };

  return (
    <div data-diagnostic className="bg-white rounded-lg shadow-md p-6 max-w-4xl mx-auto text-left">
      {lecture.etat === 'echec' ? (
        <>
          <p className="text-gray-700">{INDISPONIBLE}</p>
          <ActionsCompte reponses={null} total={0} />
        </>
      ) : (
        <>
          <form onSubmit={voir} className="grid md:grid-cols-3 gap-4 items-start">
            <div className="w-full">
              <label htmlFor={idType} className="block text-sm font-medium text-gray-700 mb-1">
                Type d'établissement<span className="text-error-600 ml-1">*</span>
              </label>
              <select
                id={idType}
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="input-field"
                required
              >
                <option value="">Sélectionnez une option</option>
                {TYPES_ETABLISSEMENT.map((g) => (
                  <optgroup key={g.groupe} label={g.groupe}>
                    {g.options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <Select
              label="Statut de la structure"
              value={statut}
              onChange={(e) => setStatut(e.target.value)}
              options={FORMES_JURIDIQUES}
              required
            />
            <Input
              ref={champCp}
              label="Code postal de l'établissement"
              value={codePostal}
              onChange={(e) => setCodePostal(e.target.value)}
              maxLength={5}
              inputMode="numeric"
              autoComplete="postal-code"
              helperText="Il sert à trouver votre région. Il n'est pas enregistré."
              error={erreurCp}
            />
            <div className="md:col-span-3">
              <Button type="submit" loading={lecture.etat === 'en-cours' && soumises !== null}>
                Voir mes appels
              </Button>
            </div>
          </form>
          {resultat && soumises && vitrine && (
            <Resultat r={resultat} reponses={soumises} publieLe={vitrine.publieLe} titreRef={titreResultat} />
          )}
        </>
      )}
    </div>
  );
}
