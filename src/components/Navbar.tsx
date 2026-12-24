import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import type { AppUser } from '../types';

interface NavbarProps {
  user: AppUser | null;
  unreadCount: number;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function Navbar({
  user,
  unreadCount,
  authLoading,
  onSignIn,
  onSignOut,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isStaff = user?.role === 'agent' || user?.role === 'admin';
  const navItems: Array<{ to: string; label: string; end?: boolean }> = [
    { to: '/', label: 'Accueil', end: true },
    { to: '/vols', label: 'Vols' },
    { to: '/reseau', label: 'Réseau' },
    { to: '/verifier', label: 'Vérifier billet' },
  ];
  if (user) {
    navItems.push({
      to: '/mes-reservations',
      label: unreadCount > 0 ? `Mes réservations (${unreadCount})` : 'Mes réservations',
    });
  }
  if (isStaff) {
    navItems.push({ to: '/admin', label: 'Administration' });
  }

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element Brand Wordmark */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#0B1D3A] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E4D92] rounded"
        >
          Air Royal du Tchad
        </Link>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Navigation principale">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `py-1 text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E4D92] rounded-t ${
                  isActive
                    ? 'border-[#0E4D92] text-[#0B1D3A] font-semibold'
                    : 'border-transparent text-slate-600 hover:text-[#0B1D3A] font-medium'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Zone 3: Primary action */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E4D92]"
              title={`Connecté : ${user.email}`}
            >
              <span className="max-w-[140px] truncate">
                {user.prenom || user.email.split('@')[0]}
              </span>
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1D3A] hover:bg-[#0E4D92] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E4D92]"
            >
              {authLoading ? 'Chargement...' : 'Connexion'}
            </button>
          )}
        </div>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="md:hidden inline-flex items-center justify-center w-10 h-10 text-[#0B1D3A] rounded-lg hover:bg-slate-100 cursor-pointer"
          aria-label={mobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileOpen && (
        <div className="md:hidden bg-white border-t border-slate-200 px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `block w-full text-left px-3 py-2.5 text-sm rounded-lg transition-colors ${
                  isActive
                    ? 'bg-[#0E4D92]/10 text-[#0B1D3A] font-semibold'
                    : 'text-slate-700 hover:bg-slate-50 font-medium'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
          <div className="pt-2 border-t border-slate-100">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onSignOut();
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg"
              >
                <span>Déconnexion ({user.email})</span>
                <LogOut className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onSignIn();
                }}
                disabled={authLoading}
                className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#0B1D3A] rounded-lg"
              >
                Connexion
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
