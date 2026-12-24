import crypto from 'node:crypto';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import dotenv from 'dotenv';
import { and, asc, desc, eq, gte, ilike, inArray, lt, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  airports,
  auditLogs,
  bookings,
  flights,
  notifications,
  passengers,
  payments,
  tickets,
  users,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  requireAdultAccount,
  requireAuth,
  requireRole,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { calculateAge, isAtLeast18 } from './src/shared/chadAirports.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

function generateCode(prefix: string, bytes = 4): string {
  return `${prefix}-${crypto.randomBytes(bytes).toString('hex').toUpperCase()}`;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function parseIntId(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

async function logAction(params: {
  utilisateurId?: number | null;
  utilisateurEmail: string;
  action: string;
  entite: string;
  entiteId?: string | number;
  details: string;
}) {
  try {
    await db.insert(auditLogs).values({
      utilisateurId: params.utilisateurId ?? null,
      utilisateurEmail: params.utilisateurEmail,
      action: params.action,
      entite: params.entite,
      entiteId: String(params.entiteId ?? ''),
      details: params.details,
    });
  } catch (err) {
    console.error('Audit log error:', err);
  }
}

async function pushNotification(
  utilisateurId: number,
  titre: string,
  message: string,
  type: 'info' | 'succes' | 'alerte' | 'erreur' = 'info',
) {
  try {
    await db.insert(notifications).values({
      utilisateurId,
      titre,
      message,
      type,
      lue: false,
    });
  } catch (err) {
    console.error('Notification insert error:', err);
  }
}

// Helper: enrich flights with airport objects
async function hydrateFlights(flightRows: Array<typeof flights.$inferSelect>) {
  if (flightRows.length === 0) return [];
  const allAirports = await db.select().from(airports);
  const airportMap = new Map(allAirports.map((a) => [a.id, a]));
  return flightRows.map((f) => ({
    ...f,
    aeroportDepart: airportMap.get(f.aeroportDepartId) ?? null,
    aeroportArrivee: airportMap.get(f.aeroportArriveeId) ?? null,
  }));
}

// Helper: enrich bookings with flight, airports, passengers, payments, tickets, user
async function hydrateBookings(bookingRows: Array<typeof bookings.$inferSelect>) {
  if (bookingRows.length === 0) return [];
  const bookingIds = bookingRows.map((b) => b.id);
  const flightIds = [...new Set(bookingRows.map((b) => b.volId))];
  const userIds = [...new Set(bookingRows.map((b) => b.utilisateurId))];

  const [allAirports, flightRows, passengerRows, paymentRows, ticketRows, userRows] =
    await Promise.all([
      db.select().from(airports),
      db.select().from(flights).where(inArray(flights.id, flightIds)),
      db.select().from(passengers).where(inArray(passengers.reservationId, bookingIds)),
      db
        .select()
        .from(payments)
        .where(inArray(payments.reservationId, bookingIds))
        .orderBy(desc(payments.datePaiement)),
      db.select().from(tickets).where(inArray(tickets.reservationId, bookingIds)),
      db
        .select({
          id: users.id,
          nom: users.nom,
          prenom: users.prenom,
          email: users.email,
          telephone: users.telephone,
          role: users.role,
        })
        .from(users)
        .where(inArray(users.id, userIds)),
    ]);

  const airportMap = new Map(allAirports.map((a) => [a.id, a]));
  const flightMap = new Map(
    flightRows.map((f) => [
      f.id,
      {
        ...f,
        aeroportDepart: airportMap.get(f.aeroportDepartId) ?? null,
        aeroportArrivee: airportMap.get(f.aeroportArriveeId) ?? null,
      },
    ]),
  );
  const userMap = new Map(userRows.map((u) => [u.id, u]));

  return bookingRows.map((b) => ({
    ...b,
    vol: flightMap.get(b.volId) ?? null,
    utilisateur: userMap.get(b.utilisateurId) ?? null,
    passagers: passengerRows.filter((p) => p.reservationId === b.id),
    paiements: paymentRows.filter((p) => p.reservationId === b.id),
    billets: ticketRows.filter((t) => t.reservationId === b.id),
  }));
}

// =============================================================================
// Health
// =============================================================================
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// Enforce completed account + verified age >= 18 on all app API routes (except /api/health and /api/auth/me)
app.use('/api', (req, res, next) => {
  if (req.path === '/health' || req.path === '/auth/me') {
    next();
    return;
  }
  requireAuth(req as AuthRequest, res, () => {
    requireAdultAccount(req as AuthRequest, res, next);
  });
});

// =============================================================================
// Airports (Exclusive 31 Chadian locations)
// =============================================================================
app.get('/api/airports', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(airports)
      .where(eq(airports.actif, true))
      .orderBy(asc(airports.type), asc(airports.ville));

    // Order major airports ('aeroport') first with N'Djamena at top, then 'aerodrome'
    rows.sort((a, b) => {
      if (a.code === 'NDJ') return -1;
      if (b.code === 'NDJ') return 1;
      if (a.type !== b.type) return a.type === 'aeroport' ? -1 : 1;
      return a.ville.localeCompare(b.ville, 'fr');
    });

    res.json({ airports: rows });
  } catch (error) {
    console.error('GET /api/airports error:', error);
    res.status(500).json({ error: 'Impossible de charger les aéroports du Tchad.' });
  }
});

// =============================================================================
// Flights Search & Consultation (Authenticated)
// =============================================================================
app.get('/api/flights', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const origin = typeof req.query.origin === 'string' ? req.query.origin.trim() : '';
    const destination =
      typeof req.query.destination === 'string' ? req.query.destination.trim() : '';
    const dateStr = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const classe = typeof req.query.classe === 'string' ? req.query.classe.trim() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'date_asc';
    const paxCount = Math.max(1, Math.min(9, Number(req.query.passengers ?? 1) || 1));

    const allAirports = await db.select().from(airports);
    const conditions = [eq(flights.statut, 'ouvert'), gte(flights.placesDisponibles, paxCount)];

    if (origin) {
      const originMatch = allAirports.find(
        (a) =>
          a.code.toUpperCase() === origin.toUpperCase() ||
          a.ville.toLowerCase() === origin.toLowerCase() ||
          String(a.id) === origin,
      );
      if (!originMatch) {
        res.json({ flights: [], message: 'Ville de départ non reconnue dans le réseau tchadien.' });
        return;
      }
      conditions.push(eq(flights.aeroportDepartId, originMatch.id));
    }

    if (destination) {
      const destMatch = allAirports.find(
        (a) =>
          a.code.toUpperCase() === destination.toUpperCase() ||
          a.ville.toLowerCase() === destination.toLowerCase() ||
          String(a.id) === destination,
      );
      if (!destMatch) {
        res.json({ flights: [], message: 'Ville de destination non reconnue dans le réseau tchadien.' });
        return;
      }
      conditions.push(eq(flights.aeroportArriveeId, destMatch.id));
    }

    if (origin && destination && origin.toLowerCase() === destination.toLowerCase()) {
      res.status(400).json({
        error: 'La ville de destination doit être différente de la ville de départ (RG02).',
      });
      return;
    }

    if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
      const dayEnd = new Date(`${dateStr}T23:59:59.999Z`);
      conditions.push(gte(flights.departDatetime, dayStart));
      conditions.push(lt(flights.departDatetime, dayEnd));
    } else {
      // Only show flights starting from start of today
      const nowStart = new Date();
      nowStart.setUTCHours(0, 0, 0, 0);
      conditions.push(gte(flights.departDatetime, nowStart));
    }

    if (classe && (classe === 'Économique' || classe === 'Affaires')) {
      conditions.push(eq(flights.classe, classe));
    }

    let orderExpr = asc(flights.departDatetime);
    if (sort === 'price_asc') orderExpr = asc(flights.tarif);
    else if (sort === 'price_desc') orderExpr = desc(flights.tarif);
    else if (sort === 'duration_asc') orderExpr = asc(flights.dureeMinutes);

    const rows = await db
      .select()
      .from(flights)
      .where(and(...conditions))
      .orderBy(orderExpr)
      .limit(80);

    const hydrated = await hydrateFlights(rows);
    res.json({ flights: hydrated });
  } catch (error) {
    console.error('GET /api/flights error:', error);
    res.status(500).json({ error: 'Erreur lors de la recherche de vols.' });
  }
});

