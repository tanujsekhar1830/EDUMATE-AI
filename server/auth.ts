import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { Auth, getAuth } from 'firebase-admin/auth';
import fs from 'fs';
import path from 'path';
import { AuthenticatedUser } from './types.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

let cachedProjectId: string | null = null;
let cachedAdminAuth: Auth | null = null;

const tokenCache = new Map<string, { user: AuthenticatedUser; expiresAt: number }>();
const MAX_TOKEN_CACHE = 500;
const TOKEN_CACHE_TTL_MS = 60_000;

function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(cfgPath)) {
    throw new Error('Firebase configuration file (firebase-applet-config.json) is missing.');
  }
  const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
  if (!raw.projectId || raw.projectId === 'remixed-project-id') {
    throw new Error('Firebase project is not provisioned.');
  }
  cachedProjectId = raw.projectId;
  return cachedProjectId;
}

function getAdminAuth(): Auth {
  if (cachedAdminAuth) return cachedAdminAuth;
  const projectId = getFirebaseProjectId();
  const adminApp = getApps().length ? getApp() : initializeApp({ projectId });
  cachedAdminAuth = getAuth(adminApp);
  return cachedAdminAuth;
}

export async function verifyFirebaseToken(idToken: string): Promise<AuthenticatedUser> {
  const tokenHash = crypto.createHash('sha256').update(idToken).digest('hex');
  const now = Date.now();
  const cached = tokenCache.get(tokenHash);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }

  const decoded = await getAdminAuth().verifyIdToken(idToken);
  const user: AuthenticatedUser = {
    uid: decoded.uid,
    email: decoded.email ?? '',
    displayName: decoded.name ?? decoded.email?.split('@')[0] ?? 'Student',
    photoURL: decoded.picture,
  };

  const tokenExpMs = typeof decoded.exp === 'number' ? decoded.exp * 1000 : now + TOKEN_CACHE_TTL_MS;
  const expiresAt = Math.min(now + TOKEN_CACHE_TTL_MS, tokenExpMs - 5_000);
  if (expiresAt > now) {
    if (tokenCache.size >= MAX_TOKEN_CACHE) {
      const oldestKey = tokenCache.keys().next().value;
      if (oldestKey) tokenCache.delete(oldestKey);
    }
    tokenCache.set(tokenHash, { user, expiresAt });
  }

  return user;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Invalid authorization token.' });
      return;
    }
    const user = await verifyFirebaseToken(token);
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or unauthorized. Please sign in again.' });
  }
}
