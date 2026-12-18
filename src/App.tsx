/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AppAlert,
  AuthStatusResponse,
  CalendarMutationRequest,
  CustomerVisit,
  Expense,
  GoogleCalendarEvent,
  LocalUser,
  MaintenanceProject,
  Meeting,
  MeetingStatus,
  NotificationSettings,
  OutlookCalendarEvent,
  OutlookUser,
  Project,
  ProjectBudgetAllocation,
  ProjectCategory,
  ProjectDetailSection,
  ProjectTaskCategory,
  ReminderAlert,
  ReminderRepeat,
  Task,
  TaskCategoryTemplate,
  TaskStatus,
  VisitStatus,
  WorkLog,
  WorkspaceSection,
} from './types';
import {
  clearLegacyLocalWorkspace,
  createDefaultProjectCategories,
  createInitialWorkspaceState,
  loadLegacyLocalWorkspace,
  WorkspaceState,
} from './data/seedData';
import {
  fetchWorkspaceFromDb,
  saveWorkspaceToDb,
} from './services/workspaceDb';
import {
  createDeadlineCalendarEvent,
  createMeetingCalendarEvent,
  createVisitCalendarEvent,
  deleteDeadlineCalendarEvent,
  deleteMeetingCalendarEvent,
  deleteVisitCalendarEvent,
  getAccessToken,
  initGoogleAuth,
  listCalendarEvents,
  signInWithGoogleCalendar,
  signOutGoogleCalendar,
  updateDeadlineCalendarEvent,
  updateMeetingCalendarEvent,
  updateVisitCalendarEvent,
} from './services/googleCalendar';
import {
  createDeadlineOutlookEvent,
  createMeetingOutlookEvent,
  createVisitOutlookEvent,
  deleteOutlookEvent,
  fetchOutlookAuthUrl,
  fetchOutlookConfig,
  getOutlookSessionToken,
  listOutlookEvents,
  setOutlookSession,
  signOutOutlook,
  updateDeadlineOutlookEvent,
  updateMeetingOutlookEvent,
  updateVisitOutlookEvent,
} from './services/outlookCalendar';
import {
  fetchLocalAuthStatus,
  logoutLocalUser,
  restoreLocalSession,
  setLocalSession,
} from './services/localAuth';
import {
  getCurrentBrowserPushSubscription,
  isWebPushSupported,
  sendTestBackgroundPush,
  showLocalNotificationSafe,
  subscribeDeviceToBackgroundPush,
  unsubscribeDeviceFromBackgroundPush,
} from './services/pushNotifications';
import { computeWorkspaceAlerts } from './utils/alerts';
import {
  addDaysISO,
  createId,
  formatCurrency,
  formatDuration,
  getTodayISO,
  taskStatusLabel,
  trackLabel,
} from './utils/format';
import { useNotifications } from './utils/notifications';
import { Sidebar, SidebarProjectDetailContext } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { AuthGateView } from './components/AuthGateView';
import { DashboardView } from './components/DashboardView';
import { ProjectsView } from './components/ProjectsView';
import { DailyTasksView } from './components/DailyTasksView';
import { TasksView } from './components/TasksView';
import { CalendarView } from './components/CalendarView';
import { BudgetsView } from './components/BudgetsView';
import { WorkLogReportsView } from './components/WorkLogReportsView';
import { VisitsView } from './components/VisitsView';
import { SettingsView } from './components/SettingsView';
import { UsersAccessView } from './components/UsersAccessView';
import { ProjectModal } from './components/ProjectModal';
import { TaskModal } from './components/TaskModal';
import { ExpenseModal } from './components/ExpenseModal';
import { DailyEntryDraft, DailyEntryModal } from './components/DailyEntryModal';
import { VisitModal } from './components/VisitModal';
import { MeetingModal } from './components/MeetingModal';
import { ReminderDraft, ReminderModal } from './components/ReminderModal';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { ConfirmCalendarModal } from './components/ConfirmCalendarModal';
import {
  ConfirmDeleteModal,
  DeleteConfirmationRequest,
} from './components/ConfirmDeleteModal';
import { OfflineIndicator } from './components/OfflineIndicator';

const SECTION_TITLES: Record<WorkspaceSection, string> = {
  dashboard: 'Dashboard',
  projects: 'Projects',
  daily_tasks: 'Daily Task',
  tasks: 'All Tasks',
  calendar: 'Calendar Timeline',
  visits: 'Customer Visits',
  budgets: 'Budgets & Expenses',
  logs: 'Work Log & Reports',
  settings: 'Settings',
  users: 'Access & Users',
};

const PROJECT_DETAIL_LABELS: Record<ProjectDetailSection, string> = {
  dashboard: 'Dashboard',
  task: 'Task',
  budget: 'Budget',
  visit: 'Visit',
  work_log: 'Work Log',
};