app.get('/api/flights/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const id = parseIntId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant de vol invalide.' });
      return;
    }
    const rows = await db.select().from(flights).where(eq(flights.id, id)).limit(1);
    if (!rows[0]) {
      res.status(404).json({ error: 'Vol introuvable.' });
      return;
    }
    const hydrated = await hydrateFlights(rows);
    res.json({ flight: hydrated[0] });
  } catch (error) {
    console.error('GET /api/flights/:id error:', error);
    res.status(500).json({ error: 'Impossible de charger les détails du vol.' });
  }
});

// =============================================================================
// Auth & User Profile
// =============================================================================
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const unread = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.utilisateurId, req.dbUser!.id), eq(notifications.lue, false)));
    res.json({
      user: req.dbUser,
      unreadNotifications: unread[0]?.count ?? 0,
    });
  } catch (error) {
    console.error('GET /api/auth/me error:', error);
    res.status(500).json({ error: 'Impossible de récupérer le profil.' });
  }
});

const profileUpdateSchema = z.object({
  nom: z.string().trim().min(1).max(80),
  prenom: z.string().trim().min(1).max(80),
  telephone: z.string().trim().min(6, 'Numéro de téléphone invalide').max(30),
  dateNaissance: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date de naissance invalide (AAAA-MM-JJ)'),
});

app.patch('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          parsed.error.issues[0]?.message ??
          'Veuillez renseigner un nom, un prénom, un téléphone et une date de naissance valides.',
      });
      return;
    }

    const age = calculateAge(parsed.data.dateNaissance);
    if (age === null) {
      res.status(400).json({ error: 'La date de naissance saisie est invalide.' });
      return;
    }

    if (!isAtLeast18(parsed.data.dateNaissance)) {
      await logAction({
        utilisateurId: req.dbUser!.id,
        utilisateurEmail: req.dbUser!.email,
        action: 'TENTATIVE_ACCES_MINEUR',
        entite: 'users',
        entiteId: req.dbUser!.id,
        details: `Inscription refusée : âge calculé ${age} ans (< 18 ans requis).`,
      });
      res.status(403).json({
        error:
          'Accès refusé : vous devez être âgé(e) d’au moins 18 ans pour créer un compte et utiliser Air Royal du Tchad.',
      });
      return;
    }

    const wasIncomplete = !(
      req.dbUser!.nom.trim() &&
      req.dbUser!.prenom.trim() &&
      req.dbUser!.telephone.trim().length >= 6 &&
      isAtLeast18(req.dbUser!.dateNaissance)
    );

    const updated = await db
      .update(users)
      .set({
        nom: parsed.data.nom,
        prenom: parsed.data.prenom,
        telephone: parsed.data.telephone,
        dateNaissance: parsed.data.dateNaissance,
      })
      .where(eq(users.id, req.dbUser!.id))
      .returning();

    if (wasIncomplete) {
      await logAction({
        utilisateurId: updated[0].id,
        utilisateurEmail: updated[0].email,
        action: 'CREATION_COMPTE',
        entite: 'users',
        entiteId: updated[0].id,
        details: `Compte finalisé pour ${updated[0].prenom} ${updated[0].nom} (${updated[0].telephone}, majeur(e) vérifié(e) : ${age} ans).`,
      });
      await pushNotification(
        updated[0].id,
        'Bienvenue chez Air Royal du Tchad',
        `Votre compte est désormais actif. Vous pouvez rechercher et réserver vos vols intérieurs sur les 31 localités tchadiennes.`,
        'succes',
      );
    }

    res.json({ user: updated[0] });
  } catch (error) {
    console.error('PATCH /api/auth/me error:', error);
    res.status(500).json({ error: 'Impossible de mettre à jour le profil.' });
  }
});

// =============================================================================
// Notifications (Section 5.9)
// =============================================================================
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.utilisateurId, req.dbUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    res.json({ notifications: rows });
  } catch (error) {
    console.error('GET /api/notifications error:', error);
    res.status(500).json({ error: 'Impossible de charger les notifications.' });
  }
});

