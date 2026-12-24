import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import type { Airport } from '../types';

interface AirportSelectProps {
  label: string;
  airports: Airport[];
  value: string;
  excludeCode?: string;
  placeholder?: string;
  allowEmpty?: boolean;
  onChange: (code: string) => void;
}

export function AirportSelect({
  label,
  airports,
  value,
  excludeCode,
  placeholder = 'Choisir une ville',
  allowEmpty = false,
  onChange,
}: AirportSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  const selected = useMemo(
    () => airports.find((a) => a.code === value) ?? null,
    [airports, value],
  );

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return airports.filter((a) => {
      if (excludeCode && a.code === excludeCode) return false;
      if (!q) return true;
      return (
        a.ville.toLowerCase().includes(q) ||
        a.nom.toLowerCase().includes(q) ||
        a.code.toLowerCase().includes(q) ||
        a.region.toLowerCase().includes(q)
      );
    });
  }, [airports, query, excludeCode]);

  const majorAirports = filtered.filter((a) => a.type === 'aeroport');
  const aerodromes = filtered.filter((a) => a.type === 'aerodrome');

  return (
    <div ref={ref} className="relative w-full">
      <label className="block text-xs font-medium text-slate-600 mb-1.5">{label}</label>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full h-11 px-3 flex items-center justify-between gap-2 bg-white border border-slate-300 hover:border-[#0E4D92] rounded-lg text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E4D92]"
      >
        <span className="truncate text-sm">
          {selected ? (
            <>
              <span className="font-semibold text-[#0B1D3A]">{selected.ville}</span>
              <span className="text-slate-400 font-mono text-xs ml-1.5">{selected.code}</span>
            </>
          ) : (
            <span className="text-slate-400">{placeholder}</span>
          )}
        </span>
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden min-w-[270px]">
          <div className="p-2 border-b border-slate-100">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher une ville du Tchad..."
                className="w-full pl-8 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0E4D92]"
              />
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto py-1">
            {allowEmpty && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                  setQuery('');
                }}
                className="w-full px-3 py-2 text-left text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Toutes les villes du Tchad
              </button>
            )}

            {majorAirports.length > 0 && (
              <div>
                <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-500 bg-slate-50 border-y border-slate-100">
                  Aéroports principaux ({majorAirports.length})
                </div>
                {majorAirports.map((a) => (
                  <button
                    key={a.code}
                    type="button"
                    onClick={() => {
                      onChange(a.code);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-[#0E4D92]/5 cursor-pointer ${
                      value === a.code ? 'bg-[#0E4D92]/10' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0B1D3A] truncate">
                        {a.ville}
                      </div>
                      <div className="text-xs text-slate-500 truncate">{a.nom}</div>
                    </div>
                    <span className="font-mono text-xs text-[#0E4D92] shrink-0">{a.code}</span>
                  </button>
                ))}
              </div>
            )}

            {aerodromes.length > 0 && (
              <div>
                <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-500 bg-slate-50 border-y border-slate-100">
                  Aérodromes régionaux ({aerodromes.length})
                </div>
                {aerodromes.map((a) => (
                  <button
                    key={a.code}
                    type="button"
                    onClick={() => {
                      onChange(a.code);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-[#0E4D92]/5 cursor-pointer ${
                      value === a.code ? 'bg-[#0E4D92]/10' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#0B1D3A] truncate">
                        {a.ville}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {a.region} · {a.nom}
                      </div>
                    </div>
                    <span className="font-mono text-xs text-slate-500 shrink-0">{a.code}</span>
                  </button>
                ))}
              </div>
            )}

            {majorAirports.length === 0 && aerodromes.length === 0 && (
              <div className="px-3 py-4 text-center text-xs text-slate-500">
                Aucune ville tchadienne trouvée.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
