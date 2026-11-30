import { WorkspaceState } from '../data/seedData';
import { getLocalSessionToken } from './localAuth';

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  const token = getLocalSessionToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchWorkspaceFromDb(): Promise<{
  initialized: boolean;
  workspace: WorkspaceState | null;
}> {
  const res = await fetch('/api/workspace', {
    credentials: 'include',
    headers: buildHeaders(),
  });

  if (res.status === 401) {
    throw new Error('LOCAL_AUTH_EXPIRED');
  }

  const data = (await res.json().catch(() => ({}))) as {
    initialized?: boolean;
    workspace?: WorkspaceState | null;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Failed to load workspace (${res.status})`);
  }

  return {
    initialized: Boolean(data.initialized),
    workspace: data.workspace ?? null,
  };
}

export async function saveWorkspaceToDb(
  workspace: WorkspaceState
): Promise<WorkspaceState> {
  const res = await fetch('/api/workspace', {
    method: 'PUT',
    credentials: 'include',
    headers: buildHeaders(),
    body: JSON.stringify(workspace),
  });

  if (res.status === 401) {
    throw new Error('LOCAL_AUTH_EXPIRED');
  }

  const data = (await res.json().catch(() => ({}))) as {
    workspace?: WorkspaceState;
    error?: string;
  };
  if (!res.ok || !data.workspace) {
    throw new Error(data.error || `Failed to save workspace (${res.status})`);
  }

  return data.workspace;
}