app.post('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = parseIntId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    await db
      .update(notifications)
      .set({ lue: true })
      .where(and(eq(notifications.id, id), eq(notifications.utilisateurId, req.dbUser!.id)));
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/notifications/:id/read error:', error);
    res.status(500).json({ error: 'Erreur lors de la mise à jour.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await db
      .update(notifications)
      .set({ lue: true })
      .where(eq(notifications.utilisateurId, req.dbUser!.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/notifications/read-all error:', error);
    res.status(500).json({ error: 'Erreur lors de la mise à jour.' });
  }
});

// =============================================================================
// Bookings (Transactional — RG01..RG05, RG09, RG10)
// =============================================================================
const passengerSchema = z.object({
  nom: z.string().trim().min(1, 'Nom requis').max(80),
  prenom: z.string().trim().min(1, 'Prénom requis').max(80),
  dateNaissance: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date de naissance invalide (AAAA-MM-JJ)'),
  typePiece: z.enum(['CNI', 'Passeport', 'Acte de naissance']).default('CNI'),
  numeroPiece: z.string().trim().min(2, 'Numéro de pièce requis').max(40),
  nationalite: z.string().trim().min(2).max(60).default('Tchadienne'),
  telephone: z.string().trim().max(30).default(''),
});

const createBookingSchema = z.object({
  volId: z.number().int().positive(),
  passagers: z.array(passengerSchema).min(1).max(9),
  notes: z.string().trim().max(300).optional(),
});

app.post('/api/bookings', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const parsed = createBookingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Données de réservation invalides.',
      });
      return;
    }

    const { volId, passagers: paxList, notes } = parsed.data;
    const count = paxList.length;

    const result = await db.transaction(async (tx) => {
      // Lock the flight row to prevent double-booking race conditions (RG10)
      const lockedRows = await tx
        .select()
        .from(flights)
        .where(eq(flights.id, volId))
        .for('update');

      const flight = lockedRows[0];
      if (!flight) {
        throw new Error('HTTP_404:Vol introuvable.');
      }
      if (flight.statut !== 'ouvert') {
        throw new Error('HTTP_409:Ce vol n’est plus ouvert à la réservation (RG03).');
      }

      // Recalculate seats from active bookings inside transaction
      const bookedSum = await tx
        .select({ total: sql<number>`coalesce(sum(${bookings.nombrePassagers}), 0)::int` })
        .from(bookings)
        .where(
          and(
            eq(bookings.volId, volId),
            inArray(bookings.statut, ['en_attente', 'confirmee']),
          ),
        );

      const usedSeats = bookedSum[0]?.total ?? 0;
      const available = Math.max(0, flight.capacite - usedSeats);

      if (count < 1 || count > available) {
        throw new Error(
          `HTTP_409:Places insuffisantes. Il reste ${available} place(s) disponible(s) sur ce vol (RG04).`,
        );
      }

      const montantTotal = flight.tarif * count;
      const reference = generateCode('ART', 4);
      const expiration = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes hold

      const [newBooking] = await tx
        .insert(bookings)
        .values({
          reference,
          utilisateurId: req.dbUser!.id,
          volId: flight.id,
          nombrePassagers: count,
          montantTotal,
          statut: 'en_attente',
          expirationPaiement: expiration,
          notes: notes ?? '',
        })
        .returning();

      // Assign seat labels sequentially based on used seats
      const letters = ['A', 'B', 'C', 'D'];
      const passengerValues = paxList.map((p, idx) => {
        const seatIndex = usedSeats + idx;
        const rowNum = Math.floor(seatIndex / letters.length) + 1;
        const seat = `${rowNum}${letters[seatIndex % letters.length]}`;
        return {
          reservationId: newBooking.id,
          nom: p.nom,
          prenom: p.prenom,
          dateNaissance: p.dateNaissance,
          typePiece: p.typePiece,
          numeroPiece: p.numeroPiece,
          nationalite: p.nationalite,
          telephone: p.telephone,
          siege: seat,
        };
      });

      await tx.insert(passengers).values(passengerValues);

      const newAvailable = available - count;
      await tx
        .update(flights)
        .set({
          placesDisponibles: newAvailable,
          statut: newAvailable === 0 ? 'complet' : 'ouvert',
        })
        .where(eq(flights.id, flight.id));

      return { booking: newBooking, flight };
    });

    await logAction({
      utilisateurId: req.dbUser!.id,
      utilisateurEmail: req.dbUser!.email,
      action: 'CREATION_RESERVATION',
      entite: 'bookings',
      entiteId: result.booking.reference,
      details: `Vol ${result.flight.numeroVol}, ${count} passager(s), montant ${result.booking.montantTotal} FCFA (en attente de paiement).`,
    });

    await pushNotification(
      req.dbUser!.id,
      `Réservation ${result.booking.reference} enregistrée`,
      `Vos ${count} place(s) sur le vol ${result.flight.numeroVol} sont réservées temporairement pour 30 minutes. Procédez au paiement pour émettre vos billets électroniques.`,
      'info',
    );

    const hydrated = await hydrateBookings([result.booking]);
    res.status(201).json({ booking: hydrated[0] });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.startsWith('HTTP_404:')) {
      res.status(404).json({ error: msg.slice(9) });
      return;
    }
    if (msg.startsWith('HTTP_409:')) {
      res.status(409).json({ error: msg.slice(9) });
      return;
    }
    console.error('POST /api/bookings error:', error);
    res.status(500).json({ error: 'Impossible de créer la réservation.' });
  }
});

app.get('/api/bookings/my', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(bookings)
      .where(eq(bookings.utilisateurId, req.dbUser!.id))
      .orderBy(desc(bookings.createdAt));

    const hydrated = await hydrateBookings(rows);
    res.json({ bookings: hydrated });
  } catch (error) {
    console.error('GET /api/bookings/my error:', error);
    res.status(500).json({ error: 'Impossible de charger vos réservations.' });
  }
});

app.get('/api/bookings/:reference', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const ref = req.params.reference.trim().toUpperCase();
    const rows = await db
      .select()
      .from(bookings)
      .where(eq(bookings.reference, ref))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Réservation introuvable.' });
      return;
    }

    const isStaff = req.dbUser!.role === 'agent' || req.dbUser!.role === 'admin';
    if (!isStaff && rows[0].utilisateurId !== req.dbUser!.id) {
      res.status(403).json({ error: 'Accès refusé à cette réservation.' });
      return;
    }

    const hydrated = await hydrateBookings(rows);
    res.json({ booking: hydrated[0] });
  } catch (error) {
    console.error('GET /api/bookings/:reference error:', error);
    res.status(500).json({ error: 'Impossible de récupérer la réservation.' });
  }
});

app.post('/api/bookings/:reference/cancel', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const ref = req.params.reference.trim().toUpperCase();
    const outcome = await db.transaction(async (tx) => {
      const rows = await tx.select().from(bookings).where(eq(bookings.reference, ref)).limit(1);
      const booking = rows[0];
      if (!booking) {
        throw new Error('HTTP_404:Réservation introuvable.');
      }

      const isStaff = req.dbUser!.role === 'agent' || req.dbUser!.role === 'admin';
      if (!isStaff && booking.utilisateurId !== req.dbUser!.id) {
        throw new Error('HTTP_403:Vous ne pouvez pas annuler cette réservation.');
      }

      if (booking.statut === 'annulee' || booking.statut === 'remboursee') {
        throw new Error('HTTP_409:Cette réservation est déjà annulée.');
      }

      const [updatedBooking] = await tx
        .update(bookings)
        .set({ statut: 'annulee' })
        .where(eq(bookings.id, booking.id))
        .returning();

      await tx
        .update(tickets)
        .set({ statut: 'annule' })
        .where(eq(tickets.reservationId, booking.id));

      // Recalculate flight seats atomically (RG10)
      const [flight] = await tx
        .select()
        .from(flights)
        .where(eq(flights.id, booking.volId))
        .for('update');

      if (flight) {
        const bookedSum = await tx
          .select({ total: sql<number>`coalesce(sum(${bookings.nombrePassagers}), 0)::int` })
          .from(bookings)
          .where(
            and(
              eq(bookings.volId, flight.id),
              inArray(bookings.statut, ['en_attente', 'confirmee']),
            ),
          );
        const available = Math.max(0, flight.capacite - (bookedSum[0]?.total ?? 0));
        await tx
          .update(flights)
          .set({
            placesDisponibles: available,
            statut:
              flight.statut === 'complet' && available > 0 ? 'ouvert' : flight.statut,
          })
          .where(eq(flights.id, flight.id));
      }

      return updatedBooking;
    });

    await logAction({
      utilisateurId: req.dbUser!.id,
      utilisateurEmail: req.dbUser!.email,
      action: 'ANNULATION_RESERVATION',
      entite: 'bookings',
      entiteId: outcome.reference,
      details: `Réservation annulée et ${outcome.nombrePassagers} place(s) remise(s) en disponibilité.`,
    });

    await pushNotification(
      outcome.utilisateurId,
      `Réservation ${outcome.reference} annulée`,
      `Votre réservation ${outcome.reference} a été annulée. Les places associées ont été libérées.`,
      'alerte',
    );

    const hydrated = await hydrateBookings([outcome]);
    res.json({ booking: hydrated[0] });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.startsWith('HTTP_404:')) {
      res.status(404).json({ error: msg.slice(9) });
      return;
    }
    if (msg.startsWith('HTTP_403:')) {
      res.status(403).json({ error: msg.slice(9) });
      return;
    }
    if (msg.startsWith('HTTP_409:')) {
      res.status(409).json({ error: msg.slice(9) });
      return;
    }
    console.error('POST /api/bookings/:reference/cancel error:', error);
    res.status(500).json({ error: 'Impossible d’annuler la réservation.' });
  }
});

