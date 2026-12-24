import { useState } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { calculateAge, getMaxAdultBirthDate, isAtLeast18 } from '../shared/chadAirports';
import type { AppUser } from '../types';

interface AuthGateViewProps {
  user: AppUser | null;
  authLoading: boolean;
  error: string;
  onSignIn: () => void;
  onSignOut: () => void;
  onProfileCompleted: (updated: AppUser) => void;
}

export function isProfileComplete(user: AppUser | null): boolean {
  if (!user) return false;
  return Boolean(
    user.nom.trim().length >= 1 &&
      user.prenom.trim().length >= 1 &&
      user.telephone.trim().length >= 6 &&
      isAtLeast18(user.dateNaissance),
  );
}

export function AuthGateView({
  user,
  authLoading,
  error: externalError,
  onSignIn,
  onSignOut,
  onProfileCompleted,
}: AuthGateViewProps) {
  const [nom, setNom] = useState(user?.nom ?? '');
  const [prenom, setPrenom] = useState(user?.prenom ?? '');
  const [telephone, setTelephone] = useState(user?.telephone || '+235 ');
  const [dateNaissance, setDateNaissance] = useState(user?.dateNaissance ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const maxAdultDate = getMaxAdultBirthDate();
  const typedAge = dateNaissance ? calculateAge(dateNaissance) : null;
  const isUnderage = typedAge !== null && typedAge < 18;

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNom = nom.trim();
    const cleanPrenom = prenom.trim();
    const cleanTel = telephone.trim();

    if (!cleanNom || !cleanPrenom) {
      setFormError('Veuillez renseigner votre nom et votre prénom.');
      return;
    }
    if (cleanTel.replace(/\D/g, '').length < 6) {
      setFormError('Veuillez renseigner un numéro de téléphone valide (ex : +235 66 00 00 00).');
      return;
    }
    if (!dateNaissance) {
      setFormError('Veuillez renseigner votre date de naissance.');
      return;
    }
    if (!isAtLeast18(dateNaissance)) {
      setFormError(
        'Accès refusé : vous devez être âgé(e) d’au moins 18 ans pour créer un compte et accéder à Air Royal du Tchad.',
      );
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      const res = await authFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          nom: cleanNom,
          prenom: cleanPrenom,
          telephone: cleanTel,
          dateNaissance,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Impossible de finaliser le compte.');
      }
      onProfileCompleted(data.user);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full flex flex-col justify-center overflow-hidden bg-[#0B1D3A]">
      <img
        src="/assets/aistudio/fond_dd6caec0.jpg"
        alt="Aéroport international Hassan Djamous à N'Djamena"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
      <div
        className="absolute inset-0 bg-gradient-to-br from-[#07152B]/85 via-[#07152B]/70 to-[#0B1D3A]/90"
        aria-hidden="true"
      />

      <main className="relative z-10 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left brand presentation */}
          <div className="lg:col-span-6 text-white space-y-5">
            <div className="font-display text-2xl font-bold tracking-tight text-white">
              Air Royal du Tchad
            </div>
            <h1 className="font-display text-[clamp(2rem,4vw,3.25rem)] font-bold leading-[1.08] tracking-tight">
              Accès réservé aux membres majeurs (18+)
            </h1>
            <p className="text-base text-slate-200 leading-relaxed max-w-lg">
              Créez votre compte personnel avant d’accéder aux horaires, aux réservations de vols,
              aux billets électroniques et à l’ensemble des 31 localités tchadiennes desservies.
            </p>
            <div className="pt-4 border-t border-white/20 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-200">
              <span>Âge minimum : 18 ans</span>
              <span aria-hidden="true">·</span>
              <span>6 aéroports principaux (ADAC)</span>
              <span aria-hidden="true">·</span>
              <span>25 aérodromes régionaux</span>
            </div>
          </div>

          {/* Right auth / registration card */}
          <div className="lg:col-span-6 flex lg:justify-end">
            <div className="w-full max-w-md bg-white rounded-xl shadow-2xl border border-slate-200 p-6 sm:p-8">
              {authLoading ? (
                <div className="py-12 text-center space-y-3">
                  <div className="w-8 h-8 border-2 border-[#0E4D92] border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-sm text-slate-600">Vérification de votre session...</p>
                </div>
              ) : !user ? (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-xl font-bold text-[#0B1D3A]">
                      Créer un compte ou se connecter
                    </h2>
                    <p className="text-sm text-slate-600 mt-1.5">
                      L’inscription est obligatoire et réservée aux personnes âgées de{' '}
                      <strong className="text-[#0B1D3A]">18 ans ou plus</strong>.
                    </p>
                  </div>

                  {(externalError || formError) && (
                    <div
                      className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-800"
                      role="alert"
                    >
                      {externalError || formError}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={onSignIn}
                    className="w-full h-12 px-5 inline-flex items-center justify-center gap-3 text-sm font-semibold text-white bg-[#0B1D3A] hover:bg-[#0E4D92] rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E4D92]"
                  >
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#FFFFFF"
                        d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.27-.96 2.34-2.04 3.06v2.54h3.3c1.93-1.78 3.04-4.4 3.04-7.5 0-.72-.06-1.42-.18-2.1z"
                      />
                      <path
                        fill="#E2E8F0"
                        d="M12.17 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.54c-.91.61-2.08.98-3.46.98-2.66 0-4.91-1.8-5.72-4.21H3.04v2.63A10.2 10.2 0 0 0 12.17 22z"
                      />
                      <path
                        fill="#CBD5E1"
                        d="M6.45 13.76a6.12 6.12 0 0 1 0-3.92V7.21H3.04a10.2 10.2 0 0 0 0 9.18l3.41-2.63z"
                      />
                      <path
                        fill="#F8FAFC"
                        d="M12.17 5.83c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.24 2.77 14.93 1.8 12.17 1.8A10.2 10.2 0 0 0 3.04 7.21l3.41 2.63c.81-2.41 3.06-4.01 5.72-4.01z"
                      />
                    </svg>
                    Créer mon compte / Continuer avec Google
                  </button>

                  <div className="pt-4 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-500">
                    <ShieldCheck className="w-4 h-4 text-[#0E4D92] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      Après authentification, vous renseignerez vos coordonnées et votre date de
                      naissance afin de confirmer votre majorité (18 ans minimum).
                    </span>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleCompleteProfile} className="space-y-4">
                  <div>
                    <p className="text-xs font-semibold text-[#0E4D92] mb-1">
                      Étape 2 sur 2 · Vérification de l’identité et de l’âge
                    </p>
                    <h2 className="text-xl font-bold text-[#0B1D3A]">
                      Complétez vos informations
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">
                      L’accès à Air Royal du Tchad est strictement réservé aux personnes âgées de
                      18 ans ou plus.
                    </p>
                  </div>

                  {(externalError || formError) && (
                    <div
                      className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-800"
                      role="alert"
                    >
                      {externalError || formError}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Adresse e-mail vérifiée
                    </label>
                    <input
                      type="email"
                      disabled
                      value={user.email}
                      className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-200 text-slate-500 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Nom *
                      </label>
                      <input
                        type="text"
                        required
                        value={nom}
                        onChange={(e) => setNom(e.target.value)}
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
                        value={prenom}
                        onChange={(e) => setPrenom(e.target.value)}
                        placeholder="Ex : Djibrine"
                        className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D92]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Téléphone (Tchad) *
                      </label>
                      <input
                        type="tel"
                        required
                        value={telephone}
                        onChange={(e) => setTelephone(e.target.value)}
                        placeholder="+235 66 00 00 00"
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
                        max={maxAdultDate}
                        value={dateNaissance}
                        onChange={(e) => {
                          setDateNaissance(e.target.value);
                          setFormError('');
                        }}
                        className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0E4D92]"
                      />
                    </div>
                  </div>

                  {typedAge !== null && (
                    <p
                      className={`text-xs font-medium ${
                        isUnderage ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {isUnderage
                        ? `Âge calculé : ${typedAge} ans. Accès refusé (18 ans minimum requis).`
                        : `Âge calculé : ${typedAge} ans (éligible).`}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || isUnderage}
                    className="w-full h-11 px-4 text-sm font-semibold text-white bg-[#0E4D92] hover:bg-[#0B1D3A] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    {submitting
                      ? 'Vérification...'
                      : 'Créer mon compte et accéder à l’application'}
                  </button>

                  <div className="pt-2 border-t border-slate-100 flex justify-center">
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0B1D3A] cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      Utiliser un autre compte
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
