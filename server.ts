import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  deleteApiTokenRecord,
  deleteApiTokensForUser,
  deleteCalendarFeedRecord,
  deleteCalendarFeedsForUser,
  deleteLocalSession,
  deleteLocalSessionsForUser,
  deleteLocalUserRecord,
  deletePushSubscriptionByEndpoint,
  findActiveApiTokenByHash,
  findActiveCalendarFeedByHash,
  getAllLocalUsers,
  getApiTokenById,
  getCalendarFeedById,
  getLocalSession,
  getLocalUserById,
  getLocalUserByUsername,
  getLocalUserCount,
  initDatabase,
  insertApiToken,
  insertCalendarFeed,
  insertLocalUser,
  isWorkspaceInitialized,
  listActiveApiTokenPolicies,
  listActiveCalendarFeedHttpFlags,
  listApiTokens,
  listCalendarFeeds,
  listPushSubscriptionsForUser,
  pruneExpiredLocalSessions,
  readWorkspaceFromDb,
  revokeApiTokenRecord,
  revokeCalendarFeedRecord,
  rotateCalendarFeedToken,
  type ApiTokenAccessPolicy,
  type CalendarFeedTrackFilter,
  type LocalUserRole,
  type LocalUserStatus,
  type StoredApiToken,
  type StoredCalendarFeed,
  type StoredLocalUser,
  type WorkspaceSection,
  toPublicApiToken,
  toPublicCalendarFeed,
  touchApiTokenLastUsed,
  touchCalendarFeedLastAccessed,
  updateApiTokenPolicyRecord,
  updateCalendarFeedRecord,
  updateLocalUserRecord,
  upsertLocalSession,
  upsertPushSubscription,
  writeWorkspaceToDb,
} from './server/db.ts';
import { buildCalendarFeedIcs } from './server/calendarIcs.ts';
import {
  ensureVapidConfigured,
  evaluateAndDispatchBackgroundReminders,
  sendPushNotificationToSubscriptions,
  startBackgroundReminderScheduler,
  validatePushEndpointUrl,
  validatePushKeyString,
} from './server/pushScheduler.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const OUTLOOK_SCOPES =
  'openid profile email offline_access User.Read Calendars.ReadWrite';

const SESSION_COOKIE_NAME = 'freelancy_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_TTL_SECONDS = Math.floor(SESSION_TTL_MS / 1000);

const ALL_WORKSPACE_SECTIONS: WorkspaceSection[] = [
  'dashboard',
  'daily_tasks',
  'projects',
  'tasks',
  'calendar',
  'visits',
  'budgets',
  'logs',
  'settings',
  'users',
];

const DEFAULT_MEMBER_SECTIONS: WorkspaceSection[] = [
  'dashboard',
  'daily_tasks',
  'projects',
  'tasks',
  'calendar',
  'visits',
  'budgets',
  'logs',
  'settings',
];

const DEFAULT_VIEWER_SECTIONS: WorkspaceSection[] = [
  'dashboard',
  'daily_tasks',
  'projects',
  'tasks',
  'calendar',
  'visits',
  'budgets',
  'logs',
];

interface PublicLocalUser {
  id: string;
  username: string;
  displayName: string;
  role: LocalUserRole;
  status: LocalUserStatus;
  allowedSections: WorkspaceSection[];
  createdAt: string;
  lastLoginAt?: string;
  isEnvManaged?: boolean;
}

interface OutlookSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  createdAt: number;
  user: {
    displayName: string;
    email: string;
  };
}

interface AuthedRequest extends Request {
  outlookSession?: OutlookSession;
  outlookSessionToken?: string;
  localUser?: PublicLocalUser;
  localSessionToken?: string;
  apiToken?: StoredApiToken;
}

const oauthStates = new Map<string, { expiresAt: number }>();
const outlookSessions = new Map<string, OutlookSession>();

pruneExpiredLocalSessions();

function normalizeUsername(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function isValidUsername(username: string): boolean {
  return /^[a-z0-9._-]{3,32}$/.test(username);
}

function isValidPassword(password: unknown): password is string {
  return typeof password === 'string' && password.length >= 6 && password.length <= 128;
}

function sanitizeRole(raw: unknown): LocalUserRole {
  if (raw === 'admin' || raw === 'member' || raw === 'viewer') return raw;
  return 'member';
}

function sanitizeSections(raw: unknown, role: LocalUserRole): WorkspaceSection[] {
  if (role === 'admin') return [...ALL_WORKSPACE_SECTIONS];
  if (!Array.isArray(raw)) {
    return role === 'viewer'
      ? [...DEFAULT_VIEWER_SECTIONS]
      : [...DEFAULT_MEMBER_SECTIONS];
  }
  const validSet = new Set<string>(ALL_WORKSPACE_SECTIONS);
  const cleaned = raw.filter(
    (item): item is WorkspaceSection =>
      typeof item === 'string' && validSet.has(item)
  );
  const unique = Array.from(new Set(cleaned));
  return unique.length > 0 ? unique : ['dashboard'];
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

function constantTimeEqualsString(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function getEnvAdminConfig(): { username: string; password: string } | null {
  const password = process.env.LOCAL_ADMIN_PASSWORD?.trim() || '';
  if (!password) return null;
  const rawUser = normalizeUsername(process.env.LOCAL_ADMIN_USERNAME || 'admin');
  const username = isValidUsername(rawUser) ? rawUser : 'admin';
  return { username, password };
}

function toPublicUser(user: StoredLocalUser): PublicLocalUser {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
    allowedSections: sanitizeSections(user.allowedSections, user.role),
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

function getAppBaseUrl(): string {
  const raw = process.env.APP_URL?.trim();
  if (raw && raw !== 'MY_APP_URL') {
    return raw.replace(/\/+$/, '');
  }
  return `http://localhost:${PORT}`;
}

function getOutlookConfig() {
  const clientId = process.env.OUTLOOK_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.OUTLOOK_CLIENT_SECRET?.trim() || '';
  const tenantId = process.env.OUTLOOK_TENANT_ID?.trim() || 'common';
  const redirectUri = `${getAppBaseUrl()}/auth/outlook/callback`;
  return {
    clientId,
    clientSecret,
    tenantId,
    redirectUri,
    configured: Boolean(clientId && clientSecret),
  };
}

function pruneExpiredAuthState() {
  const now = Date.now();
  for (const [key, value] of oauthStates.entries()) {
    if (value.expiresAt < now) {
      oauthStates.delete(key);
    }
  }
  for (const [token, session] of outlookSessions.entries()) {
    if (now - session.createdAt > 24 * 60 * 60 * 1000) {
      outlookSessions.delete(token);
    }
  }
  pruneExpiredLocalSessions(now);
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const cookies: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(val);
    } catch {
      cookies[name] = val;
    }
  }
  return cookies;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    const first = forwardedProto.split(',')[0].trim().toLowerCase();
    if (first === 'https') return true;
  }
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.startsWith('https://')) {
    return true;
  }
  return false;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const https = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (https) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ];
  if (https) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function extractLocalSessionToken(req: Request, allowBearer = true): string {
  const appHeader = req.headers['x-app-session'];
  if (typeof appHeader === 'string' && appHeader.trim()) {
    return appHeader.trim();
  }
  const cookies = parseCookies(req);
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME].trim();
  }
  if (allowBearer) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.slice('Bearer '.length).trim();
    }
  }
  return '';
}

function requireCsrfSafeMutation(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  const requestedWith = req.headers['x-requested-with'];
  if (
    typeof requestedWith === 'string' &&
    requestedWith.trim().toLowerCase() === 'xmlhttprequest'
  ) {
    next();
    return;
  }
  const rawHost = req.headers['x-forwarded-host'] || req.headers.host || '';
  const hostHeader = rawHost.toString().split(',')[0].trim().toLowerCase();
  const origin = req.headers.origin;
  if (typeof origin === 'string' && hostHeader) {
    try {
      if (new URL(origin).host.toLowerCase() === hostHeader) {
        next();
        return;
      }
    } catch {
      // fall through to 403
    }
  }
  const referer = req.headers.referer;
  if (typeof referer === 'string' && hostHeader) {
    try {
      if (new URL(referer).host.toLowerCase() === hostHeader) {
        next();
        return;
      }
    } catch {
      // fall through to 403
    }
  }
  res.status(403).json({ error: 'Cross-site state-changing request rejected.' });
}

function requireLocalAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  pruneExpiredAuthState();
  const isOutlookRoute = req.originalUrl.startsWith('/api/outlook/');
  const token = extractLocalSessionToken(req, !isOutlookRoute);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const session = getLocalSession(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) {
      deleteLocalSession(token);
    }
    res.status(401).json({ error: 'LOCAL_AUTH_EXPIRED' });
    return;
  }

  if (session.isEnvAdmin) {
    const envAdmin = getEnvAdminConfig();
    if (!envAdmin || envAdmin.username !== session.username) {
      deleteLocalSession(token);
      res.status(401).json({ error: 'LOCAL_AUTH_EXPIRED' });
      return;
    }
    const now = Date.now();
    if (session.expiresAt - now < SESSION_TTL_MS - 30 * 60 * 1000) {
      upsertLocalSession(token, {
        ...session,
        expiresAt: now + SESSION_TTL_MS,
      });
    }
    req.localUser = {
      id: 'env_admin',
      username: envAdmin.username,
      displayName: 'Workspace Administrator',
      role: 'admin',
      status: 'active',
      allowedSections: [...ALL_WORKSPACE_SECTIONS],
      createdAt: new Date(session.createdAt).toISOString(),
      isEnvManaged: true,
    };
    req.localSessionToken = token;
    next();
    return;
  }

  const user = getLocalUserById(session.userId);
  if (!user || user.status !== 'active') {
    deleteLocalSession(token);
    res.status(401).json({ error: 'Account disabled or unavailable.' });
    return;
  }

  const now = Date.now();
  if (session.expiresAt - now < SESSION_TTL_MS - 30 * 60 * 1000) {
    upsertLocalSession(token, {
      ...session,
      expiresAt: now + SESSION_TTL_MS,
    });
  }
  req.localUser = toPublicUser(user);
  req.localSessionToken = token;
  next();
}

function requireUsersManageAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.localUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const canManage =
    req.localUser.role === 'admin' ||
    req.localUser.allowedSections.includes('users');
  if (!canManage) {
    res.status(403).json({ error: 'Administrator authorization required.' });
    return;
  }
  next();
}

function requireCalendarPublishAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.localUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.localUser.role === 'viewer') {
    res.status(403).json({
      error: 'Read-only accounts cannot publish or modify calendar subscriptions.',
    });
    return;
  }
  const canCalendar =
    req.localUser.role === 'admin' ||
    req.localUser.allowedSections.includes('calendar') ||
    req.localUser.allowedSections.includes('settings');
  if (!canCalendar) {
    res.status(403).json({ error: 'Calendar permission is required.' });
    return;
  }
  next();
}

function canManageCalendarFeed(
  user: PublicLocalUser,
  feed: StoredCalendarFeed
): boolean {
  if (user.role === 'admin') return true;
  return feed.userId === user.id || feed.createdByUserId === user.id;
}

function generateCalendarFeedToken(): {
  plaintextToken: string;
  tokenPrefix: string;
  tokenHash: string;
} {
  const rawHex = crypto.randomBytes(24).toString('hex');
  const plaintextToken = `flc_cal_${rawHex}`;
  const tokenPrefix = plaintextToken.slice(0, 17);
  const tokenHash = hashApiToken(plaintextToken);
  return { plaintextToken, tokenPrefix, tokenHash };
}

function parseCalendarFeedTrackFilter(raw: unknown): CalendarFeedTrackFilter | null {
  if (raw === undefined || raw === null || raw === '') return 'all';
  const val = String(raw).trim().toLowerCase();
  if (val === 'all' || val === 'all_track') return 'all';
  if (val === 'fulltime_maintenance') return 'fulltime_maintenance';
  if (val === 'fulltime' || val === 'full-time') return 'fulltime';
  if (val === 'maintenance') return 'maintenance';
  if (val === 'freelance') return 'freelance';
  const categories = readWorkspaceFromDb().projectCategories;
  const matched = categories.find(
    (c) => c.id.toLowerCase() === val || c.name.toLowerCase() === val
  );
  if (matched) return matched.id;
  if (/^[a-z0-9][a-z0-9_-]{0,63}$/.test(val)) return val;
  return null;
}

async function refreshOutlookAccessToken(
  sessionToken: string,
  session: OutlookSession
): Promise<OutlookSession> {
  if (Date.now() < session.expiresAt - 60_000) {
    return session;
  }
  if (!session.refreshToken) {
    outlookSessions.delete(sessionToken);
    throw new Error('OUTLOOK_AUTH_EXPIRED');
  }

  const { clientId, clientSecret, tenantId } = getOutlookConfig();
  if (!clientId || !clientSecret) {
    outlookSessions.delete(sessionToken);
    throw new Error('OUTLOOK_NOT_CONFIGURED');
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'refresh_token',
    refresh_token: session.refreshToken,
    scope: OUTLOOK_SCOPES,
  });

  const tokenRes = await fetch(
    `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    }
  );

  const tokenData = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };

  if (!tokenRes.ok || !tokenData.access_token) {
    outlookSessions.delete(sessionToken);
    throw new Error('OUTLOOK_AUTH_EXPIRED');
  }

  const updated: OutlookSession = {
    ...session,
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token || session.refreshToken,
    expiresAt: Date.now() + (Number(tokenData.expires_in) || 3600) * 1000,
  };
  outlookSessions.set(sessionToken, updated);
  return updated;
}

async function requireOutlookSession(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Outlook authorization required.' });
    return;
  }

  const sessionToken = authHeader.slice('Bearer '.length).trim();
  const session = outlookSessions.get(sessionToken);
  if (!session) {
    res.status(401).json({ error: 'OUTLOOK_AUTH_EXPIRED' });
    return;
  }

  try {
    const activeSession = await refreshOutlookAccessToken(sessionToken, session);
    req.outlookSession = activeSession;
    req.outlookSessionToken = sessionToken;
    next();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'OUTLOOK_AUTH_EXPIRED';
    res.status(401).json({ error: message });
  }
}

function isValidEventId(id: string): boolean {
  return Boolean(id) && id.length <= 512 && /^[A-Za-z0-9_=-]+$/.test(id);
}

function isValidISODate(val: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(val);
}

function isStrictCalendarISODate(val: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return false;
  const [y, m, d] = val.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function getTodayLocalISODate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

type OpenApiWorkTrack = string;

const WORK_TRACK_LABELS: Record<string, string> = {
  fulltime_maintenance: 'Full-time & Maintenance',
  all: 'All Track',
  fulltime: 'Full-time Only',
  maintenance: 'Maintenance Only',
  freelance: 'Freelance Only',
};

function parseOpenApiWorkTrack(
  raw: unknown,
  categories: Array<{ id: string; name: string }> = []
): OpenApiWorkTrack | null {
  if (raw === undefined || raw === null) return 'fulltime_maintenance';
  const normalized = String(raw).trim().toLowerCase();
  if (!normalized) return 'fulltime_maintenance';
  if (
    normalized === 'fulltime_maintenance' ||
    normalized === 'fulltime_and_maintenance' ||
    normalized === 'fulltime & maintenance' ||
    normalized === 'full-time & maintenance'
  ) {
    return 'fulltime_maintenance';
  }
  if (normalized === 'all' || normalized === 'all_track' || normalized === 'all_tracks') {
    return 'all';
  }
  if (normalized === 'fulltime' || normalized === 'full-time' || normalized === 'fulltime_only') {
    return 'fulltime';
  }
  if (normalized === 'maintenance' || normalized === 'maintenance_only') {
    return 'maintenance';
  }
  if (normalized === 'freelance' || normalized === 'freelance_only') {
    return 'freelance';
  }
  const matched = categories.find(
    (c) => c.id.toLowerCase() === normalized || c.name.toLowerCase() === normalized
  );
  if (matched) return matched.id;
  return null;
}

function calculateEndTimeHHMM(startTime: string | undefined, durationMinutes: number): string | null {
  if (!startTime || !/^([01]\d|2[0-3]):([0-5]\d)$/.test(startTime)) {
    return null;
  }
  const [h, m] = startTime.split(':').map(Number);
  const total = h * 60 + m + Math.max(0, Math.round(durationMinutes));
  const wrapped = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  const endH = String(Math.floor(wrapped / 60)).padStart(2, '0');
  const endM = String(wrapped % 60).padStart(2, '0');
  return `${endH}:${endM}`;
}

function hashApiToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function generateApiToken(): {
  plaintextToken: string;
  tokenPrefix: string;
  tokenHash: string;
} {
  const rawHex = crypto.randomBytes(24).toString('hex');
  const plaintextToken = `flc_live_${rawHex}`;
  const tokenPrefix = plaintextToken.slice(0, 17);
  const tokenHash = hashApiToken(plaintextToken);
  return { plaintextToken, tokenPrefix, tokenHash };
}

function extractOpenApiToken(req: Request): string {
  const xApiKey = req.headers['x-api-key'];
  if (typeof xApiKey === 'string' && xApiKey.trim()) {
    return xApiKey.trim();
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && /^Bearer\s+/i.test(authHeader)) {
    return authHeader.replace(/^Bearer\s+/i, '').trim();
  }
  return '';
}

function isHttpsTransport(req: Request): boolean {
  if (req.secure) return true;
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    const first = forwardedProto.split(',')[0].trim().toLowerCase();
    if (first === 'https') return true;
  }
  return false;
}

function normalizeOriginPattern(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '*') return null;

  const hasPortWildcard = /:\*$/.test(trimmed);
  const candidate = hasPortWildcard ? trimmed.replace(/:\*$/, ':65535') : trimmed;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.username || parsed.password || parsed.search || parsed.hash) {
      return null;
    }
    if (parsed.pathname && parsed.pathname !== '/') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (!hostname || hostname.includes('*')) {
      return null;
    }
    if (hasPortWildcard) {
      return `${parsed.protocol}//${hostname}:*`;
    }
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