// =============================================================================
// Payments Simulation / Processing (Section 5.5 — RG06, RG07)
// Never accepts or stores raw card numbers or CVV!
// =============================================================================
const processPaymentSchema = z.object({
  reference: z.string().trim().min(4).max(32),
  moyen: z.enum([
    'carte_bancaire',
    'mobile_money_airtel',
    'mobile_money_moov',
    'especes_agence',
    'simulation',
  ]),
  outcome: z.enum(['paye', 'echoue', 'en_attente']).default('paye'),
  telephoneMobileMoney: z.string().trim().max(24).optional(),
  derniers4Chiffres: z.string().trim().max(4).optional(),
});

app.post('/api/payments/process', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = processPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Informations de paiement invalides.' });
      return;
    }

    const { reference, moyen, outcome, telephoneMobileMoney, derniers4Chiffres } = parsed.data;
    const refUpper = reference.toUpperCase();

    const maskDigits = (val?: string) => {
      if (!val) return '';
      const digits = val.replace(/\D/g, '');
      return digits.length >= 4 ? `•••• ${digits.slice(-4)}` : '';
    };

    let detailsMasques = 'Mode démonstration / simulation académique';
    if (moyen === 'mobile_money_airtel') {
      detailsMasques = `Airtel Money Tchad ${maskDigits(telephoneMobileMoney) || 'simulé'}`;
    } else if (moyen === 'mobile_money_moov') {
      detailsMasques = `Moov Money Tchad ${maskDigits(telephoneMobileMoney) || 'simulé'}`;
    } else if (moyen === 'carte_bancaire') {
      detailsMasques = `Carte bancaire ${maskDigits(derniers4Chiffres) || 'simulé'} (aucune donnée sensible stockée)`;
    } else if (moyen === 'especes_agence') {
      detailsMasques = 'Règlement en agence Air Royal du Tchad (en attente de validation agent)';
    }

    // Cash in agency stays pending until agent/admin confirms
    const finalStatus = moyen === 'especes_agence' ? 'en_attente' : outcome;

    const txResult = await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(bookings)
        .where(eq(bookings.reference, refUpper))
        .for('update');

      const booking = rows[0];
      if (!booking) {
        throw new Error('HTTP_404:Réservation introuvable.');
      }

      const isStaff = req.dbUser!.role === 'agent' || req.dbUser!.role === 'admin';
      if (!isStaff && booking.utilisateurId !== req.dbUser!.id) {
        throw new Error('HTTP_403:Accès refusé à cette réservation.');
      }
      if (booking.statut === 'annulee' || booking.statut === 'remboursee') {
        throw new Error('HTTP_409:Impossible de payer une réservation annulée.');
      }
      if (booking.statut === 'confirmee') {
        throw new Error('HTTP_409:Cette réservation est déjà confirmée et payée.');
      }

      const txRef = generateCode('PAY', 4);
      const [payment] = await tx
        .insert(payments)
        .values({
          reservationId: booking.id,
          referenceTransaction: txRef,
          montant: booking.montantTotal,
          moyen,
          modeDemo: true,
          statut: finalStatus,
          detailsMasques,
        })
        .returning();

      let updatedBooking = booking;
      const issuedTickets: Array<typeof tickets.$inferSelect> = [];

      // RG06 & RG07: Only confirm booking and issue e-tickets if payment is validated ('paye')
      if (finalStatus === 'paye') {
        const [b] = await tx
          .update(bookings)
          .set({ statut: 'confirmee' })
          .where(eq(bookings.id, booking.id))
          .returning();
        updatedBooking = b;

        const paxRows = await tx
          .select()
          .from(passengers)
          .where(eq(passengers.reservationId, booking.id));

        const existingTickets = await tx
          .select()
          .from(tickets)
          .where(eq(tickets.reservationId, booking.id));

        const hasTicketFor = new Set(existingTickets.map((t) => t.passagerId));

        for (const p of paxRows) {
          if (!hasTicketFor.has(p.id)) {
            const [t] = await tx
              .insert(tickets)
              .values({
                reservationId: booking.id,
                passagerId: p.id,
                numeroBillet: generateCode('TKT-ART', 4),
                statut: 'valide',
              })
              .returning();
            issuedTickets.push(t);
          }
        }
      }

      return { booking: updatedBooking, payment, issuedTickets };
    });

    await logAction({
      utilisateurId: req.dbUser!.id,
      utilisateurEmail: req.dbUser!.email,
      action:
        finalStatus === 'paye'
          ? 'PAIEMENT_VALIDE'
          : finalStatus === 'echoue'
            ? 'PAIEMENT_ECHOUE'
            : 'PAIEMENT_EN_ATTENTE',
      entite: 'payments',
      entiteId: txResult.payment.referenceTransaction,
      details: `Réservation ${refUpper}, moyen ${moyen}, montant ${txResult.payment.montant} FCFA, statut ${finalStatus} (mode démo).`,
    });

    if (finalStatus === 'paye') {
      await pushNotification(
        txResult.booking.utilisateurId,
        `Paiement confirmé · Billets émis`,
        `Votre paiement (${txResult.payment.referenceTransaction}) pour ${refUpper} est validé. ${txResult.issuedTickets.length} billet(s) électronique(s) sont disponibles dans votre espace client.`,
        'succes',
      );
    } else if (finalStatus === 'echoue') {
      await pushNotification(
        txResult.booking.utilisateurId,
        `Échec du paiement pour ${refUpper}`,
        `La tentative ${txResult.payment.referenceTransaction} a échoué (RG07). Aucun billet n’a été émis. Vous pouvez réessayer.`,
        'erreur',
      );
    } else {
      await pushNotification(
        txResult.booking.utilisateurId,
        `Paiement en attente · ${refUpper}`,
        `Votre demande de paiement en agence (${txResult.payment.referenceTransaction}) est enregistrée et sera validée par un agent Air Royal du Tchad.`,
        'info',
      );
    }

    const hydrated = await hydrateBookings([txResult.booking]);
    res.json({
      payment: txResult.payment,
      booking: hydrated[0],
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : '';
    if (msg.startsWith('HTTP_404:')) {
      res.status(404).json({ error: msg.slice(9) });
      return;
    }
    if (msg.startsWith('HTTP_403:')) {
      res.status(403).json({ error: msg.slice(9) });
      return;
    }
    if (msg.startsWith('HTTP_409:')) {
      res.status(409).json({ error: msg.slice(9) });
      return;
    }
    console.error('POST /api/payments/process error:', error);
    res.status(500).json({ error: 'Erreur lors du traitement du paiement.' });
  }
});

