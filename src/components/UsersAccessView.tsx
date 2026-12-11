import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  Edit2,
  Globe,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  ApiTokenSummary,
  LocalUser,
  LocalUserRole,
  LocalUserStatus,
  WorkspaceSection,
} from '../types';
import {
  createApiToken,
  createLocalUser,
  deleteApiToken,
  deleteLocalUser,
  listApiTokens,
  listLocalUsers,
  revokeApiToken,
  updateApiTokenPolicy,
  updateLocalUser,
} from '../services/localAuth';
import { formatShortDate } from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';
import { useNotifications } from '../utils/notifications';

interface UsersAccessViewProps {
  currentUser: LocalUser;
  onSessionExpired: () => void;
  onCurrentUserUpdated: (user: LocalUser) => void;
}

const SECTION_OPTIONS: Array<{
  id: WorkspaceSection;
  label: string;
  description: string;
}> = [
  { id: 'dashboard', label: 'Dashboard', description: 'Overview KPIs and active summary' },
  {
    id: 'daily_tasks',
    label: 'Daily Task',
    description: "Today's planned tasks, deadlines, meetings, and customer visits",
  },
  { id: 'projects', label: 'Projects & Tasks', description: 'Manage projects, tasks, and archive' },
  { id: 'tasks', label: 'All Tasks', description: 'Maintain and track tasks across all projects' },
  { id: 'calendar', label: 'Calendar Timeline', description: 'Deadlines, plans, and synced calendars' },
  { id: 'visits', label: 'Customer Visits', description: 'Visit schedule and gas/toll trip logs' },
  { id: 'budgets', label: 'Budgets & Expenses', description: 'Project allocations and expenses' },
  { id: 'logs', label: 'Work Log & Reports', description: 'Daily logs and filtered report exports' },
  { id: 'settings', label: 'Settings', description: 'Google/Outlook sign-in and alert rules' },
  { id: 'users', label: 'Access & Users', description: 'Create accounts and assign access' },
];

function defaultSectionsForRole(role: LocalUserRole): WorkspaceSection[] {
  if (role === 'admin') return SECTION_OPTIONS.map((s) => s.id);
  if (role === 'viewer') {
    return ['dashboard', 'daily_tasks', 'projects', 'tasks', 'calendar', 'visits', 'budgets', 'logs'];
  }
  return ['dashboard', 'daily_tasks', 'projects', 'tasks', 'calendar', 'visits', 'budgets', 'logs', 'settings'];
}