function sanitizeAllowedOriginsInput(raw: unknown): {
  origins: string[];
  invalid: string[];
} {
  let items: string[] = [];
  if (Array.isArray(raw)) {
    items = raw
      .filter((x): x is string => typeof x === 'string')
      .map((s) => s.trim())
      .filter(Boolean);
  } else if (typeof raw === 'string') {
    items = raw
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  const origins: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();

  for (const item of items.slice(0, 30)) {
    const normalized = normalizeOriginPattern(item);
    if (!normalized) {
      invalid.push(item);
      continue;
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      origins.push(normalized);
    }
  }

  return { origins, invalid };
}

function isLoopbackHttpOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
  } catch {
    return false;
  }
}

function isSameOriginAsRequest(req: Request, origin: string): boolean {
  const rawHost = req.headers['x-forwarded-host'] || req.headers.host || '';
  const hostHeader = rawHost.toString().split(',')[0].trim().toLowerCase();
  if (!hostHeader) return false;
  try {
    return new URL(origin).host.toLowerCase() === hostHeader;
  } catch {
    return false;
  }
}

function isOriginAllowedForPolicy(
  origin: string,
  policy: ApiTokenAccessPolicy
): boolean {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  const normalizedOrigin = parsed.origin.toLowerCase();
  if (policy.allowHttpLocalhost && isLoopbackHttpOrigin(normalizedOrigin)) {
    return true;
  }

  const originBaseWithoutPort = `${parsed.protocol}//${parsed.hostname.toLowerCase()}`;
  for (const allowed of policy.allowedOrigins) {
    if (allowed.endsWith(':*')) {
      if (originBaseWithoutPort === allowed.slice(0, -2)) {
        return true;
      }
    } else if (normalizedOrigin === allowed) {
      return true;
    }
  }
  return false;
}

function applyApiCorsHeaders(req: Request, res: Response, origin: string): void {
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, X-API-Key, Content-Type, Accept'
  );
  res.setHeader('Access-Control-Max-Age', '600');
  res.setHeader('Vary', 'Origin');
  if (req.headers['access-control-request-private-network'] === 'true') {
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
}

function requireApiTokenAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  const rawToken = extractOpenApiToken(req);
  if (!rawToken) {
    res.status(401).json({
      error: 'API key required. Send Authorization: Bearer <api_key> or X-API-Key: <api_key>.',
    });
    return;
  }

  if (rawToken.length > 200 || !/^flc_live_[a-f0-9]{48}$/.test(rawToken)) {
    res.status(401).json({ error: 'Invalid or malformed API key.' });
    return;
  }

  const tokenRecord = findActiveApiTokenByHash(hashApiToken(rawToken));
  if (!tokenRecord) {
    res.status(401).json({ error: 'Invalid or revoked API key.' });
    return;
  }

  if (tokenRecord.userId === 'env_admin') {
    if (!getEnvAdminConfig()) {
      res.status(403).json({ error: 'API key owner account is unavailable.' });
      return;
    }
  } else {
    const owner = getLocalUserById(tokenRecord.userId);
    if (!owner || owner.status !== 'active') {
      res.status(403).json({ error: 'API key owner account is disabled or unavailable.' });
      return;
    }
  }

  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  const hasOrigin = Boolean(origin);
  const sameOrigin = hasOrigin && isSameOriginAsRequest(req, origin);
  const originPermitted =
    !hasOrigin || sameOrigin || isOriginAllowedForPolicy(origin, tokenRecord);

  if (hasOrigin && !originPermitted) {
    res.status(403).json({
      error: `Origin "${origin}" is not allowed for this API key. Enable "Allow HTTP / Localhost Requests" or add this origin in Access & Users.`,
    });
    return;
  }

  if (!isHttpsTransport(req)) {
    const httpExplicitlyAllowed =
      tokenRecord.allowHttpLocalhost ||
      (hasOrigin && origin.startsWith('http://') && originPermitted);
    if (!httpExplicitlyAllowed) {
      res.status(403).json({
        error:
          'Plain HTTP requests are disabled for this API key. Enable "Allow HTTP / Localhost Requests" on this key in Access & Users, or call over HTTPS.',
      });
      return;
    }
  }

  if (hasOrigin && originPermitted) {
    applyApiCorsHeaders(req, res, origin);
  }

  touchApiTokenLastUsed(tokenRecord.id, new Date().toISOString());
  req.apiToken = tokenRecord;
  next();
}

