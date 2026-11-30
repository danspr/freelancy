import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Edit2,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  LocalUser,
  LocalUserRole,
  LocalUserStatus,
  WorkspaceSection,
} from '../types';
import {
  createLocalUser,
  deleteLocalUser,
  listLocalUsers,
  updateLocalUser,
} from '../services/localAuth';
import { formatShortDate } from '../utils/format';
import { useBodyScrollLock } from '../utils/useBodyScrollLock';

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
    return ['dashboard', 'projects', 'tasks', 'calendar', 'visits', 'budgets', 'logs'];
  }
  return ['dashboard', 'projects', 'tasks', 'calendar', 'visits', 'budgets', 'logs', 'settings'];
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

  useBodyScrollLock(modalOpen);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listLocalUsers();
      setUsers(data.users);
      setEnvAdminConfigured(data.envAdminConfigured);
      setEnvAdminUsername(data.envAdminUsername);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load users';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [onSessionExpired]);

  useEffect(() => {
    void loadUsers();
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
      }
      setModalOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Save failed';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setFormError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (user: LocalUser) => {
    const nextStatus: LocalUserStatus =
      user.status === 'active' ? 'disabled' : 'active';
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await updateLocalUser(user.id, { status: nextStatus });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setStatusMessage(
        nextStatus === 'disabled'
          ? `Disabled access for @${updated.username} and ended active sessions.`
          : `Re-enabled access for @${updated.username}.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Status update failed';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setError(msg);
    }
  };

  const handleDeleteUser = async (user: LocalUser) => {
    setError(null);
    setStatusMessage(null);
    try {
      await deleteLocalUser(user.id);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      setPendingDeleteId(null);
      setStatusMessage(`Removed account @${user.username}.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Delete failed';
      if (msg === 'LOCAL_AUTH_EXPIRED') {
        onSessionExpired();
        return;
      }
      setError(msg);
      setPendingDeleteId(null);
    }
  };

  const activeCount = users.filter((u) => u.status === 'active').length;
  const adminCount = users.filter(
    (u) => u.role === 'admin' && u.status === 'active'
  ).length;
  const disabledCount = users.filter((u) => u.status === 'disabled').length;

  return (
    <div className="space-y-6">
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
            onClick={() => void loadUsers()}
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

      {/* KPI summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
        <div className="rounded-lg border border-slate-200 bg-white px-5 py-3.5 flex items-center justify-between gap-4 text-xs">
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
            {/* Mobile User Cards */}
            <div className="md:hidden divide-y divide-slate-200">
              {users.map((u) => {
                const isSelf = u.id === currentUser.id;
                const sectionLabels = u.allowedSections
                  .map(
                    (s) =>
                      SECTION_OPTIONS.find((opt) => opt.id === s)?.label ?? s
                  )
                  .join(' · ');

                return (
                  <div key={u.id} className="p-4 space-y-3">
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

                    <div className="space-y-1 text-xs text-slate-600">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="capitalize font-medium text-slate-800">
                          {u.role === 'viewer' ? 'Viewer (Read-only)' : u.role}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-500">
                          Last sign-in:{' '}
                          {u.lastLoginAt
                            ? formatShortDate(u.lastLoginAt.slice(0, 10))
                            : 'Never'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 break-words">
                        {u.role === 'admin'
                          ? 'All menus (Full access)'
                          : `${u.allowedSections.length}/${SECTION_OPTIONS.length} menus: ${sectionLabels}`}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(u)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                        <span>Edit Access</span>
                      </button>

                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(u)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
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
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDeleteUser(u)}
                              className="min-h-[38px] rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(null)}
                              className="min-h-[38px] rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(u.id)}
                            className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            aria-label={`Delete user ${u.username}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ))}
                    </div>
                  </div>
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
    </div>
  );
};
