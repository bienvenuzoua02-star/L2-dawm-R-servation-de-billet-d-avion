export type UserRole = 'client' | 'agent' | 'admin';

export interface AppUser {
  id: number;
  uid: string;
  nom: string;
  prenom: string;
  email: string;
  telephone: string;
  dateNaissance: string;
  role: UserRole;
  statut: 'actif' | 'inactif';
  createdAt: string;
}

export interface Airport {
  id: number;
  code: string;
  nom: string;
  ville: string;
  pays: string;
  type: 'aeroport' | 'aerodrome';
  region: string;
  actif: boolean;
}

export interface Flight {
  id: number;
  numeroVol: string;
  aeroportDepartId: number;
  aeroportArriveeId: number;
  departDatetime: string;
  arriveeDatetime: string;
  dureeMinutes: number;
  classe: 'Économique' | 'Affaires';
  appareil: string;
  capacite: number;
  placesDisponibles: number;
  tarif: number;
  statut: 'ouvert' | 'complet' | 'suspendu' | 'annule' | 'termine';
  aeroportDepart: Airport | null;
  aeroportArrivee: Airport | null;
}

export interface Passenger {
  id: number;
  reservationId: number;
  nom: string;
  prenom: string;
  dateNaissance: string;
  typePiece: 'CNI' | 'Passeport' | 'Acte de naissance';
  numeroPiece: string;
  nationalite: string;
  telephone: string;
  siege: string;
}

export interface Payment {
  id: number;
  reservationId: number;
  reservationReference?: string;
  referenceTransaction: string;
  montant: number;
  moyen:
    | 'carte_bancaire'
    | 'mobile_money_airtel'
    | 'mobile_money_moov'
    | 'especes_agence'
    | 'simulation';
  modeDemo: boolean;
  statut: 'en_attente' | 'paye' | 'echoue' | 'rembourse' | 'annule';
  detailsMasques: string;
  datePaiement: string;
}

export interface Ticket {
  id: number;
  reservationId: number;
  passagerId: number;
  numeroBillet: string;
  dateEmission: string;
  statut: 'valide' | 'utilise' | 'annule';
}

export interface Booking {
  id: number;
  reference: string;
  utilisateurId: number;
  volId: number;
  dateReservation: string;
  nombrePassagers: number;
  montantTotal: number;
  statut: 'en_attente' | 'confirmee' | 'annulee' | 'remboursee' | 'expiree';
  expirationPaiement: string;
  notes: string;
  vol: Flight | null;
  utilisateur: {
    id: number;
    nom: string;
    prenom: string;
    email: string;
    telephone: string;
    role: string;
  } | null;
  passagers: Passenger[];
  paiements: Payment[];
  billets: Ticket[];
}

export interface AppNotification {
  id: number;
  utilisateurId: number;
  titre: string;
  message: string;
  type: 'info' | 'succes' | 'alerte' | 'erreur';
  lue: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: number;
  utilisateurId: number | null;
  utilisateurEmail: string;
  action: string;
  entite: string;
  entiteId: string;
  details: string;
  createdAt: string;
}

export interface SearchParams {
  origin: string;
  destination: string;
  date: string;
  passengers: number;
  classe: string;
}

export type AppView =
  | 'accueil'
  | 'vols'
  | 'reservation'
  | 'verifier'
  | 'espace-client'
  | 'admin';

export function formatDateFr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

export function formatTimeFr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(d);
}

export function bookingStatusLabel(statut: string): string {
  switch (statut) {
    case 'en_attente':
      return 'En attente';
    case 'confirmee':
      return 'Confirmée';
    case 'annulee':
      return 'Annulée';
    case 'remboursee':
      return 'Remboursée';
    case 'expiree':
      return 'Expirée';
    default:
      return statut;
  }
}

export function paymentStatusLabel(statut: string): string {
  switch (statut) {
    case 'en_attente':
      return 'En attente';
    case 'paye':
      return 'Payé';
    case 'echoue':
      return 'Échoué';
    case 'rembourse':
      return 'Remboursé';
    case 'annule':
      return 'Annulé';
    default:
      return statut;
  }
}

export function paymentMethodLabel(moyen: string): string {
  switch (moyen) {
    case 'mobile_money_airtel':
      return 'Airtel Money';
    case 'mobile_money_moov':
      return 'Moov Money';
    case 'carte_bancaire':
      return 'Carte bancaire';
    case 'especes_agence':
      return 'Espèces en agence';
    default:
      return 'Simulation';
  }
}

export function statusTextClass(statut: string): string {
  switch (statut) {
    case 'confirmee':
    case 'paye':
    case 'valide':
    case 'ouvert':
      return 'text-emerald-700 font-semibold';
    case 'en_attente':
    case 'suspendu':
      return 'text-amber-700 font-semibold';
    case 'annulee':
    case 'annule':
    case 'echoue':
    case 'complet':
      return 'text-red-700 font-semibold';
    case 'remboursee':
    case 'rembourse':
    case 'utilise':
      return 'text-[#0E4D92] font-semibold';
    default:
      return 'text-slate-600 font-medium';
  }
}