export const UsersAccessView: React.FC<UsersAccessViewProps> = ({
  currentUser,
  onSessionExpired,
  onCurrentUserUpdated,
}) => {
  const [users, setUsers] = useState<LocalUser[]>([]);
  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);
  const [envAdminUsername, setEnvAdminUsername] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Modal state for creating or editing a user
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<LocalUser | null>(null);
  const [formUsername, setFormUsername] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRole, setFormRole] = useState<LocalUserRole>('member');
  const [formStatus, setFormStatus] = useState<LocalUserStatus>('active');
  const [formSections, setFormSections] = useState<WorkspaceSection[]>(
    defaultSectionsForRole('member')
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // API Token state
  const [apiTokens, setApiTokens] = useState<ApiTokenSummary[]>([]);
  const [tokensLoading, setTokensLoading] = useState(true);
  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [editingToken, setEditingToken] = useState<ApiTokenSummary | null>(null);
  const [tokenName, setTokenName] = useState('');
  const [tokenOwnerUserId, setTokenOwnerUserId] = useState(currentUser.id);
  const [tokenAllowHttpLocalhost, setTokenAllowHttpLocalhost] = useState(false);
  const [tokenAllowedOriginsText, setTokenAllowedOriginsText] = useState('');
  const [tokenFormError, setTokenFormError] = useState<string | null>(null);
  const [creatingToken, setCreatingToken] = useState(false);
  const [newlyCreatedSecret, setNewlyCreatedSecret] = useState<{
    name: string;
    plaintextToken: string;
  } | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const { notifyError, notifyInfo, notifySuccess, setBackgroundBusy } =
    useNotifications();
  const [pendingTokenDeleteId, setPendingTokenDeleteId] = useState<string | null>(null);
  const [mobileSelectedUserId, setMobileSelectedUserId] = useState<string | null>(null);
  const [mobileSelectedTokenId, setMobileSelectedTokenId] = useState<string | null>(null);

  useBodyScrollLock(modalOpen || tokenModalOpen);

  useEffect(() => {
    setBackgroundBusy('users-access', loading || tokensLoading || saving || creatingToken);
    return () => setBackgroundBusy('users-access', false);
  }, [loading, tokensLoading, saving, creatingToken, setBackgroundBusy]);

  const loadUsers = useCallback(async (manualRefresh = false) => {
    setLoading(true);
    setTokensLoading(true);
    setError(null);
    try {
      const [usersData, tokensData] = await Promise.all([
        listLocalUsers(),
        listApiTokens(),
      ]);
      setUsers(usersData.users);
      setEnvAdminConfigured(usersData.envAdminConfigured);
      setEnvAdminUsername(usersData.envAdminUsername);
      setApiTokens(tokensData);
      if (manualRefresh) {
        notifyInfo('Access list refreshed', `${usersData.users.length} users · ${tokensData.length} API keys`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load users';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setError(msg);
      notifyError('Failed to load users', msg);
    } finally {
      setLoading(false);
      setTokensLoading(false);
    }
  }, [onSessionExpired, notifyError, notifyInfo]);

  useEffect(() => {
    void loadUsers(false);
  }, [loadUsers]);

  const openCreateModal = () => {
    setEditingUser(null);
    setFormUsername('');
    setFormDisplayName('');
    setFormPassword('');
    setFormRole('member');
    setFormStatus('active');
    setFormSections(defaultSectionsForRole('member'));
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (user: LocalUser) => {
    setEditingUser(user);
    setFormUsername(user.username);
    setFormDisplayName(user.displayName);
    setFormPassword('');
    setFormRole(user.role);
    setFormStatus(user.status);
    setFormSections(user.allowedSections);
    setFormError(null);
    setModalOpen(true);
  };

  const handleRoleChange = (nextRole: LocalUserRole) => {
    setFormRole(nextRole);
    setFormSections(defaultSectionsForRole(nextRole));
  };

  const toggleSection = (section: WorkspaceSection) => {
    if (formRole === 'admin') return;
    setFormSections((prev) =>
      prev.includes(section)
        ? prev.filter((s) => s !== section)
        : [...prev, section]
    );
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!editingUser) {
      if (!/^[a-z0-9._-]{3,32}$/.test(formUsername.trim().toLowerCase())) {
        setFormError(
          'Username must be 3-32 characters using letters, numbers, dots, underscores, or hyphens.'
        );
        return;
      }
      if (formPassword.length < 6) {
        setFormError('Password must be at least 6 characters.');
        return;
      }
    } else if (formPassword && formPassword.length < 6) {
      setFormError('New password must be at least 6 characters.');
      return;
    }

    if (formRole !== 'admin' && formSections.length === 0) {
      setFormError('Select at least one authorized workspace menu.');
      return;
    }

    setSaving(true);
    try {
      if (editingUser) {
        const updated = await updateLocalUser(editingUser.id, {
          displayName: formDisplayName.trim() || editingUser.username,
          role: formRole,
          status: formStatus,
          allowedSections: formSections,
          ...(formPassword ? { password: formPassword } : {}),
        });
        setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
        if (updated.id === currentUser.id) {
          onCurrentUserUpdated(updated);
        }
        setStatusMessage(`Updated access settings for @${updated.username}.`);
        notifySuccess('User updated', `@${updated.username}`);
      } else {
        const created = await createLocalUser({
          username: formUsername.trim().toLowerCase(),
          displayName: formDisplayName.trim() || formUsername.trim().toLowerCase(),
          password: formPassword,
          role: formRole,
          allowedSections: formSections,
        });
        setUsers((prev) => [created, ...prev]);
        setStatusMessage(`Created local account @${created.username}.`);
        notifySuccess('User created', `@${created.username}`);
      }
      setModalOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save failed';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setFormError(msg);
      notifyError('Failed to save user', msg);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (user: LocalUser) => {
    const nextStatus: LocalUserStatus =
      user.status === 'active' ? 'disabled' : 'active';
    setError(null);
    setStatusMessage(null);
    setBackgroundBusy('users-action', true);
    try {
      const updated = await updateLocalUser(user.id, { status: nextStatus });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      const msg =
        nextStatus === 'disabled'
          ? `Disabled access for @${updated.username} and ended active sessions.`
          : `Re-enabled access for @${updated.username}.`;
      setStatusMessage(msg);
      notifySuccess(
        nextStatus === 'disabled' ? 'User disabled' : 'User re-enabled',
        `@${updated.username}`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Status update failed';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setError(msg);
      notifyError('User status update failed', msg);
    } finally {
      setBackgroundBusy('users-action', false);
    }
  };

  const handleDeleteUser = async (user: LocalUser) => {
    setError(null);
    setStatusMessage(null);
    setBackgroundBusy('users-action', true);
    try {
      await deleteLocalUser(user.id);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      setApiTokens((prev) => prev.filter((t) => t.userId !== user.id));
      setPendingDeleteId(null);
      setStatusMessage(`Removed account @${user.username}.`);
      notifySuccess('User deleted', `@${user.username}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Delete failed';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setError(msg);
      setPendingDeleteId(null);
      notifyError('Failed to delete user', msg);
    } finally {
      setBackgroundBusy('users-action', false);
    }
  };

  const openCreateTokenModal = () => {
    const activeNonDisabled = users.filter((u) => u.status === 'active');
    const defaultOwnerId =
      currentUser.id === 'env_admin' ||
      activeNonDisabled.some((u) => u.id === currentUser.id)
        ? currentUser.id
        : activeNonDisabled[0]?.id || currentUser.id;
    setEditingToken(null);
    setTokenName('');
    setTokenOwnerUserId(defaultOwnerId);
    setTokenAllowHttpLocalhost(false);
    setTokenAllowedOriginsText('');
    setTokenFormError(null);
    setTokenModalOpen(true);
  };

  const openEditTokenPolicyModal = (token: ApiTokenSummary) => {
    setEditingToken(token);
    setTokenName(token.name);
    setTokenOwnerUserId(token.userId);
    setTokenAllowHttpLocalhost(token.allowHttpLocalhost);
    setTokenAllowedOriginsText(token.allowedOrigins.join(', '));
    setTokenFormError(null);
    setTokenModalOpen(true);
  };

  const parseOriginsText = (raw: string): string[] =>
    raw
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);

  const handleSaveToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setTokenFormError(null);

    const allowedOrigins = parseOriginsText(tokenAllowedOriginsText);

    if (editingToken) {
      setCreatingToken(true);
      try {
        const updated = await updateApiTokenPolicy(editingToken.id, {
          allowHttpLocalhost: tokenAllowHttpLocalhost,
          allowedOrigins,
        });
        setApiTokens((prev) =>
          prev.map((t) => (t.id === updated.id ? updated : t))
        );
        setTokenModalOpen(false);
        setStatusMessage(
          `Updated HTTP / origin access settings for API key "${updated.name}".`
        );
        notifySuccess('API key updated', updated.name);
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Failed to update API key settings';
        if (msg === 'LOCAL_AUTH_EXPIRED') {
          onSessionExpired();
          return;
        }
        setTokenFormError(msg);
        notifyError('Failed to update API key', msg);
      } finally {
        setCreatingToken(false);
      }
      return;
    }

    const trimmed = tokenName.trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      setTokenFormError('API key name must be between 2 and 80 characters.');
      return;
    }

    setCreatingToken(true);
    try {
      const res = await createApiToken({
        name: trimmed,
        userId: tokenOwnerUserId || currentUser.id,
        allowHttpLocalhost: tokenAllowHttpLocalhost,
        allowedOrigins,
      });
      setApiTokens((prev) => [res.token, ...prev]);
      setNewlyCreatedSecret({
        name: res.token.name,
        plaintextToken: res.plaintextToken,
      });
      setCopiedToken(false);
      setTokenModalOpen(false);
      setStatusMessage(
        `Generated new API key "${res.token.name}" for @${res.token.username}.`
      );
      notifySuccess('API key created', `${res.token.name} (@${res.token.username})`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create API key';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setTokenFormError(msg);
      notifyError('Failed to create API key', msg);
    } finally {
      setCreatingToken(false);
    }
  };

  const handleRevokeToken = async (token: ApiTokenSummary) => {
    setError(null);
    setStatusMessage(null);
    setBackgroundBusy('token-action', true);
    try {
      const updated = await revokeApiToken(token.id);
      setApiTokens((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setStatusMessage(`Revoked API key "${token.name}".`);
      notifySuccess('API key revoked', token.name);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to revoke API key';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setError(msg);
      notifyError('Failed to revoke API key', msg);
    } finally {
      setBackgroundBusy('token-action', false);
    }
  };

  const handleDeleteToken = async (token: ApiTokenSummary) => {
    setError(null);
    setStatusMessage(null);
    setBackgroundBusy('token-action', true);
    try {
      await deleteApiToken(token.id);
      setApiTokens((prev) => prev.filter((t) => t.id !== token.id));
      setPendingTokenDeleteId(null);
      setStatusMessage(`Deleted API key "${token.name}".`);
      notifySuccess('API key deleted', token.name);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete API key';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setError(msg);
      setPendingTokenDeleteId(null);
      notifyError('Failed to delete API key', msg);
    } finally {
      setBackgroundBusy('token-action', false);
    }
  };

  const handleCopyPlaintextToken = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedToken(true);
      notifySuccess('API key copied', 'Copied token to clipboard');
      window.setTimeout(() => setCopiedToken(false), 2500);
    } catch {
      const msg = 'Unable to access clipboard. Please copy the token manually.';
      setError(msg);
      notifyError('Copy failed', msg);
    }
  };

  const activeCount = users.filter((u) => u.status === 'active').length;
  const adminCount = users.filter(
    (u) => u.role === 'admin' && u.status === 'active'
  ).length;
  const disabledCount = users.filter((u) => u.status === 'disabled').length;

  const mobileSelectedUser = mobileSelectedUserId
    ? users.find((u) => u.id === mobileSelectedUserId) ?? null
    : null;
  const mobileSelectedToken = mobileSelectedTokenId
    ? apiTokens.find((t) => t.id === mobileSelectedTokenId) ?? null
    : null;
  const hasMobileDetailOpen = Boolean(mobileSelectedUser || mobileSelectedToken);

  return (
    <div className="space-y-6">
      {/* Mobile User Detail Subpage */}
      {mobileSelectedUser && (() => {
        const isSelf = mobileSelectedUser.id === currentUser.id;
        const allowedLabels = mobileSelectedUser.allowedSections.map(
          (s) => SECTION_OPTIONS.find((opt) => opt.id === s)?.label ?? s
        );

        return (
          <div className="md:hidden space-y-4">
            <button
              type="button"
              onClick={() => {
                setMobileSelectedUserId(null);
                setPendingDeleteId(null);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Access &amp; Users</span>
            </button>

            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold text-slate-900 break-words">
                    {mobileSelectedUser.displayName}
                    {isSelf && (
                      <span className="ml-1.5 text-sm font-normal text-blue-600">(You)</span>
                    )}
                  </h2>
                  <div className="font-mono text-xs text-slate-500">
                    @{mobileSelectedUser.username}
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold shrink-0 ${
                    mobileSelectedUser.status === 'active'
                      ? 'text-emerald-700'
                      : 'text-red-600'
                  }`}
                >
                  {mobileSelectedUser.status === 'active' ? 'Active' : 'Disabled'}
                </span>
              </div>

              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Role</span>
                  <span className="capitalize font-semibold text-slate-900">
                    {mobileSelectedUser.role === 'viewer'
                      ? 'Viewer (Read-only)'
                      : mobileSelectedUser.role}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Last Sign-In</span>
                  <span className="font-mono text-slate-900">
                    {mobileSelectedUser.lastLoginAt
                      ? formatShortDate(mobileSelectedUser.lastLoginAt.slice(0, 10))
                      : 'Never'}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-slate-500">
                  Authorized Workspace Menus
                </div>
                {mobileSelectedUser.role === 'admin' ? (
                  <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800">
                    All menus (Full administrator access)
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {allowedLabels.map((lbl) => (
                      <span
                        key={lbl}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-700"
                      >
                        {lbl}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => openEditModal(mobileSelectedUser)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  <span>Edit Access &amp; Credentials</span>
                </button>

                {!isSelf && (
                  <button
                    type="button"
                    onClick={() => void handleToggleStatus(mobileSelectedUser)}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                  >
                    {mobileSelectedUser.status === 'active' ? (
                      <>
                        <UserX className="h-3.5 w-3.5 text-amber-600" />
                        <span>Disable Account</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Enable Account</span>
                      </>
                    )}
                  </button>
                )}

                {!isSelf &&
                  (pendingDeleteId === mobileSelectedUser.id ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void handleDeleteUser(mobileSelectedUser);
                          setMobileSelectedUserId(null);
                        }}
                        className="min-h-[42px] rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(null)}
                        className="min-h-[42px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPendingDeleteId(mobileSelectedUser.id)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete User</span>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Mobile API Key Detail Subpage */}
      {!mobileSelectedUser && mobileSelectedToken && (
        <div className="md:hidden space-y-4">
          <button
            type="button"
            onClick={() => {
              setMobileSelectedTokenId(null);
              setPendingTokenDeleteId(null);
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Access &amp; Users</span>
          </button>

          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-slate-900 break-words">
                  {mobileSelectedToken.name}
                </h2>
                <div className="font-mono text-xs text-slate-500">
                  {mobileSelectedToken.tokenPrefix}••••••••
                </div>
              </div>
              <span
                className={`text-xs font-semibold shrink-0 ${
                  mobileSelectedToken.status === 'active'
                    ? 'text-emerald-700'
                    : 'text-slate-500'
                }`}
              >
                {mobileSelectedToken.status === 'active' ? 'Active' : 'Revoked'}
              </span>
            </div>

            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Assigned User</span>
                <span className="font-mono font-semibold text-slate-900">
                  @{mobileSelectedToken.username}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Transport Policy</span>
                <span className="font-medium text-slate-900">
                  {mobileSelectedToken.allowHttpLocalhost
                    ? 'HTTP Localhost Allowed'
                    : 'HTTPS / Same-Origin Only'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Created</span>
                <span className="font-mono text-slate-900">
                  {formatShortDate(mobileSelectedToken.createdAt.slice(0, 10))}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Last Used</span>
                <span className="font-mono text-slate-900">
                  {mobileSelectedToken.lastUsedAt
                    ? formatShortDate(mobileSelectedToken.lastUsedAt.slice(0, 10))
                    : 'Never'}
                </span>
              </div>
            </div>

            {mobileSelectedToken.allowedOrigins.length > 0 && (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-1 text-xs">
                <div className="font-medium text-slate-600">Allowed Custom Origins</div>
                <div className="font-mono text-[11px] text-slate-800 break-all">
                  {mobileSelectedToken.allowedOrigins.join(', ')}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
              {mobileSelectedToken.status === 'active' && (
                <>
                  <button
                    type="button"
                    onClick={() => openEditTokenPolicyModal(mobileSelectedToken)}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>Configure HTTP / Origins</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRevokeToken(mobileSelectedToken)}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    <span>Revoke API Key</span>
                  </button>
                </>
              )}

              {pendingTokenDeleteId === mobileSelectedToken.id ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void handleDeleteToken(mobileSelectedToken);
                      setMobileSelectedTokenId(null);
                    }}
                    className="min-h-[42px] rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingTokenDeleteId(null)}
                    className="min-h-[42px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setPendingTokenDeleteId(mobileSelectedToken.id)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-md border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete API Key</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Page Content (hidden on < md when mobile detail subpage is open) */}
      <div className={hasMobileDetailOpen ? 'hidden md:block space-y-6' : 'space-y-6'}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Access & User Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage local username/password credentials, assign roles, and authorize which workspace menus each user can access.
          </p>
        </div>

        <div className="flex w-full sm:w-auto items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadUsers(true)}
            disabled={loading}
            className="inline-flex min-h-[42px] sm:min-h-0 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[42px] sm:min-h-0 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add User</span>
          </button>
        </div>
      </div>

      {/* KPI summary (desktop/tablet) */}
      <div className="hidden sm:grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Local Accounts</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {users.length}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Active Users</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
            {activeCount}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Administrators</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {adminCount + (envAdminConfigured ? 1 : 0)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Disabled Accounts</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-500">
            {disabledCount}
          </div>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900">
          {statusMessage}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
          {error}
        </div>
      )}

      {envAdminConfigured && (
        <div className="hidden sm:flex rounded-lg border border-slate-200 bg-white px-5 py-3.5 items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2.5 text-slate-700">
            <ShieldCheck className="h-4 w-4 text-blue-600 shrink-0" />
            <span>
              Environment-managed admin account{' '}
              <span className="font-mono font-semibold text-slate-900">
                @{envAdminUsername}
              </span>{' '}
              is active via server configuration with full permissions.
            </span>
          </div>
        </div>
      )}

      {/* Users Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-4 sm:px-6 flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Local User Directory & Permissions
          </h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
            {users.length} account{users.length === 1 ? '' : 's'}
          </span>
        </div>

        {loading && users.length === 0 ? (
          <div className="p-6 space-y-3">
            <div className="h-10 rounded bg-slate-100 animate-pulse" />
            <div className="h-10 rounded bg-slate-100 animate-pulse" />
          </div>
        ) : users.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">
              No database-stored local users yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Create user accounts to grant team members or viewers customized menu permissions.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              <span>Add First User</span>
            </button>
          </div>
        ) : (
          <>
            {/* Mobile User Clean Listing (tapping opens Mobile User Detail Subpage) */}
            <div className="md:hidden divide-y divide-slate-200">
              {users.map((u) => {
                const isSelf = u.id === currentUser.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setMobileSelectedUserId(u.id)}
                    className="w-full p-4 text-left hover:bg-slate-50 transition-colors space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 break-words">
                          {u.displayName}
                          {isSelf && (
                            <span className="ml-1.5 font-normal text-blue-600">(You)</span>
                          )}
                        </div>
                        <div className="font-mono text-xs text-slate-500">
                          @{u.username}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          u.status === 'active' ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {u.status === 'active' ? 'Active' : 'Disabled'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="capitalize font-medium text-slate-700">
                        {u.role === 'viewer' ? 'Viewer' : u.role} ·{' '}
                        {u.role === 'admin'
                          ? 'All menus'
                          : `${u.allowedSections.length}/${SECTION_OPTIONS.length} menus`}
                      </span>
                      <span className="text-[11px] font-semibold text-blue-600">
                        Details →
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-6">User</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Authorized Menus</th>
                    <th className="py-3 px-4">Last Sign-In</th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {users.map((u) => {
                    const isSelf = u.id === currentUser.id;
                    const sectionLabels = u.allowedSections
                      .map(
                        (s) =>
                          SECTION_OPTIONS.find((opt) => opt.id === s)?.label ?? s
                      )
                      .join(' · ');

                    return (
                      <tr key={u.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-6">
                          <div className="font-semibold text-slate-900">
                            {u.displayName}
                            {isSelf && (
                              <span className="ml-2 font-normal text-blue-600">
                                (You)
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            @{u.username}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 capitalize font-medium text-slate-700">
                          {u.role === 'viewer' ? 'Viewer (Read-only)' : u.role}
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`font-medium ${
                              u.status === 'active'
                                ? 'text-emerald-700'
                                : 'text-red-600'
                            }`}
                          >
                            {u.status === 'active' ? 'Active' : 'Disabled'}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 max-w-xs">
                          <div className="text-slate-700 truncate" title={sectionLabels}>
                            {u.role === 'admin'
                              ? 'All menus (Full access)'
                              : sectionLabels}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-400">
                            {u.allowedSections.length} / {SECTION_OPTIONS.length} menus
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {u.lastLoginAt
                            ? formatShortDate(u.lastLoginAt.slice(0, 10))
                            : 'Never'}
                        </td>

                        <td className="py-3.5 px-6 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                              <span>Edit Access</span>
                            </button>

                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => void handleToggleStatus(u)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                title={
                                  u.status === 'active'
                                    ? 'Disable account'
                                    : 'Enable account'
                                }
                              >
                                {u.status === 'active' ? (
                                  <>
                                    <UserX className="h-3.5 w-3.5 text-amber-600" />
                                    <span>Disable</span>
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                                    <span>Enable</span>
                                  </>
                                )}
                              </button>
                            )}

                            {!isSelf &&
                              (pendingDeleteId === u.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteUser(u)}
                                    className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap"
                                  >
                                    Confirm Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteId(null)}
                                    className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteId(u.id)}
                                  className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                  title="Delete user"
                                  aria-label={`Delete user ${u.username}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Open API Keys & External Integrations */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-4 py-4 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Open API Keys & External Integrations
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Issue bearer API keys for external apps to read Work Log JSON via{' '}
              <span className="font-mono text-slate-700">GET /api/v1/work-logs</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateTokenModal}
            className="inline-flex min-h-[40px] sm:min-h-0 items-center justify-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Generate API Key</span>
          </button>
        </div>

        {/* One-time plaintext token reveal banner */}
        {newlyCreatedSecret && (
          <div className="border-b border-amber-200 bg-amber-50/90 px-4 py-4 sm:px-6 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-950">
                  <span className="font-semibold">
                    Save your API key for &ldquo;{newlyCreatedSecret.name}&rdquo; now.
                  </span>{' '}
                  For security, the full secret is only displayed once and cannot be retrieved again after closing.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNewlyCreatedSecret(null)}
                className="rounded p-1 text-amber-700 hover:bg-amber-100"
                aria-label="Dismiss API key reveal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <code className="block flex-1 overflow-x-auto rounded-md border border-amber-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 select-all">
                {newlyCreatedSecret.plaintextToken}
              </code>
              <button
                type="button"
                onClick={() =>
                  void handleCopyPlaintextToken(newlyCreatedSecret.plaintextToken)
                }
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-800 whitespace-nowrap shrink-0"
              >
                {copiedToken ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Key</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Quick API reference bar (desktop) */}
        <div className="hidden md:flex border-b border-slate-200 bg-slate-50/80 px-4 py-3 sm:px-6 flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between text-[11px] text-slate-600">
          <div className="flex items-center gap-2 min-w-0">
            <Terminal className="h-3.5 w-3.5 text-slate-500 shrink-0" />
            <span className="font-mono truncate">
              GET /api/v1/work-logs?from_date=YYYY-MM-DD&amp;to_date=YYYY-MM-DD&amp;work_track=fulltime_maintenance
            </span>
          </div>
          <div className="font-mono text-slate-500 shrink-0">
            Header: Authorization: Bearer &lt;api_key&gt; · Docs: docs/open-api.md
          </div>
        </div>

        {tokensLoading && apiTokens.length === 0 ? (
          <div className="p-6 space-y-3">
            <div className="h-10 rounded bg-slate-100 animate-pulse" />
          </div>
        ) : apiTokens.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-900">
              No API keys created yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Generate an API key to allow external integrations to query Work Log data securely.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile API Token Clean Listing (tapping opens Mobile API Key Detail Subpage) */}
            <div className="md:hidden divide-y divide-slate-200">
              {apiTokens.map((tok) => (
                <button
                  key={tok.id}
                  type="button"
                  onClick={() => setMobileSelectedTokenId(tok.id)}
                  className="w-full p-4 text-left hover:bg-slate-50 transition-colors space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 break-words">
                        {tok.name}
                      </div>
                      <div className="font-mono text-xs text-slate-500">
                        {tok.tokenPrefix}•••••••• · @{tok.username}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        tok.status === 'active'
                          ? 'text-emerald-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {tok.status === 'active' ? 'Active' : 'Revoked'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {tok.allowHttpLocalhost
                        ? 'HTTP Localhost Allowed'
                        : 'HTTPS / Same-Origin'}
                    </span>
                    <span className="text-[11px] font-semibold text-blue-600">
                      Details →
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {/* Desktop API Token Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-6">Key Name</th>
                    <th className="py-3 px-4">Token Prefix</th>
                    <th className="py-3 px-4">Assigned User</th>
                    <th className="py-3 px-4">HTTP / Origins</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Last Used</th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {apiTokens.map((tok) => (
                    <tr key={tok.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-6">
                        <div className="font-semibold text-slate-900">{tok.name}</div>
                        <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                          Created {formatShortDate(tok.createdAt.slice(0, 10))}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {tok.tokenPrefix}••••••••
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-700 whitespace-nowrap">
                        @{tok.username}
                      </td>
                      <td className="py-3.5 px-4">
                        <div
                          className={`font-medium whitespace-nowrap ${
                            tok.allowHttpLocalhost
                              ? 'text-blue-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {tok.allowHttpLocalhost
                            ? 'HTTP Localhost Allowed'
                            : 'HTTPS / Same-Origin'}
                        </div>
                        {tok.allowedOrigins.length > 0 && (
                          <div
                            className="max-w-[200px] truncate font-mono text-[11px] text-slate-500"
                            title={tok.allowedOrigins.join(', ')}
                          >
                            {tok.allowedOrigins.join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`font-medium ${
                            tok.status === 'active'
                              ? 'text-emerald-700'
                              : 'text-slate-500'
                          }`}
                        >
                          {tok.status === 'active' ? 'Active' : 'Revoked'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {tok.lastUsedAt
                          ? formatShortDate(tok.lastUsedAt.slice(0, 10))
                          : 'Never'}
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {tok.status === 'active' && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditTokenPolicyModal(tok)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                                title="Configure HTTP / localhost and allowed origins"
                              >
                                <Globe className="h-3.5 w-3.5 text-blue-600" />
                                <span>HTTP / Origins</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRevokeToken(tok)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-50 whitespace-nowrap"
                              >
                                <Ban className="h-3.5 w-3.5" />
                                <span>Revoke</span>
                              </button>
                            </>
                          )}

                          {pendingTokenDeleteId === tok.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteToken(tok)}
                                className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingTokenDeleteId(null)}
                                className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingTokenDeleteId(tok.id)}
                              className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                              title="Delete API key"
                              aria-label={`Delete API key ${tok.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      </div>

      {/* Create / Edit User & Permissions Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-modal-title"
        >
          <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-lg sm:rounded-xl sm:border sm:border-slate-200">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="min-w-0">
                <h2
                  id="user-modal-title"
                  className="font-display text-base font-semibold text-slate-900 truncate"
                >
                  {editingUser
                    ? `Edit Access — @${editingUser.username}`
                    : 'Create Local User Account'}
                </h2>
                <p className="text-xs text-slate-500">
                  Configure credentials, role level, and authorized workspace menus.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close dialog"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:p-6 space-y-4">
              {formError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs text-slate-700">
                  <span className="font-medium">Username *</span>
                  <input
                    type="text"
                    value={formUsername}
                    disabled={Boolean(editingUser)}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="e.g., john.doe"
                    required
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </label>

                <label className="block text-xs text-slate-700">
                  <span className="font-medium">Display Name</span>
                  <input
                    type="text"
                    value={formDisplayName}
                    onChange={(e) => setFormDisplayName(e.target.value)}
                    placeholder="e.g., John Doe"
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs text-slate-700">
                  <span className="font-medium">Role *</span>
                  <select
                    value={formRole}
                    onChange={(e) =>
                      handleRoleChange(e.target.value as LocalUserRole)
                    }
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="admin">Admin (Full Access)</option>
                    <option value="member">Member (Standard)</option>
                    <option value="viewer">Viewer (Read-Only)</option>
                  </select>
                </label>

                <label className="block text-xs text-slate-700">
                  <span className="font-medium">
                    {editingUser ? 'Reset Password (optional)' : 'Password *'}
                  </span>
                  <div className="relative mt-1.5">
                    <input
                      type="password"
                      value={formPassword}
                      onChange={(e) => setFormPassword(e.target.value)}
                      placeholder={
                        editingUser ? 'Leave blank to keep' : 'Min 6 characters'
                      }
                      required={!editingUser}
                      autoComplete="new-password"
                      className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 pr-8 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                    <KeyRound className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-slate-400" />
                  </div>
                </label>
              </div>

              {editingUser && (
                <label className="block text-xs text-slate-700">
                  <span className="font-medium">Account Status</span>
                  <select
                    value={formStatus}
                    disabled={editingUser.id === currentUser.id}
                    onChange={(e) =>
                      setFormStatus(e.target.value as LocalUserStatus)
                    }
                    className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-100"
                  >
                    <option value="active">Active</option>
                    <option value="disabled">Disabled</option>
                  </select>
                </label>
              )}

              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700">
                    Authorized Workspace Menus
                  </span>
                  {formRole === 'admin' && (
                    <span className="text-[11px] text-blue-600 font-medium">
                      Admins automatically access all menus
                    </span>
                  )}
                </div>

                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {SECTION_OPTIONS.map((sec) => {
                    const checked =
                      formRole === 'admin' || formSections.includes(sec.id);
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        disabled={formRole === 'admin'}
                        onClick={() => toggleSection(sec.id)}
                        className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors ${
                          checked
                            ? 'border-blue-200 bg-blue-50/70 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        } disabled:opacity-75`}
                      >
                        <span
                          className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            checked
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-medium">
                            {sec.label}
                          </span>
                          <span className="block text-[11px] text-slate-500 truncate">
                            {sec.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              </div>

              <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-slate-200 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:gap-3 sm:px-6 sm:py-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : editingUser
                      ? 'Save Access Changes'
                      : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Generate / Configure API Key Modal */}
      {tokenModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-slate-900/40 p-0 sm:p-4 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="token-modal-title"
        >
          <div className="flex h-full w-full max-w-none flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:rounded-xl sm:border sm:border-slate-200">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
              <div className="min-w-0">
                <h2
                  id="token-modal-title"
                  className="font-display text-base font-semibold text-slate-900 truncate"
                >
                  {editingToken
                    ? `HTTP & Origin Access — ${editingToken.name}`
                    : 'Generate Open API Key'}
                </h2>
                <p className="text-xs text-slate-500">
                  {editingToken
                    ? 'Configure whether this specific API key allows HTTP and localhost origins.'
                    : 'Create a token for external systems to read Work Log data.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTokenModalOpen(false)}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close dialog"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveToken} className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:p-6 space-y-4">
                {tokenFormError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {tokenFormError}
                  </div>
                )}

                {!editingToken && (
                  <>
                    <label className="block text-xs text-slate-700">
                      <span className="font-medium">Integration / Key Name *</span>
                      <input
                        type="text"
                        value={tokenName}
                        onChange={(e) => setTokenName(e.target.value)}
                        placeholder="e.g., Local App / n8n Export"
                        required
                        minLength={2}
                        maxLength={80}
                        className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </label>

                    <label className="block text-xs text-slate-700">
                      <span className="font-medium">Linked Local Account *</span>
                      <select
                        value={tokenOwnerUserId}
                        onChange={(e) => setTokenOwnerUserId(e.target.value)}
                        className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        {envAdminConfigured && currentUser.role === 'admin' && (
                          <option value="env_admin">
                            @{envAdminUsername} (Environment Admin)
                          </option>
                        )}
                        {users
                          .filter((u) => u.status === 'active')
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              @{u.username} — {u.displayName} ({u.role})
                            </option>
                          ))}
                      </select>
                      <span className="mt-1 block text-[11px] text-slate-500">
                        If the linked account is disabled or deleted, its API keys immediately stop working.
                      </span>
                    </label>
                  </>
                )}

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                  <button
                    type="button"
                    onClick={() => setTokenAllowHttpLocalhost((prev) => !prev)}
                    className="flex w-full items-start gap-2.5 text-left"
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        tokenAllowHttpLocalhost
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {tokenAllowHttpLocalhost && <Check className="h-3 w-3" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-slate-900">
                        Allow HTTP &amp; Localhost Requests
                      </span>
                      <span className="mt-0.5 block text-[11px] text-slate-600">
                        Permits plain HTTP calls and browser CORS requests from{' '}
                        <code className="font-mono">http://localhost:*</code>,{' '}
                        <code className="font-mono">http://127.0.0.1:*</code>, and{' '}
                        <code className="font-mono">http://[::1]:*</code> when using this API key.
                      </span>
                    </span>
                  </button>

                  <label className="block text-xs text-slate-700 pt-1 border-t border-slate-200">
                    <span className="font-medium">
                      Additional Allowed Origins (optional)
                    </span>
                    <textarea
                      rows={2}
                      value={tokenAllowedOriginsText}
                      onChange={(e) => setTokenAllowedOriginsText(e.target.value)}
                      placeholder="http://localhost:5173, http://192.168.1.50:8080, https://erp.example.com"
                      className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                    <span className="mt-1 block text-[11px] text-slate-500">
                      Comma or newline separated origins (supports port wildcard like{' '}
                      <code className="font-mono">http://192.168.1.10:*</code>).
                    </span>
                  </label>
                </div>
              </div>

              <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-slate-200 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-end sm:gap-3 sm:px-6 sm:py-4">
                <button
                  type="button"
                  onClick={() => setTokenModalOpen(false)}
                  className="inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingToken}
                  className="inline-flex min-h-[44px] sm:min-h-0 w-full sm:w-auto items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {creatingToken
                    ? 'Saving...'
                    : editingToken
                      ? 'Save Access Policy'
                      : 'Generate Key'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
