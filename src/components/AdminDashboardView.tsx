import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ClipboardList,
  CreditCard,
  Download,
  FileText,
  MapPin,
  Plane,
  Plus,
  Printer,
  Users,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import {
  type Airport,
  type AppUser,
  type AuditLog,
  type Booking,
  type Flight,
  type Payment,
  bookingStatusLabel,
  formatDateFr,
  formatTimeFr,
  paymentMethodLabel,
  paymentStatusLabel,
  statusTextClass,
} from '../types';
import { formatFCFA } from '../shared/chadAirports';

export type AdminTab =
  | 'overview'
  | 'bookings'
  | 'flights'
  | 'payments'
  | 'airports'
  | 'users'
  | 'logs';

const ADMIN_TAB_TO_PATH: Record<AdminTab, string> = {
  overview: '/admin',
  bookings: '/admin/reservations',
  flights: '/admin/vols',
  payments: '/admin/paiements',
  airports: '/admin/reseau',
  users: '/admin/utilisateurs',
  logs: '/admin/journal',
};

interface AdminStats {
  totalBookings: number;
  confirmedBookings: number;
  cancelledBookings: number;
  openFlights: number;
  totalRevenue: number;
  issuedTickets: number;
  totalUsers: number;
  activeAirports: number;
}

interface AdminDashboardViewProps {
  user: AppUser;
  initialTab?: AdminTab;
  onOpenTicket: (booking: Booking) => void;
  onAirportsUpdated: () => void;
}

