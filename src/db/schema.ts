import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  nom: text('nom').notNull().default(''),
  prenom: text('prenom').notNull().default(''),
  email: text('email').notNull().unique(),
  telephone: text('telephone').notNull().default(''),
  dateNaissance: text('date_naissance').notNull().default(''), // YYYY-MM-DD (18+ required)
  role: text('role').notNull().default('client'), // 'client' | 'agent' | 'admin'
  statut: text('statut').notNull().default('actif'), // 'actif' | 'inactif'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const airports = pgTable('airports', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  nom: text('nom').notNull(),
  ville: text('ville').notNull().unique(),
  pays: text('pays').notNull().default('Tchad'),
  type: text('type').notNull().default('aerodrome'), // 'aeroport' | 'aerodrome'
  region: text('region').notNull().default(''),
  actif: boolean('actif').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const flights = pgTable('flights', {
  id: serial('id').primaryKey(),
  numeroVol: text('numero_vol').notNull().unique(),
  aeroportDepartId: integer('aeroport_depart_id')
    .references(() => airports.id)
    .notNull(),
  aeroportArriveeId: integer('aeroport_arrivee_id')
    .references(() => airports.id)
    .notNull(),
  departDatetime: timestamp('depart_datetime').notNull(),
  arriveeDatetime: timestamp('arrivee_datetime').notNull(),
  dureeMinutes: integer('duree_minutes').notNull().default(60),
  classe: text('classe').notNull().default('Économique'), // 'Économique' | 'Affaires'
  appareil: text('appareil').notNull().default('ATR 72-600'),
  capacite: integer('capacite').notNull(),
  placesDisponibles: integer('places_disponibles').notNull(),
  tarif: integer('tarif').notNull(), // FCFA
  statut: text('statut').notNull().default('ouvert'), // 'ouvert' | 'complet' | 'suspendu' | 'annule' | 'termine'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const bookings = pgTable('bookings', {
  id: serial('id').primaryKey(),
  reference: text('reference').notNull().unique(),
  utilisateurId: integer('utilisateur_id')
    .references(() => users.id)
    .notNull(),
  volId: integer('vol_id')
    .references(() => flights.id)
    .notNull(),
  dateReservation: timestamp('date_reservation').defaultNow().notNull(),
  nombrePassagers: integer('nombre_passagers').notNull(),
  montantTotal: integer('montant_total').notNull(),
  statut: text('statut').notNull().default('en_attente'), // 'en_attente' | 'confirmee' | 'annulee' | 'remboursee' | 'expiree'
  expirationPaiement: timestamp('expiration_paiement').notNull(),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const passengers = pgTable('passengers', {
  id: serial('id').primaryKey(),
  reservationId: integer('reservation_id')
    .references(() => bookings.id, { onDelete: 'cascade' })
    .notNull(),
  nom: text('nom').notNull(),
  prenom: text('prenom').notNull(),
  dateNaissance: text('date_naissance').notNull(), // YYYY-MM-DD
  typePiece: text('type_piece').notNull().default('CNI'),
  numeroPiece: text('numero_piece').notNull().default(''),
  nationalite: text('nationalite').notNull().default('Tchadienne'),
  telephone: text('telephone').notNull().default(''),
  siege: text('siege').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  reservationId: integer('reservation_id')
    .references(() => bookings.id, { onDelete: 'cascade' })
    .notNull(),
  referenceTransaction: text('reference_transaction').notNull().unique(),
  montant: integer('montant').notNull(),
  moyen: text('moyen').notNull(), // 'carte_bancaire' | 'mobile_money_airtel' | 'mobile_money_moov' | 'especes_agence' | 'simulation'
  modeDemo: boolean('mode_demo').notNull().default(true),
  statut: text('statut').notNull().default('en_attente'), // 'en_attente' | 'paye' | 'echoue' | 'rembourse' | 'annule'
  detailsMasques: text('details_masques').notNull().default(''),
  datePaiement: timestamp('date_paiement').defaultNow().notNull(),
});

export const tickets = pgTable('tickets', {
  id: serial('id').primaryKey(),
  reservationId: integer('reservation_id')
    .references(() => bookings.id, { onDelete: 'cascade' })
    .notNull(),
  passagerId: integer('passager_id')
    .references(() => passengers.id, { onDelete: 'cascade' })
    .notNull(),
  numeroBillet: text('numero_billet').notNull().unique(),
  dateEmission: timestamp('date_emission').defaultNow().notNull(),
  statut: text('statut').notNull().default('valide'), // 'valide' | 'utilise' | 'annule'
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  utilisateurId: integer('utilisateur_id').references(() => users.id),
  utilisateurEmail: text('utilisateur_email').notNull().default('systeme'),
  action: text('action').notNull(),
  entite: text('entite').notNull(),
  entiteId: text('entite_id').notNull().default(''),
  details: text('details').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  utilisateurId: integer('utilisateur_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  titre: text('titre').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('info'), // 'info' | 'succes' | 'alerte' | 'erreur'
  lue: boolean('lue').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  bookings: many(bookings),
  notifications: many(notifications),
}));

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  user: one(users, {
    fields: [bookings.utilisateurId],
    references: [users.id],
  }),
  flight: one(flights, {
    fields: [bookings.volId],
    references: [flights.id],
  }),
  passengers: many(passengers),
  payments: many(payments),
  tickets: many(tickets),
}));
