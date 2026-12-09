import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Bell,
  Calendar,
  Edit2,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import {
  LocalUser,
  MaintenanceProject,
  NotificationSettings,
  OutlookUser,
  WorkspaceSection,
} from '../types';
import { changeOwnPassword } from '../services/localAuth';
import { FormattedNumberInput } from './FormattedNumberInput';
import { GoogleSignInButton } from './GoogleSignInButton';
import { MicrosoftSignInButton } from './MicrosoftSignInButton';
import { PWAInstallButton } from './PWAInstallButton';
import { useNotifications } from '../utils/notifications';

interface SettingsViewProps {
  currentUser: LocalUser;
  googleUser: User | null;
  googleConnected: boolean;
  isGoogleLoggingIn: boolean;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onRefreshGoogleEvents: () => void;
  outlookUser: OutlookUser | null;
  outlookConnected: boolean;
  isOutlookLoggingIn: boolean;
  outlookConfigured: boolean;
  outlookRedirectUri: string;
  onOutlookSignIn: () => void;
  onOutlookSignOut: () => void;
  onRefreshOutlookEvents: () => void;
  isSyncingCalendar: boolean;
  calendarStatusMessage: string | null;
  settings: NotificationSettings;
  onUpdateSettings: (next: Partial<NotificationSettings>) => void;
  maintenanceProjects: MaintenanceProject[];
  onAddMaintenanceProject: (
    data: Omit<MaintenanceProject, 'id' | 'createdAt'>
  ) => void;
  onUpdateMaintenanceProject: (
    id: string,
    data: Omit<MaintenanceProject, 'id' | 'createdAt'>
  ) => void;
  onDeleteMaintenanceProject: (project: MaintenanceProject) => void;
  onLogout: () => void;
  onOpenUsersAccess?: () => void;
}