export function AdminDashboardView({
  user,
  initialTab = 'overview',
  onOpenTicket,
  onAirportsUpdated,
}: AdminDashboardViewProps) {
  const isAdmin = user.role === 'admin';
  const navigate = useNavigate();
  const [tab, setTab] = useState<AdminTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const selectTab = (next: AdminTab) => {
    setTab(next);
    navigate(ADMIN_TAB_TO_PATH[next]);
  };

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [recentBookings, setRecentBookings] = useState<Booking[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [airports, setAirports] = useState<Airport[]>([]);
  const [usersList, setUsersList] = useState<AppUser[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);

  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('tous');

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  // Create Flight form
  const [showFlightForm, setShowFlightForm] = useState(false);
  const [newNumeroVol, setNewNumeroVol] = useState('');
  const [newDepartId, setNewDepartId] = useState('');
  const [newArriveeId, setNewArriveeId] = useState('');
  const [newDepartDt, setNewDepartDt] = useState('');
  const [newArriveeDt, setNewArriveeDt] = useState('');
  const [newClasse, setNewClasse] = useState<'Économique' | 'Affaires'>('Économique');
  const [newAppareil, setNewAppareil] = useState('ATR 72-600');
  const [newCapacite, setNewCapacite] = useState(68);
  const [newTarif, setNewTarif] = useState(65000);

  const loadTab = async (target: AdminTab) => {
    setLoading(true);
    setError('');
    try {
      if (target === 'overview') {
        const res = await authFetch('/api/admin/stats');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setStats(data.stats);
        setRecentBookings(data.recentBookings ?? []);
      } else if (target === 'bookings') {
        const qs = new URLSearchParams();
        if (bookingSearch) qs.set('search', bookingSearch);
        if (bookingStatusFilter !== 'tous') qs.set('statut', bookingStatusFilter);
        const res = await authFetch(`/api/admin/bookings?${qs.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setBookings(data.bookings ?? []);
      } else if (target === 'flights') {
        const [fRes, aRes] = await Promise.all([
          authFetch('/api/admin/flights'),
          authFetch('/api/admin/airports'),
        ]);
        const [fData, aData] = await Promise.all([fRes.json(), aRes.json()]);
        if (fRes.ok) setFlights(fData.flights ?? []);
        if (aRes.ok) setAirports(aData.airports ?? []);
      } else if (target === 'payments') {
        const res = await authFetch('/api/admin/payments');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setPayments(data.payments ?? []);
      } else if (target === 'airports') {
        const res = await authFetch('/api/admin/airports');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setAirports(data.airports ?? []);
      } else if (target === 'users' && isAdmin) {
        const res = await authFetch('/api/admin/users');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setUsersList(data.users ?? []);
      } else if (target === 'logs') {
        const res = await authFetch('/api/admin/audit-logs');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setLogs(data.logs ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTab(tab);
  }, [tab]);

  const handleExportCsv = async () => {
    setError('');
    try {
      const res = await authFetch('/api/admin/export/bookings.csv');
      if (!res.ok) throw new Error('Échec de l’export CSV.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'reservations-air-royal-du-tchad.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’export.');
    }
  };

  const handleUpdateBookingStatus = async (
    id: number,
    statut: 'confirmee' | 'annulee' | 'remboursee',
  ) => {
    setError('');
    setNotice('');
    try {
      const res = await authFetch(`/api/admin/bookings/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ statut }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setNotice(`Réservation ${data.booking.reference} mise à jour (${bookingStatusLabel(statut)}).`);
      await loadTab(tab);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleCreateFlight = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await authFetch('/api/admin/flights', {
        method: 'POST',
        body: JSON.stringify({
          numeroVol: newNumeroVol,
          aeroportDepartId: Number(newDepartId),
          aeroportArriveeId: Number(newArriveeId),
          departDatetime: newDepartDt,
          arriveeDatetime: newArriveeDt,
          classe: newClasse,
          appareil: newAppareil,
          capacite: Number(newCapacite),
          tarif: Number(newTarif),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setNotice(`Vol ${data.flight.numeroVol} créé avec succès.`);
      setShowFlightForm(false);
      setNewNumeroVol('');
      await loadTab('flights');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur création vol.');
    }
  };

  const handleFlightStatus = async (id: number, statut: Flight['statut']) => {
    setError('');
    setNotice('');
    try {
      const res = await authFetch(`/api/admin/flights/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ statut }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setNotice(`Vol ${data.flight.numeroVol} passé à « ${statut} ».`);
      await loadTab('flights');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleToggleAirport = async (airport: Airport) => {
    setError('');
    try {
      const res = await authFetch(`/api/admin/airports/${airport.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ actif: !airport.actif }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setAirports((prev) => prev.map((a) => (a.id === airport.id ? data.airport : a)));
      onAirportsUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleUpdateUser = async (
    id: number,
    patch: Partial<Pick<AppUser, 'role' | 'statut'>>,
  ) => {
    setError('');
    setNotice('');
    try {
      const res = await authFetch(`/api/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setUsersList((prev) => prev.map((u) => (u.id === id ? data.user : u)));
      setNotice(`Compte ${data.user.email} mis à jour.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const sidebarItems: Array<{ id: AdminTab; label: string; icon: typeof BarChart3; adminOnly?: boolean }> = [
    { id: 'overview', label: 'Vue d’ensemble', icon: BarChart3 },
    { id: 'bookings', label: 'Réservations', icon: ClipboardList },
    { id: 'flights', label: 'Vols programmés', icon: Plane },
    { id: 'payments', label: 'Paiements', icon: CreditCard },
    { id: 'airports', label: 'Réseau Tchad (31)', icon: MapPin },
    { id: 'users', label: 'Utilisateurs & Rôles', icon: Users, adminOnly: true },
    { id: 'logs', label: 'Journal d’actions', icon: FileText },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Sidebar Navigation */}
        <aside className="lg:w-64 shrink-0">
          <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1">
            <div className="px-3 py-2 text-xs font-semibold text-slate-500">
              {isAdmin ? 'Espace Administrateur' : 'Espace Agent'}
            </div>
            {sidebarItems
              .filter((item) => !item.adminOnly || isAdmin)
              .map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTab(item.id)}
                    className={`w-full px-3 py-2.5 flex items-center gap-2.5 text-sm rounded-lg transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0B1D3A] text-white font-semibold'
                        : 'text-slate-700 hover:bg-slate-100 font-medium'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

            <div className="pt-3 mt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={handleExportCsv}
                className="w-full px-3 py-2 flex items-center gap-2 text-xs font-semibold text-[#0E4D92] hover:bg-[#0E4D92]/5 rounded-lg cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Exporter les réservations (CSV)
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 space-y-6">
          {error && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
              {error}
            </div>
          )}
          {notice && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800">
              {notice}
            </div>
          )}

          {tab === 'overview' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-[#0B1D3A]">Tableau de bord opérationnel</h1>
                <p className="text-sm text-slate-600 mt-1">
                  Synthèse en temps réel du réseau national Air Royal du Tchad.
                </p>
              </div>

              {stats && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: 'Chiffre d’affaires validé', value: formatFCFA(stats.totalRevenue) },
                    { label: 'Réservations totales', value: String(stats.totalBookings) },
                    { label: 'Billets émis', value: String(stats.issuedTickets) },
                    { label: 'Vols ouverts', value: String(stats.openFlights) },
                    { label: 'Confirmées', value: String(stats.confirmedBookings) },
                    { label: 'Annulées / Remboursées', value: String(stats.cancelledBookings) },
                    { label: 'Localités actives (Tchad)', value: String(stats.activeAirports) },
                    { label: 'Comptes enregistrés', value: String(stats.totalUsers) },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="bg-white border border-slate-200 rounded-xl p-5"
                    >
                      <div className="text-xs text-slate-500">{kpi.label}</div>
                      <div className="font-mono text-xl font-bold text-[#0B1D3A] mt-2 tabular-nums">
                        {kpi.value}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#0B1D3A]">Dernières réservations</h2>
                  <button
                    type="button"
                    onClick={() => selectTab('bookings')}
                    className="text-xs font-semibold text-[#0E4D92] hover:underline cursor-pointer"
                  >
                    Tout voir
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                      <tr>
                        <th className="py-3 px-4 font-medium">Référence</th>
                        <th className="py-3 px-4 font-medium">Vol</th>
                        <th className="py-3 px-4 font-medium">Client</th>
                        <th className="py-3 px-4 font-medium text-right">Montant</th>
                        <th className="py-3 px-4 font-medium">Statut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recentBookings.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 px-4 text-center text-slate-500">
                            Aucune réservation pour le moment.
                          </td>
                        </tr>
                      ) : (
                        recentBookings.map((b) => (
                          <tr key={b.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0B1D3A]">
                              {b.reference}
                            </td>
                            <td className="py-3 px-4">
                              {b.vol?.aeroportDepart?.code} → {b.vol?.aeroportArrivee?.code}
                            </td>
                            <td className="py-3 px-4 text-slate-600">{b.utilisateur?.email}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {formatFCFA(b.montantTotal)}
                            </td>
                            <td className={`py-3 px-4 text-xs ${statusTextClass(b.statut)}`}>
                              {bookingStatusLabel(b.statut)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'bookings' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-bold text-[#0B1D3A]">Gestion des réservations</h1>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={bookingSearch}
                    onChange={(e) => setBookingSearch(e.target.value)}
                    placeholder="Référence, nom ou e-mail"
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <select
                    value={bookingStatusFilter}
                    onChange={(e) => setBookingStatusFilter(e.target.value)}
                    className="h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="tous">Tous les statuts</option>
                    <option value="en_attente">En attente</option>
                    <option value="confirmee">Confirmée</option>
                    <option value="annulee">Annulée</option>
                    <option value="remboursee">Remboursée</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => loadTab('bookings')}
                    className="h-9 px-4 text-xs font-semibold text-white bg-[#0E4D92] rounded-lg cursor-pointer"
                  >
                    Filtrer
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-4 font-medium">Réf.</th>
                      <th className="py-3 px-4 font-medium">Itinéraire</th>
                      <th className="py-3 px-4 font-medium">Client</th>
                      <th className="py-3 px-4 font-medium text-right">Pass.</th>
                      <th className="py-3 px-4 font-medium text-right">Montant</th>
                      <th className="py-3 px-4 font-medium">Statut</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 px-4 text-center text-slate-500">
                          {loading ? 'Chargement...' : 'Aucune réservation trouvée.'}
                        </td>
                      </tr>
                    ) : (
                      bookings.map((b) => (
                        <tr key={b.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0B1D3A]">
                            {b.reference}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="font-semibold text-[#0B1D3A]">
                              {b.vol?.aeroportDepart?.ville} → {b.vol?.aeroportArrivee?.ville}
                            </div>
                            <div className="text-slate-500 font-mono">
                              {b.vol?.numeroVol} ·{' '}
                              {b.vol ? formatDateFr(b.vol.departDatetime) : ''}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {b.utilisateur?.email}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {b.nombrePassagers}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {formatFCFA(b.montantTotal)}
                          </td>
                          <td className={`py-3 px-4 text-xs ${statusTextClass(b.statut)}`}>
                            {bookingStatusLabel(b.statut)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                            {b.statut === 'en_attente' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateBookingStatus(b.id, 'confirmee')}
                                className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded cursor-pointer"
                              >
                                Valider
                              </button>
                            )}
                            {b.billets.length > 0 && (
                              <button
                                type="button"
                                onClick={() => onOpenTicket(b)}
                                className="p-1.5 text-[#0E4D92] hover:bg-slate-100 rounded inline-flex cursor-pointer"
                                title="Imprimer billets"
                              >
                                <Printer className="w-4 h-4" />
                              </button>
                            )}
                            {b.statut === 'confirmee' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateBookingStatus(b.id, 'remboursee')}
                                className="px-2.5 py-1 text-xs font-semibold text-[#0E4D92] bg-[#0E4D92]/10 hover:bg-[#0E4D92]/20 rounded cursor-pointer"
                              >
                                Rembourser
                              </button>
                            )}
                            {(b.statut === 'en_attente' || b.statut === 'confirmee') && (
                              <button
                                type="button"
                                onClick={() => handleUpdateBookingStatus(b.id, 'annulee')}
                                className="px-2.5 py-1 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded cursor-pointer"
                              >
                                Annuler
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'flights' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-bold text-[#0B1D3A]">
                  Gestion des vols ({flights.length})
                </h1>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowFlightForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0E4D92] hover:bg-[#0B1D3A] rounded-lg cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Programmer un vol
                  </button>
                )}
              </div>

              {showFlightForm && isAdmin && (
                <form
                  onSubmit={handleCreateFlight}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <h2 className="text-base font-semibold text-[#0B1D3A]">Nouveau vol intérieur (Tchad)</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Numéro de vol *
                      </label>
                      <input
                        type="text"
                        required
                        value={newNumeroVol}
                        onChange={(e) => setNewNumeroVol(e.target.value)}
                        placeholder="Ex : AR250"
                        className="w-full h-9 px-3 text-sm font-mono uppercase border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Départ (Tchad) *
                      </label>
                      <select
                        required
                        value={newDepartId}
                        onChange={(e) => setNewDepartId(e.target.value)}
                        className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Sélectionner...</option>
                        {airports.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.ville} ({a.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Arrivée (Tchad) *
                      </label>
                      <select
                        required
                        value={newArriveeId}
                        onChange={(e) => setNewArriveeId(e.target.value)}
                        className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">Sélectionner...</option>
                        {airports.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.ville} ({a.code})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Départ (date/heure) *
                      </label>
                      <input
                        type="datetime-local"
                        required
                        value={newDepartDt}
                        onChange={(e) => setNewDepartDt(e.target.value)}
                        className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Arrivée (date/heure) *
                      </label>
                      <input
                        type="datetime-local"
                        required
                        value={newArriveeDt}
                        onChange={(e) => setNewArriveeDt(e.target.value)}
                        className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Appareil
                      </label>
                      <input
                        type="text"
                        required
                        value={newAppareil}
                        onChange={(e) => setNewAppareil(e.target.value)}
                        className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">Classe</label>
                      <select
                        value={newClasse}
                        onChange={(e) => setNewClasse(e.target.value as 'Économique' | 'Affaires')}
                        className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="Économique">Économique</option>
                        <option value="Affaires">Affaires</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Capacité (sièges) *
                      </label>
                      <input
                        type="number"
                        min={4}
                        max={250}
                        required
                        value={newCapacite}
                        onChange={(e) => setNewCapacite(Number(e.target.value))}
                        className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Tarif (FCFA) *
                      </label>
                      <input
                        type="number"
                        min={5000}
                        step={500}
                        required
                        value={newTarif}
                        onChange={(e) => setNewTarif(Number(e.target.value))}
                        className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowFlightForm(false)}
                      className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 text-xs font-semibold text-white bg-[#0B1D3A] rounded-lg cursor-pointer"
                    >
                      Créer le vol
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-4 font-medium">Vol</th>
                      <th className="py-3 px-4 font-medium">Itinéraire</th>
                      <th className="py-3 px-4 font-medium">Départ</th>
                      <th className="py-3 px-4 font-medium text-right">Places</th>
                      <th className="py-3 px-4 font-medium text-right">Tarif</th>
                      <th className="py-3 px-4 font-medium">Statut</th>
                      {isAdmin && <th className="py-3 px-4 font-medium text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {flights.slice(0, 60).map((f) => (
                      <tr key={f.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[#0B1D3A]">
                          {f.numeroVol}
                        </td>
                        <td className="py-2.5 px-4 text-xs">
                          {f.aeroportDepart?.ville} → {f.aeroportArrivee?.ville}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-600 tabular-nums">
                          {formatDateFr(f.departDatetime)} · {formatTimeFr(f.departDatetime)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                          {f.placesDisponibles}/{f.capacite}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                          {formatFCFA(f.tarif)}
                        </td>
                        <td className={`py-2.5 px-4 text-xs ${statusTextClass(f.statut)}`}>
                          {f.statut}
                        </td>
                        {isAdmin && (
                          <td className="py-2.5 px-4 text-right">
                            <select
                              value={f.statut}
                              onChange={(e) =>
                                handleFlightStatus(f.id, e.target.value as Flight['statut'])
                              }
                              className="text-xs border border-slate-200 rounded px-2 py-1 bg-white"
                            >
                              <option value="ouvert">ouvert</option>
                              <option value="suspendu">suspendu</option>
                              <option value="annule">annule</option>
                              <option value="termine">termine</option>
                            </select>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'payments' && (
            <div className="space-y-4">
              <h1 className="text-2xl font-bold text-[#0B1D3A]">Transactions et paiements</h1>
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-4 font-medium">Transaction</th>
                      <th className="py-3 px-4 font-medium">Réservation</th>
                      <th className="py-3 px-4 font-medium">Moyen</th>
                      <th className="py-3 px-4 font-medium text-right">Montant</th>
                      <th className="py-3 px-4 font-medium">Statut</th>
                      <th className="py-3 px-4 font-medium">Détails</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                          Aucune transaction enregistrée.
                        </td>
                      </tr>
                    ) : (
                      payments.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0B1D3A]">
                            {p.referenceTransaction}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs">{p.reservationReference}</td>
                          <td className="py-3 px-4 text-xs">{paymentMethodLabel(p.moyen)}</td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                            {formatFCFA(p.montant)}
                          </td>
                          <td className={`py-3 px-4 text-xs ${statusTextClass(p.statut)}`}>
                            {paymentStatusLabel(p.statut)}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500">{p.detailsMasques}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'airports' && (
            <div className="space-y-4">
              <h1 className="text-2xl font-bold text-[#0B1D3A]">
                Réseau national tchadien ({airports.length} localités)
              </h1>
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-4 font-medium">Code</th>
                      <th className="py-3 px-4 font-medium">Ville</th>
                      <th className="py-3 px-4 font-medium">Infrastructure</th>
                      <th className="py-3 px-4 font-medium">Catégorie</th>
                      <th className="py-3 px-4 font-medium">Région</th>
                      <th className="py-3 px-4 font-medium text-right">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {airports.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[#0E4D92]">
                          {a.code}
                        </td>
                        <td className="py-2.5 px-4 text-xs font-semibold text-[#0B1D3A]">
                          {a.ville}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-600">{a.nom}</td>
                        <td className="py-2.5 px-4 text-xs">
                          {a.type === 'aeroport' ? 'Aéroport principal' : 'Aérodrome'}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-500">{a.region}</td>
                        <td className="py-2.5 px-4 text-right">
                          {isAdmin ? (
                            <button
                              type="button"
                              onClick={() => handleToggleAirport(a)}
                              className={`text-xs font-semibold px-2.5 py-1 rounded cursor-pointer ${
                                a.actif
                                  ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                                  : 'text-red-700 bg-red-50 hover:bg-red-100'
                              }`}
                            >
                              {a.actif ? 'Actif' : 'Inactif'}
                            </button>
                          ) : (
                            <span className="text-xs font-medium text-slate-600">
                              {a.actif ? 'Actif' : 'Inactif'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'users' && isAdmin && (
            <div className="space-y-4">
              <h1 className="text-2xl font-bold text-[#0B1D3A]">Comptes et rôles</h1>
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-4 font-medium">Utilisateur</th>
                      <th className="py-3 px-4 font-medium">E-mail</th>
                      <th className="py-3 px-4 font-medium">Rôle</th>
                      <th className="py-3 px-4 font-medium">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {usersList.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 text-xs font-semibold text-[#0B1D3A]">
                          {`${u.prenom} ${u.nom}`.trim() || '—'}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{u.email}</td>
                        <td className="py-3 px-4">
                          <select
                            value={u.role}
                            onChange={(e) =>
                              handleUpdateUser(u.id, {
                                role: e.target.value as 'client' | 'agent' | 'admin',
                              })
                            }
                            className="text-xs border border-slate-200 rounded px-2 py-1 bg-white"
                          >
                            <option value="client">client</option>
                            <option value="agent">agent</option>
                            <option value="admin">admin</option>
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={u.statut}
                            onChange={(e) =>
                              handleUpdateUser(u.id, {
                                statut: e.target.value as 'actif' | 'inactif',
                              })
                            }
                            className="text-xs border border-slate-200 rounded px-2 py-1 bg-white"
                          >
                            <option value="actif">actif</option>
                            <option value="inactif">inactif</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'logs' && (
            <div className="space-y-4">
              <h1 className="text-2xl font-bold text-[#0B1D3A]">Journal d’actions (Audit RG08)</h1>
              <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-4 font-medium">Date</th>
                      <th className="py-3 px-4 font-medium">Auteur</th>
                      <th className="py-3 px-4 font-medium">Action</th>
                      <th className="py-3 px-4 font-medium">Détails</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                          {formatDateFr(l.createdAt)} · {formatTimeFr(l.createdAt)}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-600">{l.utilisateurEmail}</td>
                        <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[#0B1D3A]">
                          {l.action}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-600">{l.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