// =============================================================================
// Ticket Verification (Authenticated; extended details for Agent/Admin)
// =============================================================================
app.get('/api/tickets/verify/:code', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const code = req.params.code.trim().toUpperCase();
    const isStaff = req.dbUser?.role === 'agent' || req.dbUser?.role === 'admin';

    // Try matching ticket number first, then booking reference
    const ticketRows = await db
      .select()
      .from(tickets)
      .where(eq(tickets.numeroBillet, code))
      .limit(1);

    let bookingRow: typeof bookings.$inferSelect | undefined;
    let matchedTicket: typeof tickets.$inferSelect | undefined = ticketRows[0];

    if (matchedTicket) {
      const bRows = await db
        .select()
        .from(bookings)
        .where(eq(bookings.id, matchedTicket.reservationId))
        .limit(1);
      bookingRow = bRows[0];
    } else {
      const bRows = await db
        .select()
        .from(bookings)
        .where(eq(bookings.reference, code))
        .limit(1);
      bookingRow = bRows[0];
    }

    if (!bookingRow) {
      res.status(404).json({
        valid: false,
        error: 'Aucun billet ni réservation correspondant à cette référence.',
      });
      return;
    }

    const [hydrated] = await hydrateBookings([bookingRow]);
    const isOwner = req.dbUser && bookingRow.utilisateurId === req.dbUser.id;
    const canSeeFullPII = Boolean(isStaff || isOwner);

    const maskName = (prenom: string, nom: string) =>
      `${prenom.charAt(0).toUpperCase()}. ${nom.slice(0, 2).toUpperCase()}***`;

    const ticketsToReturn = matchedTicket
      ? hydrated.billets.filter((t) => t.id === matchedTicket!.id)
      : hydrated.billets;

    res.json({
      valid: bookingRow.statut === 'confirmee' && ticketsToReturn.some((t) => t.statut !== 'annule'),
      canCheckIn: Boolean(isStaff),
      reference: bookingRow.reference,
      statutReservation: bookingRow.statut,
      dateReservation: bookingRow.dateReservation,
      vol: hydrated.vol,
      billets: ticketsToReturn.map((t) => {
        const pax = hydrated.passagers.find((p) => p.id === t.passagerId);
        return {
          numeroBillet: t.numeroBillet,
          statut: t.statut,
          dateEmission: t.dateEmission,
          siege: pax?.siege ?? '',
          passager: pax
            ? canSeeFullPII
              ? `${pax.prenom} ${pax.nom}`
              : maskName(pax.prenom, pax.nom)
            : 'Passager',
          typePiece: canSeeFullPII ? pax?.typePiece : undefined,
          numeroPiece: canSeeFullPII ? pax?.numeroPiece : undefined,
        };
      }),
    });
  } catch (error) {
    console.error('GET /api/tickets/verify/:code error:', error);
    res.status(500).json({ error: 'Erreur lors de la vérification du billet.' });
  }
});

// =============================================================================
// Agent / Admin Routes (Protected & Audited — RG08)
// =============================================================================
app.post(
  '/api/admin/tickets/:numeroBillet/checkin',
  requireAuth,
  requireRole('agent', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const code = req.params.numeroBillet.trim().toUpperCase();
      const rows = await db
        .select()
        .from(tickets)
        .where(eq(tickets.numeroBillet, code))
        .limit(1);

      if (!rows[0]) {
        res.status(404).json({ error: 'Billet introuvable.' });
        return;
      }
      if (rows[0].statut === 'annule') {
        res.status(409).json({ error: 'Ce billet est annulé et ne peut pas être embarqué.' });
        return;
      }

      const [updated] = await db
        .update(tickets)
        .set({ statut: 'utilise' })
        .where(eq(tickets.id, rows[0].id))
        .returning();

      await logAction({
        utilisateurId: req.dbUser!.id,
        utilisateurEmail: req.dbUser!.email,
        action: 'CONTROLE_EMBARQUEMENT',
        entite: 'tickets',
        entiteId: updated.numeroBillet,
        details: `Billet ${updated.numeroBillet} validé à l’embarquement.`,
      });

      res.json({ ticket: updated });
    } catch (error) {
      console.error('Checkin error:', error);
      res.status(500).json({ error: 'Impossible de valider ce billet.' });
    }
  },
);

app.get(
  '/api/admin/stats',
  requireAuth,
  requireRole('agent', 'admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const [
        totalBookingsRes,
        confirmedBookingsRes,
        cancelledBookingsRes,
        openFlightsRes,
        revenueRes,
        ticketsCountRes,
        usersCountRes,
        airportsCountRes,
        recentBookingsRows,
      ] = await Promise.all([
        db.select({ c: sql<number>`count(*)::int` }).from(bookings),
        db
          .select({ c: sql<number>`count(*)::int` })
          .from(bookings)
          .where(eq(bookings.statut, 'confirmee')),
        db
          .select({ c: sql<number>`count(*)::int` })
          .from(bookings)
          .where(inArray(bookings.statut, ['annulee', 'remboursee'])),
        db
          .select({ c: sql<number>`count(*)::int` })
          .from(flights)
          .where(eq(flights.statut, 'ouvert')),
        db
          .select({ total: sql<number>`coalesce(sum(${payments.montant}), 0)::int` })
          .from(payments)
          .where(eq(payments.statut, 'paye')),
        db
          .select({ c: sql<number>`count(*)::int` })
          .from(tickets)
          .where(inArray(tickets.statut, ['valide', 'utilise'])),
        db.select({ c: sql<number>`count(*)::int` }).from(users),
        db
          .select({ c: sql<number>`count(*)::int` })
          .from(airports)
          .where(eq(airports.actif, true)),
        db.select().from(bookings).orderBy(desc(bookings.createdAt)).limit(6),
      ]);

      const recentBookings = await hydrateBookings(recentBookingsRows);

      res.json({
        stats: {
          totalBookings: totalBookingsRes[0]?.c ?? 0,
          confirmedBookings: confirmedBookingsRes[0]?.c ?? 0,
          cancelledBookings: cancelledBookingsRes[0]?.c ?? 0,
          openFlights: openFlightsRes[0]?.c ?? 0,
          totalRevenue: revenueRes[0]?.total ?? 0,
          issuedTickets: ticketsCountRes[0]?.c ?? 0,
          totalUsers: usersCountRes[0]?.c ?? 0,
          activeAirports: airportsCountRes[0]?.c ?? 0,
        },
        recentBookings,
      });
    } catch (error) {
      console.error('GET /api/admin/stats error:', error);
      res.status(500).json({ error: 'Impossible de charger les indicateurs.' });
    }
  },
);

