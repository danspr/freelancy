import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const OUTLOOK_SCOPES =
  'openid profile email offline_access User.Read Calendars.ReadWrite';

const DATA_DIR = path.resolve(__dirname, '.data');
const USERS_FILE = path.resolve(DATA_DIR, 'users.json');
const SESSIONS_FILE = path.resolve(DATA_DIR, 'sessions.json');
const SESSION_COOKIE_NAME = 'freelancy_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_TTL_SECONDS = Math.floor(SESSION_TTL_MS / 1000);

type LocalUserRole = 'admin' | 'member' | 'viewer';
type LocalUserStatus = 'active' | 'disabled';
type WorkspaceSection =
  | 'dashboard'
  | 'projects'
  | 'calendar'
  | 'visits'
  | 'budgets'
  | 'logs'
  | 'settings'
  | 'users';

const ALL_WORKSPACE_SECTIONS: WorkspaceSection[] = [
  'dashboard',
  'projects',
  'calendar',
  'visits',
  'budgets',
  'logs',
  'settings',
  'users',
];

const DEFAULT_MEMBER_SECTIONS: WorkspaceSection[] = [
  'dashboard',
  'projects',
  'calendar',
  'visits',
  'budgets',
  'logs',
  'settings',
];

const DEFAULT_VIEWER_SECTIONS: WorkspaceSection[] = [
  'dashboard',
  'projects',
  'calendar',
  'visits',
  'budgets',
  'logs',
];

interface StoredLocalUser {
  id: string;
  username: string;
  displayName: string;
  passwordHash: string;
  role: LocalUserRole;
  status: LocalUserStatus;
  allowedSections: WorkspaceSection[];
  createdAt: string;
  lastLoginAt?: string;
}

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

interface LocalAuthSession {
  userId: string;
  username: string;
  isEnvAdmin: boolean;
  createdAt: number;
  expiresAt: number;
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
}

const oauthStates = new Map<string, { expiresAt: number }>();
const outlookSessions = new Map<string, OutlookSession>();
const localAuthSessions = new Map<string, LocalAuthSession>();

function isValidPersistedSession(val: unknown): val is LocalAuthSession {
  if (!val || typeof val !== 'object') return false;
  const s = val as Record<string, unknown>;
  return (
    typeof s.userId === 'string' &&
    typeof s.username === 'string' &&
    typeof s.isEnvAdmin === 'boolean' &&
    typeof s.createdAt === 'number' &&
    typeof s.expiresAt === 'number'
  );
}

function loadPersistedLocalSessions(): void {
  try {
    if (!SESSIONS_FILE.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(SESSIONS_FILE)) return;
    const raw = fs.readFileSync(SESSIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
    const now = Date.now();
    for (const [token, sess] of Object.entries(parsed)) {
      if (
        typeof token === 'string' &&
        token.length >= 32 &&
        isValidPersistedSession(sess) &&
        sess.expiresAt > now
      ) {
        localAuthSessions.set(token, sess);
      }
    }
  } catch {
    // Ignore corrupted session cache and start cleanly
  }
}

function writeLocalSessions(): void {
  try {
    if (!SESSIONS_FILE.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid session storage path.');
    }
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    const now = Date.now();
    const record: Record<string, LocalAuthSession> = {};
    for (const [token, sess] of localAuthSessions.entries()) {
      if (sess.expiresAt > now) {
        record[token] = sess;
      }
    }
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(record), {
      encoding: 'utf8',
      mode: 0o600,
    });
  } catch (err) {
    console.error('Failed to persist local sessions:', err);
  }
}

loadPersistedLocalSessions();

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

function readLocalUsers(): StoredLocalUser[] {
  try {
    if (!USERS_FILE.startsWith(DATA_DIR + path.sep)) return [];
    if (!fs.existsSync(USERS_FILE)) return [];
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (u): u is StoredLocalUser =>
        Boolean(u) &&
        typeof u.id === 'string' &&
        typeof u.username === 'string' &&
        typeof u.passwordHash === 'string'
    );
  } catch {
    return [];
  }
}

