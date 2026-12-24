import { useCallback, useEffect, useState } from 'react';
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase';
import { Navbar } from './components/Navbar';
import { HomeView } from './components/HomeView';
import { FlightsView } from './components/FlightsView';
import { NetworkView } from './components/NetworkView';
import { BookingFlowView } from './components/BookingFlowView';
import { TicketVerifyView } from './components/TicketVerifyView';
import { ClientSpaceView } from './components/ClientSpaceView';
import { AdminDashboardView, type AdminTab } from './components/AdminDashboardView';
import { NotFoundView } from './components/NotFoundView';
import { ETicketModal } from './components/ETicketModal';
import { AuthGateView, isProfileComplete } from './components/AuthGateView';
import type { Airport, AppUser, Booking, Flight, SearchParams } from './types';

function buildFlightsUrl(params: SearchParams): string {
  const qs = new URLSearchParams();
  if (params.origin) qs.set('origin', params.origin);
  if (params.destination) qs.set('destination', params.destination);
  if (params.date) qs.set('date', params.date);
  if (params.passengers && params.passengers > 1) qs.set('passengers', String(params.passengers));
  if (params.classe) qs.set('classe', params.classe);
  const str = qs.toString();
  return str ? `/vols?${str}` : '/vols';
}

function FlightsRoute({
  airports,
  onSelectFlight,
}: {
  airports: Airport[];
  onSelectFlight: (flight: Flight, passengers: number) => void;
}) {
  const [urlParams, setUrlParams] = useSearchParams();
  const searchParams: SearchParams = {
    origin: urlParams.get('origin') ?? '',
    destination: urlParams.get('destination') ?? '',
    date: urlParams.get('date') ?? '',
    passengers: Math.max(1, Math.min(9, Number(urlParams.get('passengers') ?? 1) || 1)),
    classe: urlParams.get('classe') ?? '',
  };

  const handleUpdate = (next: SearchParams) => {
    const qs = new URLSearchParams();
    if (next.origin) qs.set('origin', next.origin);
    if (next.destination) qs.set('destination', next.destination);
    if (next.date) qs.set('date', next.date);
    if (next.passengers && next.passengers > 1) qs.set('passengers', String(next.passengers));
    if (next.classe) qs.set('classe', next.classe);
    setUrlParams(qs);
  };

  return (
    <FlightsView
      airports={airports}
      searchParams={searchParams}
      onUpdateSearch={handleUpdate}
      onSelectFlight={onSelectFlight}
    />
  );
}

