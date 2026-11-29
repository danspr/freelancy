import {
  AuthStatusResponse,
  LocalUser,
  LocalUserRole,
  LocalUserStatus,
  WorkspaceSection,
} from '../types';

// Local app auth token is kept strictly in JS memory (never localStorage or sessionStorage)
let cachedLocalToken: string | null = null;
let cachedLocalUser: LocalUser | null = null;

export function getLocalSessionToken(): string | null {
  return cachedLocalToken;
}

export function getCachedLocalUser(): LocalUser | null {
  return cachedLocalUser;
}

export function setLocalSession(token: string | null, user: LocalUser | null): void {
  cachedLocalToken = token;
  cachedLocalUser = user;
}

async function localAuthFetch<T>(
  path: string,
  options: RequestInit = {},
  requireToken = true
): Promise<T> {
  const token = cachedLocalToken;
  if (requireToken && !token) {
    throw new Error('LOCAL_AUTH_EXPIRED');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  if (res.status === 401 && requireToken) {
    cachedLocalToken = null;
    cachedLocalUser = null;
    throw new Error('LOCAL_AUTH_EXPIRED');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchLocalAuthStatus(): Promise<AuthStatusResponse> {
  return localAuthFetch<AuthStatusResponse>('/api/auth/status', {}, false);
}

export async function setupFirstAdmin(payload: {
  username: string;
  displayName: string;
  password: string;
}): Promise<{ sessionToken: string; user: LocalUser }> {
  const data = await localAuthFetch<{ sessionToken: string; user: LocalUser }>(
    '/api/auth/setup',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    false
  );
  setLocalSession(data.sessionToken, data.user);
  return data;
}

export async function loginLocalUser(payload: {
  username: string;
  password: string;
}): Promise<{ sessionToken: string; user: LocalUser }> {
  const data = await localAuthFetch<{ sessionToken: string; user: LocalUser }>(
    '/api/auth/login',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    false
  );
  setLocalSession(data.sessionToken, data.user);
  return data;
}

export async function logoutLocalUser(): Promise<void> {
  const token = cachedLocalToken;
  setLocalSession(null, null);
  if (token) {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => undefined);
  }
}

export async function changeOwnPassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  await localAuthFetch<{ ok: boolean }>('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function listLocalUsers(): Promise<{
  users: LocalUser[];
  envAdminConfigured: boolean;
  envAdminUsername?: string;
}> {
  return localAuthFetch<{
    users: LocalUser[];
    envAdminConfigured: boolean;
    envAdminUsername?: string;
  }>('/api/auth/users');
}

export async function createLocalUser(payload: {
  username: string;
  displayName: string;
  password: string;
  role: LocalUserRole;
  allowedSections: WorkspaceSection[];
}): Promise<LocalUser> {
  const data = await localAuthFetch<{ user: LocalUser }>('/api/auth/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function updateLocalUser(
  userId: string,
  payload: {
    displayName?: string;
    role?: LocalUserRole;
    status?: LocalUserStatus;
    allowedSections?: WorkspaceSection[];
    password?: string;
  }
): Promise<LocalUser> {
  const data = await localAuthFetch<{ user: LocalUser }>(
    `/api/auth/users/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  return data.user;
}

export async function deleteLocalUser(userId: string): Promise<void> {
  await localAuthFetch<{ ok: boolean }>(
    `/api/auth/users/${encodeURIComponent(userId)}`,
    {
      method: 'DELETE',
    }
  );
}
