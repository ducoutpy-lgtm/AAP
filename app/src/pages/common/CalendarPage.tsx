import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, getDocs, Timestamp } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { AAP } from '../../types';
import { getDaysUntilDeadline, urgenceEcheance, type UrgenceEcheance } from '../../utils/deadline';
import { bornesMoisCloture, formatDateCloture, memeJourCloture } from '../../utils/datesCloture';
import { visiblePubliquement } from '../../utils/relecture';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react';
import {
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  format,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  startOfWeek,
  endOfWeek,
} from 'date-fns';
import { fr } from 'date-fns/locale';
import { MessageErreur } from '../../components/ui/MessageErreur';
import { activableAuClavier } from '../../utils/clavier';

interface DeadlineEvent {
  id: string;
  title: string;
  deadline: Date;
  type: 'aap' | 'application';
  urgency: UrgenceEcheance;
}

export default function CalendarPage() {
  const navigate = useNavigate();
  const { currentUser, userProfile } = useAuth();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [events, setEvents] = useState<DeadlineEvent[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [erreurChargement, setErreurChargement] = useState(false);

  // Valeurs du profil lues par le chargement plutôt que l'objet entier : son identité change à chaque relecture du profil
  // (refreshUserProfile) et relancerait la lecture des échéances sans raison (règle react-hooks/exhaustive-deps
  // rétablie, point 16 du plan niveau A)
  const profilCharge = !!userProfile;
  const typeCompte = userProfile?.userType;

  // Fonction mémorisée : elle ne change qu'avec le compte, le profil ou le mois affiché, ce qui relance l'effet
  // ci-dessous au bon moment et jamais à chaque rendu
  const loadEvents = useCallback(async () => {
    setErreurChargement(false);
    if (!currentUser || !profilCharge) return;

    try {
      const eventsData: DeadlineEvent[] = [];

      // Load AAPs deadlines (for porteurs)
      if (typeCompte === 'porteur') {
        // Clôtures du mois affiché lues en jours UTC (constat 4 de la relecture, 2026-11-25) : à l'ouest de Greenwich,
        // les bornes locales écartaient les appels qui clôturent le 1er du mois
        const { debut: start, fin: end } = bornesMoisCloture(currentMonth);

        // Contrainte de validation exigée par la règle de lecture des listes (question 49, 2026-11-26)
        const aapsQuery = query(
          collection(db, 'aap'),
          where('status', '==', 'published'),
          where('validation.statut', '==', 'validee'),
          where('deadline', '>=', Timestamp.fromDate(start)),
          where('deadline', '<=', Timestamp.fromDate(end)),
        );

        const snapshot = await getDocs(aapsQuery);
        snapshot.docs.forEach((doc) => {
          const aap = doc.data() as AAP;
          if (!aap.deadline) return; // appel sans date de clôture : pas d'échéance à afficher (deadline nullable depuis le lot 0)
          // Mêmes fiches que la recherche : une fiche non contrôlée n'est pas visible des candidats (corrections-relecture 3.3)
          if (!visiblePubliquement(aap)) return;
          const deadline = aap.deadline instanceof Date ? aap.deadline : aap.deadline.toDate();

          eventsData.push({
            id: doc.id,
            title: aap.title,
            deadline,
            type: 'aap',
            urgency: urgenceEcheance(getDaysUntilDeadline(deadline) ?? 0),
          });
        });
      }

      // Load application deadlines (for financeurs)
      if (typeCompte === 'financeur') {
        const { debut: start, fin: end } = bornesMoisCloture(currentMonth);

        const aapsQuery = query(
          collection(db, 'aap'),
          where('financeurId', '==', currentUser.uid),
          where('status', '==', 'published'),
          where('deadline', '>=', Timestamp.fromDate(start)),
          where('deadline', '<=', Timestamp.fromDate(end)),
        );

        const snapshot = await getDocs(aapsQuery);
        snapshot.docs.forEach((doc) => {
          const aap = doc.data() as AAP;
          if (!aap.deadline) return; // appel sans date de clôture : pas d'échéance à afficher
          const deadline = aap.deadline instanceof Date ? aap.deadline : aap.deadline.toDate();

          eventsData.push({
            id: doc.id,
            title: `Deadline: ${aap.title}`,
            deadline,
            type: 'aap',
            urgency: urgenceEcheance(getDaysUntilDeadline(deadline) ?? 0),
          });
        });
      }

      setEvents(eventsData);
    } catch (err) {
      console.error('Événements du calendrier non chargés :', err);
      setErreurChargement(true);
    } finally {
      setLoading(false);
    }
  }, [currentUser, profilCharge, typeCompte, currentMonth]);

  useEffect(() => {
    if (currentUser) {
      loadEvents();
    }
  }, [currentUser, loadEvents]);

  const getDaysInMonth = () => {
    const start = startOfWeek(startOfMonth(currentMonth), { locale: fr });
    const end = endOfWeek(endOfMonth(currentMonth), { locale: fr });
    return eachDayOfInterval({ start, end });
  };

  // Une case (jour local) porte les clôtures de ce jour du calendrier (jour UTC), outre-mer compris
  const getEventsForDate = (date: Date): DeadlineEvent[] => {
    return events.filter((event) => memeJourCloture(event.deadline, date));
  };

  // Fonds des étiquettes, écrites en blanc : teintes à 4,5:1 au moins (rouge 600, ambre 700, bleu 600, gris 500 ;
  // relecture du 2026-11-29, les teintes 500 et le gris 400 donnaient 2,15 à 3,76:1)
  const getUrgencyColor = (urgency: DeadlineEvent['urgency']): string => {
    switch (urgency) {
      case 'high':
        return 'bg-error-600';
      case 'medium':
        return 'bg-warning-700';
      case 'low':
        return 'bg-primary-600';
      case 'passee':
        return 'bg-gray-500';
    }
  };

  const days = getDaysInMonth();
  const weekDays = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

  // Lecture en échec : message et « Réessayer » au lieu d'une page vide (plan niveau A, lot 3.1)
  if (erreurChargement) return <MessageErreur onReessayer={loadEvents} />;
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Chargement du calendrier...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <CalendarIcon className="h-8 w-8 text-primary-600" />
            <h1 className="text-3xl font-bold text-gray-900">Calendrier des Deadlines</h1>
          </div>
          <p className="text-gray-600">Suivez toutes les dates limites de vos AAP</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Calendar */}
          <div className="lg:col-span-2">
            <Card className="p-6">
              {/* Month navigation */}
              <div className="flex items-center justify-between mb-6">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                  aria-label="Mois précédent"
                >
                  <ChevronLeft className="h-5 w-5" />
                </Button>
                <h2 className="text-xl font-semibold text-gray-900">
                  {format(currentMonth, 'MMMM yyyy', { locale: fr })}
                </h2>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                  aria-label="Mois suivant"
                >
                  <ChevronRight className="h-5 w-5" />
                </Button>
              </div>

              {/* Week days */}
              <div className="grid grid-cols-7 gap-2 mb-2">
                {weekDays.map((day) => (
                  <div key={day} className="text-center text-sm font-medium text-gray-600 py-2">
                    {day}
                  </div>
                ))}
              </div>

              {/* Calendar grid */}
              <div className="grid grid-cols-7 gap-2">
                {days.map((day, index) => {
                  const dayEvents = getEventsForDate(day);
                  const isCurrentMonth = isSameMonth(day, currentMonth);
                  const isToday = isSameDay(day, new Date());
                  const isSelected = selectedDate && isSameDay(day, selectedDate);

                  return (
                    <div
                      key={index}
                      onClick={() => setSelectedDate(day)}
                      {...activableAuClavier(() => setSelectedDate(day))}
                      className={`min-h-[80px] p-2 border rounded-lg cursor-pointer transition-colors ${
                        !isCurrentMonth
                          ? 'bg-gray-50 text-gray-500'
                          : isSelected
                            ? 'bg-primary-50 border-primary-500'
                            : isToday
                              ? 'bg-blue-50 border-blue-500'
                              : 'bg-white hover:bg-gray-50'
                      }`}
                    >
                      <div className={`text-sm font-medium mb-1 ${isToday ? 'text-blue-600' : 'text-gray-900'}`}>
                        {format(day, 'd')}
                      </div>
                      <div className="space-y-1">
                        {dayEvents.slice(0, 2).map((event) => (
                          <div
                            key={event.id}
                            className={`text-xs px-1 py-0.5 rounded ${getUrgencyColor(event.urgency)} text-white truncate`}
                          >
                            {event.title}
                          </div>
                        ))}
                        {dayEvents.length > 2 && <div className="text-xs text-gray-600">+{dayEvents.length - 2}</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Events sidebar */}
          <div className="space-y-4">
            {/* Legend */}
            <Card className="p-4">
              <h3 className="text-sm font-semibold text-gray-900 mb-3">Légende</h3>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded bg-error-600"></div>
                  <span className="text-sm text-gray-600">Urgent (≤ 7 jours)</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded bg-warning-700"></div>
                  <span className="text-sm text-gray-600">Bientôt (≤ 30 jours)</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded bg-primary-600"></div>
                  <span className="text-sm text-gray-600">À venir (&gt; 30 jours)</span>
                </div>
              </div>
            </Card>

            {/* Selected date events */}
            {selectedDate && (
              <Card className="p-4">
                <h3 className="text-sm font-semibold text-gray-900 mb-3">
                  {format(selectedDate, 'dd MMMM yyyy', { locale: fr })}
                </h3>
                {getEventsForDate(selectedDate).length === 0 ? (
                  <p className="text-sm text-gray-500">Aucun événement</p>
                ) : (
                  <div className="space-y-2">
                    {getEventsForDate(selectedDate).map((event) => (
                      <div
                        key={event.id}
                        onClick={() => navigate(`/aap/${event.id}`)}
                        {...activableAuClavier(() => navigate(`/aap/${event.id}`))}
                        className="p-2 border rounded hover:bg-gray-50 cursor-pointer"
                      >
                        <div className="flex items-start gap-2">
                          <div className={`w-2 h-2 rounded-full mt-1.5 ${getUrgencyColor(event.urgency)}`}></div>
                          {/* Pas d'heure : une clôture désigne un jour (minuit UTC), son heure locale tombait la veille
                              outre-mer, « 20:00 » en Martinique (relecture du 2026-11-25) */}
                          <div className="flex-1">
                            <p className="text-sm font-medium text-gray-900">{event.title}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            )}

            {/* Upcoming urgent deadlines */}
            <Card className="p-4 bg-error-50 border-error-200">
              <div className="flex items-center gap-2 mb-3">
                <AlertCircle className="h-5 w-5 text-error-600" />
                <h3 className="text-sm font-semibold text-error-900">Deadlines urgentes</h3>
              </div>
              <div className="space-y-2">
                {events
                  .filter((e) => e.urgency === 'high')
                  .slice(0, 5)
                  .map((event) => (
                    <div
                      key={event.id}
                      onClick={() => navigate(`/aap/${event.id}`)}
                      {...activableAuClavier(() => navigate(`/aap/${event.id}`))}
                      className="p-2 bg-white border border-error-200 rounded hover:shadow cursor-pointer"
                    >
                      <p className="text-sm font-medium text-gray-900 truncate">{event.title}</p>
                      <p className="text-xs text-error-600">
                        {formatDateCloture(event.deadline, { day: '2-digit', month: 'short', year: 'numeric' })}
                      </p>
                    </div>
                  ))}
                {events.filter((e) => e.urgency === 'high').length === 0 && (
                  <p className="text-sm text-error-800">Aucune deadline urgente</p>
                )}
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
