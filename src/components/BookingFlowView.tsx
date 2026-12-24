import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Printer, XCircle } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import {
  type AppUser,
  type Booking,
  type Flight,
  bookingStatusLabel,
  formatDateFr,
  formatTimeFr,
  paymentMethodLabel,
} from '../types';
import { formatDuration, formatFCFA } from '../shared/chadAirports';

interface PassengerFormRow {
  nom: string;
  prenom: string;
  dateNaissance: string;
  typePiece: 'CNI' | 'Passeport' | 'Acte de naissance';
  numeroPiece: string;
  nationalite: string;
  telephone: string;
}

interface BookingFlowViewProps {
  flight: Flight | null;
  initialPassengers: number;
  existingBooking?: Booking | null;
  user: AppUser | null;
  onSignIn: () => void;
  onBack: () => void;
  onOpenTicket: (booking: Booking) => void;
  onGoToClientSpace: () => void;
  onBookingChanged: () => void;
}

export function BookingFlowView({
  flight: initialFlight,
  initialPassengers,
  existingBooking,
  user,
  onSignIn,
  onBack,
  onOpenTicket,
  onGoToClientSpace,
  onBookingChanged,
}: BookingFlowViewProps) {
  const [step, setStep] = useState<'passengers' | 'recap' | 'payment' | 'confirmation'>(
    existingBooking
      ? existingBooking.statut === 'confirmee'
        ? 'confirmation'
        : 'payment'
      : 'passengers',
  );

  const [booking, setBooking] = useState<Booking | null>(existingBooking ?? null);
  const flight = booking?.vol ?? initialFlight;

  const [paxRows, setPaxRows] = useState<PassengerFormRow[]>(() =>
    Array.from({ length: Math.max(1, initialPassengers) }, (_, i) => ({
      nom: i === 0 && user?.nom ? user.nom : '',
      prenom: i === 0 && user?.prenom ? user.prenom : '',
      dateNaissance: '1992-05-15',
      typePiece: 'CNI',
      numeroPiece: '',
      nationalite: 'Tchadienne',
      telephone: i === 0 && user?.telephone ? user.telephone : '',
    })),
  );
  const [notes, setNotes] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<
    'mobile_money_airtel' | 'mobile_money_moov' | 'carte_bancaire' | 'especes_agence'
  >('mobile_money_airtel');
  const [mobileNumber, setMobileNumber] = useState('+235 ');
  const [last4, setLast4] = useState('');
  const [paymentFeedback, setPaymentFeedback] = useState<{
    type: 'succes' | 'erreur' | 'info';
    text: string;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!flight) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <p className="text-sm text-slate-600">Aucun vol sélectionné.</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 px-4 py-2 text-sm font-semibold text-white bg-[#0E4D92] rounded-lg cursor-pointer"
        >
          Revenir à la recherche
        </button>
      </div>
    );
  }

  const updatePax = (idx: number, field: keyof PassengerFormRow, value: string) => {
    setPaxRows((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
  };

  const validatePassengers = (): boolean => {
    for (let i = 0; i < paxRows.length; i++) {
      const p = paxRows[i];
      if (!p.nom.trim() || !p.prenom.trim()) {
        setError(`Veuillez saisir le nom et le prénom du passager ${i + 1}.`);
        return false;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.dateNaissance)) {
        setError(`Date de naissance invalide pour le passager ${i + 1}.`);
        return false;
      }
      if (p.numeroPiece.trim().length < 2) {
        setError(`Veuillez saisir le numéro de pièce d’identité du passager ${i + 1}.`);
        return false;
      }
    }
    setError('');
    return true;
  };

  const handleCreateBooking = async () => {
    if (!user) {
      onSignIn();
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await authFetch('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          volId: flight.id,
          passagers: paxRows,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Impossible de créer la réservation.');
      setBooking(data.booking);
      setStep('payment');
      onBookingChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la réservation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayment = async (outcome: 'paye' | 'echoue' | 'en_attente') => {
    if (!booking) return;
    setSubmitting(true);
    setError('');
    setPaymentFeedback(null);
    try {
      const res = await authFetch('/api/payments/process', {
        method: 'POST',
        body: JSON.stringify({
          reference: booking.reference,
          moyen: paymentMethod,
          outcome,
          telephoneMobileMoney: mobileNumber,
          derniers4Chiffres: last4.replace(/\D/g, '').slice(-4),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur lors du paiement.');
      setBooking(data.booking);
      onBookingChanged();

      if (data.payment.statut === 'paye') {
        setPaymentFeedback({
          type: 'succes',
          text: `Paiement validé (${data.payment.referenceTransaction}). Vos billets électroniques sont émis.`,
        });
        setStep('confirmation');
      } else if (data.payment.statut === 'echoue') {
        setPaymentFeedback({
          type: 'erreur',
          text: `Simulation d’échec enregistrée (${data.payment.referenceTransaction}). Conformément à la règle RG07, aucun billet n’a été émis. Vous pouvez réessayer le paiement.`,
        });
      } else {
        setPaymentFeedback({
          type: 'info',
          text: `Règlement en agence enregistré (${data.payment.referenceTransaction}). Votre réservation reste en attente de validation par un agent Air Royal du Tchad.`,
        });
        setStep('confirmation');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setSubmitting(false);
    }
  };

  const totalPrice = booking ? booking.montantTotal : flight.tarif * paxRows.length;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B1D3A] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Retour
      </button>

      {/* Progress steps */}
      <div className="flex flex-wrap items-center gap-4 pb-6 mb-8 border-b border-slate-200 text-sm">
        {[
          { id: 'passengers', label: '1. Passagers' },
          { id: 'recap', label: '2. Récapitulatif' },
          { id: 'payment', label: '3. Paiement' },
          { id: 'confirmation', label: '4. Confirmation & Billet' },
        ].map((s, idx, arr) => (
          <div key={s.id} className="flex items-center gap-4">
            <span
              className={
                step === s.id
                  ? 'font-bold text-[#0E4D92]'
                  : 'font-medium text-slate-500'
              }
            >
              {s.label}
            </span>
            {idx < arr.length - 1 && <span className="text-slate-300">/</span>}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Step Column */}
        <div className="lg:col-span-8 space-y-6">
          {error && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800" role="alert">
              {error}
            </div>
          )}

          {paymentFeedback && (
            <div
              className={`p-4 rounded-lg border text-sm flex items-start gap-3 ${
                paymentFeedback.type === 'succes'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : paymentFeedback.type === 'erreur'
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {paymentFeedback.type === 'succes' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-700" />
              ) : paymentFeedback.type === 'erreur' ? (
                <XCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-700" />
              ) : null}
              <span>{paymentFeedback.text}</span>
            </div>
          )}

          {step === 'passengers' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div>
                <h1 className="text-xl font-bold text-[#0B1D3A]">
                  Informations des passagers ({paxRows.length})
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Les noms et numéros de pièce doivent correspondre aux documents présentés à
                  l’aéroport.
                </p>
              </div>

              {!user && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-sm text-slate-700">
                    Connectez-vous pour enregistrer votre réservation et retrouver vos billets.
                  </div>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1D3A] rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    Se connecter
                  </button>
                </div>
              )}

              {paxRows.map((p, idx) => (
                <div key={idx} className="pt-5 border-t border-slate-200 space-y-4">
                  <h2 className="text-sm font-semibold text-[#0B1D3A]">
                    Passager {idx + 1}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Nom *
                      </label>
                      <input
                        type="text"
                        required
                        value={p.nom}
                        onChange={(e) => updatePax(idx, 'nom', e.target.value)}
                        placeholder="Ex : Mahamat"
                        className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D92]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Prénom *
                      </label>
                      <input
                        type="text"
                        required
                        value={p.prenom}
                        onChange={(e) => updatePax(idx, 'prenom', e.target.value)}
                        placeholder="Ex : Djibrine"
                        className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D92]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Date de naissance *
                      </label>
                      <input
                        type="date"
                        required
                        value={p.dateNaissance}
                        onChange={(e) => updatePax(idx, 'dateNaissance', e.target.value)}
                        className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D92]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Téléphone
                      </label>
                      <input
                        type="tel"
                        value={p.telephone}
                        onChange={(e) => updatePax(idx, 'telephone', e.target.value)}
                        placeholder="+235 66 00 00 00"
                        className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D92]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Type de pièce *
                      </label>
                      <select
                        value={p.typePiece}
                        onChange={(e) => updatePax(idx, 'typePiece', e.target.value)}
                        className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="CNI">CNI</option>
                        <option value="Passeport">Passeport</option>
                        <option value="Acte de naissance">Acte de naissance</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Numéro de pièce *
                      </label>
                      <input
                        type="text"
                        required
                        value={p.numeroPiece}
                        onChange={(e) => updatePax(idx, 'numeroPiece', e.target.value)}
                        placeholder="Ex : TD-1234567"
                        className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D92]"
                      />
                    </div>
                  </div>
                </div>
              ))}

              <div className="pt-4 border-t border-slate-200">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Remarques ou besoin particulier (optionnel)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full p-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D92]"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (validatePassengers()) setStep('recap');
                  }}
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0E4D92] hover:bg-[#0B1D3A] rounded-lg transition-colors cursor-pointer"
                >
                  Continuer vers le récapitulatif
                </button>
              </div>
            </div>
          )}

          {step === 'recap' && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div>
                <h1 className="text-xl font-bold text-[#0B1D3A]">
                  Récapitulatif avant réservation
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Vérifiez l’itinéraire et la liste des voyageurs avant de bloquer temporairement
                  vos places.
                </p>
              </div>

              <div className="divide-y divide-slate-100 border-y border-slate-200">
                {paxRows.map((p, idx) => (
                  <div key={idx} className="py-3 flex items-center justify-between text-sm">
                    <div>
                      <div className="font-semibold text-[#0B1D3A]">
                        {p.prenom} {p.nom}
                      </div>
                      <div className="text-xs text-slate-500">
                        Né(e) le {p.dateNaissance} · {p.typePiece} : {p.numeroPiece}
                      </div>
                    </div>
                    <span className="font-mono text-xs text-slate-600 tabular-nums">
                      {formatFCFA(flight.tarif)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep('passengers')}
                  className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Modifier les passagers
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCreateBooking}
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0E4D92] hover:bg-[#0B1D3A] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {submitting
                    ? 'Enregistrement...'
                    : user
                      ? 'Confirmer la réservation et passer au paiement'
                      : 'Se connecter pour réserver'}
                </button>
              </div>
            </div>
          )}

          {step === 'payment' && booking && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div>
                <div className="text-xs font-semibold text-amber-700 mb-1">
                  Mode démonstration / simulation académique — Aucune donnée bancaire sensible n’est
                  enregistrée
                </div>
                <h1 className="text-xl font-bold text-[#0B1D3A]">
                  Paiement de la réservation {booking.reference}
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Vos {booking.nombrePassagers} place(s) sont bloquées temporairement. Choisissez un
                  moyen de paiement ci-dessous.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { id: 'mobile_money_airtel', label: 'Airtel Money Tchad', sub: 'Paiement mobile instantané' },
                  { id: 'mobile_money_moov', label: 'Moov Money Tchad', sub: 'Paiement mobile instantané' },
                  { id: 'carte_bancaire', label: 'Carte bancaire', sub: 'Visa / Mastercard (simulé)' },
                  { id: 'especes_agence', label: 'Espèces en agence', sub: 'Validation par un agent' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setPaymentMethod(
                        m.id as
                          | 'mobile_money_airtel'
                          | 'mobile_money_moov'
                          | 'carte_bancaire'
                          | 'especes_agence',
                      )
                    }
                    className={`p-4 text-left border rounded-lg transition-colors cursor-pointer ${
                      paymentMethod === m.id
                        ? 'border-[#0E4D92] bg-[#0E4D92]/5'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-sm font-semibold text-[#0B1D3A]">{m.label}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{m.sub}</div>
                  </button>
                ))}
              </div>

              {(paymentMethod === 'mobile_money_airtel' ||
                paymentMethod === 'mobile_money_moov') && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Numéro Mobile Money (optionnel pour la simulation)
                  </label>
                  <input
                    type="tel"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="+235 66 12 34 56"
                    className="w-full max-w-sm h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              {paymentMethod === 'carte_bancaire' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    4 derniers chiffres uniquement (ne saisissez jamais de numéro complet ni CVV)
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={last4}
                    onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="4242"
                    className="w-32 h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center gap-3">
                {paymentMethod === 'especes_agence' ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handlePayment('en_attente')}
                    className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0B1D3A] hover:bg-[#0E4D92] disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    {submitting ? 'Traitement...' : 'Enregistrer le paiement en agence'}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handlePayment('paye')}
                      className="px-6 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      {submitting
                        ? 'Validation...'
                        : `Valider le paiement (${formatFCFA(booking.montantTotal)})`}
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handlePayment('echoue')}
                      className="px-4 py-2.5 text-sm font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      Simuler un échec (test RG07)
                    </button>
                  </>
                )}
              </div>

              {booking.paiements.length > 0 && (
                <div className="pt-4 border-t border-slate-100">
                  <div className="text-xs font-semibold text-slate-600 mb-2">
                    Historique des tentatives de paiement
                  </div>
                  <div className="space-y-1.5 text-xs text-slate-600">
                    {booking.paiements.map((pay) => (
                      <div key={pay.id} className="flex items-center justify-between gap-2">
                        <span className="font-mono">
                          {pay.referenceTransaction} · {paymentMethodLabel(pay.moyen)}
                        </span>
                        <span className="font-semibold">
                          {pay.statut === 'paye'
                            ? 'Payé'
                            : pay.statut === 'echoue'
                              ? 'Échoué'
                              : 'En attente'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {step === 'confirmation' && booking && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-[#0B1D3A]">
                  {booking.statut === 'confirmee'
                    ? 'Réservation confirmée et billets émis'
                    : 'Réservation enregistrée en attente de validation'}
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Référence unique :{' '}
                  <span className="font-mono font-semibold text-[#0B1D3A]">
                    {booking.reference}
                  </span>{' '}
                  · Statut : {bookingStatusLabel(booking.statut)}
                </p>
              </div>

              {booking.billets.length > 0 && (
                <div className="divide-y divide-slate-100 border-y border-slate-200">
                  {booking.billets.map((t) => {
                    const pax = booking.passagers.find((p) => p.id === t.passagerId);
                    return (
                      <div key={t.id} className="py-3 flex items-center justify-between text-sm">
                        <div>
                          <div className="font-mono font-semibold text-[#0E4D92]">
                            {t.numeroBillet}
                          </div>
                          <div className="text-xs text-slate-600">
                            {pax ? `${pax.prenom} ${pax.nom}` : 'Passager'} · Siège{' '}
                            {pax?.siege || 'Libre'}
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-emerald-700">Valide</span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                {booking.billets.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onOpenTicket(booking)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0E4D92] hover:bg-[#0B1D3A] rounded-lg cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    Afficher / Imprimer les billets (PDF)
                  </button>
                )}
                <button
                  type="button"
                  onClick={onGoToClientSpace}
                  className="px-5 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Aller à mes réservations
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Flight Summary Sidebar */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="text-xs font-semibold text-slate-500">Résumé du vol</div>
          <div>
            <div className="font-mono text-sm font-semibold text-[#0E4D92]">
              {flight.numeroVol} · {flight.classe}
            </div>
            <div className="text-lg font-bold text-[#0B1D3A] mt-1">
              {flight.aeroportDepart?.ville} → {flight.aeroportArrivee?.ville}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {flight.aeroportDepart?.code} / {flight.aeroportArrivee?.code} ·{' '}
              {formatDuration(flight.dureeMinutes)}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 text-sm space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-600">Date</span>
              <span className="font-medium text-[#0B1D3A]">
                {formatDateFr(flight.departDatetime)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Horaires</span>
              <span className="font-mono font-medium text-[#0B1D3A] tabular-nums">
                {formatTimeFr(flight.departDatetime)} – {formatTimeFr(flight.arriveeDatetime)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Appareil</span>
              <span className="text-[#0B1D3A]">{flight.appareil}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Passagers</span>
              <span className="font-mono text-[#0B1D3A] tabular-nums">
                {booking ? booking.nombrePassagers : paxRows.length}
              </span>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-baseline justify-between">
            <span className="text-sm font-semibold text-[#0B1D3A]">Total à payer</span>
            <span className="font-mono text-xl font-bold text-[#0B1D3A] tabular-nums">
              {formatFCFA(totalPrice)}
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
