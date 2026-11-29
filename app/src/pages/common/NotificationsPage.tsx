import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, orderBy, getDocs, doc, updateDoc, deleteDoc, Timestamp } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Bell, Check, Trash2, Filter, MessageSquare, FileText, AlertCircle, TrendingUp } from 'lucide-react';
import { MessageErreur } from '../../components/ui/MessageErreur';
import { annoncer } from '../../utils/annonces';
import type { Notification } from '../../types';

// Notification lue dans Firestore (point 14, tâche 4.1) : le type partagé, avec l'identifiant du document et la date
// telle que Firestore la rend à la lecture (Timestamp), au lieu d'une interface locale du même nom
type NotificationLue = Notification & { id: string; createdAt: Timestamp };

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [notifications, setNotifications] = useState<NotificationLue[]>([]);
  const [loading, setLoading] = useState(true);
  const [erreurChargement, setErreurChargement] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  // Lecture mémorisée par compte : l'effet ci-dessous ne la relance qu'au changement de compte, jamais à chaque rendu
  const loadNotifications = useCallback(async () => {
    setErreurChargement(false);
    if (!currentUser) return;

    try {
      const notificationsQuery = query(
        collection(db, 'notifications'),
        where('userId', '==', currentUser.uid),
        orderBy('createdAt', 'desc'),
      );

      const snapshot = await getDocs(notificationsQuery);
      const notificationsData = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as NotificationLue[];

      setNotifications(notificationsData);
    } catch (err) {
      console.error('Notifications non chargées :', err);
      setErreurChargement(true);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    if (currentUser) {
      loadNotifications();
    }
  }, [currentUser, loadNotifications]);

  // Liste affichée dérivée des notifications et du filtre (useMemo) au lieu d'un second état recopié par un effet
  const filteredNotifications = useMemo(
    () => (filter === 'unread' ? notifications.filter((n) => !n.read) : notifications),
    [filter, notifications],
  );

  const markAsRead = async (notificationId: string) => {
    try {
      await updateDoc(doc(db, 'notifications', notificationId), {
        read: true,
      });

      setNotifications(notifications.map((n) => (n.id === notificationId ? { ...n, read: true } : n)));
    } catch (err) {
      console.error('Notification non marquée lue :', err);
    }
  };

  const markAllAsRead = async () => {
    try {
      const unreadNotifications = notifications.filter((n) => !n.read);

      await Promise.all(unreadNotifications.map((n) => updateDoc(doc(db, 'notifications', n.id), { read: true })));

      setNotifications(notifications.map((n) => ({ ...n, read: true })));
    } catch (err) {
      console.error('Notifications non marquées lues :', err);
    }
  };

  // Suppression en base (relecture du plan niveau A, 2026-11-25) : la corbeille ne retirait la notification que de
  // l'écran, elle revenait au rechargement. La règle Firestore autorise la suppression au destinataire ; la notification
  // ne quitte l'écran qu'une fois supprimée.
  const deleteNotification = async (notificationId: string) => {
    try {
      await deleteDoc(doc(db, 'notifications', notificationId));
      setNotifications((courantes) => courantes.filter((n) => n.id !== notificationId));
    } catch (err) {
      console.error('Notification non supprimée :', err);
      annoncer("La notification n'a pas pu être supprimée : réessayez dans un instant.", 'erreur');
    }
  };

  const handleNotificationClick = async (notification: NotificationLue) => {
    if (!notification.read) {
      await markAsRead(notification.id);
    }

    if (notification.actionUrl) {
      navigate(notification.actionUrl);
    }
  };

  const getNotificationIcon = (type: NotificationLue['type']) => {
    switch (type) {
      case 'new_message':
        return <MessageSquare className="h-5 w-5 text-primary-600" />;
      case 'new_aap':
        return <FileText className="h-5 w-5 text-green-600" />;
      case 'status_change':
        return <TrendingUp className="h-5 w-5 text-blue-600" />;
      case 'deadline_reminder':
        return <AlertCircle className="h-5 w-5 text-warning-600" />;
      default:
        return <Bell className="h-5 w-5 text-gray-600" />;
    }
  };

  const getTypeLabel = (type: NotificationLue['type']): string => {
    const labels = {
      system: 'Système',
      new_aap: 'Nouvel AAP',
      new_message: 'Message',
      status_change: 'Changement de statut',
      deadline_reminder: 'Rappel deadline',
    };
    return labels[type];
  };

  const formatDate = (timestamp: Timestamp): string => {
    const date = timestamp.toDate();
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "À l'instant";
    if (diffMins < 60) return `Il y a ${diffMins} min`;
    if (diffHours < 24) return `Il y a ${diffHours}h`;
    if (diffDays < 7) return `Il y a ${diffDays}j`;

    return date.toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    });
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Lecture en échec : message et « Réessayer » au lieu d'une page vide (plan niveau A, lot 3.1)
  if (erreurChargement) return <MessageErreur onReessayer={loadNotifications} />;
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Chargement des notifications...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Notifications</h1>
              <p className="text-gray-600">
                {unreadCount > 0 ? (
                  <>
                    <span className="font-semibold text-primary-600">{unreadCount}</span> notification
                    {unreadCount > 1 ? 's' : ''} non lue{unreadCount > 1 ? 's' : ''}
                  </>
                ) : (
                  'Toutes vos notifications sont lues'
                )}
              </p>
            </div>
            {unreadCount > 0 && (
              <Button onClick={markAllAsRead} size="sm">
                <Check className="h-4 w-4 mr-2" />
                Tout marquer comme lu
              </Button>
            )}
          </div>

          {/* Filters */}
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <Filter className="h-5 w-5 text-gray-400" />
              <Button variant={filter === 'all' ? 'primary' : 'secondary'} size="sm" onClick={() => setFilter('all')}>
                Toutes ({notifications.length})
              </Button>
              <Button
                variant={filter === 'unread' ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setFilter('unread')}
              >
                Non lues ({unreadCount})
              </Button>
            </div>
          </Card>
        </div>

        {/* Notifications list */}
        {filteredNotifications.length === 0 ? (
          <Card className="p-12 text-center">
            <Bell className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              {filter === 'unread' ? 'Aucune notification non lue' : 'Aucune notification'}
            </h3>
            <p className="text-gray-600">
              {filter === 'unread'
                ? 'Toutes vos notifications sont à jour !'
                : "Vous n'avez pas encore de notifications."}
            </p>
          </Card>
        ) : (
          <div className="space-y-2">
            {filteredNotifications.map((notification) => (
              // Carte sans rôle de bouton (note du 2026-11-29, constat 10) : le bouton du titre la couvre
              // (after:absolute), « Marquer comme lue » et la corbeille passent au-dessus (relative z-10)
              <Card
                key={notification.id}
                className={`relative p-4 transition-all hover:shadow-md ${
                  !notification.read ? 'bg-blue-50 border-l-4 border-l-primary-600' : ''
                }`}
              >
                <div className="flex items-start gap-4">
                  {/* Icon */}
                  <div className="flex-shrink-0 mt-1">{getNotificationIcon(notification.type)}</div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <h3
                          className={`text-sm font-semibold ${!notification.read ? 'text-gray-900' : 'text-gray-700'}`}
                        >
                          <button
                            type="button"
                            onClick={() => handleNotificationClick(notification)}
                            className="text-left after:absolute after:inset-0"
                          >
                            {notification.title}
                          </button>
                        </h3>
                        {!notification.read && (
                          <span className="flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-2 w-2 rounded-full bg-primary-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-primary-600"></span>
                          </span>
                        )}
                      </div>
                      <Badge variant="gray" className="ml-2">
                        {getTypeLabel(notification.type)}
                      </Badge>
                    </div>

                    <p className="text-sm text-gray-600 mb-2">{notification.message}</p>

                    <div className="flex items-center justify-between">
                      <span className="text-xs text-gray-600">{formatDate(notification.createdAt)}</span>

                      <div className="flex items-center gap-2">
                        {!notification.read && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="relative z-10"
                            onClick={() => markAsRead(notification.id)}
                            aria-label={`Marquer comme lue la notification « ${notification.title} »`}
                          >
                            <Check className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="relative z-10"
                          onClick={() => deleteNotification(notification.id)}
                          aria-label={`Supprimer la notification « ${notification.title} »`}
                        >
                          <Trash2 className="h-4 w-4 text-error-500" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
