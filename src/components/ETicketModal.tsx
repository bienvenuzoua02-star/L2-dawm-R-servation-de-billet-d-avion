import { Printer, X } from 'lucide-react';
import {
  type Booking,
  bookingStatusLabel,
  formatDateFr,
  formatTimeFr,
} from '../types';
import { formatDuration, formatFCFA } from '../shared/chadAirports';

interface ETicketModalProps {
  booking: Booking;
  onClose: () => void;
}

function DeterministicBarcode({ seed }: { seed: string }) {
  const bars: number[] = [];
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  for (let i = 0; i < 48; i++) {
    h = Math.imul(h ^ (i * 37), 1597334677);
    bars.push((Math.abs(h) % 3) + 1);
  }
  let x = 0;
  return (
    <svg
      viewBox="0 0 220 44"
      className="w-52 h-11 text-[#0B1D3A]"
      aria-label={`Code-barres billet ${seed}`}
    >
      {bars.map((w, idx) => {
        const currentX = x;
        x += w + 1.5;
        return idx % 2 === 0 ? (
          <rect key={idx} x={currentX} y={0} width={w} height={44} fill="currentColor" />
        ) : null;
      })}
    </svg>
  );
}

export function ETicketModal({ booking, onClose }: ETicketModalProps) {
  const flight = booking.vol;
  const tickets = booking.billets;

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1D3A]/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Controls (hidden when printing) */}
        <div className="no-print px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-lg font-semibold text-[#0B1D3A]">
              Billet électronique · {booking.reference}
            </h2>
            <p className="text-xs text-slate-500">
              Document officiel imprimable ou enregistrable en PDF
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0E4D92] hover:bg-[#0B1D3A] rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Imprimer / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-[#0B1D3A] rounded-lg hover:bg-slate-200/60 cursor-pointer"
              aria-label="Fermer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Tickets Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {tickets.length === 0 ? (
            <div className="p-8 text-center border border-slate-200 rounded-lg">
              <p className="text-sm font-medium text-[#0B1D3A]">
                Aucun billet émis pour cette réservation.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Un billet électronique n’est généré qu’après validation du paiement (RG06).
              </p>
            </div>
          ) : (
            tickets.map((ticket) => {
              const pax = booking.passagers.find((p) => p.id === ticket.passagerId);
              return (
                <article
                  key={ticket.id}
                  className="print-ticket border border-slate-300 rounded-xl overflow-hidden bg-white break-inside-avoid"
                >
                  <div className="bg-[#0B1D3A] text-white px-6 py-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-display text-lg font-bold tracking-tight">
                        Air Royal du Tchad
                      </div>
                      <div className="text-xs text-slate-300">
                        Billet électronique · Vol intérieur République du Tchad
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-sm font-semibold text-[#F5C542] tabular-nums">
                        {ticket.numeroBillet}
                      </div>
                      <div className="text-xs text-slate-300">
                        Réf. {booking.reference} ·{' '}
                        {ticket.statut === 'valide'
                          ? 'Valide'
                          : ticket.statut === 'utilise'
                            ? 'Embarqué'
                            : 'Annulé'}
                      </div>
                    </div>
                  </div>

                  <div className="p-6 space-y-5">
                    {flight && (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-dashed border-slate-300">
                        <div>
                          <div className="font-mono text-2xl font-semibold text-[#0B1D3A]">
                            {flight.aeroportDepart?.code}
                          </div>
                          <div className="text-sm font-semibold text-[#0B1D3A]">
                            {flight.aeroportDepart?.ville}
                          </div>
                          <div className="text-xs text-slate-500">
                            {flight.aeroportDepart?.nom}
                          </div>
                          <div className="font-mono text-sm font-semibold text-[#0E4D92] mt-1 tabular-nums">
                            {formatTimeFr(flight.departDatetime)}
                          </div>
                        </div>

                        <div className="flex flex-col items-start sm:items-center text-xs text-slate-500">
                          <span className="font-mono font-semibold text-[#0B1D3A]">
                            {flight.numeroVol}
                          </span>
                          <span className="my-1 border-b border-slate-300 w-24 hidden sm:block" />
                          <span>{formatDuration(flight.dureeMinutes)} · Direct</span>
                          <span>{flight.appareil}</span>
                        </div>

                        <div className="sm:text-right">
                          <div className="font-mono text-2xl font-semibold text-[#0B1D3A]">
                            {flight.aeroportArrivee?.code}
                          </div>
                          <div className="text-sm font-semibold text-[#0B1D3A]">
                            {flight.aeroportArrivee?.ville}
                          </div>
                          <div className="text-xs text-slate-500">
                            {flight.aeroportArrivee?.nom}
                          </div>
                          <div className="font-mono text-sm font-semibold text-[#0E4D92] mt-1 tabular-nums">
                            {formatTimeFr(flight.arriveeDatetime)}
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                      <div>
                        <div className="text-xs text-slate-500">Passager</div>
                        <div className="font-semibold text-[#0B1D3A]">
                          {pax ? `${pax.prenom} ${pax.nom}` : 'Passager'}
                        </div>
                        {pax?.numeroPiece && (
                          <div className="text-xs text-slate-500 font-mono">
                            {pax.typePiece} · {pax.numeroPiece}
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">Date du vol</div>
                        <div className="font-medium text-[#0B1D3A]">
                          {flight ? formatDateFr(flight.departDatetime) : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">Classe / Siège</div>
                        <div className="font-semibold text-[#0B1D3A] tabular-nums">
                          {flight?.classe ?? 'Économique'} · {pax?.siege || 'Libre'}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">Statut / Tarif</div>
                        <div className="font-semibold text-[#0B1D3A]">
                          {bookingStatusLabel(booking.statut)}
                        </div>
                        <div className="text-xs font-mono text-slate-600 tabular-nums">
                          {flight ? formatFCFA(flight.tarif) : '—'}
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <DeterministicBarcode seed={`${ticket.numeroBillet}-${booking.reference}`} />
                        <div className="font-mono text-[11px] text-slate-500 mt-1">
                          {ticket.numeroBillet} · Émis le {formatDateFr(ticket.dateEmission)}
                        </div>
                      </div>
                      <div className="text-xs text-slate-500 sm:text-right max-w-xs">
                        Présentez-vous à l’enregistrement au moins 60 min avant le départ avec une
                        pièce d’identité valide.
                      </div>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
