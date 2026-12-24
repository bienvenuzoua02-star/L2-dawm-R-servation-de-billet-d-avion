import { Link } from 'react-router-dom';

export function NotFoundView() {
  return (
    <div className="max-w-xl mx-auto px-4 py-24 text-center">
      <div className="font-mono text-sm font-semibold text-[#0E4D92]">404</div>
      <h1 className="text-3xl font-bold text-[#0B1D3A] mt-2">Page introuvable</h1>
      <p className="text-sm text-slate-600 mt-3">
        L’adresse demandée n’existe pas ou a été déplacée. Revenez vers l’accueil ou consultez les
        vols intérieurs disponibles au Tchad.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/"
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B1D3A] hover:bg-[#0E4D92] rounded-lg transition-colors"
        >
          Retour à l’accueil
        </Link>
        <Link
          to="/vols"
          className="px-5 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
        >
          Consulter les vols
        </Link>
      </div>
    </div>
  );
}