function writeLocalUsers(users: StoredLocalUser[]): void {
  if (!USERS_FILE.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid storage path.');
  }
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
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

function revokeUserSessions(userId: string): void {
  let removed = false;
  for (const [token, sess] of localAuthSessions.entries()) {
    if (sess.userId === userId) {
      localAuthSessions.delete(token);
      removed = true;
    }
  }
  if (removed) {
    writeLocalSessions();
  }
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
  let localRemoved = false;
  for (const [token, session] of localAuthSessions.entries()) {
    if (session.expiresAt < now) {
      localAuthSessions.delete(token);
      localRemoved = true;
    }
  }
  if (localRemoved) {
    writeLocalSessions();
  }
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

  const session = localAuthSessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    if (session) {
      localAuthSessions.delete(token);
      writeLocalSessions();
    }
    res.status(401).json({ error: 'LOCAL_AUTH_EXPIRED' });
    return;
  }

  if (session.isEnvAdmin) {
    const envAdmin = getEnvAdminConfig();
    if (!envAdmin || envAdmin.username !== session.username) {
      localAuthSessions.delete(token);
      writeLocalSessions();
      res.status(401).json({ error: 'LOCAL_AUTH_EXPIRED' });
      return;
    }
    const now = Date.now();
    if (session.expiresAt - now < SESSION_TTL_MS - 30 * 60 * 1000) {
      session.expiresAt = now + SESSION_TTL_MS;
      writeLocalSessions();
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

  const users = readLocalUsers();
  const user = users.find((u) => u.id === session.userId);
  if (!user || user.status !== 'active') {
    localAuthSessions.delete(token);
    writeLocalSessions();
    res.status(401).json({ error: 'Account disabled or unavailable.' });
    return;
  }

  const now = Date.now();
  if (session.expiresAt - now < SESSION_TTL_MS - 30 * 60 * 1000) {
    session.expiresAt = now + SESSION_TTL_MS;
    writeLocalSessions();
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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', requireCsrfSafeMutation);

  // Local authentication & access management API
  app.get('/api/auth/status', (_req, res) => {
    const users = readLocalUsers();
    const envAdmin = getEnvAdminConfig();
    res.json({
      initialized: users.length > 0 || Boolean(envAdmin),
      envAdminConfigured: Boolean(envAdmin),
      envAdminUsername: envAdmin?.username,
    });
  });

  app.post('/api/auth/setup', (req, res) => {
    const existingUsers = readLocalUsers();
    const envAdmin = getEnvAdminConfig();
    if (existingUsers.length > 0 || envAdmin) {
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

    writeLocalUsers([adminUser]);

    const sessionToken = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    localAuthSessions.set(sessionToken, {
      userId: adminUser.id,
      username: adminUser.username,
      isEnvAdmin: false,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    });
    writeLocalSessions();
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
      localAuthSessions.set(sessionToken, {
        userId: 'env_admin',
        username: envAdmin.username,
        isEnvAdmin: true,
        createdAt: now,
        expiresAt: now + SESSION_TTL_MS,
      });
      writeLocalSessions();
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

    const users = readLocalUsers();
    const userIndex = users.findIndex((u) => u.username === username);
    if (userIndex === -1) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const found = users[userIndex];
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
    users[userIndex] = { ...found, lastLoginAt: nowISO };
    writeLocalUsers(users);

    const sessionToken = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    localAuthSessions.set(sessionToken, {
      userId: found.id,
      username: found.username,
      isEnvAdmin: false,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    });
    writeLocalSessions();
    setSessionCookie(req, res, sessionToken);

    res.json({
      sessionToken,
      user: toPublicUser(users[userIndex]),
    });
  });

  app.get('/api/auth/me', requireLocalAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: req.localUser });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractLocalSessionToken(req);
    if (token && localAuthSessions.delete(token)) {
      writeLocalSessions();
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

      const users = readLocalUsers();
      const idx = users.findIndex((u) => u.id === currentUser.id);
      if (idx === -1) {
        res.status(404).json({ error: 'User account not found.' });
        return;
      }
      if (!verifyPassword(currentPassword, users[idx].passwordHash)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      users[idx] = { ...users[idx], passwordHash: hashPassword(newPassword) };
      writeLocalUsers(users);
      res.json({ ok: true });
    }
  );

  app.get(
    '/api/auth/users',
    requireLocalAuth,
    requireUsersManageAuth,
    (_req: AuthedRequest, res: Response) => {
      const users = readLocalUsers().map(toPublicUser);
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

      const users = readLocalUsers();
      if (users.some((u) => u.username === username)) {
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

      writeLocalUsers([newUser, ...users]);
      res.status(201).json({ user: toPublicUser(newUser) });
    }
  );

  app.patch(
    '/api/auth/users/:userId',
    requireLocalAuth,
    requireUsersManageAuth,
    (req: AuthedRequest, res: Response) => {
      const targetId = String(req.params.userId || '');
      const users = readLocalUsers();
      const idx = users.findIndex((u) => u.id === targetId);
      if (idx === -1) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      const target = users[idx];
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

      const activeAdminsAfter = users.filter((u, i) => {
        const r = i === idx ? nextRole : u.role;
        const s = i === idx ? nextStatus : u.status;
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

      users[idx] = {
        ...target,
        displayName: nextDisplayName,
        role: nextRole,
        status: nextStatus,
        allowedSections: nextSections,
        passwordHash: nextPasswordHash,
      };
      writeLocalUsers(users);

      if (nextStatus === 'disabled') {
        revokeUserSessions(target.id);
      }

      res.json({ user: toPublicUser(users[idx]) });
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

      const users = readLocalUsers();
      const target = users.find((u) => u.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      const remaining = users.filter((u) => u.id !== targetId);
      const remainingAdmins = remaining.filter(
        (u) => u.role === 'admin' && u.status === 'active'
      ).length;
      if (remainingAdmins === 0 && !getEnvAdminConfig()) {
        res.status(400).json({
          error: 'Cannot delete the last remaining active administrator.',
        });
        return;
      }

      writeLocalUsers(remaining);
      revokeUserSessions(targetId);
      res.json({ ok: true });
    }
  );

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
        window.opener.postMessage(${serialized}, '*');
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

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Freelancy server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
