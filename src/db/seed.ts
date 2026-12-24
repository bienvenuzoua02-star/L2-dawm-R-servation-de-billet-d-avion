import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { airports, auditLogs, flights } from './schema.ts';
import { CHAD_AIRPORTS_SEED } from '../shared/chadAirports.ts';

let seedPromise: Promise<void> | null = null;
let seeded = false;

function computeFlightMinutes(distanceKm: number): number {
  // ATR 72-600 / Beechcraft 1900D cruise ~ 430 km/h + 18 min taxi/climb/descent
  return Math.max(30, Math.round((distanceKm / 430) * 60 + 18));
}

function computeTarif(distanceKm: number, classe: 'Économique' | 'Affaires'): number {
  const base = 32000 + Math.round((distanceKm * 72) / 1000) * 1000;
  const clamped = Math.max(35000, Math.min(185000, base));
  return classe === 'Affaires' ? Math.round((clamped * 1.55) / 1000) * 1000 : clamped;
}

function dateAt(dayOffset: number, hour: number, minute: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + dayOffset);
  d.setUTCHours(hour, minute, 0, 0);
  return d;
}

async function runSeedInternal(): Promise<void> {
  // 1. Insert all 31 Chadian airports & aerodromes idempotently
  for (const ap of CHAD_AIRPORTS_SEED) {
    await db
      .insert(airports)
      .values({
        code: ap.code,
        nom: ap.nom,
        ville: ap.ville,
        pays: 'Tchad',
        type: ap.type,
        region: ap.region,
        actif: true,
      })
      .onConflictDoNothing({ target: airports.code });
  }

  // Check if flights already exist
  const existingFlights = await db.select({ id: flights.id }).from(flights).limit(1);
  if (existingFlights.length > 0) {
    seeded = true;
    return;
  }

  const allAirports = await db.select().from(airports);
  const byCode = new Map(allAirports.map((a) => [a.code, a]));
  const distByCode = new Map(CHAD_AIRPORTS_SEED.map((a) => [a.code, a.distanceDepuisNdjKm]));

  const routesToGenerate: Array<{
    from: string;
    to: string;
    flightPrefix: string;
    days: number[];
    hour: number;
    minute: number;
    aircraft: string;
    capacity: number;
    classe: 'Économique' | 'Affaires';
    distKm?: number;
  }> = [
    // Axes principaux depuis/vers N'Djamena (6 aéroports ADAC)
    { from: 'NDJ', to: 'MQQ', flightPrefix: 'AR10', days: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14], hour: 6, minute: 30, aircraft: 'ATR 72-600', capacity: 68, classe: 'Économique' },
    { from: 'MQQ', to: 'NDJ', flightPrefix: 'AR11', days: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14], hour: 9, minute: 0, aircraft: 'ATR 72-600', capacity: 68, classe: 'Économique' },
    { from: 'NDJ', to: 'MQQ', flightPrefix: 'AR12', days: [1, 3, 5, 7, 10, 13], hour: 15, minute: 15, aircraft: 'Embraer ERJ-145', capacity: 16, classe: 'Affaires' },

    { from: 'NDJ', to: 'SRH', flightPrefix: 'AR20', days: [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 14], hour: 7, minute: 15, aircraft: 'ATR 72-600', capacity: 68, classe: 'Économique' },
    { from: 'SRH', to: 'NDJ', flightPrefix: 'AR21', days: [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 14], hour: 10, minute: 0, aircraft: 'ATR 72-600', capacity: 68, classe: 'Économique' },
    { from: 'NDJ', to: 'SRH', flightPrefix: 'AR22', days: [2, 4, 6, 9, 13], hour: 14, minute: 30, aircraft: 'Embraer ERJ-145', capacity: 16, classe: 'Affaires' },

    { from: 'NDJ', to: 'AEH', flightPrefix: 'AR30', days: [0, 1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 15], hour: 6, minute: 0, aircraft: 'ATR 72-600', capacity: 68, classe: 'Économique' },
    { from: 'AEH', to: 'NDJ', flightPrefix: 'AR31', days: [0, 1, 2, 3, 4, 5, 6, 7, 9, 11, 13, 15], hour: 9, minute: 30, aircraft: 'ATR 72-600', capacity: 68, classe: 'Économique' },
    { from: 'NDJ', to: 'AEH', flightPrefix: 'AR32', days: [1, 4, 8, 12], hour: 13, minute: 45, aircraft: 'Embraer ERJ-145', capacity: 16, classe: 'Affaires' },

    { from: 'NDJ', to: 'FYT', flightPrefix: 'AR40', days: [1, 3, 5, 7, 9, 11, 13, 15], hour: 6, minute: 45, aircraft: 'Dash 8 Q400', capacity: 56, classe: 'Économique' },
    { from: 'FYT', to: 'NDJ', flightPrefix: 'AR41', days: [1, 3, 5, 7, 9, 11, 13, 15], hour: 10, minute: 45, aircraft: 'Dash 8 Q400', capacity: 56, classe: 'Économique' },

    { from: 'NDJ', to: 'ADJ', flightPrefix: 'AR50', days: [1, 4, 7, 11, 14], hour: 7, minute: 0, aircraft: 'Dash 8 Q400', capacity: 56, classe: 'Économique' },
    { from: 'ADJ', to: 'NDJ', flightPrefix: 'AR51', days: [1, 4, 7, 11, 14], hour: 11, minute: 15, aircraft: 'Dash 8 Q400', capacity: 56, classe: 'Économique' },

    // Liaisons vers tous les 25 aérodromes régionaux (Aller & Retour)
    { from: 'NDJ', to: 'AMO', flightPrefix: 'AR60', days: [2, 5, 9, 13], hour: 8, minute: 0, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },
    { from: 'AMO', to: 'NDJ', flightPrefix: 'AR61', days: [2, 5, 9, 13], hour: 10, minute: 0, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },

    { from: 'NDJ', to: 'AMT', flightPrefix: 'AR62', days: [1, 4, 8, 12], hour: 7, minute: 30, aircraft: 'Cessna Grand Caravan', capacity: 14, classe: 'Économique' },
    { from: 'AMT', to: 'NDJ', flightPrefix: 'AR63', days: [1, 4, 8, 12], hour: 10, minute: 30, aircraft: 'Cessna Grand Caravan', capacity: 14, classe: 'Économique' },

    { from: 'NDJ', to: 'ATV', flightPrefix: 'AR64', days: [2, 6, 10, 14], hour: 8, minute: 15, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },
    { from: 'ATV', to: 'NDJ', flightPrefix: 'AR65', days: [2, 6, 10, 14], hour: 10, minute: 45, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },

    { from: 'NDJ', to: 'OTC', flightPrefix: 'AR66', days: [1, 3, 6, 10], hour: 7, minute: 45, aircraft: 'Cessna Grand Caravan', capacity: 14, classe: 'Économique' },
    { from: 'OTC', to: 'NDJ', flightPrefix: 'AR67', days: [1, 3, 6, 10], hour: 9, minute: 30, aircraft: 'Cessna Grand Caravan', capacity: 14, classe: 'Économique' },

    { from: 'NDJ', to: 'BRD', flightPrefix: 'AR68', days: [3, 10, 17], hour: 5, minute: 30, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },
    { from: 'BRD', to: 'NDJ', flightPrefix: 'AR69', days: [3, 10, 17], hour: 10, minute: 15, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },

    { from: 'NDJ', to: 'ZOR', flightPrefix: 'AR70', days: [4, 11, 18], hour: 5, minute: 45, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },
    { from: 'ZOR', to: 'NDJ', flightPrefix: 'AR71', days: [4, 11, 18], hour: 10, minute: 0, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },

    { from: 'NDJ', to: 'BKR', flightPrefix: 'AR72', days: [2, 7, 13], hour: 9, minute: 0, aircraft: 'Cessna Grand Caravan', capacity: 12, classe: 'Économique' },
    { from: 'NDJ', to: 'MVO', flightPrefix: 'AR73', days: [1, 5, 9, 14], hour: 8, minute: 30, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },
    { from: 'MVO', to: 'NDJ', flightPrefix: 'AR74', days: [1, 5, 9, 14], hour: 11, minute: 0, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },

    { from: 'NDJ', to: 'OGR', flightPrefix: 'AR75', days: [0, 3, 6, 11], hour: 8, minute: 0, aircraft: 'Cessna Grand Caravan', capacity: 14, classe: 'Économique' },
    { from: 'NDJ', to: 'FGA', flightPrefix: 'AR76', days: [2, 8, 15], hour: 9, minute: 15, aircraft: 'Cessna Grand Caravan', capacity: 12, classe: 'Économique' },
    { from: 'NDJ', to: 'LER', flightPrefix: 'AR77', days: [3, 9, 16], hour: 7, minute: 30, aircraft: 'Cessna Grand Caravan', capacity: 14, classe: 'Économique' },
    { from: 'NDJ', to: 'LTC', flightPrefix: 'AR78', days: [1, 6, 12], hour: 8, minute: 45, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },
    { from: 'NDJ', to: 'PLF', flightPrefix: 'AR79', days: [2, 5, 11, 15], hour: 7, minute: 0, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },
    { from: 'NDJ', to: 'KEL', flightPrefix: 'AR80', days: [4, 10, 16], hour: 8, minute: 15, aircraft: 'Cessna Grand Caravan', capacity: 14, classe: 'Économique' },
    { from: 'NDJ', to: 'DOB', flightPrefix: 'AR81', days: [1, 4, 7, 12], hour: 7, minute: 45, aircraft: 'ATR 42-500', capacity: 42, classe: 'Économique' },
    { from: 'DOB', to: 'NDJ', flightPrefix: 'AR82', days: [1, 4, 7, 12], hour: 10, minute: 30, aircraft: 'ATR 42-500', capacity: 42, classe: 'Économique' },
    { from: 'NDJ', to: 'KMR', flightPrefix: 'AR83', days: [3, 8, 14], hour: 8, minute: 0, aircraft: 'Cessna Grand Caravan', capacity: 14, classe: 'Économique' },
    { from: 'NDJ', to: 'MSL', flightPrefix: 'AR84', days: [5, 12, 18], hour: 7, minute: 15, aircraft: 'Cessna Grand Caravan', capacity: 12, classe: 'Économique' },
    { from: 'NDJ', to: 'OUM', flightPrefix: 'AR85', days: [2, 9, 16], hour: 7, minute: 30, aircraft: 'Cessna Grand Caravan', capacity: 12, classe: 'Économique' },
    { from: 'NDJ', to: 'ADR', flightPrefix: 'AR86', days: [3, 10, 17], hour: 6, minute: 15, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },
    { from: 'NDJ', to: 'BLT', flightPrefix: 'AR87', days: [1, 6, 13], hour: 7, minute: 0, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },
    { from: 'NDJ', to: 'GRD', flightPrefix: 'AR88', days: [4, 11, 18], hour: 6, minute: 30, aircraft: 'Cessna Grand Caravan', capacity: 12, classe: 'Économique' },
    { from: 'NDJ', to: 'IRB', flightPrefix: 'AR89', days: [5, 12, 19], hour: 6, minute: 45, aircraft: 'Cessna Grand Caravan', capacity: 12, classe: 'Économique' },
    { from: 'NDJ', to: 'GZB', flightPrefix: 'AR90', days: [2, 6, 11, 16], hour: 6, minute: 30, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique' },
    { from: 'NDJ', to: 'ABD', flightPrefix: 'AR91', days: [3, 10, 17], hour: 7, minute: 45, aircraft: 'Cessna Grand Caravan', capacity: 12, classe: 'Économique' },
    { from: 'NDJ', to: 'KYB', flightPrefix: 'AR92', days: [4, 9, 15], hour: 8, minute: 30, aircraft: 'Cessna Grand Caravan', capacity: 14, classe: 'Économique' },

    // Liaisons inter-régionales
    { from: 'MQQ', to: 'SRH', flightPrefix: 'AR93', days: [2, 5, 9, 13], hour: 11, minute: 0, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique', distKm: 230 },
    { from: 'SRH', to: 'MQQ', flightPrefix: 'AR94', days: [2, 5, 9, 13], hour: 13, minute: 0, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique', distKm: 230 },
    { from: 'AEH', to: 'GZB', flightPrefix: 'AR95', days: [1, 5, 10, 15], hour: 10, minute: 30, aircraft: 'Cessna Grand Caravan', capacity: 14, classe: 'Économique', distKm: 210 },
    { from: 'AEH', to: 'ADR', flightPrefix: 'AR96', days: [2, 7, 14], hour: 11, minute: 0, aircraft: 'Cessna Grand Caravan', capacity: 14, classe: 'Économique', distKm: 165 },
    { from: 'AEH', to: 'BLT', flightPrefix: 'AR97', days: [3, 8, 13], hour: 10, minute: 0, aircraft: 'Cessna Grand Caravan', capacity: 14, classe: 'Économique', distKm: 100 },
    { from: 'FYT', to: 'BRD', flightPrefix: 'AR98', days: [4, 11], hour: 9, minute: 30, aircraft: 'Beechcraft 1900D', capacity: 19, classe: 'Économique', distKm: 365 },
    { from: 'MQQ', to: 'DOB', flightPrefix: 'AR99', days: [1, 4, 8], hour: 10, minute: 45, aircraft: 'Cessna Grand Caravan', capacity: 14, classe: 'Économique', distKm: 95 },
  ];

  const rowsToInsert = [];
  for (const r of routesToGenerate) {
    const dep = byCode.get(r.from);
    const arr = byCode.get(r.to);
    if (!dep || !arr) continue;

    const dist = r.distKm ?? Math.max(120, Math.abs((distByCode.get(r.to) ?? 300) - (distByCode.get(r.from) ?? 0)));
    const durationMin = computeFlightMinutes(dist);
    const tarif = computeTarif(dist, r.classe);

    for (let i = 0; i < r.days.length; i++) {
      const dayOffset = r.days[i];
      const depart = dateAt(dayOffset, r.hour, r.minute);
      const arrive = new Date(depart.getTime() + durationMin * 60000);
      const suffix = String(dayOffset).padStart(2, '0');
      rowsToInsert.push({
        numeroVol: `${r.flightPrefix}-${suffix}`,
        aeroportDepartId: dep.id,
        aeroportArriveeId: arr.id,
        departDatetime: depart,
        arriveeDatetime: arrive,
        dureeMinutes: durationMin,
        classe: r.classe,
        appareil: r.aircraft,
        capacite: r.capacity,
        placesDisponibles: r.capacity,
        tarif,
        statut: 'ouvert',
      });
    }
  }

  if (rowsToInsert.length > 0) {
    for (let i = 0; i < rowsToInsert.length; i += 40) {
      const chunk = rowsToInsert.slice(i, i + 40);
      await db
        .insert(flights)
        .values(chunk)
        .onConflictDoNothing({ target: flights.numeroVol });
    }
  }

  // Ensure initial seed audit log entry once
  const existingLog = await db
    .select({ id: auditLogs.id })
    .from(auditLogs)
    .where(eq(auditLogs.action, 'INITIALISATION_RESEAU'))
    .limit(1);

  if (existingLog.length === 0) {
    await db.insert(auditLogs).values({
      utilisateurEmail: 'systeme',
      action: 'INITIALISATION_RESEAU',
      entite: 'airports',
      entiteId: 'TCHAD-31',
      details: `Réseau national initialisé avec 31 localités tchadiennes (6 aéroports principaux et 25 aérodromes) et ${rowsToInsert.length} vols programmés.`,
    });
  }

  seeded = true;
}

export async function ensureSeeded(): Promise<void> {
  if (seeded) return;
  if (!seedPromise) {
    seedPromise = runSeedInternal().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}
