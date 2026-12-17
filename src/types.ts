export type WorkTrack = string;

export interface ProjectCategory {
  id: string;
  name: string;
  codePrefix: string;
  color: string;
  createdAt: string;
}

export interface ProjectTaskCategory {
  id: string;
  projectId: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface ProjectBudgetAllocation {
  id: string;
  projectId: string;
  name: string;
  allocatedAmount: number;
  color: string;
  createdAt: string;
}

export interface TaskCategoryTemplateItem {
  name: string;
  color: string;
}

export interface TaskCategoryTemplate {
  id: string;
  name: string;
  description: string;
  categories: TaskCategoryTemplateItem[];
  createdAt: string;
}

export type ProjectStatus = 'active' | 'on_hold' | 'completed' | 'archived';

export type PriorityLevel = 'low' | 'medium' | 'high' | 'urgent';

export type TaskStatus = 'todo' | 'in_progress' | 'done';

export type ExpenseCategory =
  | 'software'
  | 'hardware'
  | 'contractor'
  | 'labour'
  | 'travel'
  | 'marketing'
  | 'operations'
  | 'other';

export type WorkLogStatus = 'doing' | 'done';

export type VehicleType = 'car' | 'motorcycle';

export type VisitStatus = 'scheduled' | 'completed' | 'cancelled';

export type MeetingStatus = 'scheduled' | 'completed' | 'cancelled';

export interface Project {
  id: string;
  code: string;
  name: string;
  clientOrDept: string;
  track: WorkTrack;
  status: ProjectStatus;
  budgetLimit: number;
  budgetTransport: number;
  budgetLabour: number;
  allocatedMandays: number;
  mandaysAsBudgetEnabled?: boolean;
  mandaysBudgetAllocationId?: string;
  mandaysUnitCost?: number;
  description: string;
  startDate: string; // YYYY-MM-DD
  targetEndDate: string; // YYYY-MM-DD
  accentColor: string;
  createdAt: string;
}

export interface MaintenanceProject {
  id: string;
  code: string;
  name: string;
  clientOrSite: string;
  notes: string;
  createdAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  maintenanceProjectId?: string;
  taskCategoryId?: string;
  title: string;
  notes: string;
  priority: PriorityLevel;
  status: TaskStatus;
  planDate: string; // Primary/earliest YYYY-MM-DD (or "" when unset)
  planDates?: string[]; // Optional multiple YYYY-MM-DD planned dates (sorted unique)
  deadlineDate: string; // Optional YYYY-MM-DD deadline date (or "" when unset)
  googleEventId?: string;
  googleSyncedAt?: string;
  outlookEventId?: string;
  outlookSyncedAt?: string;
  createdAt: string;
  completedAt?: string;
}

export interface DailyTask {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  notes: string;
  priority: PriorityLevel;
  done: boolean;
  projectId?: string;
  maintenanceProjectId?: string;
  linkedTaskId?: string;
  createdAt: string;
  completedAt?: string;
}

export interface Expense {
  id: string;
  projectId: string;
  budgetAllocationId?: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string; // YYYY-MM-DD
  notes: string;
  linkedVisitId?: string;
  createdAt: string;
}

export interface CustomerVisit {
  id: string;
  projectId: string;
  customerName: string;
  location: string;
  visitDate: string; // YYYY-MM-DD
  visitTime: string; // HH:mm
  purpose: string;
  status: VisitStatus;
  vehicleType: VehicleType;
  gasCost: number;
  tollCost: number;
  linkedExpenseId?: string;
  googleEventId?: string;
  googleSyncedAt?: string;
  outlookEventId?: string;
  outlookSyncedAt?: string;
  createdAt: string;
}

export interface Meeting {
  id: string;
  projectId?: string;
  maintenanceProjectId?: string;
  title: string;
  meetingDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime?: string; // HH:mm
  durationMinutes: number;
  location: string;
  attendees: string;
  notes: string;
  status: MeetingStatus;
  googleEventId?: string;
  googleSyncedAt?: string;
  outlookEventId?: string;
  outlookSyncedAt?: string;
  createdAt: string;
}

export interface WorkLog {
  id: string;
  projectId?: string; // Optional so user can also add standalone custom tasks
  maintenanceProjectId?: string; // Optional link to a maintenance project
  linkedTaskId?: string; // Optional link to a Project Task
  taskCategoryId?: string; // Optional link to ProjectTaskCategory
  title: string;
  status: WorkLogStatus;
  date: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm (auto-calculated from startTime + durationMinutes)
  durationMinutes: number;
  notes: string;
  createdAt: string;
}

export type ReminderRepeat = 'none' | 'daily' | 'weekdays' | 'weekly';

export interface ReminderAlert {
  id: string;
  title: string;
  message: string;
  remindDate: string; // YYYY-MM-DD
  remindTime: string; // HH:mm
  timezoneOffsetMinutes: number;
  repeat: ReminderRepeat;
  enabled: boolean;
  taskId?: string;
  projectId?: string;
  lastSentAt?: string;
  lastSentKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationSettings {
  deadlineLeadDays: number; // Alert when deadline is within N days
  budgetWarningPercent: number; // Alert when project spend reaches N% of budget
  hoursPerManday: number; // Standard working hours per 1 manday (default 8)
  notificationDurationMs: number; // Toast auto-dismiss duration in ms (default 1500)
  externalCalendarSyncEnabled: boolean;
  autoSyncGoogleCalendar: boolean;
  autoSyncOutlookCalendar: boolean;
  browserNotificationsEnabled: boolean;
  backgroundTaskRemindersEnabled: boolean;
  dailyDigestTime: string; // HH:mm local time for daily planned tasks & deadline reminders
  timezoneOffsetMinutes: number; // Browser Date.getTimezoneOffset() minutes
  remindPlannedTasksEnabled: boolean; // Auto-remind tasks scheduled by plan date
  remindDeadlinesEnabled: boolean; // Auto-remind overdue & upcoming task deadlines
  remindMeetingsEnabled: boolean; // Auto-remind scheduled meetings
  meetingLeadMinutes: number; // Minutes before meeting startTime to notify
  remindVisitsEnabled: boolean; // Auto-remind scheduled customer visits
  visitLeadMinutes: number; // Minutes before visitTime to notify
  defaultProjectBudget: number;
  defaultMandayCost: number;
  defaultExpenseAmount: number;
  defaultVisitCarGasCost: number;
  defaultVisitMotorcycleGasCost: number;
  defaultVisitTollCost: number;
}

export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertKind =
  | 'task_planned'
  | 'deadline_overdue'
  | 'deadline_upcoming'
  | 'meeting_upcoming'
  | 'visit_upcoming'
  | 'budget_exceeded'
  | 'budget_warning';

export interface AppAlert {
  id: string;
  kind: AlertKind;
  severity: AlertSeverity;
  title: string;
  detail: string;
  projectId?: string;
  taskId?: string;
  meetingId?: string;
  visitId?: string;
  date?: string;
}

export interface GoogleCalendarEvent {
  id: string;
  summary: string;
  description?: string;
  htmlLink?: string;
  start: {
    date?: string;
    dateTime?: string;
  };
  end: {
    date?: string;
    dateTime?: string;
  };
}

export interface OutlookUser {
  displayName: string;
  email: string;
}

export interface OutlookCalendarEvent {
  id: string;
  subject: string;
  webLink?: string;
  isAllDay?: boolean;
  start: {
    dateTime: string;
    timeZone?: string;
  };
  end: {
    dateTime: string;
    timeZone?: string;
  };
  location?: {
    displayName?: string;
  };
}

export interface CalendarMutationRequest {
  type: 'update' | 'delete';
  provider?: 'google' | 'outlook';
  taskTitle: string;
  eventId: string;
  description: string;
  onConfirm: () => Promise<void>;
}

export type WorkspaceSection =
  | 'dashboard'
  | 'projects'
  | 'daily_tasks'
  | 'tasks'
  | 'calendar'
  | 'visits'
  | 'budgets'
  | 'logs'
  | 'settings'
  | 'users';

export type ProjectDetailSection = 'dashboard' | 'task' | 'budget' | 'visit' | 'work_log';

export type LocalUserRole = 'admin' | 'member' | 'viewer';
export type LocalUserStatus = 'active' | 'disabled';

export interface LocalUser {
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

export interface AuthStatusResponse {
  initialized: boolean;
  envAdminConfigured: boolean;
  envAdminUsername?: string;
}

export type ApiTokenStatus = 'active' | 'revoked';

export interface ApiTokenSummary {
  id: string;
  name: string;
  tokenPrefix: string;
  userId: string;
  username: string;
  createdByUserId: string;
  createdByUsername: string;
  allowHttpLocalhost: boolean;
  allowedOrigins: string[];
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
  status: ApiTokenStatus;
}

export type CalendarFeedStatus = 'active' | 'revoked';
export type CalendarFeedTrackFilter = string;

export interface CalendarFeedSummary {
  id: string;
  name: string;
  tokenPrefix: string;
  userId: string;
  username: string;
  createdByUserId: string;
  createdByUsername: string;
  trackFilter: CalendarFeedTrackFilter;
  projectId: string;
  includePlanned: boolean;
  includeDeadlines: boolean;
  includeVisits: boolean;
  includeMeetings: boolean;
  includeCompleted: boolean;
  allowHttpLocalhost: boolean;
  createdAt: string;
  lastAccessedAt?: string;
  revokedAt?: string;
  status: CalendarFeedStatus;
}

export interface PushSubscriptionSummary {
  id: string;
  endpointHost: string;
  userAgent: string;
  timezoneOffsetMinutes: number;
  createdAt: string;
  lastUsedAt?: string;
}

export interface PushStatusResponse {
  configured: boolean;
  vapidPublicKey: string;
  subscriptionCount: number;
  subscriptions: PushSubscriptionSummary[];
}
