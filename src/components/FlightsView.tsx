import { useEffect, useState } from 'react';
import { ArrowLeftRight, ArrowRight, Search } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import {
  type Airport,
  type Flight,
  type SearchParams,
  formatDateFr,
  formatTimeFr,
} from '../types';
import { formatDuration, formatFCFA } from '../shared/chadAirports';
import { AirportSelect } from './AirportSelect';

interface FlightsViewProps {
  airports: Airport[];
  searchParams: SearchParams;
  onUpdateSearch: (params: SearchParams) => void;
  onSelectFlight: (flight: Flight, passengers: number) => void;
}

export function FlightsView({
  airports,
  searchParams,
  onUpdateSearch,
  onSelectFlight,
}: FlightsViewProps) {
  const [origin, setOrigin] = useState(searchParams.origin);
  const [destination, setDestination] = useState(searchParams.destination);
  const [date, setDate] = useState(searchParams.date);
  const [passengers, setPassengers] = useState(searchParams.passengers || 1);
  const [classe, setClasse] = useState(searchParams.classe || '');
  const [sort, setSort] = useState<'date_asc' | 'price_asc' | 'price_desc' | 'duration_asc'>(
    'date_asc',
  );

  const [flights, setFlights] = useState<Flight[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setOrigin(searchParams.origin);
    setDestination(searchParams.destination);
    setDate(searchParams.date);
    setPassengers(searchParams.passengers || 1);
    setClasse(searchParams.classe || '');
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    const fetchFlights = async () => {
      setLoading(true);
      setError('');
      try {
        const qs = new URLSearchParams();
        if (searchParams.origin) qs.set('origin', searchParams.origin);
        if (searchParams.destination) qs.set('destination', searchParams.destination);
        if (searchParams.date) qs.set('date', searchParams.date);
        if (searchParams.classe) qs.set('classe', searchParams.classe);
        qs.set('passengers', String(searchParams.passengers || 1));
        qs.set('sort', sort);

        const res = await authFetch(`/api/flights?${qs.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Erreur lors de la recherche de vols.');
        }
        if (active) setFlights(data.flights ?? []);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Erreur réseau.');
          setFlights([]);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchFlights();
    return () => {
      active = false;
    };
  }, [searchParams, sort]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (origin && destination && origin === destination) {
      setError('La destination doit être différente de la ville de départ (RG02).');
      return;
    }
    onUpdateSearch({ origin, destination, date, passengers, classe });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1D3A] tracking-tight">
          Recherche et consultation des vols
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Horaires, tarifs en FCFA et places restantes actualisés en temps réel.
        </p>
      </div>

      {/* Inline Search Bar */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 mb-8"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <AirportSelect
              label="Départ"
              airports={airports}
              value={origin}
              excludeCode={destination}
              allowEmpty
              placeholder="Toutes les villes"
              onChange={setOrigin}
            />
          </div>
          <div className="md:col-span-1 flex md:justify-center">
            <button
              type="button"
              onClick={() => {
                setOrigin(destination);
                setDestination(origin);
              }}
              className="w-full md:w-11 h-11 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#0B1D3A] cursor-pointer"
              aria-label="Inverser départ et destination"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>
          <div className="md:col-span-3">
            <AirportSelect
              label="Destination"
              airports={airports}
              value={destination}
              excludeCode={origin}
              allowEmpty
              placeholder="Toutes les destinations"
              onChange={setDestination}
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-11 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D92]"
            />
          </div>
          <div className="md:col-span-1">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Pass.</label>
            <select
              value={passengers}
              onChange={(e) => setPassengers(Number(e.target.value))}
              className="w-full h-11 px-2 text-sm bg-white border border-slate-300 rounded-lg tabular-nums"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-[#0E4D92] hover:bg-[#0B1D3A] rounded-lg transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
              Actualiser
            </button>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500 mr-1">Cabine :</span>
            {['', 'Économique', 'Affaires'].map((c) => (
              <button
                key={c || 'all'}
                type="button"
                onClick={() => {
                  setClasse(c);
                  onUpdateSearch({ ...searchParams, classe: c });
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  classe === c
                    ? 'bg-[#0B1D3A] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {c || 'Toutes'}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600">
            <span>Trier par :</span>
            <select
              value={sort}
              onChange={(e) =>
                setSort(
                  e.target.value as 'date_asc' | 'price_asc' | 'price_desc' | 'duration_asc',
                )
              }
              className="bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#0B1D3A]"
            >
              <option value="date_asc">Départ le plus proche</option>
              <option value="price_asc">Prix croissant</option>
              <option value="price_desc">Prix décroissant</option>
              <option value="duration_asc">Durée la plus courte</option>
            </select>
          </label>
        </div>
      </form>

      {error && (
        <div
          className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800"
          role="alert"
        >
          {error}
        </div>
      )}

      {/* Results Header */}
      {!loading && (
        <div className="mb-4 text-sm text-slate-600 tabular-nums">
          {flights.length} vol{flights.length > 1 ? 's' : ''} disponible
          {flights.length > 1 ? 's' : ''} pour {searchParams.passengers || 1} passager
          {(searchParams.passengers || 1) > 1 ? 's' : ''}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse"
            />
          ))}
        </div>
      ) : flights.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <h2 className="text-lg font-semibold text-[#0B1D3A]">
            Aucun vol ne correspond à votre recherche
          </h2>
          <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
            {searchParams.date
              ? 'Aucun départ n’est programmé à cette date précise. Essayez sans filtre de date pour afficher tous les vols à venir sur cet itinéraire.'
              : 'Aucun vol direct ouvert n’est actuellement disponible pour cette combinaison de villes.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {searchParams.date && (
              <button
                type="button"
                onClick={() => onUpdateSearch({ ...searchParams, date: '' })}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0E4D92] hover:bg-[#0B1D3A] rounded-lg cursor-pointer"
              >
                Afficher toutes les dates
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onUpdateSearch({ origin: '', destination: '', date: '', passengers: 1, classe: '' })
              }
              className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              Voir tout le réseau tchadien
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {flights.map((flight) => {
            const totalPrice = flight.tarif * (searchParams.passengers || 1);
            return (
              <article
                key={flight.id}
                className="bg-white border border-slate-200 hover:border-[#0E4D92] rounded-xl p-5 sm:p-6 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-6"
              >
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  {/* Origin */}
                  <div className="sm:col-span-4">
                    <div className="font-mono text-2xl font-semibold text-[#0B1D3A] tabular-nums">
                      {formatTimeFr(flight.departDatetime)}
                    </div>
                    <div className="text-sm font-semibold text-[#0B1D3A]">
                      {flight.aeroportDepart?.ville}{' '}
                      <span className="font-mono text-xs font-medium text-slate-500">
                        {flight.aeroportDepart?.code}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {formatDateFr(flight.departDatetime)}
                    </div>
                  </div>

                  {/* Route Duration */}
                  <div className="sm:col-span-4 flex flex-col sm:items-center text-xs text-slate-500">
                    <span className="font-mono font-semibold text-[#0B1D3A]">
                      {flight.numeroVol}
                    </span>
                    <div className="w-full max-w-[140px] border-b border-slate-300 my-1.5" />
                    <span className="tabular-nums">
                      {formatDuration(flight.dureeMinutes)} · Direct
                    </span>
                    <span>{flight.appareil}</span>
                  </div>

                  {/* Destination */}
                  <div className="sm:col-span-4 sm:text-right">
                    <div className="font-mono text-2xl font-semibold text-[#0B1D3A] tabular-nums">
                      {formatTimeFr(flight.arriveeDatetime)}
                    </div>
                    <div className="text-sm font-semibold text-[#0B1D3A]">
                      {flight.aeroportArrivee?.ville}{' '}
                      <span className="font-mono text-xs font-medium text-slate-500">
                        {flight.aeroportArrivee?.code}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {flight.aeroportArrivee?.nom}
                    </div>
                  </div>
                </div>

                {/* Price & Action */}
                <div className="lg:w-64 lg:pl-6 lg:border-l border-slate-200 flex sm:flex-row lg:flex-col items-center lg:items-end justify-between gap-3">
                  <div className="lg:text-right">
                    <div className="font-mono text-xl font-bold text-[#0B1D3A] tabular-nums">
                      {formatFCFA(flight.tarif)}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {flight.classe} · {flight.placesDisponibles} place
                      {flight.placesDisponibles > 1 ? 's' : ''} restante
                      {flight.placesDisponibles > 1 ? 's' : ''}
                    </div>
                    {(searchParams.passengers || 1) > 1 && (
                      <div className="text-xs font-mono text-[#0E4D92] font-medium tabular-nums mt-0.5">
                        Total : {formatFCFA(totalPrice)}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectFlight(flight, searchParams.passengers || 1)}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#0E4D92] hover:bg-[#0B1D3A] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Réserver
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
