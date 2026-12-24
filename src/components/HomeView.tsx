import { useState } from 'react';
import { ArrowLeftRight, ArrowRight, Search } from 'lucide-react';
import type { Airport, SearchParams } from '../types';
import { AirportSelect } from './AirportSelect';

interface HomeViewProps {
  airports: Airport[];
  initialSearch: SearchParams;
  onSearch: (params: SearchParams) => void;
  onOpenVerify: () => void;
}

export function HomeView({
  airports,
  initialSearch,
  onSearch,
  onOpenVerify,
}: HomeViewProps) {
  const [origin, setOrigin] = useState(initialSearch.origin || 'NDJ');
  const [destination, setDestination] = useState(initialSearch.destination || 'MQQ');
  const [date, setDate] = useState(initialSearch.date || '');
  const [passengers, setPassengers] = useState(initialSearch.passengers || 1);
  const [classe, setClasse] = useState(initialSearch.classe || '');
  const [formError, setFormError] = useState('');

  const majorAirports = airports.filter((a) => a.type === 'aeroport');
  const aerodromes = airports.filter((a) => a.type === 'aerodrome');

  const handleSwap = () => {
    const prev = origin;
    setOrigin(destination);
    setDestination(prev);
    setFormError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (origin && destination && origin === destination) {
      setFormError('La destination doit être différente de la ville de départ (RG02).');
      return;
    }
    setFormError('');
    onSearch({ origin, destination, date, passengers, classe });
  };

  const quickRoutes = [
    { from: 'NDJ', to: 'MQQ', label: "N'Djamena → Moundou", subtitle: 'Logone Occidental · Quotidien', price: 'Dès 61 000 FCFA' },
    { from: 'NDJ', to: 'SRH', label: "N'Djamena → Sarh", subtitle: 'Moyen-Chari · Quotidien', price: 'Dès 67 000 FCFA' },
    { from: 'NDJ', to: 'AEH', label: "N'Djamena → Abéché", subtitle: 'Ouaddaï · Quotidien', price: 'Dès 78 000 FCFA' },
    { from: 'NDJ', to: 'FYT', label: "N'Djamena → Faya-Largeau", subtitle: 'Borkou · Régulier', price: 'Dès 89 000 FCFA' },
    { from: 'NDJ', to: 'ADJ', label: "N'Djamena → Amdjarass", subtitle: 'Ennedi-Est · Régulier', price: 'Dès 95 000 FCFA' },
    { from: 'NDJ', to: 'DOB', label: "N'Djamena → Doba", subtitle: 'Logone Oriental · Hebdomadaire', price: 'Dès 65 000 FCFA' },
  ];

  return (
    <div className="bg-[#F8FAFC]">
      {/* Hero Section using exact user-provided Hassan Djamous Airport image */}
      <section className="relative w-full min-h-[620px] lg:min-h-[660px] flex flex-col justify-center overflow-hidden bg-[#0B1D3A]">
        <img
          src="/assets/aistudio/fond_dd6caec0.jpg"
          alt="Aéroport international Hassan Djamous à N'Djamena"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0 bg-gradient-to-b from-[#07152B]/75 via-[#07152B]/45 to-[#07152B]/85"
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <div className="max-w-2xl mb-10">
            <p className="text-sm font-medium text-[#F5C542] mb-3 tracking-wide">
              Base principale : Aéroport international Hassan Djamous, N'Djamena
            </p>
            <h1 className="font-display text-[clamp(2.25rem,4.4vw,3.75rem)] font-bold text-white leading-[1.08] tracking-tight">
              Réservez vos vols intérieurs partout au Tchad
            </h1>
            <p className="mt-4 text-base sm:text-lg text-slate-100 leading-relaxed max-w-xl">
              Reliez les 6 aéroports principaux et les 25 aérodromes régionaux du réseau national
              tchadien. Consultez les disponibilités en temps réel et obtenez votre billet
              électronique immédiatement.
            </p>
          </div>

          {/* Flight Search Panel */}
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-xl shadow-2xl border border-slate-200/80 p-4 sm:p-6"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-3">
                <AirportSelect
                  label="Ville de départ"
                  airports={airports}
                  value={origin}
                  excludeCode={destination}
                  allowEmpty
                  placeholder="Toutes les villes"
                  onChange={(code) => {
                    setOrigin(code);
                    setFormError('');
                  }}
                />
              </div>

              <div className="md:col-span-1 flex md:justify-center">
                <button
                  type="button"
                  onClick={handleSwap}
                  className="w-full md:w-11 h-11 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#0B1D3A] transition-colors cursor-pointer"
                  aria-label="Inverser départ et destination"
                  title="Inverser départ et destination"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>

              <div className="md:col-span-3">
                <AirportSelect
                  label="Ville de destination"
                  airports={airports}
                  value={destination}
                  excludeCode={origin}
                  allowEmpty
                  placeholder="Toutes les destinations"
                  onChange={(code) => {
                    setDestination(code);
                    setFormError('');
                  }}
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Date (optionnelle)
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full h-11 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D92] text-[#0B1D3A]"
                />
              </div>

              <div className="md:col-span-1">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Passagers
                </label>
                <select
                  value={passengers}
                  onChange={(e) => setPassengers(Number(e.target.value))}
                  className="w-full h-11 px-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D92] text-[#0B1D3A] tabular-nums"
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
                  className="w-full h-11 px-4 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-[#0E4D92] hover:bg-[#0B1D3A] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Rechercher
                </button>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2">
                  <span className="font-medium text-slate-700">Cabine :</span>
                  <select
                    value={classe}
                    onChange={(e) => setClasse(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-xs font-medium text-[#0B1D3A]"
                  >
                    <option value="">Toutes les classes</option>
                    <option value="Économique">Économique</option>
                    <option value="Affaires">Affaires</option>
                  </select>
                </label>
                <span>Vols intérieurs exclusivement au Tchad</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  onSearch({ origin: '', destination: '', date: '', passengers: 1, classe: '' })
                }
                className="font-semibold text-[#0E4D92] hover:underline cursor-pointer"
              >
                Voir tous les vols disponibles
              </button>
            </div>

            {formError && (
              <p className="mt-3 text-xs font-medium text-red-700" role="alert">
                {formError}
              </p>
            )}
          </form>
        </div>
      </section>

      {/* Full-width 4-column summary strip */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-2 lg:grid-cols-4 gap-8">
          <div>
            <div className="font-mono text-3xl font-semibold text-[#0B1D3A] tabular-nums">
              {airports.length || 31}
            </div>
            <div className="text-sm font-medium text-slate-600 mt-1">
              Localités tchadiennes desservies
            </div>
          </div>
          <div>
            <div className="font-mono text-3xl font-semibold text-[#0B1D3A] tabular-nums">
              {majorAirports.length || 6}
            </div>
            <div className="text-sm font-medium text-slate-600 mt-1">
              Aéroports principaux (ADAC)
            </div>
          </div>
          <div>
            <div className="font-mono text-3xl font-semibold text-[#0B1D3A] tabular-nums">
              {aerodromes.length || 25}
            </div>
            <div className="text-sm font-medium text-slate-600 mt-1">
              Aérodromes régionaux actifs
            </div>
          </div>
          <div>
            <div className="font-mono text-3xl font-semibold text-[#0E4D92] tabular-nums">
              100 %
            </div>
            <div className="text-sm font-medium text-slate-600 mt-1">
              Billets électroniques vérifiables
            </div>
          </div>
        </div>
      </section>

      {/* Principales liaisons intérieures */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0B1D3A] tracking-tight">
              Principales liaisons intérieures
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Sélectionnez un axe pour consulter immédiatement les horaires et places disponibles.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onSearch({ origin: '', destination: '', date: '', passengers: 1, classe: '' })
            }
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0E4D92] hover:text-[#0B1D3A] cursor-pointer whitespace-nowrap"
          >
            Tous les vols programmés
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {quickRoutes.map((route) => (
            <button
              key={`${route.from}-${route.to}`}
              type="button"
              onClick={() =>
                onSearch({
                  origin: route.from,
                  destination: route.to,
                  date: '',
                  passengers: 1,
                  classe: '',
                })
              }
              className="group text-left bg-white border border-slate-200 hover:border-[#0E4D92] rounded-xl p-6 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 font-mono">
                <span>
                  {route.from} / {route.to}
                </span>
                <span>Vol direct</span>
              </div>
              <div className="mt-2 font-display text-lg font-semibold text-[#0B1D3A] group-hover:text-[#0E4D92] transition-colors">
                {route.label}
              </div>
              <div className="text-sm text-slate-600 mt-1">{route.subtitle}</div>
              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="font-mono text-sm font-semibold text-[#0B1D3A] tabular-nums">
                  {route.price}
                </span>
                <span className="text-xs font-semibold text-[#0E4D92] inline-flex items-center gap-1">
                  Voir les vols
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Complete 31 Chadian Network Directory */}
      <section className="bg-white border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0B1D3A] tracking-tight">
              Le réseau national Air Royal du Tchad
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              Cette plateforme opère exclusivement sur les 31 localités tchadiennes reconnues :
              les 6 aéroports principaux (source ADAC) et 25 aérodromes régionaux.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* 6 Major Airports */}
            <div className="lg:col-span-5">
              <h3 className="text-sm font-semibold text-[#0B1D3A] pb-3 border-b border-slate-200">
                01. Villes avec aéroport principal ({majorAirports.length})
              </h3>
              <div className="divide-y divide-slate-100 mt-2">
                {majorAirports.map((a) => (
                  <button
                    key={a.code}
                    type="button"
                    onClick={() =>
                      onSearch({
                        origin: a.code === 'NDJ' ? 'NDJ' : 'NDJ',
                        destination: a.code === 'NDJ' ? '' : a.code,
                        date: '',
                        passengers: 1,
                        classe: '',
                      })
                    }
                    className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="text-sm font-semibold text-[#0B1D3A]">{a.ville}</div>
                      <div className="text-xs text-slate-500">{a.nom}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-xs font-semibold text-[#0E4D92]">{a.code}</div>
                      <div className="text-[11px] text-slate-400">{a.region}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* 25 Regional Aerodromes */}
            <div className="lg:col-span-7">
              <h3 className="text-sm font-semibold text-[#0B1D3A] pb-3 border-b border-slate-200">
                02. Villes et localités avec aérodrome ({aerodromes.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-2 mt-4">
                {aerodromes.map((a) => (
                  <button
                    key={a.code}
                    type="button"
                    onClick={() =>
                      onSearch({
                        origin: 'NDJ',
                        destination: a.code,
                        date: '',
                        passengers: 1,
                        classe: '',
                      })
                    }
                    className="py-2 px-2 -mx-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 rounded-md transition-colors cursor-pointer border-b border-slate-100"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#0B1D3A] truncate">{a.ville}</div>
                      <div className="text-[11px] text-slate-500 truncate">{a.region}</div>
                    </div>
                    <span className="font-mono text-xs text-slate-500 shrink-0">{a.code}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Comment réserver */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {[
            {
              step: '01. Recherche',
              desc: 'Choisissez votre ville de départ, votre destination au Tchad, votre date et le nombre de passagers.',
            },
            {
              step: '02. Passagers',
              desc: 'Saisissez les informations de chaque voyageur. Vos places sont réservées temporairement pendant 30 minutes.',
            },
            {
              step: '03. Paiement',
              desc: 'Réglez par Airtel Money, Moov Money, carte bancaire ou en agence (mode simulation sécurisé disponible).',
            },
            {
              step: '04. Billet électronique',
              desc: 'Dès validation, téléchargez ou imprimez votre billet avec référence unique vérifiable à l’aéroport.',
            },
          ].map((item) => (
            <div key={item.step} className="pt-4 border-t border-slate-300">
              <h3 className="text-base font-semibold text-[#0B1D3A]">{item.step}</h3>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-14 bg-[#0B1D3A] text-white rounded-xl px-6 sm:px-10 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold">
              Vous avez déjà un billet Air Royal du Tchad ?
            </h2>
            <p className="text-sm text-slate-300 mt-1">
              Vérifiez instantanément la validité d’un billet ou d’une référence de réservation.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenVerify}
            className="px-5 py-2.5 text-sm font-semibold text-[#0B1D3A] bg-[#F5C542] hover:bg-[#e5b532] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Vérifier un billet
          </button>
        </div>
      </section>
    </div>
  );
}