function ReservationRoute({
  preloadedFlight,
  user,
  onSignIn,
  onOpenTicket,
  onBookingChanged,
}: {
  preloadedFlight: Flight | null;
  user: AppUser | null;
  onSignIn: () => void;
  onOpenTicket: (b: Booking) => void;
  onBookingChanged: () => void;
}) {
  const { flightId } = useParams<{ flightId: string }>();
  const [urlParams] = useSearchParams();
  const navigate = useNavigate();
  const pax = Math.max(1, Math.min(9, Number(urlParams.get('passengers') ?? 1) || 1));

  const [flight, setFlight] = useState<Flight | null>(
    preloadedFlight && String(preloadedFlight.id) === flightId ? preloadedFlight : null,
  );
  const [loading, setLoading] = useState(!flight);
  const [error, setError] = useState('');

  useEffect(() => {
    if (preloadedFlight && String(preloadedFlight.id) === flightId) {
      setFlight(preloadedFlight);
      setLoading(false);
      return;
    }
    if (!flightId) return;
    let active = true;
    setLoading(true);
    setError('');
    authFetch(`/api/flights/${encodeURIComponent(flightId)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Vol introuvable.');
        if (active) setFlight(data.flight);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Erreur réseau.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [flightId, preloadedFlight]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !flight) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="text-xl font-bold text-[#0B1D3A]">Vol indisponible</h1>
        <p className="text-sm text-slate-600 mt-2">{error || 'Aucun vol trouvé.'}</p>
        <Link
          to="/vols"
          className="inline-block mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#0E4D92] rounded-lg"
        >
          Consulter les vols
        </Link>
      </div>
    );
  }

  return (
    <BookingFlowView
      flight={flight}
      initialPassengers={pax}
      user={user}
      onSignIn={onSignIn}
      onBack={() => navigate(-1)}
      onOpenTicket={onOpenTicket}
      onGoToClientSpace={() => navigate('/mes-reservations')}
      onBookingChanged={onBookingChanged}
    />
  );
}

function PaymentRoute({
  user,
  authLoading,
  onSignIn,
  onOpenTicket,
  onBookingChanged,
}: {
  user: AppUser | null;
  authLoading: boolean;
  onSignIn: () => void;
  onOpenTicket: (b: Booking) => void;
  onBookingChanged: () => void;
}) {
  const { reference } = useParams<{ reference: string }>();
  const navigate = useNavigate();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    if (!reference) return;
    let active = true;
    setLoading(true);
    setError('');
    authFetch(`/api/bookings/${encodeURIComponent(reference)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Réservation introuvable.');
        if (active) setBooking(data.booking);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Erreur réseau.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reference, user, authLoading]);

  if (authLoading || loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center bg-white border border-slate-200 rounded-xl my-12">
        <h1 className="text-xl font-bold text-[#0B1D3A]">Connexion requise</h1>
        <p className="text-sm text-slate-600 mt-2">
          Connectez-vous pour accéder au paiement et aux billets de la réservation{' '}
          <span className="font-mono font-semibold">{reference}</span>.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B1D3A] rounded-lg cursor-pointer"
        >
          Se connecter
        </button>
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="text-xl font-bold text-[#0B1D3A]">Réservation introuvable</h1>
        <p className="text-sm text-slate-600 mt-2">{error}</p>
        <Link
          to="/mes-reservations"
          className="inline-block mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#0E4D92] rounded-lg"
        >
          Mes réservations
        </Link>
      </div>
    );
  }

  return (
    <BookingFlowView
      flight={booking.vol}
      initialPassengers={booking.nombrePassagers}
      existingBooking={booking}
      user={user}
      onSignIn={onSignIn}
      onBack={() => navigate('/mes-reservations')}
      onOpenTicket={onOpenTicket}
      onGoToClientSpace={() => navigate('/mes-reservations')}
      onBookingChanged={onBookingChanged}
    />
  );
}

const SECTION_TO_ADMIN_TAB: Record<string, AdminTab> = {
  reservations: 'bookings',
  vols: 'flights',
  paiements: 'payments',
  reseau: 'airports',
  utilisateurs: 'users',
  journal: 'logs',
};

