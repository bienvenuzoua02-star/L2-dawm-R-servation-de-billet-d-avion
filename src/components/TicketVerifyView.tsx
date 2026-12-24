import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Search } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import {
  type AppUser,
  type Flight,
  bookingStatusLabel,
  formatDateFr,
  formatTimeFr,
  statusTextClass,
} from '../types';

interface VerifyResult {
  valid: boolean;
  canCheckIn: boolean;
  reference: string;
  statutReservation: string;
  vol: Flight | null;
  billets: Array<{
    numeroBillet: string;
    statut: string;
    dateEmission: string;
    siege: string;
    passager: string;
    typePiece?: string;
    numeroPiece?: string;
  }>;
}

interface TicketVerifyViewProps {
  user: AppUser | null;
}

export function TicketVerifyView({ user }: TicketVerifyViewProps) {
  const { code: urlCode } = useParams<{ code?: string }>();
  const navigate = useNavigate();
  const [code, setCode] = useState(urlCode ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [checkinMsg, setCheckinMsg] = useState('');

  const runVerify = async (raw: string) => {
    const cleaned = raw.trim().toUpperCase();
    if (!cleaned) return;
    setLoading(true);
    setError('');
    setCheckinMsg('');
    setResult(null);

    try {
      const res = await authFetch(`/api/tickets/verify/${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Billet introuvable.');
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la vérification.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (urlCode) {
      const upper = urlCode.toUpperCase();
      setCode(upper);
      runVerify(upper);
    }
  }, [urlCode, user?.id]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) return;
    if (urlCode?.toUpperCase() === cleaned) {
      await runVerify(cleaned);
    } else {
      navigate(`/verifier/${encodeURIComponent(cleaned)}`);
    }
  };

  const handleCheckIn = async (numeroBillet: string) => {
    setCheckinMsg('');
    setError('');
    try {
      const res = await authFetch(
        `/api/admin/tickets/${encodeURIComponent(numeroBillet)}/checkin`,
        { method: 'POST' },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Impossible de valider ce billet.');
      setCheckinMsg(`Billet ${numeroBillet} validé à l’embarquement.`);
      setResult((prev) =>
        prev
          ? {
              ...prev,
              billets: prev.billets.map((t) =>
                t.numeroBillet === numeroBillet ? { ...t, statut: 'utilise' } : t,
              ),
            }
          : prev,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la validation.');
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1D3A] tracking-tight">
          Vérification de billet électronique
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Saisissez un numéro de billet (<span className="font-mono">TKT-ART-...</span>) ou une
          référence de réservation (<span className="font-mono">ART-...</span>) pour vérifier sa
          validité.
        </p>
      </div>

      <form
        onSubmit={handleVerify}
        className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row gap-3"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Ex : TKT-ART-A1B2C3D4 ou ART-1234ABCD"
            className="w-full h-11 pl-10 pr-3 text-sm font-mono uppercase bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D92]"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !code.trim()}
          className="h-11 px-6 text-sm font-semibold text-white bg-[#0E4D92] hover:bg-[#0B1D3A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          {loading ? 'Vérification...' : 'Vérifier'}
        </button>
      </form>

      {error && (
        <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
          {error}
        </div>
      )}

      {checkinMsg && (
        <div className="mt-6 p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-800">
          {checkinMsg}
        </div>
      )}

      {result && (
        <div className="mt-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50">
            <div>
              <div className="font-mono text-sm font-semibold text-[#0B1D3A]">
                Référence : {result.reference}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                Statut réservation :{' '}
                <span className={statusTextClass(result.statutReservation)}>
                  {bookingStatusLabel(result.statutReservation)}
                </span>
              </div>
            </div>
            <div className={`text-sm font-semibold ${result.valid ? 'text-emerald-700' : 'text-red-700'}`}>
              {result.valid ? 'Billet valide' : 'Non valide'}
            </div>
          </div>

          {result.vol && (
            <div className="px-6 py-5 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div>
                <div className="text-xs text-slate-500">Vol</div>
                <div className="font-mono font-semibold text-[#0B1D3A]">
                  {result.vol.numeroVol}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Itinéraire</div>
                <div className="font-semibold text-[#0B1D3A]">
                  {result.vol.aeroportDepart?.ville} → {result.vol.aeroportArrivee?.ville}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Départ</div>
                <div className="font-medium text-[#0B1D3A] tabular-nums">
                  {formatDateFr(result.vol.departDatetime)} · {formatTimeFr(result.vol.departDatetime)}
                </div>
              </div>
            </div>
          )}

          <div className="divide-y divide-slate-100">
            {result.billets.length === 0 ? (
              <div className="px-6 py-6 text-sm text-slate-500">
                Aucun billet électronique émis (paiement non encore confirmé).
              </div>
            ) : (
              result.billets.map((t) => (
                <div
                  key={t.numeroBillet}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-mono text-sm font-semibold text-[#0B1D3A]">
                      {t.numeroBillet}
                    </div>
                    <div className="text-sm text-slate-700 mt-0.5">
                      {t.passager}
                      {t.siege ? ` · Siège ${t.siege}` : ''}
                      {t.numeroPiece ? ` · ${t.typePiece} ${t.numeroPiece}` : ''}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Statut :{' '}
                      <span className={statusTextClass(t.statut)}>
                        {t.statut === 'valide'
                          ? 'Valide'
                          : t.statut === 'utilise'
                            ? 'Embarqué'
                            : 'Annulé'}
                      </span>
                    </div>
                  </div>
                  {result.canCheckIn && t.statut === 'valide' && (
                    <button
                      type="button"
                      onClick={() => handleCheckIn(t.numeroBillet)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Valider l’embarquement
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