app.get(
  '/api/admin/bookings',
  requireAuth,
  requireRole('agent', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
      const statut = typeof req.query.statut === 'string' ? req.query.statut.trim() : '';

      const conditions = [];
      if (statut && statut !== 'tous') {
        conditions.push(eq(bookings.statut, statut));
      }
      if (search) {
        conditions.push(ilike(bookings.reference, `%${search}%`));
      }

      const rows = await db
        .select()
        .from(bookings)
        .where(conditions.length ? and(...conditions) : undefined)
        .orderBy(desc(bookings.createdAt))
        .limit(100);

      const hydrated = await hydrateBookings(rows);

      // Extra in-memory client name/email match if search didn't match reference alone
      const finalRows =
        search && hydrated.length === 0
          ? (await hydrateBookings(await db.select().from(bookings).orderBy(desc(bookings.createdAt)).limit(100))).filter(
              (b) => {
                const q = search.toLowerCase();
                return (
                  b.reference.toLowerCase().includes(q) ||
                  b.utilisateur?.email.toLowerCase().includes(q) ||
                  `${b.utilisateur?.prenom ?? ''} ${b.utilisateur?.nom ?? ''}`
                    .toLowerCase()
                    .includes(q) ||
                  b.passagers.some((p) =>
                    `${p.prenom} ${p.nom}`.toLowerCase().includes(q),
                  )
                );
              },
            )
          : hydrated;

      res.json({ bookings: finalRows });
    } catch (error) {
      console.error('GET /api/admin/bookings error:', error);
      res.status(500).json({ error: 'Impossible de charger les réservations.' });
    }
  },
);

const bookingStatusSchema = z.object({
  statut: z.enum(['en_attente', 'confirmee', 'annulee', 'remboursee']),
});

app.patch(
  '/api/admin/bookings/:id/status',
  requireAuth,
  requireRole('agent', 'admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      const parsed = bookingStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Statut invalide.' });
        return;
      }

      const newStatus = parsed.data.statut;
      const updated = await db.transaction(async (tx) => {
        const rows = await tx.select().from(bookings).where(eq(bookings.id, id)).for('update');
        const booking = rows[0];
        if (!booking) throw new Error('HTTP_404:Réservation introuvable.');

        const [b] = await tx
          .update(bookings)
          .set({ statut: newStatus })
          .where(eq(bookings.id, id))
          .returning();

        if (newStatus === 'confirmee') {
          // Ensure a validated payment record exists if agent manually validates cash payment
          const existingPaid = await tx
            .select()
            .from(payments)
            .where(and(eq(payments.reservationId, id), eq(payments.statut, 'paye')));

          if (existingPaid.length === 0) {
            await tx.insert(payments).values({
              reservationId: id,
              referenceTransaction: generateCode('PAY-AG', 3),
              montant: booking.montantTotal,
              moyen: 'especes_agence',
              modeDemo: true,
              statut: 'paye',
              detailsMasques: `Validation manuelle par ${req.dbUser!.email}`,
            });
          }

          const paxRows = await tx
            .select()
            .from(passengers)
            .where(eq(passengers.reservationId, id));
          const existingTickets = await tx
            .select()
            .from(tickets)
            .where(eq(tickets.reservationId, id));
          const hasTicket = new Set(existingTickets.map((t) => t.passagerId));
          for (const p of paxRows) {
            if (!hasTicket.has(p.id)) {
              await tx.insert(tickets).values({
                reservationId: id,
                passagerId: p.id,
                numeroBillet: generateCode('TKT-ART', 4),
                statut: 'valide',
              });
            } else {
              await tx
                .update(tickets)
                .set({ statut: 'valide' })
                .where(eq(tickets.passagerId, p.id));
            }
          }
        } else if (newStatus === 'annulee' || newStatus === 'remboursee') {
          await tx.update(tickets).set({ statut: 'annule' }).where(eq(tickets.reservationId, id));
          if (newStatus === 'remboursee') {
            await tx
              .update(payments)
              .set({ statut: 'rembourse' })
              .where(and(eq(payments.reservationId, id), eq(payments.statut, 'paye')));
          }
        }

        // Recalculate flight seats (RG10)
        const [flight] = await tx
          .select()
          .from(flights)
          .where(eq(flights.id, booking.volId))
          .for('update');
        if (flight) {
          const bookedSum = await tx
            .select({ total: sql<number>`coalesce(sum(${bookings.nombrePassagers}), 0)::int` })
            .from(bookings)
            .where(
              and(
                eq(bookings.volId, flight.id),
                inArray(bookings.statut, ['en_attente', 'confirmee']),
              ),
            );
          const available = Math.max(0, flight.capacite - (bookedSum[0]?.total ?? 0));
          await tx
            .update(flights)
            .set({
              placesDisponibles: available,
              statut:
                available === 0 && flight.statut === 'ouvert'
                  ? 'complet'
                  : available > 0 && flight.statut === 'complet'
                    ? 'ouvert'
                    : flight.statut,
            })
            .where(eq(flights.id, flight.id));
        }

        return b;
      });

      await logAction({
        utilisateurId: req.dbUser!.id,
        utilisateurEmail: req.dbUser!.email,
        action: 'MISE_A_JOUR_STATUT_RESERVATION',
        entite: 'bookings',
        entiteId: updated.reference,
        details: `Statut mis à jour vers « ${newStatus} ».`,
      });

      await pushNotification(
        updated.utilisateurId,
        `Mise à jour · ${updated.reference}`,
        `Le statut de votre réservation ${updated.reference} est désormais : ${newStatus.replace('_', ' ')}.`,
        newStatus === 'confirmee' ? 'succes' : newStatus === 'annulee' ? 'alerte' : 'info',
      );

      const hydrated = await hydrateBookings([updated]);
      res.json({ booking: hydrated[0] });
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.startsWith('HTTP_404:')) {
        res.status(404).json({ error: msg.slice(9) });
        return;
      }
      console.error('PATCH /api/admin/bookings/:id/status error:', error);
      res.status(500).json({ error: 'Impossible de mettre à jour la réservation.' });
    }
  },
);

// Payments ledger
app.get(
  '/api/admin/payments',
  requireAuth,
  requireRole('agent', 'admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select()
        .from(payments)
        .orderBy(desc(payments.datePaiement))
        .limit(100);
      const bookingIds = [...new Set(rows.map((p) => p.reservationId))];
      const bookingRows = bookingIds.length
        ? await db.select().from(bookings).where(inArray(bookings.id, bookingIds))
        : [];
      const bMap = new Map(bookingRows.map((b) => [b.id, b.reference]));
      res.json({
        payments: rows.map((p) => ({
          ...p,
          reservationReference: bMap.get(p.reservationId) ?? '',
        })),
      });
    } catch (error) {
      console.error('GET /api/admin/payments error:', error);
      res.status(500).json({ error: 'Impossible de charger les paiements.' });
    }
  },
);

