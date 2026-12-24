import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { INITIAL_ADMIN_EMAIL, isAtLeast18 } from '../shared/chadAirports.ts';

export type AppUserRecord = typeof users.$inferSelect;

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: AppUserRecord;
}

export async function syncFirebaseUser(decoded: DecodedIdToken): Promise<AppUserRecord> {
  const email = (decoded.email ?? `${decoded.uid}@airroyaltchad.local`).toLowerCase();
  const displayName = (decoded.name ?? '').trim();
  const parts = displayName ? displayName.split(/\s+/) : [];
  const defaultPrenom = parts[0] ?? '';
  const defaultNom = parts.slice(1).join(' ');
  const isInitialAdmin = email === INITIAL_ADMIN_EMAIL.toLowerCase();

  try {
    const existingByUid = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    if (existingByUid[0]) {
      return existingByUid[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email,
        prenom: defaultPrenom,
        nom: defaultNom,
        role: isInitialAdmin ? 'admin' : 'client',
        statut: 'actif',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Impossible de synchroniser le compte utilisateur.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Jeton d’authentification manquant.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.dbUser = await syncFirebaseUser(decoded);

    if (req.dbUser.statut !== 'actif') {
      res.status(403).json({ error: 'Ce compte a été désactivé.' });
      return;
    }

    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    res.status(401).json({ error: 'Session expirée ou invalide.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.dbUser = await syncFirebaseUser(decoded);
  } catch {
    // Public route continues unauthenticated
  }
  next();
};

export const requireRole = (...roles: Array<'client' | 'agent' | 'admin'>) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser) {
      res.status(401).json({ error: 'Authentification requise.' });
      return;
    }
    if (!roles.includes(req.dbUser.role as 'client' | 'agent' | 'admin')) {
      res.status(403).json({
        error: 'Accès refusé. Droits insuffisants pour effectuer cette opération.',
      });
      return;
    }
    next();
  };
};

export const requireAdultAccount = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.dbUser) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }
  const hasProfile =
    req.dbUser.nom.trim().length >= 1 &&
    req.dbUser.prenom.trim().length >= 1 &&
    req.dbUser.telephone.trim().length >= 6;
  if (!hasProfile) {
    res.status(403).json({
      error: 'Veuillez finaliser votre compte avant d’accéder à l’application.',
    });
    return;
  }
  if (!isAtLeast18(req.dbUser.dateNaissance)) {
    res.status(403).json({
      error:
        'Accès refusé : vous devez être âgé(e) d’au moins 18 ans pour utiliser Air Royal du Tchad.',
    });
    return;
  }
  next();
};