function AdminRoute({
  user,
  onOpenTicket,
  onAirportsUpdated,
}: {
  user: AppUser;
  onOpenTicket: (b: Booking) => void;
  onAirportsUpdated: () => void;
}) {
  const { section } = useParams<{ section?: string }>();
  const initialTab = section ? SECTION_TO_ADMIN_TAB[section] ?? 'overview' : 'overview';
  return (
    <AdminDashboardView
      user={user}
      initialTab={initialTab}
      onOpenTicket={onOpenTicket}
      onAirportsUpdated={onAirportsUpdated}
    />
  );
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const [airports, setAirports] = useState<Airport[]>([]);
  const [user, setUser] = useState<AppUser | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [authLoading, setAuthLoading] = useState(true);
  const [globalError, setGlobalError] = useState('');

  const [selectedFlight, setSelectedFlight] = useState<Flight | null>(null);
  const [ticketModalBooking, setTicketModalBooking] = useState<Booking | null>(null);

  const defaultSearch: SearchParams = {
    origin: 'NDJ',
    destination: 'MQQ',
    date: '',
    passengers: 1,
    classe: '',
  };

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  const loadAirports = useCallback(async () => {
    try {
      const res = await authFetch('/api/airports');
      const data = await res.json();
      if (res.ok) setAirports(data.airports ?? []);
    } catch {
      // Keep UI usable while waking up
    }
  }, []);

  const syncProfile = useCallback(async () => {
    try {
      const res = await authFetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setUnreadCount(data.unreadNotifications ?? 0);
      } else {
        setUser(null);
        setUnreadCount(0);
      }
    } catch {
      setUser(null);
      setUnreadCount(0);
    }
  }, []);

  useEffect(() => {
    if (user && isProfileComplete(user)) {
      loadAirports();
    }
  }, [user, loadAirports]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        await syncProfile();
      } else {
        setUser(null);
        setUnreadCount(0);
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, [syncProfile]);

  const handleSignIn = async (redirectAfter?: string) => {
    setGlobalError('');
    try {
      await signInWithGoogle();
      await syncProfile();
      if (redirectAfter) navigate(redirectAfter);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== 'auth/popup-closed-by-user') {
        setGlobalError('La connexion n’a pas abouti. Veuillez réessayer.');
      }
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setUser(null);
    setUnreadCount(0);
    if (
      location.pathname.startsWith('/mes-reservations') ||
      location.pathname.startsWith('/admin') ||
      location.pathname.startsWith('/paiement')
    ) {
      navigate('/');
    }
  };

  const handleSearch = (params: SearchParams) => {
    navigate(buildFlightsUrl(params));
  };

  const handleSelectFlight = (flight: Flight, passengers: number) => {
    setSelectedFlight(flight);
    const qs = passengers > 1 ? `?passengers=${passengers}` : '';
    navigate(`/reservation/${flight.id}${qs}`);
  };

  const isStaff = user?.role === 'agent' || user?.role === 'admin';

  if (authLoading || !user || !isProfileComplete(user)) {
    return (
      <AuthGateView
        user={user}
        authLoading={authLoading}
        error={globalError}
        onSignIn={() => handleSignIn()}
        onSignOut={handleSignOut}
        onProfileCompleted={(updated) => {
          setUser(updated);
          syncProfile();
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B1D3A]">
      <Navbar
        user={user}
        unreadCount={unreadCount}
        authLoading={authLoading}
        onSignIn={() => handleSignIn()}
        onSignOut={handleSignOut}
      />

      {globalError && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div
            className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800 flex items-center justify-between gap-4"
            role="alert"
          >
            <span>{globalError}</span>
            <button
              type="button"
              onClick={() => setGlobalError('')}
              className="text-xs font-semibold underline cursor-pointer"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        <Routes>
          <Route
            path="/"
            element={
              <HomeView
                airports={airports}
                initialSearch={defaultSearch}
                onSearch={handleSearch}
                onOpenVerify={() => navigate('/verifier')}
              />
            }
          />

          <Route
            path="/vols"
            element={
              <FlightsRoute airports={airports} onSelectFlight={handleSelectFlight} />
            }
          />

          <Route
            path="/reseau"
            element={
              <NetworkView
                airports={airports}
                onSearchRoute={(origin, destination) =>
                  handleSearch({ origin, destination, date: '', passengers: 1, classe: '' })
                }
              />
            }
          />

          <Route
            path="/reservation/:flightId"
            element={
              <ReservationRoute
                preloadedFlight={selectedFlight}
                user={user}
                onSignIn={() => handleSignIn()}
                onOpenTicket={(b) => setTicketModalBooking(b)}
                onBookingChanged={syncProfile}
              />
            }
          />

          <Route
            path="/paiement/:reference"
            element={
              <PaymentRoute
                user={user}
                authLoading={authLoading}
                onSignIn={() => handleSignIn()}
                onOpenTicket={(b) => setTicketModalBooking(b)}
                onBookingChanged={syncProfile}
              />
            }
          />

          <Route path="/verifier" element={<TicketVerifyView user={user} />} />
          <Route path="/verifier/:code" element={<TicketVerifyView user={user} />} />

          <Route
            path="/mes-reservations"
            element={
              authLoading ? (
                <div className="max-w-5xl mx-auto px-4 py-16">
                  <div className="h-48 bg-white border border-slate-200 rounded-xl animate-pulse" />
                </div>
              ) : user ? (
                <ClientSpaceView
                  user={user}
                  initialTab="bookings"
                  onUserUpdated={(u) => setUser(u)}
                  onOpenTicket={(b) => setTicketModalBooking(b)}
                  onResumePayment={(b) => navigate(`/paiement/${b.reference}`)}
                  onNotificationsChanged={syncProfile}
                />
              ) : (
                <div className="max-w-lg mx-auto px-4 py-20 text-center bg-white border border-slate-200 rounded-xl my-12">
                  <h1 className="text-xl font-bold text-[#0B1D3A]">Espace client</h1>
                  <p className="text-sm text-slate-600 mt-2">
                    Connectez-vous pour consulter vos réservations, vos notifications et vos billets
                    électroniques.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSignIn('/mes-reservations')}
                    className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B1D3A] rounded-lg cursor-pointer"
                  >
                    Se connecter
                  </button>
                </div>
              )
            }
          />
          <Route
            path="/mes-reservations/notifications"
            element={
              user ? (
                <ClientSpaceView
                  user={user}
                  initialTab="notifications"
                  onUserUpdated={(u) => setUser(u)}
                  onOpenTicket={(b) => setTicketModalBooking(b)}
                  onResumePayment={(b) => navigate(`/paiement/${b.reference}`)}
                  onNotificationsChanged={syncProfile}
                />
              ) : (
                <Navigate to="/mes-reservations" replace />
              )
            }
          />
          <Route
            path="/mes-reservations/profil"
            element={
              user ? (
                <ClientSpaceView
                  user={user}
                  initialTab="profile"
                  onUserUpdated={(u) => setUser(u)}
                  onOpenTicket={(b) => setTicketModalBooking(b)}
                  onResumePayment={(b) => navigate(`/paiement/${b.reference}`)}
                  onNotificationsChanged={syncProfile}
                />
              ) : (
                <Navigate to="/mes-reservations" replace />
              )
            }
          />

          <Route
            path="/admin"
            element={
              authLoading ? (
                <div className="max-w-6xl mx-auto px-4 py-16">
                  <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
                </div>
              ) : user && isStaff ? (
                <AdminRoute
                  user={user}
                  onOpenTicket={(b) => setTicketModalBooking(b)}
                  onAirportsUpdated={loadAirports}
                />
              ) : (
                <div className="max-w-lg mx-auto px-4 py-20 text-center bg-white border border-slate-200 rounded-xl my-12">
                  <h1 className="text-xl font-bold text-[#0B1D3A]">Accès restreint</h1>
                  <p className="text-sm text-slate-600 mt-2">
                    Cet espace est réservé aux agents et administrateurs Air Royal du Tchad.
                  </p>
                  {!user ? (
                    <button
                      type="button"
                      onClick={() => handleSignIn('/admin')}
                      className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#0B1D3A] rounded-lg cursor-pointer"
                    >
                      Se connecter
                    </button>
                  ) : (
                    <Link
                      to="/"
                      className="inline-block mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-[#0E4D92] rounded-lg"
                    >
                      Retour à l’accueil
                    </Link>
                  )}
                </div>
              )
            }
          />
          <Route
            path="/admin/:section"
            element={
              user && isStaff ? (
                <AdminRoute
                  user={user}
                  onOpenTicket={(b) => setTicketModalBooking(b)}
                  onAirportsUpdated={loadAirports}
                />
              ) : (
                <Navigate to="/admin" replace />
              )
            }
          />

          <Route path="*" element={<NotFoundView />} />
        </Routes>
      </main>

      <footer className="bg-[#0B1D3A] text-slate-300 border-t border-slate-800 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div>
            <div className="font-display text-lg font-bold text-white">Air Royal du Tchad</div>
            <p className="text-sm text-slate-400 mt-2 leading-relaxed">
              Réseau national de transport aérien couvrant les 6 aéroports principaux (ADAC) et 25
              aérodromes régionaux de la République du Tchad.
            </p>
          </div>
          <div className="text-sm space-y-2">
            <div className="font-semibold text-white">Navigation</div>
            <div>
              <Link to="/" className="hover:text-white">
                Accueil
              </Link>
            </div>
            <div>
              <Link to="/vols" className="hover:text-white">
                Consulter les vols
              </Link>
            </div>
            <div>
              <Link to="/reseau" className="hover:text-white">
                Réseau Tchad (31 localités)
              </Link>
            </div>
            <div>
              <Link to="/verifier" className="hover:text-white">
                Vérifier un billet
              </Link>
            </div>
          </div>
          <div className="text-sm space-y-1.5">
            <div className="font-semibold text-white">Agence principale</div>
            <div className="text-slate-400">Aéroport international Hassan Djamous</div>
            <div className="text-slate-400">N'Djamena, République du Tchad</div>
            <div className="text-slate-400 font-mono text-xs pt-1">
              contact@airroyaltchad.td · +235 22 52 00 00
            </div>
          </div>
        </div>
        <div className="border-t border-slate-800/80 py-4 px-4 sm:px-6 lg:px-8 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} Air Royal du Tchad · Les paiements en ligne fonctionnent en
          mode démonstration sécurisé.
        </div>
      </footer>

      {ticketModalBooking && (
        <ETicketModal
          booking={ticketModalBooking}
          onClose={() => setTicketModalBooking(null)}
        />
      )}
    </div>
  );
}