// Flights Management
app.get(
  '/api/admin/flights',
  requireAuth,
  requireRole('agent', 'admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const rows = await db
        .select()
        .from(flights)
        .orderBy(asc(flights.departDatetime))
        .limit(200);
      const hydrated = await hydrateFlights(rows);
      res.json({ flights: hydrated });
    } catch (error) {
      console.error('GET /api/admin/flights error:', error);
      res.status(500).json({ error: 'Impossible de charger les vols.' });
    }
  },
);

const createFlightSchema = z.object({
  numeroVol: z.string().trim().min(3).max(20),
  aeroportDepartId: z.number().int().positive(),
  aeroportArriveeId: z.number().int().positive(),
  departDatetime: z.string().min(10),
  arriveeDatetime: z.string().min(10),
  classe: z.enum(['Économique', 'Affaires']).default('Économique'),
  appareil: z.string().trim().min(2).max(60).default('ATR 72-600'),
  capacite: z.number().int().min(4).max(250),
  tarif: z.number().int().min(5000).max(1500000),
});

app.post(
  '/api/admin/flights',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const parsed = createFlightSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Données invalides.' });
        return;
      }
      const d = parsed.data;
      if (d.aeroportDepartId === d.aeroportArriveeId) {
        res.status(400).json({
          error: 'La destination doit être différente de l’origine (RG02).',
        });
        return;
      }
      const depDate = new Date(d.departDatetime);
      const arrDate = new Date(d.arriveeDatetime);
      if (Number.isNaN(depDate.getTime()) || Number.isNaN(arrDate.getTime()) || arrDate <= depDate) {
        res.status(400).json({
          error: 'La date et heure d’arrivée doivent être postérieures au départ.',
        });
        return;
      }
      const dureeMinutes = Math.max(20, Math.round((arrDate.getTime() - depDate.getTime()) / 60000));

      // Verify both airports belong to our active Chad table
      const [depAp, arrAp] = await Promise.all([
        db.select().from(airports).where(eq(airports.id, d.aeroportDepartId)).limit(1),
        db.select().from(airports).where(eq(airports.id, d.aeroportArriveeId)).limit(1),
      ]);
      if (!depAp[0] || !arrAp[0]) {
        res.status(400).json({ error: 'Aéroport tchadien invalide.' });
        return;
      }

      const [created] = await db
        .insert(flights)
        .values({
          numeroVol: d.numeroVol.toUpperCase(),
          aeroportDepartId: d.aeroportDepartId,
          aeroportArriveeId: d.aeroportArriveeId,
          departDatetime: depDate,
          arriveeDatetime: arrDate,
          dureeMinutes,
          classe: d.classe,
          appareil: d.appareil,
          capacite: d.capacite,
          placesDisponibles: d.capacite,
          tarif: d.tarif,
          statut: 'ouvert',
        })
        .returning();

      await logAction({
        utilisateurId: req.dbUser!.id,
        utilisateurEmail: req.dbUser!.email,
        action: 'CREATION_VOL',
        entite: 'flights',
        entiteId: created.numeroVol,
        details: `${depAp[0].ville} → ${arrAp[0].ville}, capacité ${created.capacite}, tarif ${created.tarif} FCFA.`,
      });

      const hydrated = await hydrateFlights([created]);
      res.status(201).json({ flight: hydrated[0] });
    } catch (error) {
      const code = (error as { code?: string; cause?: { code?: string } })?.code ??
        (error as { cause?: { code?: string } })?.cause?.code;
      if (code === '23505') {
        res.status(409).json({ error: 'Ce numéro de vol existe déjà (RG01).' });
        return;
      }
      console.error('POST /api/admin/flights error:', error);
      res.status(500).json({ error: 'Impossible de créer le vol.' });
    }
  },
);

const updateFlightSchema = z.object({
  tarif: z.number().int().min(5000).max(1500000).optional(),
  capacite: z.number().int().min(4).max(250).optional(),
  statut: z.enum(['ouvert', 'complet', 'suspendu', 'annule', 'termine']).optional(),
  departDatetime: z.string().optional(),
  arriveeDatetime: z.string().optional(),
  classe: z.enum(['Économique', 'Affaires']).optional(),
});

app.patch(
  '/api/admin/flights/:id',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      const parsed = updateFlightSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Paramètres invalides.' });
        return;
      }

      const result = await db.transaction(async (tx) => {
        const rows = await tx.select().from(flights).where(eq(flights.id, id)).for('update');
        const flight = rows[0];
        if (!flight) throw new Error('HTTP_404:Vol introuvable.');

        const bookedSum = await tx
          .select({ total: sql<number>`coalesce(sum(${bookings.nombrePassagers}), 0)::int` })
          .from(bookings)
          .where(
            and(
              eq(bookings.volId, id),
              inArray(bookings.statut, ['en_attente', 'confirmee']),
            ),
          );
        const used = bookedSum[0]?.total ?? 0;

        const nextCapacite = parsed.data.capacite ?? flight.capacite;
        if (nextCapacite < used) {
          throw new Error(
            `HTTP_409:La capacité (${nextCapacite}) ne peut pas être inférieure aux places déjà réservées (${used}).`,
          );
        }

        const nextDep = parsed.data.departDatetime
          ? new Date(parsed.data.departDatetime)
          : flight.departDatetime;
        const nextArr = parsed.data.arriveeDatetime
          ? new Date(parsed.data.arriveeDatetime)
          : flight.arriveeDatetime;
        const nextDuration = Math.max(
          20,
          Math.round((nextArr.getTime() - nextDep.getTime()) / 60000),
        );

        const nextAvail = Math.max(0, nextCapacite - used);
        let nextStatut = parsed.data.statut ?? flight.statut;
        if (nextStatut === 'ouvert' && nextAvail === 0) nextStatut = 'complet';

        const [updated] = await tx
          .update(flights)
          .set({
            tarif: parsed.data.tarif ?? flight.tarif,
            capacite: nextCapacite,
            placesDisponibles: nextAvail,
            statut: nextStatut,
            departDatetime: nextDep,
            arriveeDatetime: nextArr,
            dureeMinutes: nextDuration,
            classe: parsed.data.classe ?? flight.classe,
          })
          .where(eq(flights.id, id))
          .returning();

        return updated;
      });

      await logAction({
        utilisateurId: req.dbUser!.id,
        utilisateurEmail: req.dbUser!.email,
        action: 'MODIFICATION_VOL',
        entite: 'flights',
        entiteId: result.numeroVol,
        details: `Statut: ${result.statut}, tarif: ${result.tarif} FCFA, capacité: ${result.capacite}, places dispo: ${result.placesDisponibles}.`,
      });

      // Notify passengers if flight cancelled
      if (parsed.data.statut === 'annule') {
        const affected = await db
          .select({ utilisateurId: bookings.utilisateurId, reference: bookings.reference })
          .from(bookings)
          .where(and(eq(bookings.volId, id), inArray(bookings.statut, ['en_attente', 'confirmee'])));
        for (const a of affected) {
          await pushNotification(
            a.utilisateurId,
            `Vol ${result.numeroVol} annulé`,
            `Votre vol ${result.numeroVol} (réservation ${a.reference}) a été annulé. Veuillez contacter un agent Air Royal du Tchad.`,
            'erreur',
          );
        }
      }

      const hydrated = await hydrateFlights([result]);
      res.json({ flight: hydrated[0] });
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.startsWith('HTTP_404:')) {
        res.status(404).json({ error: msg.slice(9) });
        return;
      }
      if (msg.startsWith('HTTP_409:')) {
        res.status(409).json({ error: msg.slice(9) });
        return;
      }
      console.error('PATCH /api/admin/flights/:id error:', error);
      res.status(500).json({ error: 'Impossible de modifier le vol.' });
    }
  },
);