export default function App() {
  const {
    notifySuccess,
    notifyInfo,
    notifyError,
    pulseProgress,
    setBackgroundBusy,
    setDefaultDurationMs,
  } = useNotifications();

  const [workspace, setWorkspace] = useState<WorkspaceState>(() =>
    createInitialWorkspaceState()
  );
  const [isWorkspaceLoading, setIsWorkspaceLoading] = useState(false);
  const [workspaceDbError, setWorkspaceDbError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('dashboard');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [projectDetailSection, setProjectDetailSection] =
    useState<ProjectDetailSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    setProjectDetailSection('dashboard');
  }, [selectedProjectId]);

  // Local Workspace Authentication & Authorization (session persisted in HttpOnly cookie)
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authStatusError, setAuthStatusError] = useState<string | null>(null);
  const [localUser, setLocalUser] = useState<LocalUser | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const dbLoadedForUserIdRef = useRef<string | null>(null);
  const skipNextDbSaveRef = useRef(false);
  const saveInFlightRef = useRef(false);
  const queuedWorkspaceRef = useRef<WorkspaceState | null>(null);

  // Google Auth & Calendar state (access token is kept strictly in memory)
  const [user, setUser] = useState<User | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [googleEvents, setGoogleEvents] = useState<GoogleCalendarEvent[]>([]);

  // Microsoft Outlook Auth & Calendar state (session token is kept strictly in memory)
  const [outlookUser, setOutlookUser] = useState<OutlookUser | null>(null);
  const [outlookSessionToken, setOutlookSessionToken] = useState<string | null>(null);
  const [isOutlookLoggingIn, setIsOutlookLoggingIn] = useState(false);
  const [outlookEvents, setOutlookEvents] = useState<OutlookCalendarEvent[]>([]);
  const [outlookConfigured, setOutlookConfigured] = useState(false);
  const [outlookRedirectUri, setOutlookRedirectUri] = useState(
    () => `${window.location.origin}/auth/outlook/callback`
  );

  const [isSyncingCalendar, setIsSyncingCalendar] = useState(false);
  const [calendarStatusMessage, setCalendarStatusMessage] = useState<string | null>(
    null
  );

  // Modals & Drawers
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskDefaultProjectId, setTaskDefaultProjectId] = useState<string | undefined>(
    undefined
  );
  const [taskDefaultPlanDate, setTaskDefaultPlanDate] = useState<string | undefined>(
    undefined
  );
  const [taskDefaultCategoryId, setTaskDefaultCategoryId] = useState<string | undefined>(
    undefined
  );

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [expenseDefaultProjectId, setExpenseDefaultProjectId] = useState<
    string | undefined
  >(undefined);
  const [expenseDefaultAllocationId, setExpenseDefaultAllocationId] = useState<
    string | undefined
  >(undefined);

  const [dailyEntryModalOpen, setDailyEntryModalOpen] = useState(false);
  const [dailyEntryDraft, setDailyEntryDraft] = useState<DailyEntryDraft | null>(null);
  const [editingWorkLog, setEditingWorkLog] = useState<WorkLog | null>(null);

  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [editingVisit, setEditingVisit] = useState<CustomerVisit | null>(null);
  const [visitDefaultProjectId, setVisitDefaultProjectId] = useState<
    string | undefined
  >(undefined);
  const [visitDefaultDate, setVisitDefaultDate] = useState<string | undefined>(
    undefined
  );

  const [meetingModalOpen, setMeetingModalOpen] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [meetingDefaultProjectId, setMeetingDefaultProjectId] = useState<
    string | undefined
  >(undefined);
  const [meetingDefaultDate, setMeetingDefaultDate] = useState<string | undefined>(
    undefined
  );

  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<ReminderAlert | null>(null);
  const [reminderDraft, setReminderDraft] = useState<ReminderDraft | null>(null);
  const pushSupported = useMemo(() => isWebPushSupported(), []);
  const [devicePushSubscribed, setDevicePushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [deleteConfirmRequest, setDeleteConfirmRequest] =
    useState<DeleteConfirmationRequest | null>(null);
  const [calendarConfirmQueue, setCalendarConfirmQueue] = useState<
    CalendarMutationRequest[]
  >([]);
  const calendarConfirmRequest = calendarConfirmQueue[0] ?? null;

  const enqueueCalendarConfirm = useCallback((req: CalendarMutationRequest) => {
    setCalendarConfirmQueue((prev) => [...prev, req]);
  }, []);

  const loadLocalAuthStatus = useCallback(async () => {
    setAuthStatusError(null);
    try {
      const status = await fetchLocalAuthStatus();
      setAuthStatus(status);
    } catch (err: unknown) {
      setAuthStatusError(
        err instanceof Error
          ? err.message
          : 'Could not reach authentication service.'
      );
    }
  }, []);

  useEffect(() => {
    let active = true;
    const bootstrapSession = async () => {
      try {
        const [, restoredUser] = await Promise.all([
          loadLocalAuthStatus(),
          restoreLocalSession(),
        ]);
        if (!active) return;
        if (restoredUser) {
          setLocalUser(restoredUser);
          if (
            restoredUser.role !== 'admin' &&
            !restoredUser.allowedSections.includes('dashboard')
          ) {
            setActiveSection(restoredUser.allowedSections[0] ?? 'dashboard');
          }
        }
      } finally {
        if (active) setIsCheckingSession(false);
      }
    };
    void bootstrapSession();
    return () => {
      active = false;
    };
  }, [loadLocalAuthStatus]);

  const handleLocalAuthenticated = useCallback(
    (token: string, signedInUser: LocalUser) => {
      setLocalSession(token, signedInUser);
      setLocalUser(signedInUser);
      setAuthNotice(null);
      setAuthStatus((prev) =>
        prev ? { ...prev, initialized: true } : { initialized: true, envAdminConfigured: false }
      );
      if (
        signedInUser.role !== 'admin' &&
        !signedInUser.allowedSections.includes('dashboard')
      ) {
        setActiveSection(signedInUser.allowedSections[0] ?? 'dashboard');
      } else {
        setActiveSection('dashboard');
      }
      notifySuccess('Signed in', `Welcome back, ${signedInUser.displayName}`);
    },
    [notifySuccess]
  );

  const handleLocalSessionExpired = useCallback(() => {
    setLocalSession(null, null);
    setLocalUser(null);
    dbLoadedForUserIdRef.current = null;
    queuedWorkspaceRef.current = null;
    setWorkspace(createInitialWorkspaceState());
    setAuthNotice('Your local session expired. Please sign in again.');
    notifyError('Session expired', 'Please sign in again to continue.');
    void loadLocalAuthStatus();
  }, [loadLocalAuthStatus, notifyError]);

  const handleLocalLogout = useCallback(async () => {
    await logoutLocalUser();
    await signOutOutlook();
    await signOutGoogleCalendar();
    setLocalUser(null);
    dbLoadedForUserIdRef.current = null;
    queuedWorkspaceRef.current = null;
    setWorkspace(createInitialWorkspaceState());
    setSelectedProjectId(null);
    setWorkspaceDbError(null);
    setOutlookUser(null);
    setOutlookSessionToken(null);
    setOutlookEvents([]);
    setUser(null);
    setGoogleToken(null);
    setGoogleEvents([]);
    setCalendarStatusMessage(null);
    setAuthNotice(null);
    notifyInfo('Signed out', 'Your local workspace session has ended.');
    void loadLocalAuthStatus();
  }, [loadLocalAuthStatus, notifyInfo]);

  // Load workspace data from SQLite whenever user authenticates
  const loadWorkspaceFromDatabase = useCallback(
    async (userObj: LocalUser) => {
      setIsWorkspaceLoading(true);
      setWorkspaceDbError(null);
      try {
        const res = await fetchWorkspaceFromDb();
        let nextWorkspace: WorkspaceState;
        if (res.initialized && res.workspace) {
          const fallbackDefaults = createInitialWorkspaceState();
          const hydratedCategories =
            Array.isArray(res.workspace.projectCategories) &&
            res.workspace.projectCategories.length > 0
              ? res.workspace.projectCategories
              : createDefaultProjectCategories();
          nextWorkspace = {
            ...res.workspace,
            projectCategories: hydratedCategories,
            projects: (res.workspace.projects ?? []).map((p) => ({
              ...p,
              budgetTransport:
                typeof p.budgetTransport === 'number' && Number.isFinite(p.budgetTransport)
                  ? Math.max(0, p.budgetTransport)
                  : 0,
              budgetLabour:
                typeof p.budgetLabour === 'number' && Number.isFinite(p.budgetLabour)
                  ? Math.max(0, p.budgetLabour)
                  : 0,
              allocatedMandays:
                typeof p.allocatedMandays === 'number' && Number.isFinite(p.allocatedMandays)
                  ? Math.max(0, p.allocatedMandays)
                  : 0,
              mandaysAsBudgetEnabled: Boolean(p.mandaysAsBudgetEnabled),
              mandaysBudgetAllocationId:
                typeof p.mandaysBudgetAllocationId === 'string' &&
                p.mandaysBudgetAllocationId.trim()
                  ? p.mandaysBudgetAllocationId.trim()
                  : undefined,
              mandaysUnitCost:
                typeof p.mandaysUnitCost === 'number' && Number.isFinite(p.mandaysUnitCost)
                  ? Math.max(0, Math.round(p.mandaysUnitCost))
                  : fallbackDefaults.settings.defaultMandayCost,
            })),
            dailyTasks: Array.isArray(res.workspace.dailyTasks)
              ? res.workspace.dailyTasks
              : [],
            projectTaskCategories: Array.isArray(res.workspace.projectTaskCategories)
              ? res.workspace.projectTaskCategories
              : [],
            projectBudgetAllocations: Array.isArray(
              res.workspace.projectBudgetAllocations
            )
              ? res.workspace.projectBudgetAllocations
              : [],
            taskCategoryTemplates: Array.isArray(res.workspace.taskCategoryTemplates)
              ? res.workspace.taskCategoryTemplates
              : [],
            reminders: Array.isArray(res.workspace.reminders)
              ? res.workspace.reminders
              : [],
            settings: {
              ...fallbackDefaults.settings,
              ...(res.workspace.settings || {}),
            },
          };
        } else {
          const legacy = loadLegacyLocalWorkspace();
          const seedOrLegacy = legacy ?? createInitialWorkspaceState();
          if (userObj.role !== 'viewer') {
            nextWorkspace = await saveWorkspaceToDb(seedOrLegacy);
            if (legacy) clearLegacyLocalWorkspace();
          } else {
            nextWorkspace = seedOrLegacy;
          }
        }
        skipNextDbSaveRef.current = true;
        dbLoadedForUserIdRef.current = userObj.id;
        setWorkspace(nextWorkspace);
        setSelectedProjectId((prev) =>
          prev && nextWorkspace.projects.some((p) => p.id === prev) ? prev : null
        );
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Failed to load workspace from database.';
        if (message === 'LOCAL_AUTH_EXPIRED') {
          handleLocalSessionExpired();
          return;
        }
        setWorkspaceDbError(message);
      } finally {
        setIsWorkspaceLoading(false);
      }
    },
    [handleLocalSessionExpired]
  );

  useEffect(() => {
    if (!localUser) return;
    if (dbLoadedForUserIdRef.current === localUser.id) return;
    void loadWorkspaceFromDatabase(localUser);
  }, [localUser, loadWorkspaceFromDatabase]);

  // Serialized save to SQLite on every workspace mutation
  const flushWorkspaceSave = useCallback(
    async (snapshot: WorkspaceState) => {
      if (saveInFlightRef.current) {
        queuedWorkspaceRef.current = snapshot;
        return;
      }
      saveInFlightRef.current = true;
      setBackgroundBusy('workspace-save', true);
      try {
        let current: WorkspaceState | null = snapshot;
        while (current) {
          const toSave = current;
          queuedWorkspaceRef.current = null;
          await saveWorkspaceToDb(toSave);
          setWorkspaceDbError(null);
          current = queuedWorkspaceRef.current;
        }
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Failed to persist changes to database.';
        if (message === 'LOCAL_AUTH_EXPIRED') {
          handleLocalSessionExpired();
          return;
        }
        setWorkspaceDbError(message);
        notifyError('Database sync failed', message);
      } finally {
        saveInFlightRef.current = false;
        setBackgroundBusy('workspace-save', false);
      }
    },
    [handleLocalSessionExpired, notifyError, setBackgroundBusy]
  );

  useEffect(() => {
    if (!localUser || localUser.role === 'viewer') return;
    if (dbLoadedForUserIdRef.current !== localUser.id) return;
    if (skipNextDbSaveRef.current) {
      skipNextDbSaveRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void flushWorkspaceSave(workspace);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [workspace, localUser, flushWorkspaceSave]);

  useEffect(() => {
    setBackgroundBusy('workspace-load', isWorkspaceLoading);
  }, [isWorkspaceLoading, setBackgroundBusy]);

  useEffect(() => {
    setBackgroundBusy('calendar-sync', isSyncingCalendar);
  }, [isSyncingCalendar, setBackgroundBusy]);

  useEffect(() => {
    setDefaultDurationMs(workspace.settings.notificationDurationMs ?? 1500);
  }, [workspace.settings.notificationDurationMs, setDefaultDurationMs]);

  const fetchGoogleMonthEvents = useCallback(
    async (token: string, startISO?: string, endISO?: string) => {
      const today = getTodayISO();
      const from = startISO || addDaysISO(today, -35);
      const to = endISO || addDaysISO(today, 45);
      setIsSyncingCalendar(true);
      try {
        const items = await listCalendarEvents(token, from, to);
        setGoogleEvents(items);
        setCalendarStatusMessage(
          `Loaded ${items.length} Google Calendar event${items.length === 1 ? '' : 's'}.`
        );
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Calendar sync failed';
        if (message === 'GOOGLE_AUTH_EXPIRED') {
          setGoogleToken(null);
          setCalendarStatusMessage(
            'Google Calendar session expired. Please sign in with Google again.'
          );
          notifyError('Google Calendar session expired', 'Please sign in again.');
        } else {
          setCalendarStatusMessage(`Google Calendar sync error: ${message}`);
          notifyError('Google Calendar sync error', message);
        }
      } finally {
        setIsSyncingCalendar(false);
      }
    },
    [notifyError]
  );

  const fetchOutlookMonthEvents = useCallback(
    async (sessionToken: string, startISO?: string, endISO?: string) => {
      const today = getTodayISO();
      const from = startISO || addDaysISO(today, -35);
      const to = endISO || addDaysISO(today, 45);
      setIsSyncingCalendar(true);
      try {
        const items = await listOutlookEvents(sessionToken, from, to);
        setOutlookEvents(items);
        setCalendarStatusMessage(
          `Loaded ${items.length} Outlook Calendar event${items.length === 1 ? '' : 's'}.`
        );
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Outlook Calendar sync failed';
        if (message === 'OUTLOOK_AUTH_EXPIRED') {
          setOutlookSession(null, null);
          setOutlookSessionToken(null);
          setOutlookUser(null);
          setCalendarStatusMessage(
            'Outlook session expired. Please sign in with Outlook again.'
          );
          notifyError('Outlook session expired', 'Please sign in again.');
        } else {
          setCalendarStatusMessage(`Outlook Calendar sync error: ${message}`);
          notifyError('Outlook Calendar sync error', message);
        }
      } finally {
        setIsSyncingCalendar(false);
      }
    },
    [notifyError]
  );

  // Initialize Firebase Auth listener for Google Calendar OAuth
  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (authUser, token) => {
        setUser(authUser);
        setGoogleToken(token);
      },
      (authUser) => {
        setUser(authUser);
        setGoogleToken(null);
      }
    );
    return unsubscribe;
  }, []);

  // Load Outlook OAuth configuration and listen for popup postMessage callback
  useEffect(() => {
    let active = true;
    let allowedCallbackOrigin = window.location.origin;
    void fetchOutlookConfig().then((cfg) => {
      if (!active) return;
      setOutlookConfigured(cfg.configured);
      if (cfg.redirectUri) {
        setOutlookRedirectUri(cfg.redirectUri);
        try {
          allowedCallbackOrigin = new URL(cfg.redirectUri).origin;
        } catch {
          // Keep current origin fallback
        }
      }
    });

    const handleOutlookMessage = (event: MessageEvent) => {
      const isTrustedOrigin =
        event.origin === window.location.origin ||
        event.origin === allowedCallbackOrigin;
      if (!isTrustedOrigin || !event.data || typeof event.data !== 'object') return;

      if (
        event.data.type === 'OUTLOOK_AUTH_SUCCESS' &&
        typeof event.data.sessionToken === 'string' &&
        event.data.user
      ) {
        const nextUser: OutlookUser = {
          displayName: String(event.data.user.displayName || 'Outlook User'),
          email: String(event.data.user.email || ''),
        };
        setOutlookSession(event.data.sessionToken, nextUser);
        setOutlookSessionToken(event.data.sessionToken);
        setOutlookUser(nextUser);
        setIsOutlookLoggingIn(false);
        setCalendarStatusMessage(
          `Connected to Outlook (${nextUser.email || nextUser.displayName}).`
        );
        notifySuccess(
          'Outlook Calendar connected',
          nextUser.email || nextUser.displayName
        );
        void fetchOutlookMonthEvents(event.data.sessionToken);
      } else if (event.data.type === 'OUTLOOK_AUTH_ERROR') {
        setIsOutlookLoggingIn(false);
        const errMsg =
          typeof event.data.error === 'string'
            ? event.data.error
            : 'Outlook sign-in failed.';
        setCalendarStatusMessage(errMsg);
        notifyError('Outlook sign-in failed', errMsg);
      }
    };

    window.addEventListener('message', handleOutlookMessage);
    return () => {
      active = false;
      window.removeEventListener('message', handleOutlookMessage);
    };
  }, [fetchOutlookMonthEvents, notifyError, notifySuccess]);

  const handleGoogleSignIn = async () => {
    if (!workspace.settings.externalCalendarSyncEnabled) return;
    setIsLoggingIn(true);
    setCalendarStatusMessage(null);
    setBackgroundBusy('google-auth', true);
    try {
      const { user: signedInUser, accessToken } = await signInWithGoogleCalendar();
      setUser(signedInUser);
      setGoogleToken(accessToken);
      await fetchGoogleMonthEvents(accessToken);
      notifySuccess('Google Calendar connected', signedInUser.email || undefined);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Google sign-in failed';
      setCalendarStatusMessage(message);
      notifyError('Google sign-in failed', message);
    } finally {
      setIsLoggingIn(false);
      setBackgroundBusy('google-auth', false);
    }
  };

  const handleGoogleSignOut = async () => {
    await signOutGoogleCalendar();
    setUser(null);
    setGoogleToken(null);
    setGoogleEvents([]);
    setCalendarStatusMessage('Disconnected from Google Calendar.');
    notifyInfo('Google Calendar disconnected');
  };

  const handleOutlookSignIn = async () => {
    if (!workspace.settings.externalCalendarSyncEnabled) return;
    setIsOutlookLoggingIn(true);
    setCalendarStatusMessage(null);
    try {
      const res = await fetchOutlookAuthUrl();
      if (res.redirectUri) setOutlookRedirectUri(res.redirectUri);
      if (!res.url) {
        setOutlookConfigured(Boolean(res.configured));
        setCalendarStatusMessage(
          res.error ||
            'Outlook OAuth requires OUTLOOK_CLIENT_ID and OUTLOOK_CLIENT_SECRET in AI Studio Secrets.'
        );
        setIsOutlookLoggingIn(false);
        return;
      }

      const popup = window.open(
        res.url,
        'outlook_oauth',
        'width=600,height=700,resizable=yes,scrollbars=yes'
      );
      if (!popup) {
        setCalendarStatusMessage(
          'Popup blocked by your browser. Please allow popups to sign in with Outlook.'
        );
        setIsOutlookLoggingIn(false);
        return;
      }

      const timer = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(timer);
          setIsOutlookLoggingIn(false);
        }
      }, 500);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Outlook sign-in failed';
      setCalendarStatusMessage(message);
      setIsOutlookLoggingIn(false);
    }
  };

  const handleOutlookSignOut = async () => {
    await signOutOutlook();
    setOutlookUser(null);
    setOutlookSessionToken(null);
    setOutlookEvents([]);
    setCalendarStatusMessage('Disconnected from Outlook.');
    notifyInfo('Outlook Calendar disconnected');
  };

  // Compute automated planned task, deadline, meeting, visit & budget alerts
  const allAlerts = useMemo(
    () =>
      computeWorkspaceAlerts(
        workspace.projects,
        workspace.tasks,
        workspace.expenses,
        workspace.settings,
        workspace.visits,
        workspace.maintenanceProjects,
        workspace.workLogs,
        workspace.meetings,
        workspace.dailyTasks
      ),
    [
      workspace.projects,
      workspace.tasks,
      workspace.expenses,
      workspace.settings,
      workspace.visits,
      workspace.maintenanceProjects,
      workspace.workLogs,
      workspace.meetings,
      workspace.dailyTasks,
    ]
  );

  const visibleAlerts = useMemo(
    () =>
      allAlerts.filter((a) => !workspace.dismissedAlertIds.includes(a.id)),
    [allAlerts, workspace.dismissedAlertIds]
  );

  // Dispatch optional browser notifications for new critical alerts when enabled
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (
      !workspace.settings.browserNotificationsEnabled ||
      typeof Notification === 'undefined' ||
      Notification.permission !== 'granted'
    ) {
      return;
    }
    for (const alert of visibleAlerts) {
      if (alert.severity === 'critical' && !notifiedIdsRef.current.has(alert.id)) {
        notifiedIdsRef.current.add(alert.id);
        void showLocalNotificationSafe(alert.title, alert.detail, {
          projectId: alert.projectId,
          section: alert.projectId ? 'projects' : undefined,
        });
      }
    }
  }, [visibleAlerts, workspace.settings.browserNotificationsEnabled]);

  // Keep browser timezone offset synced in workspace settings when changed
  useEffect(() => {
    if (!localUser || localUser.role === 'viewer') return;
    if (dbLoadedForUserIdRef.current !== localUser.id) return;
    const tzOffset = new Date().getTimezoneOffset();
    if (workspace.settings.timezoneOffsetMinutes !== tzOffset) {
      setWorkspace((prev) => ({
        ...prev,
        settings: { ...prev.settings, timezoneOffsetMinutes: tzOffset },
      }));
    }
  }, [localUser, workspace.settings.timezoneOffsetMinutes]);

  // Check current browser Web Push subscription status
  useEffect(() => {
    let active = true;
    if (!localUser || !pushSupported) {
      setDevicePushSubscribed(false);
      return;
    }
    void getCurrentBrowserPushSubscription().then((sub) => {
      if (active) setDevicePushSubscribed(Boolean(sub));
    });
    return () => {
      active = false;
    };
  }, [localUser, pushSupported]);

  // Foreground reminder check while app is open (provides in-app toast & local notification fallback when push isn't subscribed)
  const firedForegroundRemindersRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!localUser) return;

    const checkDueReminders = () => {
      const now = new Date();
      const todayISO = getTodayISO();
      const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      const dayOfWeek = now.getDay();
      const nowMins = now.getHours() * 60 + now.getMinutes();

      const dueUpdates: Array<{ id: string; occKey: string; sentAt: string }> = [];

      for (const rem of workspace.reminders) {
        if (!rem.enabled) continue;
        if (!rem.remindDate || !rem.remindTime) continue;

        let occKey: string | null = null;
        if (rem.repeat === 'none') {
          if (
            (rem.remindDate === todayISO && nowHHMM >= rem.remindTime) ||
            rem.remindDate < todayISO
          ) {
            const sched = new Date(`${rem.remindDate}T${rem.remindTime}:00`);
            const diff = now.getTime() - sched.getTime();
            if (!Number.isNaN(diff) && diff >= 0 && diff <= 24 * 60 * 60 * 1000) {
              occKey = `${rem.remindDate}T${rem.remindTime}`;
            }
          }
        } else if (todayISO >= rem.remindDate && nowHHMM >= rem.remindTime) {
          const [rh, rm] = rem.remindTime.split(':').map(Number);
          const remMins = (rh || 0) * 60 + (rm || 0);
          if (nowMins - remMins <= 360) {
            if (rem.repeat === 'daily') {
              occKey = `${todayISO}T${rem.remindTime}`;
            } else if (rem.repeat === 'weekdays' && dayOfWeek >= 1 && dayOfWeek <= 5) {
              occKey = `${todayISO}T${rem.remindTime}`;
            } else if (rem.repeat === 'weekly') {
              const [y, m, d] = rem.remindDate.split('-').map(Number);
              const startDow = new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
              if (dayOfWeek === startDow) {
                occKey = `${todayISO}T${rem.remindTime}`;
              }
            }
          }
        }

        if (!occKey) continue;
        if (rem.lastSentKey === occKey) continue;

        const dedupeId = `${rem.id}:${occKey}`;
        if (firedForegroundRemindersRef.current.has(dedupeId)) continue;
        firedForegroundRemindersRef.current.add(dedupeId);

        const linkedTask = rem.taskId
          ? workspace.tasks.find((t) => t.id === rem.taskId)
          : undefined;
        if (rem.repeat === 'none' && linkedTask?.status === 'done') continue;

        const detail =
          rem.message.trim() ||
          (linkedTask ? `Task: ${linkedTask.title}` : `Scheduled for ${rem.remindTime}`);
        notifyInfo(`Reminder: ${rem.title}`, detail);

        if (!devicePushSubscribed) {
          void showLocalNotificationSafe(rem.title, detail, {
            reminderId: rem.id,
            taskId: rem.taskId,
            projectId: rem.projectId ?? linkedTask?.projectId,
            section: rem.projectId || linkedTask?.projectId ? 'projects' : rem.taskId ? 'tasks' : 'daily_tasks',
          });
          if (localUser.role !== 'viewer') {
            dueUpdates.push({
              id: rem.id,
              occKey,
              sentAt: now.toISOString(),
            });
          }
        }
      }

      // Automatic foreground reminders for upcoming meetings & customer visits while app is open
      if (workspace.settings.backgroundTaskRemindersEnabled) {
        const meetingLead = Math.max(5, workspace.settings.meetingLeadMinutes ?? 15);
        const visitLead = Math.max(5, workspace.settings.visitLeadMinutes ?? 30);

        if (workspace.settings.remindMeetingsEnabled !== false) {
          for (const m of workspace.meetings) {
            if (m.status !== 'scheduled' || m.meetingDate !== todayISO) continue;
            const [mh, mm] = m.startTime.split(':').map(Number);
            if (!Number.isFinite(mh) || !Number.isFinite(mm)) continue;
            const minsUntil = mh * 60 + mm - nowMins;
            if (minsUntil >= 0 && minsUntil <= meetingLead) {
              const fgKey = `auto:meeting:${m.id}:${todayISO}`;
              if (firedForegroundRemindersRef.current.has(fgKey)) continue;
              firedForegroundRemindersRef.current.add(fgKey);

              const title =
                minsUntil <= 1
                  ? `Meeting starting now: ${m.title}`
                  : `Meeting in ${minsUntil} min: ${m.title}`;
              const detail = `${m.startTime}${m.location ? ` · ${m.location}` : ''}`;
              notifyInfo(title, detail);
              if (!devicePushSubscribed) {
                void showLocalNotificationSafe(title, detail, {
                  section: 'daily_tasks',
                  projectId: m.projectId,
                });
              }
            }
          }
        }

        if (workspace.settings.remindVisitsEnabled !== false) {
          for (const v of workspace.visits) {
            if (v.status !== 'scheduled' || v.visitDate !== todayISO) continue;
            const [vh, vm] = v.visitTime.split(':').map(Number);
            if (!Number.isFinite(vh) || !Number.isFinite(vm)) continue;
            const minsUntil = vh * 60 + vm - nowMins;
            if (minsUntil >= 0 && minsUntil <= visitLead) {
              const fgKey = `auto:visit:${v.id}:${todayISO}`;
              if (firedForegroundRemindersRef.current.has(fgKey)) continue;
              firedForegroundRemindersRef.current.add(fgKey);

              const title =
                minsUntil <= 1
                  ? `Visit starting now: ${v.customerName}`
                  : `Visit in ${minsUntil} min: ${v.customerName}`;
              const detail = `${v.visitTime}${v.location ? ` · ${v.location}` : ''}`;
              notifyInfo(title, detail);
              if (!devicePushSubscribed) {
                void showLocalNotificationSafe(title, detail, {
                  section: 'visits',
                  projectId: v.projectId,
                });
              }
            }
          }
        }
      }

      if (dueUpdates.length > 0) {
        const updateMap = new Map(dueUpdates.map((u) => [u.id, u]));
        setWorkspace((prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) => {
            const u = updateMap.get(r.id);
            return u
              ? { ...r, lastSentKey: u.occKey, lastSentAt: u.sentAt }
              : r;
          }),
        }));
      }
    };

    checkDueReminders();
    const timer = window.setInterval(checkDueReminders, 20_000);
    return () => window.clearInterval(timer);
  }, [
    localUser,
    workspace.reminders,
    workspace.tasks,
    workspace.meetings,
    workspace.visits,
    workspace.settings.backgroundTaskRemindersEnabled,
    workspace.settings.remindMeetingsEnabled,
    workspace.settings.meetingLeadMinutes,
    workspace.settings.remindVisitsEnabled,
    workspace.settings.visitLeadMinutes,
    devicePushSubscribed,
    notifyInfo,
  ]);

  const externalSyncEnabled = workspace.settings.externalCalendarSyncEnabled;
  const googleConnected = externalSyncEnabled && Boolean(googleToken);
  const outlookConnected = externalSyncEnabled && Boolean(outlookSessionToken);

  const canAccessSection = useCallback(
    (section: WorkspaceSection) => {
      if (!localUser) return false;
      if (localUser.role === 'admin') return true;
      return localUser.allowedSections.includes(section);
    },
    [localUser]
  );

  const canOpenSettings = canAccessSection('settings');
  const canManageUsers = canAccessSection('users');
  const isReadOnly = localUser?.role === 'viewer';

  useEffect(() => {
    if (!localUser) return;
    if (!canAccessSection(activeSection)) {
      setActiveSection(localUser.allowedSections[0] ?? 'dashboard');
    }
  }, [localUser, activeSection, canAccessSection]);

  // Project CRUD
  const handleSaveProject = (
    data: Omit<Project, 'id' | 'createdAt'>,
    existingId?: string
  ) => {
    if (existingId) {
      setWorkspace((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === existingId ? { ...p, ...data } : p
        ),
      }));
      notifySuccess('Project updated', `${data.code} · ${data.name}`);
    } else {
      const newProject: Project = {
        ...data,
        id: createId('proj'),
        createdAt: new Date().toISOString(),
      };
      setWorkspace((prev) => ({
        ...prev,
        projects: [newProject, ...prev.projects],
      }));
      setSelectedProjectId(newProject.id);
      notifySuccess('Project created', `${newProject.code} · ${newProject.name}`);
    }
  };

  const handleUpdateProjectBudget = (
    projectId: string,
    data: { budgetLimit: number }
  ) => {
    const target = workspace.projects.find((p) => p.id === projectId);
    if (!target) return;
    const budgetLimit = Math.max(0, Math.round(Number(data.budgetLimit) || 0));
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              budgetLimit,
              budgetTransport: 0,
              budgetLabour: 0,
            }
          : p
      ),
    }));
    notifySuccess(
      'Project budget updated',
      `${target.code} · ${formatCurrency(budgetLimit)}`
    );
  };

  const handleUpdateProjectMandayBudget = (
    projectId: string,
    data: {
      mandaysAsBudgetEnabled: boolean;
      mandaysBudgetAllocationId?: string;
      mandaysUnitCost: number;
    }
  ) => {
    const target = workspace.projects.find((p) => p.id === projectId);
    if (!target) return;
    const enabled = Boolean(data.mandaysAsBudgetEnabled);
    const validAllocId =
      data.mandaysBudgetAllocationId &&
      workspace.projectBudgetAllocations.some(
        (a) => a.id === data.mandaysBudgetAllocationId && a.projectId === projectId
      )
        ? data.mandaysBudgetAllocationId
        : undefined;
    const unitCost = Math.max(0, Math.round(Number(data.mandaysUnitCost) || 0));

    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              mandaysAsBudgetEnabled: enabled,
              mandaysBudgetAllocationId: validAllocId,
              mandaysUnitCost: unitCost,
            }
          : p
      ),
    }));

    const allocName = validAllocId
      ? workspace.projectBudgetAllocations.find((a) => a.id === validAllocId)?.name ??
        'Unallocation'
      : 'Unallocation';
    notifySuccess(
      enabled ? 'Mandays budget usage updated' : 'Mandays budget usage disabled',
      enabled
        ? `${target.code} · ${formatCurrency(unitCost)}/md -> ${allocName}`
        : `${target.code} · ${target.name}`
    );
  };

  const handleToggleArchiveProject = (project: Project) => {
    const nextStatus = project.status === 'archived' ? 'active' : 'archived';
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === project.id ? { ...p, status: nextStatus } : p
      ),
    }));
    notifySuccess(
      nextStatus === 'archived' ? 'Project archived' : 'Project restored',
      `${project.code} · ${project.name}`
    );
  };

  const handleDeleteProject = (project: Project) => {
    const linkedTasks = workspace.tasks.filter((t) => t.projectId === project.id).length;
    const linkedExpenses = workspace.expenses.filter((e) => e.projectId === project.id).length;
    const linkedVisits = workspace.visits.filter((v) => v.projectId === project.id).length;
    const linkedSummary = [
      linkedTasks > 0 ? `${linkedTasks} task${linkedTasks === 1 ? '' : 's'}` : '',
      linkedExpenses > 0
        ? `${linkedExpenses} expense${linkedExpenses === 1 ? '' : 's'}`
        : '',
      linkedVisits > 0 ? `${linkedVisits} visit${linkedVisits === 1 ? '' : 's'}` : '',
    ].filter(Boolean);

    setDeleteConfirmRequest({
      title: 'Delete Project?',
      itemName: `${project.code} · ${project.name}`,
      description:
        linkedSummary.length > 0
          ? `Deleting this project will permanently remove the project along with ${linkedSummary.join(', ')}. Any linked work logs will remain unlinked.`
          : 'Deleting this project will permanently remove it from your workspace.',
      confirmLabel: 'Delete Project',
      onConfirm: () => {
        setWorkspace((prev) => ({
          ...prev,
          projects: prev.projects.filter((p) => p.id !== project.id),
          projectTaskCategories: prev.projectTaskCategories.filter(
            (c) => c.projectId !== project.id
          ),
          projectBudgetAllocations: prev.projectBudgetAllocations.filter(
            (b) => b.projectId !== project.id
          ),
          tasks: prev.tasks.filter((t) => t.projectId !== project.id),
          expenses: prev.expenses.filter((e) => e.projectId !== project.id),
          visits: prev.visits.filter((v) => v.projectId !== project.id),
          workLogs: prev.workLogs.map((l) =>
            l.projectId === project.id ? { ...l, projectId: undefined } : l
          ),
          meetings: prev.meetings.map((m) =>
            m.projectId === project.id ? { ...m, projectId: undefined } : m
          ),
        }));
        if (selectedProjectId === project.id) {
          setSelectedProjectId(null);
        }
        notifySuccess('Project deleted', `${project.code} · ${project.name}`);
      },
    });
  };

  // Project Category CRUD
  const handleAddProjectCategory = (
    data: Omit<ProjectCategory, 'id' | 'createdAt'>
  ) => {
    const cleanName = data.name.trim();
    if (!cleanName) return;
    const baseSlug =
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 32) || 'category';
    let candidateId = baseSlug;
    let suffix = 2;
    const existingIds = new Set(workspace.projectCategories.map((c) => c.id));
    while (existingIds.has(candidateId) || candidateId === 'all' || candidateId === 'fulltime_maintenance') {
      candidateId = `${baseSlug}_${suffix++}`;
    }
    const cleanPrefix =
      data.codePrefix
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 12) ||
      cleanName
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 3)
        .toUpperCase() ||
      'CAT';

    const newCategory: ProjectCategory = {
      id: candidateId,
      name: cleanName,
      codePrefix: cleanPrefix,
      color: data.color || '#2563eb',
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({
      ...prev,
      projectCategories: [...prev.projectCategories, newCategory],
    }));
    notifySuccess('Project category added', `${newCategory.name} (${newCategory.codePrefix})`);
  };

  const handleUpdateProjectCategory = (
    id: string,
    data: Omit<ProjectCategory, 'id' | 'createdAt'>
  ) => {
    const cleanName = data.name.trim();
    if (!cleanName) return;
    const cleanPrefix =
      data.codePrefix
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 12) ||
      cleanName
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 3)
        .toUpperCase() ||
      'CAT';
    setWorkspace((prev) => ({
      ...prev,
      projectCategories: prev.projectCategories.map((c) =>
        c.id === id
          ? {
              ...c,
              name: cleanName,
              codePrefix: cleanPrefix,
              color: data.color || c.color,
            }
          : c
      ),
    }));
    notifySuccess('Project category updated', `${cleanName} (${cleanPrefix})`);
  };

  const handleDeleteProjectCategory = (cat: ProjectCategory) => {
    if (workspace.projectCategories.length <= 1) {
      notifyError('Cannot delete category', 'At least one project category is required.');
      return;
    }
    const fallbackCat = workspace.projectCategories.find((c) => c.id !== cat.id);
    if (!fallbackCat) return;
    const linkedProjects = workspace.projects.filter((p) => p.track === cat.id).length;

    setDeleteConfirmRequest({
      title: 'Delete Project Category?',
      itemName: `${cat.name} (${cat.codePrefix})`,
      description:
        linkedProjects > 0
          ? `${linkedProjects} project${linkedProjects === 1 ? '' : 's'} currently use this category and will be reassigned to "${fallbackCat.name}".`
          : 'This will remove the category from your workspace settings.',
      confirmLabel: 'Delete Category',
      onConfirm: () => {
        setWorkspace((prev) => ({
          ...prev,
          projectCategories: prev.projectCategories.filter((c) => c.id !== cat.id),
          projects: prev.projects.map((p) =>
            p.track === cat.id ? { ...p, track: fallbackCat.id } : p
          ),
        }));
        notifySuccess('Project category deleted', cat.name);
      },
    });
  };

  // Project-Level Task Category CRUD & Templates
  const handleAddProjectTaskCategory = (
    projectId: string,
    data: { name: string; color: string }
  ) => {
    const cleanName = data.name.trim();
    if (!cleanName) return;
    const duplicate = workspace.projectTaskCategories.some(
      (c) =>
        c.projectId === projectId &&
        c.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      notifyError(
        'Duplicate task category',
        `"${cleanName}" already exists in this project.`
      );
      return;
    }
    const newCat: ProjectTaskCategory = {
      id: createId('tcat'),
      projectId,
      name: cleanName,
      color: data.color || '#2563eb',
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({
      ...prev,
      projectTaskCategories: [...prev.projectTaskCategories, newCat],
    }));
    notifySuccess('Task category added', cleanName);
  };

  const handleUpdateProjectTaskCategory = (
    id: string,
    data: { name: string; color: string }
  ) => {
    const cleanName = data.name.trim();
    if (!cleanName) return;
    const target = workspace.projectTaskCategories.find((c) => c.id === id);
    if (!target) return;
    const duplicate = workspace.projectTaskCategories.some(
      (c) =>
        c.id !== id &&
        c.projectId === target.projectId &&
        c.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      notifyError(
        'Duplicate task category',
        `"${cleanName}" already exists in this project.`
      );
      return;
    }
    setWorkspace((prev) => ({
      ...prev,
      projectTaskCategories: prev.projectTaskCategories.map((c) =>
        c.id === id
          ? {
              ...c,
              name: cleanName,
              color: data.color || c.color,
            }
          : c
      ),
    }));
    notifySuccess('Task category updated', cleanName);
  };

  const handleDeleteProjectTaskCategory = (cat: ProjectTaskCategory) => {
    const linkedTasks = workspace.tasks.filter(
      (t) => t.taskCategoryId === cat.id
    ).length;
    const linkedLogs = workspace.workLogs.filter(
      (l) => l.taskCategoryId === cat.id
    ).length;
    const affectedParts = [
      linkedTasks > 0
        ? `${linkedTasks} task${linkedTasks === 1 ? '' : 's'}`
        : '',
      linkedLogs > 0
        ? `${linkedLogs} work log${linkedLogs === 1 ? '' : 's'}`
        : '',
    ].filter(Boolean);
    setDeleteConfirmRequest({
      title: 'Delete Task Category?',
      itemName: cat.name,
      description:
        affectedParts.length > 0
          ? `${affectedParts.join(' and ')} currently assigned to "${cat.name}" will become Uncategorized.`
          : 'This will remove the task category from this project.',
      confirmLabel: 'Delete Category',
      onConfirm: () => {
        setWorkspace((prev) => ({
          ...prev,
          projectTaskCategories: prev.projectTaskCategories.filter(
            (c) => c.id !== cat.id
          ),
          tasks: prev.tasks.map((t) =>
            t.taskCategoryId === cat.id ? { ...t, taskCategoryId: undefined } : t
          ),
          workLogs: prev.workLogs.map((l) =>
            l.taskCategoryId === cat.id ? { ...l, taskCategoryId: undefined } : l
          ),
        }));
        notifySuccess('Task category deleted', cat.name);
      },
    });
  };

  const handleApplyTaskCategoryTemplate = (
    projectId: string,
    template: TaskCategoryTemplate
  ) => {
    const existingNames = new Set(
      workspace.projectTaskCategories
        .filter((c) => c.projectId === projectId)
        .map((c) => c.name.trim().toLowerCase())
    );
    const now = new Date().toISOString();
    const toAdd: ProjectTaskCategory[] = [];
    for (const item of template.categories) {
      const cleanName = item.name.trim();
      if (!cleanName) continue;
      const key = cleanName.toLowerCase();
      if (existingNames.has(key)) continue;
      existingNames.add(key);
      toAdd.push({
        id: createId('tcat'),
        projectId,
        name: cleanName,
        color: item.color || '#2563eb',
        createdAt: now,
      });
    }
    if (toAdd.length === 0) {
      notifyInfo(
        'No new categories added',
        `All categories from "${template.name}" already exist in this project.`
      );
      return;
    }
    setWorkspace((prev) => ({
      ...prev,
      projectTaskCategories: [...prev.projectTaskCategories, ...toAdd],
    }));
    notifySuccess(
      'Template applied',
      `Added ${toAdd.length} task categor${toAdd.length === 1 ? 'y' : 'ies'} from "${template.name}"`
    );
  };

  const handleAddTaskCategoryTemplate = (
    data: Omit<TaskCategoryTemplate, 'id' | 'createdAt'>
  ) => {
    const cleanName = data.name.trim();
    if (!cleanName) return;
    const cleanItems = data.categories
      .map((item) => ({
        name: item.name.trim(),
        color: item.color || '#2563eb',
      }))
      .filter((item) => item.name.length > 0);
    if (cleanItems.length === 0) return;
    const newTpl: TaskCategoryTemplate = {
      id: createId('tpl'),
      name: cleanName,
      description: data.description?.trim() ?? '',
      categories: cleanItems,
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({
      ...prev,
      taskCategoryTemplates: [...prev.taskCategoryTemplates, newTpl],
    }));
    notifySuccess(
      'Task template created',
      `${newTpl.name} (${newTpl.categories.length} categories)`
    );
  };

  const handleUpdateTaskCategoryTemplate = (
    id: string,
    data: Omit<TaskCategoryTemplate, 'id' | 'createdAt'>
  ) => {
    const cleanName = data.name.trim();
    if (!cleanName) return;
    const cleanItems = data.categories
      .map((item) => ({
        name: item.name.trim(),
        color: item.color || '#2563eb',
      }))
      .filter((item) => item.name.length > 0);
    if (cleanItems.length === 0) return;
    setWorkspace((prev) => ({
      ...prev,
      taskCategoryTemplates: prev.taskCategoryTemplates.map((tpl) =>
        tpl.id === id
          ? {
              ...tpl,
              name: cleanName,
              description: data.description?.trim() ?? '',
              categories: cleanItems,
            }
          : tpl
      ),
    }));
    notifySuccess('Task template updated', cleanName);
  };

  const handleDeleteTaskCategoryTemplate = (tpl: TaskCategoryTemplate) => {
    setDeleteConfirmRequest({
      title: 'Delete Task Category Template?',
      itemName: tpl.name,
      description:
        'Deleting this template removes it from Settings. Existing categories already applied to projects will remain intact.',
      confirmLabel: 'Delete Template',
      onConfirm: () => {
        setWorkspace((prev) => ({
          ...prev,
          taskCategoryTemplates: prev.taskCategoryTemplates.filter(
            (t) => t.id !== tpl.id
          ),
        }));
        notifySuccess('Task template deleted', tpl.name);
      },
    });
  };

  // Maintenance Project CRUD
  const handleAddMaintenanceProject = (
    data: Omit<MaintenanceProject, 'id' | 'createdAt'>
  ) => {
    const nextNum = workspace.maintenanceProjects.length + 1;
    const newMnt: MaintenanceProject = {
      ...data,
      code: data.code.trim() || `MNT-${String(nextNum).padStart(2, '0')}`,
      id: createId('mnt'),
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({
      ...prev,
      maintenanceProjects: [newMnt, ...prev.maintenanceProjects],
    }));
    notifySuccess('Maintenance project added', `${newMnt.code} · ${newMnt.name}`);
  };

  const handleUpdateMaintenanceProject = (
    id: string,
    data: Omit<MaintenanceProject, 'id' | 'createdAt'>
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      maintenanceProjects: prev.maintenanceProjects.map((m) =>
        m.id === id ? { ...m, ...data } : m
      ),
    }));
    notifySuccess('Maintenance project updated', `${data.code} · ${data.name}`);
  };

  const handleDeleteMaintenanceProject = (mnt: MaintenanceProject) => {
    const linkedTasks = workspace.tasks.filter(
      (t) => t.maintenanceProjectId === mnt.id
    ).length;
    setDeleteConfirmRequest({
      title: 'Delete Maintenance Project?',
      itemName: `${mnt.code} · ${mnt.name}`,
      description:
        linkedTasks > 0
          ? `Deleting this maintenance project will also remove ${linkedTasks} linked task${linkedTasks === 1 ? '' : 's'}. Any linked work logs will remain unlinked.`
          : 'Deleting this maintenance project will remove it from your settings list. Any linked work logs will remain unlinked.',
      confirmLabel: 'Delete Maintenance Project',
      onConfirm: () => {
        setWorkspace((prev) => ({
          ...prev,
          maintenanceProjects: prev.maintenanceProjects.filter(
            (m) => m.id !== mnt.id
          ),
          tasks: prev.tasks.filter((t) => t.maintenanceProjectId !== mnt.id),
          workLogs: prev.workLogs.map((l) =>
            l.maintenanceProjectId === mnt.id
              ? { ...l, maintenanceProjectId: undefined }
              : l
          ),
          meetings: prev.meetings.map((m) =>
            m.maintenanceProjectId === mnt.id
              ? { ...m, maintenanceProjectId: undefined }
              : m
          ),
        }));
        notifySuccess('Maintenance project deleted', `${mnt.code} · ${mnt.name}`);
      },
    });
  };

  // Task CRUD + Google & Outlook Calendar Sync
  const syncCreateTaskToGoogle = async (task: Task) => {
    if (!workspace.settings.externalCalendarSyncEnabled || !task.deadlineDate) return;
    const token = getAccessToken();
    if (!token) return;
    const project = task.projectId
      ? workspace.projects.find((p) => p.id === task.projectId)
      : undefined;
    const maintenanceProject = task.maintenanceProjectId
      ? workspace.maintenanceProjects.find((m) => m.id === task.maintenanceProjectId)
      : undefined;
    try {
      const created = await createDeadlineCalendarEvent(
        token,
        task,
        project,
        maintenanceProject
      );
      setWorkspace((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === task.id
            ? {
                ...t,
                googleEventId: created.id,
                googleSyncedAt: new Date().toISOString(),
              }
            : t
        ),
      }));
      setCalendarStatusMessage(
        `Synced deadline "${task.title}" (${task.deadlineDate}) to Google Calendar.`
      );
      await fetchGoogleMonthEvents(token);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Calendar create failed';
      if (msg === 'GOOGLE_AUTH_EXPIRED') {
        setGoogleToken(null);
        setCalendarStatusMessage('Google Calendar session expired. Please sign in again.');
      } else {
        setCalendarStatusMessage(`Could not sync "${task.title}": ${msg}`);
      }
    }
  };

  const syncCreateTaskToOutlook = async (task: Task) => {
    if (!workspace.settings.externalCalendarSyncEnabled || !task.deadlineDate) return;
    const sessionToken = getOutlookSessionToken();
    if (!sessionToken) return;
    const project = task.projectId
      ? workspace.projects.find((p) => p.id === task.projectId)
      : undefined;
    const maintenanceProject = task.maintenanceProjectId
      ? workspace.maintenanceProjects.find((m) => m.id === task.maintenanceProjectId)
      : undefined;
    try {
      const created = await createDeadlineOutlookEvent(
        sessionToken,
        task,
        project,
        maintenanceProject
      );
      setWorkspace((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === task.id
            ? {
                ...t,
                outlookEventId: created.id,
                outlookSyncedAt: new Date().toISOString(),
              }
            : t
        ),
      }));
      setCalendarStatusMessage(
        `Synced deadline "${task.title}" (${task.deadlineDate}) to Outlook Calendar.`
      );
      await fetchOutlookMonthEvents(sessionToken);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Outlook create failed';
      if (msg === 'OUTLOOK_AUTH_EXPIRED') {
        setOutlookSession(null, null);
        setOutlookSessionToken(null);
        setOutlookUser(null);
        setCalendarStatusMessage('Outlook session expired. Please sign in again.');
      } else {
        setCalendarStatusMessage(`Could not sync "${task.title}" to Outlook: ${msg}`);
      }
    }
  };

  const handleSaveTask = (
    data: Omit<Task, 'id' | 'createdAt'>,
    options: { existingTask?: Task; syncToGoogle: boolean; syncToOutlook: boolean }
  ) => {
    const project = data.projectId
      ? workspace.projects.find((p) => p.id === data.projectId)
      : undefined;
    const maintenanceProject = data.maintenanceProjectId
      ? workspace.maintenanceProjects.find((m) => m.id === data.maintenanceProjectId)
      : undefined;
    const projectLabel = project
      ? project.name
      : maintenanceProject
        ? `${maintenanceProject.code} · ${maintenanceProject.name}`
        : 'Project';

    if (options.existingTask) {
      const updatedTask: Task = {
        ...options.existingTask,
        ...data,
      };
      setWorkspace((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === updatedTask.id ? updatedTask : t)),
      }));
      notifySuccess('Task updated', updatedTask.title);

      if (!workspace.settings.externalCalendarSyncEnabled) return;

      // Google Calendar sync
      const googleAccess = getAccessToken();
      if (googleAccess) {
        if (!updatedTask.deadlineDate && updatedTask.googleEventId) {
          const eventId = updatedTask.googleEventId;
          enqueueCalendarConfirm({
            type: 'delete',
            provider: 'google',
            taskTitle: updatedTask.title,
            eventId,
            description: `Deadline date was cleared for "${updatedTask.title}" (${projectLabel}). Remove the linked Google Calendar deadline event?`,
            onConfirm: async () => {
              try {
                await deleteDeadlineCalendarEvent(googleAccess, eventId);
                setWorkspace((prev) => ({
                  ...prev,
                  tasks: prev.tasks.map((t) =>
                    t.id === updatedTask.id
                      ? { ...t, googleEventId: undefined, googleSyncedAt: undefined }
                      : t
                  ),
                }));
                setCalendarStatusMessage(
                  `Removed Google Calendar event for "${updatedTask.title}".`
                );
                await fetchGoogleMonthEvents(googleAccess);
              } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : 'Delete failed';
                if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
                setCalendarStatusMessage(`Google Calendar delete error: ${msg}`);
              }
            },
          });
        } else if (options.syncToGoogle && updatedTask.deadlineDate) {
          if (updatedTask.googleEventId) {
            const eventId = updatedTask.googleEventId;
            enqueueCalendarConfirm({
              type: 'update',
              provider: 'google',
              taskTitle: updatedTask.title,
              eventId,
              description: `Update the existing Google Calendar deadline event to ${updatedTask.deadlineDate} for "${updatedTask.title}" (${projectLabel}).`,
              onConfirm: async () => {
                try {
                  await updateDeadlineCalendarEvent(
                    googleAccess,
                    eventId,
                    updatedTask,
                    project,
                    maintenanceProject
                  );
                  setWorkspace((prev) => ({
                    ...prev,
                    tasks: prev.tasks.map((t) =>
                      t.id === updatedTask.id
                        ? { ...t, googleSyncedAt: new Date().toISOString() }
                        : t
                    ),
                  }));
                  setCalendarStatusMessage(
                    `Updated Google Calendar event for "${updatedTask.title}".`
                  );
                  await fetchGoogleMonthEvents(googleAccess);
                } catch (err: unknown) {
                  const msg = err instanceof Error ? err.message : 'Update failed';
                  if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
                  setCalendarStatusMessage(`Google Calendar update error: ${msg}`);
                }
              },
            });
          } else {
            void syncCreateTaskToGoogle(updatedTask);
          }
        }
      }

      // Outlook Calendar sync
      const outlookToken = getOutlookSessionToken();
      if (outlookToken) {
        if (!updatedTask.deadlineDate && updatedTask.outlookEventId) {
          const eventId = updatedTask.outlookEventId;
          enqueueCalendarConfirm({
            type: 'delete',
            provider: 'outlook',
            taskTitle: updatedTask.title,
            eventId,
            description: `Deadline date was cleared for "${updatedTask.title}" (${projectLabel}). Remove the linked Outlook Calendar deadline event?`,
            onConfirm: async () => {
              try {
                await deleteOutlookEvent(outlookToken, eventId);
                setWorkspace((prev) => ({
                  ...prev,
                  tasks: prev.tasks.map((t) =>
                    t.id === updatedTask.id
                      ? { ...t, outlookEventId: undefined, outlookSyncedAt: undefined }
                      : t
                  ),
                }));
                setCalendarStatusMessage(
                  `Removed Outlook Calendar event for "${updatedTask.title}".`
                );
                await fetchOutlookMonthEvents(outlookToken);
              } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : 'Outlook delete failed';
                if (msg === 'OUTLOOK_AUTH_EXPIRED') {
                  setOutlookSession(null, null);
                  setOutlookSessionToken(null);
                  setOutlookUser(null);
                }
                setCalendarStatusMessage(`Outlook Calendar delete error: ${msg}`);
              }
            },
          });
        } else if (options.syncToOutlook && updatedTask.deadlineDate) {
          if (updatedTask.outlookEventId) {
            const eventId = updatedTask.outlookEventId;
            enqueueCalendarConfirm({
              type: 'update',
              provider: 'outlook',
              taskTitle: updatedTask.title,
              eventId,
              description: `Update the existing Outlook Calendar deadline event to ${updatedTask.deadlineDate} for "${updatedTask.title}" (${projectLabel}).`,
              onConfirm: async () => {
                try {
                  await updateDeadlineOutlookEvent(
                    outlookToken,
                    eventId,
                    updatedTask,
                    project,
                    maintenanceProject
                  );
                  setWorkspace((prev) => ({
                    ...prev,
                    tasks: prev.tasks.map((t) =>
                      t.id === updatedTask.id
                        ? { ...t, outlookSyncedAt: new Date().toISOString() }
                        : t
                    ),
                  }));
                  setCalendarStatusMessage(
                    `Updated Outlook Calendar event for "${updatedTask.title}".`
                  );
                  await fetchOutlookMonthEvents(outlookToken);
                } catch (err: unknown) {
                  const msg = err instanceof Error ? err.message : 'Outlook update failed';
                  if (msg === 'OUTLOOK_AUTH_EXPIRED') {
                    setOutlookSession(null, null);
                    setOutlookSessionToken(null);
                    setOutlookUser(null);
                  }
                  setCalendarStatusMessage(`Outlook Calendar update error: ${msg}`);
                }
              },
            });
          } else {
            void syncCreateTaskToOutlook(updatedTask);
          }
        }
      }
    } else {
      const newTask: Task = {
        ...data,
        id: createId('task'),
        createdAt: new Date().toISOString(),
      };
      setWorkspace((prev) => ({
        ...prev,
        tasks: [newTask, ...prev.tasks],
      }));
      notifySuccess('Task created', newTask.title);
      if (
        workspace.settings.externalCalendarSyncEnabled &&
        options.syncToGoogle &&
        newTask.deadlineDate &&
        getAccessToken()
      ) {
        void syncCreateTaskToGoogle(newTask);
      }
      if (
        workspace.settings.externalCalendarSyncEnabled &&
        options.syncToOutlook &&
        newTask.deadlineDate &&
        getOutlookSessionToken()
      ) {
        void syncCreateTaskToOutlook(newTask);
      }
    }
  };

  const handleDeleteTask = (task: Task) => {
    const googleAccess = workspace.settings.externalCalendarSyncEnabled
      ? getAccessToken()
      : null;
    const outlookToken = workspace.settings.externalCalendarSyncEnabled
      ? getOutlookSessionToken()
      : null;
    const hasGoogle = Boolean(task.googleEventId && googleAccess);
    const hasOutlook = Boolean(task.outlookEventId && outlookToken);

    if (!hasGoogle && !hasOutlook) {
      const project = task.projectId
        ? workspace.projects.find((p) => p.id === task.projectId)
        : undefined;
      const maintenanceProject = task.maintenanceProjectId
        ? workspace.maintenanceProjects.find((m) => m.id === task.maintenanceProjectId)
        : undefined;
      setDeleteConfirmRequest({
        title: 'Delete Task?',
        itemName: task.title,
        description: project
          ? `Remove this task from ${project.code} (${project.name})?`
          : maintenanceProject
            ? `Remove this task from ${maintenanceProject.code} (${maintenanceProject.name})?`
            : 'Remove this task from your workspace?',
        confirmLabel: 'Delete Task',
        onConfirm: () => {
          setWorkspace((prev) => ({
            ...prev,
            tasks: prev.tasks.filter((t) => t.id !== task.id),
          }));
          notifySuccess('Task deleted', task.title);
        },
      });
      return;
    }

    if (hasGoogle && googleAccess && task.googleEventId) {
      const eventId = task.googleEventId;
      enqueueCalendarConfirm({
        type: 'delete',
        provider: 'google',
        taskTitle: task.title,
        eventId,
        description: `This task is linked to a Google Calendar deadline event (${task.deadlineDate}). Confirming will delete the event from your Google Calendar${hasOutlook ? '' : ' and remove the task'}.`,
        onConfirm: async () => {
          try {
            await deleteDeadlineCalendarEvent(googleAccess, eventId);
            setWorkspace((prev) => ({
              ...prev,
              tasks: hasOutlook
                ? prev.tasks.map((t) =>
                    t.id === task.id
                      ? { ...t, googleEventId: undefined, googleSyncedAt: undefined }
                      : t
                  )
                : prev.tasks.filter((t) => t.id !== task.id),
            }));
            setCalendarStatusMessage(
              `Removed "${task.title}" from Google Calendar.`
            );
            notifySuccess(
              hasOutlook ? 'Google Calendar event removed' : 'Task deleted',
              task.title
            );
            await fetchGoogleMonthEvents(googleAccess);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Delete failed';
            if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
            setCalendarStatusMessage(`Google Calendar delete error: ${msg}`);
            notifyError('Google Calendar delete failed', msg);
          }
        },
      });
    }

    if (hasOutlook && outlookToken && task.outlookEventId) {
      const eventId = task.outlookEventId;
      enqueueCalendarConfirm({
        type: 'delete',
        provider: 'outlook',
        taskTitle: task.title,
        eventId,
        description: `This task is linked to an Outlook Calendar deadline event (${task.deadlineDate}). Confirming will remove the task and delete the event from your Outlook Calendar.`,
        onConfirm: async () => {
          try {
            await deleteOutlookEvent(outlookToken, eventId);
            setWorkspace((prev) => ({
              ...prev,
              tasks: prev.tasks.filter((t) => t.id !== task.id),
            }));
            setCalendarStatusMessage(
              `Deleted task and removed "${task.title}" from Outlook Calendar.`
            );
            notifySuccess('Task deleted', task.title);
            await fetchOutlookMonthEvents(outlookToken);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Outlook delete failed';
            if (msg === 'OUTLOOK_AUTH_EXPIRED') {
              setOutlookSession(null, null);
              setOutlookSessionToken(null);
              setOutlookUser(null);
            }
            setCalendarStatusMessage(`Outlook Calendar delete error: ${msg}`);
            notifyError('Outlook Calendar delete failed', msg);
          }
        },
      });
    }
  };

  const handleToggleTaskStatus = (task: Task, nextStatus: TaskStatus) => {
    setWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === task.id
          ? {
              ...t,
              status: nextStatus,
              completedAt: nextStatus === 'done' ? getTodayISO() : undefined,
            }
          : t
      ),
    }));
    notifySuccess(
      'Task status updated',
      `"${task.title}" → ${taskStatusLabel(nextStatus)}`
    );
  };

  const handleQuickCreateTask = (data: Omit<Task, 'id' | 'createdAt'>) => {
    if (isReadOnly) return;
    handleSaveTask(data, {
      syncToGoogle:
        workspace.settings.externalCalendarSyncEnabled &&
        Boolean(getAccessToken()) &&
        workspace.settings.autoSyncGoogleCalendar,
      syncToOutlook:
        workspace.settings.externalCalendarSyncEnabled &&
        Boolean(getOutlookSessionToken()) &&
        workspace.settings.autoSyncOutlookCalendar,
    });
  };

  const handleQuickUpdateTask = (
    task: Task,
    updates: Partial<
      Pick<
        Task,
        'status' | 'priority' | 'planDate' | 'planDates' | 'deadlineDate' | 'taskCategoryId'
      >
    >,
    toastOptions?: { title?: string; detail?: string }
  ) => {
    if (isReadOnly) return;
    const nextStatus = updates.status ?? task.status;
    let nextPlanDates = Array.isArray(task.planDates)
      ? task.planDates
      : task.planDate
        ? [task.planDate]
        : [];
    if (updates.planDates !== undefined) {
      nextPlanDates = Array.from(
        new Set(
          updates.planDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
        )
      ).sort((a, b) => a.localeCompare(b));
    } else if (updates.planDate !== undefined) {
      nextPlanDates =
        updates.planDate && /^\d{4}-\d{2}-\d{2}$/.test(updates.planDate)
          ? [updates.planDate]
          : [];
    }
    const nextPlanDate = nextPlanDates[0] ?? '';
    const nextDeadlineDate = updates.deadlineDate ?? task.deadlineDate;
    const deadlineChanged = nextDeadlineDate !== task.deadlineDate;

    const updatedTask: Task = {
      ...task,
      ...updates,
      planDate: nextPlanDate,
      planDates: nextPlanDates,
      deadlineDate: nextDeadlineDate,
      completedAt:
        nextStatus === 'done' ? task.completedAt || getTodayISO() : undefined,
    };

    setWorkspace((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === task.id ? updatedTask : t)),
    }));
    notifySuccess(
      toastOptions?.title ?? 'Task updated',
      toastOptions?.detail ?? updatedTask.title
    );

    if (deadlineChanged && workspace.settings.externalCalendarSyncEnabled) {
      const project = updatedTask.projectId
        ? workspace.projects.find((p) => p.id === updatedTask.projectId)
        : undefined;
      const maintenanceProject = updatedTask.maintenanceProjectId
        ? workspace.maintenanceProjects.find(
            (m) => m.id === updatedTask.maintenanceProjectId
          )
        : undefined;
      const projectLabel = project
        ? project.name
        : maintenanceProject
          ? `${maintenanceProject.code} · ${maintenanceProject.name}`
          : 'Project';
      const googleAccess = getAccessToken();
      if (updatedTask.googleEventId && googleAccess) {
        const eventId = updatedTask.googleEventId;
        if (!updatedTask.deadlineDate) {
          enqueueCalendarConfirm({
            type: 'delete',
            provider: 'google',
            taskTitle: updatedTask.title,
            eventId,
            description: `Deadline date was cleared for "${updatedTask.title}" (${projectLabel}). Remove the linked Google Calendar deadline event?`,
            onConfirm: async () => {
              try {
                await deleteDeadlineCalendarEvent(googleAccess, eventId);
                setWorkspace((prev) => ({
                  ...prev,
                  tasks: prev.tasks.map((t) =>
                    t.id === updatedTask.id
                      ? { ...t, googleEventId: undefined, googleSyncedAt: undefined }
                      : t
                  ),
                }));
                setCalendarStatusMessage(
                  `Removed Google Calendar event for "${updatedTask.title}".`
                );
                await fetchGoogleMonthEvents(googleAccess);
              } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : 'Delete failed';
                if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
                setCalendarStatusMessage(`Google Calendar delete error: ${msg}`);
              }
            },
          });
        } else {
          enqueueCalendarConfirm({
            type: 'update',
            provider: 'google',
            taskTitle: updatedTask.title,
            eventId,
            description: `Update the existing Google Calendar deadline event to ${updatedTask.deadlineDate} for "${updatedTask.title}" (${projectLabel}).`,
            onConfirm: async () => {
              try {
                await updateDeadlineCalendarEvent(
                  googleAccess,
                  eventId,
                  updatedTask,
                  project,
                  maintenanceProject
                );
                setWorkspace((prev) => ({
                  ...prev,
                  tasks: prev.tasks.map((t) =>
                    t.id === updatedTask.id
                      ? { ...t, googleSyncedAt: new Date().toISOString() }
                      : t
                  ),
                }));
                setCalendarStatusMessage(
                  `Updated Google Calendar event for "${updatedTask.title}".`
                );
                await fetchGoogleMonthEvents(googleAccess);
              } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : 'Update failed';
                if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
                setCalendarStatusMessage(`Google Calendar update error: ${msg}`);
              }
            },
          });
        }
      }

      const outlookToken = getOutlookSessionToken();
      if (updatedTask.outlookEventId && outlookToken) {
        const eventId = updatedTask.outlookEventId;
        if (!updatedTask.deadlineDate) {
          enqueueCalendarConfirm({
            type: 'delete',
            provider: 'outlook',
            taskTitle: updatedTask.title,
            eventId,
            description: `Deadline date was cleared for "${updatedTask.title}" (${projectLabel}). Remove the linked Outlook Calendar deadline event?`,
            onConfirm: async () => {
              try {
                await deleteOutlookEvent(outlookToken, eventId);
                setWorkspace((prev) => ({
                  ...prev,
                  tasks: prev.tasks.map((t) =>
                    t.id === updatedTask.id
                      ? { ...t, outlookEventId: undefined, outlookSyncedAt: undefined }
                      : t
                  ),
                }));
                setCalendarStatusMessage(
                  `Removed Outlook Calendar event for "${updatedTask.title}".`
                );
                await fetchOutlookMonthEvents(outlookToken);
              } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : 'Outlook delete failed';
                if (msg === 'OUTLOOK_AUTH_EXPIRED') {
                  setOutlookSession(null, null);
                  setOutlookSessionToken(null);
                  setOutlookUser(null);
                }
                setCalendarStatusMessage(`Outlook Calendar delete error: ${msg}`);
              }
            },
          });
        } else {
          enqueueCalendarConfirm({
            type: 'update',
            provider: 'outlook',
            taskTitle: updatedTask.title,
            eventId,
            description: `Update the existing Outlook Calendar deadline event to ${updatedTask.deadlineDate} for "${updatedTask.title}" (${projectLabel}).`,
            onConfirm: async () => {
              try {
                await updateDeadlineOutlookEvent(
                  outlookToken,
                  eventId,
                  updatedTask,
                  project,
                  maintenanceProject
                );
                setWorkspace((prev) => ({
                  ...prev,
                  tasks: prev.tasks.map((t) =>
                    t.id === updatedTask.id
                      ? { ...t, outlookSyncedAt: new Date().toISOString() }
                      : t
                  ),
                }));
                setCalendarStatusMessage(
                  `Updated Outlook Calendar event for "${updatedTask.title}".`
                );
                await fetchOutlookMonthEvents(outlookToken);
              } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : 'Outlook update failed';
                if (msg === 'OUTLOOK_AUTH_EXPIRED') {
                  setOutlookSession(null, null);
                  setOutlookSessionToken(null);
                  setOutlookUser(null);
                }
                setCalendarStatusMessage(`Outlook Calendar update error: ${msg}`);
              }
            },
          });
        }
      }
    }
  };

  const handleSyncSingleTask = (task: Task) => {
    if (isReadOnly || !workspace.settings.externalCalendarSyncEnabled) return;
    if (!task.deadlineDate) {
      setCalendarStatusMessage(
        `Set a deadline date on "${task.title}" before syncing to Google Calendar.`
      );
      return;
    }
    const token = getAccessToken();
    if (!token) {
      setCalendarStatusMessage(
        'Connect Google Calendar in Settings first to sync task deadlines.'
      );
      if (canOpenSettings) setActiveSection('settings');
      return;
    }
    const project = task.projectId
      ? workspace.projects.find((p) => p.id === task.projectId)
      : undefined;
    const maintenanceProject = task.maintenanceProjectId
      ? workspace.maintenanceProjects.find((m) => m.id === task.maintenanceProjectId)
      : undefined;
    if (task.googleEventId) {
      const eventId = task.googleEventId;
      enqueueCalendarConfirm({
        type: 'update',
        provider: 'google',
        taskTitle: task.title,
        eventId,
        description: `Update the linked Google Calendar event to match deadline ${task.deadlineDate} for "${task.title}".`,
        onConfirm: async () => {
          try {
            await updateDeadlineCalendarEvent(
              token,
              eventId,
              task,
              project,
              maintenanceProject
            );
            setWorkspace((prev) => ({
              ...prev,
              tasks: prev.tasks.map((t) =>
                t.id === task.id
                  ? { ...t, googleSyncedAt: new Date().toISOString() }
                  : t
              ),
            }));
            setCalendarStatusMessage(`Updated Google Calendar event for "${task.title}".`);
            await fetchGoogleMonthEvents(token);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Update failed';
            if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
            setCalendarStatusMessage(`Google Calendar update error: ${msg}`);
          }
        },
      });
    } else {
      void syncCreateTaskToGoogle(task);
    }
  };

  const handleSyncSingleTaskOutlook = (task: Task) => {
    if (isReadOnly || !workspace.settings.externalCalendarSyncEnabled) return;
    if (!task.deadlineDate) {
      setCalendarStatusMessage(
        `Set a deadline date on "${task.title}" before syncing to Outlook Calendar.`
      );
      return;
    }
    const sessionToken = getOutlookSessionToken();
    if (!sessionToken) {
      setCalendarStatusMessage(
        'Connect Outlook in Settings first to sync task deadlines.'
      );
      if (canOpenSettings) setActiveSection('settings');
      return;
    }
    const project = task.projectId
      ? workspace.projects.find((p) => p.id === task.projectId)
      : undefined;
    const maintenanceProject = task.maintenanceProjectId
      ? workspace.maintenanceProjects.find((m) => m.id === task.maintenanceProjectId)
      : undefined;
    if (task.outlookEventId) {
      const eventId = task.outlookEventId;
      enqueueCalendarConfirm({
        type: 'update',
        provider: 'outlook',
        taskTitle: task.title,
        eventId,
        description: `Update the linked Outlook Calendar event to match deadline ${task.deadlineDate} for "${task.title}".`,
        onConfirm: async () => {
          try {
            await updateDeadlineOutlookEvent(
              sessionToken,
              eventId,
              task,
              project,
              maintenanceProject
            );
            setWorkspace((prev) => ({
              ...prev,
              tasks: prev.tasks.map((t) =>
                t.id === task.id
                  ? { ...t, outlookSyncedAt: new Date().toISOString() }
                  : t
              ),
            }));
            setCalendarStatusMessage(`Updated Outlook Calendar event for "${task.title}".`);
            await fetchOutlookMonthEvents(sessionToken);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Outlook update failed';
            if (msg === 'OUTLOOK_AUTH_EXPIRED') {
              setOutlookSession(null, null);
              setOutlookSessionToken(null);
              setOutlookUser(null);
            }
            setCalendarStatusMessage(`Outlook Calendar update error: ${msg}`);
          }
        },
      });
    } else {
      void syncCreateTaskToOutlook(task);
    }
  };

  const handleSyncDashboardTask = (task: Task) => {
    if (!getAccessToken() && getOutlookSessionToken()) {
      handleSyncSingleTaskOutlook(task);
    } else {
      handleSyncSingleTask(task);
    }
  };

  const handleSyncAllDeadlines = async () => {
    if (isReadOnly || !workspace.settings.externalCalendarSyncEnabled) return;
    const googleAccess = getAccessToken();
    const outlookToken = getOutlookSessionToken();

    if (!googleAccess && !outlookToken) {
      setCalendarStatusMessage(
        'Connect Google Calendar or Outlook in Settings first to sync events.'
      );
      if (canOpenSettings) setActiveSection('settings');
      return;
    }

    setIsSyncingCalendar(true);
    let syncedCount = 0;
    const googleTaskUpdates = new Map<string, string>();
    const googleVisitUpdates = new Map<string, string>();
    const googleMeetingUpdates = new Map<string, string>();
    const outlookTaskUpdates = new Map<string, string>();
    const outlookVisitUpdates = new Map<string, string>();
    const outlookMeetingUpdates = new Map<string, string>();

    try {
      if (googleAccess) {
        const unsyncedGoogleTasks = workspace.tasks.filter(
          (t) => t.status !== 'done' && Boolean(t.deadlineDate) && !t.googleEventId
        );
        const unsyncedGoogleVisits = workspace.visits.filter(
          (v) => v.status !== 'cancelled' && !v.googleEventId
        );
        const unsyncedGoogleMeetings = workspace.meetings.filter(
          (m) => m.status !== 'cancelled' && !m.googleEventId
        );

        for (const task of unsyncedGoogleTasks) {
          const proj = task.projectId
            ? workspace.projects.find((p) => p.id === task.projectId)
            : undefined;
          const mnt = task.maintenanceProjectId
            ? workspace.maintenanceProjects.find((m) => m.id === task.maintenanceProjectId)
            : undefined;
          const created = await createDeadlineCalendarEvent(
            googleAccess,
            task,
            proj,
            mnt
          );
          googleTaskUpdates.set(task.id, created.id);
          syncedCount += 1;
        }
        for (const visit of unsyncedGoogleVisits) {
          const proj = workspace.projects.find((p) => p.id === visit.projectId);
          const created = await createVisitCalendarEvent(googleAccess, visit, proj);
          googleVisitUpdates.set(visit.id, created.id);
          syncedCount += 1;
        }
        for (const meeting of unsyncedGoogleMeetings) {
          const proj = meeting.projectId
            ? workspace.projects.find((p) => p.id === meeting.projectId)
            : undefined;
          const mnt = meeting.maintenanceProjectId
            ? workspace.maintenanceProjects.find(
                (m) => m.id === meeting.maintenanceProjectId
              )
            : undefined;
          const created = await createMeetingCalendarEvent(
            googleAccess,
            meeting,
            proj,
            mnt
          );
          googleMeetingUpdates.set(meeting.id, created.id);
          syncedCount += 1;
        }
      }

      if (outlookToken) {
        const unsyncedOutlookTasks = workspace.tasks.filter(
          (t) => t.status !== 'done' && Boolean(t.deadlineDate) && !t.outlookEventId
        );
        const unsyncedOutlookVisits = workspace.visits.filter(
          (v) => v.status !== 'cancelled' && !v.outlookEventId
        );
        const unsyncedOutlookMeetings = workspace.meetings.filter(
          (m) => m.status !== 'cancelled' && !m.outlookEventId
        );

        for (const task of unsyncedOutlookTasks) {
          const proj = task.projectId
            ? workspace.projects.find((p) => p.id === task.projectId)
            : undefined;
          const mnt = task.maintenanceProjectId
            ? workspace.maintenanceProjects.find((m) => m.id === task.maintenanceProjectId)
            : undefined;
          const created = await createDeadlineOutlookEvent(
            outlookToken,
            task,
            proj,
            mnt
          );
          outlookTaskUpdates.set(task.id, created.id);
          syncedCount += 1;
        }
        for (const visit of unsyncedOutlookVisits) {
          const proj = workspace.projects.find((p) => p.id === visit.projectId);
          const created = await createVisitOutlookEvent(outlookToken, visit, proj);
          outlookVisitUpdates.set(visit.id, created.id);
          syncedCount += 1;
        }
        for (const meeting of unsyncedOutlookMeetings) {
          const proj = meeting.projectId
            ? workspace.projects.find((p) => p.id === meeting.projectId)
            : undefined;
          const mnt = meeting.maintenanceProjectId
            ? workspace.maintenanceProjects.find(
                (m) => m.id === meeting.maintenanceProjectId
              )
            : undefined;
          const created = await createMeetingOutlookEvent(
            outlookToken,
            meeting,
            proj,
            mnt
          );
          outlookMeetingUpdates.set(meeting.id, created.id);
          syncedCount += 1;
        }
      }

      const nowISO = new Date().toISOString();
      if (syncedCount > 0) {
        setWorkspace((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => ({
            ...t,
            ...(googleTaskUpdates.has(t.id)
              ? { googleEventId: googleTaskUpdates.get(t.id), googleSyncedAt: nowISO }
              : {}),
            ...(outlookTaskUpdates.has(t.id)
              ? { outlookEventId: outlookTaskUpdates.get(t.id), outlookSyncedAt: nowISO }
              : {}),
          })),
          visits: prev.visits.map((v) => ({
            ...v,
            ...(googleVisitUpdates.has(v.id)
              ? { googleEventId: googleVisitUpdates.get(v.id), googleSyncedAt: nowISO }
              : {}),
            ...(outlookVisitUpdates.has(v.id)
              ? { outlookEventId: outlookVisitUpdates.get(v.id), outlookSyncedAt: nowISO }
              : {}),
          })),
          meetings: prev.meetings.map((m) => ({
            ...m,
            ...(googleMeetingUpdates.has(m.id)
              ? { googleEventId: googleMeetingUpdates.get(m.id), googleSyncedAt: nowISO }
              : {}),
            ...(outlookMeetingUpdates.has(m.id)
              ? { outlookEventId: outlookMeetingUpdates.get(m.id), outlookSyncedAt: nowISO }
              : {}),
          })),
        }));
      }

      const targets = [
        googleAccess ? 'Google Calendar' : '',
        outlookToken ? 'Outlook Calendar' : '',
      ]
        .filter(Boolean)
        .join(' & ');

      const msgSummary =
        syncedCount === 0
          ? `All pending deadlines, visits, and meetings are already synced to ${targets}.`
          : `Synced ${syncedCount} pending event${syncedCount === 1 ? '' : 's'} to ${targets}.`;
      setCalendarStatusMessage(msgSummary);
      notifySuccess(
        syncedCount === 0 ? 'Calendar already synced' : 'Calendar sync complete',
        msgSummary
      );

      if (googleAccess) await fetchGoogleMonthEvents(googleAccess);
      if (outlookToken) await fetchOutlookMonthEvents(outlookToken);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Batch sync error';
      if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
      if (msg === 'OUTLOOK_AUTH_EXPIRED') {
        setOutlookSession(null, null);
        setOutlookSessionToken(null);
        setOutlookUser(null);
      }
      setCalendarStatusMessage(`Sync stopped after ${syncedCount} events: ${msg}`);
      notifyError('Calendar sync stopped', msg);
    } finally {
      setIsSyncingCalendar(false);
    }
  };

  // Expenses
  const handleSaveExpense = (data: Omit<Expense, 'id' | 'createdAt'>) => {
    const newExp: Expense = {
      ...data,
      id: createId('exp'),
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({
      ...prev,
      expenses: [newExp, ...prev.expenses],
    }));
    notifySuccess(
      'Expense logged',
      `${data.title} (${formatCurrency(data.amount)})`
    );
  };

  const handleDeleteExpense = (expenseId: string) => {
    const exp = workspace.expenses.find((e) => e.id === expenseId);
    setDeleteConfirmRequest({
      title: 'Delete Expense?',
      itemName: exp
        ? `${exp.title} (${formatCurrency(exp.amount)})`
        : 'Selected Expense',
      description: exp?.linkedVisitId
        ? 'This expense is linked to a customer visit. Deleting it will unlink the expense from the visit and remove the cost record.'
        : 'Deleting this expense will permanently remove it from project budget calculations.',
      confirmLabel: 'Delete Expense',
      onConfirm: () => {
        setWorkspace((prev) => ({
          ...prev,
          expenses: prev.expenses.filter((e) => e.id !== expenseId),
          visits: prev.visits.map((v) =>
            v.linkedExpenseId === expenseId
              ? { ...v, linkedExpenseId: undefined }
              : v
          ),
        }));
        notifySuccess(
          'Expense deleted',
          exp ? `${exp.title} (${formatCurrency(exp.amount)})` : undefined
        );
      },
    });
  };

  const handleUpdateExpenseAllocation = (
    expense: Expense,
    budgetAllocationId: string | undefined
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      expenses: prev.expenses.map((e) =>
        e.id === expense.id ? { ...e, budgetAllocationId } : e
      ),
    }));
    notifySuccess('Expense allocation updated', expense.title);
  };

  const handleAddProjectBudgetAllocation = (
    projectId: string,
    data: { name: string; allocatedAmount: number; color: string }
  ) => {
    const cleanName = data.name.trim();
    if (!cleanName) return;
    const duplicate = workspace.projectBudgetAllocations.some(
      (b) =>
        b.projectId === projectId &&
        b.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      notifyError(
        'Duplicate budget allocation',
        `"${cleanName}" already exists in this project.`
      );
      return;
    }
    const newAlloc: ProjectBudgetAllocation = {
      id: createId('balloc'),
      projectId,
      name: cleanName,
      allocatedAmount: Math.max(0, Number(data.allocatedAmount) || 0),
      color: data.color || '#2563eb',
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({
      ...prev,
      projectBudgetAllocations: [...prev.projectBudgetAllocations, newAlloc],
    }));
    notifySuccess(
      'Budget allocation added',
      `${newAlloc.name} (${formatCurrency(newAlloc.allocatedAmount)})`
    );
  };

  const handleUpdateProjectBudgetAllocation = (
    id: string,
    data: { name: string; allocatedAmount: number; color: string }
  ) => {
    const cleanName = data.name.trim();
    if (!cleanName) return;
    const target = workspace.projectBudgetAllocations.find((b) => b.id === id);
    if (!target) return;
    const duplicate = workspace.projectBudgetAllocations.some(
      (b) =>
        b.id !== id &&
        b.projectId === target.projectId &&
        b.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      notifyError(
        'Duplicate budget allocation',
        `"${cleanName}" already exists in this project.`
      );
      return;
    }
    const nextAmount = Math.max(0, Number(data.allocatedAmount) || 0);
    setWorkspace((prev) => ({
      ...prev,
      projectBudgetAllocations: prev.projectBudgetAllocations.map((b) =>
        b.id === id
          ? {
              ...b,
              name: cleanName,
              allocatedAmount: nextAmount,
              color: data.color || b.color,
            }
          : b
      ),
    }));
    notifySuccess(
      'Budget allocation updated',
      `${cleanName} (${formatCurrency(nextAmount)})`
    );
  };

  const handleDeleteProjectBudgetAllocation = (
    alloc: ProjectBudgetAllocation
  ) => {
    const linkedExpenses = workspace.expenses.filter(
      (e) => e.budgetAllocationId === alloc.id
    ).length;
    setDeleteConfirmRequest({
      title: 'Delete Budget Allocation?',
      itemName: alloc.name,
      description:
        linkedExpenses > 0
          ? `${linkedExpenses} expense${linkedExpenses === 1 ? '' : 's'} assigned to "${alloc.name}" will be set to Unallocation.`
          : 'This will remove the custom budget allocation from this project.',
      confirmLabel: 'Delete Allocation',
      onConfirm: () => {
        setWorkspace((prev) => ({
          ...prev,
          projectBudgetAllocations: prev.projectBudgetAllocations.filter(
            (b) => b.id !== alloc.id
          ),
          projects: prev.projects.map((p) =>
            p.mandaysBudgetAllocationId === alloc.id
              ? { ...p, mandaysBudgetAllocationId: undefined }
              : p
          ),
          expenses: prev.expenses.map((e) =>
            e.budgetAllocationId === alloc.id
              ? { ...e, budgetAllocationId: undefined }
              : e
          ),
        }));
        notifySuccess(
          'Budget allocation deleted',
          linkedExpenses > 0
            ? `${alloc.name} (${linkedExpenses} expense${linkedExpenses === 1 ? '' : 's'} set to Unallocation)`
            : alloc.name
        );
      },
    });
  };

  // Customer Visits & Auto-Synced Travel Expenses + Google & Outlook Calendar
  const syncCreateVisitToGoogle = async (visit: CustomerVisit) => {
    if (!workspace.settings.externalCalendarSyncEnabled) return;
    const token = getAccessToken();
    if (!token || visit.status === 'cancelled') return;
    const project = workspace.projects.find((p) => p.id === visit.projectId);
    try {
      const created = await createVisitCalendarEvent(token, visit, project);
      setWorkspace((prev) => ({
        ...prev,
        visits: prev.visits.map((v) =>
          v.id === visit.id
            ? {
                ...v,
                googleEventId: created.id,
                googleSyncedAt: new Date().toISOString(),
              }
            : v
        ),
      }));
      setCalendarStatusMessage(
        `Synced customer visit "${visit.customerName}" (${visit.visitDate} ${visit.visitTime}) to Google Calendar.`
      );
      await fetchGoogleMonthEvents(token);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Calendar create failed';
      if (msg === 'GOOGLE_AUTH_EXPIRED') {
        setGoogleToken(null);
        setCalendarStatusMessage('Google Calendar session expired. Please sign in again.');
      } else {
        setCalendarStatusMessage(`Could not sync visit "${visit.customerName}": ${msg}`);
      }
    }
  };

  const syncCreateVisitToOutlook = async (visit: CustomerVisit) => {
    if (!workspace.settings.externalCalendarSyncEnabled) return;
    const sessionToken = getOutlookSessionToken();
    if (!sessionToken || visit.status === 'cancelled') return;
    const project = workspace.projects.find((p) => p.id === visit.projectId);
    try {
      const created = await createVisitOutlookEvent(sessionToken, visit, project);
      setWorkspace((prev) => ({
        ...prev,
        visits: prev.visits.map((v) =>
          v.id === visit.id
            ? {
                ...v,
                outlookEventId: created.id,
                outlookSyncedAt: new Date().toISOString(),
              }
            : v
        ),
      }));
      setCalendarStatusMessage(
        `Synced customer visit "${visit.customerName}" (${visit.visitDate} ${visit.visitTime}) to Outlook Calendar.`
      );
      await fetchOutlookMonthEvents(sessionToken);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Outlook create failed';
      if (msg === 'OUTLOOK_AUTH_EXPIRED') {
        setOutlookSession(null, null);
        setOutlookSessionToken(null);
        setOutlookUser(null);
        setCalendarStatusMessage('Outlook session expired. Please sign in again.');
      } else {
        setCalendarStatusMessage(
          `Could not sync visit "${visit.customerName}" to Outlook: ${msg}`
        );
      }
    }
  };

  const handleSaveVisit = (
    data: Omit<CustomerVisit, 'id' | 'createdAt' | 'linkedExpenseId'>,
    options: {
      existingVisit?: CustomerVisit;
      syncToGoogle: boolean;
      syncToOutlook: boolean;
    }
  ) => {
    const existingVisit = options.existingVisit;
    const visitId = existingVisit?.id || createId('visit');
    const totalTrip = data.gasCost + data.tollCost;
    const shouldSyncExpense = data.status !== 'cancelled' && totalTrip > 0;
    const targetExpenseId = shouldSyncExpense
      ? existingVisit?.linkedExpenseId || createId('exp_visit')
      : undefined;
    const project = workspace.projects.find((p) => p.id === data.projectId);

    const existingExp = workspace.expenses.find(
      (e) =>
        e.id === existingVisit?.linkedExpenseId || e.linkedVisitId === visitId
    );

    const builtVisit: CustomerVisit = {
      ...data,
      id: visitId,
      linkedExpenseId: shouldSyncExpense
        ? existingExp?.id || targetExpenseId
        : undefined,
      googleEventId: existingVisit?.googleEventId,
      googleSyncedAt: existingVisit?.googleSyncedAt,
      outlookEventId: existingVisit?.outlookEventId,
      outlookSyncedAt: existingVisit?.outlookSyncedAt,
      createdAt: existingVisit?.createdAt || new Date().toISOString(),
    };

    setWorkspace((prev) => {
      const prevExistingExp = prev.expenses.find(
        (e) =>
          e.id === existingVisit?.linkedExpenseId || e.linkedVisitId === visitId
      );

      let nextExpenses = prev.expenses.filter(
        (e) =>
          e.id !== existingVisit?.linkedExpenseId && e.linkedVisitId !== visitId
      );

      if (shouldSyncExpense && targetExpenseId) {
        const projectAllocs = prev.projectBudgetAllocations.filter(
          (a) => a.projectId === data.projectId
        );
        const existingValidAllocId =
          prevExistingExp?.budgetAllocationId &&
          projectAllocs.some((a) => a.id === prevExistingExp.budgetAllocationId)
            ? prevExistingExp.budgetAllocationId
            : undefined;
        const matchedTransportAlloc = projectAllocs.find((a) => {
          const lower = a.name.toLowerCase();
          return lower.includes('transport') || lower.includes('travel');
        });
        const syncedExpense: Expense = {
          id: prevExistingExp?.id || targetExpenseId,
          projectId: data.projectId,
          budgetAllocationId: prevExistingExp
            ? existingValidAllocId
            : matchedTransportAlloc?.id,
          title: `Customer Visit: ${data.customerName} (${
            data.vehicleType === 'car' ? 'Car' : 'Motorcycle'
          })`,
          category: 'travel',
          amount: totalTrip,
          date: data.visitDate,
          notes: `Gas/Oil: ${formatCurrency(data.gasCost)} · Toll: ${formatCurrency(
            data.tollCost
          )}${data.location ? ` · ${data.location}` : ''}`,
          linkedVisitId: visitId,
          createdAt: prevExistingExp?.createdAt || new Date().toISOString(),
        };
        nextExpenses = [syncedExpense, ...nextExpenses];
      }

      const nextVisits = existingVisit
        ? prev.visits.map((v) => (v.id === visitId ? builtVisit : v))
        : [builtVisit, ...prev.visits];

      return {
        ...prev,
        visits: nextVisits,
        expenses: nextExpenses,
      };
    });

    notifySuccess(
      existingVisit ? 'Customer visit updated' : 'Customer visit scheduled',
      `${builtVisit.customerName} (${builtVisit.visitDate} ${builtVisit.visitTime})`
    );

    if (!workspace.settings.externalCalendarSyncEnabled) return;

    const googleAccess = getAccessToken();
    if (googleAccess) {
      if (existingVisit) {
        if (builtVisit.googleEventId && builtVisit.status === 'cancelled') {
          const eventId = builtVisit.googleEventId;
          enqueueCalendarConfirm({
            type: 'delete',
            provider: 'google',
            taskTitle: `Visit: ${builtVisit.customerName}`,
            eventId,
            description: `This customer visit was cancelled. Confirming will also remove the linked visit event (${builtVisit.visitDate}) from your Google Calendar.`,
            onConfirm: async () => {
              try {
                await deleteVisitCalendarEvent(googleAccess, eventId);
                setWorkspace((prev) => ({
                  ...prev,
                  visits: prev.visits.map((v) =>
                    v.id === builtVisit.id
                      ? { ...v, googleEventId: undefined, googleSyncedAt: undefined }
                      : v
                  ),
                }));
                setCalendarStatusMessage(
                  `Removed cancelled visit "${builtVisit.customerName}" from Google Calendar.`
                );
                await fetchGoogleMonthEvents(googleAccess);
              } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : 'Delete failed';
                if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
                setCalendarStatusMessage(`Google Calendar delete error: ${msg}`);
              }
            },
          });
        } else if (options.syncToGoogle && builtVisit.status !== 'cancelled') {
          if (builtVisit.googleEventId) {
            const eventId = builtVisit.googleEventId;
            enqueueCalendarConfirm({
              type: 'update',
              provider: 'google',
              taskTitle: `Visit: ${builtVisit.customerName}`,
              eventId,
              description: `Update the existing Google Calendar visit event to ${builtVisit.visitDate} ${builtVisit.visitTime} for "${builtVisit.customerName}" (${project?.name ?? 'Project'}).`,
              onConfirm: async () => {
                try {
                  await updateVisitCalendarEvent(
                    googleAccess,
                    eventId,
                    builtVisit,
                    project
                  );
                  setWorkspace((prev) => ({
                    ...prev,
                    visits: prev.visits.map((v) =>
                      v.id === builtVisit.id
                        ? { ...v, googleSyncedAt: new Date().toISOString() }
                        : v
                    ),
                  }));
                  setCalendarStatusMessage(
                    `Updated Google Calendar event for visit "${builtVisit.customerName}".`
                  );
                  await fetchGoogleMonthEvents(googleAccess);
                } catch (err: unknown) {
                  const msg = err instanceof Error ? err.message : 'Update failed';
                  if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
                  setCalendarStatusMessage(`Google Calendar update error: ${msg}`);
                }
              },
            });
          } else {
            void syncCreateVisitToGoogle(builtVisit);
          }
        }
      } else if (options.syncToGoogle && builtVisit.status !== 'cancelled') {
        void syncCreateVisitToGoogle(builtVisit);
      }
    }

    const outlookToken = getOutlookSessionToken();
    if (outlookToken) {
      if (existingVisit) {
        if (builtVisit.outlookEventId && builtVisit.status === 'cancelled') {
          const eventId = builtVisit.outlookEventId;
          enqueueCalendarConfirm({
            type: 'delete',
            provider: 'outlook',
            taskTitle: `Visit: ${builtVisit.customerName}`,
            eventId,
            description: `This customer visit was cancelled. Confirming will also remove the linked visit event (${builtVisit.visitDate}) from your Outlook Calendar.`,
            onConfirm: async () => {
              try {
                await deleteOutlookEvent(outlookToken, eventId);
                setWorkspace((prev) => ({
                  ...prev,
                  visits: prev.visits.map((v) =>
                    v.id === builtVisit.id
                      ? { ...v, outlookEventId: undefined, outlookSyncedAt: undefined }
                      : v
                  ),
                }));
                setCalendarStatusMessage(
                  `Removed cancelled visit "${builtVisit.customerName}" from Outlook Calendar.`
                );
                await fetchOutlookMonthEvents(outlookToken);
              } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : 'Outlook delete failed';
                if (msg === 'OUTLOOK_AUTH_EXPIRED') {
                  setOutlookSession(null, null);
                  setOutlookSessionToken(null);
                  setOutlookUser(null);
                }
                setCalendarStatusMessage(`Outlook Calendar delete error: ${msg}`);
              }
            },
          });
        } else if (options.syncToOutlook && builtVisit.status !== 'cancelled') {
          if (builtVisit.outlookEventId) {
            const eventId = builtVisit.outlookEventId;
            enqueueCalendarConfirm({
              type: 'update',
              provider: 'outlook',
              taskTitle: `Visit: ${builtVisit.customerName}`,
              eventId,
              description: `Update the existing Outlook Calendar visit event to ${builtVisit.visitDate} ${builtVisit.visitTime} for "${builtVisit.customerName}" (${project?.name ?? 'Project'}).`,
              onConfirm: async () => {
                try {
                  await updateVisitOutlookEvent(
                    outlookToken,
                    eventId,
                    builtVisit,
                    project
                  );
                  setWorkspace((prev) => ({
                    ...prev,
                    visits: prev.visits.map((v) =>
                      v.id === builtVisit.id
                        ? { ...v, outlookSyncedAt: new Date().toISOString() }
                        : v
                    ),
                  }));
                  setCalendarStatusMessage(
                    `Updated Outlook Calendar event for visit "${builtVisit.customerName}".`
                  );
                  await fetchOutlookMonthEvents(outlookToken);
                } catch (err: unknown) {
                  const msg = err instanceof Error ? err.message : 'Outlook update failed';
                  if (msg === 'OUTLOOK_AUTH_EXPIRED') {
                    setOutlookSession(null, null);
                    setOutlookSessionToken(null);
                    setOutlookUser(null);
                  }
                  setCalendarStatusMessage(`Outlook Calendar update error: ${msg}`);
                }
              },
            });
          } else {
            void syncCreateVisitToOutlook(builtVisit);
          }
        }
      } else if (options.syncToOutlook && builtVisit.status !== 'cancelled') {
        void syncCreateVisitToOutlook(builtVisit);
      }
    }
  };

  const handleUpdateVisitStatus = (
    visit: CustomerVisit,
    nextStatus: VisitStatus
  ) => {
    const {
      id: _id,
      createdAt: _createdAt,
      linkedExpenseId: _linked,
      googleEventId: _geid,
      googleSyncedAt: _gsat,
      outlookEventId: _oeid,
      outlookSyncedAt: _osat,
      ...rest
    } = visit;
    handleSaveVisit(
      { ...rest, status: nextStatus },
      {
        existingVisit: visit,
        syncToGoogle:
          Boolean(visit.googleEventId) ||
          (Boolean(getAccessToken()) && workspace.settings.autoSyncGoogleCalendar),
        syncToOutlook:
          Boolean(visit.outlookEventId) ||
          (Boolean(getOutlookSessionToken()) &&
            workspace.settings.autoSyncOutlookCalendar),
      }
    );
  };

  const handleSyncSingleVisit = (visit: CustomerVisit) => {
    if (isReadOnly || !workspace.settings.externalCalendarSyncEnabled) return;
    const token = getAccessToken();
    if (!token) {
      setCalendarStatusMessage(
        'Connect Google Calendar in Settings first to sync customer visits.'
      );
      if (canOpenSettings) setActiveSection('settings');
      return;
    }
    const project = workspace.projects.find((p) => p.id === visit.projectId);
    if (visit.googleEventId) {
      const eventId = visit.googleEventId;
      enqueueCalendarConfirm({
        type: 'update',
        provider: 'google',
        taskTitle: `Visit: ${visit.customerName}`,
        eventId,
        description: `Update the linked Google Calendar event to ${visit.visitDate} ${visit.visitTime} for "${visit.customerName}".`,
        onConfirm: async () => {
          try {
            await updateVisitCalendarEvent(token, eventId, visit, project);
            setWorkspace((prev) => ({
              ...prev,
              visits: prev.visits.map((v) =>
                v.id === visit.id
                  ? { ...v, googleSyncedAt: new Date().toISOString() }
                  : v
              ),
            }));
            setCalendarStatusMessage(
              `Updated Google Calendar event for visit "${visit.customerName}".`
            );
            await fetchGoogleMonthEvents(token);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Update failed';
            if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
            setCalendarStatusMessage(`Google Calendar update error: ${msg}`);
          }
        },
      });
    } else {
      void syncCreateVisitToGoogle(visit);
    }
  };

  const handleSyncSingleVisitOutlook = (visit: CustomerVisit) => {
    if (isReadOnly || !workspace.settings.externalCalendarSyncEnabled) return;
    const sessionToken = getOutlookSessionToken();
    if (!sessionToken) {
      setCalendarStatusMessage(
        'Connect Outlook in Settings first to sync customer visits.'
      );
      if (canOpenSettings) setActiveSection('settings');
      return;
    }
    const project = workspace.projects.find((p) => p.id === visit.projectId);
    if (visit.outlookEventId) {
      const eventId = visit.outlookEventId;
      enqueueCalendarConfirm({
        type: 'update',
        provider: 'outlook',
        taskTitle: `Visit: ${visit.customerName}`,
        eventId,
        description: `Update the linked Outlook Calendar event to ${visit.visitDate} ${visit.visitTime} for "${visit.customerName}".`,
        onConfirm: async () => {
          try {
            await updateVisitOutlookEvent(sessionToken, eventId, visit, project);
            setWorkspace((prev) => ({
              ...prev,
              visits: prev.visits.map((v) =>
                v.id === visit.id
                  ? { ...v, outlookSyncedAt: new Date().toISOString() }
                  : v
              ),
            }));
            setCalendarStatusMessage(
              `Updated Outlook Calendar event for visit "${visit.customerName}".`
            );
            await fetchOutlookMonthEvents(sessionToken);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Outlook update failed';
            if (msg === 'OUTLOOK_AUTH_EXPIRED') {
              setOutlookSession(null, null);
              setOutlookSessionToken(null);
              setOutlookUser(null);
            }
            setCalendarStatusMessage(`Outlook Calendar update error: ${msg}`);
          }
        },
      });
    } else {
      void syncCreateVisitToOutlook(visit);
    }
  };

  const handleDeleteVisit = (visit: CustomerVisit) => {
    const googleAccess = workspace.settings.externalCalendarSyncEnabled
      ? getAccessToken()
      : null;
    const outlookToken = workspace.settings.externalCalendarSyncEnabled
      ? getOutlookSessionToken()
      : null;
    const hasGoogle = Boolean(visit.googleEventId && googleAccess);
    const hasOutlook = Boolean(visit.outlookEventId && outlookToken);

    if (!hasGoogle && !hasOutlook) {
      const hasLinkedExpense = Boolean(
        visit.linkedExpenseId ||
          workspace.expenses.some((e) => e.linkedVisitId === visit.id)
      );
      setDeleteConfirmRequest({
        title: 'Delete Customer Visit?',
        itemName: `${visit.customerName} (${visit.visitDate} ${visit.visitTime})`,
        description: hasLinkedExpense
          ? 'This will delete the scheduled customer visit and its synced travel expense.'
          : 'This will permanently delete the scheduled customer visit.',
        confirmLabel: 'Delete Visit',
        onConfirm: () => {
          setWorkspace((prev) => ({
            ...prev,
            visits: prev.visits.filter((v) => v.id !== visit.id),
            expenses: prev.expenses.filter(
              (e) => e.id !== visit.linkedExpenseId && e.linkedVisitId !== visit.id
            ),
          }));
          notifySuccess('Customer visit deleted', visit.customerName);
        },
      });
      return;
    }

    if (hasGoogle && googleAccess && visit.googleEventId) {
      const eventId = visit.googleEventId;
      enqueueCalendarConfirm({
        type: 'delete',
        provider: 'google',
        taskTitle: `Visit: ${visit.customerName}`,
        eventId,
        description: `This customer visit is linked to a Google Calendar event (${visit.visitDate} ${visit.visitTime}). Confirming will delete the Google Calendar event${hasOutlook ? '' : ', the visit, and its synced travel expense'}.`,
        onConfirm: async () => {
          try {
            await deleteVisitCalendarEvent(googleAccess, eventId);
            setWorkspace((prev) => ({
              ...prev,
              visits: hasOutlook
                ? prev.visits.map((v) =>
                    v.id === visit.id
                      ? { ...v, googleEventId: undefined, googleSyncedAt: undefined }
                      : v
                  )
                : prev.visits.filter((v) => v.id !== visit.id),
              expenses: hasOutlook
                ? prev.expenses
                : prev.expenses.filter(
                    (e) =>
                      e.id !== visit.linkedExpenseId && e.linkedVisitId !== visit.id
                  ),
            }));
            setCalendarStatusMessage(
              `Removed "${visit.customerName}" from Google Calendar.`
            );
            notifySuccess(
              hasOutlook ? 'Google Calendar visit removed' : 'Customer visit deleted',
              visit.customerName
            );
            await fetchGoogleMonthEvents(googleAccess);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Delete failed';
            if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
            setCalendarStatusMessage(`Google Calendar delete error: ${msg}`);
            notifyError('Google Calendar delete failed', msg);
          }
        },
      });
    }

    if (hasOutlook && outlookToken && visit.outlookEventId) {
      const eventId = visit.outlookEventId;
      enqueueCalendarConfirm({
        type: 'delete',
        provider: 'outlook',
        taskTitle: `Visit: ${visit.customerName}`,
        eventId,
        description: `This customer visit is linked to an Outlook Calendar event (${visit.visitDate} ${visit.visitTime}). Confirming will remove the visit, its synced travel expense, and the Outlook Calendar event.`,
        onConfirm: async () => {
          try {
            await deleteOutlookEvent(outlookToken, eventId);
            setWorkspace((prev) => ({
              ...prev,
              visits: prev.visits.filter((v) => v.id !== visit.id),
              expenses: prev.expenses.filter(
                (e) => e.id !== visit.linkedExpenseId && e.linkedVisitId !== visit.id
              ),
            }));
            setCalendarStatusMessage(
              `Deleted visit and removed "${visit.customerName}" from Outlook Calendar.`
            );
            notifySuccess('Customer visit deleted', visit.customerName);
            await fetchOutlookMonthEvents(outlookToken);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Outlook delete failed';
            if (msg === 'OUTLOOK_AUTH_EXPIRED') {
              setOutlookSession(null, null);
              setOutlookSessionToken(null);
              setOutlookUser(null);
            }
            setCalendarStatusMessage(`Outlook Calendar delete error: ${msg}`);
            notifyError('Outlook Calendar delete failed', msg);
          }
        },
      });
    }
  };

  // Meetings CRUD + Google & Outlook Calendar Sync
  const syncCreateMeetingToGoogle = async (meeting: Meeting) => {
    if (!workspace.settings.externalCalendarSyncEnabled) return;
    const token = getAccessToken();
    if (!token || meeting.status === 'cancelled') return;
    const project = meeting.projectId
      ? workspace.projects.find((p) => p.id === meeting.projectId)
      : undefined;
    const maintenanceProject = meeting.maintenanceProjectId
      ? workspace.maintenanceProjects.find((m) => m.id === meeting.maintenanceProjectId)
      : undefined;
    try {
      const created = await createMeetingCalendarEvent(
        token,
        meeting,
        project,
        maintenanceProject
      );
      setWorkspace((prev) => ({
        ...prev,
        meetings: prev.meetings.map((m) =>
          m.id === meeting.id
            ? {
                ...m,
                googleEventId: created.id,
                googleSyncedAt: new Date().toISOString(),
              }
            : m
        ),
      }));
      setCalendarStatusMessage(
        `Synced meeting "${meeting.title}" (${meeting.meetingDate} ${meeting.startTime}) to Google Calendar.`
      );
      await fetchGoogleMonthEvents(token);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Calendar create failed';
      if (msg === 'GOOGLE_AUTH_EXPIRED') {
        setGoogleToken(null);
        setCalendarStatusMessage('Google Calendar session expired. Please sign in again.');
      } else {
        setCalendarStatusMessage(`Could not sync meeting "${meeting.title}": ${msg}`);
      }
    }
  };

  const syncCreateMeetingToOutlook = async (meeting: Meeting) => {
    if (!workspace.settings.externalCalendarSyncEnabled) return;
    const sessionToken = getOutlookSessionToken();
    if (!sessionToken || meeting.status === 'cancelled') return;
    const project = meeting.projectId
      ? workspace.projects.find((p) => p.id === meeting.projectId)
      : undefined;
    const maintenanceProject = meeting.maintenanceProjectId
      ? workspace.maintenanceProjects.find((m) => m.id === meeting.maintenanceProjectId)
      : undefined;
    try {
      const created = await createMeetingOutlookEvent(
        sessionToken,
        meeting,
        project,
        maintenanceProject
      );
      setWorkspace((prev) => ({
        ...prev,
        meetings: prev.meetings.map((m) =>
          m.id === meeting.id
            ? {
                ...m,
                outlookEventId: created.id,
                outlookSyncedAt: new Date().toISOString(),
              }
            : m
        ),
      }));
      setCalendarStatusMessage(
        `Synced meeting "${meeting.title}" (${meeting.meetingDate} ${meeting.startTime}) to Outlook Calendar.`
      );
      await fetchOutlookMonthEvents(sessionToken);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Outlook create failed';
      if (msg === 'OUTLOOK_AUTH_EXPIRED') {
        setOutlookSession(null, null);
        setOutlookSessionToken(null);
        setOutlookUser(null);
        setCalendarStatusMessage('Outlook session expired. Please sign in again.');
      } else {
        setCalendarStatusMessage(
          `Could not sync meeting "${meeting.title}" to Outlook: ${msg}`
        );
      }
    }
  };

  const handleSaveMeeting = (
    data: Omit<Meeting, 'id' | 'createdAt'>,
    options: {
      existingMeeting?: Meeting;
      syncToGoogle: boolean;
      syncToOutlook: boolean;
    }
  ) => {
    const existingMeeting = options.existingMeeting;
    const project = data.projectId
      ? workspace.projects.find((p) => p.id === data.projectId)
      : undefined;
    const maintenanceProject = data.maintenanceProjectId
      ? workspace.maintenanceProjects.find((m) => m.id === data.maintenanceProjectId)
      : undefined;
    const projectLabel = project
      ? project.name
      : maintenanceProject
        ? `${maintenanceProject.code} · ${maintenanceProject.name}`
        : 'Standalone';

    const builtMeeting: Meeting = {
      ...data,
      id: existingMeeting?.id || createId('mtg'),
      googleEventId: existingMeeting?.googleEventId,
      googleSyncedAt: existingMeeting?.googleSyncedAt,
      outlookEventId: existingMeeting?.outlookEventId,
      outlookSyncedAt: existingMeeting?.outlookSyncedAt,
      createdAt: existingMeeting?.createdAt || new Date().toISOString(),
    };

    setWorkspace((prev) => ({
      ...prev,
      meetings: existingMeeting
        ? prev.meetings.map((m) => (m.id === builtMeeting.id ? builtMeeting : m))
        : [builtMeeting, ...prev.meetings],
    }));
    notifySuccess(
      existingMeeting ? 'Meeting updated' : 'Meeting scheduled',
      `${builtMeeting.title} (${builtMeeting.meetingDate} ${builtMeeting.startTime})`
    );

    if (!workspace.settings.externalCalendarSyncEnabled) return;

    const googleAccess = getAccessToken();
    if (googleAccess) {
      if (existingMeeting) {
        if (builtMeeting.googleEventId && builtMeeting.status === 'cancelled') {
          const eventId = builtMeeting.googleEventId;
          enqueueCalendarConfirm({
            type: 'delete',
            provider: 'google',
            taskTitle: `Meeting: ${builtMeeting.title}`,
            eventId,
            description: `This meeting was cancelled. Confirming will also remove the linked meeting event (${builtMeeting.meetingDate}) from your Google Calendar.`,
            onConfirm: async () => {
              try {
                await deleteMeetingCalendarEvent(googleAccess, eventId);
                setWorkspace((prev) => ({
                  ...prev,
                  meetings: prev.meetings.map((m) =>
                    m.id === builtMeeting.id
                      ? { ...m, googleEventId: undefined, googleSyncedAt: undefined }
                      : m
                  ),
                }));
                setCalendarStatusMessage(
                  `Removed cancelled meeting "${builtMeeting.title}" from Google Calendar.`
                );
                await fetchGoogleMonthEvents(googleAccess);
              } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : 'Delete failed';
                if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
                setCalendarStatusMessage(`Google Calendar delete error: ${msg}`);
              }
            },
          });
        } else if (options.syncToGoogle && builtMeeting.status !== 'cancelled') {
          if (builtMeeting.googleEventId) {
            const eventId = builtMeeting.googleEventId;
            enqueueCalendarConfirm({
              type: 'update',
              provider: 'google',
              taskTitle: `Meeting: ${builtMeeting.title}`,
              eventId,
              description: `Update the existing Google Calendar meeting to ${builtMeeting.meetingDate} ${builtMeeting.startTime} for "${builtMeeting.title}" (${projectLabel}).`,
              onConfirm: async () => {
                try {
                  await updateMeetingCalendarEvent(
                    googleAccess,
                    eventId,
                    builtMeeting,
                    project,
                    maintenanceProject
                  );
                  setWorkspace((prev) => ({
                    ...prev,
                    meetings: prev.meetings.map((m) =>
                      m.id === builtMeeting.id
                        ? { ...m, googleSyncedAt: new Date().toISOString() }
                        : m
                    ),
                  }));
                  setCalendarStatusMessage(
                    `Updated Google Calendar event for meeting "${builtMeeting.title}".`
                  );
                  await fetchGoogleMonthEvents(googleAccess);
                } catch (err: unknown) {
                  const msg = err instanceof Error ? err.message : 'Update failed';
                  if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
                  setCalendarStatusMessage(`Google Calendar update error: ${msg}`);
                }
              },
            });
          } else {
            void syncCreateMeetingToGoogle(builtMeeting);
          }
        }
      } else if (options.syncToGoogle && builtMeeting.status !== 'cancelled') {
        void syncCreateMeetingToGoogle(builtMeeting);
      }
    }

    const outlookToken = getOutlookSessionToken();
    if (outlookToken) {
      if (existingMeeting) {
        if (builtMeeting.outlookEventId && builtMeeting.status === 'cancelled') {
          const eventId = builtMeeting.outlookEventId;
          enqueueCalendarConfirm({
            type: 'delete',
            provider: 'outlook',
            taskTitle: `Meeting: ${builtMeeting.title}`,
            eventId,
            description: `This meeting was cancelled. Confirming will also remove the linked meeting event (${builtMeeting.meetingDate}) from your Outlook Calendar.`,
            onConfirm: async () => {
              try {
                await deleteOutlookEvent(outlookToken, eventId);
                setWorkspace((prev) => ({
                  ...prev,
                  meetings: prev.meetings.map((m) =>
                    m.id === builtMeeting.id
                      ? { ...m, outlookEventId: undefined, outlookSyncedAt: undefined }
                      : m
                  ),
                }));
                setCalendarStatusMessage(
                  `Removed cancelled meeting "${builtMeeting.title}" from Outlook Calendar.`
                );
                await fetchOutlookMonthEvents(outlookToken);
              } catch (err: unknown) {
                const msg = err instanceof Error ? err.message : 'Outlook delete failed';
                if (msg === 'OUTLOOK_AUTH_EXPIRED') {
                  setOutlookSession(null, null);
                  setOutlookSessionToken(null);
                  setOutlookUser(null);
                }
                setCalendarStatusMessage(`Outlook Calendar delete error: ${msg}`);
              }
            },
          });
        } else if (options.syncToOutlook && builtMeeting.status !== 'cancelled') {
          if (builtMeeting.outlookEventId) {
            const eventId = builtMeeting.outlookEventId;
            enqueueCalendarConfirm({
              type: 'update',
              provider: 'outlook',
              taskTitle: `Meeting: ${builtMeeting.title}`,
              eventId,
              description: `Update the existing Outlook Calendar meeting to ${builtMeeting.meetingDate} ${builtMeeting.startTime} for "${builtMeeting.title}" (${projectLabel}).`,
              onConfirm: async () => {
                try {
                  await updateMeetingOutlookEvent(
                    outlookToken,
                    eventId,
                    builtMeeting,
                    project,
                    maintenanceProject
                  );
                  setWorkspace((prev) => ({
                    ...prev,
                    meetings: prev.meetings.map((m) =>
                      m.id === builtMeeting.id
                        ? { ...m, outlookSyncedAt: new Date().toISOString() }
                        : m
                    ),
                  }));
                  setCalendarStatusMessage(
                    `Updated Outlook Calendar event for meeting "${builtMeeting.title}".`
                  );
                  await fetchOutlookMonthEvents(outlookToken);
                } catch (err: unknown) {
                  const msg = err instanceof Error ? err.message : 'Outlook update failed';
                  if (msg === 'OUTLOOK_AUTH_EXPIRED') {
                    setOutlookSession(null, null);
                    setOutlookSessionToken(null);
                    setOutlookUser(null);
                  }
                  setCalendarStatusMessage(`Outlook Calendar update error: ${msg}`);
                }
              },
            });
          } else {
            void syncCreateMeetingToOutlook(builtMeeting);
          }
        }
      } else if (options.syncToOutlook && builtMeeting.status !== 'cancelled') {
        void syncCreateMeetingToOutlook(builtMeeting);
      }
    }
  };

  const handleSyncSingleMeeting = (meeting: Meeting) => {
    if (isReadOnly || !workspace.settings.externalCalendarSyncEnabled) return;
    const token = getAccessToken();
    if (!token) {
      setCalendarStatusMessage(
        'Connect Google Calendar in Settings first to sync meetings.'
      );
      if (canOpenSettings) setActiveSection('settings');
      return;
    }
    const project = meeting.projectId
      ? workspace.projects.find((p) => p.id === meeting.projectId)
      : undefined;
    const maintenanceProject = meeting.maintenanceProjectId
      ? workspace.maintenanceProjects.find((m) => m.id === meeting.maintenanceProjectId)
      : undefined;
    if (meeting.googleEventId) {
      const eventId = meeting.googleEventId;
      enqueueCalendarConfirm({
        type: 'update',
        provider: 'google',
        taskTitle: `Meeting: ${meeting.title}`,
        eventId,
        description: `Update the linked Google Calendar event to ${meeting.meetingDate} ${meeting.startTime} for "${meeting.title}".`,
        onConfirm: async () => {
          try {
            await updateMeetingCalendarEvent(
              token,
              eventId,
              meeting,
              project,
              maintenanceProject
            );
            setWorkspace((prev) => ({
              ...prev,
              meetings: prev.meetings.map((m) =>
                m.id === meeting.id
                  ? { ...m, googleSyncedAt: new Date().toISOString() }
                  : m
              ),
            }));
            setCalendarStatusMessage(
              `Updated Google Calendar event for meeting "${meeting.title}".`
            );
            await fetchGoogleMonthEvents(token);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Update failed';
            if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
            setCalendarStatusMessage(`Google Calendar update error: ${msg}`);
          }
        },
      });
    } else {
      void syncCreateMeetingToGoogle(meeting);
    }
  };

  const handleSyncSingleMeetingOutlook = (meeting: Meeting) => {
    if (isReadOnly || !workspace.settings.externalCalendarSyncEnabled) return;
    const sessionToken = getOutlookSessionToken();
    if (!sessionToken) {
      setCalendarStatusMessage(
        'Connect Outlook in Settings first to sync meetings.'
      );
      if (canOpenSettings) setActiveSection('settings');
      return;
    }
    const project = meeting.projectId
      ? workspace.projects.find((p) => p.id === meeting.projectId)
      : undefined;
    const maintenanceProject = meeting.maintenanceProjectId
      ? workspace.maintenanceProjects.find((m) => m.id === meeting.maintenanceProjectId)
      : undefined;
    if (meeting.outlookEventId) {
      const eventId = meeting.outlookEventId;
      enqueueCalendarConfirm({
        type: 'update',
        provider: 'outlook',
        taskTitle: `Meeting: ${meeting.title}`,
        eventId,
        description: `Update the linked Outlook Calendar event to ${meeting.meetingDate} ${meeting.startTime} for "${meeting.title}".`,
        onConfirm: async () => {
          try {
            await updateMeetingOutlookEvent(
              sessionToken,
              eventId,
              meeting,
              project,
              maintenanceProject
            );
            setWorkspace((prev) => ({
              ...prev,
              meetings: prev.meetings.map((m) =>
                m.id === meeting.id
                  ? { ...m, outlookSyncedAt: new Date().toISOString() }
                  : m
              ),
            }));
            setCalendarStatusMessage(
              `Updated Outlook Calendar event for meeting "${meeting.title}".`
            );
            await fetchOutlookMonthEvents(sessionToken);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Outlook update failed';
            if (msg === 'OUTLOOK_AUTH_EXPIRED') {
              setOutlookSession(null, null);
              setOutlookSessionToken(null);
              setOutlookUser(null);
            }
            setCalendarStatusMessage(`Outlook Calendar update error: ${msg}`);
          }
        },
      });
    } else {
      void syncCreateMeetingToOutlook(meeting);
    }
  };

  const handleDeleteMeeting = (meeting: Meeting) => {
    const googleAccess = workspace.settings.externalCalendarSyncEnabled
      ? getAccessToken()
      : null;
    const outlookToken = workspace.settings.externalCalendarSyncEnabled
      ? getOutlookSessionToken()
      : null;
    const hasGoogle = Boolean(meeting.googleEventId && googleAccess);
    const hasOutlook = Boolean(meeting.outlookEventId && outlookToken);

    if (!hasGoogle && !hasOutlook) {
      setDeleteConfirmRequest({
        title: 'Delete Meeting?',
        itemName: `${meeting.title} (${meeting.meetingDate} ${meeting.startTime})`,
        description: 'This will permanently delete the scheduled meeting entry.',
        confirmLabel: 'Delete Meeting',
        onConfirm: () => {
          setWorkspace((prev) => ({
            ...prev,
            meetings: prev.meetings.filter((m) => m.id !== meeting.id),
          }));
          notifySuccess('Meeting deleted', meeting.title);
        },
      });
      return;
    }

    if (hasGoogle && googleAccess && meeting.googleEventId) {
      const eventId = meeting.googleEventId;
      enqueueCalendarConfirm({
        type: 'delete',
        provider: 'google',
        taskTitle: `Meeting: ${meeting.title}`,
        eventId,
        description: `This meeting is linked to a Google Calendar event (${meeting.meetingDate} ${meeting.startTime}). Confirming will delete the Google Calendar event${hasOutlook ? '' : ' and remove the meeting'}.`,
        onConfirm: async () => {
          try {
            await deleteMeetingCalendarEvent(googleAccess, eventId);
            setWorkspace((prev) => ({
              ...prev,
              meetings: hasOutlook
                ? prev.meetings.map((m) =>
                    m.id === meeting.id
                      ? { ...m, googleEventId: undefined, googleSyncedAt: undefined }
                      : m
                  )
                : prev.meetings.filter((m) => m.id !== meeting.id),
            }));
            setCalendarStatusMessage(
              `Removed "${meeting.title}" from Google Calendar.`
            );
            notifySuccess(
              hasOutlook ? 'Google Calendar meeting removed' : 'Meeting deleted',
              meeting.title
            );
            await fetchGoogleMonthEvents(googleAccess);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Delete failed';
            if (msg === 'GOOGLE_AUTH_EXPIRED') setGoogleToken(null);
            setCalendarStatusMessage(`Google Calendar delete error: ${msg}`);
            notifyError('Google Calendar delete failed', msg);
          }
        },
      });
    }

    if (hasOutlook && outlookToken && meeting.outlookEventId) {
      const eventId = meeting.outlookEventId;
      enqueueCalendarConfirm({
        type: 'delete',
        provider: 'outlook',
        taskTitle: `Meeting: ${meeting.title}`,
        eventId,
        description: `This meeting is linked to an Outlook Calendar event (${meeting.meetingDate} ${meeting.startTime}). Confirming will remove the meeting and delete the Outlook Calendar event.`,
        onConfirm: async () => {
          try {
            await deleteOutlookEvent(outlookToken, eventId);
            setWorkspace((prev) => ({
              ...prev,
              meetings: prev.meetings.filter((m) => m.id !== meeting.id),
            }));
            setCalendarStatusMessage(
              `Deleted meeting and removed "${meeting.title}" from Outlook Calendar.`
            );
            notifySuccess('Meeting deleted', meeting.title);
            await fetchOutlookMonthEvents(outlookToken);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Outlook delete failed';
            if (msg === 'OUTLOOK_AUTH_EXPIRED') {
              setOutlookSession(null, null);
              setOutlookSessionToken(null);
              setOutlookUser(null);
            }
            setCalendarStatusMessage(`Outlook Calendar delete error: ${msg}`);
            notifyError('Outlook Calendar delete failed', msg);
          }
        },
      });
    }
  };

  const handleUpdateMeetingStatus = (
    meeting: Meeting,
    nextStatus: MeetingStatus
  ) => {
    const {
      id: _id,
      createdAt: _createdAt,
      googleEventId: _geid,
      googleSyncedAt: _gsat,
      outlookEventId: _oeid,
      outlookSyncedAt: _osat,
      ...rest
    } = meeting;
    handleSaveMeeting(
      { ...rest, status: nextStatus },
      {
        existingMeeting: meeting,
        syncToGoogle:
          Boolean(meeting.googleEventId) ||
          (Boolean(getAccessToken()) && workspace.settings.autoSyncGoogleCalendar),
        syncToOutlook:
          Boolean(meeting.outlookEventId) ||
          (Boolean(getOutlookSessionToken()) &&
            workspace.settings.autoSyncOutlookCalendar),
      }
    );
  };

  // Work Logs
  const handleAddWorkLog = (entry: Omit<WorkLog, 'id' | 'createdAt'>) => {
    const newLog: WorkLog = {
      ...entry,
      id: createId('log'),
      createdAt: new Date().toISOString(),
    };
    setWorkspace((prev) => ({
      ...prev,
      workLogs: [newLog, ...prev.workLogs],
    }));
    notifySuccess(
      'Work log added',
      `${entry.title} · ${formatDuration(entry.durationMinutes)}`
    );
  };

  const handleUpdateWorkLog = (
    logId: string,
    entry: Omit<WorkLog, 'id' | 'createdAt'>
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      workLogs: prev.workLogs.map((l) =>
        l.id === logId
          ? {
              ...l,
              ...entry,
            }
          : l
      ),
    }));
    notifySuccess(
      'Work log updated',
      `${entry.title} · ${formatDuration(entry.durationMinutes)}`
    );
  };

  const handleUpdateWorkLogCategory = (
    log: WorkLog,
    taskCategoryId: string | undefined
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      workLogs: prev.workLogs.map((l) =>
        l.id === log.id ? { ...l, taskCategoryId } : l
      ),
    }));
    const catName = taskCategoryId
      ? workspace.projectTaskCategories.find((c) => c.id === taskCategoryId)?.name
      : 'Uncategorized';
    notifySuccess('Work log category updated', `${log.title} → ${catName ?? 'Uncategorized'}`);
  };

  const handleToggleWorkLogStatus = (logId: string) => {
    const existing = workspace.workLogs.find((l) => l.id === logId);
    const nextStatus = existing?.status === 'done' ? 'doing' : 'done';
    setWorkspace((prev) => ({
      ...prev,
      workLogs: prev.workLogs.map((l) =>
        l.id === logId ? { ...l, status: l.status === 'done' ? 'doing' : 'done' } : l
      ),
    }));
    notifySuccess(
      'Work log status updated',
      existing
        ? `"${existing.title}" marked ${nextStatus === 'done' ? 'Done' : 'Doing Now'}`
        : undefined
    );
  };

  const handleDeleteWorkLog = (logId: string) => {
    const log = workspace.workLogs.find((l) => l.id === logId);
    setDeleteConfirmRequest({
      title: 'Delete Work Log Entry?',
      itemName: log ? `${log.title} (${log.date})` : 'Selected Work Log',
      description:
        'Deleting this entry will remove its logged duration and activity from reports.',
      confirmLabel: 'Delete Entry',
      onConfirm: () => {
        setWorkspace((prev) => ({
          ...prev,
          workLogs: prev.workLogs.filter((l) => l.id !== logId),
        }));
        notifySuccess('Work log deleted', log?.title);
      },
    });
  };

  // Notifications & Settings
  const handleDismissAlert = (alertId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      dismissedAlertIds: [...prev.dismissedAlertIds, alertId],
    }));
    notifyInfo('Alert dismissed');
  };

  const handleClearDismissed = () => {
    setWorkspace((prev) => ({
      ...prev,
      dismissedAlertIds: [],
    }));
    notifyInfo('Dismissed alerts restored');
  };

  const handleUpdateSettings = (next: Partial<NotificationSettings>) => {
    if (next.externalCalendarSyncEnabled === false) {
      void signOutGoogleCalendar();
      void signOutOutlook();
      setUser(null);
      setGoogleToken(null);
      setGoogleEvents([]);
      setOutlookUser(null);
      setOutlookSessionToken(null);
      setOutlookEvents([]);
      setCalendarStatusMessage(null);
      setCalendarConfirmQueue([]);
    }
    setWorkspace((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...next },
    }));
    notifySuccess('Settings updated', undefined, { dedupeKey: 'settings-save' });
  };

  const handleNavigateAlert = (alert: AppAlert) => {
    setAlertsDrawerOpen(false);
    if (alert.kind === 'visit_upcoming') {
      setActiveSection('visits');
    } else if (alert.kind === 'meeting_upcoming') {
      setActiveSection('daily_tasks');
    } else if (alert.kind === 'budget_exceeded' || alert.kind === 'budget_warning') {
      setActiveSection('budgets');
    } else if (alert.projectId) {
      setSelectedProjectId(alert.projectId);
      setActiveSection('projects');
    } else if (alert.kind === 'task_planned') {
      setActiveSection('daily_tasks');
    } else {
      setActiveSection('tasks');
    }
  };

  // Navigate to target view when clicking a background notification
  const applyNotificationNavigation = useCallback(
    (payload: { section?: unknown; projectId?: unknown; taskId?: unknown }) => {
      if (!localUser) return;
      const validSections: WorkspaceSection[] = [
        'dashboard',
        'projects',
        'daily_tasks',
        'tasks',
        'calendar',
        'visits',
        'budgets',
        'logs',
        'settings',
        'users',
      ];
      if (
        typeof payload.projectId === 'string' &&
        payload.projectId.trim() &&
        canAccessSection('projects')
      ) {
        setSelectedProjectId(payload.projectId);
        setActiveSection('projects');
        return;
      }
      if (
        typeof payload.section === 'string' &&
        validSections.includes(payload.section as WorkspaceSection) &&
        canAccessSection(payload.section as WorkspaceSection)
      ) {
        if (payload.section === 'projects') {
          setSelectedProjectId(null);
        }
        setActiveSection(payload.section as WorkspaceSection);
      }
    },
    [localUser, canAccessSection]
  );

  useEffect(() => {
    if (!localUser) return;
    const params = new URLSearchParams(window.location.search);
    const sectionParam = params.get('section');
    const projectParam = params.get('projectId');
    const taskParam = params.get('taskId');
    if (sectionParam || projectParam || taskParam) {
      applyNotificationNavigation({
        section: sectionParam,
        projectId: projectParam,
        taskId: taskParam,
      });
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [localUser, applyNotificationNavigation]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'NOTIFICATION_CLICK') {
        applyNotificationNavigation(
          (event.data.payload as {
            section?: unknown;
            projectId?: unknown;
            taskId?: unknown;
          }) || {}
        );
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [applyNotificationNavigation]);

  // Background Web Push Handlers
  const handleEnableBackgroundPush = useCallback(async (): Promise<boolean> => {
    setPushBusy(true);
    try {
      await subscribeDeviceToBackgroundPush();
      setDevicePushSubscribed(true);
      setWorkspace((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          browserNotificationsEnabled: true,
          timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        },
      }));
      notifySuccess(
        'Background alerts enabled',
        'You will receive notifications even when Freelancy is closed.'
      );
      return true;
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to enable background alerts.';
      notifyError('Could not enable alerts', msg);
      return false;
    } finally {
      setPushBusy(false);
    }
  }, [notifyError, notifySuccess]);

  const handleDisableBackgroundPush = useCallback(async (): Promise<void> => {
    setPushBusy(true);
    try {
      await unsubscribeDeviceFromBackgroundPush();
      setDevicePushSubscribed(false);
      setWorkspace((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          browserNotificationsEnabled: false,
        },
      }));
      notifyInfo('Background alerts turned off for this device.');
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Failed to disable background alerts.';
      notifyError('Could not disable alerts', msg);
    } finally {
      setPushBusy(false);
    }
  }, [notifyError, notifyInfo]);

  const handleSendTestPush = useCallback(async (): Promise<void> => {
    setPushBusy(true);
    try {
      const result = await sendTestBackgroundPush();
      if (result.sent > 0) {
        notifySuccess(
          'Test alert sent',
          `Delivered to ${result.sent} subscribed device${result.sent === 1 ? '' : 's'}.`
        );
      } else {
        notifyError(
          'No active subscriptions',
          'Enable background alerts on this device first.'
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to send test alert.';
      notifyError('Test alert failed', msg);
    } finally {
      setPushBusy(false);
    }
  }, [notifyError, notifySuccess]);

  // Reminder Alert CRUD
  const openNewReminder = () => {
    if (isReadOnly) return;
    setEditingReminder(null);
    setReminderDraft(null);
    setReminderModalOpen(true);
  };

  const openEditReminder = (rem: ReminderAlert) => {
    if (isReadOnly) return;
    setEditingReminder(rem);
    setReminderDraft(null);
    setReminderModalOpen(true);
  };

  const handleSaveReminder = (
    data: {
      title: string;
      message: string;
      remindDate: string;
      remindTime: string;
      timezoneOffsetMinutes: number;
      repeat: ReminderRepeat;
      enabled: boolean;
      taskId?: string;
      projectId?: string;
    },
    existingId?: string
  ) => {
    if (isReadOnly) return;
    const nowISO = new Date().toISOString();
    if (existingId) {
      setWorkspace((prev) => ({
        ...prev,
        reminders: prev.reminders.map((r) =>
          r.id === existingId
            ? {
                ...r,
                ...data,
                lastSentAt: undefined,
                lastSentKey: undefined,
                updatedAt: nowISO,
              }
            : r
        ),
      }));
      notifySuccess('Reminder updated', `${data.title} · ${data.remindDate} ${data.remindTime}`);
    } else {
      const created: ReminderAlert = {
        id: createId('rem'),
        ...data,
        createdAt: nowISO,
        updatedAt: nowISO,
      };
      setWorkspace((prev) => ({
        ...prev,
        reminders: [created, ...prev.reminders],
      }));
      notifySuccess('Reminder scheduled', `${data.title} · ${data.remindDate} ${data.remindTime}`);
    }
  };

  const handleToggleReminder = (rem: ReminderAlert) => {
    if (isReadOnly) return;
    const nowISO = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) =>
        r.id === rem.id
          ? {
              ...r,
              enabled: !r.enabled,
              updatedAt: nowISO,
            }
          : r
      ),
    }));
  };

  const handleDeleteReminder = (rem: ReminderAlert) => {
    if (isReadOnly) return;
    setDeleteConfirmRequest({
      title: 'Delete Reminder Alert',
      itemName: rem.title,
      description: 'Are you sure you want to delete this scheduled reminder alert?',
      confirmLabel: 'Delete Reminder',
      onConfirm: () => {
        setWorkspace((prev) => ({
          ...prev,
          reminders: prev.reminders.filter((r) => r.id !== rem.id),
        }));
        notifyInfo('Reminder deleted', rem.title);
      },
    });
  };

  // Modal openers (blocked when viewer read-only)
  const openNewProject = () => {
    if (isReadOnly) return;
    setEditingProject(null);
    setProjectModalOpen(true);
  };

  const openEditProject = (project: Project) => {
    if (isReadOnly) return;
    setEditingProject(project);
    setProjectModalOpen(true);
  };

  const openNewTask = (
    projectId?: string,
    planDate?: string,
    taskCategoryId?: string
  ) => {
    if (isReadOnly) return;
    setEditingTask(null);
    setTaskDefaultProjectId(projectId);
    setTaskDefaultPlanDate(planDate);
    setTaskDefaultCategoryId(taskCategoryId);
    setTaskModalOpen(true);
  };

  const openEditTask = (task: Task) => {
    if (isReadOnly) return;
    setEditingTask(task);
    setTaskDefaultProjectId(undefined);
    setTaskDefaultPlanDate(undefined);
    setTaskDefaultCategoryId(undefined);
    setTaskModalOpen(true);
  };

  const openNewExpense = (projectId?: string, budgetAllocationId?: string) => {
    if (isReadOnly) return;
    setExpenseDefaultProjectId(projectId);
    setExpenseDefaultAllocationId(budgetAllocationId);
    setExpenseModalOpen(true);
  };

  const openNewVisit = (projectId?: string, dateISO?: string) => {
    if (isReadOnly) return;
    setEditingVisit(null);
    setVisitDefaultProjectId(projectId);
    setVisitDefaultDate(dateISO);
    setVisitModalOpen(true);
  };

  const openEditVisit = (visit: CustomerVisit) => {
    if (isReadOnly) return;
    setEditingVisit(visit);
    setVisitDefaultProjectId(undefined);
    setVisitDefaultDate(undefined);
    setVisitModalOpen(true);
  };

  const openNewMeeting = (projectId?: string, dateISO?: string) => {
    if (isReadOnly) return;
    setEditingMeeting(null);
    setMeetingDefaultProjectId(projectId);
    setMeetingDefaultDate(dateISO);
    setMeetingModalOpen(true);
  };

  const openEditMeeting = (meeting: Meeting) => {
    if (isReadOnly) return;
    setEditingMeeting(meeting);
    setMeetingDefaultProjectId(undefined);
    setMeetingDefaultDate(undefined);
    setMeetingModalOpen(true);
  };

  const activeDetailProject = useMemo(() => {
    if (activeSection !== 'projects' || !selectedProjectId) return null;
    return workspace.projects.find((p) => p.id === selectedProjectId) ?? null;
  }, [activeSection, selectedProjectId, workspace.projects]);

  const sidebarProjectDetailContext: SidebarProjectDetailContext | null = useMemo(() => {
    if (!activeDetailProject) return null;
    const pid = activeDetailProject.id;
    return {
      project: activeDetailProject,
      categoryLabel: trackLabel(activeDetailProject.track, workspace.projectCategories),
      activeDetailSection: projectDetailSection,
      counts: {
        tasks: workspace.tasks.filter((t) => t.projectId === pid).length,
        expenses: workspace.expenses.filter((e) => e.projectId === pid).length,
        visits: workspace.visits.filter((v) => v.projectId === pid).length,
        workLogs: workspace.workLogs.filter((l) => l.projectId === pid).length,
      },
      onSelectDetailSection: (section) => {
        pulseProgress(160);
        setProjectDetailSection(section);
      },
      onBackToProjects: () => {
        pulseProgress(180);
        setSelectedProjectId(null);
      },
    };
  }, [
    activeDetailProject,
    workspace.projectCategories,
    workspace.tasks,
    workspace.expenses,
    workspace.visits,
    workspace.workLogs,
    projectDetailSection,
    pulseProgress,
  ]);

  if (!localUser) {
    if (isCheckingSession) {
      return (
        <div className="h-full overflow-y-auto flex items-center justify-center bg-slate-50 px-4">
          <div className="text-center space-y-2.5">
            <img
              src="/src/assets/images/freelancy_app_icon_1796069454425.jpg"
              alt="Freelancy"
              referrerPolicy="no-referrer"
              className="mx-auto h-11 w-11 rounded-xl object-cover"
            />
            <div className="font-display text-lg font-bold tracking-tight text-slate-900">
              Freelancy
            </div>
            <p className="text-xs text-slate-500">Restoring your workspace session...</p>
          </div>
          <OfflineIndicator />
        </div>
      );
    }
    return (
      <>
        <AuthGateView
          authStatus={authStatus}
          statusError={authStatusError}
          sessionNotice={authNotice}
          onAuthenticated={handleLocalAuthenticated}
          onRetryStatus={() => void loadLocalAuthStatus()}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (isWorkspaceLoading && dbLoadedForUserIdRef.current !== localUser.id) {
    return (
      <div className="h-full overflow-y-auto flex items-center justify-center bg-slate-50 px-4">
        <div className="text-center space-y-2.5">
          <img
            src="/src/assets/images/freelancy_app_icon_1796069454425.jpg"
            alt="Freelancy"
            referrerPolicy="no-referrer"
            className="mx-auto h-11 w-11 rounded-xl object-cover"
          />
          <div className="font-display text-lg font-bold tracking-tight text-slate-900">
            Freelancy
          </div>
          <p className="text-xs text-slate-500">Loading workspace from SQLite database...</p>
        </div>
        <OfflineIndicator />
      </div>
    );
  }

  return (
    <div className="h-full flex overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={(section) => {
          if (canAccessSection(section)) {
            pulseProgress(200);
            if (section === 'projects') {
              setSelectedProjectId(null);
            }
            setActiveSection(section);
          }
        }}
        projectDetailContext={sidebarProjectDetailContext}
        currentUser={localUser}
        onLogout={() => void handleLocalLogout()}
        alertCount={visibleAlerts.length}
        onOpenAlerts={() => setAlertsDrawerOpen(true)}
        externalCalendarSyncEnabled={externalSyncEnabled}
        googleConnected={googleConnected}
        outlookConnected={outlookConnected}
        outlookEmail={outlookUser?.email}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onNewDailyEntry={() => {
          if (!isReadOnly) setDailyEntryModalOpen(true);
        }}
        onNewTask={() => openNewTask()}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <TopBar
          breadcrumb={
            activeDetailProject
              ? `${SECTION_TITLES.projects} / ${activeDetailProject.code} · ${PROJECT_DETAIL_LABELS[projectDetailSection]}`
              : SECTION_TITLES[activeSection]
          }
          mobileBreadcrumb={
            activeDetailProject ? activeDetailProject.name : undefined
          }
          onBack={activeDetailProject ? () => setSelectedProjectId(null) : undefined}
          backLabel="Projects"
          alertCount={visibleAlerts.length}
          onOpenAlerts={() => setAlertsDrawerOpen(true)}
          currentUser={localUser}
          onNewDailyEntry={() => {
            if (!isReadOnly) setDailyEntryModalOpen(true);
          }}
          onNewTask={() => openNewTask()}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />

        <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain">
          <div className="px-3.5 py-4 pb-24 sm:px-6 sm:py-6 lg:px-8 lg:pb-6 max-w-[1440px] w-full mx-auto">
          {workspaceDbError && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
              <span>
                <strong className="font-semibold">Database Sync Error:</strong>{' '}
                {workspaceDbError}
              </span>
              <button
                type="button"
                onClick={() => void loadWorkspaceFromDatabase(localUser)}
                className="rounded border border-red-200 bg-white px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-100 whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          {isReadOnly && (
            <div className="mb-5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
              <span className="font-semibold text-slate-900">Read-Only Access:</span>{' '}
              Signed in as <span className="font-mono">@{localUser.username}</span>{' '}
              (Viewer). Creating, editing, or deleting workspace items is disabled.
            </div>
          )}

          {activeSection === 'dashboard' && canAccessSection('dashboard') && (
            <DashboardView
              projects={workspace.projects}
              projectCategories={workspace.projectCategories}
              maintenanceProjects={workspace.maintenanceProjects}
              tasks={workspace.tasks}
              expenses={workspace.expenses}
              visits={workspace.visits}
              workLogs={workspace.workLogs}
              hoursPerManday={workspace.settings.hoursPerManday ?? 8}
              defaultMandayCost={workspace.settings.defaultMandayCost ?? 850000}
              alerts={visibleAlerts}
              externalCalendarSyncEnabled={externalSyncEnabled}
              googleConnected={googleConnected}
              outlookConnected={outlookConnected}
              canOpenSettings={canOpenSettings}
              onNavigate={(section) => {
                if (canAccessSection(section)) {
                  pulseProgress(200);
                  setActiveSection(section);
                }
              }}
              onSelectProject={(id) => {
                if (!canAccessSection('projects')) return;
                pulseProgress(200);
                setSelectedProjectId(id);
                setActiveSection('projects');
              }}
              onToggleTaskStatus={(task, next) => {
                if (!isReadOnly) handleToggleTaskStatus(task, next);
              }}
              onEditTask={openEditTask}
              onSyncTaskCalendar={handleSyncDashboardTask}
              onOpenNewProject={openNewProject}
              onOpenNewTask={() => openNewTask()}
              onOpenNewVisit={() => openNewVisit()}
              onOpenAlerts={() => setAlertsDrawerOpen(true)}
            />
          )}

          {activeSection === 'projects' && canAccessSection('projects') && (
            <ProjectsView
              projects={workspace.projects}
              projectCategories={workspace.projectCategories}
              projectTaskCategories={workspace.projectTaskCategories}
              projectBudgetAllocations={workspace.projectBudgetAllocations}
              taskCategoryTemplates={workspace.taskCategoryTemplates}
              tasks={workspace.tasks}
              expenses={workspace.expenses}
              visits={workspace.visits}
              workLogs={workspace.workLogs}
              hoursPerManday={workspace.settings.hoursPerManday ?? 8}
              defaultMandayCost={workspace.settings.defaultMandayCost ?? 850000}
              budgetWarningPercent={workspace.settings.budgetWarningPercent}
              isReadOnly={isReadOnly}
              selectedProjectId={selectedProjectId}
              onSelectProject={setSelectedProjectId}
              detailTab={projectDetailSection}
              onChangeDetailTab={(tab) => {
                pulseProgress(160);
                setProjectDetailSection(tab);
              }}
              onOpenNewProject={openNewProject}
              onEditProject={openEditProject}
              onDeleteProject={(p) => {
                if (!isReadOnly) handleDeleteProject(p);
              }}
              onToggleArchiveProject={(p) => {
                if (!isReadOnly) handleToggleArchiveProject(p);
              }}
              onOpenNewTask={(pid, catId) => openNewTask(pid, undefined, catId)}
              onEditTask={openEditTask}
              onDeleteTask={(t) => {
                if (!isReadOnly) handleDeleteTask(t);
              }}
              onToggleTaskStatus={(t, next) => {
                if (!isReadOnly) handleToggleTaskStatus(t, next);
              }}
              onUpdateTaskCategory={(t, catId) => {
                if (!isReadOnly) {
                  handleQuickUpdateTask(
                    t,
                    { taskCategoryId: catId },
                    { title: 'Task category updated', detail: t.title }
                  );
                }
              }}
              onAddProjectTaskCategory={(pid, data) => {
                if (!isReadOnly) handleAddProjectTaskCategory(pid, data);
              }}
              onUpdateProjectTaskCategory={(id, data) => {
                if (!isReadOnly) handleUpdateProjectTaskCategory(id, data);
              }}
              onDeleteProjectTaskCategory={(cat) => {
                if (!isReadOnly) handleDeleteProjectTaskCategory(cat);
              }}
              onApplyTaskCategoryTemplate={(pid, tpl) => {
                if (!isReadOnly) handleApplyTaskCategoryTemplate(pid, tpl);
              }}
              onOpenTemplateSettings={
                canOpenSettings
                  ? () => {
                      setSelectedProjectId(null);
                      setActiveSection('settings');
                    }
                  : undefined
              }
              externalCalendarSyncEnabled={externalSyncEnabled}
              onSyncTaskCalendar={handleSyncDashboardTask}
              onOpenNewExpense={(pid, allocId) => openNewExpense(pid, allocId)}
              onUpdateProjectBudget={(pid, data) => {
                if (!isReadOnly) handleUpdateProjectBudget(pid, data);
              }}
              onUpdateProjectMandayBudget={(pid, data) => {
                if (!isReadOnly) handleUpdateProjectMandayBudget(pid, data);
              }}
              onUpdateExpenseAllocation={(expense, allocId) => {
                if (!isReadOnly) handleUpdateExpenseAllocation(expense, allocId);
              }}
              onAddProjectBudgetAllocation={(pid, data) => {
                if (!isReadOnly) handleAddProjectBudgetAllocation(pid, data);
              }}
              onUpdateProjectBudgetAllocation={(id, data) => {
                if (!isReadOnly) handleUpdateProjectBudgetAllocation(id, data);
              }}
              onDeleteProjectBudgetAllocation={(alloc) => {
                if (!isReadOnly) handleDeleteProjectBudgetAllocation(alloc);
              }}
              onDeleteExpense={(id) => {
                if (!isReadOnly) handleDeleteExpense(id);
              }}
              onOpenNewVisit={(pid) => openNewVisit(pid)}
              onEditVisit={openEditVisit}
              onDeleteVisit={(v) => {
                if (!isReadOnly) handleDeleteVisit(v);
              }}
              onUpdateVisitStatus={(v, next) => {
                if (!isReadOnly) handleUpdateVisitStatus(v, next);
              }}
              onOpenNewWorkLog={(pid, taskCategoryId) => {
                if (isReadOnly) return;
                setEditingWorkLog(null);
                setDailyEntryDraft({ projectId: pid, taskCategoryId });
                setDailyEntryModalOpen(true);
              }}
              onEditWorkLog={(log) => {
                if (isReadOnly) return;
                setDailyEntryDraft(null);
                setEditingWorkLog(log);
                setDailyEntryModalOpen(true);
              }}
              onDuplicateWorkLog={(log) => {
                if (isReadOnly) return;
                setEditingWorkLog(null);
                setDailyEntryDraft({
                  title: log.title,
                  projectId: log.projectId,
                  maintenanceProjectId: log.maintenanceProjectId,
                  linkedTaskId: log.linkedTaskId,
                  taskCategoryId: log.taskCategoryId,
                  status: log.status,
                  date: log.date,
                  startTime: log.startTime,
                  durationMinutes: log.durationMinutes,
                  notes: log.notes,
                  isDuplicate: true,
                });
                setDailyEntryModalOpen(true);
              }}
              onUpdateWorkLogCategory={(log, taskCategoryId) => {
                if (!isReadOnly) handleUpdateWorkLogCategory(log, taskCategoryId);
              }}
              onToggleWorkLogStatus={(id) => {
                if (!isReadOnly) handleToggleWorkLogStatus(id);
              }}
              onDeleteWorkLog={(id) => {
                if (!isReadOnly) handleDeleteWorkLog(id);
              }}
            />
          )}

          {activeSection === 'daily_tasks' && canAccessSection('daily_tasks') && (
            <DailyTasksView
              tasks={workspace.tasks}
              projects={workspace.projects}
              projectCategories={workspace.projectCategories}
              maintenanceProjects={workspace.maintenanceProjects}
              meetings={workspace.meetings}
              visits={workspace.visits}
              workLogs={workspace.workLogs}
              isReadOnly={isReadOnly}
              onQuickUpdateTask={handleQuickUpdateTask}
              onUpdateVisitStatus={(visit, nextStatus) => {
                if (!isReadOnly) handleUpdateVisitStatus(visit, nextStatus);
              }}
              onUpdateMeetingStatus={(meeting, nextStatus) => {
                if (!isReadOnly) handleUpdateMeetingStatus(meeting, nextStatus);
              }}
              onLogActivity={(draft) => {
                if (isReadOnly) return;
                setEditingWorkLog(null);
                setDailyEntryDraft(draft);
                setDailyEntryModalOpen(true);
              }}
            />
          )}

          {activeSection === 'tasks' && canAccessSection('tasks') && (
            <TasksView
              projects={workspace.projects}
              projectCategories={workspace.projectCategories}
              projectTaskCategories={workspace.projectTaskCategories}
              maintenanceProjects={workspace.maintenanceProjects}
              tasks={workspace.tasks}
              deadlineLeadDays={workspace.settings.deadlineLeadDays}
              isReadOnly={isReadOnly}
              externalCalendarSyncEnabled={externalSyncEnabled}
              onOpenNewTask={(pid) => openNewTask(pid)}
              onQuickCreateTask={handleQuickCreateTask}
              onEditTask={openEditTask}
              onDeleteTask={(t) => {
                if (!isReadOnly) handleDeleteTask(t);
              }}
              onQuickUpdateTask={handleQuickUpdateTask}
              onSyncTaskCalendar={handleSyncDashboardTask}
              onSelectProject={(id) => {
                if (!canAccessSection('projects')) return;
                pulseProgress(200);
                setSelectedProjectId(id);
                setActiveSection('projects');
              }}
            />
          )}

          {activeSection === 'calendar' && canAccessSection('calendar') && (
            <CalendarView
              projects={workspace.projects}
              projectCategories={workspace.projectCategories}
              maintenanceProjects={workspace.maintenanceProjects}
              tasks={workspace.tasks}
              visits={workspace.visits}
              meetings={workspace.meetings}
              isReadOnly={isReadOnly}
              externalCalendarSyncEnabled={externalSyncEnabled}
              googleConnected={googleConnected}
              googleEvents={googleEvents}
              outlookConnected={outlookConnected}
              outlookUser={outlookUser}
              outlookEvents={outlookEvents}
              outlookConfigured={outlookConfigured}
              outlookRedirectUri={outlookRedirectUri}
              isSyncingCalendar={isSyncingCalendar}
              calendarStatusMessage={calendarStatusMessage}
              canOpenSettings={canOpenSettings}
              onOpenSettings={() => setActiveSection('settings')}
              onRefreshGoogleEvents={(startISO, endISO) => {
                if (googleToken) void fetchGoogleMonthEvents(googleToken, startISO, endISO);
              }}
              onRefreshOutlookEvents={(startISO, endISO) => {
                if (outlookSessionToken) {
                  void fetchOutlookMonthEvents(outlookSessionToken, startISO, endISO);
                }
              }}
              onSyncAllDeadlines={handleSyncAllDeadlines}
              onSyncSingleTask={handleSyncSingleTask}
              onSyncSingleTaskOutlook={handleSyncSingleTaskOutlook}
              onEditTask={openEditTask}
              onCreateTaskOnDate={(dateISO) => openNewTask(undefined, dateISO)}
              onEditVisit={openEditVisit}
              onCreateVisitOnDate={(dateISO) => openNewVisit(undefined, dateISO)}
              onSyncSingleVisit={handleSyncSingleVisit}
              onSyncSingleVisitOutlook={handleSyncSingleVisitOutlook}
              onCreateMeetingOnDate={(dateISO) => openNewMeeting(undefined, dateISO)}
              onEditMeeting={openEditMeeting}
              onDeleteMeeting={(m) => {
                if (!isReadOnly) handleDeleteMeeting(m);
              }}
              onSyncSingleMeeting={handleSyncSingleMeeting}
              onSyncSingleMeetingOutlook={handleSyncSingleMeetingOutlook}
              onSessionExpired={handleLocalSessionExpired}
            />
          )}

          {activeSection === 'visits' && canAccessSection('visits') && (
            <VisitsView
              projects={workspace.projects}
              projectCategories={workspace.projectCategories}
              visits={workspace.visits}
              externalCalendarSyncEnabled={externalSyncEnabled}
              googleConnected={googleConnected}
              outlookConnected={outlookConnected}
              onOpenNewVisit={() => openNewVisit()}
              onEditVisit={openEditVisit}
              onDeleteVisit={(v) => {
                if (!isReadOnly) handleDeleteVisit(v);
              }}
              onUpdateVisitStatus={(v, next) => {
                if (!isReadOnly) handleUpdateVisitStatus(v, next);
              }}
              onSyncVisitCalendar={handleSyncSingleVisit}
              onSyncVisitOutlook={handleSyncSingleVisitOutlook}
            />
          )}

          {activeSection === 'budgets' && canAccessSection('budgets') && (
            <BudgetsView
              projects={workspace.projects}
              projectCategories={workspace.projectCategories}
              projectBudgetAllocations={workspace.projectBudgetAllocations}
              expenses={workspace.expenses}
              workLogs={workspace.workLogs}
              hoursPerManday={workspace.settings.hoursPerManday ?? 8}
              defaultMandayCost={workspace.settings.defaultMandayCost ?? 850000}
              budgetWarningPercent={workspace.settings.budgetWarningPercent}
              isReadOnly={isReadOnly}
              onOpenNewExpense={openNewExpense}
              onUpdateExpenseAllocation={(exp, allocId) => {
                if (!isReadOnly) handleUpdateExpenseAllocation(exp, allocId);
              }}
              onAddProjectBudgetAllocation={(pid, data) => {
                if (!isReadOnly) handleAddProjectBudgetAllocation(pid, data);
              }}
              onUpdateProjectBudgetAllocation={(id, data) => {
                if (!isReadOnly) handleUpdateProjectBudgetAllocation(id, data);
              }}
              onDeleteProjectBudgetAllocation={(alloc) => {
                if (!isReadOnly) handleDeleteProjectBudgetAllocation(alloc);
              }}
              onDeleteExpense={(id) => {
                if (!isReadOnly) handleDeleteExpense(id);
              }}
            />
          )}

          {activeSection === 'logs' && canAccessSection('logs') && (
            <WorkLogReportsView
              projects={workspace.projects}
              projectCategories={workspace.projectCategories}
              projectTaskCategories={workspace.projectTaskCategories}
              maintenanceProjects={workspace.maintenanceProjects}
              tasks={workspace.tasks}
              meetings={workspace.meetings}
              visits={workspace.visits}
              workLogs={workspace.workLogs}
              isReadOnly={isReadOnly}
              onAddWorkLog={(entry) => {
                if (!isReadOnly) handleAddWorkLog(entry);
              }}
              onUpdateWorkLog={(id, entry) => {
                if (!isReadOnly) handleUpdateWorkLog(id, entry);
              }}
              onToggleWorkLogStatus={(id) => {
                if (!isReadOnly) handleToggleWorkLogStatus(id);
              }}
              onDeleteWorkLog={(id) => {
                if (!isReadOnly) handleDeleteWorkLog(id);
              }}
              onOpenMaintenanceSettings={
                canOpenSettings ? () => setActiveSection('settings') : undefined
              }
            />
          )}

          {activeSection === 'settings' && canAccessSection('settings') && (
            <SettingsView
              currentUser={localUser}
              googleUser={user}
              googleConnected={googleConnected}
              isGoogleLoggingIn={isLoggingIn}
              onGoogleSignIn={handleGoogleSignIn}
              onGoogleSignOut={handleGoogleSignOut}
              onRefreshGoogleEvents={() => {
                if (googleToken) void fetchGoogleMonthEvents(googleToken);
              }}
              outlookUser={outlookUser}
              outlookConnected={outlookConnected}
              isOutlookLoggingIn={isOutlookLoggingIn}
              outlookConfigured={outlookConfigured}
              outlookRedirectUri={outlookRedirectUri}
              onOutlookSignIn={handleOutlookSignIn}
              onOutlookSignOut={handleOutlookSignOut}
              onRefreshOutlookEvents={() => {
                if (outlookSessionToken) void fetchOutlookMonthEvents(outlookSessionToken);
              }}
              isSyncingCalendar={isSyncingCalendar}
              calendarStatusMessage={calendarStatusMessage}
              settings={workspace.settings}
              onUpdateSettings={(next) => {
                if (!isReadOnly) handleUpdateSettings(next);
              }}
              projectCategories={workspace.projectCategories}
              projects={workspace.projects}
              onAddProjectCategory={(data) => {
                if (!isReadOnly) handleAddProjectCategory(data);
              }}
              onUpdateProjectCategory={(id, data) => {
                if (!isReadOnly) handleUpdateProjectCategory(id, data);
              }}
              onDeleteProjectCategory={(cat) => {
                if (!isReadOnly) handleDeleteProjectCategory(cat);
              }}
              taskCategoryTemplates={workspace.taskCategoryTemplates}
              onAddTaskCategoryTemplate={(data) => {
                if (!isReadOnly) handleAddTaskCategoryTemplate(data);
              }}
              onUpdateTaskCategoryTemplate={(id, data) => {
                if (!isReadOnly) handleUpdateTaskCategoryTemplate(id, data);
              }}
              onDeleteTaskCategoryTemplate={(tpl) => {
                if (!isReadOnly) handleDeleteTaskCategoryTemplate(tpl);
              }}
              maintenanceProjects={workspace.maintenanceProjects}
              onAddMaintenanceProject={(data) => {
                if (!isReadOnly) handleAddMaintenanceProject(data);
              }}
              onUpdateMaintenanceProject={(id, data) => {
                if (!isReadOnly) handleUpdateMaintenanceProject(id, data);
              }}
              onDeleteMaintenanceProject={(mnt) => {
                if (!isReadOnly) handleDeleteMaintenanceProject(mnt);
              }}
              onLogout={() => void handleLocalLogout()}
              onOpenUsersAccess={
                canManageUsers ? () => setActiveSection('users') : undefined
              }
              isPushSupported={pushSupported}
              devicePushSubscribed={devicePushSubscribed}
              pushBusy={pushBusy}
              onEnableBackgroundPush={handleEnableBackgroundPush}
              onDisableBackgroundPush={handleDisableBackgroundPush}
              onSendTestPush={handleSendTestPush}
              onOpenReminders={() => setAlertsDrawerOpen(true)}
            />
          )}

          {activeSection === 'users' && canManageUsers && (
            <UsersAccessView
              currentUser={localUser}
              onSessionExpired={handleLocalSessionExpired}
              onCurrentUserUpdated={(updated) => setLocalUser(updated)}
            />
          )}
          </div>
        </main>
      </div>

      <MobileBottomNav
        activeSection={activeSection}
        onSelectSection={(section) => {
          if (canAccessSection(section)) {
            pulseProgress(200);
            if (section === 'projects') {
              setSelectedProjectId(null);
            }
            setActiveSection(section);
          }
        }}
        projectDetailContext={sidebarProjectDetailContext}
        currentUser={localUser}
        mobileMenuOpen={mobileNavOpen}
      />

      {/* Modals & Drawers */}
      <ProjectModal
        open={projectModalOpen}
        editingProject={editingProject}
        projectCategories={workspace.projectCategories}
        hoursPerManday={workspace.settings.hoursPerManday ?? 8}
        defaultMandayCost={workspace.settings.defaultMandayCost ?? 850000}
        onClose={() => setProjectModalOpen(false)}
        onSave={handleSaveProject}
      />

      <TaskModal
        open={taskModalOpen}
        projects={workspace.projects}
        projectCategories={workspace.projectCategories}
        projectTaskCategories={workspace.projectTaskCategories}
        maintenanceProjects={workspace.maintenanceProjects}
        editingTask={editingTask}
        defaultProjectId={taskDefaultProjectId}
        defaultPlanDate={taskDefaultPlanDate}
        defaultTaskCategoryId={taskDefaultCategoryId}
        externalCalendarSyncEnabled={externalSyncEnabled}
        googleConnected={googleConnected}
        autoSyncDefault={workspace.settings.autoSyncGoogleCalendar}
        outlookConnected={outlookConnected}
        autoSyncOutlookDefault={workspace.settings.autoSyncOutlookCalendar}
        onClose={() => setTaskModalOpen(false)}
        onSave={handleSaveTask}
        onOpenMaintenanceSettings={
          canOpenSettings ? () => setActiveSection('settings') : undefined
        }
      />

      <ExpenseModal
        open={expenseModalOpen}
        projects={workspace.projects}
        projectCategories={workspace.projectCategories}
        projectBudgetAllocations={workspace.projectBudgetAllocations}
        expenses={workspace.expenses}
        workLogs={workspace.workLogs}
        hoursPerManday={workspace.settings.hoursPerManday ?? 8}
        defaultMandayCost={workspace.settings.defaultMandayCost ?? 850000}
        defaultProjectId={expenseDefaultProjectId}
        defaultBudgetAllocationId={expenseDefaultAllocationId}
        defaultAmount={workspace.settings.defaultExpenseAmount}
        onClose={() => {
          setExpenseModalOpen(false);
          setExpenseDefaultAllocationId(undefined);
        }}
        onSave={handleSaveExpense}
      />

      <DailyEntryModal
        open={dailyEntryModalOpen}
        editingWorkLog={editingWorkLog}
        initialDraft={dailyEntryDraft}
        projects={workspace.projects}
        projectCategories={workspace.projectCategories}
        projectTaskCategories={workspace.projectTaskCategories}
        maintenanceProjects={workspace.maintenanceProjects}
        tasks={workspace.tasks}
        meetings={workspace.meetings}
        visits={workspace.visits}
        workLogs={workspace.workLogs}
        onClose={() => {
          setDailyEntryModalOpen(false);
          setDailyEntryDraft(null);
          setEditingWorkLog(null);
        }}
        onSave={(entry) => {
          if (editingWorkLog) {
            handleUpdateWorkLog(editingWorkLog.id, entry);
          } else {
            handleAddWorkLog(entry);
          }
        }}
        onOpenMaintenanceSettings={
          canOpenSettings ? () => setActiveSection('settings') : undefined
        }
      />

      <VisitModal
        open={visitModalOpen}
        projects={workspace.projects}
        projectCategories={workspace.projectCategories}
        editingVisit={editingVisit}
        defaultProjectId={visitDefaultProjectId}
        defaultDate={visitDefaultDate}
        defaultCarGasCost={workspace.settings.defaultVisitCarGasCost}
        defaultMotorcycleGasCost={workspace.settings.defaultVisitMotorcycleGasCost}
        defaultTollCost={workspace.settings.defaultVisitTollCost}
        externalCalendarSyncEnabled={externalSyncEnabled}
        googleConnected={googleConnected}
        autoSyncDefault={workspace.settings.autoSyncGoogleCalendar}
        outlookConnected={outlookConnected}
        autoSyncOutlookDefault={workspace.settings.autoSyncOutlookCalendar}
        onClose={() => setVisitModalOpen(false)}
        onSave={handleSaveVisit}
      />

      <MeetingModal
        open={meetingModalOpen}
        projects={workspace.projects}
        projectCategories={workspace.projectCategories}
        maintenanceProjects={workspace.maintenanceProjects}
        editingMeeting={editingMeeting}
        defaultDate={meetingDefaultDate}
        defaultProjectId={meetingDefaultProjectId}
        externalCalendarSyncEnabled={externalSyncEnabled}
        googleConnected={googleConnected}
        autoSyncDefault={workspace.settings.autoSyncGoogleCalendar}
        outlookConnected={outlookConnected}
        autoSyncOutlookDefault={workspace.settings.autoSyncOutlookCalendar}
        onClose={() => setMeetingModalOpen(false)}
        onSave={handleSaveMeeting}
        onDelete={(m) => {
          if (!isReadOnly) handleDeleteMeeting(m);
        }}
        onOpenMaintenanceSettings={
          canOpenSettings ? () => setActiveSection('settings') : undefined
        }
      />

      <NotificationsDrawer
        open={alertsDrawerOpen}
        onClose={() => setAlertsDrawerOpen(false)}
        alerts={allAlerts}
        dismissedIds={workspace.dismissedAlertIds}
        onDismissAlert={handleDismissAlert}
        onClearDismissed={handleClearDismissed}
        onNavigateAlert={handleNavigateAlert}
        settings={workspace.settings}
        onUpdateSettings={(next) => {
          if (!isReadOnly) handleUpdateSettings(next);
        }}
        reminders={workspace.reminders}
        tasks={workspace.tasks}
        projects={workspace.projects}
        isReadOnly={isReadOnly}
        isPushSupported={pushSupported}
        devicePushSubscribed={devicePushSubscribed}
        pushBusy={pushBusy}
        onEnableBackgroundPush={handleEnableBackgroundPush}
        onDisableBackgroundPush={handleDisableBackgroundPush}
        onSendTestPush={handleSendTestPush}
        onOpenNewReminder={openNewReminder}
        onEditReminder={openEditReminder}
        onToggleReminder={handleToggleReminder}
        onDeleteReminder={handleDeleteReminder}
      />

      <ReminderModal
        open={reminderModalOpen}
        editingReminder={editingReminder}
        initialDraft={reminderDraft}
        tasks={workspace.tasks}
        projects={workspace.projects}
        isPushSupported={pushSupported}
        devicePushSubscribed={devicePushSubscribed}
        subscribingPush={pushBusy}
        onEnableBackgroundPush={handleEnableBackgroundPush}
        onClose={() => {
          setReminderModalOpen(false);
          setEditingReminder(null);
          setReminderDraft(null);
        }}
        onSave={handleSaveReminder}
      />

      <ConfirmCalendarModal
        request={calendarConfirmRequest}
        onClose={() => setCalendarConfirmQueue((prev) => prev.slice(1))}
      />

      <ConfirmDeleteModal
        request={deleteConfirmRequest}
        onClose={() => setDeleteConfirmRequest(null)}
      />

      <OfflineIndicator />
    </div>
  );
}
