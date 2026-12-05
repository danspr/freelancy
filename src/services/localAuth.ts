import {
  ApiTokenSummary,
  AuthStatusResponse,
  CalendarFeedSummary,
  CalendarFeedTrackFilter,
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
  requireSession = true
): Promise<T> {
  const token = cachedLocalToken;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...options,
    credentials: 'include',
    headers,
  });

  if (res.status === 401 && requireSession) {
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

export async function restoreLocalSession(): Promise<LocalUser | null> {
  try {
    const res = await fetch('/api/auth/me', {
      credentials: 'include',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
      },
    });
    if (!res.ok) {
      cachedLocalUser = null;
      return null;
    }
    const data = (await res.json().catch(() => ({}))) as { user?: LocalUser };
    if (data.user) {
      cachedLocalUser = data.user;
      return data.user;
    }
    return null;
  } catch {
    return null;
  }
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
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  }).catch(() => undefined);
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

export async function listApiTokens(): Promise<ApiTokenSummary[]> {
  const data = await localAuthFetch<{ tokens: ApiTokenSummary[] }>('/api/auth/tokens');
  return data.tokens;
}

export async function createApiToken(payload: {
  name: string;
  userId?: string;
  allowHttpLocalhost?: boolean;
  allowedOrigins?: string[];
}): Promise<{ token: ApiTokenSummary; plaintextToken: string }> {
  return localAuthFetch<{ token: ApiTokenSummary; plaintextToken: string }>(
    '/api/auth/tokens',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function updateApiTokenPolicy(
  tokenId: string,
  payload: {
    allowHttpLocalhost?: boolean;
    allowedOrigins?: string[];
  }
): Promise<ApiTokenSummary> {
  const data = await localAuthFetch<{ token: ApiTokenSummary }>(
    `/api/auth/tokens/${encodeURIComponent(tokenId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  return data.token;
}

export async function revokeApiToken(tokenId: string): Promise<ApiTokenSummary> {
  const data = await localAuthFetch<{ token: ApiTokenSummary }>(
    `/api/auth/tokens/${encodeURIComponent(tokenId)}/revoke`,
    {
      method: 'PATCH',
    }
  );
  return data.token;
}

export async function deleteApiToken(tokenId: string): Promise<void> {
  await localAuthFetch<{ ok: boolean }>(
    `/api/auth/tokens/${encodeURIComponent(tokenId)}`,
    {
      method: 'DELETE',
    }
  );
}

export async function listCalendarFeeds(): Promise<CalendarFeedSummary[]> {
  const data = await localAuthFetch<{ feeds: CalendarFeedSummary[] }>(
    '/api/calendar/feeds'
  );
  return data.feeds;
}

export interface CalendarFeedPayload {
  name: string;
  trackFilter: CalendarFeedTrackFilter;
  projectId: string;
  includePlanned: boolean;
  includeDeadlines: boolean;
  includeVisits: boolean;
  includeMeetings: boolean;
  includeCompleted: boolean;
  allowHttpLocalhost: boolean;
}

export async function createCalendarFeed(payload: CalendarFeedPayload): Promise<{
  feed: CalendarFeedSummary;
  feedToken: string;
  subscribePath: string;
}> {
  return localAuthFetch<{
    feed: CalendarFeedSummary;
    feedToken: string;
    subscribePath: string;
  }>('/api/calendar/feeds', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCalendarFeed(
  feedId: string,
  payload: Partial<CalendarFeedPayload>
): Promise<CalendarFeedSummary> {
  const data = await localAuthFetch<{ feed: CalendarFeedSummary }>(
    `/api/calendar/feeds/${encodeURIComponent(feedId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  return data.feed;
}

export async function regenerateCalendarFeed(feedId: string): Promise<{
  feed: CalendarFeedSummary;
  feedToken: string;
  subscribePath: string;
}> {
  return localAuthFetch<{
    feed: CalendarFeedSummary;
    feedToken: string;
    subscribePath: string;
  }>(`/api/calendar/feeds/${encodeURIComponent(feedId)}/regenerate`, {
    method: 'POST',
  });
}

export async function revokeCalendarFeed(
  feedId: string
): Promise<CalendarFeedSummary> {
  const data = await localAuthFetch<{ feed: CalendarFeedSummary }>(
    `/api/calendar/feeds/${encodeURIComponent(feedId)}/revoke`,
    {
      method: 'PATCH',
    }
  );
  return data.feed;
}

export async function deleteCalendarFeed(feedId: string): Promise<void> {
  await localAuthFetch<{ ok: boolean }>(
    `/api/calendar/feeds/${encodeURIComponent(feedId)}`,
    {
      method: 'DELETE',
    }
  );
}