// Airports admin management
app.get(
  '/api/admin/airports',
  requireAuth,
  requireRole('agent', 'admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const rows = await db
        .select()
        .from(airports)
        .orderBy(asc(airports.type), asc(airports.ville));
      res.json({ airports: rows });
    } catch (error) {
      console.error('GET /api/admin/airports error:', error);
      res.status(500).json({ error: 'Impossible de charger les aéroports.' });
    }
  },
);

app.patch(
  '/api/admin/airports/:id',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      const actif = typeof req.body.actif === 'boolean' ? req.body.actif : undefined;
      if (actif === undefined) {
        res.status(400).json({ error: 'Champ actif requis.' });
        return;
      }
      const [updated] = await db
        .update(airports)
        .set({ actif })
        .where(eq(airports.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Localité introuvable.' });
        return;
      }
      await logAction({
        utilisateurId: req.dbUser!.id,
        utilisateurEmail: req.dbUser!.email,
        action: actif ? 'ACTIVATION_AEROPORT' : 'DESACTIVATION_AEROPORT',
        entite: 'airports',
        entiteId: updated.code,
        details: `${updated.ville} (${updated.code}) ${actif ? 'activé' : 'désactivé'}.`,
      });
      res.json({ airport: updated });
    } catch (error) {
      console.error('PATCH /api/admin/airports/:id error:', error);
      res.status(500).json({ error: 'Impossible de mettre à jour la localité.' });
    }
  },
);

// Users & Roles management (Admin only)
app.get(
  '/api/admin/users',
  requireAuth,
  requireRole('admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select({
          id: users.id,
          nom: users.nom,
          prenom: users.prenom,
          email: users.email,
          telephone: users.telephone,
          role: users.role,
          statut: users.statut,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt));
      res.json({ users: rows });
    } catch (error) {
      console.error('GET /api/admin/users error:', error);
      res.status(500).json({ error: 'Impossible de charger les utilisateurs.' });
    }
  },
);

const userUpdateSchema = z.object({
  role: z.enum(['client', 'agent', 'admin']).optional(),
  statut: z.enum(['actif', 'inactif']).optional(),
});

app.patch(
  '/api/admin/users/:id',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = parseIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Identifiant invalide.' });
        return;
      }
      const parsed = userUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Paramètres invalides.' });
        return;
      }
      const existing = await db.select().from(users).where(eq(users.id, id)).limit(1);
      if (!existing[0]) {
        res.status(404).json({ error: 'Utilisateur introuvable.' });
        return;
      }
      const [updated] = await db
        .update(users)
        .set({
          role: parsed.data.role ?? existing[0].role,
          statut: parsed.data.statut ?? existing[0].statut,
        })
        .where(eq(users.id, id))
        .returning({
          id: users.id,
          nom: users.nom,
          prenom: users.prenom,
          email: users.email,
          telephone: users.telephone,
          role: users.role,
          statut: users.statut,
          createdAt: users.createdAt,
        });

      await logAction({
        utilisateurId: req.dbUser!.id,
        utilisateurEmail: req.dbUser!.email,
        action: 'MODIFICATION_UTILISATEUR',
        entite: 'users',
        entiteId: updated.id,
        details: `Compte ${updated.email} → rôle ${updated.role}, statut ${updated.statut}.`,
      });

      res.json({ user: updated });
    } catch (error) {
      console.error('PATCH /api/admin/users/:id error:', error);
      res.status(500).json({ error: 'Impossible de modifier l’utilisateur.' });
    }
  },
);

// Audit Logs
app.get(
  '/api/admin/audit-logs',
  requireAuth,
  requireRole('agent', 'admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(100);
      res.json({ logs: rows });
    } catch (error) {
      console.error('GET /api/admin/audit-logs error:', error);
      res.status(500).json({ error: 'Impossible de charger le journal d’actions.' });
    }
  },
);

// CSV Export (Section 5.8)
app.get(
  '/api/admin/export/bookings.csv',
  requireAuth,
  requireRole('agent', 'admin'),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db.select().from(bookings).orderBy(desc(bookings.createdAt)).limit(500);
      const hydrated = await hydrateBookings(rows);

      const header = [
        'Reference',
        'Vol',
        'Depart',
        'Arrivee',
        'DateVol',
        'Client',
        'Email',
        'Passagers',
        'MontantFCFA',
        'Statut',
        'DateReservation',
      ].join(';');

      const lines = hydrated.map((b) =>
        [
          escapeCsvCell(b.reference),
          escapeCsvCell(b.vol?.numeroVol ?? ''),
          escapeCsvCell(b.vol?.aeroportDepart?.ville ?? ''),
          escapeCsvCell(b.vol?.aeroportArrivee?.ville ?? ''),
          escapeCsvCell(b.vol?.departDatetime ? new Date(b.vol.departDatetime).toISOString() : ''),
          escapeCsvCell(`${b.utilisateur?.prenom ?? ''} ${b.utilisateur?.nom ?? ''}`.trim()),
          escapeCsvCell(b.utilisateur?.email ?? ''),
          escapeCsvCell(b.nombrePassagers),
          escapeCsvCell(b.montantTotal),
          escapeCsvCell(b.statut),
          escapeCsvCell(new Date(b.dateReservation).toISOString()),
        ].join(';'),
      );

      const csvContent = `\uFEFF${[header, ...lines].join('\r\n')}`;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="reservations-air-royal-du-tchad.csv"',
      );
      res.send(csvContent);
    } catch (error) {
      console.error('CSV export error:', error);
      res.status(500).json({ error: 'Impossible de générer le rapport CSV.' });
    }
  },
);

// Handle unknown /api routes with JSON 404
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Point de terminaison API introuvable.' });
});

// =============================================================================
// Vite Dev Middleware / Production Static Assets
// =============================================================================
async function start() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Air Royal du Tchad server listening on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
