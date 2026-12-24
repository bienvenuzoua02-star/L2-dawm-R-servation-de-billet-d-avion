import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CreditCard, Printer, XCircle } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import {
  type AppNotification,
  type AppUser,
  type Booking,
  bookingStatusLabel,
  formatDateFr,
  formatTimeFr,
  statusTextClass,
} from '../types';
import { formatFCFA } from '../shared/chadAirports';

interface ClientSpaceViewProps {
  user: AppUser;
  initialTab?: 'bookings' | 'notifications' | 'profile';
  onUserUpdated: (user: AppUser) => void;
  onOpenTicket: (booking: Booking) => void;
  onResumePayment: (booking: Booking) => void;
  onNotificationsChanged: () => void;
}

export function ClientSpaceView({
  user,
  initialTab = 'bookings',
  onUserUpdated,
  onOpenTicket,
  onResumePayment,
  onNotificationsChanged,
}: ClientSpaceViewProps) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<'bookings' | 'notifications' | 'profile'>(initialTab);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const selectTab = (next: 'bookings' | 'notifications' | 'profile') => {
    setTab(next);
    navigate(
      next === 'bookings'
        ? '/mes-reservations'
        : next === 'notifications'
          ? '/mes-reservations/notifications'
          : '/mes-reservations/profil',
    );
  };

  const [nom, setNom] = useState(user.nom);
  const [prenom, setPrenom] = useState(user.prenom);
  const [telephone, setTelephone] = useState(user.telephone);
  const [savingProfile, setSavingProfile] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [bRes, nRes] = await Promise.all([
        authFetch('/api/bookings/my'),
        authFetch('/api/notifications'),
      ]);
      const [bData, nData] = await Promise.all([bRes.json(), nRes.json()]);
      if (bRes.ok) setBookings(bData.bookings ?? []);
      if (nRes.ok) setNotifications(nData.notifications ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    setNom(user.nom);
    setPrenom(user.prenom);
    setTelephone(user.telephone);
  }, [user]);

  const handleCancelBooking = async (reference: string) => {
    setError('');
    setMessage('');
    try {
      const res = await authFetch(`/api/bookings/${encodeURIComponent(reference)}/cancel`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Impossible d’annuler la réservation.');
      setMessage(`Réservation ${reference} annulée.`);
      await loadData();
      onNotificationsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’annulation.');
    }
  };

  const handleMarkAllRead = async () => {
    await authFetch('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, lue: true })));
    onNotificationsChanged();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setError('');
    setMessage('');
    try {
      const res = await authFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          nom,
          prenom,
          telephone,
          dateNaissance: user.dateNaissance,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur lors de la sauvegarde.');
      onUserUpdated(data.user);
      setMessage('Profil mis à jour.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setSavingProfile(false);
    }
  };

  const unreadCount = notifications.filter((n) => !n.lue).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1D3A] tracking-tight">
          Espace client
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          {user.prenom || user.nom ? `${user.prenom} ${user.nom} · ` : ''}
          {user.email} · Rôle : {user.role === 'admin' ? 'Administrateur' : user.role === 'agent' ? 'Agent' : 'Client'}
        </p>
      </div>

      {/* Segmented Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit mb-8">
        <button
          type="button"
          onClick={() => selectTab('bookings')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'bookings' ? 'bg-white text-[#0B1D3A] shadow-sm' : 'text-slate-600 hover:text-[#0B1D3A]'
          }`}
        >
          Mes réservations ({bookings.length})
        </button>
        <button
          type="button"
          onClick={() => selectTab('notifications')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'notifications' ? 'bg-white text-[#0B1D3A] shadow-sm' : 'text-slate-600 hover:text-[#0B1D3A]'
          }`}
        >
          Notifications{unreadCount > 0 ? ` (${unreadCount})` : ''}
        </button>
        <button
          type="button"
          onClick={() => selectTab('profile')}
          className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
            tab === 'profile' ? 'bg-white text-[#0B1D3A] shadow-sm' : 'text-slate-600 hover:text-[#0B1D3A]'
          }`}
        >
          Mon profil
        </button>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          {error}
        </div>
      )}
      {message && (
        <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800">
          {message}
        </div>
      )}

      {tab === 'bookings' && (
        <div className="space-y-4">
          {loading ? (
            <div className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ) : bookings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-sm font-medium text-[#0B1D3A]">
                Vous n’avez encore aucune réservation.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Recherchez un vol intérieur au Tchad pour effectuer votre première réservation.
              </p>
            </div>
          ) : (
            bookings.map((b) => (
              <article
                key={b.id}
                className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-[#0B1D3A]">
                        {b.reference}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={statusTextClass(b.statut)}>
                        {bookingStatusLabel(b.statut)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Réservé le {formatDateFr(b.dateReservation)}</span>
                    </div>
                    {b.vol && (
                      <h2 className="text-lg font-bold text-[#0B1D3A] mt-1">
                        {b.vol.aeroportDepart?.ville} → {b.vol.aeroportArrivee?.ville}{' '}
                        <span className="font-mono text-sm font-medium text-slate-500">
                          {b.vol.numeroVol}
                        </span>
                      </h2>
                    )}
                    {b.vol && (
                      <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                        {formatDateFr(b.vol.departDatetime)} · {formatTimeFr(b.vol.departDatetime)} –{' '}
                        {formatTimeFr(b.vol.arriveeDatetime)} · {b.nombrePassagers} passager(s)
                      </div>
                    )}
                  </div>
                  <div className="sm:text-right">
                    <div className="font-mono text-lg font-bold text-[#0B1D3A] tabular-nums">
                      {formatFCFA(b.montantTotal)}
                    </div>
                    <div className="text-xs text-slate-500">
                      {b.billets.length} billet(s) émis
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {b.statut === 'en_attente' && (
                    <button
                      type="button"
                      onClick={() => onResumePayment(b)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E4D92] hover:bg-[#0B1D3A] rounded-lg cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      Payer maintenant
                    </button>
                  )}
                  {b.billets.length > 0 && b.statut === 'confirmee' && (
                    <button
                      type="button"
                      onClick={() => onOpenTicket(b)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B1D3A] hover:bg-[#0E4D92] rounded-lg cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Voir / Imprimer billets
                    </button>
                  )}
                  {(b.statut === 'en_attente' || b.statut === 'confirmee') && (
                    <button
                      type="button"
                      onClick={() => handleCancelBooking(b.reference)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Annuler
                    </button>
                  )}
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {tab === 'notifications' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0B1D3A]">Messages et alertes</h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-xs font-semibold text-[#0E4D92] hover:underline cursor-pointer"
              >
                Tout marquer comme lu
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">Aucune notification.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`px-6 py-4 ${n.lue ? 'bg-white' : 'bg-[#0E4D92]/[0.03]'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-[#0B1D3A]">{n.titre}</div>
                    <span className="text-xs text-slate-400">{formatDateFr(n.createdAt)}</span>
                  </div>
                  <p className="text-sm text-slate-600 mt-1">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-slate-200 rounded-xl p-6 max-w-xl space-y-4"
        >
          <h2 className="text-lg font-semibold text-[#0B1D3A]">Mes informations personnelles</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nom</label>
              <input
                type="text"
                required
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Prénom</label>
              <input
                type="text"
                required
                value={prenom}
                onChange={(e) => setPrenom(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Adresse e-mail</label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 text-slate-500 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Téléphone</label>
              <input
                type="tel"
                required
                value={telephone}
                onChange={(e) => setTelephone(e.target.value)}
                placeholder="+235 66 00 00 00"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Date de naissance (18+ vérifié)
              </label>
              <input
                type="date"
                disabled
                value={user.dateNaissance}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 text-slate-500 rounded-lg"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0E4D92] hover:bg-[#0B1D3A] disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {savingProfile ? 'Enregistrement...' : 'Enregistrer les modifications'}
          </button>
        </form>
      )}
    </div>
  );
}
