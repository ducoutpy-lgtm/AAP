// Page Testeurs de l'administration (jour 4 du plan MVP, changement suivi-testeurs, 2026-10-21) : qui utilise
// l'application et ce que chacun y fait, d'après la collection journal.
import { Fragment, useEffect, useState } from 'react';
import { collection, getCountFromServer, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { MessageCircle, Users } from 'lucide-react';
import { db } from '../../config/firebase';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import type { User, UserType } from '../../types';
import { enDate } from '../../utils/dates';
import {
  chiffresDepuis,
  dateLigne,
  LIBELLES_ACTIONS,
  resumerParCompte,
  type CompteSuivi,
  type LigneJournal,
  type ResumeCompte,
} from '../../utils/journal';
import { dateRetour, lesPlusRecents, LIBELLES_TYPES_RETOUR, type Retour } from '../../utils/retours';
import { messageErreur } from '../../utils/erreurs';
import { activableAuClavier } from '../../utils/clavier';

const ROLES: Record<UserType, string> = { porteur: 'Candidat', financeur: 'Financeur', admin: 'Administrateur' };
const dateFr = (d: Date | null) => (d ? d.toLocaleDateString('fr-FR') : '-');
const dateHeureFr = (d: Date) =>
  d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const s = (n: number) => (n > 1 ? 's' : '');
// Quota de lectures (note du 2026-11-29, constat 4) : le détail du journal porte sur les LIMITE_JOURNAL dernières
// actions ; le total est un comptage (une lecture par tranche de 1 000 documents), et la page signale la fenêtre quand
// elle ne contient pas tout.
const LIMITE_JOURNAL = 1000;
const SEPT_JOURS = 7 * 24 * 3600 * 1000;

// Ligne des diagnostics de l'accueil (diagnostic-public, tâche 5.2) : pas de pourcentage sans diagnostic
function ligneDiagnostics(c: { tous: number; sansResultat: number }, apresDiagnostic: number): string {
  const part =
    c.tous > 0 ? `, dont ${c.sansResultat} sans résultat (${Math.round((c.sansResultat / c.tous) * 100)} %)` : '';
  const comptes = `${apresDiagnostic} compte${s(apresDiagnostic)} créé${s(apresDiagnostic)} après un diagnostic`;
  return `${c.tous} diagnostic${s(c.tous)} de l'accueil${part} · ${comptes}`;
}

export default function TesteursPage() {
  const [resumes, setResumes] = useState<ResumeCompte[]>([]);
  const [journal, setJournal] = useState<LigneJournal[]>([]);
  const [journalTotal, setJournalTotal] = useState(0);
  const [retours, setRetours] = useState<Retour[]>([]);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [diagnostics, setDiagnostics] = useState<{ tous: number; sansResultat: number } | null>(null);
  const [apresDiagnostic, setApresDiagnostic] = useState(0);

  useEffect(() => {
    (async () => {
      try {
        // Compteur anonyme des diagnostics (diagnostic-public, D7) : comptage par agrégat, une lecture facturée par
        // tranche de 1 000 documents au lieu d'une par diagnostic (quota de 50 000 lectures par jour épuisé le
        // 2026-11-26). Échec isolé : une règle diagnostics pas encore en ligne ne doit pas vider toute la page.
        const collectionDiagnostics = collection(db, 'diagnostics');
        const comptesDiagnostics = Promise.all([
          getCountFromServer(collectionDiagnostics),
          getCountFromServer(query(collectionDiagnostics, where('trouves', '==', 0))),
        ]).then(
          ([tous, sansResultat]) => ({ tous: tous.data().count, sansResultat: sansResultat.data().count }),
          (err) => {
            console.error('Compteur des diagnostics non chargé :', err);
            return null;
          },
        );
        const [utilisateurs, porteurs, financeurs, lignes, totalJournal, avis, compteDiagnostics] = await Promise.all([
          getDocs(collection(db, 'users')),
          getDocs(collection(db, 'porteurProfiles')),
          getDocs(collection(db, 'financeurProfiles')),
          getDocs(query(collection(db, 'journal'), orderBy('le', 'desc'), limit(LIMITE_JOURNAL))),
          getCountFromServer(collection(db, 'journal')),
          getDocs(query(collection(db, 'retours'), orderBy('le', 'desc'), limit(200))),
          comptesDiagnostics,
        ]);
        setDiagnostics(compteDiagnostics);
        // Comptes créés après un diagnostic : marque d'origine du profil (décision D6), écrite par l'intégration
        setApresDiagnostic(porteurs.docs.filter((d) => d.data().origine === 'diagnostic').length);
        setRetours(lesPlusRecents(avis.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Retour, 'id'>) }))));
        const structures = new Map<string, string>();
        porteurs.docs.forEach((d) => structures.set(d.id, d.data().structureName ?? ''));
        financeurs.docs.forEach((d) => structures.set(d.id, d.data().organisationName ?? ''));
        const comptes: CompteSuivi[] = utilisateurs.docs
          .map((d) => ({ ...(d.data() as User), uid: d.id }))
          .filter((u) => u.userType !== 'admin')
          .map((u) => ({
            uid: u.uid,
            email: u.email,
            role: u.userType,
            structure: structures.get(u.uid) ?? '',
            inscritLe: enDate(u.createdAt),
          }));
        const j = lignes.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LigneJournal, 'id'>) }));
        setJournal(j);
        setJournalTotal(totalJournal.data().count);
        setResumes(resumerParCompte(comptes, j));
      } catch (err) {
        console.error('Suivi des testeurs non chargé :', err);
        setErreur(messageErreur(err, 'Chargement impossible'));
      } finally {
        setChargement(false);
      }
    })();
  }, []);

  if (chargement) return <LoadingSpinner fullScreen />;

  const semaine = chiffresDepuis(journal, new Date(Date.now() - SEPT_JOURS));
  // Fenêtre tronquée : les chiffres de la semaine ne sont complets que si la plus ancienne ligne lue a plus de 7 jours
  const tronquee = journal.length < journalTotal;
  const semaineComplete =
    !tronquee || Math.min(...journal.map((l) => dateLigne(l).getTime())) < Date.now() - SEPT_JOURS;

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-1 flex items-center gap-2">
            <Users className="h-7 w-7 text-primary-600" />
            Testeurs
          </h1>
          <p className="text-gray-600">
            {resumes.length} compte{resumes.length > 1 ? 's' : ''} candidat ou financeur,{' '}
            {journalTotal.toLocaleString('fr-FR')} action{s(journalTotal)} journalisée{s(journalTotal)}
          </p>
          {tronquee && (
            <p className="mt-1 text-sm text-gray-600">
              Détail calculé sur les {journal.length.toLocaleString('fr-FR')} dernières actions (chiffres de la semaine
              et tableau par compte){semaineComplete ? '' : ' ; les chiffres des 7 jours sont donc incomplets'}.
            </p>
          )}
        </div>
        {erreur && (
          <div role="alert" className="mb-6 p-4 bg-error-50 border border-error-200 rounded-lg text-error-700 text-sm">
            {erreur}
          </div>
        )}

        {/* Retours des testeurs (mise-en-ligne-testeurs, 2026-10-21) : formulaire « Donner mon avis », collection retours */}
        <Card className="mb-8">
          <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <MessageCircle className="h-5 w-5 text-primary-600" />
            Retours des testeurs <span className="text-gray-500 font-normal">({retours.length})</span>
          </h2>
          {retours.length === 0 ? (
            <p className="text-gray-500">
              Aucun retour pour le moment. Les testeurs envoient le leur par « Donner mon avis » dans leur menu.
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {retours.map((r) => (
                <li key={r.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm text-gray-500 mb-1">
                    <span>{dateHeureFr(dateRetour(r))}</span>
                    <span className="text-gray-900">{r.email || r.userId}</span>
                    <Badge variant={r.role === 'financeur' ? 'primary' : 'gray'}>{ROLES[r.role]}</Badge>
                    <Badge variant={r.type === 'anomalie' ? 'error' : r.type === 'idee' ? 'success' : 'warning'}>
                      {LIBELLES_TYPES_RETOUR[r.type] ?? r.type}
                    </Badge>
                    {r.page && <span className="font-mono text-xs bg-gray-100 px-1.5 py-0.5 rounded">{r.page}</span>}
                  </div>
                  <p className="text-gray-800 whitespace-pre-line">{r.message}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-8">
          {(
            [
              ['Comptes actifs (7 jours)', semaine.comptesActifs],
              ['Connexions', semaine.connexions],
              ['Recherches', semaine.recherches],
              ['Fiches ouvertes', semaine.fiches],
              ['Candidatures', semaine.candidatures],
            ] as const
          ).map(([libelle, valeur]) => (
            <Card key={libelle} className="!p-4">
              <p className="text-sm text-gray-600">{libelle}</p>
              <p className="text-2xl font-bold text-gray-900">{valeur}</p>
            </Card>
          ))}
        </div>

        {/* Diagnostics de l'accueil : compteur anonyme, aucun diagnostic n'est relié à un compte précis */}
        <Card className="!p-4 mb-8">
          {diagnostics ? (
            <p className="text-gray-800">{ligneDiagnostics(diagnostics, apresDiagnostic)}</p>
          ) : (
            <p className="text-gray-500">Compteur des diagnostics non chargé.</p>
          )}
        </Card>

        <Card className="!p-0 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-4 py-3">Compte</th>
                <th className="px-4 py-3">Rôle</th>
                <th className="px-4 py-3">Structure</th>
                <th className="px-4 py-3">Inscrit le</th>
                <th className="px-4 py-3">Dernière connexion</th>
                <th className="px-4 py-3 text-right">Connexions</th>
                <th className="px-4 py-3 text-right">Recherches</th>
                <th className="px-4 py-3 text-right">Fiches</th>
                <th className="px-4 py-3 text-right">Candidatures</th>
                <th className="px-4 py-3 text-right">Appels</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {resumes.map((r) => (
                <Fragment key={r.uid}>
                  <tr
                    onClick={() => setOuvert(ouvert === r.uid ? null : r.uid)}
                    {...activableAuClavier(() => setOuvert(ouvert === r.uid ? null : r.uid))}
                    aria-expanded={ouvert === r.uid}
                    className={`cursor-pointer hover:bg-gray-50 ${ouvert === r.uid ? 'bg-primary-50' : ''}`}
                  >
                    <td className="px-4 py-3 text-gray-900">
                      {r.email || <span className="text-gray-600">(sans adresse)</span>}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={r.role === 'financeur' ? 'primary' : 'gray'}>{ROLES[r.role]}</Badge>
                    </td>
                    <td className="px-4 py-3 text-gray-700">{r.structure || '-'}</td>
                    <td className="px-4 py-3 text-gray-700">{dateFr(r.inscritLe)}</td>
                    <td className="px-4 py-3 text-gray-700">
                      {r.derniereConnexion ? dateHeureFr(r.derniereConnexion) : 'jamais'}
                    </td>
                    <td className="px-4 py-3 text-right">{r.connexions}</td>
                    <td className="px-4 py-3 text-right">{r.recherches}</td>
                    <td className="px-4 py-3 text-right">{r.fiches}</td>
                    <td className="px-4 py-3 text-right">{r.candidatures}</td>
                    <td className="px-4 py-3 text-right">{r.appels}</td>
                  </tr>
                  {ouvert === r.uid && (
                    <tr>
                      <td colSpan={10} className="px-6 py-4 bg-gray-50">
                        {r.dernieres.length === 0 ? (
                          <p className="text-gray-500">Aucune action journalisée pour ce compte.</p>
                        ) : (
                          <ul className="space-y-1 text-gray-700">
                            {r.dernieres.map((l, i) => (
                              <li key={l.id ?? i} className="flex gap-3">
                                <span className="text-gray-500 w-28 flex-shrink-0">{dateHeureFr(dateLigne(l))}</span>
                                <span className="font-medium w-44 flex-shrink-0">
                                  {LIBELLES_ACTIONS[l.action] ?? l.action}
                                </span>
                                <span className="truncate">{l.libelle || l.cible || ''}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
          {resumes.length === 0 && <p className="p-6 text-gray-500">Aucun compte candidat ou financeur.</p>}
        </Card>
      </div>
    </div>
  );
}