async function startServer() {
  initDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));
  app.use('/api', requireCsrfSafeMutation);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, status: 'healthy' });
  });

  // Local authentication & access management API (backed by SQLite)
  app.get('/api/auth/status', (_req, res) => {
    const userCount = getLocalUserCount();
    const envAdmin = getEnvAdminConfig();
    res.json({
      initialized: userCount > 0 || Boolean(envAdmin),
      envAdminConfigured: Boolean(envAdmin),
      envAdminUsername: envAdmin?.username,
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    const existingCount = getLocalUserCount();
    const envAdmin = getEnvAdminConfig();
    if (existingCount > 0 || envAdmin) {
      res.status(409).json({ error: 'Workspace administrator account is already initialized.' });
      return;
    }

    const username = normalizeUsername(req.body?.username);
    const displayName =
      typeof req.body?.displayName === 'string' && req.body.displayName.trim()
        ? req.body.displayName.trim().slice(0, 60)
        : username;
    const password = req.body?.password;

    if (!isValidUsername(username)) {
      res.status(400).json({
        error:
          'Username must be 3-32 characters using letters, numbers, dots, underscores, or hyphens.',
      });
      return;
    }
    if (!isValidPassword(password)) {
      res.status(400).json({
        error: 'Password must be between 6 and 128 characters.',
      });
      return;
    }

    const nowISO = new Date().toISOString();
    const adminUser: StoredLocalUser = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      username,
      displayName,
      passwordHash: hashPassword(password),
      role: 'admin',
      status: 'active',
      allowedSections: [...ALL_WORKSPACE_SECTIONS],
      createdAt: nowISO,
      lastLoginAt: nowISO,
    };

    insertLocalUser(adminUser);

    const sessionToken = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    upsertLocalSession(sessionToken, {
      userId: adminUser.id,
      username: adminUser.username,
      isEnvAdmin: false,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    });
    setSessionCookie(req, res, sessionToken);

    res.status(201).json({
      sessionToken,
      user: toPublicUser(adminUser),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    pruneExpiredAuthState();
    const username = normalizeUsername(req.body?.username);
    const password = req.body?.password;

    if (!username || typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const envAdmin = getEnvAdminConfig();
    if (
      envAdmin &&
      username === envAdmin.username &&
      constantTimeEqualsString(password, envAdmin.password)
    ) {
      const sessionToken = crypto.randomBytes(32).toString('hex');
      const now = Date.now();
      upsertLocalSession(sessionToken, {
        userId: 'env_admin',
        username: envAdmin.username,
        isEnvAdmin: true,
        createdAt: now,
        expiresAt: now + SESSION_TTL_MS,
      });
      setSessionCookie(req, res, sessionToken);

      res.json({
        sessionToken,
        user: {
          id: 'env_admin',
          username: envAdmin.username,
          displayName: 'Workspace Administrator',
          role: 'admin',
          status: 'active',
          allowedSections: [...ALL_WORKSPACE_SECTIONS],
          createdAt: new Date(now).toISOString(),
          lastLoginAt: new Date(now).toISOString(),
          isEnvManaged: true,
        } satisfies PublicLocalUser,
      });
      return;
    }

    const found = getLocalUserByUsername(username);
    if (!found) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    if (!verifyPassword(password, found.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    if (found.status !== 'active') {
      res.status(403).json({
        error: 'This account has been disabled by an administrator.',
      });
      return;
    }

    const nowISO = new Date().toISOString();
    const updatedUser: StoredLocalUser = { ...found, lastLoginAt: nowISO };
    updateLocalUserRecord(updatedUser);

    const sessionToken = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    upsertLocalSession(sessionToken, {
      userId: found.id,
      username: found.username,
      isEnvAdmin: false,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    });
    setSessionCookie(req, res, sessionToken);

    res.json({
      sessionToken,
      user: toPublicUser(updatedUser),
    });
  });

  app.get('/api/auth/me', requireLocalAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: req.localUser });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractLocalSessionToken(req);
    if (token) {
      deleteLocalSession(token);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post(
    '/api/auth/change-password',
    requireLocalAuth,
    (req: AuthedRequest, res: Response) => {
      const currentUser = req.localUser!;
      if (currentUser.isEnvManaged) {
        res.status(400).json({
          error:
            'This account uses LOCAL_ADMIN_PASSWORD configured in AI Studio Secrets.',
        });
        return;
      }

      const currentPassword = req.body?.currentPassword;
      const newPassword = req.body?.newPassword;
      if (typeof currentPassword !== 'string' || !currentPassword) {
        res.status(400).json({ error: 'Current password is required.' });
        return;
      }
      if (!isValidPassword(newPassword)) {
        res.status(400).json({
          error: 'New password must be between 6 and 128 characters.',
        });
        return;
      }

      const target = getLocalUserById(currentUser.id);
      if (!target) {
        res.status(404).json({ error: 'User account not found.' });
        return;
      }
      if (!verifyPassword(currentPassword, target.passwordHash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      updateLocalUserRecord({
        ...target,
        passwordHash: hashPassword(newPassword),
      });
      res.json({ ok: true });
    }
  );

  app.get(
    '/api/auth/users',
    requireLocalAuth,
    requireUsersManageAuth,
    (_req: AuthedRequest, res: Response) => {
      const users = getAllLocalUsers().map(toPublicUser);
      const envAdmin = getEnvAdminConfig();
      res.json({
        users,
        envAdminConfigured: Boolean(envAdmin),
        envAdminUsername: envAdmin?.username,
      });
    }
  );

  app.post(
    '/api/auth/users',
    requireLocalAuth,
    requireUsersManageAuth,
    (req: AuthedRequest, res: Response) => {
      const username = normalizeUsername(req.body?.username);
      const displayName =
        typeof req.body?.displayName === 'string' && req.body.displayName.trim()
          ? req.body.displayName.trim().slice(0, 60)
          : username;
      const password = req.body?.password;
      const role = sanitizeRole(req.body?.role);
      const allowedSections = sanitizeSections(req.body?.allowedSections, role);

      if (!isValidUsername(username)) {
        res.status(400).json({
          error:
            'Username must be 3-32 characters using letters, numbers, dots, underscores, or hyphens.',
        });
        return;
      }
      if (!isValidPassword(password)) {
        res.status(400).json({
          error: 'Password must be between 6 and 128 characters.',
        });
        return;
      }

      const envAdmin = getEnvAdminConfig();
      if (envAdmin && username === envAdmin.username) {
        res.status(409).json({
          error: 'Username conflicts with environment-managed admin username.',
        });
        return;
      }

      if (getLocalUserByUsername(username)) {
        res.status(409).json({ error: `Username "${username}" already exists.` });
        return;
      }

      const newUser: StoredLocalUser = {
        id: `usr_${crypto.randomBytes(8).toString('hex')}`,
        username,
        displayName,
        passwordHash: hashPassword(password),
        role,
        status: 'active',
        allowedSections,
        createdAt: new Date().toISOString(),
      };

      insertLocalUser(newUser);
      res.status(201).json({ user: toPublicUser(newUser) });
    }
  );

  app.patch(
    '/api/auth/users/:userId',
    requireLocalAuth,
    requireUsersManageAuth,
    (req: AuthedRequest, res: Response) => {
      const targetId = String(req.params.userId || '');
      const target = getLocalUserById(targetId);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      const users = getAllLocalUsers();
      const nextRole =
        req.body?.role !== undefined ? sanitizeRole(req.body.role) : target.role;
      const nextStatus: LocalUserStatus =
        req.body?.status === 'disabled' || req.body?.status === 'active'
          ? req.body.status
          : target.status;

      if (target.id === req.localUser!.id && nextStatus === 'disabled') {
        res.status(400).json({ error: 'You cannot disable your own active account.' });
        return;
      }
      if (target.id === req.localUser!.id && nextRole !== 'admin' && req.localUser!.role === 'admin') {
        res.status(400).json({ error: 'You cannot remove your own admin role.' });
        return;
      }

      const activeAdminsAfter = users.filter((u) => {
        const isTarget = u.id === target.id;
        const r = isTarget ? nextRole : u.role;
        const s = isTarget ? nextStatus : u.status;
        return r === 'admin' && s === 'active';
      }).length;
      if (activeAdminsAfter === 0 && !getEnvAdminConfig()) {
        res.status(400).json({
          error: 'At least one active administrator account is required.',
        });
        return;
      }

      let nextPasswordHash = target.passwordHash;
      if (typeof req.body?.password === 'string' && req.body.password.length > 0) {
        if (!isValidPassword(req.body.password)) {
          res.status(400).json({
            error: 'Reset password must be between 6 and 128 characters.',
          });
          return;
        }
        nextPasswordHash = hashPassword(req.body.password);
      }

      const nextDisplayName =
        typeof req.body?.displayName === 'string' && req.body.displayName.trim()
          ? req.body.displayName.trim().slice(0, 60)
          : target.displayName;
      const nextSections =
        req.body?.allowedSections !== undefined
          ? sanitizeSections(req.body.allowedSections, nextRole)
          : sanitizeSections(target.allowedSections, nextRole);

      const updated: StoredLocalUser = {
        ...target,
        displayName: nextDisplayName,
        role: nextRole,
        status: nextStatus,
        allowedSections: nextSections,
        passwordHash: nextPasswordHash,
      };
      updateLocalUserRecord(updated);

      if (nextStatus === 'disabled') {
        deleteLocalSessionsForUser(target.id);
      }

      res.json({ user: toPublicUser(updated) });
    }
  );

  app.delete(
    '/api/auth/users/:userId',
    requireLocalAuth,
    requireUsersManageAuth,
    (req: AuthedRequest, res: Response) => {
      const targetId = String(req.params.userId || '');
      if (targetId === req.localUser!.id) {
        res.status(400).json({ error: 'You cannot delete your own active account.' });
        return;
      }

      const target = getLocalUserById(targetId);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      const remaining = getAllLocalUsers().filter((u) => u.id !== targetId);
      const remainingAdmins = remaining.filter(
        (u) => u.role === 'admin' && u.status === 'active'
      ).length;
      if (remainingAdmins === 0 && !getEnvAdminConfig()) {
        res.status(400).json({
          error: 'Cannot delete the last remaining active administrator.',
        });
        return;
      }

      deleteLocalUserRecord(targetId);
      deleteLocalSessionsForUser(targetId);
      deleteApiTokensForUser(targetId);
      deleteCalendarFeedsForUser(targetId);
      res.json({ ok: true });
    }
  );

  // API Token Management (for Open API access)
  app.get(
    '/api/auth/tokens',
    requireLocalAuth,
    requireUsersManageAuth,
    (_req: AuthedRequest, res: Response) => {
      res.json({ tokens: listApiTokens() });
    }
  );

  app.post(
    '/api/auth/tokens',
    requireLocalAuth,
    requireUsersManageAuth,
    (req: AuthedRequest, res: Response) => {
      const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      if (rawName.length < 2 || rawName.length > 80) {
        res.status(400).json({
          error: 'Token name must be between 2 and 80 characters.',
        });
        return;
      }

      const requestedUserId =
        typeof req.body?.userId === 'string' && req.body.userId.trim()
          ? req.body.userId.trim()
          : req.localUser!.id;

      let ownerUserId = req.localUser!.id;
      let ownerUsername = req.localUser!.username;

      if (requestedUserId === 'env_admin') {
        const envAdmin = getEnvAdminConfig();
        if (!envAdmin) {
          res.status(400).json({ error: 'Environment admin account is not configured.' });
          return;
        }
        if (req.localUser!.role !== 'admin') {
          res.status(403).json({
            error: 'Only administrators can issue API keys linked to the environment admin.',
          });
          return;
        }
        ownerUserId = 'env_admin';
        ownerUsername = envAdmin.username;
      } else {
        const targetUser = getLocalUserById(requestedUserId);
        if (!targetUser) {
          res.status(404).json({ error: 'Selected user account not found.' });
          return;
        }
        if (targetUser.status !== 'active') {
          res.status(400).json({
            error: 'Cannot issue an API key for a disabled user account.',
          });
          return;
        }
        ownerUserId = targetUser.id;
        ownerUsername = targetUser.username;
      }

      const allowHttpLocalhost = req.body?.allowHttpLocalhost === true;
      const { origins: allowedOrigins, invalid: invalidOrigins } =
        sanitizeAllowedOriginsInput(req.body?.allowedOrigins);
      if (invalidOrigins.length > 0) {
        res.status(400).json({
          error: `Invalid allowed origin format: ${invalidOrigins[0]}. Use full origins like http://localhost:5173 or http://localhost:*.`,
        });
        return;
      }

      const { plaintextToken, tokenPrefix, tokenHash } = generateApiToken();
      const storedToken: StoredApiToken = {
        id: `tok_${crypto.randomBytes(8).toString('hex')}`,
        name: rawName,
        tokenPrefix,
        tokenHash,
        userId: ownerUserId,
        username: ownerUsername,
        createdByUserId: req.localUser!.id,
        createdByUsername: req.localUser!.username,
        allowHttpLocalhost,
        allowedOrigins,
        createdAt: new Date().toISOString(),
      };

      insertApiToken(storedToken);
      res.status(201).json({
        token: toPublicApiToken(storedToken),
        plaintextToken,
      });
    }
  );

  app.patch(
    '/api/auth/tokens/:tokenId',
    requireLocalAuth,
    requireUsersManageAuth,
    (req: AuthedRequest, res: Response) => {
      const tokenId = String(req.params.tokenId || '');
      const existing = getApiTokenById(tokenId);
      if (!existing) {
        res.status(404).json({ error: 'API key not found.' });
        return;
      }

      const nextAllowHttp =
        typeof req.body?.allowHttpLocalhost === 'boolean'
          ? req.body.allowHttpLocalhost
          : existing.allowHttpLocalhost;

      let nextOrigins = existing.allowedOrigins;
      if (req.body?.allowedOrigins !== undefined) {
        const { origins, invalid } = sanitizeAllowedOriginsInput(
          req.body.allowedOrigins
        );
        if (invalid.length > 0) {
          res.status(400).json({
            error: `Invalid allowed origin format: ${invalid[0]}. Use full origins like http://localhost:5173 or http://localhost:*.`,
          });
          return;
        }
        nextOrigins = origins;
      }

      updateApiTokenPolicyRecord(tokenId, nextAllowHttp, nextOrigins);
      const updated = getApiTokenById(tokenId)!;
      res.json({ token: toPublicApiToken(updated) });
    }
  );

  app.patch(
    '/api/auth/tokens/:tokenId/revoke',
    requireLocalAuth,
    requireUsersManageAuth,
    (req: AuthedRequest, res: Response) => {
      const tokenId = String(req.params.tokenId || '');
      const existing = getApiTokenById(tokenId);
      if (!existing) {
        res.status(404).json({ error: 'API key not found.' });
        return;
      }
      const revokedAt = existing.revokedAt || new Date().toISOString();
      revokeApiTokenRecord(tokenId, revokedAt);
      const updated = getApiTokenById(tokenId)!;
      res.json({ token: toPublicApiToken(updated) });
    }
  );

  app.delete(
    '/api/auth/tokens/:tokenId',
    requireLocalAuth,
    requireUsersManageAuth,
    (req: AuthedRequest, res: Response) => {
      const tokenId = String(req.params.tokenId || '');
      const deleted = deleteApiTokenRecord(tokenId);
      if (!deleted) {
        res.status(404).json({ error: 'API key not found.' });
        return;
      }
      res.json({ ok: true });
    }
  );

  // Open API v1 CORS Preflight
  app.options('/api/v1/work-logs', (req: Request, res: Response) => {
    const origin =
      typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (!origin) {
      res.status(204).end();
      return;
    }

    const allowed =
      isSameOriginAsRequest(req, origin) ||
      listActiveApiTokenPolicies().some((policy) =>
        isOriginAllowedForPolicy(origin, policy)
      );

    if (!allowed) {
      res.status(403).json({
        error:
          'Origin not allowed. Enable "Allow HTTP / Localhost Requests" or add this origin on an active API key.',
      });
      return;
    }

    applyApiCorsHeaders(req, res, origin);
    res.status(204).end();
  });

  // Open API v1: Work Logs Export (Authenticated via API Key)
  app.get(
    '/api/v1/work-logs',
    requireApiTokenAuth,
    (req: AuthedRequest, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');

      const rawFrom =
        req.query.from_date ?? req.query.from ?? req.query.fromDate;
      const rawTo =
        req.query.to_date ?? req.query.to ?? req.query.toDate;
      const rawTrack = req.query.work_track ?? req.query.workTrack;

      const todayISO = getTodayLocalISODate();
      const fromStr = typeof rawFrom === 'string' ? rawFrom.trim() : '';
      const toStr = typeof rawTo === 'string' ? rawTo.trim() : '';

      if (fromStr && !isStrictCalendarISODate(fromStr)) {
        res.status(400).json({
          error: 'Invalid from_date. Expected valid YYYY-MM-DD calendar date.',
        });
        return;
      }
      if (toStr && !isStrictCalendarISODate(toStr)) {
        res.status(400).json({
          error: 'Invalid to_date. Expected valid YYYY-MM-DD calendar date.',
        });
        return;
      }

      let fromDate = fromStr;
      let toDate = toStr;

      if (!fromDate && !toDate) {
        fromDate = todayISO;
        toDate = todayISO;
      } else if (fromDate && !toDate) {
        toDate = fromDate <= todayISO ? todayISO : fromDate;
      } else if (!fromDate && toDate) {
        fromDate = toDate;
      }

      if (fromDate > toDate) {
        res.status(400).json({
          error: 'from_date must be less than or equal to to_date.',
        });
        return;
      }

      const workspace = readWorkspaceFromDb();
      const workTrack = parseOpenApiWorkTrack(rawTrack, workspace.projectCategories);
      if (!workTrack) {
        const categoryIds = workspace.projectCategories.map((c) => c.id).join(', ');
        res.status(400).json({
          error: `Invalid work_track. Allowed values: fulltime_maintenance (default), all, maintenance, or project category (${categoryIds}).`,
        });
        return;
      }

      const projectMap = new Map(workspace.projects.map((p) => [p.id, p]));
      const maintenanceMap = new Map(
        workspace.maintenanceProjects.map((m) => [m.id, m])
      );
      const categoryMap = new Map(
        workspace.projectCategories.map((c) => [c.id, c])
      );

      const filteredLogs = workspace.workLogs
        .filter((log) => {
          if (log.date < fromDate || log.date > toDate) {
            return false;
          }

          if (log.projectId) {
            const proj = projectMap.get(log.projectId);
            if (workTrack === 'all') return true;
            if (workTrack === 'maintenance') return false;
            if (workTrack === 'fulltime_maintenance') {
              return proj?.track === 'fulltime';
            }
            return proj?.track === workTrack;
          }

          if (log.maintenanceProjectId) {
            return (
              workTrack === 'all' ||
              workTrack === 'maintenance' ||
              workTrack === 'fulltime_maintenance'
            );
          }

          // Standalone custom entry (no project or maintenance project)
          return workTrack === 'all';
        })
        .sort((a, b) => {
          const byDate = b.date.localeCompare(a.date);
          if (byDate !== 0) return byDate;
          const byTime = (b.startTime ?? '').localeCompare(a.startTime ?? '');
          if (byTime !== 0) return byTime;
          return b.createdAt.localeCompare(a.createdAt);
        });

      const totalMinutes = filteredLogs.reduce(
        (sum, log) => sum + log.durationMinutes,
        0
      );
      const doneEntries = filteredLogs.filter((l) => l.status === 'done').length;
      const doingEntries = filteredLogs.length - doneEntries;

      const data = filteredLogs.map((log) => {
        const project = log.projectId ? projectMap.get(log.projectId) : undefined;
        const maintenance = log.maintenanceProjectId
          ? maintenanceMap.get(log.maintenanceProjectId)
          : undefined;

        const resolvedEndTime =
          log.endTime || calculateEndTimeHHMM(log.startTime, log.durationMinutes);

        let entryTrack: string = 'custom';
        let projectType: 'project' | 'maintenance' | 'custom' = 'custom';
        if (project) {
          entryTrack = project.track;
          projectType = 'project';
        } else if (maintenance) {
          entryTrack = 'maintenance';
          projectType = 'maintenance';
        }

        return {
          id: log.id,
          date: log.date,
          start_time: log.startTime ?? null,
          end_time: resolvedEndTime ?? null,
          duration_minutes: log.durationMinutes,
          duration_hours: Number((log.durationMinutes / 60).toFixed(2)),
          title: log.title,
          status: log.status,
          notes: log.notes,
          work_track: entryTrack,
          project_type: projectType,
          project_id: project?.id ?? null,
          project_code: project?.code ?? maintenance?.code ?? null,
          project_name: project?.name ?? maintenance?.name ?? null,
          client_or_dept: project?.clientOrDept ?? maintenance?.clientOrSite ?? null,
          maintenance_project_id: maintenance?.id ?? null,
          created_at: log.createdAt,
        };
      });

      const resolvedTrackLabel =
        WORK_TRACK_LABELS[workTrack] ?? categoryMap.get(workTrack)?.name ?? workTrack;

      res.json({
        filters: {
          from_date: fromDate,
          to_date: toDate,
          work_track: workTrack,
          work_track_label: resolvedTrackLabel,
        },
        summary: {
          total_entries: filteredLogs.length,
          done_entries: doneEntries,
          doing_entries: doingEntries,
          total_duration_minutes: totalMinutes,
          total_duration_hours: Number((totalMinutes / 60).toFixed(2)),
        },
        data,
      });
    }
  );

  // Calendar Subscription Feed Management
  app.get(
    '/api/calendar/feeds',
    requireLocalAuth,
    requireCalendarPublishAuth,
    (req: AuthedRequest, res: Response) => {
      const feeds =
        req.localUser!.role === 'admin'
          ? listCalendarFeeds()
          : listCalendarFeeds(req.localUser!.id);
      res.json({ feeds });
    }
  );

  app.post(
    '/api/calendar/feeds',
    requireLocalAuth,
    requireCalendarPublishAuth,
    (req: AuthedRequest, res: Response) => {
      const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      if (rawName.length < 2 || rawName.length > 80) {
        res.status(400).json({
          error: 'Calendar feed name must be between 2 and 80 characters.',
        });
        return;
      }

      const trackFilter = parseCalendarFeedTrackFilter(req.body?.trackFilter);
      if (!trackFilter) {
        res.status(400).json({ error: 'Invalid track filter for calendar feed.' });
        return;
      }

      const rawProjectId =
        typeof req.body?.projectId === 'string' && req.body.projectId.trim()
          ? req.body.projectId.trim().slice(0, 120)
          : 'all';

      const includePlanned = req.body?.includePlanned !== false;
      const includeDeadlines = req.body?.includeDeadlines !== false;
      const includeVisits = req.body?.includeVisits !== false;
      const includeMeetings = req.body?.includeMeetings !== false;
      const includeCompleted = req.body?.includeCompleted !== false;
      const allowHttpLocalhost = req.body?.allowHttpLocalhost === true;

      if (!includePlanned && !includeDeadlines && !includeVisits && !includeMeetings) {
        res.status(400).json({
          error: 'Select at least one calendar item type to publish.',
        });
        return;
      }

      const { plaintextToken, tokenPrefix, tokenHash } = generateCalendarFeedToken();
      const storedFeed: StoredCalendarFeed = {
        id: `cal_${crypto.randomBytes(8).toString('hex')}`,
        name: rawName,
        tokenPrefix,
        tokenHash,
        userId: req.localUser!.id,
        username: req.localUser!.username,
        createdByUserId: req.localUser!.id,
        createdByUsername: req.localUser!.username,
        trackFilter,
        projectId: rawProjectId,
        includePlanned,
        includeDeadlines,
        includeVisits,
        includeMeetings,
        includeCompleted,
        allowHttpLocalhost,
        createdAt: new Date().toISOString(),
      };

      insertCalendarFeed(storedFeed);
      res.status(201).json({
        feed: toPublicCalendarFeed(storedFeed),
        feedToken: plaintextToken,
        subscribePath: `/api/v1/calendar/subscribe/${plaintextToken}.ics`,
      });
    }
  );

  app.patch(
    '/api/calendar/feeds/:feedId',
    requireLocalAuth,
    requireCalendarPublishAuth,
    (req: AuthedRequest, res: Response) => {
      const feedId = String(req.params.feedId || '');
      const existing = getCalendarFeedById(feedId);
      if (!existing) {
        res.status(404).json({ error: 'Calendar feed not found.' });
        return;
      }
      if (!canManageCalendarFeed(req.localUser!, existing)) {
        res.status(403).json({ error: 'Not authorized to modify this calendar feed.' });
        return;
      }

      const nextName =
        typeof req.body?.name === 'string' && req.body.name.trim()
          ? req.body.name.trim()
          : existing.name;
      if (nextName.length < 2 || nextName.length > 80) {
        res.status(400).json({
          error: 'Calendar feed name must be between 2 and 80 characters.',
        });
        return;
      }

      const nextTrack =
        req.body?.trackFilter !== undefined
          ? parseCalendarFeedTrackFilter(req.body.trackFilter)
          : existing.trackFilter;
      if (!nextTrack) {
        res.status(400).json({ error: 'Invalid track filter for calendar feed.' });
        return;
      }

      const nextProjectId =
        typeof req.body?.projectId === 'string' && req.body.projectId.trim()
          ? req.body.projectId.trim().slice(0, 120)
          : existing.projectId;

      const includePlanned =
        typeof req.body?.includePlanned === 'boolean'
          ? req.body.includePlanned
          : existing.includePlanned;
      const includeDeadlines =
        typeof req.body?.includeDeadlines === 'boolean'
          ? req.body.includeDeadlines
          : existing.includeDeadlines;
      const includeVisits =
        typeof req.body?.includeVisits === 'boolean'
          ? req.body.includeVisits
          : existing.includeVisits;
      const includeMeetings =
        typeof req.body?.includeMeetings === 'boolean'
          ? req.body.includeMeetings
          : existing.includeMeetings;
      const includeCompleted =
        typeof req.body?.includeCompleted === 'boolean'
          ? req.body.includeCompleted
          : existing.includeCompleted;
      const allowHttpLocalhost =
        typeof req.body?.allowHttpLocalhost === 'boolean'
          ? req.body.allowHttpLocalhost
          : existing.allowHttpLocalhost;

      if (!includePlanned && !includeDeadlines && !includeVisits && !includeMeetings) {
        res.status(400).json({
          error: 'Select at least one calendar item type to publish.',
        });
        return;
      }

      updateCalendarFeedRecord(feedId, {
        name: nextName,
        trackFilter: nextTrack,
        projectId: nextProjectId,
        includePlanned,
        includeDeadlines,
        includeVisits,
        includeMeetings,
        includeCompleted,
        allowHttpLocalhost,
      });
      const updated = getCalendarFeedById(feedId)!;
      res.json({ feed: toPublicCalendarFeed(updated) });
    }
  );

  app.post(
    '/api/calendar/feeds/:feedId/regenerate',
    requireLocalAuth,
    requireCalendarPublishAuth,
    (req: AuthedRequest, res: Response) => {
      const feedId = String(req.params.feedId || '');
      const existing = getCalendarFeedById(feedId);
      if (!existing) {
        res.status(404).json({ error: 'Calendar feed not found.' });
        return;
      }
      if (!canManageCalendarFeed(req.localUser!, existing)) {
        res.status(403).json({ error: 'Not authorized to regenerate this calendar feed.' });
        return;
      }

      const { plaintextToken, tokenPrefix, tokenHash } = generateCalendarFeedToken();
      rotateCalendarFeedToken(feedId, tokenPrefix, tokenHash);
      const updated = getCalendarFeedById(feedId)!;
      res.json({
        feed: toPublicCalendarFeed(updated),
        feedToken: plaintextToken,
        subscribePath: `/api/v1/calendar/subscribe/${plaintextToken}.ics`,
      });
    }
  );

  app.patch(
    '/api/calendar/feeds/:feedId/revoke',
    requireLocalAuth,
    requireCalendarPublishAuth,
    (req: AuthedRequest, res: Response) => {
      const feedId = String(req.params.feedId || '');
      const existing = getCalendarFeedById(feedId);
      if (!existing) {
        res.status(404).json({ error: 'Calendar feed not found.' });
        return;
      }
      if (!canManageCalendarFeed(req.localUser!, existing)) {
        res.status(403).json({ error: 'Not authorized to revoke this calendar feed.' });
        return;
      }

      const revokedAt = existing.revokedAt || new Date().toISOString();
      revokeCalendarFeedRecord(feedId, revokedAt);
      const updated = getCalendarFeedById(feedId)!;
      res.json({ feed: toPublicCalendarFeed(updated) });
    }
  );

  app.delete(
    '/api/calendar/feeds/:feedId',
    requireLocalAuth,
    requireCalendarPublishAuth,
    (req: AuthedRequest, res: Response) => {
      const feedId = String(req.params.feedId || '');
      const existing = getCalendarFeedById(feedId);
      if (!existing) {
        res.status(404).json({ error: 'Calendar feed not found.' });
        return;
      }
      if (!canManageCalendarFeed(req.localUser!, existing)) {
        res.status(403).json({ error: 'Not authorized to delete this calendar feed.' });
        return;
      }

      deleteCalendarFeedRecord(feedId);
      res.json({ ok: true });
    }
  );

  // Public iCalendar Subscription Feed Endpoint (CORS preflight + ICS feed)
  app.options('/api/v1/calendar/subscribe/:feedToken', (req: Request, res: Response) => {
    const origin =
      typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (!origin) {
      res.status(204).end();
      return;
    }

    const sameOrigin = isSameOriginAsRequest(req, origin);
    const allowLoopback =
      isLoopbackHttpOrigin(origin) &&
      listActiveCalendarFeedHttpFlags().some(Boolean);

    if (!sameOrigin && !allowLoopback) {
      res.status(403).json({
        error:
          'Origin not allowed. Enable "Allow HTTP & Localhost Requests" on this published calendar feed.',
      });
      return;
    }

    applyApiCorsHeaders(req, res, origin);
    res.status(204).end();
  });

  app.get('/api/v1/calendar/subscribe/:feedToken', (req: Request, res: Response) => {
    const rawParam = String(req.params.feedToken || '').trim();
    const rawToken = rawParam.endsWith('.ics')
      ? rawParam.slice(0, -4)
      : rawParam;

    if (!rawToken || rawToken.length > 160 || !/^flc_cal_[a-f0-9]{48}$/.test(rawToken)) {
      res.status(401).type('text/plain').send('Invalid or malformed calendar subscription token.');
      return;
    }

    const feed = findActiveCalendarFeedByHash(hashApiToken(rawToken));
    if (!feed) {
      res.status(401).type('text/plain').send('Calendar subscription not found or revoked.');
      return;
    }

    if (feed.userId === 'env_admin') {
      if (!getEnvAdminConfig()) {
        res.status(403).type('text/plain').send('Calendar owner account is unavailable.');
        return;
      }
    } else {
      const owner = getLocalUserById(feed.userId);
      if (
        !owner ||
        owner.status !== 'active' ||
        (owner.role !== 'admin' && !owner.allowedSections.includes('calendar'))
      ) {
        res.status(403).type('text/plain').send('Calendar owner account is disabled or unauthorized.');
        return;
      }
    }

    const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    const hasOrigin = Boolean(origin);
    const sameOrigin = hasOrigin && isSameOriginAsRequest(req, origin);
    const loopbackPermitted =
      hasOrigin && feed.allowHttpLocalhost && isLoopbackHttpOrigin(origin);

    if (hasOrigin && !sameOrigin && !loopbackPermitted) {
      res
        .status(403)
        .type('text/plain')
        .send('Origin not permitted for this calendar subscription.');
      return;
    }

    if (!isHttpsTransport(req) && !feed.allowHttpLocalhost) {
      res
        .status(403)
        .type('text/plain')
        .send(
          'Plain HTTP access is disabled for this calendar subscription. Use HTTPS or enable "Allow HTTP & Localhost Requests" in Publish Calendar.'
        );
      return;
    }

    if (hasOrigin && (sameOrigin || loopbackPermitted)) {
      applyApiCorsHeaders(req, res, origin);
    }

    touchCalendarFeedLastAccessed(feed.id, new Date().toISOString());
    const workspace = readWorkspaceFromDb();
    const icsBody = buildCalendarFeedIcs(feed, workspace);

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="freelancy-calendar.ics"');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.status(200).send(icsBody);
  });

  // SQLite Workspace Persistence API
  app.get('/api/workspace', requireLocalAuth, (_req: AuthedRequest, res: Response) => {
    const initialized = isWorkspaceInitialized();
    const workspace = initialized ? readWorkspaceFromDb() : null;
    res.json({ initialized, workspace });
  });

  app.put('/api/workspace', requireLocalAuth, (req: AuthedRequest, res: Response) => {
    if (req.localUser!.role === 'viewer') {
      res.status(403).json({ error: 'Read-only accounts cannot modify workspace data.' });
      return;
    }
    try {
      const saved = writeWorkspaceToDb(req.body);
      void evaluateAndDispatchBackgroundReminders();
      res.json({ ok: true, workspace: saved });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to save workspace to database.';
      res.status(500).json({ error: message });
    }
  });

  // Web Push Notification Subscription API (for background reminders)
  app.get('/api/push/status', requireLocalAuth, (req: AuthedRequest, res: Response) => {
    const keys = ensureVapidConfigured();
    const subs = listPushSubscriptionsForUser(req.localUser!.id);
    res.json({
      configured: true,
      vapidPublicKey: keys.publicKey,
      subscriptionCount: subs.length,
      subscriptions: subs.map((s) => {
        let endpointHost = 'push-service';
        try {
          endpointHost = new URL(s.endpoint).hostname;
        } catch {
          endpointHost = 'push-service';
        }
        return {
          id: s.id,
          endpointHost,
          userAgent: s.userAgent,
          timezoneOffsetMinutes: s.timezoneOffsetMinutes,
          createdAt: s.createdAt,
          lastUsedAt: s.lastUsedAt,
        };
      }),
    });
  });

  app.post('/api/push/subscribe', requireLocalAuth, (req: AuthedRequest, res: Response) => {
    const subscription = req.body?.subscription as Record<string, unknown> | undefined;
    if (!subscription || typeof subscription !== 'object') {
      res.status(400).json({ error: 'Valid push subscription payload is required.' });
      return;
    }

    const endpoint = validatePushEndpointUrl(subscription.endpoint);
    if (!endpoint) {
      res.status(400).json({ error: 'Invalid or unsupported push endpoint URL.' });
      return;
    }

    const keys = subscription.keys as Record<string, unknown> | undefined;
    const p256dh = validatePushKeyString(keys?.p256dh);
    const auth = validatePushKeyString(keys?.auth);
    if (!p256dh || !auth) {
      res.status(400).json({ error: 'Valid push encryption keys (p256dh and auth) are required.' });
      return;
    }

    const rawTz = Number(req.body?.timezoneOffsetMinutes);
    const timezoneOffsetMinutes = Number.isFinite(rawTz)
      ? Math.max(-840, Math.min(840, Math.round(rawTz)))
      : 0;
    const userAgent =
      typeof req.headers['user-agent'] === 'string'
        ? req.headers['user-agent'].slice(0, 240)
        : '';

    const saved = upsertPushSubscription({
      id: `push_${crypto.randomBytes(8).toString('hex')}`,
      userId: req.localUser!.id,
      endpoint,
      p256dh,
      auth,
      userAgent,
      timezoneOffsetMinutes,
      createdAt: new Date().toISOString(),
    });

    res.status(201).json({ ok: true, subscriptionId: saved.id });
  });

  app.post('/api/push/unsubscribe', requireLocalAuth, (req: AuthedRequest, res: Response) => {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
    if (!endpoint) {
      res.status(400).json({ error: 'Push endpoint is required to unsubscribe.' });
      return;
    }
    const removed = deletePushSubscriptionByEndpoint(req.localUser!.id, endpoint);
    res.json({ ok: true, removed });
  });

  app.post('/api/push/test', requireLocalAuth, async (req: AuthedRequest, res: Response) => {
    const subs = listPushSubscriptionsForUser(req.localUser!.id);
    if (subs.length === 0) {
      res.status(400).json({
        error: 'No active push subscription found on this account. Enable background notifications first.',
      });
      return;
    }

    const result = await sendPushNotificationToSubscriptions(subs, {
      title: 'Freelancy Background Alerts Active',
      body: 'Task reminders and alerts will appear here even when the web app is closed.',
      tag: `freelancy-test-${Date.now()}`,
      url: '/?section=daily_tasks',
      section: 'daily_tasks',
    });

    if (result.sent === 0) {
      res.status(502).json({
        error: 'Push service rejected delivery. Try disabling and re-enabling background notifications on this device.',
      });
      return;
    }

    res.json({ ok: true, sent: result.sent, failed: result.failed });
  });

  app.get('/api/outlook/config', (_req, res) => {
    const { configured, redirectUri } = getOutlookConfig();
    res.json({ configured, redirectUri });
  });

  app.get('/api/outlook/auth/url', requireLocalAuth, (req: AuthedRequest, res: Response) => {
    if (
      req.localUser!.role !== 'admin' &&
      !req.localUser!.allowedSections.includes('settings')
    ) {
      res.status(403).json({ error: 'Not authorized to manage calendar integrations.' });
      return;
    }
    pruneExpiredAuthState();
    const { clientId, tenantId, redirectUri, configured } = getOutlookConfig();
    if (!configured) {
      res.status(503).json({
        configured: false,
        redirectUri,
        error:
          'Outlook integration requires OUTLOOK_CLIENT_ID and OUTLOOK_CLIENT_SECRET in AI Studio Secrets.',
      });
      return;
    }

    const state = crypto.randomBytes(24).toString('hex');
    oauthStates.set(state, { expiresAt: Date.now() + 10 * 60 * 1000 });

    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      response_mode: 'query',
      scope: OUTLOOK_SCOPES,
      state,
      prompt: 'select_account',
    });

    const url = `https://login.microsoftonline.com/${encodeURIComponent(
      tenantId
    )}/oauth2/v2.0/authorize?${params.toString()}`;
    res.json({ url, redirectUri });
  });

  const handleOutlookCallback = async (req: Request, res: Response) => {
    pruneExpiredAuthState();
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthError =
      typeof req.query.error_description === 'string'
        ? req.query.error_description
        : typeof req.query.error === 'string'
          ? req.query.error
          : '';

    const sendPopupResult = (payload: Record<string, unknown>, statusCode = 200) => {
      const serialized = JSON.stringify(payload).replace(/</g, '\\u003c');
      res.status(statusCode).type('html').send(`<!doctype html>
<html>
  <body>
    <script>
      if (window.opener) {
        window.opener.postMessage(${serialized}, window.location.origin);
        window.close();
      } else {
        window.location.href = '/';
      }
    </script>
    <p>Completing Outlook sign-in. This window will close automatically.</p>
  </body>
</html>`);
    };

    if (oauthError) {
      sendPopupResult({ type: 'OUTLOOK_AUTH_ERROR', error: oauthError }, 400);
      return;
    }

    const storedState = state ? oauthStates.get(state) : undefined;
    if (!storedState || storedState.expiresAt < Date.now()) {
      if (state) oauthStates.delete(state);
      sendPopupResult(
        {
          type: 'OUTLOOK_AUTH_ERROR',
          error: 'Invalid or expired Outlook login state. Please try again.',
        },
        400
      );
      return;
    }
    oauthStates.delete(state);

    if (!code) {
      sendPopupResult(
        { type: 'OUTLOOK_AUTH_ERROR', error: 'Missing authorization code from Microsoft.' },
        400
      );
      return;
    }

    const { clientId, clientSecret, tenantId, redirectUri, configured } =
      getOutlookConfig();
    if (!configured) {
      sendPopupResult(
        {
          type: 'OUTLOOK_AUTH_ERROR',
          error: 'Outlook OAuth secrets are not configured on the server.',
        },
        503
      );
      return;
    }

    try {
      const tokenBody = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        scope: OUTLOOK_SCOPES,
      });

      const tokenRes = await fetch(
        `https://login.microsoftonline.com/${encodeURIComponent(
          tenantId
        )}/oauth2/v2.0/token`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: tokenBody.toString(),
        }
      );

      const tokenData = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        error_description?: string;
      };

      if (!tokenRes.ok || !tokenData.access_token) {
        sendPopupResult(
          {
            type: 'OUTLOOK_AUTH_ERROR',
            error:
              tokenData.error_description ||
              'Failed to exchange Microsoft authorization code.',
          },
          400
        );
        return;
      }

      const profileRes = await fetch(
        'https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName',
        {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        }
      );
      const profileData = (await profileRes.json().catch(() => ({}))) as {
        displayName?: string;
        mail?: string;
        userPrincipalName?: string;
      };

      const email =
        profileData.mail || profileData.userPrincipalName || 'Outlook Account';
      const displayName = profileData.displayName || email;

      const sessionToken = crypto.randomBytes(32).toString('hex');
      const user = { displayName, email };

      outlookSessions.set(sessionToken, {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresAt: Date.now() + (Number(tokenData.expires_in) || 3600) * 1000,
        createdAt: Date.now(),
        user,
      });

      sendPopupResult({
        type: 'OUTLOOK_AUTH_SUCCESS',
        sessionToken,
        user,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unexpected Outlook OAuth error.';
      sendPopupResult({ type: 'OUTLOOK_AUTH_ERROR', error: msg }, 500);
    }
  };

  app.get(['/auth/outlook/callback', '/auth/outlook/callback/'], handleOutlookCallback);

  app.post('/api/outlook/logout', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      outlookSessions.delete(token);
    }
    res.json({ ok: true });
  });

  app.get(
    '/api/outlook/events',
    requireLocalAuth,
    requireOutlookSession,
    async (req: AuthedRequest, res: Response) => {
      const start = typeof req.query.start === 'string' ? req.query.start : '';
      const end = typeof req.query.end === 'string' ? req.query.end : '';
      if (!isValidISODate(start) || !isValidISODate(end)) {
        res.status(400).json({ error: 'Valid start and end YYYY-MM-DD dates are required.' });
        return;
      }

      const params = new URLSearchParams({
        startDateTime: `${start}T00:00:00Z`,
        endDateTime: `${end}T23:59:59Z`,
        $top: '250',
        $orderby: 'start/dateTime',
        $select: 'id,subject,start,end,isAllDay,webLink,location',
      });

      const graphRes = await fetch(
        `https://graph.microsoft.com/v1.0/me/calendarView?${params.toString()}`,
        {
          headers: {
            Authorization: `Bearer ${req.outlookSession!.accessToken}`,
          },
        }
      );

      if (graphRes.status === 401) {
        if (req.outlookSessionToken) outlookSessions.delete(req.outlookSessionToken);
        res.status(401).json({ error: 'OUTLOOK_AUTH_EXPIRED' });
        return;
      }

      const data = (await graphRes.json().catch(() => ({}))) as {
        value?: unknown[];
        error?: { message?: string };
      };
      if (!graphRes.ok) {
        res
          .status(graphRes.status)
          .json({ error: data.error?.message || 'Failed to fetch Outlook calendar events.' });
        return;
      }

      res.json({ events: data.value ?? [] });
    }
  );

  app.post(
    '/api/outlook/events',
    requireLocalAuth,
    requireOutlookSession,
    async (req: AuthedRequest, res: Response) => {
      if (req.localUser!.role === 'viewer') {
        res.status(403).json({ error: 'Read-only accounts cannot modify Outlook calendar events.' });
        return;
      }
      const body = req.body as Record<string, unknown>;
      if (!body || typeof body.subject !== 'string' || !body.subject.trim()) {
        res.status(400).json({ error: 'Event subject is required.' });
        return;
      }

      const graphRes = await fetch('https://graph.microsoft.com/v1.0/me/events', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${req.outlookSession!.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (graphRes.status === 401) {
        if (req.outlookSessionToken) outlookSessions.delete(req.outlookSessionToken);
        res.status(401).json({ error: 'OUTLOOK_AUTH_EXPIRED' });
        return;
      }

      const data = (await graphRes.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!graphRes.ok) {
        res
          .status(graphRes.status)
          .json({ error: data.error?.message || 'Failed to create Outlook event.' });
        return;
      }

      res.status(201).json({ event: data });
    }
  );

  app.patch(
    '/api/outlook/events/:eventId',
    requireLocalAuth,
    requireOutlookSession,
    async (req: AuthedRequest, res: Response) => {
      if (req.localUser!.role === 'viewer') {
        res.status(403).json({ error: 'Read-only accounts cannot modify Outlook calendar events.' });
        return;
      }
      const eventId = String(req.params.eventId || '');
      if (!isValidEventId(eventId)) {
        res.status(400).json({ error: 'Invalid Outlook event ID.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      if (!body || typeof body.subject !== 'string' || !body.subject.trim()) {
        res.status(400).json({ error: 'Event subject is required.' });
        return;
      }

      const graphRes = await fetch(
        `https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(eventId)}`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${req.outlookSession!.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        }
      );

      if (graphRes.status === 401) {
        if (req.outlookSessionToken) outlookSessions.delete(req.outlookSessionToken);
        res.status(401).json({ error: 'OUTLOOK_AUTH_EXPIRED' });
        return;
      }

      const data = (await graphRes.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!graphRes.ok) {
        res
          .status(graphRes.status)
          .json({ error: data.error?.message || 'Failed to update Outlook event.' });
        return;
      }

      res.json({ event: data });
    }
  );

  app.delete(
    '/api/outlook/events/:eventId',
    requireLocalAuth,
    requireOutlookSession,
    async (req: AuthedRequest, res: Response) => {
      if (req.localUser!.role === 'viewer') {
        res.status(403).json({ error: 'Read-only accounts cannot delete Outlook calendar events.' });
        return;
      }
      const eventId = String(req.params.eventId || '');
      if (!isValidEventId(eventId)) {
        res.status(400).json({ error: 'Invalid Outlook event ID.' });
        return;
      }

      const graphRes = await fetch(
        `https://graph.microsoft.com/v1.0/me/events/${encodeURIComponent(eventId)}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${req.outlookSession!.accessToken}`,
          },
        }
      );

      if (graphRes.status === 401) {
        if (req.outlookSessionToken) outlookSessions.delete(req.outlookSessionToken);
        res.status(401).json({ error: 'OUTLOOK_AUTH_EXPIRED' });
        return;
      }

      if (graphRes.status === 204 || graphRes.ok) {
        res.json({ ok: true });
        return;
      }

      const data = (await graphRes.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      res
        .status(graphRes.status)
        .json({ error: data.error?.message || 'Failed to delete Outlook event.' });
    }
  );

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/auth/')) {
        next();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App build not found.');
      }
    });
  }

  const stopReminderScheduler = startBackgroundReminderScheduler();

  const server = httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Freelancy server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down Freelancy server...`);
    stopReminderScheduler();
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => {
      process.exit(0);
    }, 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

void startServer();