const SECTION_NAMES: Record<WorkspaceSection, string> = {
  dashboard: 'Dashboard',
  projects: 'Projects & Tasks',
  daily_tasks: 'Daily Task',
  tasks: 'All Tasks',
  calendar: 'Calendar Timeline',
  visits: 'Customer Visits',
  budgets: 'Budgets & Expenses',
  logs: 'Work Log & Reports',
  settings: 'Settings',
  users: 'Access & Users',
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  googleUser,
  googleConnected,
  isGoogleLoggingIn,
  onGoogleSignIn,
  onGoogleSignOut,
  onRefreshGoogleEvents,
  outlookUser,
  outlookConnected,
  isOutlookLoggingIn,
  outlookConfigured,
  outlookRedirectUri,
  onOutlookSignIn,
  onOutlookSignOut,
  onRefreshOutlookEvents,
  isSyncingCalendar,
  calendarStatusMessage,
  settings,
  onUpdateSettings,
  maintenanceProjects,
  onAddMaintenanceProject,
  onUpdateMaintenanceProject,
  onDeleteMaintenanceProject,
  onLogout,
  onOpenUsersAccess,
}) => {
  const { notifyError, notifyInfo, notifySuccess, setBackgroundBusy } =
    useNotifications();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const [draftProjectBudget, setDraftProjectBudget] = useState<number | ''>(
    settings.defaultProjectBudget
  );
  const [draftExpenseAmount, setDraftExpenseAmount] = useState<number | ''>(
    settings.defaultExpenseAmount
  );
  const [draftVisitCarGasCost, setDraftVisitCarGasCost] = useState<number | ''>(
    settings.defaultVisitCarGasCost
  );
  const [draftVisitMotorcycleGasCost, setDraftVisitMotorcycleGasCost] = useState<
    number | ''
  >(settings.defaultVisitMotorcycleGasCost);
  const [draftVisitTollCost, setDraftVisitTollCost] = useState<number | ''>(
    settings.defaultVisitTollCost
  );
  const [draftHoursPerManday, setDraftHoursPerManday] = useState<string>(
    String(settings.hoursPerManday || 8)
  );
  const [draftNotificationSeconds, setDraftNotificationSeconds] = useState<string>(
    String(Number(((settings.notificationDurationMs ?? 1500) / 1000).toFixed(1)))
  );

  useEffect(() => {
    setDraftProjectBudget(settings.defaultProjectBudget);
  }, [settings.defaultProjectBudget]);

  useEffect(() => {
    setDraftExpenseAmount(settings.defaultExpenseAmount);
  }, [settings.defaultExpenseAmount]);

  useEffect(() => {
    setDraftVisitCarGasCost(settings.defaultVisitCarGasCost);
  }, [settings.defaultVisitCarGasCost]);

  useEffect(() => {
    setDraftVisitMotorcycleGasCost(settings.defaultVisitMotorcycleGasCost);
  }, [settings.defaultVisitMotorcycleGasCost]);

  useEffect(() => {
    setDraftVisitTollCost(settings.defaultVisitTollCost);
  }, [settings.defaultVisitTollCost]);

  useEffect(() => {
    setDraftHoursPerManday(String(settings.hoursPerManday || 8));
  }, [settings.hoursPerManday]);

  useEffect(() => {
    setDraftNotificationSeconds(
      String(Number(((settings.notificationDurationMs ?? 1500) / 1000).toFixed(1)))
    );
  }, [settings.notificationDurationMs]);

  const isViewer = currentUser.role === 'viewer';

  const [mntFormOpen, setMntFormOpen] = useState(false);
  const [editingMntId, setEditingMntId] = useState<string | null>(null);
  const [mntCode, setMntCode] = useState('');
  const [mntName, setMntName] = useState('');
  const [mntClientOrSite, setMntClientOrSite] = useState('');
  const [mntNotes, setMntNotes] = useState('');
  const [mntError, setMntError] = useState('');

  const openNewMaintenanceForm = () => {
    if (isViewer) return;
    setEditingMntId(null);
    setMntCode(`MNT-${String(maintenanceProjects.length + 1).padStart(2, '0')}`);
    setMntName('');
    setMntClientOrSite('');
    setMntNotes('');
    setMntError('');
    setMntFormOpen(true);
  };

  const openEditMaintenanceForm = (project: MaintenanceProject) => {
    if (isViewer) return;
    setEditingMntId(project.id);
    setMntCode(project.code);
    setMntName(project.name);
    setMntClientOrSite(project.clientOrSite);
    setMntNotes(project.notes);
    setMntError('');
    setMntFormOpen(true);
  };

  const closeMaintenanceForm = () => {
    setMntFormOpen(false);
    setEditingMntId(null);
    setMntError('');
  };

  const handleMaintenanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewer) return;
    if (!mntName.trim()) {
      setMntError('Maintenance project name is required.');
      return;
    }
    const payload = {
      code:
        mntCode.trim() ||
        `MNT-${String(maintenanceProjects.length + 1).padStart(2, '0')}`,
      name: mntName.trim(),
      clientOrSite: mntClientOrSite.trim(),
      notes: mntNotes.trim(),
    };
    if (editingMntId) {
      onUpdateMaintenanceProject(editingMntId, payload);
    } else {
      onAddMaintenanceProject(payload);
    }
    closeMaintenanceForm();
  };

  const handleResetCostDefaults = () => {
    if (isViewer) return;
    onUpdateSettings({
      defaultProjectBudget: 10000000,
      defaultExpenseAmount: 0,
      defaultVisitCarGasCost: 50000,
      defaultVisitMotorcycleGasCost: 20000,
      defaultVisitTollCost: 0,
    });
  };

  const handleToggleBrowserAlerts = async () => {
    if (!settings.browserNotificationsEnabled && typeof Notification !== 'undefined') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        notifyError(
          'Browser notifications blocked',
          'Allow notifications in your browser site settings to receive desktop alerts.'
        );
      }
      onUpdateSettings({ browserNotificationsEnabled: perm === 'granted' });
    } else {
      onUpdateSettings({
        browserNotificationsEnabled: !settings.browserNotificationsEnabled,
      });
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);
    if (newPassword.length < 6) {
      setPasswordStatus({
        type: 'error',
        text: 'New password must be at least 6 characters.',
      });
      notifyError('Password update failed', 'New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordStatus({
        type: 'error',
        text: 'New password confirmation does not match.',
      });
      notifyError('Password update failed', 'New password confirmation does not match.');
      return;
    }

    setSavingPassword(true);
    setBackgroundBusy('change-password', true);
    try {
      await changeOwnPassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordStatus({
        type: 'success',
        text: 'Your password has been updated.',
      });
      notifySuccess('Password updated', 'Your local workspace password was changed.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update password.';
      setPasswordStatus({
        type: 'error',
        text: msg,
      });
      notifyError('Password update failed', msg);
    } finally {
      setSavingPassword(false);
      setBackgroundBusy('change-password', false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Settings & Integrations
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Connect Google Calendar or Microsoft Outlook email & calendar, manage sync rules, and update your local account security.
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex min-h-[42px] sm:min-h-0 w-full sm:w-auto items-center justify-center gap-2 self-start sm:self-auto rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <LogOut className="h-3.5 w-3.5 text-slate-500" />
          <span>Sign Out (@{currentUser.username})</span>
        </button>
      </div>

      <PWAInstallButton variant="card" />

      {settings.externalCalendarSyncEnabled && calendarStatusMessage && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900">
          <div>{calendarStatusMessage}</div>
          {!outlookConfigured &&
            calendarStatusMessage.toLowerCase().includes('outlook') && (
              <div className="mt-1.5 font-mono text-[11px] text-blue-800 break-all">
                Callback URL: {outlookRedirectUri}
              </div>
            )}
        </div>
      )}

      {/* Calendar & Email Account Connections */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-4 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start sm:items-center gap-2.5">
            <Calendar className="h-4 w-4 text-slate-500 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                External Calendar Sync
              </h2>
              <p className="text-xs text-slate-500">
                {settings.externalCalendarSyncEnabled
                  ? 'Connect Google Calendar or Outlook email to sync deadlines and customer visits.'
                  : 'External calendar sync is disabled. All Google and Outlook controls are hidden across the workspace.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isViewer}
            onClick={() =>
              onUpdateSettings({
                externalCalendarSyncEnabled: !settings.externalCalendarSyncEnabled,
              })
            }
            className={`inline-flex min-h-[40px] sm:min-h-0 items-center justify-center gap-2 self-start sm:self-auto rounded-md border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
              settings.externalCalendarSyncEnabled
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
            aria-pressed={settings.externalCalendarSyncEnabled}
          >
            <span>
              {settings.externalCalendarSyncEnabled
                ? 'External Sync: Enabled'
                : 'External Sync: Disabled'}
            </span>
          </button>
        </div>

        {settings.externalCalendarSyncEnabled ? (
          <div className="divide-y divide-slate-200">
          {/* Google Calendar */}
          <div className="p-4 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1 min-w-0">
              <div className="text-sm font-semibold text-slate-900">
                Google Calendar
              </div>
              <div className="text-xs text-slate-600">
                {googleConnected && googleUser ? (
                  <>
                    Connected as{' '}
                    <span className="font-medium text-slate-900">
                      {googleUser.email || googleUser.displayName || 'Google Account'}
                    </span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="text-emerald-700 font-medium">Sync ready</span>
                  </>
                ) : (
                  'Not connected · Sign in to push task deadlines and customer visits to Google Calendar.'
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {googleConnected ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      notifyInfo('Refreshing Google Calendar...');
                      onRefreshGoogleEvents();
                    }}
                    disabled={isSyncingCalendar}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isSyncingCalendar ? 'animate-spin' : ''}`}
                    />
                    <span>Refresh Google</span>
                  </button>
                  <button
                    type="button"
                    onClick={onGoogleSignOut}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Disconnect</span>
                  </button>
                </>
              ) : (
                <GoogleSignInButton
                  onClick={onGoogleSignIn}
                  disabled={isGoogleLoggingIn || isViewer}
                  label={isGoogleLoggingIn ? 'Connecting...' : 'Sign in with Google'}
                />
              )}
            </div>
          </div>

          {/* Microsoft Outlook */}
          <div className="p-4 sm:p-6 space-y-3">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-semibold text-slate-900">
                  Microsoft Outlook Email & Calendar
                </div>
                <div className="text-xs text-slate-600">
                  {outlookConnected && outlookUser ? (
                    <>
                      Connected as{' '}
                      <span className="font-medium text-slate-900">
                        {outlookUser.email || outlookUser.displayName}
                      </span>
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span className="text-emerald-700 font-medium">Sync ready</span>
                    </>
                  ) : (
                    'Not connected · Sign in with your Microsoft Outlook email to sync calendar events.'
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {outlookConnected ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        notifyInfo('Refreshing Outlook Calendar...');
                        onRefreshOutlookEvents();
                      }}
                      disabled={isSyncingCalendar}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${isSyncingCalendar ? 'animate-spin' : ''}`}
                      />
                      <span>Refresh Outlook</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOutlookSignOut}
                      className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Disconnect</span>
                    </button>
                  </>
                ) : (
                  <MicrosoftSignInButton
                    onClick={onOutlookSignIn}
                    disabled={isOutlookLoggingIn || isViewer}
                    label={
                      isOutlookLoggingIn ? 'Connecting...' : 'Sign in with Outlook'
                    }
                  />
                )}
              </div>
            </div>

            {!outlookConfigured && (
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                <span className="font-medium text-slate-800">
                  Outlook OAuth Configuration:
                </span>{' '}
                Set <code className="font-mono text-slate-900">OUTLOOK_CLIENT_ID</code>{' '}
                and <code className="font-mono text-slate-900">OUTLOOK_CLIENT_SECRET</code>{' '}
                in Secrets and register callback{' '}
                <span className="font-mono text-[11px] text-slate-800 break-all">
                  {outlookRedirectUri}
                </span>
              </div>
            )}
          </div>
        </div>
        ) : (
          <div className="px-6 py-5 text-xs text-slate-600">
            External calendar integrations are turned off. Enable the toggle above whenever you want to connect or sync tasks and visits with external calendars.
          </div>
        )}
      </section>

      {/* Maintenance Projects Management */}
      <section
        id="maintenance-projects"
        className="rounded-lg border border-slate-200 bg-white"
      >
        <div className="border-b border-slate-200 px-4 py-4 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start sm:items-center gap-2.5">
            <Wrench className="h-4 w-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Maintenance Projects
              </h2>
              <p className="text-xs text-slate-500">
                Keep infrequent maintenance work separate from regular projects. Selectable under &ldquo;Maintenance Project&rdquo; in tasks and daily logs.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isViewer}
            onClick={() =>
              mntFormOpen && !editingMntId
                ? closeMaintenanceForm()
                : openNewMaintenanceForm()
            }
            className="inline-flex min-h-[38px] sm:min-h-0 items-center justify-center gap-1.5 self-start sm:self-auto rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Maintenance Project</span>
          </button>
        </div>

        {mntFormOpen && !isViewer && (
          <form
            onSubmit={handleMaintenanceSubmit}
            className="border-b border-slate-200 bg-amber-50/40 px-4 py-4 sm:px-6 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-900">
                {editingMntId ? 'Edit Maintenance Project' : 'New Maintenance Project'}
              </span>
              <button
                type="button"
                onClick={closeMaintenanceForm}
                className="rounded p-1 text-slate-500 hover:bg-white hover:text-slate-800"
                aria-label="Close maintenance project form"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {mntError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {mntError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <label className="block text-xs font-medium text-slate-700 sm:col-span-3">
                Code
                <input
                  type="text"
                  value={mntCode}
                  onChange={(e) => setMntCode(e.target.value)}
                  placeholder="MNT-01"
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700 sm:col-span-5">
                Project / System Name
                <input
                  type="text"
                  value={mntName}
                  onChange={(e) => setMntName(e.target.value)}
                  placeholder="e.g., Legacy Server Upkeep"
                  required
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700 sm:col-span-4">
                Client / Site (Optional)
                <input
                  type="text"
                  value={mntClientOrSite}
                  onChange={(e) => setMntClientOrSite(e.target.value)}
                  placeholder="e.g., Internal Ops or Client Name"
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700 sm:col-span-12">
                Notes (Optional)
                <input
                  type="text"
                  value={mntNotes}
                  onChange={(e) => setMntNotes(e.target.value)}
                  placeholder="Scope, SLA, or recurring maintenance reminders"
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeMaintenanceForm}
                className="rounded-md border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                {editingMntId ? 'Save Changes' : 'Add Maintenance Project'}
              </button>
            </div>
          </form>
        )}

        {maintenanceProjects.length === 0 ? (
          <div className="px-6 py-6 text-center text-xs text-slate-500">
            No maintenance projects configured yet. Add one above so seldom maintenance work stays separate from active regular projects.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {maintenanceProjects.map((mnt) => (
              <div
                key={mnt.id}
                className="px-4 py-3.5 sm:px-6 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-800">
                      {mnt.code}
                    </span>
                    <span className="text-sm font-semibold text-slate-900 break-words">
                      {mnt.name}
                    </span>
                    {mnt.clientOrSite && (
                      <span className="text-xs text-slate-500">
                        · {mnt.clientOrSite}
                      </span>
                    )}
                  </div>
                  {mnt.notes && (
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {mnt.notes}
                    </p>
                  )}
                </div>

                {!isViewer && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditMaintenanceForm(mnt)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Edit2 className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMaintenanceProject(mnt)}
                      className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Default Cost & Budget Setup (desktop/tablet) */}
      <section className="hidden md:block rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-4 py-4 sm:px-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start sm:items-center gap-2.5">
            <Wallet className="h-4 w-4 text-slate-500 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Default Cost & Budget Setup
              </h2>
              <p className="text-xs text-slate-500">
                Pre-filled cost defaults when creating new projects, logging expenses, or scheduling customer visits.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isViewer}
            onClick={handleResetCostDefaults}
            className="inline-flex min-h-[38px] sm:min-h-0 items-center gap-1.5 self-start sm:self-auto rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
            <span>Reset Defaults</span>
          </button>
        </div>

        <div className="p-4 sm:p-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <label className="block text-xs text-slate-700">
            <span className="font-medium">Default Project Budget</span>
            <div className="mt-1.5">
              <FormattedNumberInput
                min={0}
                value={draftProjectBudget}
                disabled={isViewer}
                onChange={(val) => {
                  setDraftProjectBudget(val);
                  if (val !== '') {
                    onUpdateSettings({ defaultProjectBudget: val });
                  }
                }}
                onBlur={() => {
                  if (draftProjectBudget === '') {
                    setDraftProjectBudget(0);
                    onUpdateSettings({ defaultProjectBudget: 0 });
                  }
                }}
                placeholder="10.000.000"
                aria-label="Default project budget"
              />
            </div>
            <span className="mt-1.5 block text-[11px] text-slate-500">
              Applied to new projects.
            </span>
          </label>

          <label className="block text-xs text-slate-700">
            <span className="font-medium">Default Expense Amount</span>
            <div className="mt-1.5">
              <FormattedNumberInput
                min={0}
                value={draftExpenseAmount}
                disabled={isViewer}
                onChange={(val) => {
                  setDraftExpenseAmount(val);
                  if (val !== '') {
                    onUpdateSettings({ defaultExpenseAmount: val });
                  }
                }}
                onBlur={() => {
                  if (draftExpenseAmount === '') {
                    setDraftExpenseAmount(0);
                    onUpdateSettings({ defaultExpenseAmount: 0 });
                  }
                }}
                placeholder="0"
                aria-label="Default expense amount"
              />
            </div>
            <span className="mt-1.5 block text-[11px] text-slate-500">
              Set 0 to leave new expense amounts blank.
            </span>
          </label>

          <label className="block text-xs text-slate-700">
            <span className="font-medium">Car Gas / Oil Cost</span>
            <div className="mt-1.5">
              <FormattedNumberInput
                min={0}
                value={draftVisitCarGasCost}
                disabled={isViewer}
                onChange={(val) => {
                  setDraftVisitCarGasCost(val);
                  if (val !== '') {
                    onUpdateSettings({ defaultVisitCarGasCost: val });
                  }
                }}
                onBlur={() => {
                  if (draftVisitCarGasCost === '') {
                    setDraftVisitCarGasCost(0);
                    onUpdateSettings({ defaultVisitCarGasCost: 0 });
                  }
                }}
                placeholder="50.000"
                aria-label="Default car gas or oil cost"
              />
            </div>
            <span className="mt-1.5 block text-[11px] text-slate-500">
              Pre-filled when Car is selected.
            </span>
          </label>

          <label className="block text-xs text-slate-700">
            <span className="font-medium">Motorcycle Gas / Oil Cost</span>
            <div className="mt-1.5">
              <FormattedNumberInput
                min={0}
                value={draftVisitMotorcycleGasCost}
                disabled={isViewer}
                onChange={(val) => {
                  setDraftVisitMotorcycleGasCost(val);
                  if (val !== '') {
                    onUpdateSettings({ defaultVisitMotorcycleGasCost: val });
                  }
                }}
                onBlur={() => {
                  if (draftVisitMotorcycleGasCost === '') {
                    setDraftVisitMotorcycleGasCost(0);
                    onUpdateSettings({ defaultVisitMotorcycleGasCost: 0 });
                  }
                }}
                placeholder="20.000"
                aria-label="Default motorcycle gas or oil cost"
              />
            </div>
            <span className="mt-1.5 block text-[11px] text-slate-500">
              Pre-filled when Motorcycle is selected.
            </span>
          </label>

          <label className="block text-xs text-slate-700">
            <span className="font-medium">Default Visit Toll Cost</span>
            <div className="mt-1.5">
              <FormattedNumberInput
                min={0}
                value={draftVisitTollCost}
                disabled={isViewer}
                onChange={(val) => {
                  setDraftVisitTollCost(val);
                  if (val !== '') {
                    onUpdateSettings({ defaultVisitTollCost: val });
                  }
                }}
                onBlur={() => {
                  if (draftVisitTollCost === '') {
                    setDraftVisitTollCost(0);
                    onUpdateSettings({ defaultVisitTollCost: 0 });
                  }
                }}
                placeholder="0"
                aria-label="Default visit toll cost"
              />
            </div>
            <span className="mt-1.5 block text-[11px] text-slate-500">
              Pre-filled toll fee on new visits.
            </span>
          </label>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sync & Notification Preferences */}
        <section className="lg:col-span-6 rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-4 sm:px-6 flex items-center gap-2.5">
            <Bell className="h-4 w-4 text-slate-500 shrink-0" />
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Sync & Notification Rules
              </h2>
              <p className="text-xs text-slate-500">
                Defaults for automatic calendar sync and alert thresholds.
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-xs text-slate-700">
                <span className="font-medium">Deadline lead time (days)</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={settings.deadlineLeadDays}
                  disabled={isViewer}
                  onChange={(e) =>
                    onUpdateSettings({
                      deadlineLeadDays: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                />
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Budget warning (%)</span>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={settings.budgetWarningPercent}
                  disabled={isViewer}
                  onChange={(e) =>
                    onUpdateSettings({
                      budgetWarningPercent: Math.min(
                        100,
                        Math.max(10, Number(e.target.value) || 80)
                      ),
                    })
                  }
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                />
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Hours per manday</span>
                <input
                  type="number"
                  min={1}
                  max={24}
                  step="0.5"
                  value={draftHoursPerManday}
                  disabled={isViewer}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setDraftHoursPerManday(raw);
                    const parsed = Number(raw.replace(',', '.'));
                    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 24) {
                      onUpdateSettings({
                        hoursPerManday: Math.round(parsed * 10) / 10,
                      });
                    }
                  }}
                  onBlur={() => {
                    const parsed = Number(draftHoursPerManday.replace(',', '.'));
                    const clamped =
                      Number.isFinite(parsed) && parsed >= 1
                        ? Math.min(24, Math.round(parsed * 10) / 10)
                        : 8;
                    setDraftHoursPerManday(String(clamped));
                    onUpdateSettings({ hoursPerManday: clamped });
                  }}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                />
                <span className="mt-1 block text-[11px] text-slate-500">
                  1 manday = {settings.hoursPerManday || 8} work hours
                </span>
              </label>

              <label className="block text-xs text-slate-700">
                <span className="font-medium">Notification duration (sec)</span>
                <input
                  type="number"
                  min={0.5}
                  max={10}
                  step="0.5"
                  value={draftNotificationSeconds}
                  disabled={isViewer}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setDraftNotificationSeconds(raw);
                    const parsed = Number(raw.replace(',', '.'));
                    if (Number.isFinite(parsed) && parsed >= 0.5 && parsed <= 10) {
                      onUpdateSettings({
                        notificationDurationMs: Math.round(parsed * 1000),
                      });
                    }
                  }}
                  onBlur={() => {
                    const parsed = Number(draftNotificationSeconds.replace(',', '.'));
                    const clampedSec =
                      Number.isFinite(parsed) && parsed >= 0.5
                        ? Math.min(10, Math.round(parsed * 10) / 10)
                        : 1.5;
                    setDraftNotificationSeconds(String(clampedSec));
                    onUpdateSettings({
                      notificationDurationMs: Math.round(clampedSec * 1000),
                    });
                  }}
                  className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
                />
                <span className="mt-1 block text-[11px] text-slate-500">
                  Auto-dismiss speed (default 1.5s, range 0.5s – 10s).
                </span>
              </label>
            </div>

            <div className="divide-y divide-slate-200 border-t border-slate-200 pt-2">
              {settings.externalCalendarSyncEnabled && (
                <>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-medium text-slate-900">
                        Auto-sync new items to Google Calendar
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Pre-checks Google sync when creating tasks or customer visits.
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isViewer}
                      onClick={() =>
                        onUpdateSettings({
                          autoSyncGoogleCalendar: !settings.autoSyncGoogleCalendar,
                        })
                      }
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                        settings.autoSyncGoogleCalendar
                          ? 'border-blue-200 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {settings.autoSyncGoogleCalendar ? 'Enabled' : 'Manual'}
                    </button>
                  </div>

                  <div className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-medium text-slate-900">
                        Auto-sync new items to Outlook Calendar
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Pre-checks Outlook sync when creating tasks or customer visits.
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isViewer}
                      onClick={() =>
                        onUpdateSettings({
                          autoSyncOutlookCalendar: !settings.autoSyncOutlookCalendar,
                        })
                      }
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                        settings.autoSyncOutlookCalendar
                          ? 'border-blue-200 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {settings.autoSyncOutlookCalendar ? 'Enabled' : 'Manual'}
                    </button>
                  </div>
                </>
              )}

              <div className="pt-3 flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-slate-900">
                    Desktop browser notifications
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Send browser alerts when critical deadlines are overdue.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleBrowserAlerts}
                  className={`min-h-[38px] sm:min-h-0 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    settings.browserNotificationsEnabled
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {settings.browserNotificationsEnabled ? 'Enabled' : 'Enable'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* My Account & Local Password */}
        <section className="lg:col-span-6 rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-4 sm:px-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Shield className="h-4 w-4 text-slate-500 shrink-0" />
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  My Workspace Account
                </h2>
                <p className="text-xs text-slate-500">
                  Signed in local credentials and authorized access scope.
                </p>
              </div>
            </div>
            {onOpenUsersAccess && (
              <button
                type="button"
                onClick={onOpenUsersAccess}
                className="py-1 sm:py-0 text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
              >
                Manage All Users
              </button>
            )}
          </div>

          <div className="p-4 sm:p-6 space-y-5">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">User</span>
                <span className="font-semibold text-slate-900">
                  {currentUser.displayName} (@{currentUser.username})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Role</span>
                <span className="font-medium capitalize text-slate-900">
                  {currentUser.role}
                </span>
              </div>
              <div>
                <div className="text-slate-500">Authorized Menus</div>
                <div className="mt-1 text-slate-700">
                  {currentUser.allowedSections
                    .map((s) => SECTION_NAMES[s] ?? s)
                    .join(' · ')}
                </div>
              </div>
            </div>

            {currentUser.isEnvManaged ? (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                This administrator account is authenticated via{' '}
                <code className="font-mono text-slate-900">
                  LOCAL_ADMIN_PASSWORD
                </code>{' '}
                in server Secrets. Update that Secret to rotate this password.
              </div>
            ) : (
              <form onSubmit={handlePasswordChange} className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                  <span>Change My Password</span>
                </div>

                {passwordStatus && (
                  <div
                    className={`rounded-md border px-3 py-2 text-xs font-medium ${
                      passwordStatus.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-red-200 bg-red-50 text-red-700'
                    }`}
                  >
                    {passwordStatus.text}
                  </div>
                )}

                <label className="block text-xs text-slate-700">
                  <span className="font-medium">Current Password</span>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block text-xs text-slate-700">
                    <span className="font-medium">New Password</span>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Min 6 chars"
                      required
                      className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </label>
                  <label className="block text-xs text-slate-700">
                    <span className="font-medium">Confirm Password</span>
                    <input
                      type="password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Repeat password"
                      required
                      className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={savingPassword}
                  className="min-h-[42px] sm:min-h-0 w-full sm:w-auto rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors"
                >
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
