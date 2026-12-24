export interface ChadAirportSeed {
  code: string;
  ville: string;
  nom: string;
  type: 'aeroport' | 'aerodrome';
  region: string;
  distanceDepuisNdjKm: number;
}

/**
 * Liste officielle exclusive des 31 villes tchadiennes desservies par Air Royal du Tchad :
 * - 6 villes avec aéroport principal (ADAC)
 * - 25 villes et localités avec aérodrome
 */
export const CHAD_AIRPORTS_SEED: ChadAirportSeed[] = [
  // 1. Villes avec aéroport (6)
  {
    code: 'NDJ',
    ville: "N'Djamena",
    nom: 'Aéroport international Hassan Djamous',
    type: 'aeroport',
    region: "N'Djamena",
    distanceDepuisNdjKm: 0,
  },
  {
    code: 'MQQ',
    ville: 'Moundou',
    nom: 'Aéroport de Moundou',
    type: 'aeroport',
    region: 'Logone Occidental',
    distanceDepuisNdjKm: 405,
  },
  {
    code: 'SRH',
    ville: 'Sarh',
    nom: 'Aéroport de Sarh',
    type: 'aeroport',
    region: 'Moyen-Chari',
    distanceDepuisNdjKm: 490,
  },
  {
    code: 'AEH',
    ville: 'Abéché',
    nom: "Aéroport d'Abéché",
    type: 'aeroport',
    region: 'Ouaddaï',
    distanceDepuisNdjKm: 635,
  },
  {
    code: 'FYT',
    ville: 'Faya-Largeau',
    nom: 'Aéroport de Faya',
    type: 'aeroport',
    region: 'Borkou',
    distanceDepuisNdjKm: 790,
  },
  {
    code: 'ADJ',
    ville: 'Amdjarass',
    nom: "Aéroport d'Amdjarass",
    type: 'aeroport',
    region: 'Ennedi-Est',
    distanceDepuisNdjKm: 880,
  },

  // 2. Villes et localités avec aérodrome (25)
  {
    code: 'AMO',
    ville: 'Mao',
    nom: 'Aérodrome de Mao',
    type: 'aerodrome',
    region: 'Kanem',
    distanceDepuisNdjKm: 235,
  },
  {
    code: 'AMT',
    ville: 'Am Timan',
    nom: "Aérodrome d'Am Timan",
    type: 'aerodrome',
    region: 'Salamat',
    distanceDepuisNdjKm: 590,
  },
  {
    code: 'ATV',
    ville: 'Ati',
    nom: "Aérodrome d'Ati",
    type: 'aerodrome',
    region: 'Batha',
    distanceDepuisNdjKm: 375,
  },
  {
    code: 'OTC',
    ville: 'Bol',
    nom: 'Aérodrome de Bol',
    type: 'aerodrome',
    region: 'Lac',
    distanceDepuisNdjKm: 155,
  },
  {
    code: 'BRD',
    ville: 'Bardai',
    nom: 'Aérodrome de Bardai',
    type: 'aerodrome',
    region: 'Tibesti',
    distanceDepuisNdjKm: 1030,
  },
  {
    code: 'ZOR',
    ville: 'Zouar',
    nom: 'Aérodrome de Zouar',
    type: 'aerodrome',
    region: 'Tibesti',
    distanceDepuisNdjKm: 935,
  },
  {
    code: 'BKR',
    ville: 'Bokoro',
    nom: 'Aérodrome de Bokoro',
    type: 'aerodrome',
    region: 'Hadjer-Lamis',
    distanceDepuisNdjKm: 255,
  },
  {
    code: 'MVO',
    ville: 'Mongo',
    nom: 'Aérodrome de Mongo',
    type: 'aerodrome',
    region: 'Guéra',
    distanceDepuisNdjKm: 410,
  },
  {
    code: 'OGR',
    ville: 'Bongor',
    nom: 'Aérodrome de Bongor',
    type: 'aerodrome',
    region: 'Mayo-Kebbi Est',
    distanceDepuisNdjKm: 195,
  },
  {
    code: 'FGA',
    ville: 'Fianga',
    nom: 'Aérodrome de Fianga',
    type: 'aerodrome',
    region: 'Mayo-Kebbi Est',
    distanceDepuisNdjKm: 250,
  },
  {
    code: 'LER',
    ville: 'Léré',
    nom: 'Aérodrome de Léré',
    type: 'aerodrome',
    region: 'Mayo-Kebbi Ouest',
    distanceDepuisNdjKm: 315,
  },
  {
    code: 'LTC',
    ville: 'Laï',
    nom: 'Aérodrome de Laï',
    type: 'aerodrome',
    region: 'Tandjilé',
    distanceDepuisNdjKm: 345,
  },
  {
    code: 'PLF',
    ville: 'Pala',
    nom: 'Aérodrome de Pala',
    type: 'aerodrome',
    region: 'Mayo-Kebbi Ouest',
    distanceDepuisNdjKm: 310,
  },
  {
    code: 'KEL',
    ville: 'Kélo',
    nom: 'Aérodrome de Kélo',
    type: 'aerodrome',
    region: 'Tandjilé',
    distanceDepuisNdjKm: 350,
  },
  {
    code: 'DOB',
    ville: 'Doba',
    nom: 'Aérodrome de Doba',
    type: 'aerodrome',
    region: 'Logone Oriental',
    distanceDepuisNdjKm: 455,
  },
  {
    code: 'KMR',
    ville: 'Koumra',
    nom: 'Aérodrome de Koumra',
    type: 'aerodrome',
    region: 'Mandoul',
    distanceDepuisNdjKm: 460,
  },
  {
    code: 'MSL',
    ville: 'Moïssala',
    nom: 'Aérodrome de Moïssala',
    type: 'aerodrome',
    region: 'Mandoul',
    distanceDepuisNdjKm: 535,
  },
  {
    code: 'OUM',
    ville: 'Oum Hadjer',
    nom: "Aérodrome d'Oum Hadjer",
    type: 'aerodrome',
    region: 'Batha',
    distanceDepuisNdjKm: 505,
  },
  {
    code: 'ADR',
    ville: 'Adré',
    nom: "Aérodrome d'Adré",
    type: 'aerodrome',
    region: 'Ouaddaï',
    distanceDepuisNdjKm: 755,
  },
  {
    code: 'BLT',
    ville: 'Biltine',
    nom: 'Aérodrome de Biltine',
    type: 'aerodrome',
    region: 'Wadi Fira',
    distanceDepuisNdjKm: 675,
  },
  {
    code: 'GRD',
    ville: 'Guéréda',
    nom: 'Aérodrome de Guéréda',
    type: 'aerodrome',
    region: 'Wadi Fira',
    distanceDepuisNdjKm: 785,
  },
  {
    code: 'IRB',
    ville: 'Iriba',
    nom: "Aérodrome d'Iriba",
    type: 'aerodrome',
    region: 'Wadi Fira',
    distanceDepuisNdjKm: 775,
  },
  {
    code: 'GZB',
    ville: 'Goz-Beïda',
    nom: 'Aérodrome de Goz-Beïda',
    type: 'aerodrome',
    region: 'Sila',
    distanceDepuisNdjKm: 710,
  },
  {
    code: 'ABD',
    ville: 'Abou-Deïa',
    nom: "Aérodrome d'Abou-Deïa",
    type: 'aerodrome',
    region: 'Salamat',
    distanceDepuisNdjKm: 545,
  },
  {
    code: 'KYB',
    ville: 'Kyabé',
    nom: 'Aérodrome de Kyabé',
    type: 'aerodrome',
    region: 'Moyen-Chari',
    distanceDepuisNdjKm: 510,
  },
];

export const INITIAL_ADMIN_EMAIL = 'bienvenuzoua02@gmail.com';

export function formatFCFA(amount: number): string {
  return `${new Intl.NumberFormat('fr-FR').format(Math.round(amount))} FCFA`;
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m.toString().padStart(2, '0')}`;
}

export function calculateAge(dateNaissance: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateNaissance)) return null;
  const [yStr, mStr, dStr] = dateNaissance.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const birth = new Date(Date.UTC(year, month - 1, day));
  if (
    birth.getUTCFullYear() !== year ||
    birth.getUTCMonth() !== month - 1 ||
    birth.getUTCDate() !== day
  ) {
    return null;
  }
  const now = new Date();
  if (birth.getTime() > now.getTime()) return null;

  let age = now.getUTCFullYear() - year;
  const monthDiff = now.getUTCMonth() + 1 - month;
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < day)) {
    age -= 1;
  }
  return age >= 0 && age <= 130 ? age : null;
}

export function isAtLeast18(dateNaissance: string): boolean {
  const age = calculateAge(dateNaissance);
  return age !== null && age >= 18;
}

export function getMaxAdultBirthDate(): string {
  const now = new Date();
  const y = now.getUTCFullYear() - 18;
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

