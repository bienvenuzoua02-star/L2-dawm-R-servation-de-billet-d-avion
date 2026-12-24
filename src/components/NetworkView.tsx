import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { Airport } from '../types';

interface NetworkViewProps {
  airports: Airport[];
  onSearchRoute: (origin: string, destination: string) => void;
}

export function NetworkView({ airports, onSearchRoute }: NetworkViewProps) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'tous' | 'aeroport' | 'aerodrome'>('tous');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return airports.filter((a) => {
      if (typeFilter !== 'tous' && a.type !== typeFilter) return false;
      if (!q) return true;
      return (
        a.ville.toLowerCase().includes(q) ||
        a.nom.toLowerCase().includes(q) ||
        a.code.toLowerCase().includes(q) ||
        a.region.toLowerCase().includes(q)
      );
    });
  }, [airports, query, typeFilter]);

  const majorAirports = filtered.filter((a) => a.type === 'aeroport');
  const aerodromes = filtered.filter((a) => a.type === 'aerodrome');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="max-w-2xl mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1D3A] tracking-tight">
          Réseau national tchadien
        </h1>
        <p className="text-sm text-slate-600 mt-1.5">
          Air Royal du Tchad dessert exclusivement les 31 localités tchadiennes référencées : 6
          aéroports principaux (ADAC) et 25 aérodromes régionaux.
        </p>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrer par ville, région ou code..."
            className="w-full h-10 pl-9 pr-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D92]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          {[
            { id: 'tous', label: `Toutes (${airports.length})` },
            {
              id: 'aeroport',
              label: `Aéroports (${airports.filter((a) => a.type === 'aeroport').length})`,
            },
            {
              id: 'aerodrome',
              label: `Aérodromes (${airports.filter((a) => a.type === 'aerodrome').length})`,
            },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setTypeFilter(btn.id as 'tous' | 'aeroport' | 'aerodrome')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                typeFilter === btn.id
                  ? 'bg-white text-[#0B1D3A] shadow-sm'
                  : 'text-slate-600 hover:text-[#0B1D3A]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Aucune ville tchadienne ne correspond à « {query} ».
        </div>
      ) : (
        <div className="space-y-10">
          {majorAirports.length > 0 && (
            <section>
              <h2 className="text-lg font-bold text-[#0B1D3A] pb-3 border-b border-slate-200 mb-5">
                01. Villes avec aéroport principal ({majorAirports.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {majorAirports.map((a) => (
                  <article
                    key={a.code}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs font-mono text-[#0E4D92]">
                        <span>{a.code}</span>
                        <span className="font-sans text-slate-500">{a.region}</span>
                      </div>
                      <h3 className="text-lg font-bold text-[#0B1D3A] mt-1.5">{a.ville}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">{a.nom}</p>
                    </div>
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => onSearchRoute(a.code, '')}
                        className="font-semibold text-slate-700 hover:text-[#0B1D3A] cursor-pointer"
                      >
                        Départs
                      </button>
                      <button
                        type="button"
                        onClick={() => onSearchRoute(a.code === 'NDJ' ? 'MQQ' : 'NDJ', a.code)}
                        className="inline-flex items-center gap-1 font-semibold text-[#0E4D92] hover:text-[#0B1D3A] cursor-pointer"
                      >
                        Voir les vols
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {aerodromes.length > 0 && (
            <section>
              <h2 className="text-lg font-bold text-[#0B1D3A] pb-3 border-b border-slate-200 mb-5">
                02. Villes et localités avec aérodrome ({aerodromes.length})
              </h2>
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                      <tr>
                        <th className="py-3 px-4 font-medium">Code</th>
                        <th className="py-3 px-4 font-medium">Ville</th>
                        <th className="py-3 px-4 font-medium">Aérodrome</th>
                        <th className="py-3 px-4 font-medium">Région</th>
                        <th className="py-3 px-4 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {aerodromes.map((a) => (
                        <tr key={a.code} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0E4D92]">
                            {a.code}
                          </td>
                          <td className="py-3 px-4 font-semibold text-[#0B1D3A]">{a.ville}</td>
                          <td className="py-3 px-4 text-xs text-slate-600">{a.nom}</td>
                          <td className="py-3 px-4 text-xs text-slate-500">{a.region}</td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onSearchRoute('NDJ', a.code)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E4D92] hover:text-[#0B1D3A] cursor-pointer"
                            >
                              Vols depuis N'Djamena
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
